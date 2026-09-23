import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import {
  CommandId,
  MessageId,
  ProjectId,
  ProviderDriverKind,
  ProviderInstanceId,
  ThreadId,
  type OrchestrationMessage,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import { ServerConfig } from "../config.ts";
import { GitWorkflowService } from "../git/GitWorkflowService.ts";
import { OrchestrationCommandReceiptRepositoryLive } from "../persistence/Layers/OrchestrationCommandReceipts.ts";
import { OrchestrationEventStoreLive } from "../persistence/Layers/OrchestrationEventStore.ts";
import { SqlitePersistenceMemory } from "../persistence/Layers/Sqlite.ts";
import * as ProviderSessionRuntime from "../persistence/ProviderSessionRuntime.ts";
import * as RepositoryIdentityResolver from "../project/RepositoryIdentityResolver.ts";
import { ProviderSessionDirectoryLive } from "../provider/Layers/ProviderSessionDirectory.ts";
import { ProviderValidationError } from "../provider/Errors.ts";
import { ProviderService } from "../provider/Services/ProviderService.ts";
import * as ProviderSessionDirectory from "../provider/Services/ProviderSessionDirectory.ts";
import { OrchestrationEngineLive } from "./Layers/OrchestrationEngine.ts";
import { OrchestrationProjectionPipelineLive } from "./Layers/ProjectionPipeline.ts";
import { OrchestrationProjectionSnapshotQueryLive } from "./Layers/ProjectionSnapshotQuery.ts";
import * as OrchestrationEngine from "./Services/OrchestrationEngine.ts";
import * as ProjectionSnapshotQuery from "./Services/ProjectionSnapshotQuery.ts";
import * as ThreadBackgroundLiveness from "./ThreadBackgroundLiveness.ts";
import {
  formatForkTranscript,
  isForkTranscriptMessageId,
  make as makeThreadForkService,
  selectForkedMessages,
} from "./ThreadForkService.ts";
import * as ThreadPlanProgress from "./ThreadPlanProgress.ts";

const message = (
  id: string,
  role: OrchestrationMessage["role"],
  text: string,
  extra: Partial<OrchestrationMessage> = {},
): OrchestrationMessage => ({
  id: MessageId.make(id),
  role,
  text,
  turnId: null,
  streaming: false,
  createdAt: "2026-09-22T10:00:00.000Z",
  updatedAt: "2026-09-22T10:00:00.000Z",
  ...extra,
});

const at = (minute: number) => `2026-09-22T10:0${minute}:00.000Z`;
const history = [
  message("u1", "user", "ช่วยแก้บั๊ก", { createdAt: at(1) }),
  message("a1", "assistant", "แก้แล้ว", { createdAt: at(2) }),
  message("u2", "user", "เพิ่มเทสต์ด้วย", { createdAt: at(3) }),
  message("a2", "assistant", "เพิ่มแล้ว", { createdAt: at(4) }),
];

describe("selectForkedMessages", () => {
  it("clones everything when no message is selected", () => {
    expect(selectForkedMessages(history, null)?.map((entry) => entry.id)).toEqual([
      "u1",
      "a1",
      "u2",
      "a2",
    ]);
  });

  it("keeps an assistant message's turn but branches before a user prompt", () => {
    expect(selectForkedMessages(history, MessageId.make("a1"))?.map((entry) => entry.id)).toEqual([
      "u1",
      "a1",
    ]);
    expect(selectForkedMessages(history, MessageId.make("u2"))?.map((entry) => entry.id)).toEqual([
      "u1",
      "a1",
    ]);
    expect(selectForkedMessages(history, MessageId.make("missing"))).toBeUndefined();
  });

  it("drops system, subagent, streaming, and empty messages", () => {
    const noisy = [
      message("s", "system", "hidden"),
      ...history,
      message("sub", "assistant", "subagent", { subagentId: "sub-1" }),
      message("stream", "assistant", "partial", { streaming: true }),
      message("blank", "assistant", "   "),
    ];
    expect(selectForkedMessages(noisy, null)?.map((entry) => entry.id)).toEqual([
      "u1",
      "a1",
      "u2",
      "a2",
    ]);
  });
});

describe("formatForkTranscript", () => {
  it("keeps the newest messages inside the budget", () => {
    const transcript = formatForkTranscript([
      message("old", "user", "x".repeat(50_000)),
      message("new", "assistant", "ล่าสุด"),
    ]);
    expect(transcript).toContain("[Earlier conversation truncated]");
    expect(transcript).toContain("ASSISTANT:\nล่าสุด");
    expect(transcript).not.toContain("xxxxxxxxxx");
    expect(isForkTranscriptMessageId("fork-transcript:t:000001")).toBe(true);
    expect(isForkTranscriptMessageId("fork:t:000001")).toBe(false);
  });
});

const PROJECT_ID = ProjectId.make("project-fork");
const WORKSPACE_ROOT = "/tmp/project-fork";
const SOURCE_THREAD_ID = ThreadId.make("thread-source");

const runtimeRepository = ProviderSessionRuntime.layer.pipe(Layer.provide(SqlitePersistenceMemory));
const integrationLayer = Layer.mergeAll(
  OrchestrationEngineLive.pipe(
    Layer.provide(OrchestrationProjectionSnapshotQueryLive),
    Layer.provide(OrchestrationProjectionPipelineLive),
  ),
  OrchestrationProjectionSnapshotQueryLive,
  runtimeRepository,
  ProviderSessionDirectoryLive.pipe(Layer.provide(runtimeRepository)),
).pipe(
  Layer.provide(ThreadBackgroundLiveness.layer),
  Layer.provide(ThreadPlanProgress.layer),
  Layer.provide(OrchestrationEventStoreLive),
  Layer.provide(OrchestrationCommandReceiptRepositoryLive),
  Layer.provide(RepositoryIdentityResolver.layer),
  Layer.provide(SqlitePersistenceMemory),
  Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "t3-thread-fork-test-" })),
  Layer.provideMerge(NodeServices.layer),
);

