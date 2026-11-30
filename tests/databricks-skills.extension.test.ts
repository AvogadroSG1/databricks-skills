import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import databricksSkillsExtension, {
	classifyRelativePath,
	classifyTarget,
	detectHarness,
	type ExtensionAPILike,
	type ExtensionContextLike,
	extractBashReadTargets,
	extractBashReadTargetsWithCwd,
	getSelfBundleRoot,
	isDatabricksWorkspace,
	resolveBundleRoot,
	stripReadSelectors,
	toolCallTouchesDatabricks,
} from "../extensions/databricks-skills.ts";

interface MockHost {
	api: ExtensionAPILike;
	handlers: Map<string, Array<(event: unknown, ctx: ExtensionContextLike) => unknown>>;
	labelsCalled: unknown[][];
	sentMessages: Array<{ message: unknown; options: unknown }>;
	emit: (eventName: string, event: unknown, ctx: ExtensionContextLike) => Promise<unknown[]>;
}

function createMockHost(kind: "omp" | "pi"): MockHost {
	const handlers = new Map<string, Array<(event: unknown, ctx: ExtensionContextLike) => unknown>>();
	const labelsCalled: unknown[][] = [];
	const sentMessages: Array<{ message: unknown; options: unknown }> = [];

	const api: ExtensionAPILike = {
		...(kind === "omp"
			? {
					zod: {},
					setLabel: (label: unknown) => {
						labelsCalled.push([label]);
					},
				}
			: {
					setLabel: (entryId: unknown, label: unknown) => {
						labelsCalled.push([entryId, label]);
					},
				}),
		sendMessage: (message, options) => {
			sentMessages.push({ message, options });
		},
		on: ((event: string, handler: (event: unknown, ctx: ExtensionContextLike) => unknown) => {
			const list = handlers.get(event) ?? [];
			list.push(handler);
			handlers.set(event, list);
		}) as ExtensionAPILike["on"],
	};

	return {
		api,
		handlers,
		labelsCalled,
		sentMessages,
		async emit(eventName: string, event: unknown, ctx: ExtensionContextLike): Promise<unknown[]> {
			const list = handlers.get(eventName) ?? [];
			const results: unknown[] = [];
			for (const fn of list) {
				results.push(await fn(event, ctx));
			}
			return results;
		},
	};
}

