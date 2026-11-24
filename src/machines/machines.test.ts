import { describe, expect, it } from "vitest";
import { SYSTEMS, chronological, rail } from "../systems";
import { buildEmbedUrl, integerScale, parseNotification } from "./infinite-mac";
import type { InfiniteMacEngine, V86Engine } from "./types";
import { chooseDisk, v86Options } from "./v86";

const mac: InfiniteMacEngine = {
  kind: "infinite-mac",
  disk: "Mac OS 8.1",
  screen: { width: 800, height: 600 },
  infiniteHd: true,
};

describe("buildEmbedUrl", () => {
  it("targets the embed path with the disk and a clean saved HD", () => {
    const url = new URL(buildEmbedUrl(mac));
    expect(url.origin + url.pathname).toBe("https://infinitemac.org/embed");
    expect(url.searchParams.get("disk")).toBe("Mac OS 8.1");
    expect(url.searchParams.get("infinite_hd")).toBe("true");
    expect(url.searchParams.get("saved_hd")).toBe("false");
  });

  it("never sets screenSize, which would switch the embed out of embed mode", () => {
    expect(new URL(buildEmbedUrl(mac, 2)).searchParams.has("screenSize")).toBe(false);
  });

  it("lets the embed pause itself when it is out of view", () => {
    expect(new URL(buildEmbedUrl(mac)).searchParams.get("auto_pause")).toBe("true");
  });

  it("adds screen_scale only when scaling", () => {
    expect(new URL(buildEmbedUrl(mac, 1)).searchParams.has("screen_scale")).toBe(false);
    expect(new URL(buildEmbedUrl(mac, 2)).searchParams.get("screen_scale")).toBe("2");
  });

  it("passes an explicit machine through", () => {
    const url = new URL(buildEmbedUrl({ ...mac, machine: "Quadra 650" }));
    expect(url.searchParams.get("machine")).toBe("Quadra 650");
  });
});

describe("integerScale", () => {
  it("picks the largest whole-number scale that fits", () => {
    expect(integerScale({ width: 512, height: 342 }, { width: 1100, height: 700 })).toBe(2);
    expect(integerScale({ width: 512, height: 342 }, { width: 1600, height: 1100 })).toBe(3);
  });

  it("never goes below 1, even when the box is too small", () => {
    expect(integerScale({ width: 1024, height: 768 }, { width: 390, height: 600 })).toBe(1);
  });
});

describe("parseNotification", () => {
  it("accepts the embed's notifications", () => {
    expect(parseNotification({ type: "emulator_loaded" })).toEqual({ type: "emulator_loaded" });
    expect(parseNotification({ type: "emulator_error", error: "out of memory" })).toEqual({
      type: "emulator_error",
      error: "out of memory",
    });
  });

  it("ignores anything else", () => {
    expect(parseNotification(null)).toBeUndefined();
    expect(parseNotification("emulator_loaded")).toBeUndefined();
    expect(parseNotification({ type: "something_else" })).toBeUndefined();
  });

  it("fills in a message when an error has none", () => {
    expect(parseNotification({ type: "emulator_error" })).toEqual({
      type: "emulator_error",
      error: "Unknown emulator error",
    });
  });
});

const pc: V86Engine = { kind: "v86", memoryMb: 64, vgaMemoryMb: 8, drive: "hda", acpi: false };

describe("v86Options", () => {
  it("converts megabytes and puts the disk in the right drive", () => {
    const opts = v86Options(pc, { url: "/x.img" }, { wasm_path: "/v86.wasm" });
    expect(opts.memory_size).toBe(64 * 1024 * 1024);
    expect(opts.vga_memory_size).toBe(8 * 1024 * 1024);
    expect(opts.hda).toEqual({ url: "/x.img" });
    expect(opts.fda).toBeUndefined();
    expect(opts.bios).toEqual({ url: "/emulators/v86/seabios.bin" });
  });
});

describe("v86Options for a CD image", () => {
  it("puts it in the cdrom drive and boots from the CD first", () => {
    const iso = { buffer: new ArrayBuffer(4) };
    const opts = v86Options(pc, iso, { wasm_path: "/v86.wasm" }, "cdrom");
    expect(opts.cdrom).toBe(iso);
    expect(opts.hda).toBeUndefined();
    expect(opts.boot_order).toBe(0x123);
  });

  it("leaves the boot order alone for hard disks", () => {
    const opts = v86Options(pc, { url: "/x.img" }, { wasm_path: "/v86.wasm" }, "hdd");
    expect(opts.cdrom).toBeUndefined();
    expect(opts.boot_order).toBeUndefined();
  });
});

describe("chooseDisk", () => {
  it("prefers the visitor's own image", () => {
    const file = new File([new Uint8Array(4)], "win98.img");
    const disk = chooseDisk({ ...pc, image: { url: "/free.img", size: 4 } }, file);
    expect(disk && "buffer" in disk && disk.buffer).toBe(file);
  });

  it("falls back to the hosted image, and to nothing for bring-your-own systems", () => {
    expect(chooseDisk({ ...pc, image: { url: "/free.img", size: 4 } }, undefined)).toEqual({
      url: "/free.img",
      async: false,
    });
    expect(chooseDisk(pc, undefined)).toBeUndefined();
  });
});

describe("SYSTEMS", () => {
  it("has unique ids", () => {
    expect(new Set(SYSTEMS.map((s) => s.id)).size).toBe(SYSTEMS.length);
  });

  it("stays inside the era (1984-2009)", () => {
    for (const s of SYSTEMS) expect(s.year, s.id).toBeGreaterThanOrEqual(1984);
    for (const s of SYSTEMS) expect(s.year, s.id).toBeLessThanOrEqual(2009);
  });

  it("hosts images only for freely licensed systems", () => {
    for (const s of SYSTEMS) {
      const hostsImage = s.engine.kind === "v86" && s.engine.image !== undefined;
      expect(hostsImage, s.id).toBe(s.distribution === "hosted-free");
    }
  });

  it("never hosts a Windows image", () => {
    for (const s of SYSTEMS.filter((s) => s.family === "windows")) {
      expect(s.distribution, s.id).toBe("bring-your-own");
    }
  });

  it("gives every bring-your-own system a hint", () => {
    for (const s of SYSTEMS.filter((s) => s.distribution === "bring-your-own")) {
      expect(s.byoHint, s.id).toBeTruthy();
    }
  });

  it("sorts by year and splits into two rails", () => {
    const years = chronological().map((s) => s.year);
    expect(years).toEqual([...years].sort((a, b) => a - b));
    expect(rail(SYSTEMS.find((s) => s.id === "nextstep-3.3")!)).toBe("apple");
    expect(rail(SYSTEMS.find((s) => s.id === "freedos")!)).toBe("pc");
  });
});

describe("tryThis", () => {
  it("gives every system three distinct, non-empty things to try", () => {
    for (const s of SYSTEMS) {
      expect(new Set(s.tryThis).size, s.id).toBe(3);
      for (const t of s.tryThis) expect(t.trim().length, s.id).toBeGreaterThan(10);
    }
  });
});
