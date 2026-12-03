---
name: flow-arch
description: Change the project's architecture - show the impact first, then update the record and the code together. Only when the user explicitly asks for an architecture change.
user-invocable: true
disable-model-invocation: true
argument-hint: "<the change you want>"
---

# flow-arch

The only route for changing the architecture. It starts from the user's request, never from yours.

## Examples

```
/flow-arch move from SQLite to Postgres
/flow-arch add Redis for caching prices
/flow-arch unlock prisma/schema.prisma
```

## Process

1. **Impact, before any edit.** At most 12 lines: the architecture lines that change (old → new), the files affected (search for the count), what could break or lose data, how to go back, and the steps in order.
2. Wait for the user's yes. If they change the plan, show only what is different.
3. Update `docs/ai/ARCHITECTURE.md` first, with one dated line under Decisions giving the reason. If the Locked list changed and the project has `.flow/opencode-rules.json`, run `node .flow/flow.mjs sync`.
4. Change the code in steps that each still run. Write the steps to STATE under Next, so another session can finish the job.
5. Finish as the flow rules say: prove it, rewrite STATE, report.

Being asked again on locked files during this work is expected: each prompt is the user's review. In Codex and Antigravity a locked edit is refused until the user types `$flow-arch` or `/flow-arch` themselves; if that happens, ask them to.
