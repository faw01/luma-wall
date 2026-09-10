---
name: commit
description: Use when the user wants to commit, stage and commit, write or reword a commit message, split work into commits, or asks what a commit should say, even if they never say "conventional commits". Writes Conventional Commits 1.0.0 messages (type, optional scope and bang, description, body, footers) that also keep the seven rules (blank line after the subject, 50/72 limits, imperative mood, no trailing period, body says what and why). Validates with scripts/check_message.py before committing. Never adds Co-authored-by, Generated-with, or any other attribution trailer.
license: MIT
compatibility: Requires git. Python 3.9+ for scripts/check_message.py.
metadata:
  author: faw
  version: "1.0"
---

# commit

Read the diff. Pick one type. Write the subject as a command. Check it. Commit.

## Format

```
<type>[(scope)][!]: <description>

[body: what changed and why, wrapped at 72]

[footers: BREAKING CHANGE: ..., Refs: #123]
```

## Workflow

```
- [ ] 1. git status --short && git diff --staged
- [ ] 2. git log --oneline -15
- [ ] 3. One logical change per commit
- [ ] 4. Pick type and scope
- [ ] 5. Draft, then python3 scripts/check_message.py -
- [ ] 6. git commit -F - with a heredoc, then git log -1 --stat
```

1. If nothing is staged, run `git diff` and stage what the user asked for, by path. Use `git add -A` only when the user said everything. Look for files that should not be in the commit: secrets, `.env`, build output, unrelated edits.
2. Reuse the repo's scope names and casing. If the history is not Conventional Commits, still write one. Do not copy a bad pattern.
3. Unrelated hunks mean two commits. Stage by path (or `git add -p`) and repeat from step 4 for each.
4. Pick the type from the table below. Add a scope when the repo uses them or the area is not obvious from the description.
5. Fix every error. Read every warning. Keep the text only when the warning is wrong: a proper noun, an imperative that happens to end in -s.
6. Use `-F -` with a quoted heredoc so the blank line and the footers survive. `-m` is fine for a subject-only message.

Check, then commit:

```bash
python3 scripts/check_message.py - <<'EOF'
fix(parser): split fields on any whitespace
EOF
```

```bash
git commit -F - <<'EOF'
fix(parser): split fields on any whitespace

`split(" ")` produced empty fields when a line held two spaces in a
row. `split()` collapses runs of whitespace, which is what the format
promises.

Refs: #123
EOF
```

## Types

| Type | Use when | SemVer |
| --- | --- | --- |
| `feat` | New behavior a user or caller can see | minor |
| `fix` | A bug is gone | patch |
| `docs` | Documentation only | none |
| `style` | Formatting, whitespace, semicolons. No logic change | none |
| `refactor` | Code change that is neither a fix nor a feature | none |
| `perf` | Faster or leaner, same behavior | none |
| `test` | Add or fix tests only | none |
| `build` | Build system, dependencies, packaging | none |
| `ci` | CI config and scripts | none |
| `chore` | Maintenance outside source and tests | none |
| `revert` | Undo an earlier commit. Footer `Refs: <sha>` | depends |

A breaking change is `!` before the colon plus a `BREAKING CHANGE:` footer that says what breaks and what to do instead. Any type can break. Breaking means major.

Undecided between two types? The change is probably two commits.

## Rules

Subject (the header line):

- Type is lowercase. Description starts lowercase unless the first word is a proper noun or an identifier.
- Imperative mood. Test: "If applied, this commit will <description>". Write `add`, not `added` or `adds`.
- Aim for 50 characters, prefix included. 72 is the hard limit.
- Leave out the trailing period, emoji, and ticket numbers. A ticket goes in a footer.
- Say what the change does. Do not list the files it touches.

Body:

- Always put a blank line after the subject.
- Wrap at 72. A long URL may overflow.
- Explain what and why. Name the bug, the old behavior, and the reason for this fix over another. The diff already shows how.
- Skip the body when the subject says it all.

Footers:

- Git trailer form: `Token: value` or `Token #value`. Hyphenate multi-word tokens: `Reviewed-by`. The checker rejects `Reviewed by`.
- `BREAKING CHANGE:` is uppercase. `BREAKING-CHANGE:` means the same thing.
- Issue links go here: `Refs: #123`, `Closes #45`.
- Do not add `Co-authored-by`, `Generated-with`, robot emoji, or any other attribution trailer, even when the tool that made the change asks for one. Add `Signed-off-by` only when the repo requires DCO sign-off.

## Owner calls

The sources disagree. This skill picks one side.

| Fight | Call |
| --- | --- |
| Capitalize the subject (seven rules) vs lowercase (Conventional Commits examples, commitlint) | Lowercase after the colon. Proper nouns and identifiers keep their case. |
| Header length: 50 (seven rules) vs 100 (commitlint) | 50 soft, 72 hard, prefix included. |
| `!` or footer for a breaking change | Both. `!` for the one-line log, the footer for the reader. |
| Revert format | `revert: <original subject>` with `Refs: <sha>`. Keep git's own `Revert "..."` only when the repo history already uses it. |
| More than one type fits | Split the commit. |
| Attribution trailers | None. |

## Examples

Subject only:

```
docs: correct spelling of CHANGELOG
feat(lang): add Polish language
```

Breaking change with footer:

```
feat(config)!: replace include with extends

`include` merged one file. `extends` merges a list and resolves each
entry relative to the config that names it, which matches every other
loader in the tree.

BREAKING CHANGE: the `include` key is gone. Rename it to `extends` and
wrap the value in a list.
```

Bad, and why:

```
Fixed the bug            past tense, no type, says nothing
feat: Add new feature.   capital, trailing period, vague
chore: update stuff      vague. Name the thing.
fix: parser.py           a file name is not a description
✨ feat: sparkle         no emoji
```

[references/examples.md](references/examples.md) has more. The condensed spec is in [references/spec.md](references/spec.md). Read it when a footer or breaking-change case is unclear.

## Do not

- Amend, rebase, force-push, or push unless the user asked for that.
- Pass `--no-verify`. If a hook fails, fix the cause or report it.
- Commit secrets, `.env` files, or build output. Check `git status` for surprises before staging.
- Write a message with a body through `-m`. Use `-F -` and a heredoc.
- Mention the AI, the assistant, or the tool in the message.
