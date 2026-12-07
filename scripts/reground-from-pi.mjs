#!/usr/bin/env node
// Re-ground the pi-pstack skill tree onto Prime Agent.
//
// Usage: node scripts/reground-from-pi.mjs --from <pi-pstack> --to <prime-pstack> [--dry-run]
//
// Mechanical seams (paths, delegation calls, tool names) are rewritten here so the
// next upstream pull replays them. Files that are a Pi runtime manual with no
// sentence-level mapping (setup-pstack, poteto-mode/references/pi-*.md) carry their
// Prime Agent text in `scripts/prime-overrides/` and are copied verbatim.
// Seams that match nothing in the staged upstream tree are deleted.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, lstatSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const OVERRIDES_DIR = join(HERE, "prime-overrides");

export const SEAMS = [
	// pi-pstack's slash-command rewrite mangles this relative link ("/arena/" -> "/skill:arena/").
	{ id: "models-path", from: /(?<!Pi-era `)~\/\.pi\/agent\/pstack\/models\.json/g, to: "~/.prime/agent/pstack/models.json" },
	{ id: "legacy-md-path", from: /~\/\.pi\/agent\/pstack-models\.md/g, to: "~/.prime/agent/pstack-models.md" },
	{ id: "sessions-path", from: /~\/\.pi\/agent\/sessions\//g, to: "~/.prime/agent/sessions/" },
	{ id: "home-sessions", from: /\$HOME\/\.pi\/agent\/sessions/g, to: "$HOME/.prime/agent/sessions" },
	{ id: "user-skills", from: /~\/\.pi\/agent\/skills\//g, to: "~/.prime/agent/skills/" },
	{ id: "project-skills", from: /(?<![\w.])\.pi\/skills\//g, to: ".prime/agent/skills/" },
	{ id: "ask-confirm-intent", from: /confirm intent with `ask_user_question`/g, to: "confirm intent by asking the user" },
	{ id: "ask-structured", from: /Use the `ask_user_question` tool \(structured multi-choice\) rather than asking the user to type from scratch\./g, to: "Ask a structured multi-choice question in your reply rather than asking the user to type from scratch." },
	{ id: "ask-park", from: /Do not park reversible work for the human or use `ask_user_question`\./g, to: "Do not park reversible work for the human or stop to ask a question." },
	{ id: "worktree-audit-var-2", from: /transcripts="\$HOME\/\.prime\/agent\/sessions"/g, to: 'transcripts="${PRIME_AGENT_CODING_AGENT_DIR:-$HOME/.prime/agent}/sessions"' },
	{ id: "todolist", from: /Open a todolist/g, to: "Open a todo list in your reply" },
	{ id: "todolist-2", from: /to the todolist/g, to: "to the todo list" },
	{ id: "pi-session", from: /this Pi session/g, to: "this Prime Agent session" },
	{ id: "subagent-poteto", from: /`subagent\(\{ agent: "poteto-agent", task \}\)`/g, to: "`rlm.spawn(<poteto-agent brief>, name=...)` (see the Subagents section)" },
	{ id: "worker-model-prime", from: /\(default inherit-parent\)/g, to: "(default inherit-parent; omit `model=`)" },
	// Long-form seams: whole sentences whose Pi/Cursor mechanism has a Prime Agent primitive.
	{ id: "worktree-cursor-cache", from: /`~\/Library\/Application Support\/Cursor` \(`state\.vscdb\.backup`, and `snapshots\/roots\/<root>` where a `<root>` named for a folder you opened as a workspace balloons\), /g, to: "" },
	{ id: "swarm-terminal-results", from: /Read the terminal results\./g, to: "Read the replies (`await rlm.collect(handles, timeout_ms=0)` for status, the agent messages or report files for content)." },
	{ id: "worktree-audit-sessions", from: /# Transcripts dir: ~\/\.pi\/agent\/sessions \(JSONL, one file per session\)\./g, to: "# Transcripts dir: ~/.prime/agent/sessions (JSONL, one file per session; header line carries cwd)." },
	{ id: "automate-mode-skills", from: /Look recursively for `\.prime\/agent\/skills\/\*\*\/\*-mode\/SKILL\.md` and `~\/\.prime\/agent\/skills\/\*-mode\/SKILL\.md` matching the user's handle\./g, to: "Look recursively for `.prime/agent/skills/**/*-mode/SKILL.md`, `.agents/skills/**/*-mode/SKILL.md`, `~/.prime/agent/skills/*-mode/SKILL.md`, and `~/.agents/skills/*-mode/SKILL.md` matching the user's handle." },

	{ id: "recall-transcripts", from: /Transcripts live at `~\/\.prime\/agent\/sessions\/`, where `<slug>` is the workspace path with the leading slash dropped and each "\/" turned into "-" \(so `\/Users\/you\/proj` becomes `Users-you-proj`\)\. Every line is one chat message[^\n]*?\./g, to: "Transcripts live at `~/.prime/agent/sessions/<uuid>.jsonl`, one file per root session. The first line is a header with `cwd`, so filter on `\"cwd\":\"<workspace>\"` to stay inside one workspace. Later lines are one entry each (`message` entries carry the chat; `custom`, `model_change`, and bookkeeping entries can be skipped). Children spawned with `rlm.spawn` live under `~/.prime/agent/session-artifacts/<parent-uuid>/sub-<short>/`." },
	{ id: "setup-migrate", from: /If `~\/\.prime\/agent\/pstack-models\.md` exists and the JSON does not, the extension migrates it on session start\.(?! A Pi-era)/g, to: "If `~/.prime/agent/pstack-models.md` exists and the JSON does not, the extension migrates it on session start. A Pi-era `~/.pi/agent/pstack/models.json` is not read; copy it across by hand." },
	{ id: "setup-verify-selector", from: /- never write a selector you have not confirmed is available(?! \()/g, to: "- never write a selector you have not confirmed is available (`await rlm.find_models(<query>)` returns exact `provider/id` selectors)" },

	// Shipped roster (mirrors the upstream Cursor split with Prime Agent selectors; gpt-6-astra takes the OpenAI seat).
	// Delegation sentences in the poteto-mode Subagents section and the workflow skills.
	{ id: "pi-agents-standard", from: /Pi's Agent Skills standard/g, to: "the Agent Skills standard" },
	{ id: "pi-session-trail", from: /a workspace-verified Pi session, a retained pi-subagents run record, or a pushed branch/g, to: "a workspace-verified Prime Agent session, a spawned child's transcript, or a pushed branch" },
	{ id: "pi-session-scoped", from: /workspace-scoped Pi sessions and retained pi-subagents runs/g, to: "workspace-scoped Prime Agent sessions and spawned children's transcripts" },
	{ id: "pi-session-active", from: /the active Pi session or retained pi-subagents run/g, to: "the active Prime Agent session or a spawned child's transcript" },
	{ id: "pi-session-this-run", from: /this run's Pi session or retained pi-subagents record/g, to: "this run's Prime Agent session or a spawned child's transcript" },
	{ id: "pi-session-eval", from: /each candidate's exact retained pi-subagents session/g, to: "each candidate's exact transcript (the `session_dir` on its spawn handle)" },
	{ id: "pi-delegation-lead", from: /for read-only acceptance and per-child launch parameters/g, to: "for read-only briefs and per-child spawn parameters" },
	{ id: "pi-worker-isolated", from: /each a isolated pi-subagents worker,/g, to: "each an `rlm.spawn` child in its own worktree," },
	{ id: "pi-owner-isolated", from: /Each owner is a isolated pi-subagents worker that/g, to: "Each owner is an `rlm.spawn` child in its own worktree that" },
	{ id: "arena-seats", from: /Preserve configured seats and selectors, including thinking suffixes\. For `auto` or `inherit-parent`, omit `model` and use `agent: "worker"`\./g, to: "Preserve configured seats and selectors, passing `model=` and `thinking=` as the role table writes them. For `auto` or `inherit-parent`, omit `model=` and `thinking=`." },
	{ id: "arena-spawn", from: /Spawn all N subagents in one message with `async: true`, each with/g, to: "Spawn all N subagents in one `python_repl` cell (one `rlm.spawn` per candidate, then end the turn), each with" },
	{ id: "how-spawn", from: /Spawn one subagent with `agent: "worker"` and read-only tools that explores and explains in one pass\./g, to: "Spawn one child with `rlm.spawn` that explores and explains in one pass. Its brief says it is read-only and must not edit files or commit." },
	{ id: "interrogate-spawn", from: /Spawn each adversary with `agent: "worker"`\.\nGive it shell and repro-writing tools in its isolated worktree, plus the scoped review acceptance policy from Pi delegation controls\./g, to: "Spawn each adversary with `rlm.spawn`.\nGive it a shell and repro-writing in its own worktree, and say in its brief that it must not commit or edit anything outside that worktree." },
	{ id: "comment-sicko-spawn", from: /Spawn `subagent` with `agent: "comment-sicko"`\./g, to: "Spawn a `comment-sicko` child with `rlm.spawn` (its brief is `agents/comment-sicko.md`)." },
	{ id: "swarm-model-error", from: /If the subagent tool rejects a slug, use the default and say so\. If it rejects the default, use the closest valid slug of the same family from its error message\./g, to: "If `rlm.spawn` rejects a selector, use the default and say so. If it rejects the default, run `await rlm.find_models(<family>)` and use the closest valid selector of the same family." },
	{ id: "swarm-spawn", from: /Spawn all N workers through pi-subagents, with `agent: "worker"`, `async: true`, `worktree: true` for code-writing lanes, and the step 3 model, left unset for `auto` or `inherit-parent`\. Keep one writer per worktree\. Read the pi-subagents skill for local processes, worktree setup, and delegation limits\./g, to: "Spawn all N workers in one `python_repl` cell, one `rlm.spawn(brief, name=<unique>, model=..., thinking=...)` each with the step 3 model, then end the turn. Omit `model=` and `thinking=` for `auto` or `inherit-parent`. Give each code-writing lane its own worktree (`git worktree add`) and keep one writer per worktree. Replies arrive as agent messages; a worker that writes a report names the path in its reply." },
	{ id: "swarm-base", from: /When a worker must start from a non-default pushed branch, pass `baseRef`\./g, to: "When a worker must start from a non-default branch, tell it the branch and give it its own worktree (`git worktree add`)." },
	{ id: "poteto-kickoff", from: /whether a subagent or an isolated Pi worker/g, to: "whether a subagent or a separate Prime Agent session" },
	{ id: "poteto-delegate-auth", from: /Read the pi-subagents skill before delegation\. Delegate only when the operator's request or applicable user\/project instructions authorize it\. If only `subagents_enable` is available, call it first, then call `subagent` as a native tool, not through codemode\./g, to: "Delegate only when the operator's request or applicable user/project instructions authorize it. Spawn children from the `python_repl` tool with `rlm.spawn`." },
	{ id: "poteto-mcp", from: /The bundled `poteto-agent` does not inherit MCP tools automatically\.\nFor an MCP-dependent step, use an agent definition that selects the required tools and loads their providers\.\nNaming tools in a brief does not grant access\./g, to: "A child inherits the parent's MCP connections (`mcp.list_tools(...)` / `mcp.call_tool(...)`).\nFor an MCP-dependent step, name the server and tool in the brief so the child does not rediscover them." },
	{ id: "poteto-agent-brief", from: /\*\*Use `agent: "poteto-agent"` for any subagent you spawn directly inside a playbook step\.\*\* The chat that receives `\/poteto-mode` runs the playbook itself\. Routed workflow skills \(`interrogate`, `swarm`\) set their own agent\. Respect it\./g, to: "**Start any subagent you spawn directly inside a playbook step from the `poteto-agent` brief** (`agents/poteto-agent.md` in this package: read the file, paste its body above the task). The chat that receives `/poteto-mode` runs the playbook itself. Routed workflow skills (`interrogate`, `swarm`) write their own briefs. Respect them, don't prepend `poteto-agent` there." },
	{ id: "poteto-launch-defaults", from: /\*\*Defaults for every `subagent\(\)` launch\.\*\* Keep launches, steers, and resumes asynchronous; native completion delivery lets the parent continue independent work or yield without polling\. Use file pointers rather than inlined context, except when a brief requires an upstream report\./g, to: "**Defaults for every `rlm.spawn` launch.** A unique `name=`. The call returns at admission, never with the answer, so end the turn and let replies arrive instead of polling. Steer a child with `await agent_message.send(<text>, receiver_role='child', receiver_name=<name>)`. Every brief names its reply contract (`await agent_message.send(<report>, receiver_role='parent')`, or a report file path). Use file pointers rather than inlined context, except when a brief requires an upstream report." },
	{ id: "poteto-model-defaults", from: /\(`inherit-parent`; omit `model`\)\. `\/setup-pstack` writes `~\/\.prime\/agent\/pstack\/models\.json` and overrides per role\. Pass a configured selector unchanged as `model`, including its thinking suffix\. `inherit-parent` and `auto` mean omit `model`\./g, to: "(`inherit-parent`; omit `model=` and `thinking=`). `/setup-pstack` writes `~/.prime/agent/pstack/models.json` and overrides per role. Copy a role's `model=` and `thinking=` from the injected role table exactly as written. `inherit-parent` and `auto` mean omit both." },
	{ id: "poteto-match-model", from: /or omit `model` to inherit\./g, to: "or omit `model=` and `thinking=` to inherit." },
	{ id: "poteto-delegation-ref", from: /for supported reasoning controls, read-only acceptance, and per-child panel parameters\./g, to: "for the `thinking=` rules, read-only briefs, and per-child panel parameters." },
	{ id: "poteto-find-models", from: /Query `subagent\(\{ action: "models" \}\)` for valid selectors when a configured model is unavailable\. Record rejected selectors and never retry them in this run\. Follow the calling skill's fallback; where it allows parent-model fallback, omit `model` and disclose it\./g, to: "Query `await rlm.find_models(<query>)` for valid selectors when a configured model is unavailable. Record rejected selectors and never retry them in this run. Follow the calling skill's fallback; where it allows parent-model fallback, omit `model=` and `thinking=` and disclose it." },
	{ id: "poteto-todo", from: /Copy its steps into the todo list tool first\./g, to: "Copy its steps into a todo list in your reply first." },
	{ id: "help-link", from: /so link the Pi port at `https:\/\/github\.com\/zenspc\/pi-extensions\/blob\/master\/packages\/pi-pstack\/` followed by its path\./g, to: "so link the Prime Agent port at `https://github.com/sammyjoyce/prime-pstack/blob/main/` followed by its path." },
	{ id: "help-install", from: /Install with `pi install npm:@zenspc\/pi-pstack` and install `pi-subagents` for delegation\./g, to: "Install with `prime-agent package install git:github.com/sammyjoyce/prime-pstack`. Delegation uses `rlm.spawn`, which Prime Agent provides." },
	{ id: "help-models", from: /to map available Pi models to roles\./g, to: "to map available models to roles." },
	{ id: "help-port", from: /This package ports Cursor pstack to Pi\. Delegation uses `pi-subagents`\. Cursor Custom Modes, automations, and built-in recurring wakes are not provided\./g, to: "This package is a Prime Agent port of pstack. Delegation uses `rlm.spawn`, and recurring wakes use `rlm_heartbeat`. Custom Modes and automations are not provided." },
	{ id: "help-enable", from: /\(see the Subagents section\) after enabling pi-subagents\./g, to: "(see the Subagents section)." },
	{ id: "help-wakes", from: /Recurring wakes require a scheduler or watcher\. Pi skills follow the Agent Skills standard\./g, to: "Recurring wakes use `rlm_heartbeat`. Prime Agent skills follow the Agent Skills standard." },
	{ id: "help-planning", from: /A separate Pi planning extension/g, to: "A separate planning extension" },
	{ id: "help-swarm-cloud", from: /or race workers, as cloud agents/g, to: "or race workers, as `rlm.spawn` children" },
	{ id: "poteto-role-table", from: /The role table is injected from `~\/\.prime\/agent\/pstack\/models\.json` for explicit model choices or panel arrays\./g, to: "The role table is injected from `~/.prime/agent/pstack/models.json`, resolved against the models this session can spawn. A listed model carries its `thinking=` level, already clamped to that model's ceiling. A role missing from the table (no live credentials, or set to `inherit-parent`) runs on the parent model." },
	{ id: "swarm-omit-model", from: /omit `model` so the workers run on the parent model\./g, to: "omit `model=` and `thinking=` so the workers run on the parent model." },
	{ id: "help-todo", from: /copies the playbook's steps into the todo list, and/g, to: "copies the playbook's steps into a todo list in your reply, and" },
	{ id: "ref-titles", from: /\bPi (delegation controls|runtime prerequisites|review models|review-model fallback contract)/g, to: "Prime Agent $1" },
];

export function applyBodyTransforms(text) {
	for (let i = 0; i < 20; i++) {
		let next = text;
		for (const seam of SEAMS) next = next.replace(seam.from, seam.to);
		if (next === text) return next;
		text = next;
	}
	throw new Error("seam fixpoint did not converge");
}

const SKIP_WALK = new Set([".git", "node_modules"]);
function walkFiles(root) {
	const out = [];
	(function rec(dir, rel) {
		for (const ent of readdirSync(dir, { withFileTypes: true })) {
			if (SKIP_WALK.has(ent.name)) continue;
			const r = rel ? `${rel}/${ent.name}` : ent.name;
			if (ent.isDirectory()) rec(join(dir, ent.name), r);
			else out.push(r);
		}
	})(root, "");
	return out;
}

const ADAPT_EXT = new Set([".md", ".sh"]);
function isAdaptable(rel) {
	const dot = rel.lastIndexOf(".");
	return dot !== -1 && ADAPT_EXT.has(rel.slice(dot));
}

export function plan({ from, to }) {
	const overrides = existsSync(OVERRIDES_DIR) ? new Set(walkFiles(OVERRIDES_DIR)) : new Set();
	const actions = [];
	for (const rel of walkFiles(join(from, "skills"))) {
		const skillRel = `skills/${rel}`;
		if (overrides.has(skillRel)) {
			actions.push({ kind: "override", rel: skillRel, src: join(OVERRIDES_DIR, skillRel), dest: join(to, skillRel) });
			continue;
		}
		actions.push({ kind: isAdaptable(rel) ? "adapt" : "copy", rel: skillRel, src: join(from, skillRel), dest: join(to, skillRel) });
	}
	for (const rel of overrides) {
		if (!actions.some((a) => a.rel === rel)) {
			actions.push({ kind: "override", rel, src: join(OVERRIDES_DIR, rel), dest: join(to, rel) });
		}
	}
	return actions;
}

function writeIfChanged(dest, text, modeSrc) {
	mkdirSync(dirname(dest), { recursive: true });
	if (existsSync(dest) && readFileSync(dest, "utf8") === text) return false;
	const opts = {};
	if (modeSrc && existsSync(modeSrc)) opts.mode = lstatSync(modeSrc).mode & 0o777;
	writeFileSync(dest, text, opts);
	return true;
}

export function apply(actions) {
	let changed = 0;
	for (const a of actions) {
		const text = readFileSync(a.src, "utf8");
		const out = a.kind === "adapt" ? applyBodyTransforms(text) : text;
		if (writeIfChanged(a.dest, out, a.src)) changed++;
	}
	return changed;
}

export const LEFTOVER_PATTERNS = [
	/(?<!Pi-era `)~\/\.pi\//,
	/\$HOME\/\.pi/,
	/(?<![\w.])\.pi\/skills/,
	/subagent\(\{/,
	/`subagent\(\)`/,
	/`subagent`/,
	/agent: "/,
	/run_in_background/,
	/environment: "cloud"/,
	/cloud_base_branch/,
	/ask_user_question/,
	/`readonly`/,
	/Task tool/,
	/`Task`/,
	/\bCursor\b/,
	/agent-transcripts/,
	/PI_[A-Z_]+/,
	/\bPi\b(?!-era)/,
	/\bpi-subagents\b/,
	/\bpi install\b/,
	/subagents_enable/,
	/async: true/,
	/worktree: true/,
	/runs\.(all|run)\b/,
	/acceptanceRole/,
	/\bacceptance (policy|level)\b/,
	/\bcodemode\b/,
	/todo list tool/,
	/\/pstack status/,
	/\bipython\b/,
];

export function assertNoSeams(to) {
	const leftover = [];
	for (const rel of walkFiles(join(to, "skills"))) {
		if (!isAdaptable(rel)) continue;
		const text = readFileSync(join(to, "skills", rel), "utf8");
		for (const p of LEFTOVER_PATTERNS) {
			const m = p.exec(text);
			if (m) leftover.push(`skills/${rel}: ${m[0]}`);
		}
	}
	if (leftover.length) throw new Error(`pi seams remain:\n${leftover.join("\n")}`);
}

export function parseArgs(argv) {
	let from, to, dryRun = false;
	for (let i = 0; i < argv.length; i++) {
		if (argv[i] === "--from") from = argv[++i];
		else if (argv[i] === "--to") to = argv[++i];
		else if (argv[i] === "--dry-run") dryRun = true;
		else throw new Error(`unknown arg: ${argv[i]}`);
	}
	if (!from || !to) throw new Error("usage: --from <pi-pstack> --to <prime-pstack> [--dry-run]");
	from = resolve(from); to = resolve(to);
	if (!existsSync(join(from, "skills"))) throw new Error(`no skills/ in ${from}`);
	return { from, to, dryRun };
}

export function main(argv = process.argv.slice(2)) {
	const args = parseArgs(argv);
	const actions = plan(args);
	if (args.dryRun) {
		for (const a of actions) console.log(`${a.kind}\t${a.rel}`);
		console.log(`# ${actions.length} actions`);
		return;
	}
	const changed = apply(actions);
	assertNoSeams(args.to);
	console.log(`# ${changed} files written`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
	try { main(); } catch (err) { console.error(err instanceof Error ? err.message : err); process.exitCode = 1; }
}
