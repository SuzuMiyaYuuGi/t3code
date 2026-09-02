import { isProviderSendTurnSupportedImageMimeType } from "@t3tools/contracts";

/** Images keep the existing inline-attachment path; anything else is referenced by path. */
export function isComposerImageDrop(file: { readonly type: string }): boolean {
  return isProviderSendTurnSupportedImageMimeType(file.type);
}

function normalizeSeparators(value: string): string {
  return value.replaceAll("\\", "/").replace(/\/+$/, "");
}

/**
 * Path to mention for a dropped file. Files inside the project are referenced
 * relative to it so the mention matches what `@` produces; anything outside
 * keeps its absolute path, which the agent can still open.
 */
export function workspaceRelativeDropPath(
  absolutePath: string,
  workspaceRoot: string | null | undefined,
): string {
  const filePath = normalizeSeparators(absolutePath);
  const root = workspaceRoot ? normalizeSeparators(workspaceRoot) : "";
  if (root.length === 0) return filePath;
  const prefix = `${root}/`;
  // Windows paths are case-insensitive, and the drop and the project root can
  // disagree on drive-letter case even when they are the same directory.
  const matchesRoot = filePath.slice(0, prefix.length).toLowerCase() === prefix.toLowerCase();
  return matchesRoot ? filePath.slice(prefix.length) : filePath;
}

/** A dropped file the prompt references by path instead of by content. */
export interface ComposerFileReference {
  readonly id: string;
  readonly path: string;
  readonly name: string;
}

/**
 * Append the attached file paths to the outgoing prompt as file links, so the
 * agent receives them exactly as it would a typed `@` mention.
 */
export function appendFileReferencesToPrompt(
  text: string,
  references: ReadonlyArray<ComposerFileReference>,
  serialize: (path: string) => string,
): string {
  if (references.length === 0) return text;
  const links = references.map((reference) => serialize(reference.path)).join(" ");
  return text.trim().length === 0 ? links : `${text}\n\n${links}`;
}
