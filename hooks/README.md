# Trigger & Usage-Logging Hooks

Optional deterministic hooks for **Claude Code** and **OpenAI Codex** backed by one stdlib-only Python 3 script (`databricks_skills_hook.py`).

> **Using OMP or Pi?** See [`extensions/README.md`](../extensions/README.md) for the native TypeScript extension and package install (`omp plugin install` / `pi install`).

## What It Does

1. **`SessionStart`** — Detects Databricks workspaces (`databricks.yml`, `databricks.yaml`, `.databricks/` in `cwd` or one level down, or Databricks SDK/Connect/AppKit dependencies in `pyproject.toml`, `requirements.txt`, or `package.json`) at startup/resume/compaction and injects a one-line `additionalContext` nudge pointing to `index.md` and `databricks.md`.
2. **`PreToolUse`** *(optional, useful for polyglot/monorepos and CLI-only sessions)* — Watches file/patch/shell inputs for `databricks` CLI commands, `databricks.yml`/`databricks.yaml`, `.databricks/`, Databricks-named code/config files, or `DATABRICKS_HOST`/`DATABRICKS_CONFIG_PROFILE` and injects the same nudge **at most once per session**.
3. **`PostToolUse`** *(silent, zero model tokens)* — Logs bundle reads to `~/.local/state/databricks-skills/usage.jsonl` (`hook_nudged`, `router_loaded`, `index_read`, `baseline_read`, `guide_read`, `reference_read`). Only explicit file-read commands (`cat`, `sed`, `head`, `tail`, `nl`, `bat`, `less`, `more`) are counted on Bash; broad searches (`rg`, `grep`, `find`) are excluded.

## Setup

### Automatic via APM (Recommended)

`hooks/hooks.json` is discovered automatically by `apm install`:

- **Claude Code** (`target: claude`): merged into `.claude/settings.json` with script copied to `.claude/hooks/databricks-skills/databricks_skills_hook.py`.
- **Codex** (`target: codex`): merged into `.codex/hooks.json` (when `.codex/` exists) with script copied to `.codex/hooks/databricks-skills/databricks_skills_hook.py`.

### Manual Setup

Replace `/PATH/TO/databricks-skills` with your installed skill path (e.g. `~/.agents/skills/databricks-skills`, `~/.claude/skills/databricks-skills`, or your local checkout):

- **Claude Code**: merge [`examples/claude-settings.json`](examples/claude-settings.json) into `~/.claude/settings.json` (or `.claude/settings.json`).
- **Codex**: merge [`examples/codex-hooks.json`](examples/codex-hooks.json) into `~/.codex/hooks.json` (or `.codex/hooks.json`), then review and trust via `/hooks`.

## Environment Overrides

- `DATABRICKS_SKILLS_ROOT` — Override the resolved bundle root path (defaults to the parent directory of `hooks/`).
- `DATABRICKS_SKILLS_LOG_DIR` — Override where `usage.jsonl` is stored (defaults to `~/.local/state/databricks-skills`).

## Viewing the Feedback Report

```sh
python3 /PATH/TO/databricks-skills/scripts/usage_report.py
```
