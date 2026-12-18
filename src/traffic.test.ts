import { expect, test } from "bun:test";
import { renderSite } from "./site";
import { parseTraffic, type Traffic } from "./traffic";
import { visitorDays, visitorRepositories, visitorsSection, visitorTooltip } from "./visitors";

const traffic: Traffic = {
  schemaVersion: 1,
  asOf: "2026-12-18T13:00:00.000Z",
  days: {
    "2026-11-20": { "a2f0/app": { views: 9, uniques: 4 } },
    // November 21st through December 3rd were never fetched.
    "2026-12-04": { "a2f0/app": { views: 5, uniques: 2 }, "a2f0/web": { views: 30, uniques: 5 } },
    "2026-12-05": {},
    "2026-12-17": { "a2f0/web": { views: 1, uniques: 1 } },
  },
};

test("parses a valid traffic history", () => {
  expect(parseTraffic(JSON.stringify(traffic), "views.json")).toEqual(traffic);
});

test.each([
  ["{", "is not JSON"],
  ["[]", "it must be a JSON object"],
  ['{"schemaVersion":2,"asOf":"2026-12-11T00:00:00Z","days":{}}', "schemaVersion must be 1"],
  ['{"schemaVersion":1,"asOf":"soon","days":{}}', "asOf must be an ISO 8601 instant"],
  ['{"schemaVersion":1,"asOf":"2026-12-11T00:00:00Z","days":[]}', "days must be an object"],
  ['{"schemaVersion":1,"asOf":"2026-12-11T00:00:00Z","days":{"2026-12-12":{}}}', "days.2026-12-12 is after the UTC date of asOf (2026-12-11)"],
  ['{"schemaVersion":1,"asOf":"2026-12-11T00:00:00Z","days":{"2026-02-30":{}}}', "invalid date '2026-02-30'"],
  ['{"schemaVersion":1,"asOf":"2026-12-11T00:00:00Z","days":{"2026-12-10":[]}}', "days.2026-12-10 must be an object of repositories"],
  ['{"schemaVersion":1,"asOf":"2026-12-11T00:00:00Z","days":{"2026-12-10":{"../..":{"views":1,"uniques":1}}}}', "invalid repository '../..'"],
  [
    '{"schemaVersion":1,"asOf":"2026-12-11T00:00:00Z","days":{"2026-12-10":{"a2f0/app":{"views":1,"uniques":-1}}}}',
    "needs non-negative integer views and uniques",
  ],
])("rejects an invalid traffic history: %s", (text, message) => {
  expect(() => parseTraffic(text, "views.json")).toThrow(message);
});

test("the chart has a day for every date from the first recorded through the last, gaps included", () => {
  const days = visitorDays(traffic);
  expect(days).toHaveLength(28);
  expect([days[0]!.date, days.at(-1)!.date]).toEqual(["2026-11-20", "2026-12-17"]);
  expect(days[1]).toEqual({ date: "2026-11-21", uniques: null, views: 0, repositories: [] });
  // Repositories by most visitors, without the owner they all share.
  expect(days[14]).toEqual({
    date: "2026-12-04",
    uniques: 7,
    views: 35,
    repositories: [
      ["web", 5],
      ["app", 2],
    ],
  });
  expect(days[15]).toEqual({ date: "2026-12-05", uniques: 0, views: 0, repositories: [] });
  expect(visitorDays({ ...traffic, days: {} })).toEqual([]);
});

test("the chart shows at most the newest 53 weeks", () => {
  const days = visitorDays({ ...traffic, days: { "2020-01-01": {}, "2026-12-17": {} } });
  expect(days).toHaveLength(371);
  expect(days.at(-1)!.date).toBe("2026-12-17");
});

test("hover text names the day's visitors by repository", () => {
  const days = visitorDays(traffic);
  expect(visitorTooltip(days[14]!)).toBe("7 unique visitors on December 4th: web 5, app 2.");
  expect(visitorTooltip(days.at(-1)!)).toBe("1 unique visitor on December 17th to web.");
  expect(visitorTooltip(days[15]!)).toBe("No unique visitors on December 5th.");
  expect(visitorTooltip(days[1]!)).toBe("No traffic recorded for November 21st.");
});

