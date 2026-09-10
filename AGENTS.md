# AGENTS.md

Turborepo managed with bun. `apps/wall` is the Next.js 16 app; `packages/*` are `@repo/*` workspaces. Declare every package you import in that workspace's package.json.

Commands from the root: `bun install`, `bun run dev`, `bun run build`, `bun run test`, `bun run typecheck`, `bun run check`, `bun run fix`, `bun run doctor`. Operator commands run inside `apps/wall`; see `docs/operating-the-wall.md`.

Skills live in `.agents/skills`. Commit with the `commit` skill: Conventional Commits, one logical change per commit, message checked with `python3 .agents/skills/commit/scripts/check_message.py -` before committing, no attribution trailers. Prose follows the `deslop` skill. Code follows the `headroom` skill.

The pre-commit hook runs `ultracite fix` over the whole tree, so every commit must leave the tree lint-clean.
