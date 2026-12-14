// oxlint-disable effecttsgo/node-builtin-import -- process-local leases resolve native paths without a service environment.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Semaphore from "effect/Semaphore";

/**
 * - `exclusive` excludes holders of the same NodePath.
 * - `checkout` excludes holders of any path inside or above it (file restore).
 * - `shared` excludes only `checkout` holders (project-root turn start).
 * - `git` and `terminal` protect the checkout directory against overlapping exclusive work.
 */
export type WorkspaceLeaseMode = "exclusive" | "checkout" | "shared" | "git" | "terminal";

interface Holder {
  readonly cwds: ReadonlyArray<string>;
  readonly mode: WorkspaceLeaseMode;
  readonly released: Deferred.Deferred<void>;
}

const holders = new Set<Holder>();

const canonicalPath = (cwd: string): string => {
  const resolved = NodePath.resolve(cwd);
  let ancestor = resolved;
  for (;;) {
    try {
      return NodePath.join(
        NodeFS.realpathSync.native(ancestor),
        NodePath.relative(ancestor, resolved),
      );
    } catch (cause) {
      if (
        !(cause instanceof Error) ||
        !("code" in cause) ||
        (cause.code !== "ENOENT" && cause.code !== "ENOTDIR")
      )
        throw cause;
      const parent = NodePath.dirname(ancestor);
      if (parent === ancestor) throw cause;
      ancestor = parent;
    }
  }
};
const inside = (parent: string, child: string) => {
  const relative = NodePath.relative(parent, child);
  return (
    relative === "" ||
    (!NodePath.isAbsolute(relative) &&
      relative !== ".." &&
      !relative.startsWith(`..${NodePath.sep}`))
  );
};
const overlaps = (left: string, right: string) => inside(left, right) || inside(right, left);

const leaseConflicts = (left: Omit<Holder, "released">, right: Omit<Holder, "released">) =>
  left.cwds.some((leftCwd) =>
    right.cwds.some((rightCwd) => {
      if (left.mode === "checkout" || right.mode === "checkout") return overlaps(leftCwd, rightCwd);
      if (left.mode === "exclusive" && right.mode === "exclusive")
        return NodePath.relative(leftCwd, rightCwd) === "";
      if (
        (left.mode === "exclusive" && right.mode !== "shared") ||
        (right.mode === "exclusive" && left.mode !== "shared")
      )
        return overlaps(leftCwd, rightCwd);
      return false;
    }),
  );

/** Several paths are taken together, so one holder never waits on itself. */
export const withWorkspaceLease = <A, E, R>(
  cwd: string | ReadonlyArray<string>,
  effect: Effect.Effect<A, E, R>,
  mode: WorkspaceLeaseMode = "exclusive",
): Effect.Effect<A, E, R> =>
  Effect.uninterruptibleMask((restore) => {
    const request = { cwds: (typeof cwd === "string" ? [cwd] : cwd).map(canonicalPath), mode };
    const acquire: Effect.Effect<Holder> = Effect.suspend(() => {
      for (const holder of holders) {
        if (leaseConflicts(holder, request))
          return restore(Deferred.await(holder.released)).pipe(Effect.andThen(acquire));
      }
      const holder: Holder = { ...request, released: Deferred.makeUnsafe<void>() };
      holders.add(holder);
      return Effect.succeed(holder);
    });
    return Effect.flatMap(acquire, (holder) =>
      restore(effect).pipe(
        Effect.ensuring(
          Effect.suspend(() => {
            holders.delete(holder);
            return Deferred.succeed(holder.released, undefined);
          }),
        ),
      ),
    );
  });

const EXCLUSIVE = Number.MAX_SAFE_INTEGER;

const makeKeyedLease = () => {
  const leases = new Map<string, { semaphore: Semaphore.Semaphore; users: number }>();
  return <A, E, R>(
    cwd: string,
    permits: number,
    effect: Effect.Effect<A, E, R>,
  ): Effect.Effect<A, E, R> =>
    Effect.suspend(() => {
      cwd = canonicalPath(cwd);
      const lease = leases.get(cwd) ?? { semaphore: Semaphore.makeUnsafe(EXCLUSIVE), users: 0 };
      leases.set(cwd, lease);
      lease.users++;
      return lease.semaphore
        .withPermits(permits)(effect)
        .pipe(
          Effect.ensuring(
            Effect.sync(() => {
              lease.users--;
              if (lease.users === 0) leases.delete(cwd);
            }),
          ),
        );
    });
};

const checkoutLease = makeKeyedLease();
const terminalLease = makeKeyedLease();
const turnStartLease = makeKeyedLease();

export const withTurnStartLease = <A, E, R>(
  cwd: string,
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> =>
  withWorkspaceLease(cwd, turnStartLease(cwd, EXCLUSIVE, effect), "shared");

export type WithLocalChanges = <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;

// Publishing can overlap a turn start until it needs to change the checkout.
export const withGitActionLease = <A, E, R>(
  cwd: string,
  run: (local: WithLocalChanges) => Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> =>
  withWorkspaceLease(
    cwd,
    checkoutLease(
      cwd,
      EXCLUSIVE,
      run((effect) => turnStartLease(cwd, 1, effect)),
    ),
    "git",
  );

export const withGitCheckoutLease = <A, E, R>(
  cwd: string,
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> =>
  withWorkspaceLease(cwd, turnStartLease(cwd, 1, checkoutLease(cwd, EXCLUSIVE, effect)), "git");

export const withTerminalLease = <A, E, R>(
  cwd: string,
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> =>
  withWorkspaceLease(
    cwd,
    turnStartLease(cwd, 1, terminalLease(cwd, EXCLUSIVE, effect)),
    "terminal",
  );