test("repositories rank by visitors in the last 14 days, then over every day", () => {
  expect(visitorRepositories(traffic)).toEqual([
    { name: "a2f0/web", label: "web", recent: { uniques: 6, views: 31 }, all: { uniques: 6, views: 31 } },
    // November 20th is outside the 14 days ending December 17th.
    { name: "a2f0/app", label: "app", recent: { uniques: 2, views: 5 }, all: { uniques: 6, views: 14 } },
  ]);
  // Owners show when repositories have different ones.
  const mixed = visitorRepositories({ ...traffic, days: { "2026-12-17": { "a2f0/web": { views: 1, uniques: 1 }, "other/web": { views: 1, uniques: 1 } } } });
  expect(mixed.map(repository => repository.label)).toEqual(["a2f0/web", "other/web"]);
});

test("the section draws a bar per day, the newest the Tab stop, and the repositories' table", () => {
  const section = visitorsSection(traffic);
  expect(section).toContain('<h2 id="visitors-heading">12 unique visitors from November 20, 2026 through December 17, 2026</h2>');
  const bars = [...section.matchAll(/<td class="bar" data-date="([^"]+)" aria-label="[^"]*" tabindex="(-?\d)">/g)];
  expect(bars).toHaveLength(28);
  expect(bars.filter(bar => bar[2] === "0").map(bar => bar[1])).toEqual(["2026-12-17"]);
  // The busiest day fills the chart; a day without visitors or never fetched has no fill.
  expect(section).toContain(
    'data-date="2026-12-04" aria-label="7 unique visitors on December 4th: web 5, app 2." tabindex="-1"><span class="fill" data-level="3" style="height:96px">',
  );
  expect(section).toContain('aria-label="No unique visitors on December 5th." tabindex="-1"></td>');
  expect(section).toContain('aria-label="No traffic recorded for November 21st." tabindex="-1"></td>');
  expect(section).toContain('<th scope="row" title="a2f0/app">app</th><td>2</td><td>5</td><td>6</td><td>14</td>');
  expect(visitorsSection(null)).toBe("");
  expect(visitorsSection({ ...traffic, days: {} })).toBe("");
});

test("the page shows the section only with traffic", () => {
  const history = { schemaVersion: 2 as const, timeZone: "UTC", asOf: "2026-12-18T13:00:00Z", days: { "2026-12-17": {} } };
  const without = renderSite(history).get("index.html")!;
  expect(without).not.toContain('class="visitors"');
  expect(without).not.toContain("unique visitors to each repository");
  const page = renderSite(history, traffic).get("index.html")!;
  expect(page).toContain('<section class="visitors" aria-labelledby="visitors-heading">');
  expect(page).toContain("Last come the unique visitors to each repository");
  // The section follows the commits, before the page footer.
  expect(page.indexOf('class="visitors"')).toBeLessThan(page.indexOf("<footer>"));
});

test("days without views draw the chart without a table, and a history without days draws nothing", () => {
  const quiet: Traffic = { ...traffic, days: { "2026-12-16": {}, "2026-12-17": {} } };
  const section = visitorsSection(quiet);
  expect(section).toContain("0 unique visitors from December 16, 2026 through December 17, 2026");
  expect(section).not.toContain("visitor-table");
  const history = { schemaVersion: 2 as const, timeZone: "UTC", asOf: "2026-12-18T13:00:00Z", days: { "2026-12-17": {} } };
  const empty = renderSite(history, { ...traffic, days: {} }).get("index.html")!;
  expect(empty).not.toContain('class="visitors"');
  expect(empty).not.toContain("Last come the unique visitors");
});

test("a repository recorded only without views has no row, and the sitemap dates the later count", () => {
  const zero: Traffic = { ...traffic, days: { "2026-12-17": { "a2f0/web": { views: 2, uniques: 1 }, "other/app": { views: 0, uniques: 0 } } } };
  expect(visitorRepositories(zero).map(repository => repository.label)).toEqual(["web"]);
  const history = { schemaVersion: 2 as const, timeZone: "UTC", asOf: "2026-12-18T01:00:00Z", days: { "2026-12-17": {} } };
  expect(renderSite(history, traffic).get("sitemap.xml")).toContain(`<lastmod>${traffic.asOf}</lastmod>`);
  expect(renderSite(history).get("sitemap.xml")).toContain("<lastmod>2026-12-18T01:00:00Z</lastmod>");
});

test("hover text groups thousands in every count", () => {
  const busy = visitorDays({ ...traffic, days: { "2026-12-17": { "a2f0/web": { views: 9000, uniques: 1500 }, "a2f0/app": { views: 1, uniques: 1 } } } });
  expect(visitorTooltip(busy[0]!)).toBe("1,501 unique visitors on December 17th: web 1,500, app 1.");
});
