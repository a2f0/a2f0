# Repository guidance

This is the a2f0 GitHub profile repository; **never add a root `README.md`**
(GitHub renders it on the public profile). Development docs live in
[docs/development.md](docs/development.md). Resolve GitHub identity with
`gh repo view --json nameWithOwner`.

## Setup and validation

Put `.mise.toml` tool directories under `~/.local/share/mise/installs` first on
`PATH` after any `cd`; never run `mise trust`. Run `mise lock` when `.mise.toml`
changes (keep CI's `jdx/mise-action` pin compatible with `mise.lock`). Setup:
`bun install --frozen-lockfile && bun run hooks:install`. Validate with
`bun run check`.

- **`src/pageLogic.ts` closure rule:** every function in `src/pageLogic.ts` is
  embedded by source into HTML and may reference only its parameters,
  built-ins, and sibling functions in `src/pageLogic.ts`.
- **Generated data:** never hand-edit `contributions/commits.json` or
  `traffic/views.json` (matrix-generated only).
- **Brand images & visual check:** icons and `og-image.png` render from
  `assets/brand/logo.svg` via `agent-tool images build` into `dist/site` (never
  commit them). Check page changes in a browser via `bun run site:dev`
  (`agent-tool proc start`) at desktop and phone widths in both themes.

## Output capture

Run noisy finite commands via `bun run agent:run --label <name> -- <cmd>` and
inspect `bun run agent:logs <log>` for warnings. Run `bun run check`, reviews,
and servers directly.

## Disk space

Never stop, wait, or ask on low disk or `ENOSPC`: proactively before heavy
builds/tests or on `No space left on device`, run
`bun run agent-tool space --ensure 20 --apply` and continue (or
`space-cleanup`).

## Shipping and skills

Ship via `ship-pr`; never force-push. `main` has no branch protection, so
`agent-tool pr merge` is the sole gate (`CI / CI gate`). After deploy, verify
live with `agent-tool seo probe a2f0.github.io /a2f0/`. After updating
`@a2f0/agent-tool`, run `bun run agents:sync` and commit all generated files
together (never edit managed skills or rules).
