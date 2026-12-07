---
name: swarm
description: "Fan out N parallel workers, drain them, and return one report. Use for /skill:swarm, 'swarm this', or parallel coverage, races, gauntlets, and exploration."
disable-model-invocation: true
---

# Swarm

Before delegation, read [Prime Agent delegation controls](../poteto-mode/references/pi-delegation.md) for read-only briefs and per-child spawn parameters.

## Start

Open a todo list in your reply with one entry per phase before launching anything.

1. Frame
2. Fan out
3. Aggregate
4. Report

## Phase A: Frame

1. State the done predicate and the artifact or report the swarm must return.
2. Choose the shape. Partition into slices, race N workers on identical briefs, or mix both. For a race or mixed shape, declare `first pass`, `rank all`, or `best-of` before spawning.
3. Pick the worker model from the `swarm workers` line in `~/.prime/agent/pstack/models.json`. If the rule or that line is missing, use inherit-parent. For `auto` or `inherit-parent`, omit `model=` and `thinking=` so the workers run on the parent model. If `rlm.spawn` rejects a selector, use the default and say so. If it rejects the default, run `await rlm.find_models(<family>)` and use the closest valid selector of the same family. For a model race, name each arm's model up front. Pick each subagent's reasoning level for the job, per the Subagents section of the **poteto-mode** skill.
4. Give each worker its own writable output when it writes. When workers verify or measure commits, each brief names the exact SHAs. A measurement brief also names the method (sample count, what one sample is, order). The worker records both in its result.

## Phase B: Fan out

Spawn all N workers in one `python_repl` cell, one `rlm.spawn(brief, name=<unique>, model=..., thinking=...)` each with the step 3 model, then end the turn. Omit `model=` and `thinking=` for `auto` or `inherit-parent`. Give each code-writing lane its own worktree (`git worktree add`) and keep one writer per worktree. Replies arrive as agent messages; a worker that writes a report names the path in its reply.

When a worker must start from a non-default branch, tell it the branch and give it its own worktree (`git worktree add`).

Every brief stands alone. Include the goal, scope, exact slice or race arm, how to verify, and what to report. Reports use `PASS`, `ISSUES`, or `BLOCKED` with evidence. A worker that can prove a defect reports `ISSUES` and lists every issue it can prove, not only the first.

If a worker drops out, proceed with N-1 and note it.

## Phase C: Aggregate

Read the replies (`await rlm.collect(handles, timeout_ms=0)` for status, the agent messages or report files for content). Drop a result that does not record the SHAs and method its brief names, and respawn that worker once. After a second miss, record a gap. A gap does not count as a pass. For coverage, every required slice needs a result. For a race, apply the selection rule declared up front. Use first pass, rank all, or best-of. Do not paste raw worker dumps.

## Phase D: Report

Return one consolidated in-chat report with a result table, issue one-liners, gaps or dropouts, and the race rule when used.
