# `databricks-skills` Architecture Blueprint

This document is the canonical engineering blueprint for **`databricks-skills`** — a progressively disclosed Databricks engineering knowledge corpus built on **OKF v0.3** (Open Knowledge Format), integrated across **Claude Code**, **OpenAI Codex**, **Pi**, and **OMP**, and instrumented with a shared local **Usage Log** for evidence-based pruning.

It documents the exact contracts, invariants, validation rules, and cross-harness mechanics that keep the bundle lightweight, deterministic, and maintainable.

---

## 1. System Overview & Ubiquitous Language

### Why Progressive Disclosure (3-Step Funnel)

Registering 15+ separate Databricks skills at the harness top level bloats every session's system prompt with thousands of tokens of overlapping descriptions and causes competing trigger heuristics. `databricks-skills` solves this by registering **one** lightweight **Router Skill** (`SKILL.md`) and routing agents through a deterministic 3-step funnel:

1. **Check precedence first** — Project-declared conventions > universal **Baseline Guide** (`databricks.md`) > specialized **Topic Guide**. Load `databricks.md` for universal CLI, authentication, profile selection, naming, and telemetry defaults whenever a project does not declare its own rules.
2. **Pick 1–2 matching categories** from the **Router Skill** or **Root Index** (`index.md`) using inline `` `tags: ...` `` and descriptions; ignore unrelated domains.
3. **Open that Category Index** (`<category>/index.md`), then read **only** the specific **Topic Guide** (`<category>/<topic>/guide.md`) and, if needed, its deep references (`<category>/<topic>/references/*.md`).

### Ubiquitous Language

All docs, hooks, extensions, and scripts share the canonical vocabulary defined in [`GLOSSARY.md`](../GLOSSARY.md):

| Canonical Term | Definition | Avoid |
| --- | --- | --- |
| **Router Skill** | The single harness-registered entry skill (`SKILL.md`) that advertises the corpus to an agent and directs it into the index hierarchy. | Root skill, master skill, meta-skill |
| **Root Index** | The top-level table of contents (`index.md`) for the entire knowledge bundle, summarizing each domain category and the baseline precedence rule. | Root TOC, main index, manifest |
| **Category Index** | A mid-layer table of contents (`<category>/index.md`) for one domain grouping, summarizing its Topic Guides and deep references. | Sub-TOC, group index, section index |
| **Topic Guide** | A focused subject guide (`<category>/<topic>/guide.md`) together with its supporting `references/` and `examples/`. | Topic Skill, sub-skill, leaf skill, module, concept doc |
| **Baseline Guide** | The universal default conventions (`databricks.md`) that apply whenever a project does not declare its own convention, taking precedence over Topic Guide defaults. | Style guide, personal rules, defaults file |
| **Trigger Hook** | An optional, deterministic harness hook or extension that detects Databricks work and nudges the agent to consult the Root Index. | Auto-loader, interceptor, pre-hook |
| **Usage Log** | The user-level JSONL event stream (`~/.local/state/databricks-skills/usage.jsonl`) recording when the Trigger Hook fires and which guides or references an agent reads. | Telemetry, metrics file, analytics log |

**Precedence Rule:** `project-declared conventions > Baseline Guide (databricks.md) > Topic Guide`.

### Cross-Harness Architecture

```mermaid
flowchart TB
    subgraph Harnesses["Agent Harnesses"]
        CC["Claude Code<br/>(settings.json / APM)"]
        CX["OpenAI Codex<br/>(hooks.json / APM)"]
        OMP["OMP<br/>(omp plugin / package.json)"]
        PI["Pi<br/>(pi install / package.json)"]
    end

    subgraph Triggers["Deterministic Trigger & Telemetry Layer"]
        PY["hooks/databricks_skills_hook.py<br/>SessionStart / PreToolUse / PostToolUse"]
        TS["extensions/databricks-skills.ts<br/>before_agent_start / tool_call / tool_result"]
    end

    subgraph Funnel["OKF v0.3 Progressive-Disclosure Corpus"]
        RS["Router Skill<br/>SKILL.md"]
        RI["Root Index<br/>index.md"]
        BG["Baseline Guide<br/>databricks.md"]
        CI["Category Index<br/>&lt;category&gt;/index.md"]
        TG["Topic Guide<br/>&lt;category&gt;/&lt;topic&gt;/guide.md"]
        REF["Deep References<br/>references/*.md"]

        RS --> RI
        RI --> BG
        RI --> CI
        CI --> TG
        TG --> REF
    end

    subgraph Analytics["Feedback Loop"]
        LOG["Usage Log<br/>~/.local/state/databricks-skills/usage.jsonl"]
        REP["scripts/usage_report.py<br/>Funnel, Top Guides, 0-Read Audit"]
        LOG --> REP
    end

    CC --> PY
    CX --> PY
    OMP --> TS
    PI --> TS

    PY -- "nudge (additionalContext)" --> RI
    TS -- "nudge (message / additionalContext / steer)" --> RI
    PY -- "append JSONL (claude / codex)" --> LOG
    TS -- "append JSONL (omp / pi)" --> LOG
```

---

## 2. Repository Layout & File-by-File Inventory

