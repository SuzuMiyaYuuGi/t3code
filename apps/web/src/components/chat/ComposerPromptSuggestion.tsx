interface ComposerPromptSuggestionProps {
  readonly suggestion: string;
  readonly onAccept: () => void;
}

/** A non-editable ghost prompt layered into an otherwise empty composer. */
export function ComposerPromptSuggestion(props: ComposerPromptSuggestionProps) {
  return (
    <div
      data-testid="composer-prompt-suggestion"
      className="pointer-events-none absolute inset-0 flex max-h-50 min-h-17.5 flex-col gap-1"
      aria-live="polite"
      aria-atomic="true"
    >
      {/* Only the text clips; the action lives in its own flex region so a long
          Thai or RTL suggestion in a narrow pane can never hide it. */}
      <div className="min-h-0 flex-1 overflow-hidden whitespace-pre-wrap wrap-break-word leading-relaxed text-secondary-label">
        <span dir="auto" className="[unicode-bidi:plaintext]">
          {props.suggestion}
        </span>
      </div>
      <div className="flex shrink-0 justify-start">
        <button
          type="button"
          className="pointer-events-auto inline-flex min-h-6 items-center rounded-sm text-xs text-muted-foreground underline decoration-border underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onPointerDown={(event) => event.preventDefault()}
          onClick={props.onAccept}
          aria-label="Use suggested prompt"
        >
          Tab to use
        </button>
      </div>
    </div>
  );
}
