---
name: databricks-skills
description: "Progressively disclosed Databricks engineering knowledge base covering universal CLI/auth/profile baseline conventions plus 15 topic guides across platform dev (CLI, DABs, setup-local, Python SDK, docs), data engineering & governance (Lakeflow Jobs, Spark Declarative Pipelines, DBSQL, Unity Catalog), AI & serving (Unity AI Gateway, Model Serving, Genie Agents), and Databricks Apps (AppKit/React, Python backends, App Design UX). Use whenever working with Databricks CLI, databricks.yml bundles, Databricks Connect/SDK, SQL warehouses, Unity Catalog, pipelines, jobs, serving endpoints, Genie agents, or Databricks Apps. Loads as a lightweight table of contents — open only the matching Category Index and Topic Guide."
paths:
  - "databricks.yml"
  - "databricks.yaml"
  - "**/databricks.yml"
  - "**/databricks.yaml"
  - ".databricks/**"
  - "app.yaml"
---

# Databricks Skills Router

This is a **progressive-disclosure** Databricks knowledge bundle (OKF v0.3, canonical root at [index.md](index.md)). Do **not** load multiple guides upfront — follow the 3-step funnel:

1. **Check precedence first**: Project-declared conventions > [Baseline Guide](databricks.md) (universal CLI/auth/profile/naming defaults) > specialized Topic Guide. Load [databricks.md](databricks.md) when running Databricks CLI commands or editing Databricks config in a repo without explicit project rules.
2. **Pick 1–2 matching categories below** using the tags and descriptions; ignore unrelated categories.
3. **Open that Category Index**, then read **only** the specific `guide.md` (or deep `references/*.md`) needed for the task.

## Categories

* [Platform Development & CLI](platform-dev/index.md) — Core Databricks CLI/auth/profiles, Declarative Automation Bundles (`databricks.yml`), `setup-local` `.venv` provisioning, Python SDK/Connect, and official docs lookup. `tags: cli, auth, profiles, dabs, databricks-yml, setup-local, python-sdk, databricks-connect, docs`
* [Data Engineering & Governance](data-engineering/index.md) — Lakeflow Jobs DAGs, Spark Declarative Pipelines (SDP/DLT), Databricks SQL (DBSQL) advanced features, and Unity Catalog governance, grants, system tables, and volumes. `tags: jobs, pipelines, sdp, dlt, dbsql, sql-warehouse, unity-catalog, governance, system-tables, volumes`
* [AI, Gateways & Serving](ai-serving/index.md) — Unity Gateway (Unity AI Gateway) model/MCP services and budgets, Model Serving endpoints and streaming, and curated Genie Agents over tables and documents. `tags: unity-gateway, ai-gateway, model-serving, endpoints, genie, genie-agents, mcp`
* [Databricks Apps & UI Design](apps/index.md) — Custom Databricks Apps with AppKit/React (default) or Python backends (FastAPI/Streamlit/Dash/Flask), plus data-screen UX design and IBCS notation. `tags: apps, appkit, react, fastapi, streamlit, app-yaml, ux, ibcs, genie-ui`