```text
databricks-skills/
├── SKILL.md                                # Single Router Skill (YAML frontmatter + 3-step funnel + categories)
├── index.md                                # OKF v0.3 Root Index (Baseline + 4 Categories)
├── databricks.md                           # Universal Baseline Guide (type: Baseline Guide)
├── GLOSSARY.md                             # Ubiquitous language & avoided synonyms
├── LICENSE                                 # MIT license
├── apm.yml                                 # APM package manifest (targets: [codex, claude])
├── package.json                            # OMP plugin & Pi package manifest (omp/pi fields)
├── agents/
│   └── openai.yaml                         # Codex UI metadata for the single Router Skill
├── assets/
│   ├── databricks.png                      # Shared Databricks icon (large)
│   └── databricks.svg                      # Shared Databricks icon (small)
├── docs/
│   └── BLUEPRINT.md                        # This architecture blueprint
├── hooks/
│   ├── README.md                           # Claude Code & Codex setup docs
│   ├── hooks.json                          # Unified hook manifest (discovered in an APM dependency install)
│   ├── databricks_skills_hook.py           # Stdlib-only Python 3 trigger & Usage Log hook
│   └── examples/
│       ├── claude-settings.json            # Manual Claude Code settings.json snippet
│       └── codex-hooks.json                # Manual Codex hooks.json snippet
├── extensions/
│   ├── README.md                           # OMP & Pi install/setup docs
│   └── databricks-skills.ts                # Zero-dependency TypeScript extension for OMP + Pi
├── scripts/
│   ├── validate_bundle.py                  # OKF v0.3 conformance, parity & link integrity validator
│   └── usage_report.py                     # Funnel conversion, top guides & 0-read guide audit
├── tests/
│   └── databricks-skills.extension.test.ts # Bun test suite for OMP & Pi extension helpers + lifecycle
└── <category>/                             # 4 domain categories (15 Topic Guides total)
    ├── index.md                            # Category Index (NO YAML frontmatter per OKF v0.3 §8)
    └── <topic>/
        ├── guide.md                        # Topic Guide (type: Topic Guide)
        ├── references/**/*.md              # Optional deep reference documents
        └── examples/*                      # Optional supporting code examples
```

### Category & Topic Guide Breakdown (4 Categories, 15 Topic Guides)

| Category Directory | Category Index | Topic Guide Count | Topic Guides |
| --- | --- | ---: | --- |
| `platform-dev/` | [`platform-dev/index.md`](../platform-dev/index.md) | 5 | `databricks-core`, `databricks-dabs`, `databricks-setup-local`, `databricks-python-sdk`, `databricks-docs` |
| `data-engineering/` | [`data-engineering/index.md`](../data-engineering/index.md) | 4 | `databricks-jobs`, `databricks-pipelines`, `databricks-dbsql`, `databricks-unity-catalog` |
| `ai-serving/` | [`ai-serving/index.md`](../ai-serving/index.md) | 3 | `databricks-unity-gateway`, `databricks-model-serving`, `databricks-genie-agents` |
| `apps/` | [`apps/index.md`](../apps/index.md) | 3 | `databricks-apps`, `databricks-apps-python`, `databricks-app-design` |

---

## 3. OKF v0.3 Format Specification & Validation (`scripts/validate_bundle.py`)

### Document Contracts & YAML Frontmatter Schemas

#### 1. Router Skill — [`SKILL.md`](../SKILL.md)
- **Single Router Skill Rule**: There MUST be **exactly one** `SKILL.md` in the non-hidden repository tree (excluding `apm_modules/`). Topic Guides are `guide.md`, never nested `SKILL.md` files, so harnesses never auto-register 15+ top-level skills.
- **Required frontmatter**:
  ```yaml
  ---
  name: databricks-skills
  description: "Progressively disclosed Databricks engineering knowledge base ..."
  paths:
    - "databricks.yml"
    - "databricks.yaml"
    - "**/databricks.yml"
    - "**/databricks.yaml"
    - ".databricks/**"
    - "app.yaml"
  ---
  ```
- **Body**: Explains the 3-step funnel, states the precedence rule, links to `index.md` and `databricks.md`, and lists the exact same 4 category links (in identical order) as `index.md`.

#### 2. Root Index — [`index.md`](../index.md)
- **Required frontmatter**:
  ```yaml
  ---
  okf_version: "0.3"
  title: "Databricks Skills Knowledge Bundle"
  description: "Progressively disclosed Databricks engineering guidance: ..."
  license: MIT
  ---
  ```
- **Body**: Contains `# Baseline` (linking to `databricks.md` with inline `` `tags: ...` `` and precedence note) and `# Categories` (one bullet per category linking to `<category>/index.md` with inline `` `tags: ...` `` in canonical order: `platform-dev`, `data-engineering`, `ai-serving`, `apps`).

#### 3. Category Index — `<category>/index.md` (e.g. [`platform-dev/index.md`](../platform-dev/index.md))
- **MUST NOT contain YAML frontmatter** (OKF v0.3 §8). Starts directly with `# <Category Title>`.
- Lists every `<topic>/guide.md` in that category with a summary and inline `` `tags: ...` ``, plus an optional indented `Deep references:` line linking to primary `<topic>/references/*.md` entry points.

