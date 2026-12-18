import { addDays } from "./history";
import { dayName, level, levelBounds } from "./pageLogic";
import type { Traffic } from "./traffic";
import { escapeHtml } from "./web";

/**
 * The unique visitors section below the commits: a bar for each recorded UTC
 * day, as tall as that day's unique visitors added across repositories, and a
 * table of each repository's visitors and views. It is drawn whole at build
 * time; the page script only gives its bars the days' tooltip and arrow keys.
 */

/** The chart's height in pixels, which its busiest day fills. */
export const VISITORS_HEIGHT = 96;
/** The most days the chart shows, the newest: as many as the calendar's 53 weeks. */
const MAX_DAYS = 53 * 7;
/** The window GitHub keeps, which the table's first columns count. */
const RECENT_DAYS = 14;

export interface VisitorDay {
  date: string;
  /** Unique visitors added across repositories, or null for a day never fetched. */
  uniques: number | null;
  views: number;
  /** Each repository's unique visitors that day, most first, by its label. */
  repositories: [string, number][];
}

export interface VisitorRepository {
  name: string;
  label: string;
  recent: { uniques: number; views: number };
  all: { uniques: number; views: number };
}

/** The repository's name without its owner when every repository shares one. */
function labeler(names: string[]): (name: string) => string {
  const owners = new Set(names.map(name => name.split("/")[0]));
  return name => (owners.size === 1 ? name.split("/")[1]! : name);
}

/** Every repository with any views or visitors on a recorded day. */
function allNames(traffic: Traffic): string[] {
  const names = Object.values(traffic.days).flatMap(repositories =>
    Object.entries(repositories)
      .filter(([, day]) => day.views > 0 || day.uniques > 0)
      .map(([name]) => name),
  );
  return [...new Set(names)].sort();
}

/** Every day from the first recorded through the last, at most the newest `MAX_DAYS`, with its totals. */
export function visitorDays(traffic: Traffic): VisitorDay[] {
  const dates = Object.keys(traffic.days).sort();
  if (dates.length === 0) return [];
  const last = dates.at(-1)!;
  const first = [dates[0]!, addDays(last, 1 - MAX_DAYS)].sort().at(-1)!;
  const label = labeler(allNames(traffic));
  const days: VisitorDay[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) {
    const repositories = Object.hasOwn(traffic.days, date) ? traffic.days[date]! : null;
    const entries = Object.entries(repositories ?? {});
    days.push({
      date,
      uniques: repositories ? entries.reduce((total, [, day]) => total + day.uniques, 0) : null,
      views: entries.reduce((total, [, day]) => total + day.views, 0),
      repositories: entries
        .filter(([, day]) => day.uniques > 0)
        .sort(([a, aDay], [b, bDay]) => bDay.uniques - aDay.uniques || (a < b ? -1 : 1))
        .map(([name, day]) => [label(name), day.uniques]),
    });
  }
  return days;
}

function count(value: number): string {
  return value.toLocaleString("en-US");
}

/** "No unique visitors on December 4th.", "1 unique visitor on ...", or "7 unique visitors on December 4th: tearleads 5, a2f0 2." */
export function visitorTooltip(day: VisitorDay): string {
  const when = dayName(day.date);
  if (day.uniques === null) return `No traffic recorded for ${when}.`;
  if (day.uniques === 0) return `No unique visitors on ${when}.`;
  const visitors = `${count(day.uniques)} unique ${day.uniques === 1 ? "visitor" : "visitors"}`;
  if (day.repositories.length === 0) return `${visitors} on ${when}.`;
  const by =
    day.repositories.length > 1 ? `: ${day.repositories.map(([name, uniques]) => `${name} ${count(uniques)}`).join(", ")}` : ` to ${day.repositories[0]![0]}`;
  return `${visitors} on ${when}${by}.`;
}

/** Every repository with any views: most unique visitors in the last 14 days first, then views, then the same over every day, then by name. */
export function visitorRepositories(traffic: Traffic): VisitorRepository[] {
  const dates = Object.keys(traffic.days).sort();
  const recentFrom = dates.length > 0 ? addDays(dates.at(-1)!, 1 - RECENT_DAYS) : "";
  const names = allNames(traffic);
  const label = labeler(names);
  const totals = (name: string, from: string) =>
    dates
      .filter(date => date >= from)
      .reduce(
        (total, date) => ({ uniques: total.uniques + (traffic.days[date]![name]?.uniques ?? 0), views: total.views + (traffic.days[date]![name]?.views ?? 0) }),
        { uniques: 0, views: 0 },
      );
  return names
    .map(name => ({ name, label: label(name), recent: totals(name, recentFrom), all: totals(name, "") }))
    .sort(
      (a, b) =>
        b.recent.uniques - a.recent.uniques ||
        b.recent.views - a.recent.views ||
        b.all.uniques - a.all.uniques ||
        b.all.views - a.all.views ||
        (a.name < b.name ? -1 : 1),
    );
}

