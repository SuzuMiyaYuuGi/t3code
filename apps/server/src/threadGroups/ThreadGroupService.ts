import * as Semaphore from "effect/Semaphore";
import {
  CommandId,
  ThreadGroup,
  ThreadGroupError,
  ProjectIconOverride,
  ProjectIconColor,
  ThreadId,
  type ThreadGroupDeleteInput,
  type ThreadGroupListResult,
  type ThreadGroupUpsertInput,
} from "@t3tools/contracts";
import { randomUuidV4 } from "@t3tools/provider-core/server/randomUuid";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as PubSub from "effect/PubSub";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";
import * as Stream from "effect/Stream";

import * as ThreadManagement from "../orchestration-v2/ThreadManagementService.ts";

export class ThreadGroupService extends Context.Service<
  ThreadGroupService,
  {
    readonly list: () => Effect.Effect<ThreadGroupListResult, ThreadGroupError>;
    readonly subscribeList: () => Stream.Stream<ThreadGroupListResult, ThreadGroupError>;
    readonly upsert: (
      input: ThreadGroupUpsertInput,
    ) => Effect.Effect<ThreadGroup, ThreadGroupError>;
    /** Moves every member out with a per-thread event first, so shell subscribers see them leave. */
    readonly delete: (input: ThreadGroupDeleteInput) => Effect.Effect<void, ThreadGroupError>;
  }
>()("t3/threadGroups/ThreadGroupService") {}

const GroupRow = Schema.Struct({
  id: ThreadGroup.fields.id,
  name: ThreadGroup.fields.name,
  color: ProjectIconColor,
  icon: Schema.NullOr(Schema.fromJsonString(ProjectIconOverride)),
  orderKey: Schema.String,
  parentId: Schema.NullOr(ThreadGroup.fields.id),
});
const decodeRows = Schema.decodeUnknownEffect(Schema.Array(GroupRow));
const decodeGroup = Schema.decodeUnknownEffect(Schema.fromJsonString(ThreadGroup));
const encodeIcon = Schema.encodeEffect(Schema.NullOr(Schema.fromJsonString(ProjectIconOverride)));

const isThreadGroupError = Schema.is(ThreadGroupError);

