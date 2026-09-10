# Conventional Commits 1.0.0, condensed

This is condensed from [conventionalcommits.org/en/v1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) (CC BY 3.0). Read this when a footer, scope, or breaking-change case is unclear. The house rules in `SKILL.md` add the seven-rules constraints on top.

## Shape

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

## The rules

1. A commit starts with a type (a noun such as `feat` or `fix`), then an optional scope in parentheses, then an optional `!`, then a required colon and space.
2. `feat` is for a new feature. It maps to a MINOR release.
3. `fix` is for a bug fix. It maps to a PATCH release.
4. A scope is a noun naming a section of the codebase, in parentheses: `fix(parser):`.
5. The description comes right after the colon and space. It is a short summary of the change.
6. A body may follow. It starts one blank line after the description.
7. The body is free-form and may have any number of paragraphs, separated by newlines.
8. Footers may follow, one blank line after the body. Each footer is a token, then `: ` or ` #`, then a value. This is the git trailer convention.
9. A footer token uses `-` instead of spaces: `Acked-by`, `Reviewed-by`. `BREAKING CHANGE` is the one exception.
10. A footer value may span lines. Parsing stops at the next valid token/separator pair.
11. Mark a breaking change with `!` in the type/scope prefix or with a footer.
12. As a footer it is `BREAKING CHANGE: <description>` with the token uppercase.
13. As a prefix it is `!` right before the colon. With `!`, you may drop the footer. The description then explains the break.
14. Types other than `feat` and `fix` are allowed: `docs`, `refactor`, `build`, and so on.
15. Nothing is case-sensitive except `BREAKING CHANGE`, which must be uppercase.
16. `BREAKING-CHANGE` is a synonym for `BREAKING CHANGE` in a footer.

## SemVer mapping

| Commit | Release |
| --- | --- |
| `fix` | PATCH |
| `feat` | MINOR |
| `BREAKING CHANGE` in any type | MAJOR |
| Other types | none, unless breaking |

## Answers from the FAQ

- **Pre-1.0 project?** Write commits as if it were released. Someone is reading the log.
- **More than one type fits?** Make more than one commit.
- **Wrong type before merge?** Run `git rebase -i` and reword. After release, cleanup depends on the tooling.
- **Typo type like `feet`?** Tools skip the commit, which is not fatal. Fix it if you have not pushed yet.
- **Reverts?** The spec leaves it to tools. It recommends type `revert` with a footer naming the reverted SHAs. The example below is the spec's own and runs past the 50 soft limit.

  ```
  revert: let us never again speak of the noodle incident

  Refs: 676104e, a215868
  ```

- **Contributors who do not follow the spec?** Squash-merge and write the message at merge time.

## The seven rules

The house rules also keep the seven rules from Chris Beams and Tim Pope, adapted to a Conventional Commits prefix:

1. Separate subject from body with a blank line.
2. Limit the subject line to about 50 characters. 72 is the hard cap.
3. Use the imperative mood in the subject line.
4. Do not end the subject line with a period.
5. Wrap the body at 72 characters.
6. Use the body to explain what and why, not how.
7. The one rule that changes: "capitalize the subject" becomes "lowercase after the colon", so the header parses the way the spec examples and commitlint expect.
