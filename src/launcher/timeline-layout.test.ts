import { describe, expect, it } from "vitest";
import { SYSTEMS } from "../systems";
import {
  EDGE,
  YEAR_WIDTH,
  axisYears,
  neighbour,
  placeSystems,
  sourceLabel,
  systemFromSearch,
  timelineWidth,
  yearToX,
} from "./timeline-layout";

describe("timeline layout", () => {
  it("maps years to x positions", () => {
    expect(yearToX(1984)).toBe(EDGE);
    expect(yearToX(1985)).toBe(EDGE + YEAR_WIDTH);
    expect(timelineWidth()).toBe(yearToX(2009) + EDGE);
  });

  it("places every system on a rail, in order", () => {
    const placed = placeSystems();
    expect(placed).toHaveLength(SYSTEMS.length);
    const xs = placed.map((p) => p.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  it("never puts two cards on the same rail in the same year", () => {
    const seen = new Set<string>();
    for (const p of placeSystems()) {
      const key = `${p.rail}:${p.spec.year}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
  });

  it("labels every year from 1984 to 2009", () => {
    const years = axisYears();
    expect(years[0]).toBe(1984);
    expect(years.at(-1)).toBe(2009);
    expect(years).toHaveLength(26);
  });
});

describe("neighbour", () => {
  it("steps through time and wraps at both ends", () => {
    const order = placeSystems().map((p) => p.spec.id);
    expect(neighbour(order[0]!, 1).id).toBe(order[1]);
    expect(neighbour(order[2]!, -1).id).toBe(order[1]);
    const first = placeSystems()[0]!.spec.id;
    const last = placeSystems().at(-1)!.spec.id;
    expect(neighbour(last, 1).id).toBe(first);
    expect(neighbour(first, -1).id).toBe(last);
  });

  it("throws on an unknown id", () => {
    expect(() => neighbour("nope", 1)).toThrow();
  });
});

describe("systemFromSearch", () => {
  it("reads a known system and ignores unknown ones", () => {
    expect(systemFromSearch("?system=windows-98")).toBe("windows-98");
    expect(systemFromSearch("?system=../../etc")).toBe("macos-8.1");
    expect(systemFromSearch("")).toBe("macos-8.1");
  });
});

describe("sourceLabel", () => {
  it("names where each system comes from", () => {
    const labels = new Set(SYSTEMS.map(sourceLabel));
    expect(labels).toEqual(new Set(["Runs on Infinite Mac", "Free software", "Bring your own disk"]));
  });
});