const seedSourceThread = Effect.gen(function* () {
  const engine = yield* OrchestrationEngine.OrchestrationEngineService;
  yield* engine.dispatch({
    type: "project.create",
    commandId: CommandId.make("fork-project-create"),
    projectId: PROJECT_ID,
    title: "Project",
    workspaceRoot: WORKSPACE_ROOT,
    defaultModelSelection: null,
    createdAt: "2026-09-22T09:00:00.000Z",
  });
  yield* engine.dispatch({
    type: "thread.create",
    commandId: CommandId.make("fork-source-create"),
    threadId: SOURCE_THREAD_ID,
    projectId: PROJECT_ID,
    title: "Source",
    modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "gpt-5-codex" },
    runtimeMode: "approval-required",
    interactionMode: "default",
    branch: "main",
    worktreePath: null,
    createdAt: "2026-09-22T09:00:00.000Z",
    historyImport: true,
  });
  yield* engine.dispatch({
    type: "thread.history.import",
    commandId: CommandId.make("fork-source-history"),
    threadId: SOURCE_THREAD_ID,
    messages: history.map((entry) => ({
      messageId: entry.id,
      role: entry.role as "user" | "assistant",
      text: entry.text,
      createdAt: entry.createdAt,
    })),
  });
  yield* engine.dispatch({
    type: "thread.session.set",
    commandId: CommandId.make("fork-source-session"),
    threadId: SOURCE_THREAD_ID,
    session: {
      threadId: SOURCE_THREAD_ID,
      status: "stopped",
      providerName: "codex",
      providerInstanceId: ProviderInstanceId.make("codex"),
      runtimeMode: "approval-required",
      activeTurnId: null,
      lastError: null,
      updatedAt: "2026-09-22T10:01:00.000Z",
    },
    createdAt: "2026-09-22T10:01:00.000Z",
  });
});