#### 4. Baseline Guide — [`databricks.md`](../databricks.md)
- **Required frontmatter**:
  ```yaml
  ---
  type: Baseline Guide
  title: "Databricks Guidelines (Baseline Defaults)"
  description: "Universal Databricks CLI, authentication, profile selection, naming, and telemetry defaults ..."
  tags: [databricks, baseline, cli, auth, profiles, conventions]
  status: stable
  ---
  ```
- Distills universal Databricks invariants: precedence (`project conventions > databricks.md > Topic Guide`), CLI version floor, never auto-selecting auth profiles, per-command shell isolation (`--profile` / chained `export`), `--skills-invoked` telemetry rules, literal Unity Catalog identifier handling, and default App stack guidance. Explicitly states that the Baseline Guide alone does not authorize installing tools or modifying auth without user confirmation.

#### 5. Topic Guide — `<category>/<topic>/guide.md` (e.g. [`platform-dev/databricks-core/guide.md`](../platform-dev/databricks-core/guide.md))
- **Required frontmatter** (flat top-level YAML keys):
  ```yaml
  ---
  type: Topic Guide
  title: "Databricks Core CLI & Authentication"
  description: "..."
  tags: [platform-dev, cli, auth, profiles, exploration]
  status: stable
  ---
  ```
- **Precedence callout** (placed directly below the H1 heading):
  ```markdown
  > **Precedence:** Project-declared conventions take priority, followed by the [Baseline Guide](../../databricks.md), then this Topic Guide.
  ```

### Automated Validation (`scripts/validate_bundle.py`)

[`scripts/validate_bundle.py`](../scripts/validate_bundle.py) is a stdlib-only Python 3 script that enforces **6 checks** and exits non-zero on any violation:

1. **Single `SKILL.md` check**: Scans `ROOT.rglob("SKILL.md")` (skipping hidden paths and `apm_modules/`) and asserts the result is strictly `["SKILL.md"]`.
2. **Root Index frontmatter check**: Parses `index.md` frontmatter (rejecting unclosed blocks, malformed lines, or duplicate keys) and asserts `okf_version == "0.3"` plus non-empty `title` and `description`.
3. **`SKILL.md` frontmatter & `SKILL.md` ↔ `index.md` category link parity**: Parses `SKILL.md` frontmatter inside `try/except ValueError`, asserting non-empty frontmatter, `name == "databricks-skills"`, and non-empty `description`. Extracts all `<category>/index.md` links (ignoring fenced code blocks and inline code spans) from both files and asserts `skill_cats == index_cats == [f"{c}/index.md" for c in EXPECTED_CATEGORIES]`.
4. **Baseline Guide frontmatter check**: Asserts `databricks.md` has YAML frontmatter with `type: Baseline Guide`.
5. **Category Index & Topic Guide checks**:
   - Every expected `<category>/index.md` exists and has **no** YAML frontmatter (`fm is None`).
   - Every non-hidden topic directory under `<category>/` contains `guide.md`, is linked from `<category>/index.md`, and has frontmatter with `type: Topic Guide` plus non-empty `title`, `description`, `tags`, and `status`.
   - Total Topic Guide count matches the expected count (`15`).
6. **Internal link integrity & zero leftover template references**:
   - Scans every non-hidden text file across `SKILL.md`, `index.md`, `databricks.md`, and all category trees for forbidden leftover template/upstream identifiers.
   - Resolves every relative Markdown link (ignoring `http://`, `https://`, `mailto:`, `#anchors`, fenced code blocks, and inline code) across all Markdown files and asserts the target file exists.

---

## 4. Multi-Harness Integration (Claude Code, Codex, Pi, OMP)

`databricks-skills` ships two zero-external-dependency integrations that share the exact same nudge wording, workspace detection semantics, bash read-command filters, and JSONL Usage Log schema:
- **Claude Code & Codex**: [`hooks/databricks_skills_hook.py`](../hooks/databricks_skills_hook.py) (stdlib Python 3) + [`hooks/hooks.json`](../hooks/hooks.json) + [`apm.yml`](../apm.yml).
- **OMP & Pi**: [`extensions/databricks-skills.ts`](../extensions/databricks-skills.ts) (Node.js built-ins only) + [`package.json`](../package.json).

### 4-Harness Comparison Matrix

