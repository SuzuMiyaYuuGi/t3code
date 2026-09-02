/** Hard cap for structured text-generation output retained in memory. */
export const TEXT_GENERATION_OUTPUT_CHAR_LIMIT = 64_000;

export interface BoundedText {
  readonly text: string;
  readonly exceeded: boolean;
}

/** Append streamed model output while retaining at most the configured number of characters. */
export function appendBoundedText(
  current: BoundedText,
  chunk: string,
  maxChars = TEXT_GENERATION_OUTPUT_CHAR_LIMIT,
): BoundedText {
  if (current.exceeded) return current;
  const remaining = maxChars - current.text.length;
  if (chunk.length <= remaining) {
    return { text: current.text + chunk, exceeded: false };
  }
  return {
    text: current.text + chunk.slice(0, Math.max(0, remaining)),
    exceeded: true,
  };
}

/** Collect text parts without ever constructing an unbounded intermediate string. */
export function collectBoundedText(
  chunks: Iterable<string>,
  maxChars = TEXT_GENERATION_OUTPUT_CHAR_LIMIT,
): BoundedText {
  let result: BoundedText = { text: "", exceeded: false };
  for (const chunk of chunks) {
    result = appendBoundedText(result, chunk, maxChars);
    if (result.exceeded) break;
  }
  return result;
}
