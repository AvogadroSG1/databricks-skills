# Platform Development & CLI

Core Databricks CLI operations, authentication, Declarative Automation Bundles (DABs), local `.venv` provisioning, Python SDK/Connect, and official docs lookup.

## Topic Guides

* [Databricks Core CLI & Auth](databricks-core/guide.md) — Core Databricks CLI operations, authentication, profile selection, `--skills-invoked` tagging, and manual data exploration commands. `tags: platform-dev, cli, auth, profiles, data-exploration, core`
  * Deep references: [databricks-cli-install](databricks-core/references/databricks-cli-install.md), [databricks-cli-auth](databricks-core/references/databricks-cli-auth.md), [manual-data-exploration](databricks-core/references/manual-data-exploration.md)
* [Declarative Automation Bundles (DABs)](databricks-dabs/guide.md) — Creating, configuring, validating, deploying, and running Databricks resources (`databricks.yml`) across multi-environment targets with resource permissions. `tags: platform-dev, dabs, bundles, databricks-yml, deploy, permissions`
  * Deep references: [bundle-structure](databricks-dabs/references/bundle-structure.md), [sdp-pipelines](databricks-dabs/references/sdp-pipelines.md), [alerts](databricks-dabs/references/alerts.md), [deploy-and-run](databricks-dabs/references/deploy-and-run.md), [resource-permissions](databricks-dabs/references/resource-permissions.md)
* [Databricks Setup-Local](databricks-setup-local/guide.md) — Previewing, provisioning, and diagnosing uv-managed local Python `.venv` environments with `databricks environments setup-local` for Databricks Connect, clusters, serverless, or bundle targets. `tags: platform-dev, setup-local, venv, uv, databricks-connect, environments`
  * Deep references: [examples](databricks-setup-local/references/examples.md), [json-output](databricks-setup-local/references/json-output.md), [troubleshooting](databricks-setup-local/references/troubleshooting.md)
* [Databricks Python SDK & Connect](databricks-python-sdk/guide.md) — Using `databricks-sdk`, `databricks-connect`, CLI, and REST APIs for workspace, cluster, job, SQL warehouse, Unity Catalog, and serving automation. `tags: platform-dev, python-sdk, databricks-connect, rest-api, sdk`
  * Deep references: [doc-index](databricks-python-sdk/references/doc-index.md)
* [Databricks Documentation Reference](databricks-docs/guide.md) — Authoritative Databricks documentation lookup via `https://docs.databricks.com/llms.txt` when specialized guides do not cover a platform capability. `tags: platform-dev, docs, llms-txt, reference`
