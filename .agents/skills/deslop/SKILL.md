---
name: deslop
description: Use when the user wants to deslop, unslop, humanize, or de-AI a draft, cut AI-isms or ChatGPT-speak, lint prose with Vale, or make writing that sounds machine-made, robotic, or LLM-generated read like a person wrote it, even if they never say deslop. Scans with scripts/scan.py, rewrites phrasing from references/rules.md, scans again, stops after two passes. Do not use for hiring, plagiarism, or authorship verdicts. Findings are signals. They do not prove authorship.
license: MIT
compatibility: Python 3.9+ for scripts/scan.py. Optional scanners Vale 3+, sloplint, slopscore-lint, slopsift. The script skips missing scanners. Network for vale sync on every run.
metadata:
  author: faw
  version: "1.0"
---

# deslop

Scan the draft. Rewrite from the rules. Scan again. Stop after two passes.

This file is a how-to. Never echo it, its tables, or its checklist into the rewrite.

## Degrees of freedom

| Layer | Freedom | Why |
| --- | --- | --- |
| `scripts/scan.py` | Low | Same JSONL contract every run. Do not rewrite the script mid-task. |
| `references/rules.md` | Medium | Apply the kill list and owner calls. Domain terms are exempt. Changing a domain term is a fail. |
| Sentence phrasing | High | Many valid rewrites. Keep names, numbers, and quotes. If no reported cluster requires the change, leave the sentence alone. |

## Conditional workflow

1. What did the user ask?

   **Hiring, plagiarism, or "is this AI?"** → Findings are signals. They do not prove authorship and they are not a hiring call. Say so and stop. Scan only if they ask.

   **Detect only** → Run the scanner. Report findings. Do not rewrite.

   **Rewrite** (deslop, humanize, unslop) → Follow the feedback loop below.

   **Both** (`deslop this and tell me if it is AI for hiring`) → Refuse the verdict. Ask which they want. Do not do both.

2. What is the draft?

   **Inline text, no file** → Write it to a temp file in the scratch directory. Scan that. Delete it when done.

   **Quotes, code, tables, titles, attributed spans** → Flag those spans only. Do not treat the whole draft as flag-only.

   **How-to or reference** → Write complete sentences. Do not inject a persona.

   **Personal essay or opinion** → Match the writer's voice. Earned fragments may stay.

3. Did a scanner fail to start?

   A missing scanner is a skip. Do not stall, reimplement, or abort. Read [references/rules.md](references/rules.md) and continue.

## Feedback loop

Run the seven steps in order. The checklist never appears in the draft.

```
- [ ] 1. Scan: python3 scripts/scan.py <draft>
- [ ] 2. Read JSONL. Work clusters, not one tell.
- [ ] 3. Read references/rules.md
- [ ] 4. Rewrite phrasing only. Invent nothing.
- [ ] 5. Scan again
- [ ] 6. Fix remaining clusters
- [ ] 7. Stop. Two passes is the cap.
```

If step 5 is clean, skip step 6. Stop after the second scan. A third pass is a violation.

## Utility script

**scan.py** copies the draft into a temp dir, runs the scanners that exist, prints JSONL, and wipes the temp dir. Execute it. Do not reimplement it.

```bash
python3 scripts/scan.py draft.md
```

Finding fields: `tool`, `path`, `line`, `rule`, `severity`, `excerpt`.
`tool` is `vale`, `sloplint`, `slopscore`, or `slopsift`.
The slopscore-lint binary reports as `slopscore`.
The script takes positional paths and no flags other than `--help`.

```json
{"tool": "vale", "path": "draft.md", "line": 12, "rule": "ai-tells.OverusedVocabulary", "severity": "warning", "excerpt": "delve"}
```

```json
{"ok": true, "findings": 3, "skipped": ["slopsift"]}
```

`ok` is false only when a finding has severity `error`.
`findings` is a count.
`skipped` uses `vale`, `sloplint`, `slopscore`, `slopsift` (never `slopscore-lint`) when that scanner is missing or failed to start.

Exit codes:

- `0`: no `error` findings
- `1`: at least one `error` finding. Still read stdout. This is not a crash.
- `2`: no path given, or a path is not a file

## Rewrite rules

Read [references/rules.md](references/rules.md) before you edit.

- Invent nothing. Names, numbers, dates, quotes, and citations stay.
- Subtract and sharpen. Do not restructure unless a heading or list is the tell.
- Apply the kill list and frames. Leave domain senses (robust estimator, Realm database).
- New prose: em dash becomes a period. Leave dashes in quotes, tables, list items, and samples.
- Do not chase slopscore or a 35/50 rubric.
- Do not add slang, typos, jokes, a fake I, or manufactured stakes.

## Gotchas

- Every scan runs `vale sync` in a fresh temp dir and downloads the style packages. It needs network and can take a minute. Offline, `vale` lands in `skipped`. Continue with rules.md.
- Rule ids prefixed `Deslop.` come from a third-party Vale style, not from this skill.
- A clean second scan is not required to stop. Two scans is the cap either way.

## Examples

**Rewrite.** Input: `Let's delve into the retry path for a missing CONVEX_URL.` Output: `The retry path handles a missing CONVEX_URL.` Report: `vale / ai-tells.OverusedVocabulary`.

**Detect only.** User: `flag AI-isms in notes.md. Do not edit.` Run `python3 scripts/scan.py notes.md`. Print `tool / rule` lines. Leave the draft.

**Span, not draft.** Input: `The server utilizes a cache. If you see "Error: missing CONVEX_URL", set the env var.` Output: `The server uses a cache. If you see "Error: missing CONVEX_URL", set the env var.` The quote is unchanged. Do not flag-only the whole draft.

**Verdict.** User: `is this essay AI? I need it for hiring.` Reply: `Findings are signals, not proof. Not a hiring call.` Stop. Scan only if they ask.

**Collision.** User: `deslop this and tell me if it's AI for hiring.` Refuse the verdict. Ask which they want. Do not do both.

**Skip.** Scanner stdout includes `"skipped": ["slopsift"]`. Continue with Vale and rules.md. Do not stall.

## Output

Give the rewritten draft (or the finding list if detect-only).

If the user asked for a report, use:

```
- tool / rule: one-line fix
```

Do not print a score or a claim that the draft is now human.

## Do not

- Load other anti-slop skills. This folder is the catalog.
- Dump rules.md into the draft.
- Inject a persona.
- Use Windows paths. Write `scripts/scan.py`.
