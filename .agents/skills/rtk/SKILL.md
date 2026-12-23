---
name: rtk
description: Token-reduction CLI proxy and command-output awareness workflow from RTK (Rust Token Killer). Condenses output of dev commands (git, test runners, build tools, linters, file listings) to keep every signal while dropping noisy boilerplate. Use when the `rtk` CLI is available on PATH or when setting up RTK hooks/rules for coding agents.
license: Apache-2.0 (CLI) / BUSL-1.1 (rtk-engine)
metadata:
  source: https://github.com/rtk-ai/rtk
  version: "0.49.0"
---

# RTK (Rust Token Killer)

Installed from `https://github.com/rtk-ai/rtk` (RTK AI Labs, CLI Apache-2.0 + `rtk-engine` BUSL-1.1).

RTK is a CLI proxy that filters shell command output before coding agents read it—preserving exit codes and key signals (errors, failures, summaries) while dropping verbose noise.

## Availability Check & Graceful Degradation

Before prefixing commands with `rtk`, verify whether the binary is available on `PATH` (e.g. `command -v rtk`).

- **When `rtk` IS installed on `PATH`**: Follow `references/rtk-awareness-full.md`:
  - Prefix external programs with `rtk`: `rtk git status`, `rtk npm run build`, `rtk ls src/`.
  - Keep prefixes inside chains: `rtk git add . && rtk git commit -m "msg"`.
  - **Never** prefix shell builtins or keywords (`test`, `[`, `read`, `cd`, `echo`, `export`, `eval`, `source`, `printf`) or shadowed `env`.
  - Re-run a command as `rtk bypass <cmd>` only when condensed output is unusable (empty when output was clearly expected, contradicting its exit code, or garbled).
  - Use `RTK_DISABLED=1 <cmd>` to skip RTK for a single command.
- **When `rtk` is NOT installed on `PATH`** (such as in fresh hosted containers): Run commands normally without the `rtk` prefix—never fail a task waiting on `rtk`.

## Useful Meta Commands (when CLI is installed)

- `rtk gain` / `rtk gain --history` — token savings summary overall and per command.
- `rtk discover` — find past commands RTK could have condensed.
- `rtk bypass <cmd>` — run a command unfiltered while still tracking it.
- `rtk init -g` — interactive setup to register hooks for supported agents (Claude Code, Cursor, Gemini CLI, Codex, Antigravity, Cline, Windsurf, OpenCode, etc.).

## References

- `references/rtk-awareness.md` — concise awareness prompt (for hook-enabled agents)
- `references/rtk-awareness-high.md` — awareness prompt with meta commands
- `references/rtk-awareness-full.md` — full prompt-level rules (prefixing + builtins exclusion)
- `references/hooks.md` — hook contracts, rewrite registry, compound commands, and graceful degradation
- `references/antigravity.md` — Antigravity plugin/hook integration details
- `references/install.md` — CLI installation options (Homebrew, winget, shell installer, Cargo)
