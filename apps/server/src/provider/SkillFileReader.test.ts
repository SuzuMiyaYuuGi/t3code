import * as HostProcess from "@t3tools/shared/HostProcess";
import { assert, describe, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { SERVER_SKILL_FILE_MAX_BYTES } from "@t3tools/contracts";
import { readAdvertisedSkillFile } from "./SkillFileReader.ts";

const skill = (path: string) => ({ name: "demo", path, enabled: true });
describe("readAdvertisedSkillFile", () => {
  it.effect(
    "reads only an advertised SKILL.md and rejects unlisted, non-skill, oversized and symlink targets",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "t3-skill-read-" });
        const folder = path.join(root, "skill");
        yield* fs.makeDirectory(folder);
        const file = path.join(folder, "SKILL.md");
        yield* fs.writeFileString(file, "# Demo");
        const other = path.join(root, "other.txt");
        yield* fs.writeFileString(other, "other");
        const providers = [{ skills: [skill(folder), skill(file), skill(other)] }] as never;
        assert.equal((yield* readAdvertisedSkillFile(providers, folder)).contents, "# Demo");
        assert.equal((yield* readAdvertisedSkillFile(providers, file)).contents, "# Demo");
        assert.equal(
          (yield* Effect.flip(readAdvertisedSkillFile(providers, path.join(root, "missing"))))._tag,
          "ServerReadSkillError",
        );
        assert.equal(
          (yield* Effect.flip(readAdvertisedSkillFile(providers, other)))._tag,
          "ServerReadSkillError",
        );
        yield* fs.writeFileString(file, "x".repeat(SERVER_SKILL_FILE_MAX_BYTES + 1));
        assert.equal(
          (yield* Effect.flip(readAdvertisedSkillFile(providers, folder)))._tag,
          "ServerReadSkillError",
        );
        if ((yield* HostProcess.Platform) !== "win32") {
          yield* fs.remove(file);
          yield* fs.symlink(other, file);
          assert.equal(
            (yield* Effect.flip(readAdvertisedSkillFile(providers, folder)))._tag,
            "ServerReadSkillError",
          );
        }
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
