# Prime Agent delegation controls

Read this before launching a read-only delegate or a panel with per-child controls.
Spawn from the `python_repl` tool with `rlm.spawn(<brief>, name=<unique>, model=..., thinking=...)`.
It returns a handle at admission (`rlm_child_id`, `name`, `session_dir`, `model`), never the child's answer.
Valid selectors come from `await rlm.find_models(<query>)`.

## Read-only workers

A Prime Agent child has no tool allowlist and no acceptance gate.
A child is read-only because its brief says so.
For a review-only child, state in the brief that it must not edit files, commit, or push, and that it reports with `await agent_message.send(<findings>, receiver_role='parent')` or writes only the named report file.
Children inherit the parent's MCP connections, so name the server and tool in the brief when the child needs one.
Give a code-writing delegate its own worktree (`git worktree add`) and keep one writer per worktree.
The parent still checks review findings and the unchanged checkout (`git status`, `git diff`) after a read-only child finishes; a brief is not a verdict and not a filesystem sandbox.

## Panels and reasoning

Spawn a panel in one `python_repl` cell, one `rlm.spawn` per seat, each with its own unique `name=`, then end the turn.
Replies arrive as agent messages.
Check status with `await rlm.collect(handles, timeout_ms=0)` and steer with `await agent_message.send(<text>, receiver_role='child', receiver_name=<name>)`.
Do not poll in a loop.
Keep the complete `model=`, `thinking=`, and brief on each child; do not strip controls to make a launch pass.

Effort is the `thinking=` argument, never a suffix on the model ID.
Copy a role's `model=` and `thinking=` from the injected pstack role table exactly as written.
The table already clamps `thinking=` to each model's ceiling.
`/setup-pstack` stores a reasoning budget (`unlimited`, `large`, `medium`, `small`, or `inherit`).
`inherit` stores no `thinking=` and the child keeps the parent's level.
A role that is `inherit-parent` or `auto`, or has no line, omits both `model=` and `thinking=`.
Confirm the effective model from the handle's `model` field.
Different efforts on the same base model do not supply model diversity.
Do not invent speed variants or enable paid fast modes without authorization.