function longDate(date: string): string {
  return `${dayName(date).replace(/(st|nd|rd|th)$/, "")}, ${date.slice(0, 4)}`;
}

/**
 * The bars, newest last: shaded by the quartiles of the busy days, as the
 * calendar is, and as tall as their visitors against the busiest day's. The
 * label column carries that peak. The newest day is the chart's Tab stop.
 */
function visitorChart(days: VisitorDay[]): string {
  const counts = days.map(day => day.uniques ?? 0);
  const peak = Math.max(0, ...counts);
  const bounds = levelBounds(counts);
  const cells = days.map((day, index) => {
    const tabindex = index === days.length - 1 ? "0" : "-1";
    const label = escapeHtml(visitorTooltip(day));
    if (day.uniques === null) return `<td class="bar" data-date="${day.date}" aria-label="${label}" tabindex="${tabindex}"></td>`;
    const tall = day.uniques === 0 ? 0 : Math.max(1, Math.round((day.uniques / peak) * VISITORS_HEIGHT));
    const fill = tall === 0 ? "" : `<span class="fill" data-level="${level(day.uniques, bounds)}" style="height:${tall}px"></span>`;
    return `<td class="bar" data-date="${day.date}" aria-label="${label}" tabindex="${tabindex}">${fill}</td>`;
  });
  // Spread the bars across the box, down to the calendar's 10-pixel cells and 3-pixel gaps, then scroll:
  // a gap before every cell and after the last, around the label column, wide enough for the peak's digits.
  const label = Math.max(28, peak.toLocaleString("en-US").length * 8);
  const width = days.length * 13 + label + 6;
  return `<table class="chart visitors-chart" role="grid" aria-readonly="true" aria-label="Unique visitors each day" style="min-width:${width}px"><tbody><tr><td class="label" style="width:${label}px"><span>${peak.toLocaleString("en-US")}</span></td>${cells.join("")}</tr></tbody></table>`;
}

/** The table, or nothing when no repository had views. */
function repositoryTable(repositories: VisitorRepository[]): string {
  if (repositories.length === 0) return "";
  const rows = repositories.map(
    repository =>
      `<tr><th scope="row" title="${escapeHtml(repository.name)}">${escapeHtml(repository.label)}</th><td>${count(repository.recent.uniques)}</td><td>${count(repository.recent.views)}</td><td>${count(repository.all.uniques)}</td><td>${count(repository.all.views)}</td></tr>`,
  );
  return [
    '<div class="scroll"><table class="visitor-table">',
    '<colgroup><col></colgroup><colgroup span="2"></colgroup><colgroup span="2"></colgroup>',
    `<thead><tr><th scope="col" rowspan="2">Repository</th><th scope="colgroup" colspan="2">Last ${RECENT_DAYS} days</th><th scope="colgroup" colspan="2">Every recorded day</th></tr>`,
    '<tr><th scope="col">Visitors</th><th scope="col">Views</th><th scope="col">Visitors</th><th scope="col">Views</th></tr></thead>',
    `<tbody>${rows.join("\n")}</tbody>`,
    "</table></div>",
  ].join("\n");
}

/** The section, or nothing for a history without days. */
export function visitorsSection(traffic: Traffic | null): string {
  const days = traffic ? visitorDays(traffic) : [];
  if (!traffic || days.length === 0) return "";
  const total = days.reduce((sum, day) => sum + (day.uniques ?? 0), 0);
  const heading = `${count(total)} unique ${total === 1 ? "visitor" : "visitors"} from ${longDate(days[0]!.date)} through ${longDate(days.at(-1)!.date)}`;
  return [
    '<section class="visitors" aria-labelledby="visitors-heading">',
    `<h2 id="visitors-heading">${escapeHtml(heading)}</h2>`,
    '<div class="box"><div class="scroll">',
    visitorChart(days),
    "</div>",
    `<div class="footer"><span>Each day's unique visitors to each repository on GitHub, added across repositories, in UTC days</span></div>`,
    "</div>",
    repositoryTable(visitorRepositories(traffic)),
    `<p class="note">GitHub counts a visitor once per repository and day, so a visitor to two repositories, or on two days, counts twice. It keeps only the last ${RECENT_DAYS} days, which the matrix workspace records every night.</p>`,
    "</section>",
  ].join("\n");
}
