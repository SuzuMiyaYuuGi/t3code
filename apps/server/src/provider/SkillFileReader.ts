// FileSystem.open does not expose O_NOFOLLOW or the file descriptor identity needed here.
// oxlint-disable-next-line effecttsgo/node-builtin-import -- Reject symlinks during the open itself.
import * as NodeFS from "node:fs";
// oxlint-disable-next-line effecttsgo/node-builtin-import -- Compare lstat and fstat on the opened descriptor.
import * as NodeFSP from "node:fs/promises";
import * as Path from "effect/Path";
import {
  SERVER_SKILL_FILE_MAX_BYTES,
  ServerReadSkillError,
  type ServerProvider,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";

/** Read only the SKILL.md of a currently advertised skill. A symlinked file cannot escape its skill folder. */
export const readAdvertisedSkillFile = (
  providers: ReadonlyArray<Pick<ServerProvider, "skills" | "workspaceSnapshots">>,
  requested: string,
) =>
  Path.Path.use((path) =>
    Effect.tryPromise({
      try: async () => {
        const listed = providers.some(
          (p) =>
            p.skills.some((s) => s.path === requested) ||
            (p.workspaceSnapshots ?? []).some((snapshot) =>
              snapshot.skills.some((s) => s.path === requested),
            ),
        );
        if (!listed || !path.isAbsolute(requested))
          throw new Error("No installed skill has this path.");
        const stat = await NodeFSP.stat(requested);
        const folder = stat.isDirectory()
          ? await NodeFSP.realpath(requested)
          : await NodeFSP.realpath(path.dirname(requested));
        const file = stat.isDirectory()
          ? path.join(folder, "SKILL.md")
          : path.join(folder, path.basename(requested));
        if (path.basename(file) !== "SKILL.md")
          throw new Error("The skill is not a SKILL.md file.");
        const link = await NodeFSP.lstat(file);
        if (!link.isFile() || link.isSymbolicLink())
          throw new Error("The skill file is not a regular file.");
        const resolved = await NodeFSP.realpath(file);
        if (path.dirname(resolved) !== folder)
          throw new Error("The skill file is outside its folder.");
        const handle = await NodeFSP.open(
          resolved,
          NodeFS.constants.O_RDONLY | (NodeFS.constants.O_NOFOLLOW ?? 0),
        );
        try {
          const info = await handle.stat();
          if (!info.isFile() || info.dev !== link.dev || info.ino !== link.ino)
            throw new Error("The skill file changed while opening.");
          if (info.size > SERVER_SKILL_FILE_MAX_BYTES)
            throw new Error("The skill file is too large.");
          const bytes = Buffer.alloc(SERVER_SKILL_FILE_MAX_BYTES + 1);
          let offset = 0;
          while (offset < bytes.length) {
            const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
            if (bytesRead === 0) break;
            offset += bytesRead;
          }
          if (offset > SERVER_SKILL_FILE_MAX_BYTES) throw new Error("The skill file is too large.");
          return { path: resolved, contents: bytes.subarray(0, offset).toString("utf8") };
        } finally {
          await handle.close();
        }
      },
      catch: (cause) =>
        new ServerReadSkillError({ message: "Could not read the advertised skill file.", cause }),
    }),
  );
