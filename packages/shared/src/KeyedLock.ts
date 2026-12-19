import * as Effect from "effect/Effect";
import * as FiberSet from "effect/FiberSet";
import type * as Scope from "effect/Scope";
import * as Semaphore from "effect/Semaphore";

import { Quiescence } from "./Quiescence.ts";

export interface KeyedLock<Key> {
  readonly withLock: <A, E, R>(key: Key, effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
  readonly activeKeys: Effect.Effect<ReadonlyArray<Key>>;
}

interface LockEntry {
  readonly semaphore: Semaphore.Semaphore;
  readonly users: number;
}

/**
 * Not reentrant: taking a key while already holding it deadlocks.
 */
export const make = Effect.fn("KeyedLock.make")(function* <Key>(): Effect.fn.Return<
  KeyedLock<Key>
> {
  const locks = yield* Effect.sync(() => new Map<Key, LockEntry>());

  const acquire = (key: Key) =>
    Effect.flatMap(Semaphore.make(1), (candidate) =>
      Effect.sync(() => {
        const existing = locks.get(key);
        const semaphore = existing?.semaphore ?? candidate;
        locks.set(key, { semaphore, users: (existing?.users ?? 0) + 1 });
        return semaphore;
      }),
    );

  const release = (key: Key) =>
    Effect.sync(() => {
      const existing = locks.get(key);
      if (existing === undefined) return;
      if (existing.users === 1) {
        locks.delete(key);
      } else {
        locks.set(key, { ...existing, users: existing.users - 1 });
      }
    });

  return {
    withLock: (key, effect) =>
      Effect.acquireUseRelease(
        acquire(key),
        (semaphore) => semaphore.withPermit(effect),
        () => release(key),
      ),
    activeKeys: Effect.sync(() => Array.from(locks.keys())),
  } satisfies KeyedLock<Key>;
});

export interface KeyedRunner<Key> {
  /** Forks `effect` to run once every effect passed earlier for `key` has finished. */
  readonly run: <R>(
    key: Key,
    effect: Effect.Effect<void, never, R>,
  ) => Effect.Effect<void, never, R>;
}

/**
 * A stream consumer can queue reactions without blocking other keys. Only the head of each
 * queue counts as busy, so its wait for external work parks the whole queue.
 */
export const makeRunner = Effect.fn("KeyedLock.makeRunner")(function* <Key>(): Effect.fn.Return<
  KeyedRunner<Key>,
  never,
  Scope.Scope
> {
  const pending = new Map<Key, Array<Effect.Effect<void>>>();
  const fibers = yield* FiberSet.make<void, never>();
  const quiescence = yield* Quiescence;
  return {
    run: <R>(key: Key, effect: Effect.Effect<void, never, R>) =>
      Effect.flatMap(Effect.context<R>(), (context) => {
        const task = Effect.provideContext(effect, context);
        const current = pending.get(key);
        if (current !== undefined) {
          current.push(task);
          return Effect.void;
        }
        const queue = [task];
        pending.set(key, queue);
        const release = quiescence.enqueue();
        const clear = Effect.sync(() => {
          if (pending.get(key) === queue) pending.delete(key);
          release();
        });
        const take = Effect.sync(() => {
          const next = queue.shift();
          if (next === undefined) pending.delete(key);
          return next;
        });
        const drain = quiescence.busy(
          Effect.gen(function* () {
            release();
            for (let next = yield* take; next !== undefined; next = yield* take) {
              yield* next.pipe(Effect.ignoreCause({ log: true }));
            }
          }).pipe(Effect.ensuring(clear)),
        );
        return FiberSet.run(fibers, drain, { startImmediately: true }).pipe(
          Effect.tap((fiber) => (fiber.pollUnsafe() === undefined ? Effect.void : clear)),
          Effect.asVoid,
        );
      }).pipe(Effect.uninterruptible),
  } satisfies KeyedRunner<Key>;
});