describe("databricks-skills extension helpers", () => {
	test("detectHarness distinguishes OMP from Pi", () => {
		expect(detectHarness(createMockHost("omp").api)).toBe("omp");
		expect(detectHarness(createMockHost("pi").api)).toBe("pi");
	});

	test("getSelfBundleRoot resolves repository root", () => {
		const prevRoot = process.env.DATABRICKS_SKILLS_ROOT;
		delete process.env.DATABRICKS_SKILLS_ROOT;
		try {
			const expectedRoot = path.resolve(import.meta.dir, "..");
			expect(getSelfBundleRoot()).toBe(expectedRoot);
			expect(resolveBundleRoot(os.tmpdir())).toBe(expectedRoot);
		} finally {
			if (prevRoot === undefined) delete process.env.DATABRICKS_SKILLS_ROOT;
			else process.env.DATABRICKS_SKILLS_ROOT = prevRoot;
		}
	});

	test("stripReadSelectors preserves skill:// scheme and removes line/raw selectors", () => {
		expect(stripReadSelectors("skill://databricks-skills/index.md:1-50")).toBe(
			"skill://databricks-skills/index.md",
		);
		expect(stripReadSelectors("skill://databricks-skills/databricks.md:1-10:raw")).toBe(
			"skill://databricks-skills/databricks.md",
		);
		expect(stripReadSelectors("databricks.yml:-20")).toBe("databricks.yml");
		expect(stripReadSelectors("databricks.yml:10+30")).toBe("databricks.yml");
	});

	test("classifyRelativePath maps bundle tiers including nested references", () => {
		expect(classifyRelativePath("SKILL.md")).toEqual(["router_loaded", "SKILL.md"]);
		expect(classifyRelativePath("databricks.md")).toEqual(["baseline_read", "databricks.md"]);
		expect(classifyRelativePath("index.md")).toEqual(["index_read", "index.md"]);
		expect(classifyRelativePath("platform-dev/index.md")).toEqual(["index_read", "platform-dev/index.md"]);
		expect(classifyRelativePath("data-engineering/databricks-jobs/guide.md")).toEqual([
			"guide_read",
			"data-engineering/databricks-jobs/guide.md",
		]);
		expect(classifyRelativePath("apps/databricks-apps/references/appkit/genie.md")).toEqual([
			"reference_read",
			"apps/databricks-apps/references/appkit/genie.md",
		]);
		expect(classifyRelativePath("hooks/README.md")).toBeNull();
	});

	test("classifyTarget handles skill:// URIs and filesystem paths", () => {
		const root = path.resolve(import.meta.dir, "..");
		expect(classifyTarget("skill://databricks-skills", root, root)).toEqual(["router_loaded", "SKILL.md"]);
		expect(classifyTarget("skill://databricks-skills/ai-serving/index.md:1-40", root, root)).toEqual([
			"index_read",
			"ai-serving/index.md",
		]);
		expect(classifyTarget(path.join(root, "databricks.md") + ":raw", root, root)).toEqual([
			"baseline_read",
			"databricks.md",
		]);
	});

	test("isDatabricksWorkspace and toolCallTouchesDatabricks detect Databricks markers and avoid false positives", () => {
		const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dbx-ws-helper-"));
		try {
			const dabDir = path.join(tmp, "dab-ws");
			const sdkDir = path.join(tmp, "sdk-ws");
			const plainDir = path.join(tmp, "plain-py");
			fs.mkdirSync(dabDir, { recursive: true });
			fs.mkdirSync(sdkDir, { recursive: true });
			fs.mkdirSync(plainDir, { recursive: true });
			fs.writeFileSync(path.join(dabDir, "databricks.yml"), "bundle:\n  name: demo\n", "utf8");
			fs.writeFileSync(
				path.join(sdkDir, "pyproject.toml"),
				'[project]\ndependencies = ["databricks-sdk>=0.40.0"]\n',
				"utf8",
			);
			fs.writeFileSync(path.join(plainDir, "main.py"), "print('hello')\n", "utf8");

			expect(isDatabricksWorkspace(dabDir)).toBe(true);
			expect(isDatabricksWorkspace(sdkDir)).toBe(true);
			expect(isDatabricksWorkspace(plainDir)).toBe(false);
		} finally {
			fs.rmSync(tmp, { recursive: true, force: true });
		}

		expect(toolCallTouchesDatabricks("read", { path: "bundles/etl/databricks.yml:1-50" })).toBe(true);
		expect(toolCallTouchesDatabricks("write", { path: "databricks.yaml" })).toBe(true);
		expect(
			toolCallTouchesDatabricks("edit", { input: "[databricks.yml#A1B2]\nPUT 1.=1:\n+bundle:" }),
		).toBe(true);
		expect(toolCallTouchesDatabricks("bash", { command: "databricks jobs list --profile dev" })).toBe(true);
		expect(toolCallTouchesDatabricks("read", { path: "main.py" })).toBe(false);
		expect(toolCallTouchesDatabricks("bash", { command: "git status" })).toBe(false);
	});

	test("extractBashReadTargets captures explicit reads and ignores search commands", () => {
		expect(extractBashReadTargets("cat -n databricks.md && head -n 20 index.md")).toEqual([
			"databricks.md",
			"index.md",
		]);
		expect(extractBashReadTargets("rg databricks.md . && find . -name '*.md'")).toEqual([]);
		expect(extractBashReadTargets("sed -n '1,30p' platform-dev/index.md")).toEqual(["platform-dev/index.md"]);
	});

	test("extractBashReadTargetsWithCwd tracks cd segments when enabled", () => {
		const root = path.resolve(import.meta.dir, "..");
		expect(
			extractBashReadTargetsWithCwd(
				`cd "${root}" && cat databricks.md && cd platform-dev && head -n 5 index.md`,
				os.tmpdir(),
				true,
			),
		).toEqual([
			{ target: "databricks.md", cwd: root },
			{ target: "index.md", cwd: path.join(root, "platform-dev") },
		]);
		expect(extractBashReadTargetsWithCwd("cd - && cat databricks.md", root, true)).toEqual([
			{ target: "databricks.md", cwd: root },
		]);
		expect(extractBashReadTargetsWithCwd("cd subdir && cat databricks.md", root, false)).toEqual([
			{ target: "databricks.md", cwd: root },
		]);
	});
});

