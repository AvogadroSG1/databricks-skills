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

#### Project-Local Install from GitHub (Preferred)

Run from the **consumer project root**. APM deploys the full bundle (including `SKILL.md` for `skill://databricks-skills` discovery and `extensions/databricks-skills.ts`) from GitHub into `.agents/skills/databricks-skills/`, and a relative symlink in `.omp/extensions/` wires the extension without creating a stale copy:

```sh
# 1. Install the bundle into the project from GitHub (add --dev for devDependencies)
apm install AvogadroSG1/databricks-skills --target codex

# 2. Wire the OMP extension via relative symlink
mkdir -p .omp/extensions
ln -sfn ../../.agents/skills/databricks-skills/extensions/databricks-skills.ts .omp/extensions/databricks-skills.ts
```

- **Why symlink instead of copying?** Updating the bundle via APM (`apm update` / `apm install`) automatically updates the extension in lockstep—no manual re-copying and no version drift.
- **Router + telemetry together:** OMP auto-discovers `.agents/skills/databricks-skills/SKILL.md` (enabling organic `skill://databricks-skills` reads) and `.omp/extensions/databricks-skills.ts` (enabling workspace nudges and `~/.local/state/databricks-skills/usage.jsonl` logging).
- **Verify:** Start an OMP session from the project root and run `okf-usage health --project .` to confirm `databricks-skills · omp` reports `Active & Logging`.

#### Global (User-Scoped) Plugin Install & Local Trial

Direct `omp plugin install` (git/npm) and `omp plugin link` register plugins **globally** under `~/.omp/plugins/` (OMP ignores `--scope=project` for direct git installs):

```sh
# Global plugin install from GitHub
omp plugin install git:github.com/AvogadroSG1/databricks-skills

# Link a local checkout (global)
omp plugin link /PATH/TO/databricks-skills

# One-shot trial without modifying settings
omp -e /PATH/TO/databricks-skills
```

> **Avoid double-logging:** Do not combine a global `omp plugin install`/`link` with a project-local `.omp/extensions/databricks-skills.ts` for the same bundle, or OMP will load the extension twice.
>
> **Optional `skill://databricks-skills` catalog entry for global installs:** Installing the plugin globally already gives you automatic nudges and telemetry. If you also want `skill://databricks-skills` in OMP's global skill catalog, symlink the repo into `~/.omp/agent/skills/databricks-skills` (or `~/.agents/skills/databricks-skills`).

### Manual Single-File Drop-In

For project-local OMP setups, prefer the relative symlink above so the extension stays in sync with `.agents/skills/databricks-skills/`. If you instead copy `extensions/databricks-skills.ts` manually into an auto-discovered extensions directory:

- **OMP**: copy `extensions/databricks-skills.ts` into `~/.omp/agent/extensions/` (global) or `.omp/extensions/` (project-local).
- **Pi**: copy `extensions/databricks-skills.ts` into `~/.pi/agent/extensions/` (global) or `.pi/extensions/` (project-local).

When run standalone outside the repo, the extension requires the `databricks-skills` bundle content to be deployed in `.agents/skills/databricks-skills`, `.claude/skills/databricks-skills`, `.omp/skills/databricks-skills`, `.omp/agent/skills/databricks-skills`, `.pi/skills/databricks-skills`, or `.pi/agent/skills/databricks-skills` (project-local or under `~`), or pointed to via `DATABRICKS_SKILLS_ROOT`.

## Environment Overrides

- `DATABRICKS_SKILLS_ROOT` — Override the resolved bundle root path (defaults to the repo root when installed as a package/plugin, otherwise auto-discovered from skill directories).
- `DATABRICKS_SKILLS_LOG_DIR` — Override where `usage.jsonl` is stored (defaults to `~/.local/state/databricks-skills`).

## Viewing the Feedback Report

```sh
python3 /PATH/TO/databricks-skills/scripts/usage_report.py
```
