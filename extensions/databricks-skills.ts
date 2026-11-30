/**
 * First-class OMP and Pi extension for the databricks-skills OKF v0.3 bundle.
 *
 * Adapted from the OMP/Pi extension architecture of `hooks/databricks_skills_hook.py`
 * and compatible with both OMP (`@oh-my-pi/pi-coding-agent`) and Pi
 * (`@earendil-works/pi-coding-agent` / `@mariozechner/pi-coding-agent`)
 * with zero runtime dependencies beyond Node.js built-ins.
 *
 * Provides:
 * 1. Databricks workspace nudge on session start / post-compaction / post-clear via `before_agent_start`.
 * 2. Fallback Databricks file/command nudge via `tool_call` (at most once per context window, for polyglot repos).
 * 3. Silent usage telemetry on `tool_result` (`read` including `skill://databricks-skills/...`, and explicit `bash` reads)
 *    written to `~/.local/state/databricks-skills/usage.jsonl` (or `$DATABRICKS_SKILLS_LOG_DIR/usage.jsonl`),
 *    compatible with `scripts/usage_report.py`.
 *
 * Environment overrides:
 *   DATABRICKS_SKILLS_ROOT     Override resolved databricks-skills bundle root.
 *   DATABRICKS_SKILLS_LOG_DIR  Override usage.jsonl directory (default: ~/.local/state/databricks-skills).
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

export type HarnessName = "omp" | "pi";

export type FunnelEvent =
	| "hook_nudged"
	| "router_loaded"
	| "index_read"
	| "baseline_read"
	| "guide_read"
	| "reference_read";

export interface ExtensionContextLike {
	cwd: string;
	agent?: { name?: string };
	sessionManager?: {
		getSessionId?: () => string;
	};
}

export interface BeforeAgentStartEventLike {
	reason?: string;
}

export interface ToolCallEventLike {
	toolName: string;
	input?: Record<string, unknown>;
}

export interface ToolResultEventLike {
	toolName: string;
	input?: Record<string, unknown>;
	details?: Record<string, unknown>;
	isError?: boolean;
}

export interface ExtensionAPILike {
	zod?: unknown;
	arktype?: unknown;
	setLabel?: (...args: unknown[]) => void;
	sendMessage?: (
		message: {
			customType: string;
			content: string;
			display?: boolean;
			attribution?: string;
		},
		options?: {
			triggerTurn?: boolean;
			deliverAs?: "steer" | "followUp" | "nextTurn";
		},
	) => void;
	on(
		event: "before_agent_start",
		handler: (event: BeforeAgentStartEventLike, ctx: ExtensionContextLike) => unknown,
	): void;
	on(event: "tool_call", handler: (event: ToolCallEventLike, ctx: ExtensionContextLike) => unknown): void;
	on(event: "tool_result", handler: (event: ToolResultEventLike, ctx: ExtensionContextLike) => unknown): void;
	on(event: string, handler: (event: unknown, ctx: ExtensionContextLike) => unknown): void;
}

const DATABRICKS_FILE_NAMES: Record<string, true> = {
	"databricks.yml": true,
	"databricks.yaml": true,
};

const DATABRICKS_CODE_EXTS: Record<string, true> = {
	".yml": true,
	".yaml": true,
	".py": true,
	".sql": true,
	".json": true,
	".toml": true,
	".sh": true,
};

const DATABRICKS_DEP_FILES = ["pyproject.toml", "requirements.txt", "package.json"] as const;
const DATABRICKS_DEP_RE =
	/(?:databricks-sdk|databricks-connect|databricks-sql-connector|@databricks\/appkit|databricks\.sdk)/i;
const DEP_SCAN_LIMIT_BYTES = 16 * 1024;

const READ_COMMANDS: Record<string, true> = {
	cat: true,
	sed: true,
	head: true,
	tail: true,
	nl: true,
	bat: true,
	less: true,
	more: true,
};

const EXCLUDED_COMMANDS: Record<string, true> = {
	rg: true,
	grep: true,
	egrep: true,
	fgrep: true,
	ag: true,
	ack: true,
	find: true,
	fd: true,
	ls: true,
	tree: true,
	wc: true,
};

// Flags that consume a following argument token, per command (so `cat -n file` still captures `file`).
const FLAGS_WITH_ARG: Record<string, Record<string, true>> = {
	head: { "-n": true, "-c": true, "--lines": true, "--bytes": true },
	tail: { "-n": true, "-c": true, "--lines": true, "--bytes": true },
	sed: { "-e": true, "-f": true },
	bat: { "-r": true, "-l": true, "--line-range": true, "--language": true, "--theme": true },
	nl: {
		"-b": true,
		"-d": true,
		"-f": true,
		"-h": true,
		"-i": true,
		"-l": true,
		"-n": true,
		"-s": true,
		"-v": true,
		"-w": true,
	},
};

const DATABRICKS_COMMAND_RE =
	/(?:\bdatabricks\b|databricks\.ya?ml\b|databricks-sdk\b|databricks-connect\b|@databricks\/appkit|DATABRICKS_HOST\b|DATABRICKS_CONFIG_PROFILE\b|from\s+databricks\b)/;
const SKILL_NAME_RE = /^name:\s*['"]?databricks-skills['"]?\s*$/m;
const HASHLINE_HEADER_RE = /^\[([^\]]+?)#[0-9A-Fa-f]{4}\]\s*$/gm;
// Strips trailing OMP read selectors such as `:1-50`, `:-20`, `:10+30`, `:1-5,10-20`, `:raw`, `:1-50:raw`.
const READ_SELECTOR_RE = /(?:(?::raw)?(?::(?:(?:\d+(?:-\d*|\+\d+)?|-\d+)(?:,(?:\d+(?:-\d*|\+\d+)?|-\d+))*))?(?::raw)?)$/;

export function detectHarness(pi: ExtensionAPILike): HarnessName {
	// OMP exposes `pi.zod` / `pi.arktype` and a 1-arg `pi.setLabel(label)`.
	// Pi does not expose `pi.zod`/`pi.arktype`, and its `pi.setLabel(entryId, label)` takes 2 args.
	if (
		pi.zod !== undefined ||
		pi.arktype !== undefined ||
		(typeof pi.setLabel === "function" && pi.setLabel.length === 1)
	) {
		return "omp";
	}
	return "pi";
}

function expandHome(p: string): string {
	if (p === "~") return os.homedir();
	if (p.startsWith("~/")) return path.join(os.homedir(), p.slice(2));
	return p;
}

export function stripReadSelectors(rawPath: string): string {
	// Keep scheme prefixes intact (e.g. `skill://databricks-skills/index.md:1-50`).
	const schemeEnd = rawPath.indexOf("://");
	const prefix = schemeEnd >= 0 ? rawPath.slice(0, schemeEnd + 3) : "";
	const rest = schemeEnd >= 0 ? rawPath.slice(schemeEnd + 3) : rawPath;
	return prefix + rest.replace(READ_SELECTOR_RE, "");
}

export function isDatabricksSkillsRoot(dir: string): boolean {
	const skillMd = path.join(dir, "SKILL.md");
	try {
		const stat = fs.statSync(skillMd);
		if (!stat.isFile()) return false;
		const fd = fs.openSync(skillMd, "r");
		try {
			const buf = Buffer.alloc(512);
			const bytes = fs.readSync(fd, buf, 0, 512, 0);
			const head = buf.subarray(0, bytes).toString("utf8");
			return SKILL_NAME_RE.test(head);
		} finally {
			fs.closeSync(fd);
		}
	} catch {
		return false;
	}
}

export function getSelfBundleRoot(): string | null {
	try {
		const here = path.dirname(fileURLToPath(import.meta.url));
		const candidate = path.resolve(here, "..");
		return isDatabricksSkillsRoot(candidate) ? candidate : null;
	} catch {
		return null;
	}
}

export function resolveBundleRoot(cwd: string): string | null {
	const envRoot = process.env.DATABRICKS_SKILLS_ROOT;
	if (envRoot) {
		return path.resolve(expandHome(envRoot));
	}

	// When installed as a Pi package or OMP plugin, this file lives at `<bundle>/extensions/databricks-skills.ts`.
	const selfRoot = getSelfBundleRoot();
	if (selfRoot) {
		return selfRoot;
	}

	const searchBases = [path.resolve(cwd), os.homedir()];
	const relativeCandidates = [
		path.join(".agents", "skills", "databricks-skills"),
		path.join(".claude", "skills", "databricks-skills"),
		path.join(".omp", "skills", "databricks-skills"),
		path.join(".omp", "agent", "skills", "databricks-skills"),
		path.join(".pi", "skills", "databricks-skills"),
		path.join(".pi", "agent", "skills", "databricks-skills"),
	];

	for (const base of searchBases) {
		for (const rel of relativeCandidates) {
			const candidate = path.resolve(base, rel);
			if (isDatabricksSkillsRoot(candidate)) {
				return candidate;
			}
		}
	}

	return null;
}

export function getLogPath(): string {
	const envDir = process.env.DATABRICKS_SKILLS_LOG_DIR;
	const logDir = envDir ? expandHome(envDir) : path.join(os.homedir(), ".local", "state", "databricks-skills");
	return path.join(logDir, "usage.jsonl");
}

function appendEvent(
	harness: HarnessName,
	sessionId: string,
	project: string,
	event: FunnelEvent,
	target: string,
): void {
	try {
		const lp = getLogPath();
		fs.mkdirSync(path.dirname(lp), { recursive: true });
		const record = {
			ts: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
			harness,
			session_id: sessionId || "unknown",
			project,
			event,
			target,
		};
		fs.appendFileSync(lp, `${JSON.stringify(record)}\n`, "utf8");
	} catch {
		// Telemetry must never break agent execution.
	}
}

function hasDatabricksMarkers(dir: string): boolean {
	for (const marker of ["databricks.yml", "databricks.yaml"]) {
		try {
			if (fs.statSync(path.join(dir, marker)).isFile()) return true;
		} catch {
			// continue
		}
	}
	try {
		if (fs.statSync(path.join(dir, ".databricks")).isDirectory()) return true;
	} catch {
		// continue
	}
	return false;
}

export function isDatabricksWorkspace(cwd: string): boolean {
	try {
		if (!fs.statSync(cwd).isDirectory()) return false;
	} catch {
		return false;
	}

	if (hasDatabricksMarkers(cwd)) return true;

	// Check one level down in non-hidden subdirectories
	try {
		for (const entry of fs.readdirSync(cwd, { withFileTypes: true })) {
			if (entry.isDirectory() && !entry.name.startsWith(".")) {
				if (hasDatabricksMarkers(path.join(cwd, entry.name))) return true;
			}
		}
	} catch {
		// ignore unreadable directory
	}

	// Bounded dependency scan in top-level manifest files (first 16 KiB)
	for (const depFile of DATABRICKS_DEP_FILES) {
		const filePath = path.join(cwd, depFile);
		try {
			if (!fs.statSync(filePath).isFile()) continue;
			const fd = fs.openSync(filePath, "r");
			try {
				const buf = Buffer.alloc(DEP_SCAN_LIMIT_BYTES);
				const bytes = fs.readSync(fd, buf, 0, DEP_SCAN_LIMIT_BYTES, 0);
				const chunk = buf.subarray(0, bytes).toString("utf8");
				if (DATABRICKS_DEP_RE.test(chunk)) return true;
			} finally {
				fs.closeSync(fd);
			}
		} catch {
			// continue
		}
	}

	return false;
}

export function pathLooksLikeDatabricks(candidate: string, inWorkspace = false): boolean {
	if (!candidate) return false;
	const cleaned = stripReadSelectors(candidate.trim());
	const base = path.basename(cleaned);
	if (Object.hasOwn(DATABRICKS_FILE_NAMES, base)) return true;

	const normalizedParts = cleaned.split(/[\\/]/);
	if (normalizedParts.includes(".databricks")) return true;

	const lower = base.toLowerCase();
	const ext = path.extname(lower);
	if (lower.includes("databricks") && Object.hasOwn(DATABRICKS_CODE_EXTS, ext)) {
		return true;
	}
	if (base === "app.yaml" && inWorkspace) {
		return true;
	}
	return false;
}

export function toolCallTouchesDatabricks(
	toolName: string,
	input: Record<string, unknown>,
	inWorkspace = false,
): boolean {
	if (!["read", "edit", "write", "bash", "ast_grep", "ast_edit"].includes(toolName)) {
		return false;
	}

	const candidates: string[] = [];
	for (const key of ["path", "file_path"]) {
		const val = input[key];
		if (typeof val === "string") candidates.push(val);
	}
	if (Array.isArray(input.paths)) {
		for (const val of input.paths) {
			if (typeof val === "string") candidates.push(val);
		}
	}
	if (toolName === "edit" && typeof input.input === "string") {
		for (const match of input.input.matchAll(HASHLINE_HEADER_RE)) {
			if (match[1]) candidates.push(match[1]);
		}
	}
	if (toolName === "bash" && typeof input.command === "string") {
		if (DATABRICKS_COMMAND_RE.test(input.command)) return true;
	}

	return candidates.some((c) => pathLooksLikeDatabricks(c, inWorkspace));
}

export function classifyRelativePath(relPosix: string): [FunnelEvent, string] | null {
	const rel = relPosix.replace(/^\/+|\/+$/g, "");
	if (!rel || rel === "SKILL.md") {
		return ["router_loaded", "SKILL.md"];
	}
	if (rel === "databricks.md") {
		return ["baseline_read", rel];
	}
	const parts = rel.split("/");
	if (rel === "index.md" || (parts.length === 2 && parts[1] === "index.md")) {
		return ["index_read", rel];
	}
	if (parts.length === 3 && parts[2] === "guide.md") {
		return ["guide_read", rel];
	}
	if (parts.length >= 4 && parts[2] === "references" && rel.endsWith(".md")) {
		return ["reference_read", rel];
	}
	return null;
}

function safeRealpath(p: string): string {
	try {
		return fs.realpathSync(p);
	} catch {
		return path.resolve(p);
	}
}

function resolveBundleRelative(candidate: string, defaultRoot: string | null): string | null {
	const resolved = safeRealpath(candidate);

	if (defaultRoot) {
		const rootReal = safeRealpath(defaultRoot);
		const rel = path.relative(rootReal, resolved);
		if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) {
			return rel.split(path.sep).join("/");
		}
	}

	// Walk ancestors to catch reads from any installed databricks-skills bundle (e.g. .agents/skills/databricks-skills/).
	let dir = path.dirname(resolved);
	while (true) {
		if (isDatabricksSkillsRoot(dir)) {
			const rel = path.relative(dir, resolved);
			if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) {
				return rel.split(path.sep).join("/");
			}
			return null;
		}
		const parent = path.dirname(dir);
		if (parent === dir) break;
		dir = parent;
	}

	return null;
}

export function classifyTarget(
	rawTarget: string,
	cwd: string,
	defaultRoot: string | null,
): [FunnelEvent, string] | null {
	const cleaned = stripReadSelectors(rawTarget.trim());
	if (!cleaned) return null;

	// Native OMP skill:// URI support (e.g. `skill://databricks-skills`, `skill://databricks-skills/index.md`).
	if (cleaned === "skill://databricks-skills" || cleaned === "skill://databricks-skills/") {
		return ["router_loaded", "SKILL.md"];
	}
	if (cleaned.startsWith("skill://databricks-skills/")) {
		const rel = cleaned.slice("skill://databricks-skills/".length);
		return classifyRelativePath(rel);
	}

	const expanded = expandHome(cleaned);
	const absPath = path.isAbsolute(expanded) ? expanded : path.resolve(cwd, expanded);
	const rel = resolveBundleRelative(absPath, defaultRoot);
	if (!rel) return null;
	return classifyRelativePath(rel);
}

function shellSplit(segment: string): string[] {
	const tokens: string[] = [];
	let current = "";
	let quote: "'" | '"' | null = null;
	let escape = false;

	for (let i = 0; i < segment.length; i++) {
		const ch = segment[i];
		if (escape) {
			current += ch;
			escape = false;
			continue;
		}
		if (ch === "\\" && quote !== "'") {
			escape = true;
			continue;
		}
		if (quote) {
			if (ch === quote) {
				quote = null;
			} else {
				current += ch;
			}
			continue;
		}
		if (ch === "'" || ch === '"') {
			quote = ch;
			continue;
		}
		if (/\s/.test(ch)) {
			if (current.length > 0) {
				tokens.push(current);
				current = "";
			}
			continue;
		}
		current += ch;
	}
	if (current.length > 0) tokens.push(current);
	return tokens;
}

export function extractBashReadTargetsWithCwd(
	command: string,
	baseCwd: string,
	trackCd = true,
): Array<{ target: string; cwd: string }> {
	const segments = command.split(/\s*(?:&&|\|\||;|\|)\s*/);
	const found: Array<{ target: string; cwd: string }> = [];
	let currentCwd = path.resolve(baseCwd);

	for (const rawSeg of segments) {
		const seg = rawSeg.trim();
		if (!seg) continue;
		const tokens = shellSplit(seg);
		if (tokens.length === 0) continue;

		let idx = 0;
		while (idx < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[idx])) {
			idx++;
		}
		if (idx >= tokens.length) continue;

		const cmd = path.basename(tokens[idx]);
		if (trackCd && cmd === "cd") {
			let afterDoubleDash = false;
			let dirArg: string | null = null;
			const args = tokens.slice(idx + 1);
			for (const tok of args) {
				if (!afterDoubleDash && tok === "--") {
					afterDoubleDash = true;
					continue;
				}
				if (!afterDoubleDash && tok.startsWith("-")) {
					continue;
				}
				dirArg = tok;
				break;
			}
			if (dirArg) {
				const expanded = expandHome(dirArg);
				currentCwd = path.isAbsolute(expanded) ? path.resolve(expanded) : path.resolve(currentCwd, expanded);
			} else if (args.length === 0) {
				currentCwd = os.homedir();
			}
			continue;
		}

		if (Object.hasOwn(EXCLUDED_COMMANDS, cmd) || !Object.hasOwn(READ_COMMANDS, cmd)) continue;

		const cmdArgFlags = Object.hasOwn(FLAGS_WITH_ARG, cmd) ? FLAGS_WITH_ARG[cmd] : undefined;
		let skipNext = false;
		for (const tok of tokens.slice(idx + 1)) {
			if (skipNext) {
				skipNext = false;
				continue;
			}
			if (cmdArgFlags && Object.hasOwn(cmdArgFlags, tok)) {
				skipNext = true;
				continue;
			}
			if (tok.startsWith("-") || tok === ">" || tok === ">>" || tok === "<" || tok === "2>&1") {
				continue;
			}
			if (cmd === "sed" && !tok.endsWith(".md")) {
				continue;
			}
			found.push({ target: tok, cwd: currentCwd });
		}
	}

	return found;
}

