# Development

This repository is the a2f0 GitHub profile repository, and it serves a
contributions grid as a web page. GitHub would show a root `README.md` at
<https://github.com/a2f0>, and the profile stays at GitHub's default, so the
repository has no README and this guide holds what one would. This repo is
available on the web at <https://a2f0.github.io/a2f0/>.

## Quick start

```sh
mise install
bun install --frozen-lockfile
bun run hooks:install
bun run check
bun run site:dev   # http://localhost:4173/
```

`check` runs Biome, the type checker, the tests, the site build, ShellCheck
over the hooks, the binary-file check, and the managed skill and permission
checks. `site:dev` builds the web page into `dist/site` and serves it;
`site:build` only builds it.

## Contributions grid

The grid copies GitHub's contribution calendar, but each day counts the
original commits in pull requests merged that day across the repositories the
[matrix](https://github.com/a2f0/matrix) workspace manages, before squash
merging collapsed them. The counts are kept per repository, so toggles below
the calendar can leave repositories out of the totals.

| Path | Contents |
| --- | --- |
| `contributions/commits.json` | Daily counts, written only by matrix's `bun run contributions` |
| `traffic/views.json` | Daily views and unique visitors by repository, written only by matrix's `bun run traffic` |
| `src/history.ts` | Reads and validates the counts, and totals each day across repositories |
| `src/grid.ts` | The 53-week calendar, calendar years, and month labels |
| `src/theme.ts` | Primer's light and dark colors |
| `src/web.ts` | The page's address and HTML escaping |
| `src/pageLogic.ts` | The page script's decisions: the tooltip's state machine, link routing, arrow keys, placement, the shades, hover text, and totals of the chosen repositories, and the busiest days chart |
| `src/traffic.ts` | Reads and validates the traffic history |
| `src/visitors.ts` | The unique visitors chart, its hover text, and the repositories' visitors table |
| `src/site.ts` | The web page, its repository toggles and busiest days charts, its 404 page, and its sitemap |
| `scripts/buildSite.ts` | `bun run site:build` and `site:dev`, into the ignored `dist/site` |
| `assets/brand/logo.svg` | The mark agent-tool renders into the site's icons and preview image |

### Updating the counts

Run `bun run contributions` from the matrix workspace. It counts every day that
`commits.json` is missing or counted before the day ended, so a run after a gap
backfills the days in between, and it writes only that file; it no longer runs
a script here. Ship the file as a pull request with the `ship-pr` skill;
merging it deploys the page. `commits.json` has this shape, one line per day:

```json
{
  "schemaVersion": 2,
  "timeZone": "America/New_York",
  "asOf": "2026-11-26T17:00:00.000Z",
  "days": {
    "2026-11-24": {},
    "2026-11-25": { "a2f0/matrix": { "commits": 14, "pullRequests": 4 }, "a2f0/tearleads": { "commits": 300, "pullRequests": 40 } }
  }
}
```

Each day lists, by `owner/name`, the repositories that merged a pull request
that day, with their original commits and merged pull requests; a day without
merges is `{}`. A commit counts once per repository per day, so a day's total
is the sum of its repositories'. Days are local calendar days in `timeZone`.
`asOf` is when the latest count began; the last year ends on its local date,
which keeps the page a pure function of the file. Every counted day stays in
the file, including those older than a year, for views of earlier years.
Shades follow the quartiles of the busy days in the view shown, as GitHub's
do.

Run `bun run traffic` from the matrix workspace to update `traffic/views.json`.
GitHub's traffic API keeps only the last 14 days, so each run replaces those
days with GitHub's current counts and keeps every older day; the nightly
contributions run ships both files together. The file has this shape, one line
per UTC day, as GitHub buckets traffic:

```json
{
  "schemaVersion": 1,
  "asOf": "2026-12-18T13:48:12.456Z",
  "days": {
    "2026-12-04": { "a2f0/tearleads": { "views": 136, "uniques": 7 } },
    "2026-12-05": {}
  }
}
```

Each day lists the repositories with any views, with their views and unique
visitors; a day fetched without views is `{}`, and a day never fetched is
missing. No day is after the UTC date of `asOf`, when the latest fetch began.
GitHub counts unique visitors per repository and day, so added across
repositories or days they count a visitor once for each.

## Web page

The page draws the grid from `commits.json` with GitHub's tooltip as GitHub
draws it: 12px white text on `#25292e` (`#3d444d` in the dark theme), 4px 8px
of padding, a 6px radius, centered 4px above the day, and kept inside the
window.

- **Views.** The page opens on the year ending on `asOf`'s local date, like
  GitHub's profile calendar. The list beside it offers that year and each
  calendar year since the first counted day. Radio buttons switch years, so
  only the tooltips and keyboard need script. A calendar year keeps all its
  weeks, and days before the first count stay blank rather than showing zero.
  The last year counts a missing day as none; the counter's first run counts
  all 53 weeks, so none is missing in practice.
- **Repositories.** Below the calendar, a checkbox for each repository with
  any commits, busiest first, shows its commits in the view shown; All and
  None choose every one or none. Each change totals the chosen repositories'
  commits from the per-repository counts the page carries as JSON, and
  reshades every view among its own days, with the same functions the build
  shades with, so every repository chosen draws exactly the built page. The
  headings and hover text follow the choice. The page is built with every
  repository counted, and the toggles stay hidden without script, since only
  script can act on them.
- **Busiest days.** Below the toggles, a bar chart for the view shown ranks
  its busiest days, most commits first, with one column for each week of the
  calendar above: 53 days for the last year. It shares the calendar's box,
  label column, and cell spacing, so each bar stands under a week. Each bar is
  as tall as its commits against the busiest day's and takes the calendar's
  shades by its place, the brightest for the first quarter of the bars,
  dimming a level each quarter; bars with equal commits share a shade. A view
  with fewer busy days leaves the rest of its columns empty. The bars share the
  days' tooltip and arrow keys, and the toggles redraw every chart with
  `barChart`, the function the build draws it with. On narrow screens the
  chart comes last and starts at its busiest day, while the calendar starts at
  its newest week.
- **Unique visitors.** When `traffic/views.json` has days, a section below
  the calendar and charts draws a bar for each UTC day from the first recorded
  through the last, at most the newest 53 weeks, as tall as that day's unique
  visitors added across repositories and shaded by the quartiles of its busy
  days. The label column shows the busiest day's count. Days never fetched
  stay blank and say so in their hover text, which otherwise names the
  repositories' visitors that day. The bars share the days' tooltip and arrow
  keys, are drawn at build time, and start scrolled to the newest day. A table
  below ranks the repositories by their visitors and views in the last 14 days
  and over every recorded day. The repository toggles do not change it.
- **Links.** `#YYYY-MM-DD` opens that day, in the last year when it falls there
  and otherwise in its calendar year, and shows its tooltip. Only the last
  year's days carry those ids, so each is unique. A blank day, a date that
  does not exist, or any other hash opens nothing.
- **Keyboard.** Tab reaches the calendar, the arrow keys move between days, and
  Escape hides the tooltip wherever focus is.
- **Script.** Every pointer, focus, and key listener dispatches one event to
  the tooltip's transition function, `nextTooltip`, and the page draws the
  state it returns. That function, the link routing, the arrow-key steps, the
  placement, and the repository totals and shades are pure functions in
  `src/pageLogic.ts`; the page embeds them by their source, and the tests run
  those embedded copies. The toggles keep no state beside the checkboxes:
  each change redraws from them.
- **Narrow screens.** The calendar scrolls inside its box and starts at the
  newest week, as GitHub's does. The year list moves under the calendar,
  above the repositories.

### Deploying

CI's `Site` job builds the page and uploads it as a Pages artifact on every
run, so a pull request proves what its merge would publish; the `CI gate`
requires it. On a push to `main`, the `Main tip` job checks after the gate
that the commit is still `main`'s tip, and only then does the `Deploy` job
publish that artifact with `actions/deploy-pages`, checking the tip again
inside the `pages` queue first. When `main` has moved on,
the newer commit's run deploys once it passes, and until then the page stays
at the last deployed commit. Superseded runs stop at `Main tip`, before the
`github-pages` environment, unless `main` moves while their deploy waits in
the queue. Pages is set to build from
GitHub Actions (`build_type: workflow`), and the deploy uses the
`github-pages` environment.

The icons (`favicon.svg`, a 16, 32, and 48 pixel `favicon.ico`, and an opaque
180 pixel `apple-touch-icon.png`) and the 1200×630 `og-image.png` link preview
are rendered from `assets/brand/logo.svg` by `agent-tool images build`, as
`agent-tool.json`'s `images` section declares, during every build; none is
committed.

### Hosting limits

The page is a project site under `a2f0.github.io`, whose root belongs to a
user site repository that does not exist. So the host has no `robots.txt` or
root `/favicon.ico` this repository can serve. Browsers use the icons the page
links instead. Search engines find `sitemap.xml` only when it is submitted to
them, because no `robots.txt` names it. Every other path under `/a2f0/` gets
the noindex `404.html`. The page itself carries a canonical URL, a description,
Open Graph and Twitter card tags, `WebSite` structured data, and a
`theme-color` for each theme.