const groupError = (message: string) => (cause: unknown) =>
  Effect.logWarning(message, { cause }).pipe(
    Effect.andThen(Effect.fail(new ThreadGroupError({ message }))),
  );

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const threads = yield* ThreadManagement.ThreadManagementService;
  // Notifications re-read the full list; slow subscribers need only the newest dirty signal.
  const changes = yield* PubSub.sliding<void>(1);
  const notifyChanged = PubSub.publish(changes, undefined).pipe(Effect.asVoid);

  const list = Effect.fn("ThreadGroupService.list")(
    function* () {
      const rows = yield* sql`
      SELECT group_id AS id, parent_group_id AS "parentId", name, color, CASE WHEN json_extract(icon_json, '$.kind') = 'lucide'
          THEN json_set(icon_json, '$.color', color) ELSE icon_json END AS icon, order_key AS "orderKey"
      FROM thread_groups
      ORDER BY order_key, group_id
    `;
      return {
        groups: (yield* decodeRows(rows)).map(({ icon, parentId, ...group }) => ({
          ...group,
          ...(icon ? { icon } : {}),
          ...(parentId ? { parentId } : {}),
        })),
      };
    },
    Effect.catch(groupError("Could not list thread groups.")),
  );

  const subscribeList = () =>
    Stream.unwrap(
      Effect.gen(function* () {
        // Subscribe before reading to buffer concurrent changes.
        const subscription = yield* PubSub.subscribe(changes);
        return Stream.concat(
          Stream.fromEffect(list()),
          Stream.fromSubscription(subscription).pipe(Stream.mapEffect(() => list())),
        );
      }),
    );

  // Use the native command for every membership change so projections and connected
  // clients agree. A concurrent move must not be overwritten by a stale catalog edit.
  const setMembers = Effect.fn("ThreadGroupService.setMembers")(function* (
    id: string,
    target: ThreadGroup | null,
  ) {
    const members = yield* sql<{ readonly thread_id: string; readonly current_group: string }>`
      SELECT thread_id, json_extract(payload_json, '$.group') AS current_group
      FROM orchestration_v2_projection_threads
      WHERE deleted_at IS NULL AND json_extract(payload_json, '$.group.id') = ${id}
    `;
    for (const member of members) {
      yield* threads.dispatch({
        type: "thread.group.set",
        commandId: CommandId.make(yield* randomUuidV4),
        threadId: ThreadId.make(member.thread_id),
        expectedGroup: yield* decodeGroup(member.current_group),
        group: target,
      });
    }
  });
  const lock = yield* Semaphore.make(1);
  const upsert = Effect.fn("ThreadGroupService.upsert")(
    function* (input: ThreadGroupUpsertInput) {
      const now = DateTime.formatIso(yield* DateTime.now);
      const icon = yield* encodeIcon(input.icon ?? null);
      const color =
        input.icon && input.icon.kind !== "emoji" ? input.icon.color : (input.color ?? "blue");
      const orderKey = input.orderKey ?? now;
      const { parentId, ...metadata } = input;
      const group = { ...metadata, color, orderKey };
      let legacyParent: ThreadGroup | undefined;
      if (parentId != null) {
        const path = yield* sql<{ id: string }>`
          WITH RECURSIVE ancestors(id, parent) AS (
            SELECT group_id, parent_group_id FROM thread_groups WHERE group_id = ${parentId}
            UNION
            SELECT g.group_id, g.parent_group_id FROM thread_groups AS g
              JOIN ancestors ON ancestors.parent = g.group_id
          )
          SELECT id FROM ancestors
        `;
        // Older and mobile clients can create membership without a catalog row.
        // Only accept a missing parent if the local projection proves it exists.
        if (!path.length && parentId !== input.id) {
          const [member] = yield* sql<{ value: string }>`
            SELECT json_extract(payload_json, '$.group') AS value
            FROM orchestration_v2_projection_threads
            WHERE deleted_at IS NULL AND archived_at IS NULL AND json_extract(payload_json, '$.group.id') = ${parentId}
            ORDER BY updated_at DESC, thread_id LIMIT 1
          `;
          if (member) legacyParent = yield* decodeGroup(member.value);
        }
        if ((!path.length && !legacyParent) || path.some(({ id }) => id === input.id)) {
          return yield* new ThreadGroupError({
            message: "Choose an existing parent outside this group.",
          });
        }
      }
      yield* setMembers(input.id, group);
      yield* sql.withTransaction(
        Effect.gen(function* () {
          if (legacyParent) {
            const parentIcon = yield* encodeIcon(legacyParent.icon ?? null);
            const parentColor =
              legacyParent.icon?.kind === "lucide"
                ? legacyParent.icon.color
                : (legacyParent.color ?? "blue");
            yield* sql`
          INSERT INTO thread_groups (group_id, name, color, icon_json, order_key, created_at, updated_at)
          VALUES (${legacyParent.id}, ${legacyParent.name}, ${parentColor}, ${parentIcon},
            ${legacyParent.orderKey ?? now}, ${now}, ${now})
          ON CONFLICT (group_id) DO NOTHING
        `;
          }
          yield* sql`
        INSERT INTO thread_groups (group_id, name, color, icon_json, order_key, created_at, updated_at, parent_group_id)
        VALUES (${input.id}, ${input.name}, ${color}, ${icon}, ${orderKey}, ${now}, ${now}, ${parentId ?? null})
        ON CONFLICT (group_id) DO UPDATE SET
          name = excluded.name, color = excluded.color, icon_json = excluded.icon_json,
          order_key = excluded.order_key, updated_at = excluded.updated_at,
          parent_group_id = CASE WHEN ${parentId === undefined ? 1 : 0} THEN thread_groups.parent_group_id
            ELSE excluded.parent_group_id END
      `;
        }),
      );
      yield* notifyChanged;
      return group;
    },
    lock.withPermit,
    Effect.catchIf(
      (cause) => !isThreadGroupError(cause),
      groupError("Could not save the thread group."),
    ),
  );

  const remove = Effect.fn("ThreadGroupService.delete")(
    function* (input: ThreadGroupDeleteInput) {
      yield* setMembers(input.id, null);
      yield* sql.withTransaction(
        Effect.gen(function* () {
          yield* sql`UPDATE thread_groups SET parent_group_id = NULL WHERE parent_group_id = ${input.id}`;
          yield* sql`DELETE FROM thread_groups WHERE group_id = ${input.id}`;
        }),
      );
      yield* notifyChanged;
    },
    lock.withPermit,
    Effect.catch(groupError("Could not delete the thread group.")),
  );

  return ThreadGroupService.of({ list, subscribeList, upsert, delete: remove });
});

export const layer = Layer.effect(ThreadGroupService, make);