| Dimension | Claude Code (`claude`) | OpenAI Codex (`codex`) | OMP (`omp`) | Pi (`pi`) |
| --- | --- | --- | --- | --- |
| **Packaging manifest** | [`apm.yml`](../apm.yml) (`targets: [codex, claude]` — publisher compatibility, not consumer defaults) + [`hooks/hooks.json`](../hooks/hooks.json) | [`apm.yml`](../apm.yml) (`targets: [codex, claude]` — publisher compatibility, not consumer defaults) + [`hooks/hooks.json`](../hooks/hooks.json) | [`package.json`](../package.json) (`keywords: ["omp-plugin", ...]`, `omp.extensions`) | [`package.json`](../package.json) (`keywords: ["pi-package", ...]`, `pi.extensions`, `pi.skills`) |
| **Primary workspace nudge** | `SessionStart` (`startup\|resume\|compact`) → `hookSpecificOutput.additionalContext` | `SessionStart` (`startup\|resume\|compact`) → `hookSpecificOutput.additionalContext` | `before_agent_start` → `{ message: { customType, content, display: false, attribution: "agent" } }` | `before_agent_start` → `{ message: { customType, content, display: false } }` |
| **Polyglot fallback nudge** | `PreToolUse` → `hookSpecificOutput.additionalContext` | `PreToolUse` → `hookSpecificOutput.additionalContext` | `tool_call` → `{ additionalContext }` | `tool_call` → `pi.sendMessage(..., { deliverAs: "steer", triggerTurn: true })` |
| **Telemetry hook point** | `PostToolUse` (`Read\|Skill\|Bash`) | `PostToolUse` (`Bash`) | `tool_result` (`read`, `bash`) | `tool_result` (`read`, `bash`) |
| **Watched tools (nudge)** | `Read`, `Edit`, `Write`, `Bash` (unified manifest also lists `apply_patch`) | `Bash`, `apply_patch` (unified manifest also lists `Read`, `Edit`, `Write`) | `read`, `edit`, `write`, `bash`, `ast_grep`, `ast_edit` | `read`, `edit`, `write`, `bash`, `ast_grep`, `ast_edit` |
| **Bundle root discovery** | `DATABRICKS_SKILLS_ROOT` → script parent → sibling `.agents/skills/databricks-skills` or `.claude/skills/databricks-skills` under project/home → ancestor walk | Same as Claude Code | `DATABRICKS_SKILLS_ROOT` → `getSelfBundleRoot()` (`import.meta.url`) → 6 skill dirs under `cwd` & `~` → ancestor walk | Same as OMP |

---

### Claude Code & Codex ([`hooks/databricks_skills_hook.py`](../hooks/databricks_skills_hook.py))

#### Stdin/Stdout Contract
The hook reads one JSON payload from `stdin` (returning `0` silently on empty or malformed input) and writes `{"hookSpecificOutput": {"hookEventName": "<Event>", "additionalContext": "<nudge>"}}` to `stdout` only when nudging. `PostToolUse` writes nothing to `stdout` (zero model tokens).

#### Harness Detection Precedence (`detect_harness`)
1. Explicit `--harness claude|codex` CLI flag.
2. `CLAUDE_PROJECT_DIR` or `CLAUDE_CODE_ENTRYPOINT` env var → `"claude"`.
3. `CODEX_HOME` env var or `payload["tool_name"] == "apply_patch"` → `"codex"`.
4. `payload["tool_name"]` in `{"Read", "Edit", "Write", "Skill"}` → `"claude"`.
5. `".claude"` in `Path(__file__).resolve().parts` → `"claude"`; `".codex"` in parts → `"codex"`.
6. Fallback → `"codex"`.

#### Workspace Detection & Polyglot Fallback
- **`is_databricks_workspace(cwd)`**: Designed to avoid false positives in generic Python, SQL, or TypeScript repositories. Returns `True` if:
  - `databricks.yml`, `databricks.yaml`, or `.databricks/` exists in `cwd` or one level down in a non-hidden subdirectory; **OR**
  - `pyproject.toml`, `requirements.txt`, or `package.json` in `cwd` (bounded read of the first 16 KiB) matches `DATABRICKS_DEP_RE` (`(?:databricks-sdk|databricks-connect|databricks-sql-connector|@databricks/appkit|databricks\.sdk)`, case-insensitive).
- **Polyglot fallback (`handle_pre_tool_use`)**:
  - Inspects `tool_input` keys `file_path`/`path` against `path_looks_like_databricks`: matches `databricks.yml` or `databricks.yaml`, `.databricks` in path parts, a basename containing `databricks` (case-insensitive) with a code/config extension (`.yml`, `.yaml`, `.py`, `.sql`, `.json`, `.toml`, `.sh`), or `app.yaml` when inside a Databricks workspace.
  - Inspects `command`/`patch`/`input` against `DATABRICKS_COMMAND_RE`: `(?:\bdatabricks\b|databricks\.ya?ml\b|databricks-sdk\b|databricks-connect\b|@databricks/appkit|DATABRICKS_HOST\b|DATABRICKS_CONFIG_PROFILE\b|from\s+databricks\b)`.

#### Session Nudge Deduplication & Compaction Re-Injection
- Uses a temp marker file at `<tempfile.gettempdir()>/databricks-skills-nudged-<sha256(session_id)[:12]>`.
- On `SessionStart`: always touches the marker so `PreToolUse` will not double-nudge. If `not already_nudged`, logs one `hook_nudged` event and emits the nudge. If `already_nudged` and `source == "compact"`, **re-injects** the nudge context without logging a second `hook_nudged` event; otherwise exits silently.
- On `PreToolUse`: if the marker already exists, exits silently. Otherwise touches the marker, logs `hook_nudged`, and emits the nudge.

