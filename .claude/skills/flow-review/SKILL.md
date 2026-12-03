---
name: flow-review
description: A second AI, with fresh eyes, reviews the current changes against the architecture and reports only what matters. Only when the user asks for flow-review.
user-invocable: true
disable-model-invocation: true
context: fork
agent: Explore
argument-hint: "[base branch or commit; default: uncommitted changes]"
---

# flow-review

The reviewer must not be the one who wrote the code. If this conversation wrote it, give steps 1-4 and the reply format to a subagent. If you cannot start one, tell the user to run this in a new session.

Compare with the base the user named. Without one, review the uncommitted changes, including untracked files. Do not edit anything.

1. Read `docs/ai/ARCHITECTURE.md`.
2. Get the diff with `git diff <base>` (or `git diff HEAD` plus `git status --porcelain`). Open a full file only when the diff is not enough to judge.
3. Look for, in this order:
   - broken behaviour: wrong logic, unhandled failure, data loss
   - security: secrets in code, missing permission checks, unvalidated input
   - architecture: a skipped layer, code in the wrong place, an unrequested dependency or pattern
4. Before you report a problem, confirm it in the code. Skip style and taste.

Reply in the user's language, at most 15 lines:

- Verdict: OK to merge / fix first
- Each problem: `file:line`, what goes wrong and when, the fix in a few words
- What you could not check
