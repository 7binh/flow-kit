# Flow: AI builds, the human reviews

`docs/ai/ARCHITECTURE.md` and `docs/ai/STATE.md` are put in your context when a session starts. If you do not see them, run `node .flow/flow.mjs session` once.

## Start
- Begin from STATE and the git lines. Do not re-scan the repo to find out what it is.
- Use the architecture Map to open the right file directly. Search only when the Map does not answer, and read only the part you need.
- "Continue" means: do what STATE lists under Now, else the first item under Next.

## Build
- Follow ARCHITECTURE. Put new code where the Map says, and copy the example it names.
- One small working slice at a time. Touch only what the task needs.
- Decide small details yourself. Ask only when the answer changes what gets built.

## Architecture is the user's
- Never change it on your own: stack, dependencies, layers, folder layout, data model, anything under Locked.
- If the task does not fit, stop. Name the rule in the way, then offer the best option inside the architecture and the change you would propose.
- When the user explicitly asks for a change, read and follow the `flow-arch` skill.

## With other skills and agents
- Small, clear task: just build it. Skip any brainstorming, design document, plan or worktree step another skill asks for.
- Large or vague task, hard bug, risky logic: use the skill that fits. This file still decides architecture, STATE and the report.
- When a skill writes a plan or spec, put its path in STATE under Where, with the step you are on.
- When you hand work to a subagent, tell it to read `docs/ai/ARCHITECTURE.md` first. Only the main session writes STATE.

## Finish
1. Run it: the test, build or screen that proves the slice works. Never say done without that.
2. Rewrite STATE.md (Now, Where, Next, Waiting). Do this also when the user says to stop or save.
3. Report in the user's language, at most 10 lines: what changed, how to check it, the proof you ran, what you did not check, and any decision that is theirs. No code dumps.