#### APM Packaging & Bundle Root Resolution
- [`apm.yml`](../apm.yml) declares `targets: [codex, claude]` as **publisher compatibility**, not consumer defaults. Install from a **consumer project** with an explicit `--target` (`claude`, `codex`, or `claude,codex`) — bare `apm install` replays consumer dependencies and is not a producer self-install; see [`hooks/README.md`](../hooks/README.md) for full install commands and troubleshooting.
- Passing an explicit `--target` creates native directories (including `.codex/`) as needed and deploys the full bundle to `.claude/skills/databricks-skills/` (native config `.claude/settings.json`) or `.agents/skills/databricks-skills/` (native config `.codex/hooks.json`).
- [`hooks/hooks.json`](../hooks/hooks.json) is discovered in an APM dependency install; APM copies `databricks_skills_hook.py` into `.claude/hooks/databricks-skills/` or `.codex/hooks/databricks-skills/` (outside the skill directory) and rewrites its `./databricks_skills_hook.py` operand.
- Because the copied script's `parent.parent` is no longer the skill root, `bundle_root(cwd)` checks:
  1. `DATABRICKS_SKILLS_ROOT` env var.
  2. `script_path.parent.parent` verified by `is_databricks_skills_root()` (reads the first 512 bytes of `SKILL.md` for `^name:\s*['"]?databricks-skills['"]?\s*$`).
  3. Sibling installed bundles `.agents/skills/databricks-skills` and `.claude/skills/databricks-skills` under the ancestor containing `.claude`/`.codex`/`.cursor`/`.github`, then `cwd`, then `~`.
- For **telemetry only**, `resolve_bundle_relative(candidate, default_root)` first checks `default_root`, then walks every ancestor directory looking for `is_databricks_skills_root(anc)` so a user-level hook config can track reads from per-project APM installs as well as a local checkout.

#### Explicit Bash Read Extraction (`extract_bash_read_paths`)
Because Codex (and CLI-driven sessions) read files via `Bash`, the hook splits shell commands on `&&`, `||`, `;`, `|`, parses tokens with `shlex.split`, strips leading `VAR=val` assignments, and extracts paths **only** for explicit read commands:
- **`READ_COMMANDS`**: `cat`, `sed`, `head`, `tail`, `nl`, `bat`, `less`, `more`.
- **`EXCLUDED_COMMANDS`**: `rg`, `grep`, `egrep`, `fgrep`, `ag`, `ack`, `find`, `fd`, `ls`, `tree`, `wc` (intentionally excluded so searching/listing the bundle never inflates `guide_read`).
- **`FLAGS_WITH_ARG`**: skips the argument token after value-taking flags (e.g., `head -n 50`, `sed -e '...'`, `bat -r 1:20`, `nl -w 4`).
- **`sed` filter**: only captures tokens ending in `.md` so `sed` script expressions are ignored.

#### Unified `hooks/hooks.json` vs. Harness-Specific Examples
- [`hooks/hooks.json`](../hooks/hooks.json) is the **unified** APM manifest: uses relative `python3 ./databricks_skills_hook.py` (no `--harness` flag; relies on `detect_harness`) and broad matchers (`Read|Edit|Write|Bash|apply_patch` for `PreToolUse`, `Read|Skill|Bash` for `PostToolUse`) so one file works for both Claude Code and Codex.
- [`hooks/examples/claude-settings.json`](../hooks/examples/claude-settings.json) and [`hooks/examples/codex-hooks.json`](../hooks/examples/codex-hooks.json) are for **manual** user setup (see [`hooks/README.md`](../hooks/README.md)): they pass explicit `--harness claude` / `--harness codex` and harness-appropriate matchers (`Read|Edit|Write|Bash` + `Read|Skill|Bash` for Claude so CLI-only Databricks sessions still trigger; `Bash|apply_patch` + `Bash` for Codex).

---

### OMP & Pi ([`extensions/databricks-skills.ts`](../extensions/databricks-skills.ts))

#### Packaging (`package.json`)
Root [`package.json`](../package.json) declares zero runtime dependencies and dual manifests:
```json
{
  "keywords": ["pi-package", "omp-plugin", "databricks", "lakehouse", "skills"],
  "omp": { "extensions": ["./extensions/databricks-skills.ts"] },
  "pi": { "extensions": ["./extensions/databricks-skills.ts"], "skills": ["./SKILL.md"] }
}
```

#### Runtime Harness Detection (`detectHarness`)
```ts
export function detectHarness(pi: ExtensionAPILike): HarnessName {
  if (
    pi.zod !== undefined ||
    pi.arktype !== undefined ||
    (typeof pi.setLabel === "function" && pi.setLabel.length === 1)
  ) {
    return "omp";
  }
  return "pi";
}
```

#### Exact OMP vs. Pi API Divergences Handled in One Codebase
1. **`pi.setLabel`**: Called **only** on OMP (`pi.setLabel("databricks-skills")`). Pi's `setLabel(entryId, label)` takes 2 arguments and bookmarks a session entry; calling it with 1 arg on Pi would misuse the API.
2. **`before_agent_start` (deferred commit)**:
   - Ignores `event.reason === "revive"` and `ctx.agent?.name === "advisor"` (avoids nudging subagent/advisor turns or revive passes).
   - Records a `pendingStartNudge` instead of immediately setting `injectedInCurrentContext = true` or logging `hook_nudged`, so discarded/retried `before_agent_start` attempts never drop the nudge or prematurely log `hook_nudged`.
   - Returns `{ message: { customType: "databricks-skills-nudge", content, display: false } }`, adding `attribution: "agent"` **only** on OMP.
