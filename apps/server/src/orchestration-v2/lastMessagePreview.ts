/** Enough source text for the preview after code blocks and link targets are dropped. */
export const LAST_MESSAGE_PREVIEW_SOURCE_CHARS = 2_000;
const PREVIEW_MAX_CHARS = 140;

/**
 * The start of an assistant message as one line of plain text, for sidebar cards.
 * shortcut: regex stripping, not a Markdown parser; upgrade if previews show stray syntax.
 */
export function lastMessagePreview(text: string | null): string | null {
  if (text === null) return null;
  const plain = text
    .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[^\n]*$|(?![\s\S]))/gm, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>\n]+>/g, "")
    .replace(/^ {0,3}(?:#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+|\d+[.)][ \t]+)/gm, "")
    .replace(/(`+)([^`]*?)\1/g, "$2")
    .replace(/(\*\*|__|\*|_|~~)(\S(?:[^\n]*?\S)?)\1/g, "$2")
    .replace(/\s+/g, " ")
    .trim();
  if (plain === "") return null;
  const chars = Array.from(plain);
  return chars.length <= PREVIEW_MAX_CHARS
    ? plain
    : `${chars
        .slice(0, PREVIEW_MAX_CHARS - 1)
        .join("")
        .trimEnd()}…`;
}
