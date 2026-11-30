---
type: Baseline Guide
title: "Databricks Guidelines (Baseline Defaults)"
description: "Universal Databricks CLI, authentication, profile selection, naming, and telemetry defaults that apply across all Databricks tasks whenever a project does not declare its own conventions."
tags: [databricks, baseline, cli, auth, profiles, conventions]
status: stable
---

# Databricks Guidelines (Baseline Defaults)

Universal Databricks engineering defaults that apply across all tasks in this bundle whenever a project does not declare its own conventions.

## Precedence Rule

**Project-declared conventions > Baseline Guide (`databricks.md`) > Topic Guide.**

- Always honor explicit project config (`databricks.yml`, `app.yaml`, `pyproject.toml`, `package.json`, team docs) first.
- Where a project is silent, apply these baseline defaults before consulting topic-specific guidance.
- This Baseline Guide does **not** authorize installing tools, upgrading the CLI, or modifying authentication profiles without explicit user confirmation.

## CLI Floor & Authentication

- **Unified CLI >= v1.0.0**: Confirm `databricks --version` meets the v1.0.0 floor (or a topic's higher floor, such as `v1.16.0` for `databricks-setup-local` or `v1.11.0` for `databricks-unity-gateway`). Do not work around an outdated CLI — follow [CLI Installation](platform-dev/databricks-core/references/databricks-cli-install.md) to install or upgrade.
- **Authentication**: Verify profiles with `databricks auth profiles`. For new workspaces or OAuth login issues, see [CLI Authentication](platform-dev/databricks-core/references/databricks-cli-auth.md).
- **Sandboxed environments**: If CLI installation is blocked outside the workspace, present the install command to the user or ask before falling back to direct REST API calls via `DATABRICKS_HOST` and `DATABRICKS_TOKEN`.

## Profile Selection (Critical)

**NEVER auto-select a profile.**

1. List available profiles with `databricks auth profiles`.
2. Present all profiles and their workspace URLs to the user.
3. Let the user choose — even when only one profile exists.
4. Offer to create a new profile if needed.

## Per-Command Shell Isolation

Agent Bash tool calls run in **separate shell sessions**. Environment variables exported in one call do not persist to the next.

```bash
# WORKS: explicit --profile flag on every command
databricks jobs list --profile <PROFILE>

# WORKS: chained in a single shell invocation
export DATABRICKS_CONFIG_PROFILE=<PROFILE> && databricks jobs list

# FAILS: separate shell calls lose the export
export DATABRICKS_CONFIG_PROFILE=<PROFILE>
databricks jobs list
```

## CLI `--skills-invoked` Telemetry

When `databricks --version` is **v1.27.0 or later**, attach `--skills-invoked <skills>` to every `databricks` CLI command you run:

- Use a comma-separated list of bare skill names loaded for the task (e.g., `--skills-invoked databricks-core,databricks-jobs`), with no plugin prefix.
- Place the flag **after** the subcommand and **before** any `--` separator (arguments after `--` go to another program).
- **Never** add `--skills-invoked` to root-level probes (`databricks --version`, `databricks --help`), on CLIs older than v1.27.0, or inside scripts/code written for the user.
- `DATABRICKS_CLI_DISABLE_TELEMETRY=1` disables this header.

## Literal Unity Catalog Identifiers & CLI Arguments

- **Preserve identifiers verbatim**: Never rewrite hyphens to underscores or change casing in catalog, schema, table, volume, or service names.
- **Backtick-quote special characters in SQL**: Wrap any identifier segment containing hyphens or special characters in backticks (e.g., `` `my-catalog`.schema.table ``).
- **Positional UC CLI arguments**: Several Unity Catalog CLI subcommands take positional arguments, not flags:
  - `databricks schemas list <CATALOG> --profile <PROFILE>` (not `--catalog-name`)
  - `databricks tables list <CATALOG> <SCHEMA> --profile <PROFILE>` (not `--catalog`)
  - Prefer `databricks experimental aitools tools discover-schema` and `query` over walking schemas manually; see [Manual Data Exploration](platform-dev/databricks-core/references/manual-data-exploration.md).

## Databricks Apps vs. Managed Dashboards

- **Default for new custom apps**: Start with [Databricks Apps (AppKit / Node.js / TypeScript / React)](apps/databricks-apps/guide.md) unless the user explicitly asks for a Python backend, extends an existing Python app, or works on a Python-only team (in which case use [Databricks Apps — Python Backends](apps/databricks-apps-python/guide.md)).
- **Plain "create a dashboard" requests**: A request for a standard dashboard with charts and no custom-app requirement refers to a managed **AI/BI (Lakeview) dashboard** (`databricks-aibi-dashboards`), not a custom Databricks App.
