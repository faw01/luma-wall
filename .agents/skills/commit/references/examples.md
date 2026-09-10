# Worked examples

Read this when the type or the split is not obvious. Each example shows the situation, the message, and the reason.

## Subject-only commits

The change explains itself, so there is no body.

```
docs: correct spelling of CHANGELOG
```

```
test(parser): cover empty input
```

```
build: bump ruff to 0.8.0
```

```
ci: run tests on python 3.13
```

```
style: apply ruff format
```

```
chore: ignore .venv
```

## Fix with a body

The situation is a request race. The diff shows the request id. The body says why the id exists and why the timeouts went away.

```
fix(http): prevent racing of requests

Introduce a request id and a reference to the latest request. Dismiss
incoming responses other than from the latest request.

Remove the timeouts which were used to mitigate the racing issue. They
are obsolete now.

Refs: #123
```

## Feature with a scope

```
feat(lang): add Polish language
```

Scope is the area a reader would grep for. A file name or a ticket is not a scope.

## Breaking change, three ways

Prefix only (valid per spec, not house style). The description explains the break:

```
feat!: drop support for Node 6
```

Prefix plus footer (house style):

```
feat(api)!: send an email when a product ships

BREAKING CHANGE: the `notify` option is now required. Callers that
omitted it must pass `notify: false` to keep the old behavior.
```

Footer without a prefix (valid per spec, not house style):

```
feat: allow a config to extend other configs

BREAKING CHANGE: `extends` key in config file is now used for
extending other config files
```

## Refactor vs fix vs perf

| The diff | Type |
| --- | --- |
| Same behavior, cleaner code | `refactor` |
| Same behavior, faster or smaller | `perf` |
| Different behavior, and the old one was wrong | `fix` |
| Different behavior, and the old one was not wrong | `feat` |

A refactor that changes behavior is not a refactor. Look again.

## Revert

```
revert: feat(api): send an email when a product ships

Customers got the email before the order was confirmed. Revert until
the confirmation hook lands.

Refs: 676104e
```

The header repeats the original subject, so it can pass 50. 72 still binds.

## Splitting a mixed diff

The user says "commit my changes". The diff has a README typo fix and a redirect bug in `src/auth/login.py`. Make two commits:

```bash
git add README.md
git commit -m "docs: fix typo in install section"
git add src/auth/login.py tests/test_login.py
git commit -F - <<'MSG'
fix(auth): redirect to requested page after login

The redirect used the referrer, which is empty when the user opens the
login page directly. Read the `next` query parameter instead and fall
back to `/`.
MSG
```

## Bad to good

| Bad | Why | Good |
| --- | --- | --- |
| `Fixed the login bug` | past tense, no type | `fix(auth): redirect after login` |
| `feat: Added new export feature.` | past tense, capital, period, vague | `feat(export): add CSV download` |
| `chore: updates` | vague | `chore: pin node to 22 in .nvmrc` |
| `fix: src/parser.py` | file name, not a change | `fix(parser): handle trailing comma` |
| `feat(api): add endpoint, fix typo, bump deps` | three changes | three commits |
| `🐛 fix: crash` | emoji | `fix(cli): exit cleanly on missing config` |
| `fix: JIRA-123` | ticket as description | `fix(billing): round tax to two places` + `Refs: JIRA-123` |
| `feat: add x` + `Co-authored-by: ...` | attribution trailer | drop the trailer |
