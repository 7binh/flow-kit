---
name: flow-init
description: Set up flow-kit in this project - record the architecture and current state, and connect the coding agents the user works with. Only when the user asks for flow-init.
user-invocable: true
disable-model-invocation: true
argument-hint: "[agents you use] [what the app is, if the project is still empty]"
---

# flow-init

Run once per project, and again to add an agent or update the kit. Running it again keeps `docs/ai/` and everything that is not flow-kit's.

## Examples

```
/flow-init
/flow-init claude, codex and opencode
/flow-init order-price calculator, Next.js + Postgres, internal use
```

## Process

1. Find out which agents the user works with here: `claude`, `codex`, `antigravity`, `opencode`. If they did not say, ask once.
2. Say in one line that this adds hooks or rules for those agents plus `docs/ai/` and `.flow/`. Then run `flow.mjs` from this skill's folder, with the project root as the working directory:
   ```
   node <this skill's folder>/flow.mjs init --agents claude,codex
   ```
   It prints what it set up, the agent setup that was already there, and a scan of folders, manifests, scripts and dependencies. Work from that instead of exploring. Pass on every line that asks the user to do something.
3. **Existing agent setup.** If it lists any, read those instruction files and hook scripts, and compare them with the flow rules (in `AGENTS.md` or `.claude/rules/flow-core.md`). Two sets of rules that disagree make agents act differently each time, so settle it now:
   - Contradictions: show each in one line with your recommendation and ask which rule wins. A common one is "every feature needs a spec first" against "small, clear task: just build it"; recommend keeping the spec for large features only. Then edit the losing text.
   - Memory loaded twice, by another session hook or a `CLAUDE.md` import: propose keeping one, and remove the other only after a yes.
   - Do not copy into ARCHITECTURE what those files already say well. Point to them.

   If `docs/ai/ARCHITECTURE.md` was kept and is already filled in, go to step 9.
4. Open only what the scan cannot tell you: usually one example each of a page, an endpoint, business logic and data access. Aim for 10 files or fewer.
5. If the project is empty, propose the smallest stack that fits the user's description and wait for a yes before recording it.
6. Show the user the Locked list and the Rules you found. Good Locked candidates: database schema, auth, dependency manifests, shared config. Let them correct it.
7. Fill in `docs/ai/ARCHITECTURE.md` and delete its `flow:unfilled` line. Describe what the code does today, not what it should do. Where the code contradicts itself, ask which way is right. Under Decisions write only what git, a document or the user tells you, never a guessed date or reason; if there is a decision log, link it instead.
8. Fill in `docs/ai/STATE.md`. If it was kept, leave its content and add only a missing Now, Where, Next or Waiting.
9. Run `node .flow/flow.mjs sync`. It lists what each Locked path covers. Compare that with what you meant to lock, and fix every path that is missing or matches nothing.
10. Tell the user to open a new session so the hooks load.

## Output

`docs/ai/ARCHITECTURE.md` (under 6500 characters), `docs/ai/STATE.md` (under 2000), `.flow/`, and the settings of each chosen agent.
