# Clover documentation index

Read in this order. Each file is short on purpose and kept current by the agent working on the repo.

| # | File | What it covers |
| --- | --- | --- |
| 01 | [01-GOALS.md](01-GOALS.md) | The user's goals and vision; non-goals and guardrails. |
| 02 | [02-PROMPTS.md](02-PROMPTS.md) | The user's prompts **word-for-word**. Latest prompt is verbatim; older ones are marked as paraphrases. |
| 03 | [03-UNDERSTANDING.md](03-UNDERSTANDING.md) | What we understand the user to want, and the assumptions we made. |
| 04 | [04-PLAN.md](04-PLAN.md) | Live status: what is done, what is next, and how to reach each item ideally. |
| 05 | [05-ARCHITECTURE.md](05-ARCHITECTURE.md) | Stack, file map, DB tables, Discord mechanics, API, browser world, build, env vars, deployment, gotchas. |
| 06 | [06-HANDOFF.md](06-HANDOFF.md) | Shortest path for Claude (or any new developer) to continue the project. |
| 07 | [07-DESIGN.md](07-DESIGN.md) | Art direction and tokens: Toro Inoue × Y2K × Frutiger Aero; wardrobe, city, renderer look, copy voice. |
| 08 | [08-SKILLS.md](08-SKILLS.md) | Playbooks and skills checklist: add a cosmetic, furniture, command, renderer/3D edits, testing, pitfalls. |
| 09 | [09-CHANGELOG.md](09-CHANGELOG.md) | What changed, what was checked, what was not checked. |

Root entry point for AI assistants: [`../CLAUDE.md`](../CLAUDE.md).

## The one rule for these docs

**They are part of the product.** Every session that changes the code updates at least `09-CHANGELOG.md`; when scope or next steps change, update `04-PLAN.md`; when the user sends a new prompt, paste it verbatim into `02-PROMPTS.md` and note how it changes `03-UNDERSTANDING.md`. Never present a paraphrase as a quote.