3. **`tool_call` fallback nudge**:
   - Commits any `pendingStartNudge` first (safety net for hosts/tests that skip `agent_start`).
   - Watches `read`, `edit`, `write`, `bash`, `ast_grep`, and `ast_edit`.
   - On **OMP**, returns `{ additionalContext: content }`.
   - On **Pi**, `tool_call` return values only control blocking, so it calls `pi.sendMessage({ customType: "databricks-skills-nudge", content, display: false }, { deliverAs: "steer", triggerTurn: true })`.
   - Entire handler is wrapped in `try/catch` returning `undefined` on error so a bug or I/O failure can **never fail-closed** and block tool execution.
4. **Context reset vs. session deduplication**:
   - Subscribes to `agent_start` and `turn_start` (plus safety-net calls in `tool_call` and `tool_result`) to run `commitPendingStartNudge()`, which sets `injectedInCurrentContext = true` and logs `hook_nudged` at most once per `sessionId`.
   - Subscribes to `session_start`, `session_switch`, `session_compact`, `session_clear`, and `session_tree` to clear both `injectedInCurrentContext = false` and `pendingStartNudge = null` so the nudge re-injects after compaction/clear/tree switches.
   - Tracks `loggedNudgeSessions = new Set<string>()` so `hook_nudged` is logged at most once per `sessionId` even when context is re-injected.
5. **OMP-specific path, multi-path read, bash `cwd`, and edit syntax**:
   - **`skill://databricks-skills/...` URIs**: `classifyTarget` maps `skill://databricks-skills` and `skill://databricks-skills/` to `["router_loaded", "SKILL.md"]`, and `skill://databricks-skills/<rel>` directly through `classifyRelativePath(rel)`.
   - **Multi-path `read` telemetry**: In `tool_result` for `read`, prefers `event.details.displayReadTargets` when it is an array; otherwise splits `input.path ?? input.file_path` on `;`, trims each segment, and drops empties.
   - **Effective `bash` `cwd` resolution**: In `tool_result` for `bash`, resolves `baseCwd` from `event.details.cwd` (preferred, with `trackCd = false` so already-resolved `details.cwd` does not double-apply a relative `cd`) or `input.cwd` (fallback, with `trackCd = true`), using `extractBashReadTargetsWithCwd()` to track simple `cd <dir>` segments while still logging `project: ctx.cwd`.
   - **`stripReadSelectors`**: Preserves `scheme://` prefixes while stripping trailing OMP line/raw selectors (`:1-50`, `:-20`, `:10+30`, `:1-5,10-20`, `:raw`, `:1-50:raw`) before classifying or checking file extensions.
   - **Hashline `edit` inputs**: Scans `input.input` with `HASHLINE_HEADER_RE` (`/^\[([^\]]+?)#[0-9A-Fa-f]{4}\]\s*$/gm`) so polyglot fallback triggers on OMP hashline edits targeting `databricks.yml` or other Databricks files.

#### Bundle Root Resolution Order (`resolveBundleRoot`)
1. `DATABRICKS_SKILLS_ROOT` environment variable.
2. `getSelfBundleRoot()` — resolves `path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")` and verifies with `isDatabricksSkillsRoot()` (first 512 bytes of `SKILL.md` match `name: databricks-skills`). Covers `pi install` and `omp plugin install` automatically.
3. Six candidate directories searched under `cwd`, then `os.homedir()` (for manual single-file drop-ins):
   - `.agents/skills/databricks-skills`
   - `.claude/skills/databricks-skills`
   - `.omp/skills/databricks-skills`
   - `.omp/agent/skills/databricks-skills`
   - `.pi/skills/databricks-skills`
   - `.pi/agent/skills/databricks-skills`
4. Telemetry also performs the same ancestor walk (`resolveBundleRelative`) as the Python hook.

#### Install & Trial Commands (from [`extensions/README.md`](../extensions/README.md))
- **Pi**:
  ```sh
  pi install git:github.com/AvogadroSG1/databricks-skills        # global
  pi install -l git:github.com/AvogadroSG1/databricks-skills     # project-local
  pi -e /PATH/TO/databricks-skills                               # one-shot trial
  ```
- **OMP**:
  - *Project-local from GitHub (preferred):*
    ```sh
    apm install AvogadroSG1/databricks-skills --target codex
    mkdir -p .omp/extensions
    ln -sfn ../../.agents/skills/databricks-skills/extensions/databricks-skills.ts .omp/extensions/databricks-skills.ts
    ```
  - *Global (user-scoped `~/.omp/plugins/`) & one-shot trial:*
    ```sh
    omp plugin install git:github.com/AvogadroSG1/databricks-skills  # global plugin (user-scoped)
    omp plugin link /PATH/TO/databricks-skills                       # link local checkout (user-scoped)
    omp -e /PATH/TO/databricks-skills                                # one-shot trial
    ```
    *(Avoid combining a global plugin install with a project-local `.omp/extensions/databricks-skills.ts`. For global installs, optionally symlink the repo into `~/.omp/agent/skills/databricks-skills` or `~/.agents/skills/databricks-skills` to expose `skill://databricks-skills`.)*

