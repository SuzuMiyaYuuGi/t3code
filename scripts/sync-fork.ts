#!/usr/bin/env node
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Clock from "effect/Clock";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command, Flag } from "effect/cli";

import { git } from "./check-changed.ts";

class SyncError extends Schema.TaggedError<SyncError>()("SyncError", {
  message: Schema.String,
}) {}

const run = (...args: string[]) =>
  git(".", args).pipe(Effect.map((data) => data.toString().trim()));

const forkUrl =
  /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)SuzuMiyaYuuGi\/t3code(?:\.git)?\/?$/i;
const sourceUrl = "https://github.com/Type-Delta/t3code.git";

const fetchHeads = Effect.fn("syncFork.fetchHeads")(function* (source: "main" | "dev") {
  for (const options of [[], ["--push"]]) {
    const url = yield* run("remote", "get-url", "--all", ...options, "origin");
    if (!forkUrl.test(url)) {
      return yield* new SyncError({
        message: "origin ต้องชี้ไปที่ SuzuMiyaYuuGi/t3code เพียงแห่งเดียวทั้งขารับและขาส่ง",
      });
    }
  }
  if (yield* run("status", "--porcelain", "--untracked-files=normal")) {
    return yield* new SyncError({ message: "ยังมีงานค้างในโฟลเดอร์นี้ ให้เก็บงานก่อนรวมโค้ด" });
  }
  const forkRef = "refs/remotes/origin/main";
  const sourceRef = `refs/remotes/type-delta/${source}`;
  yield* run("fetch", "--no-tags", "origin", `refs/heads/main:${forkRef}`);
  yield* run("fetch", "--no-tags", sourceUrl, `refs/heads/${source}:${sourceRef}`);
  const ours = yield* run("rev-parse", forkRef);
  const theirs = yield* run("rev-parse", sourceRef);
  yield* Console.log(`origin/main ${ours}\nType-Delta/${source} ${theirs}`);
  return { ours, theirs };
});

export const prepare = Effect.fn("syncFork.prepare")(function* (source: "main" | "dev") {
  const { ours, theirs } = yield* fetchHeads(source);
  if ((yield* run("merge-base", ours, theirs)) === theirs) {
    return yield* Console.log("main ของเรารวมรุ่นนี้แล้ว");
  }
  const stamp = yield* Clock.currentTimeMillis;
  const backup = `backup/before-type-delta-${stamp}`;
  yield* run("branch", "--no-track", backup, ours);
  yield* run("switch", "--no-track", "-c", `sync/type-delta-${source}-${stamp}`, ours);
  yield* Console.log(`สำรองไว้ที่ ${backup} ตรวจ git status และทำตาม FORK.md ก่อนยืนยันการรวมโค้ด`);
  yield* run("merge", "--no-ff", "--no-commit", "--no-autostash", theirs);
});

const section = (log: string, heading: RegExp) => log.split(heading)[1]?.split(/^## /m)[0] ?? "";

const divergences = (log: string) => {
  const ids = new Set<string>();
  const entries = section(log, /^## Divergence Log\s*$/m);
  for (const match of entries.matchAll(/^### DL(\d{3})(?:[–-]DL(\d{3}))?\b/gm)) {
    for (let n = Number(match[1]); n <= Number(match[2] ?? match[1]); n++) {
      ids.add(`DL${String(n).padStart(3, "0")}`);
    }
  }
  return ids;
};

export const publish = Effect.fn("syncFork.publish")(function* (
  source: "main" | "dev",
  reviewed: string,
) {
  const { ours, theirs } = yield* fetchHeads(source);
  const head = yield* run("rev-parse", "HEAD");
  if (head === reviewed && ours === reviewed) {
    return yield* Console.log(`origin/main อยู่ที่ ${reviewed} แล้ว จึงไม่ส่งซ้ำ`);
  }
  const commit = yield* run("--no-replace-objects", "cat-file", "commit", head);
  const parents = commit.split("\n\n", 1)[0]?.match(/^parent .+$/gm);
  if (head !== reviewed || parents?.join("\n") !== `parent ${ours}\nparent ${theirs}`) {
    return yield* new SyncError({
      message: "ตรวจ SHA อีกครั้ง ต้องรวม Type-Delta เข้ากับ main ล่าสุดของเราใน commit เดียวตามลำดับนี้",
    });
  }
  const before = yield* run("show", `${ours}:FORK.md`);
  const after = yield* run("show", `${reviewed}:FORK.md`);
  const original = divergences(before);
  if (original.size === 0) {
    return yield* new SyncError({ message: "ไม่พบรายการฟังก์ชันใน FORK.md ของ main" });
  }
  const missing = original.difference(divergences(after));
  if (missing.size > 0) {
    return yield* new SyncError({
      message: `รายการฟังก์ชันหายไปจาก FORK.md ได้แก่ ${[...missing].join(", ")}`,
    });
  }
  const entry = section(after, /^## Merge History\s*$/m).split(/^### /m)[1];
  if (!entry?.includes(ours) || !entry.includes(theirs)) {
    return yield* new SyncError({
      message: "บันทึก SHA เต็มของทั้งสองฝั่งและผลทดสอบในรายการแรกของ Merge History",
    });
  }
  // The raw first parent above guarantees a fast-forward. The explicit lease also rejects
  // a concurrent rewind to an older ancestor, which a plain fast-forward push would accept.
  yield* run(
    "-c",
    "remote.origin.mirror=false",
    "push",
    "--no-follow-tags",
    `--force-with-lease=refs/heads/main:${ours}`,
    "origin",
    `${reviewed}:refs/heads/main`,
  );
  const remote = yield* run("ls-remote", "--refs", "origin", "refs/heads/main");
  if (remote !== `${reviewed}\trefs/heads/main`) {
    return yield* new SyncError({
      message: "ตรวจสอบ main บน GitHub อีกครั้ง เพราะ SHA หลังส่งไม่ตรงกับชุดที่ตรวจ",
    });
  }
  yield* Console.log(`ยืนยัน origin/main ${reviewed} แล้ว`);
});

const source = Flag.Literals("source", ["main", "dev"]).pipe(Flag.withDefault("main" as const));
const command = Command.make("sync-fork").pipe(
  Command.withSubcommands([
    Command.make("prepare", { source }, (args) => prepare(args.source)),
    Command.make(
      "publish",
      {
        source,
        reviewed: Flag.String("reviewed").pipe(
          Flag.withSchema(Schema.String.check(Schema.isPattern(/^[0-9a-f]{40}$/))),
        ),
      },
      (args) => publish(args.source, args.reviewed),
    ),
  ]),
);

if (import.meta.main) {
  Command.run(command, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
