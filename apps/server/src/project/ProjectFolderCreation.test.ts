import { assert, describe, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { createProjectFolder, folderNameProblem } from "./ProjectFolderCreation.ts";

describe("folderNameProblem", () => {
  it("accepts ordinary names", () => {
    assert.isNull(folderNameProblem("my-app"));
    assert.isNull(folderNameProblem("โปรเจกต์ ใหม่"));
  });

  it("refuses empty, dot, separator, reserved and over-long names", () => {
    for (const name of ["", "   ", ".", "..", "a/b", "a\\b", "../x", "a:b", "a*b", "a\u0001b"]) {
      assert.isNotNull(folderNameProblem(name), name);
    }
    assert.isNotNull(folderNameProblem("x".repeat(256)));
    assert.isNull(folderNameProblem("x".repeat(255)));
  });
});

describe("createProjectFolder", () => {
  it.effect("creates an empty folder in the default parent and refuses one that exists", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-new-folder-" });

      const created = yield* createProjectFolder({ name: " app " }, root);
      assert.equal(created.path, path.join(root, "app"));
      assert.deepEqual(yield* fileSystem.readDirectory(created.path), []);
      assert.isFalse(yield* fileSystem.exists(path.join(created.path, ".git")));

      const again = yield* Effect.flip(createProjectFolder({ name: "app" }, root));
      assert.include(again.message, "already exists");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("creates a missing default parent, such as a configured location", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const base = yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-new-folder-" });
      const location = path.join(base, "configured", "nested");

      const created = yield* createProjectFolder({ name: "app" }, location);
      assert.equal(created.path, path.join(location, "app"));
      assert.isTrue(yield* fileSystem.exists(created.path));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("uses an explicit parent instead of the default", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const parent = yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-new-folder-" });
      const unused = path.join(parent, "unused-default");

      const created = yield* createProjectFolder({ parentPath: parent, name: "app" }, unused);
      assert.equal(created.path, path.join(parent, "app"));
      assert.isFalse(yield* fileSystem.exists(unused));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "refuses bad names, relative parents, and missing explicit parents without writing",
    () =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const parent = yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-new-folder-" });

        const traversal = yield* Effect.flip(createProjectFolder({ name: ".." }, parent));
        assert.include(traversal.message, "cannot be");
        const nested = yield* Effect.flip(createProjectFolder({ name: "a/b" }, parent));
        assert.include(nested.message, "cannot contain");
        const relative = yield* Effect.flip(createProjectFolder({ name: "app" }, "relative/dir"));
        assert.include(relative.message, "absolute");
        const missing = yield* Effect.flip(
          createProjectFolder({ parentPath: path.join(parent, "missing"), name: "app" }, parent),
        );
        assert.include(missing.message, "does not exist");
        assert.deepEqual(yield* fileSystem.readDirectory(parent), []);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
