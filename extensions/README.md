# OMP & Pi Extension

First-class TypeScript extension (`databricks-skills.ts`) for **OMP** (`@oh-my-pi/pi-coding-agent`) and **Pi** (`@earendil-works/pi-coding-agent` / `@mariozechner/pi-coding-agent`), with zero runtime dependencies beyond Node.js built-ins.

This repository ships a root [`package.json`](../package.json) with both `omp` and `pi` manifests so it can be installed directly as a package or plugin.

## What It Does

1. **Databricks workspace nudge (`before_agent_start`)** — Detects Databricks workspaces (`databricks.yml`, `databricks.yaml`, `.databricks/` in `cwd` or one level down, or Databricks SDK/Connect/AppKit dependencies in `pyproject.toml`, `requirements.txt`, or `package.json`) on session start, compaction, clear, switch, or tree navigation and injects a hidden nudge pointing to `index.md` and `databricks.md`.
2. **Polyglot repo fallback (`tool_call`)** — Watches `read`, `edit`, `write`, `bash`, `ast_grep`, and `ast_edit` inputs for `databricks` CLI commands, `databricks.yml`/`databricks.yaml`, `.databricks/`, Databricks-named code/config files, or `DATABRICKS_HOST`/`DATABRICKS_CONFIG_PROFILE` and injects the same nudge **at most once per context window** (via `additionalContext` on OMP and a hidden `steer` message on Pi).
3. **Silent usage telemetry (`tool_result`)** — Logs bundle reads (`read`, including OMP `skill://databricks-skills/...` URIs and line selectors, plus explicit `bash` reads via `cat`, `sed`, `head`, `tail`, `nl`, `bat`, `less`, `more`) to `~/.local/state/databricks-skills/usage.jsonl` with `harness: "omp"` or `"pi"`, compatible with [`scripts/usage_report.py`](../scripts/usage_report.py).

## Setup

### Pi (`pi`)

Install the repository directly as a Pi package (registers both the extension and `SKILL.md`):

```sh
# Global (~/.pi/agent/settings.json)
pi install git:github.com/AvogadroSG1/databricks-skills

# Project-local (.pi/settings.json)
pi install -l git:github.com/AvogadroSG1/databricks-skills

# From a local checkout
pi install /PATH/TO/databricks-skills

# One-shot trial without modifying settings
pi -e /PATH/TO/databricks-skills
```

### OMP (`omp`)

Install the repository directly as an OMP plugin:

```sh
# Global plugin install from GitHub
omp plugin install git:github.com/AvogadroSG1/databricks-skills

# Link a local checkout
omp plugin link /PATH/TO/databricks-skills

# One-shot trial
omp -e /PATH/TO/databricks-skills
```

> **Optional `skill://databricks-skills` catalog entry in OMP:** Installing the plugin already gives you the full bundle, automatic nudges, and telemetry. If you also want `skill://databricks-skills` in OMP's skill catalog, symlink or install the repo into `~/.omp/agent/skills/databricks-skills` (or `~/.agents/skills/databricks-skills`).

### Manual Single-File Drop-In

If you prefer to copy `extensions/databricks-skills.ts` into an auto-discovered extensions directory instead of installing the package:

- **OMP**: copy `extensions/databricks-skills.ts` into `~/.omp/agent/extensions/` (global) or `.omp/extensions/` (project-local).
- **Pi**: copy `extensions/databricks-skills.ts` into `~/.pi/agent/extensions/` (global) or `.pi/extensions/` (project-local).

When run standalone outside the repo, the extension automatically discovers the `databricks-skills` bundle in `.agents/skills/databricks-skills`, `.claude/skills/databricks-skills`, `.omp/skills/databricks-skills`, `.omp/agent/skills/databricks-skills`, `.pi/skills/databricks-skills`, or `.pi/agent/skills/databricks-skills` (project-local or under `~`), or via `DATABRICKS_SKILLS_ROOT`.

## Environment Overrides

- `DATABRICKS_SKILLS_ROOT` — Override the resolved bundle root path (defaults to the repo root when installed as a package/plugin, otherwise auto-discovered from skill directories).
- `DATABRICKS_SKILLS_LOG_DIR` — Override where `usage.jsonl` is stored (defaults to `~/.local/state/databricks-skills`).

## Viewing the Feedback Report

```sh
python3 /PATH/TO/databricks-skills/scripts/usage_report.py
```