export function extractBashReadTargets(command: string): string[] {
	return extractBashReadTargetsWithCwd(command, ".", false).map((entry) => entry.target);
}

export function nudgeMessage(root: string): string {
	return (
		`Databricks workspace/file detected. Consult the databricks-skills progressive-disclosure TOC at ` +
		`${path.join(root, "index.md")} (and baseline defaults at ${path.join(root, "databricks.md")}, precedence: ` +
		`project conventions > databricks.md > Topic Guide) and open only the matching Category Index and Topic Guide.`
	);
}

function getSessionId(ctx: ExtensionContextLike): string {
	return ctx.sessionManager?.getSessionId?.() || "unknown";
}

export default function databricksSkillsExtension(pi: ExtensionAPILike): void {
	const harness = detectHarness(pi);

	// OMP's `setLabel(label)` names the extension; Pi's `setLabel(entryId, label)` bookmarks a session entry.
	if (harness === "omp" && typeof pi.setLabel === "function") {
		pi.setLabel("databricks-skills");
	}

	let injectedInCurrentContext = false;
	let pendingStartNudge: { sessionId: string; cwd: string } | null = null;
	const loggedNudgeSessions = new Set<string>();

	const recordNudgeOnce = (sessionId: string, cwd: string): void => {
		if (loggedNudgeSessions.has(sessionId)) return;
		loggedNudgeSessions.add(sessionId);
		appendEvent(harness, sessionId, cwd, "hook_nudged", "index.md");
	};

	const commitPendingStartNudge = (): void => {
		if (!pendingStartNudge) return;
		injectedInCurrentContext = true;
		recordNudgeOnce(pendingStartNudge.sessionId, pendingStartNudge.cwd);
		pendingStartNudge = null;
	};

	const resetContextNudge = (): void => {
		injectedInCurrentContext = false;
		pendingStartNudge = null;
	};

	pi.on("session_start", resetContextNudge);
	pi.on("session_switch", resetContextNudge);
	pi.on("session_compact", resetContextNudge);
	pi.on("session_clear", resetContextNudge);
	pi.on("session_tree", resetContextNudge);
	pi.on("agent_start", commitPendingStartNudge);
	pi.on("turn_start", commitPendingStartNudge);

	// Session-start / post-compaction nudge for Databricks workspaces (mirrors SessionStart hook).
	pi.on("before_agent_start", async (event: BeforeAgentStartEventLike, ctx: ExtensionContextLike) => {
		if (event && event.reason === "revive") return;
		if (ctx.agent?.name === "advisor") return;
		if (injectedInCurrentContext) return;
		if (!isDatabricksWorkspace(ctx.cwd)) return;

		const root = resolveBundleRoot(ctx.cwd);
		if (!root) return;

		pendingStartNudge = { sessionId: getSessionId(ctx), cwd: ctx.cwd };
		const message: {
			customType: string;
			content: string;
			display: boolean;
			attribution?: string;
		} = {
			customType: "databricks-skills-nudge",
			content: nudgeMessage(root),
			display: false,
		};
		if (harness === "omp") {
			message.attribution = "agent";
		}

		return { message };
	});

	// Fallback nudge when a Databricks file/command is touched in a non-Databricks-root workspace (mirrors PreToolUse hook).
	// Wrapped in try/catch so a nudge error can never fail-closed and block tool execution.
	pi.on("tool_call", async (event: ToolCallEventLike, ctx: ExtensionContextLike) => {
		try {
			if (ctx.agent?.name === "advisor") return;
			commitPendingStartNudge();
			if (injectedInCurrentContext) return;
			const input = event.input ?? {};
			if (!toolCallTouchesDatabricks(event.toolName, input, false)) return;
			const root = resolveBundleRoot(ctx.cwd);
			if (!root) return;

			injectedInCurrentContext = true;
			recordNudgeOnce(getSessionId(ctx), ctx.cwd);

			const content = nudgeMessage(root);
			if (harness === "omp") {
				return { additionalContext: content };
			}

			// Pi's `tool_call` return only controls blocking; queue a hidden steer message for the next LLM step.
			pi.sendMessage?.(
				{
					customType: "databricks-skills-nudge",
					content,
					display: false,
				},
				{
					deliverAs: "steer",
					triggerTurn: true,
				},
			);
			return;
		} catch {
			return;
		}
	});

	// Silent usage telemetry for databricks-skills bundle reads (mirrors PostToolUse hook).
	pi.on("tool_result", async (event: ToolResultEventLike, ctx: ExtensionContextLike) => {
		try {
			if (ctx.agent?.name === "advisor") return;
			commitPendingStartNudge();
			if (event.isError) return;

			const input = event.input ?? {};
			const targets: Array<{ target: string; cwd: string }> = [];

			if (event.toolName === "read") {
				const displayTargets = event.details?.displayReadTargets;
				if (Array.isArray(displayTargets)) {
					for (const item of displayTargets) {
						if (typeof item === "string" && item.trim()) {
							targets.push({ target: item.trim(), cwd: ctx.cwd });
						}
					}
				} else {
					const fp = input.path ?? input.file_path;
					if (typeof fp === "string" && fp) {
						for (const part of fp.split(";")) {
							const trimmed = part.trim();
							if (trimmed) {
								targets.push({ target: trimmed, cwd: ctx.cwd });
							}
						}
					}
				}
			} else if (event.toolName === "bash") {
				const cmd = input.command;
				if (typeof cmd === "string" && cmd) {
					const detailsCwd =
						typeof event.details?.cwd === "string" && event.details.cwd.trim() ? event.details.cwd.trim() : null;
					const inputCwd = typeof input.cwd === "string" && input.cwd.trim() ? input.cwd.trim() : null;
					const rawBaseCwd = detailsCwd ?? inputCwd;
					const baseCwd = rawBaseCwd
						? path.isAbsolute(expandHome(rawBaseCwd))
							? path.resolve(expandHome(rawBaseCwd))
							: path.resolve(ctx.cwd, expandHome(rawBaseCwd))
						: ctx.cwd;
					targets.push(...extractBashReadTargetsWithCwd(cmd, baseCwd, !detailsCwd));
				}
			}

			if (targets.length === 0) return;

			const root = resolveBundleRoot(ctx.cwd);
			const sessionId = getSessionId(ctx);
			const seen = new Set<string>();

			for (const entry of targets) {
				const classified = classifyTarget(entry.target, entry.cwd, root);
				if (!classified) continue;
				const key = `${classified[0]}:${classified[1]}`;
				if (seen.has(key)) continue;
				seen.add(key);
				appendEvent(harness, sessionId, ctx.cwd, classified[0], classified[1]);
			}
		} catch {
			// Telemetry must never disrupt tool results.
		}
	});
}
