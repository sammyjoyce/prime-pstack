import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { LEFTOVER_PATTERNS, applyBodyTransforms, assertNoSeams, plan, apply } from "./reground-from-pi.mjs";

describe("applyBodyTransforms", () => {
	it("rewrites Pi paths and delegation calls to Prime Agent primitives", () => {
		const out = applyBodyTransforms(
			[
				"Use `arena runners` from `~/.pi/agent/pstack/models.json` when present.",
				"1. Spawn `subagent` with `agent: \"comment-sicko\"`. Pass the scope.",
				"Open a todolist with one entry per phase.",
				"Copy its steps into the todo list tool first.",
			].join("\n"),
		);
		assert.equal(
			out,
			[
				"Use `arena runners` from `~/.prime/agent/pstack/models.json` when present.",
				"1. Spawn a `comment-sicko` child with `rlm.spawn` (its brief is `agents/comment-sicko.md`). Pass the scope.",
				"Open a todo list in your reply with one entry per phase.",
				"Copy its steps into a todo list in your reply first.",
			].join("\n"),
		);
	});

	it("rewrites the Subagents launch defaults to rlm.spawn arguments", () => {
		const out = applyBodyTransforms(
			"**Defaults for every `subagent()` launch.** Keep launches, steers, and resumes asynchronous; native completion delivery lets the parent continue independent work or yield without polling. Use file pointers rather than inlined context, except when a brief requires an upstream report. The default for every role is the parent session model (`inherit-parent`; omit `model`). `/setup-pstack` writes `~/.prime/agent/pstack/models.json` and overrides per role. Pass a configured selector unchanged as `model`, including its thinking suffix. `inherit-parent` and `auto` mean omit `model`.",
		);
		assert.equal(
			out,
			"**Defaults for every `rlm.spawn` launch.** A unique `name=`. The call returns at admission, never with the answer, so end the turn and let replies arrive instead of polling. Steer a child with `await agent_message.send(<text>, receiver_role='child', receiver_name=<name>)`. Every brief names its reply contract (`await agent_message.send(<report>, receiver_role='parent')`, or a report file path). Use file pointers rather than inlined context, except when a brief requires an upstream report. The default for every role is the parent session model (`inherit-parent`; omit `model=` and `thinking=`). `/setup-pstack` writes `~/.prime/agent/pstack/models.json` and overrides per role. Copy a role's `model=` and `thinking=` from the injected role table exactly as written. `inherit-parent` and `auto` mean omit both.",
		);
	});

	it("replaces pi-subagents fan-out and Pi reference titles", () => {
		const out = applyBodyTransforms(
			[
				"Spawn all N workers through pi-subagents, with `agent: \"worker\"`, `async: true`, `worktree: true` for code-writing lanes, and the step 3 model, left unset for `auto` or `inherit-parent`. Keep one writer per worktree. Read the pi-subagents skill for local processes, worktree setup, and delegation limits.",
				"Read [Pi runtime prerequisites](../references/pi-runtime.md) before scheduling work.",
			].join("\n"),
		);
		assert.equal(
			out,
			[
				"Spawn all N workers in one `python_repl` cell, one `rlm.spawn(brief, name=<unique>, model=..., thinking=...)` each with the step 3 model, then end the turn. Omit `model=` and `thinking=` for `auto` or `inherit-parent`. Give each code-writing lane its own worktree (`git worktree add`) and keep one writer per worktree. Replies arrive as agent messages; a worker that writes a report names the path in its reply.",
				"Read [Prime Agent runtime prerequisites](../references/pi-runtime.md) before scheduling work.",
			].join("\n"),
		);
	});

	it("is idempotent on already-ported text", () => {
		const once = applyBodyTransforms("Spawn each adversary with `agent: \"worker\"`.\nGive it shell and repro-writing tools in its isolated worktree, plus the scoped review acceptance policy from Pi delegation controls.");
		assert.equal(
			once,
			"Spawn each adversary with `rlm.spawn`.\nGive it a shell and repro-writing in its own worktree, and say in its brief that it must not commit or edit anything outside that worktree.",
		);
		assert.equal(applyBodyTransforms(once), once);
		for (const p of LEFTOVER_PATTERNS) assert.equal(p.test(once), false, `leftover ${p}`);
	});
});

describe("LEFTOVER_PATTERNS", () => {
	const hit = (text) => LEFTOVER_PATTERNS.some((p) => p.test(text));

	it("flags Pi runtime mechanisms that no seam rewrites", () => {
		for (const text of [
			"Query `subagent({ action: \"models\" })` for selectors.",
			"Use `$PI_SESSION_FILE` when available.",
			"The bundled pi-subagents `worker` declares `acceptanceRole: writer`.",
			"On each scripted `runs.all` child.",
			"call it first, not through codemode.",
			"`/pstack status` shows the Pi registry.",
			"put `async: true` on the launch",
		]) assert.equal(hit(text), true, text);
	});

	it("allows the Pi-era migration note and Prime Agent text", () => {
		assert.equal(hit("A Pi-era `~/.pi/agent/pstack/models.json` is not read; copy it across by hand."), false);
		assert.equal(hit("Spawn with `rlm.spawn(brief, name=<unique>, model=..., thinking=...)` from `python_repl`."), false);
	});
});

describe("plan / apply / assertNoSeams", () => {
	it("adapts .md and .sh, copies other files verbatim, and fails on leftover seams", () => {
		const from = mkdtempSync(join(tmpdir(), "pi-pstack-"));
		const to = mkdtempSync(join(tmpdir(), "prime-pstack-"));
		try {
			mkdirSync(join(from, "skills", "demo"), { recursive: true });
			writeFileSync(join(from, "skills", "demo", "SKILL.md"), "---\nname: demo\ndescription: d\n---\nSee `~/.pi/agent/sessions/`.\n");
			writeFileSync(join(from, "skills", "demo", "tool.ts"), "const x = '~/.pi/agent/sessions/';\n");
			const actions = plan({ from, to });
			const overrides = actions.filter((a) => a.kind === "override");
			assert.ok(overrides.some((a) => a.rel === "skills/setup-pstack/SKILL.md"), "setup-pstack override present");
			assert.deepEqual(actions.filter((a) => a.kind !== "override").map((a) => [a.kind, a.rel]).sort(), [
				["adapt", "skills/demo/SKILL.md"],
				["copy", "skills/demo/tool.ts"],
			]);
			apply(actions);
			assert.equal(readFileSync(join(to, "skills", "demo", "SKILL.md"), "utf8"), "---\nname: demo\ndescription: d\n---\nSee `~/.prime/agent/sessions/`.\n");
			assert.equal(readFileSync(join(to, "skills", "demo", "tool.ts"), "utf8"), "const x = '~/.pi/agent/sessions/';\n");
			assertNoSeams(to);
			writeFileSync(join(to, "skills", "demo", "SKILL.md"), "Use the Task tool.\n");
			assert.throws(() => assertNoSeams(to), /Task tool/);
		} finally {
			rmSync(from, { recursive: true, force: true });
			rmSync(to, { recursive: true, force: true });
		}
	});
});