const makeService = (input: {
  readonly forkConversation?: ProviderService["Service"]["forkConversation"];
  readonly createWorktree?: GitWorkflowService["Service"]["createWorktree"];
}) =>
  makeThreadForkService.pipe(
    Effect.provide(
      Layer.mergeAll(
        Layer.mock(ProviderService)({
          ...(input.forkConversation ? { forkConversation: input.forkConversation } : {}),
        }),
        Layer.mock(GitWorkflowService)({
          ...(input.createWorktree ? { createWorktree: input.createWorktree } : {}),
        }),
      ),
    ),
  );

it.layer(integrationLayer)("ThreadForkService", (it) => {
  it.effect("forks natively at a message and persists the provider copy", () =>
    Effect.gen(function* () {
      yield* seedSourceThread;
      const snapshots = yield* ProjectionSnapshotQuery.ProjectionSnapshotQuery;
      const directory = yield* ProviderSessionDirectory.ProviderSessionDirectory;
      const forkCalls: Array<{ threadId: ThreadId; keepTurns: number }> = [];
      const service = yield* makeService({
        forkConversation: (input) =>
          Effect.sync(() => {
            forkCalls.push(input);
            return {
              provider: ProviderDriverKind.make("codex"),
              providerInstanceId: ProviderInstanceId.make("codex"),
              resumeCursor: { threadId: "native-fork" },
            };
          }),
      });

      const result = yield* service.fork({
        sourceThreadId: SOURCE_THREAD_ID,
        upToMessageId: MessageId.make("a1"),
        workspace: { kind: "same" },
      });

      expect(result.continuation).toBe("native");
      expect(forkCalls).toEqual([{ threadId: SOURCE_THREAD_ID, keepTurns: 1 }]);
      const forked = Option.getOrThrow(yield* snapshots.getThreadDetailById(result.threadId));
      expect(forked.title).toBe("Fork of Source");
      expect(forked.branch).toBe("main");
      expect(forked.messages.map((entry) => entry.text)).toEqual(["ช่วยแก้บั๊ก", "แก้แล้ว"]);
      expect(forked.messages.every((entry) => entry.id.startsWith("fork:"))).toBe(true);
      expect(forked.settledOverride).not.toBe("settled");
      expect(Option.getOrThrow(yield* directory.getBinding(result.threadId))).toMatchObject({
        provider: "codex",
        resumeCursor: { threadId: "native-fork" },
        runtimePayload: { cwd: WORKSPACE_ROOT },
      });
      // The source is untouched.
      const source = Option.getOrThrow(yield* snapshots.getThreadDetailById(SOURCE_THREAD_ID));
      expect(source.messages).toHaveLength(4);
    }),
  );

  it.effect("clones as a transcript into a new worktree when the provider cannot fork", () =>
    Effect.gen(function* () {
      const snapshots = yield* ProjectionSnapshotQuery.ProjectionSnapshotQuery;
      const directory = yield* ProviderSessionDirectory.ProviderSessionDirectory;
      const service = yield* makeService({
        forkConversation: () => Effect.succeed(null),
        createWorktree: (input) =>
          Effect.succeed({
            worktree: {
              path: `${input.cwd}/.worktrees/${input.newRefName}`,
              refName: input.newRefName ?? input.refName,
              headSha: "abc123",
              branchAlreadyExisted: false,
            },
          }),
      });

      const result = yield* service.fork({
        sourceThreadId: SOURCE_THREAD_ID,
        upToMessageId: null,
        workspace: { kind: "worktree", branch: "fork/experiment" },
        title: "Experiment",
      });

      expect(result.continuation).toBe("transcript");
      const forked = Option.getOrThrow(yield* snapshots.getThreadDetailById(result.threadId));
      expect(forked.title).toBe("Experiment");
      expect(forked.branch).toBe("fork/experiment");
      expect(forked.worktreePath).toBe(`${WORKSPACE_ROOT}/.worktrees/fork/experiment`);
      expect(forked.messages).toHaveLength(4);
      expect(forked.messages.every((entry) => isForkTranscriptMessageId(entry.id))).toBe(true);
      expect(Option.isNone(yield* directory.getBinding(result.threadId))).toBe(true);
    }),
  );

  it.effect("falls back to a transcript when the native fork fails", () =>
    Effect.gen(function* () {
      const snapshots = yield* ProjectionSnapshotQuery.ProjectionSnapshotQuery;
      const service = yield* makeService({
        forkConversation: () =>
          Effect.fail(
            new ProviderValidationError({
              operation: "test",
              issue: "the exact Claude turn boundary is unavailable",
            }),
          ),
      });

      const result = yield* service.fork({
        sourceThreadId: SOURCE_THREAD_ID,
        upToMessageId: null,
        workspace: { kind: "same" },
      });

      expect(result.continuation).toBe("transcript");
      const forked = Option.getOrThrow(yield* snapshots.getThreadDetailById(result.threadId));
      expect(forked.messages.every((entry) => isForkTranscriptMessageId(entry.id))).toBe(true);
    }),
  );

  it.effect("replaces an edited prompt and sends it as the fork's first turn", () =>
    Effect.gen(function* () {
      const snapshots = yield* ProjectionSnapshotQuery.ProjectionSnapshotQuery;
      const service = yield* makeService({ forkConversation: () => Effect.succeed(null) });

      const result = yield* service.fork({
        sourceThreadId: SOURCE_THREAD_ID,
        upToMessageId: MessageId.make("u2"),
        workspace: { kind: "same" },
        prompt: "เพิ่มเทสต์แบบ integration",
      });

      const forked = Option.getOrThrow(yield* snapshots.getThreadDetailById(result.threadId));
      // it.effect's test clock starts at the epoch, so compare without order.
      expect(forked.messages.map((entry) => [entry.role, entry.text])).toHaveLength(3);
      expect(forked.messages.map((entry) => [entry.role, entry.text])).toEqual(
        expect.arrayContaining([
          ["user", "ช่วยแก้บั๊ก"],
          ["assistant", "แก้แล้ว"],
          ["user", "เพิ่มเทสต์แบบ integration"],
        ]),
      );
      // The edited prompt is a live turn, not imported history.
      const edited = forked.messages.find((entry) => entry.text === "เพิ่มเทสต์แบบ integration")!;
      expect(isForkTranscriptMessageId(edited.id)).toBe(false);
      const source = Option.getOrThrow(yield* snapshots.getThreadDetailById(SOURCE_THREAD_ID));
      expect(source.messages.map((entry) => entry.text)).toContain("เพิ่มเทสต์ด้วย");
    }),
  );

  it.effect("rejects unknown messages and running sources", () =>
    Effect.gen(function* () {
      const engine = yield* OrchestrationEngine.OrchestrationEngineService;
      const service = yield* makeService({});
      const missing = yield* Effect.flip(
        service.fork({
          sourceThreadId: SOURCE_THREAD_ID,
          upToMessageId: MessageId.make("nope"),
          workspace: { kind: "same" },
        }),
      );
      expect(missing.reason).toBe("message-not-found");

      yield* engine.dispatch({
        type: "thread.session.set",
        commandId: CommandId.make("fork-source-running"),
        threadId: SOURCE_THREAD_ID,
        session: {
          threadId: SOURCE_THREAD_ID,
          status: "running",
          providerName: "codex",
          providerInstanceId: ProviderInstanceId.make("codex"),
          runtimeMode: "approval-required",
          activeTurnId: null,
          lastError: null,
          updatedAt: "2026-09-22T10:02:00.000Z",
        },
        createdAt: "2026-09-22T10:02:00.000Z",
      });
      const busy = yield* Effect.flip(
        service.fork({
          sourceThreadId: SOURCE_THREAD_ID,
          upToMessageId: null,
          workspace: { kind: "same" },
        }),
      );
      expect(busy.reason).toBe("source-busy");
    }),
  );
});
