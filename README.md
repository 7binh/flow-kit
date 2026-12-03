# flow-kit

For fullstack projects where **AI writes the code and a human only reviews**. Works with any stack, and with Claude Code, Codex, Antigravity and OpenCode, even when you switch between them in one project.

| Problem | What the kit does |
|---------|-------------------|
| Every new session burns tokens finding out where things are | The architecture, the current task and the git position are in context before your first message |
| AI forgets the architecture, or quietly changes it | The architecture is loaded every session, and editing locked files or adding a dependency is stopped until you agree |
| Reviewing is slow | Each task ends with a report of at most 10 lines: what changed, how to check it, the proof |

## Install

Needs Node.js 18+ (`npx skills` itself needs 22.20+). In your project folder:

```bash
npx skills add 7binh/flow-kit --skill '*'

# or from a local clone
npx skills add path/to/flow-kit --skill '*'
```

Add `--copy` to `npx skills add` if you commit the skills: links do not survive a clone on every machine.

These only copy the three skills. **Run `flow-init` once to finish the setup**, and name the agents you use:

```text
/flow-init claude, codex, opencode        Claude Code, Antigravity
$flow-init claude, codex, opencode        Codex
@flow-init claude, codex, opencode        OpenCode
```

Then open a new session. In **Codex**, also trust the project and type `/hooks` to trust the three hooks, or they do not run.

## Daily use

There is no command to remember. Just talk:

```text
continue
add an export button to the orders page
stop here, save
```

| Skill | When |
|-------|------|
| `flow-init` | Once per project, and again to add an agent or update the kit |
| `flow-arch <change>` | **You** want the architecture changed. Shows the impact first, then waits for your yes |
| `flow-review [base]` | You want a second AI to review the changes before you do |

## What each agent gets

| | Rules | Session memory | Locked files and new packages |
|---|---|---|---|
| **Claude Code** | `.claude/rules/flow-core.md` | hook | asks you |
| **Codex** | `AGENTS.md` | hook | refuses until you type `$flow-arch` |
| **Antigravity** | `AGENTS.md` | hook | refuses until you type `/flow-arch` |
| **OpenCode** 2+ | `AGENTS.md` | `instructions` in `opencode.json`, without the git lines | asks you |

If a hook does not run, the rules tell the agent to run `node .flow/flow.mjs session` itself, so it still gets its memory for one extra step.

## Files

```text
docs/ai/ARCHITECTURE.md    stack, where things go, rules, locked paths, decisions
docs/ai/STATE.md           what is in progress, in which files, what is next
.flow/flow.mjs             the hooks, shared by all agents
AGENTS.md                  only the block between the flow-kit markers
.claude/settings.json, .codex/hooks.json, .agents/hooks.json, opencode.json
                           only for the agents you chose; your own settings are kept
```

Commit all of them, so every session, agent and teammate starts from the same place.

**Fixed cost per session:** the rules (about 2,000 characters), plus ARCHITECTURE (at most 6,500), STATE (at most 2,000) and a few git lines. Longer files are cut by the hooks, and the agent is told to have you trim them. OpenCode loads them whole.

## Locking

List what must not change without you under `## Locked` in `ARCHITECTURE.md`:

```markdown
## Locked
- `prisma/schema.prisma` data model
- `src/auth/**`, `src/middleware.ts` login and permissions
- `package.json` dependencies
```

Paths start at the project root. A bullet can open with several of them; backticks later in the sentence are ignored.

`ARCHITECTURE.md`, `.flow/` and commands that add a package (npm, pnpm, yarn, bun, pip, uv, poetry, cargo, composer, go, dotnet, flutter) are always covered. After changing the list, run `node .flow/flow.mjs sync`: it shows how many files each path covers, warns about paths that match nothing, and refreshes OpenCode's rules.

**Limits.** This is a guard against drift, not a security boundary. A shell command that writes to a locked source file is not detected, and code that breaks a layer rule in an unlocked file is caught only by the rules and `flow-review`. In Codex and Antigravity, `flow-arch` unlocks everything until that session ends.

## In a project that already has agent rules

`flow-init` lists the instruction files, session hooks and memory imports it finds, and asks you which rule wins where they disagree with flow-kit. It does not remove your setup on its own.

## With Superpowers and other skills

They work together: flow-kit owns memory and architecture, other skills own the method. The rules say:

- Small, clear task: build it, without another skill's brainstorming, design document or worktree steps.
- Large or vague task, hard bug, risky logic: use the skill that fits.
- A plan written by another skill gets its path recorded in `STATE.md`.
- Subagents are told to read `ARCHITECTURE.md` first.

The other kits in [agentic-awesome-kits](https://github.com/KhaiTrang1995/agentic-awesome-kits) ask for approval before every file. Installed next to flow-kit, their `approval-gate.md` slows it down.

## Update

Run the `npx skills add` command again, then `flow-init` with the same agents. `docs/ai/` is kept.

## Uninstall

Delete `.flow/`, the `flow-*` skill folders, `.claude/rules/flow-core.md`, the marked block in `AGENTS.md`, and the entries that mention `.flow/flow.mjs` in the hook files. In `opencode.json`, remove the two `docs/ai` instructions and the rules listed in `.flow/opencode-rules.json`.
