import { isDate } from "./history";

/**
 * The traffic history: each repository's page views and unique visitors per
 * UTC day, from GitHub's traffic API, which keeps only the last 14 days. The
 * matrix workspace's `bun run traffic` merges each window into this file; this
 * repository only renders it. GitHub counts unique visitors per repository, so
 * a visitor to two repositories on one day counts once in each.
 */
export const TRAFFIC_FILE = "traffic/views.json";

export interface DayTraffic {
  views: number;
  uniques: number;
}

/** One day's traffic by repository, `owner/name`, listing only the repositories with any views. */
export type RepositoryTraffic = Record<string, DayTraffic>;

export interface Traffic {
  schemaVersion: 1;
  /** When the latest fetch began; no day is after its UTC date. */
  asOf: string;
  /** Every fetched UTC day, an empty object for a day without views. */
  days: Record<string, RepositoryTraffic>;
}

/** A GitHub repository's `owner/name`, neither part only dots. */
const REPOSITORY = /^(?!\.+\/)[A-Za-z0-9_.-]+\/(?!\.+$)[A-Za-z0-9_.-]+$/;

/** A UTC instant as `Date.toISOString` writes it, with optional fractional seconds. */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

function isCount(value: unknown): boolean {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isInstant(asOf: unknown): asOf is string {
  return typeof asOf === "string" && ISO_INSTANT.test(asOf) && isDate(asOf.slice(0, 10)) && !Number.isNaN(Date.parse(asOf));
}

function invalidRepositories(date: string, repositories: unknown): string | undefined {
  if (!isRecord(repositories)) return `days.${date} must be an object of repositories`;
  for (const [repo, traffic] of Object.entries(repositories)) {
    if (!REPOSITORY.test(repo)) return `days.${date} has an invalid repository '${repo}'; use owner/name`;
    if (!isRecord(traffic) || !isCount(traffic.views) || !isCount(traffic.uniques))
      return `days.${date}["${repo}"] needs non-negative integer views and uniques`;
  }
  return undefined;
}

function invalidDay(days: Record<string, unknown>, last: string): string | undefined {
  for (const [date, repositories] of Object.entries(days)) {
    if (!isDate(date)) return `days has an invalid date '${date}'`;
    if (date > last) return `days.${date} is after the UTC date of asOf (${last})`;
    const problem = invalidRepositories(date, repositories);
    if (problem) return problem;
  }
  return undefined;
}

function invalidTraffic(value: unknown): string | undefined {
  if (!isRecord(value)) return "it must be a JSON object";
  const { schemaVersion, asOf, days } = value;
  if (schemaVersion !== 1) return "schemaVersion must be 1";
  if (!isInstant(asOf)) return "asOf must be an ISO 8601 instant";
  if (!isRecord(days)) return "days must be an object";
  return invalidDay(days, asOf.slice(0, 10));
}

export function parseTraffic(text: string, file: string): Traffic {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`${file} is not JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  const problem = invalidTraffic(value);
  if (problem) throw new Error(`${file}: ${problem}.`);
  return value as Traffic;
}
