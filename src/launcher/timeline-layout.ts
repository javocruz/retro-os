import { SYSTEMS, chronological, rail } from "../systems";
import type { SystemSpec } from "../machines/types";

export const FIRST_YEAR = 1984;
export const LAST_YEAR = 2009;
/** Horizontal space per year on the timeline, in CSS pixels. */
export const YEAR_WIDTH = 132;
/** Padding before the first and after the last year, so edge cards are not clipped. */
export const EDGE = 72;

export function timelineWidth(): number {
  return EDGE * 2 + (LAST_YEAR - FIRST_YEAR) * YEAR_WIDTH;
}

export function yearToX(year: number): number {
  return EDGE + (year - FIRST_YEAR) * YEAR_WIDTH;
}

export type PlacedSystem = { spec: SystemSpec; x: number; rail: "apple" | "pc" };

export function placeSystems(systems: readonly SystemSpec[] = SYSTEMS): PlacedSystem[] {
  return chronological(systems).map((spec) => ({ spec, x: yearToX(spec.year), rail: rail(spec) }));
}

/** The system before or after `id` in timeline order (wrapping at the ends). */
export function neighbour(id: string, dir: -1 | 1, systems: readonly SystemSpec[] = SYSTEMS): SystemSpec {
  const order = chronological(systems);
  const i = order.findIndex((s) => s.id === id);
  if (i === -1) throw new Error(`Unknown system ${id}`);
  const next = order[(i + dir + order.length) % order.length];
  if (!next) throw new Error("Empty roster");
  return next;
}

/** Years that get a tick label on the axis. */
export function axisYears(): number[] {
  const years: number[] = [];
  for (let y = FIRST_YEAR; y <= LAST_YEAR; y++) years.push(y);
  return years;
}

/** Read `?system=` from a URL; unknown ids fall back to the default. Never auto-boots (RESEARCH: gotchas). */
export function systemFromSearch(search: string, fallback = "macos-8.1"): string {
  const id = new URLSearchParams(search).get("system");
  return id && SYSTEMS.some((s) => s.id === id) ? id : fallback;
}

/** Human label for where the OS comes from. */
export function sourceLabel(spec: SystemSpec): string {
  switch (spec.distribution) {
    case "infinite-mac-embed":
      return "Runs on Infinite Mac";
    case "hosted-free":
      return "Free software";
    case "bring-your-own":
      return "Bring your own disk";
  }
}
