# 16 — Regression pass and next features

Date: 2026-12-03. Scope: full regression of the build at `2b0d1ac`, then a ranked list of features that improve the app or unlock other features. This file does not reopen a locked decision. Items that cross an AGENTS.md ceiling are marked **ask**.

Evidence for the feature list is the code as built, the regression findings below, and the earlier research files (03, 04, 08, 11). No new external benchmark was run for this note. Treat the ranking as judgment, not measurement.

## Regression results

| Check | Result |
| --- | --- |
| Agent unit tests | 50 pass |
| API tests (`tidyai_test`: security, auth, turn flow, retrieval) | 28 pass |
| `tsc --noEmit` | clean |
| `vite build` | passes (one chunk over 500 kB, warning only) |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `pip-audit` | **not run.** It is not installed in `services/api/.venv`. |
| Browser: sign up, email verify link, session cookie | pass |
| Browser: create subject, add provider (vault), new chat | pass |
| Browser: web-mode turn against a fake OpenAI-compatible host on `:11434` | pass. Stream, citations, notes refetch. |
| Browser: KaTeX inline + display, table, list, notes equation block | pass after the fixes below |
| Provider key in turn JSON | absent. Sent only as `X-Provider-Key`. |
| Sign-up rate limit | pass. Returned 429 after repeated sign-ups. |

Not verified: a live Groq or OpenAI key (none available), live token animation frame by frame (screenshots only), under-960px overlay, dark theme, Google sign-in.

### Bugs found and fixed (commit `4a59c46`)

1. **Boxed paragraph.** `.chat-md p:has(> .katex:only-child)` matched any paragraph with one inline formula, because `:only-child` ignores text nodes. Every such paragraph got a card look. Rule removed.
2. **Chat column clipped.** Radix `ScrollArea` wraps content in `display: table`. A wide child (table, long citation line) pushed the column 45px past the pane and clipped the user bubble. The viewport child is now `display: block`.
3. **No bullets in chat.** Tailwind preflight strips list markers. Chat lists now set `disc` and `decimal`.

### Findings not fixed (small)

- Citation box is titled "From notes" even when every row is `web`. Retitle by source mix.
- Header badge shows "OpenAI" for an Ollama profile. It shows the protocol, not the profile label.
- Web hits for "Explain torque with the formula" were Formula One pages. The raw user message is the Wikipedia query. See feature 1.
- `NOTE_COVERAGE_TARGET` is a prompt and a cap. Nothing measures it at runtime. `ops_text_coverage` exists but only tests use it.
- `rate_events` grows without a purge.
- Every earlier commit in this repo from this session carries `Co-authored-by: Cursor`. AGENTS.md says never. History is not rewritten here. Commits from this change set omit it.

## Feature candidates

Ranked by value to a solo student per unit of new surface. "Unlocks" names what else becomes cheap.

| # | Feature | Why now | Cost and ceiling | Unlocks |
| --- | --- | --- | --- | --- |
| 1 | **Search query rewrite**, then optional BYO search key (Brave or Tavily) as a settings row | Regression showed bad hits from the raw message. Web mode must not be model-limited, so quality is the gap now | Rewrite is one short non-streamed call on the note model, no dependency. A search key is a new egress host: **ask** | Better citations, better note-ops input |
| 2 | **Runtime note-density check** | The 70% rule is only a prompt. Use `ops_text_coverage`; if below target, one retry with the gap named | One extra call on a miss only. Cap at one retry | Honest "notes saved" status |
| 3 | **Note undo and history** | The model writes into notes. Blocks already carry `version`. Store the prior payload per op batch so a turn can be reverted | One table in `schema.sql`. Never auto-delete stays true | Safe to raise note density, diff view, trust |
| 4 | **Flashcards with FSRS** (specified in doc 03) | The product paragraph promises them. Create/update/skip, 0.92 cosine, server-side FSRS | `cards`, `reviews`, the `fsrs` package: **ask**. This is the "card tables" ceiling | Review queue, streaks, due counts, Anki export |
| 5 | **Practice mode** (quiz me on this subject) | Uses `search_notes` and existing blocks. No new table. Validates notes before cards exist | Prompt plus a Practice toggle. Notes mode already forbids writes | Seeds card candidates later |
| 6 | **Source ingest** (PDF, pasted text, URL) into a project | Students start from lecture material. `chunks` and `search_notes` already index blocks | Parsing needs a dependency such as `pypdf`: **ask**. Server fetch of a URL goes through the egress guard | Cited answers from the user's own sources |
| 7 | **Chat actions**: regenerate, edit last message, stop with partial save | Standard in the reference products the user named. Stop exists, regenerate does not | Web only, plus a turn route flag | Compare answers, retry a failed note update |
| 8 | **Token and cost meter per turn** | BYOK users pay directly. Providers return usage. Show it, never store the key | Parse usage in `stream.py`, show in the header | Per-subject budgets |
| 9 | **Export** (Markdown, and `.apkg` after cards) | Notes are blocks in Postgres, so users need a way out | Pure serialization, no dependency for Markdown | Backup, sharing |
| 10 | **Command palette and cross-subject search** | Wider than one subject once notes grow | Reuses chunks, scoped by `owner_id` | Jump to page, chat, card |
| 11 | **Playwright e2e with a fake provider** | This regression needed a hand-built fake host and script in `/tmp`. It found three UI bugs unit tests missed | Playwright is a dev dependency: **ask**. The fake host is about 40 lines | Gate for every UI change |

Suggested order: 2, 1 (rewrite only), 3, 11, 5, 4. That order hardens what exists, adds a regression harness, then spends the larger new surface on cards.

## Built (2026-12-15, no-cost path)

Shipped without paid search keys: citation/provider bugs, query rewrite, note-density retry, note undo, Practice mode, flashcards + FSRS review, Playwright smoke (`apps/web/e2e`). Still deferred: Brave/Tavily, cosine card judge, PDF ingest, export, command palette.

## Ceilings this list respects

No LangGraph, no separate vector database, no reranker, no third provider protocol. Features 1 (search key), 4, 6 and 11 each need a user yes first.

## What would change this

If real users never open the notes pane after a turn, features 3 and 4 matter less than chat actions. If Wikipedia hits stay poor after query rewrite, feature 1 moves up and the keyed search host becomes the default recommendation.
