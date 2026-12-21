import {
  OrchestrationDispatchCommandError,
  PROJECT_FOLDER_NAME_MAX_LENGTH,
  type ProjectCreateFolderInput,
  type ProjectCreateFolderResult,
} from "@t3tools/contracts";
import { expandHomePath } from "@t3tools/provider-core/server/pathExpansion";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

// Characters Windows forbids are refused on every host, so the folder still works when copied there.
const INVALID_FOLDER_NAME_CHARACTERS = /[<>:"/\\|?*\u0000-\u001f]/u;

/** Why `name` cannot name a new folder, or null when it can. */
export function folderNameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "Enter a folder name.";
  if (trimmed.length > PROJECT_FOLDER_NAME_MAX_LENGTH) {
    return `A folder name can be at most ${PROJECT_FOLDER_NAME_MAX_LENGTH} characters.`;
  }
  if (trimmed === "." || trimmed === "..") return "A folder name cannot be . or ..";
  if (INVALID_FOLDER_NAME_CHARACTERS.test(trimmed)) {
    return 'A folder name cannot contain / \\ : * ? " < > | or control characters.';
  }
  return null;
}

const fail = (message: string, cause?: unknown) =>
  Effect.fail(new OrchestrationDispatchCommandError({ message, cause }));

/**
 * Creates one empty folder and never reuses one. Without `input.parentPath` it goes in
 * `defaultParent` (the `newFolderLocation` setting or the new-projects root), created if missing;
 * an explicit parent must already exist.
 */
export const createProjectFolder = Effect.fn("ProjectFolderCreation.createProjectFolder")(
  function* (input: ProjectCreateFolderInput, defaultParent: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const problem = folderNameProblem(input.name);
    if (problem !== null) return yield* fail(problem);
    const rawParent = input.parentPath ?? defaultParent;
    const parentPath = expandHomePath(rawParent.trim(), yield* HostProcess.HomeDirectory);
    if (!path.isAbsolute(parentPath)) {
      return yield* fail(`The parent folder must be an absolute path: ${rawParent}`);
    }
    const parent = path.resolve(parentPath);
    if (input.parentPath === undefined) {
      yield* fileSystem
        .makeDirectory(parent, { recursive: true })
        .pipe(Effect.catch((cause) => fail(`Failed to create the folder ${parent}.`, cause)));
    }
    const parentInfo = yield* fileSystem.stat(parent).pipe(Effect.option);
    if (parentInfo._tag === "None" || parentInfo.value.type !== "Directory") {
      return yield* fail(`The parent folder does not exist: ${parent}`);
    }
    const folder = path.join(parent, input.name.trim());
    // Non-recursive, so an existing folder fails instead of being taken over.
    yield* fileSystem
      .makeDirectory(folder)
      .pipe(
        Effect.catch((cause) =>
          cause.reason._tag === "AlreadyExists"
            ? fail(`A file or folder named "${input.name.trim()}" already exists in ${parent}.`)
            : fail(`Failed to create the folder ${folder}.`, cause),
        ),
      );
    return { path: folder } satisfies ProjectCreateFolderResult;
  },
);