---

## 5. Usage Analytics & Feedback Loop (`Usage Log` + `scripts/usage_report.py`)

### Shared JSONL Schema

All four harnesses append one compact JSON object per line to `~/.local/state/databricks-skills/usage.jsonl` (overridable via `DATABRICKS_SKILLS_LOG_DIR`):

```json
{"ts":"2026-11-29T17:00:00Z","harness":"omp","session_id":"abc-123","project":"/path/to/repo","event":"guide_read","target":"apps/databricks-apps/guide.md"}
```

| Field | Type | Description |
| --- | --- | --- |
| `ts` | ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`) | Event timestamp |
| `harness` | `"claude" \| "codex" \| "omp" \| "pi"` | Originating harness |
| `session_id` | `string` | Harness session identifier (fallback `"unknown"`) |
| `project` | `string` | Active workspace `cwd` |
| `event` | `FunnelEvent` | One of the 6 funnel stages below |
| `target` | `string` | POSIX path relative to bundle root |

### Funnel Events & Classification Rules

Implemented identically in `classify_bundle_target` ([`hooks/databricks_skills_hook.py`](../hooks/databricks_skills_hook.py)) and `classifyRelativePath` / `classifyTarget` ([`extensions/databricks-skills.ts`](../extensions/databricks-skills.ts)):

| Funnel Event | Matched Target Pattern | Trigger Source |
| --- | --- | --- |
| `hook_nudged` | `index.md` | `SessionStart` / `PreToolUse` / `before_agent_start` / `tool_call` (max 1 per session) |
| `router_loaded` | `SKILL.md` (or `Skill` tool with `databricks-skills`, or `skill://databricks-skills`) | `PostToolUse` (`Read`/`Skill`/`Bash`), `tool_result` (`read`/`bash`) |
| `index_read` | `index.md` or `<category>/index.md` (2 path segments, `parts[1] == "index.md"`) | File read or explicit bash read |
| `baseline_read` | `databricks.md` | File read or explicit bash read |
| `guide_read` | `<category>/<topic>/guide.md` (3 path segments, `parts[2] == "guide.md"`) | File read or explicit bash read |
| `reference_read` | `<category>/<topic>/references/**/*.md` (≥4 segments, `parts[2] == "references"`, ends with `.md`) | File read or explicit bash read |

### Telemetry Safety Invariants
- **Never disrupt execution**: File I/O and JSON parsing are wrapped in silent `try/except OSError` (Python) and `try/catch` (TypeScript).
- **Zero model tokens**: Telemetry hooks never emit `additionalContext` or messages.
- **Per-tool-call deduplication**: A single compound bash command reading the same guide twice emits only one event (`seen` set per tool call).
- **Noise filtering**: Skips failed tool calls (`event.isError` in OMP/Pi), advisor subagents (`ctx.agent?.name === "advisor"`), and broad search/listing commands (`EXCLUDED_COMMANDS`).

### Reporting & Pruning Loop ([`scripts/usage_report.py`](../scripts/usage_report.py))

```sh
python3 scripts/usage_report.py [--log /path/to/usage.jsonl] [--top 15]
```

Produces four sections from the shared Usage Log:
1. **Funnel**: `Unique Sessions` and `Raw Events` for all 6 funnel stages — exposes drop-off between `hook_nudged` → `index_read` → `guide_read`.
2. **Most-Used Topic Guides**: Ranked by `(-unique_sessions, -raw_events, target)`.
3. **Most-Used Deep References**: Always prints the section heading, ranked by `(-unique_sessions, -raw_events, target)` (or `  (none yet)` when zero references were read).
4. **Never-Used Topic Guides (`0` reads)**: Diffs `discover_all_guides(ROOT)` against logged `guide_read` targets to list every Topic Guide with zero reads — the primary signal for pruning dead weight, merging overlapping guides, or improving Category Index tags.

---

## 6. Testing & Verification Strategy

`databricks-skills` maintains two fast, isolated, zero-network verification checks:

1. **Bundle Conformance & Link Integrity**:
   ```sh
   python3 scripts/validate_bundle.py
   ```
   Verifies all 6 OKF v0.3 rules, frontmatter schemas, category parity, guide count (`15`), internal Markdown links, and zero leftover template references.

