@AGENTS.md

# Subagent rules

- Before spawning ANY subagent/agent, use the `model-catalog` skill (`$model-catalog`) to pick the model and effort. Always set both explicitly; never leave them on auto/default.
- Do not give a subagent effort above `high` unless the task genuinely needs it. `xhigh`/`max` are the exception, and you must state why.
- In Claude Code / T3 Claude threads the native `Agent` tool has NO effort parameter and inherits the parent thread's effort (often `xhigh`). Never use `subagent_type: general-purpose`/`claude` for delegated work; use the pinned types instead: `fable-medium`, `fable-high`, `opus-medium`, `opus-high`, `sonnet-medium` (defined in `~/.claude/agents/`). For gpt models use `mcp__t3-code__create_thread` or the codex-subagent skill with effort set explicitly.
- When spawning a subagent/agent with `opus-5` (`claude-opus-5`), effort MUST be `medium` or `high` only. Never `low`, `xhigh`, `max`, or any other level.

# Diagram rules

- Whenever you produce a flow, workflow, sequence, data-flow, state, or system architecture diagram, use the `archify` skill (`$archify`). Do not hand-write Mermaid/ASCII/SVG diagrams instead.