describe("databricks-skills extension lifecycle (OMP & Pi)", () => {
	let tmpDir: string;
	let logDir: string;
	let dbxWorkspace: string;
	let nonDbxWorkspace: string;
	let prevLogDir: string | undefined;
	let prevRoot: string | undefined;

	beforeEach(() => {
		tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "databricks-skills-ext-test-"));
		logDir = path.join(tmpDir, "logs");
		dbxWorkspace = path.join(tmpDir, "dbx-repo");
		nonDbxWorkspace = path.join(tmpDir, "polyglot-repo");
		fs.mkdirSync(dbxWorkspace, { recursive: true });
		fs.mkdirSync(nonDbxWorkspace, { recursive: true });
		fs.writeFileSync(path.join(dbxWorkspace, "databricks.yml"), "bundle:\n  name: demo\n", "utf8");

		prevLogDir = process.env.DATABRICKS_SKILLS_LOG_DIR;
		prevRoot = process.env.DATABRICKS_SKILLS_ROOT;
		process.env.DATABRICKS_SKILLS_LOG_DIR = logDir;
		delete process.env.DATABRICKS_SKILLS_ROOT;
	});

	afterEach(() => {
		if (prevLogDir === undefined) delete process.env.DATABRICKS_SKILLS_LOG_DIR;
		else process.env.DATABRICKS_SKILLS_LOG_DIR = prevLogDir;

		if (prevRoot === undefined) delete process.env.DATABRICKS_SKILLS_ROOT;
		else process.env.DATABRICKS_SKILLS_ROOT = prevRoot;

		fs.rmSync(tmpDir, { recursive: true, force: true });
	});

	test("OMP host sets label, nudges once per context, resets on compact, and logs omp harness", async () => {
		const host = createMockHost("omp");
		databricksSkillsExtension(host.api);

		expect(host.labelsCalled).toEqual([["databricks-skills"]]);
		expect(isDatabricksWorkspace(dbxWorkspace)).toBe(true);

		const ctx: ExtensionContextLike = {
			cwd: dbxWorkspace,
			sessionManager: { getSessionId: () => "omp-sess-1" },
		};

		// First before_agent_start injects nudge with attribution: "agent"
		const first = await host.emit("before_agent_start", {}, ctx);
		expect(first).toHaveLength(1);
		const firstObj = first[0] as {
			message?: { customType: string; display: boolean; attribution?: string; content: string };
		};
		expect(firstObj.message?.customType).toBe("databricks-skills-nudge");
		expect(firstObj.message?.display).toBe(false);
		expect(firstObj.message?.attribution).toBe("agent");
		expect(firstObj.message?.content).toContain("index.md");
		expect(firstObj.message?.content).toContain("databricks.md");

		// Retried before_agent_start before agent_start still returns the nudge and does not double-log
		const retried = await host.emit("before_agent_start", {}, ctx);
		expect(retried[0]).toMatchObject({ message: { customType: "databricks-skills-nudge" } });
		expect(fs.existsSync(path.join(logDir, "usage.jsonl"))).toBe(false);

		// Once agent_start commits the turn, subsequent before_agent_start in same context is deduplicated
		await host.emit("agent_start", {}, ctx);
		const second = await host.emit("before_agent_start", {}, ctx);
		expect(second).toEqual([undefined]);

		// Compaction resets context nudge
		await host.emit("session_compact", {}, ctx);
		const afterCompact = await host.emit("before_agent_start", {}, ctx);
		expect(afterCompact[0]).toMatchObject({ message: { customType: "databricks-skills-nudge" } });
		await host.emit("turn_start", {}, ctx);

		// tool_result logs skill:// read
		await host.emit(
			"tool_result",
			{ toolName: "read", input: { path: "skill://databricks-skills/data-engineering/databricks-jobs/guide.md:1-40" } },
			ctx,
		);

		const lines = fs
			.readFileSync(path.join(logDir, "usage.jsonl"), "utf8")
			.trim()
			.split("\n")
			.map((l) => JSON.parse(l) as Record<string, unknown>);

		// hook_nudged logged only once per session even after compaction
		expect(lines).toHaveLength(2);
		expect(lines[0]).toMatchObject({
			harness: "omp",
			session_id: "omp-sess-1",
			event: "hook_nudged",
			target: "index.md",
		});
		expect(lines[1]).toMatchObject({
			harness: "omp",
			session_id: "omp-sess-1",
			event: "guide_read",
			target: "data-engineering/databricks-jobs/guide.md",
		});
	});

	test("OMP host fallback nudge on tool_call returns additionalContext in polyglot repo", async () => {
		const host = createMockHost("omp");
		databricksSkillsExtension(host.api);

		const ctx: ExtensionContextLike = {
			cwd: nonDbxWorkspace,
			sessionManager: { getSessionId: () => "omp-sess-2" },
		};

		const beforeRes = await host.emit("before_agent_start", {}, ctx);
		expect(beforeRes).toEqual([undefined]);

		const callRes = await host.emit(
			"tool_call",
			{ toolName: "bash", input: { command: "databricks jobs list --profile prod" } },
			ctx,
		);
		expect(callRes[0]).toMatchObject({
			additionalContext: expect.stringContaining("Databricks workspace/file detected."),
		});
	});

	test("Pi host never calls 2-arg setLabel, omits attribution, uses sendMessage on tool_call, and logs pi harness", async () => {
		const host = createMockHost("pi");
		databricksSkillsExtension(host.api);

		expect(host.labelsCalled).toEqual([]);

		// Workspace nudge omits OMP-only attribution
		const dbxCtx: ExtensionContextLike = {
			cwd: dbxWorkspace,
			sessionManager: { getSessionId: () => "pi-sess-1" },
		};
		const wsRes = await host.emit("before_agent_start", {}, dbxCtx);
		expect(wsRes[0]).toMatchObject({ message: { customType: "databricks-skills-nudge", display: false } });
		const wsEntry = wsRes[0];
		const wsMsg = wsEntry && typeof wsEntry === "object" && "message" in wsEntry ? wsEntry.message : null;
		expect(wsMsg && typeof wsMsg === "object" && "attribution" in wsMsg).toBe(false);
		await host.emit("agent_start", {}, dbxCtx);
		await host.emit("session_tree", {}, dbxCtx);

		const polyCtx: ExtensionContextLike = {
			cwd: nonDbxWorkspace,
			sessionManager: { getSessionId: () => "pi-sess-2" },
		};
		const callRes = await host.emit("tool_call", { toolName: "read", input: { path: "infra/databricks.yml" } }, polyCtx);
		expect(callRes).toEqual([undefined]);
		expect(host.sentMessages).toHaveLength(1);
		expect(host.sentMessages[0]).toMatchObject({
			message: { customType: "databricks-skills-nudge", display: false },
			options: { deliverAs: "steer", triggerTurn: true },
		});

		// Telemetry uses harness: "pi"
		const root = path.resolve(import.meta.dir, "..");
		await host.emit(
			"tool_result",
			{ toolName: "bash", input: { command: `cat ${path.join(root, "databricks.md")}` } },
			polyCtx,
		);

		const lines = fs
			.readFileSync(path.join(logDir, "usage.jsonl"), "utf8")
			.trim()
			.split("\n")
			.map((l) => JSON.parse(l) as Record<string, unknown>);

		expect(lines.some((r) => r.harness === "pi" && r.session_id === "pi-sess-1" && r.event === "hook_nudged")).toBe(
			true,
		);
		expect(lines.some((r) => r.harness === "pi" && r.session_id === "pi-sess-2" && r.event === "baseline_read")).toBe(
			true,
		);
	});

	test("tool_result classifies multi-path reads and bash commands with effective cwd", async () => {
		const host = createMockHost("omp");
		databricksSkillsExtension(host.api);

		const root = path.resolve(import.meta.dir, "..");
		const ctx: ExtensionContextLike = {
			cwd: nonDbxWorkspace,
			sessionManager: { getSessionId: () => "omp-sess-3" },
		};

		// Multi-path read via event.details.displayReadTargets
		await host.emit(
			"tool_result",
			{
				toolName: "read",
				input: { path: "ignored.md" },
				details: {
					displayReadTargets: [
						"skill://databricks-skills/index.md:1-20",
						"skill://databricks-skills/databricks.md",
					],
				},
			},
			ctx,
		);

		// Multi-path read via semicolon-delimited input.path
		await host.emit(
			"tool_result",
			{
				toolName: "read",
				input: {
					path: `${path.join(root, "platform-dev/index.md")}; ${path.join(root, "platform-dev/databricks-dabs/guide.md")}`,
				},
			},
			ctx,
		);

		// Bash read with input.cwd and relative cd tracking
		await host.emit(
			"tool_result",
			{
				toolName: "bash",
				input: {
					cwd: root,
					command: "cd apps/databricks-apps && cat references/appkit/genie.md",
				},
			},
			ctx,
		);

		// Bash read with event.details.cwd already resolved (should not double-apply relative cd)
		await host.emit(
			"tool_result",
			{
				toolName: "bash",
				input: {
					command: "cd ai-serving && cat guide.md",
				},
				details: {
					cwd: path.join(root, "ai-serving", "databricks-genie-agents"),
				},
			},
			ctx,
		);

		const lines = fs
			.readFileSync(path.join(logDir, "usage.jsonl"), "utf8")
			.trim()
			.split("\n")
			.map((l) => JSON.parse(l) as Record<string, unknown>);

		expect(lines).toEqual([
			expect.objectContaining({ event: "index_read", target: "index.md", project: nonDbxWorkspace }),
			expect.objectContaining({ event: "baseline_read", target: "databricks.md", project: nonDbxWorkspace }),
			expect.objectContaining({ event: "index_read", target: "platform-dev/index.md", project: nonDbxWorkspace }),
			expect.objectContaining({
				event: "guide_read",
				target: "platform-dev/databricks-dabs/guide.md",
				project: nonDbxWorkspace,
			}),
			expect.objectContaining({
				event: "reference_read",
				target: "apps/databricks-apps/references/appkit/genie.md",
				project: nonDbxWorkspace,
			}),
			expect.objectContaining({
				event: "guide_read",
				target: "ai-serving/databricks-genie-agents/guide.md",
				project: nonDbxWorkspace,
			}),
		]);
	});
});