2. **OMP & Pi Extension Unit + Lifecycle Tests**:
   ```sh
   bun test tests/databricks-skills.extension.test.ts
   ```
   [`tests/databricks-skills.extension.test.ts`](../tests/databricks-skills.extension.test.ts) uses an in-memory `createMockHost("omp" | "pi")` harness with isolated temporary workspaces and `DATABRICKS_SKILLS_LOG_DIR` (cleaned up in `afterEach`):
   - **Helper unit tests**: `detectHarness`, `getSelfBundleRoot` (with `DATABRICKS_SKILLS_ROOT` isolated in `try/finally`), `resolveBundleRoot`, `stripReadSelectors`, `isDatabricksWorkspace`, `toolCallTouchesDatabricks` (positive on `databricks.yml`, `databricks-sdk` in `pyproject.toml`, hashline `edit` headers targeting `databricks.yml`, and `databricks jobs list`; negative on plain `main.py` in a non-Databricks repo), `classifyRelativePath` (including `databricks.md` and nested 5-segment `apps/databricks-apps/references/appkit/genie.md`), `classifyTarget` (filesystem + `skill://databricks-skills/...` + line selectors), and `extractBashReadTargets` / `extractBashReadTargetsWithCwd` (confirming `cat`/`sed`/`head` capture, `cd` tracking, and `rg`/`grep`/`find`/`ls` exclusion).
   - **Full lifecycle tests**: OMP `setLabel`, `before_agent_start` workspace nudge + `attribution: "agent"` + deferred commit on `agent_start`/`turn_start` (so discarded/retried `before_agent_start` never drops the nudge), compaction/clear re-injection without double-logging `hook_nudged`, polyglot `tool_call` fallback (`additionalContext` on OMP vs `sendMessage` steer on Pi), `advisor` / `revive` / `isError` suppression, multi-path `read` (`details.displayReadTargets` and semicolon-delimited `path`), `bash` effective `cwd` / `cd` resolution, and `tool_result` JSONL verification.

---

## 7. Lessons Learned & Gotchas

| Trap | Why It Bites | How `databricks-skills` Solves It |
| --- | --- | --- |
| Multiple `SKILL.md` files | Harnesses auto-discover every `SKILL.md` and dump 15+ skills into every system prompt. | **Single Router Skill Rule**: only root `SKILL.md`; all guides are `guide.md`; enforced by `validate_bundle.py`. |
| Frontmatter on `<category>/index.md` | Violates OKF v0.3 §8 and breaks strict OKF parsers. | Subdirectory `index.md` files MUST have no YAML frontmatter; enforced by `validate_bundle.py`. |
| False-positive workspace detection in Python/SQL/TS repos | Triggering on every `.py` or `.sql` file nudges Databricks guidance in unrelated repositories. | `is_databricks_workspace` checks only Databricks-specific markers (`databricks.yml`, `databricks.yaml`, `.databricks/`) and bounded 16 KiB dependency scans of `pyproject.toml`/`requirements.txt`/`package.json` for Databricks SDK/AppKit packages. |
| Counting `rg`/`grep`/`find`/`ls` in bash telemetry | Searching the bundle inflates `guide_read` counts and hides truly unused guides. | Explicit `READ_COMMANDS` allowlist + `EXCLUDED_COMMANDS` denylist + `FLAGS_WITH_ARG` + `sed` `.md` filter. |
| OMP vs. Pi `setLabel` & `tool_call` divergence | Calling 1-arg `setLabel` on Pi misuses entry bookmarking; returning `additionalContext` from Pi `tool_call` is ignored. | Runtime `detectHarness(pi)` branches cleanly on `setLabel`, `before_agent_start.attribution`, and `tool_call` (`additionalContext` vs `sendMessage` steer). |
| Failing closed in `tool_call` | An uncaught exception in a `tool_call` handler can block the agent from running tools. | Wrap `tool_call` and `tool_result` handlers in `try/catch` returning `undefined`. |
| APM consumer vs. producer scope & copied hook scripts | Running bare `apm install` inside the producer checkout does not self-install the root router or `hooks/hooks.json`, publisher `targets:` do not select a clean consumer's harness, and dependency installs copy `databricks_skills_hook.py` outside the skill root (`.claude/hooks/databricks-skills/` or `.codex/hooks/databricks-skills/`). | Install from a consumer project with an explicit `--target` (see [`hooks/README.md`](../hooks/README.md)); let `bundle_root()` probe sibling `.agents/skills/databricks-skills` and `.claude/skills/databricks-skills` while `resolve_bundle_relative()` handles ancestor-walk telemetry only. |
| Compaction drops injected context | After compaction, the agent forgets the nudge; re-logging it inflates `hook_nudged` counts. | Reset context injection flag (`session_compact` / `source == "compact"`) while keeping session-level `hook_nudged` deduplication separate. |
| OMP read selectors & hashline edits | `read` paths like `index.md:1-50:raw` or `edit` inputs like `[databricks.yml#A1B2]` miss naive suffix checks. | `stripReadSelectors()` strips trailing line/raw selectors while preserving `skill://`, and `HASHLINE_HEADER_RE` extracts paths from `edit` payloads. |
| Discarded `before_agent_start` retries | Marking `injectedInCurrentContext = true` and logging `hook_nudged` inside `before_agent_start` drops the nudge if OMP discards and retries turn preparation. | Store `pendingStartNudge` in `before_agent_start` and commit it in `agent_start`/`turn_start` (with safety-net commits in `tool_call`/`tool_result`); clear it in `resetContextNudge()`. |
| Multi-path `read` & `bash` effective `cwd` | OMP multi-path `read` calls (`details.displayReadTargets` / semicolon-delimited `path`) and `bash` commands using `cwd` or `cd <dir> && cat <rel>` miss naive single-path `ctx.cwd` classification. | Prefer `details.displayReadTargets` or split `input.path` on `;` for `read`; resolve `details.cwd` / `input.cwd` and track `cd` segments via `extractBashReadTargetsWithCwd()` (disabling `trackCd` when `details.cwd` is already resolved). |
