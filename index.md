---
okf_version: "0.3"
title: "Databricks Skills Knowledge Bundle"
description: "Progressively disclosed Databricks engineering guidance: universal baseline defaults plus 15 topic guides organized into 4 domains. Open only the category and guide relevant to the current Databricks task."
license: MIT
---

# Baseline

* [Databricks Guidelines (Baseline Defaults)](databricks.md) — Universal Databricks CLI, authentication, profile selection, shell isolation, `--skills-invoked` telemetry, and Unity Catalog identifier defaults. **Precedence:** project-declared conventions → [Baseline Guide](databricks.md) → specialized Topic Guide. `tags: databricks, baseline, cli, auth, profiles, conventions`

# Categories

Open **only** the category that matches your current task; ignore the rest.

* [Platform Development & CLI](platform-dev/index.md) — Core Databricks CLI/auth/profiles, Declarative Automation Bundles (`databricks.yml`), `setup-local` `.venv` provisioning, Python SDK/Connect, and official docs lookup. `tags: cli, auth, profiles, dabs, databricks-yml, setup-local, python-sdk, databricks-connect, docs`
* [Data Engineering & Governance](data-engineering/index.md) — Lakeflow Jobs DAGs, Spark Declarative Pipelines (SDP/DLT), Databricks SQL (DBSQL) advanced features, and Unity Catalog governance, grants, system tables, and volumes. `tags: jobs, pipelines, sdp, dlt, dbsql, sql-warehouse, unity-catalog, governance, system-tables, volumes`
* [AI, Gateways & Serving](ai-serving/index.md) — Unity Gateway (Unity AI Gateway) model/MCP services and budgets, Model Serving endpoints and streaming, and curated Genie Agents over tables and documents. `tags: unity-gateway, ai-gateway, model-serving, endpoints, genie, genie-agents, mcp`
* [Databricks Apps & UI Design](apps/index.md) — Custom Databricks Apps with AppKit/React (default) or Python backends (FastAPI/Streamlit/Dash/Flask), plus data-screen UX design and IBCS notation. `tags: apps, appkit, react, fastapi, streamlit, app-yaml, ux, ibcs, genie-ui`
