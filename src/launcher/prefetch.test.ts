import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INFINITE_MAC_ORIGIN } from "../machines/infinite-mac";
import type { SystemSpec } from "../machines/types";
import { prefetchFor, shouldPrefetch } from "./prefetch";

describe("shouldPrefetch", () => {
  it("prefetches on fast or unknown connections", () => {
    expect(shouldPrefetch(undefined)).toBe(true);
    expect(shouldPrefetch({ effectiveType: "4g" })).toBe(true);
    expect(shouldPrefetch({})).toBe(true);
  });

  it("respects Save-Data and slow connections", () => {
    expect(shouldPrefetch({ saveData: true, effectiveType: "4g" })).toBe(false);
    expect(shouldPrefetch({ effectiveType: "3g" })).toBe(false);
    expect(shouldPrefetch({ effectiveType: "2g" })).toBe(false);
  });
});

const prefetchPc = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("../machines/v86", () => ({ prefetchPc }));

function fakeDocument() {
  const head: { rel: string; href: string }[] = [];
  return {
    head: { append: (link: { rel: string; href: string }) => void head.push(link) },
    createElement: () => ({ rel: "", href: "" }),
    querySelector: (selector: string) => head.find((l) => selector.includes(`"${l.href}"`)) ?? null,
    links: head,
  };
}

const pc = { engine: { kind: "v86" } } as unknown as SystemSpec;
const mac = { engine: { kind: "infinite-mac" } } as unknown as SystemSpec;

describe("prefetchFor", () => {
  beforeEach(() => prefetchPc.mockClear());
  afterEach(() => vi.unstubAllGlobals());

  it("starts the PC download for a v86 system", () => {
    vi.stubGlobal("navigator", {});
    const doc = fakeDocument();
    prefetchFor(pc, doc as unknown as Document);
    expect(prefetchPc).toHaveBeenCalledWith(pc.engine);
    expect(doc.links).toEqual([]);
  });

  it("preconnects to Infinite Mac once for a Mac", () => {
    vi.stubGlobal("navigator", {});
    const doc = fakeDocument();
    prefetchFor(mac, doc as unknown as Document);
    prefetchFor(mac, doc as unknown as Document);
    expect(doc.links).toEqual([{ rel: "preconnect", href: INFINITE_MAC_ORIGIN }]);
    expect(prefetchPc).not.toHaveBeenCalled();
  });

  it("does nothing on a slow connection", () => {
    vi.stubGlobal("navigator", { connection: { effectiveType: "2g" } });
    const doc = fakeDocument();
    prefetchFor(pc, doc as unknown as Document);
    prefetchFor(mac, doc as unknown as Document);
    expect(prefetchPc).not.toHaveBeenCalled();
    expect(doc.links).toEqual([]);
  });
});
