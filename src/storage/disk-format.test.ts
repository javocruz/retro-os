import { describe, expect, it } from "vitest";
import { inspectDisk, inspectFile, HEAD_BYTES, TAIL_BYTES } from "./disk-format";
import { ImageStore } from "./image-store";
import { memoryDir } from "./memory-dir.test-helper";

const MB = 1024 * 1024;
const text = (buf: Uint8Array, at: number, s: string) =>
  buf.set(
    [...s].map((c) => c.charCodeAt(0)),
    at,
  );

/** A whole synthetic file, from which the head and tail slices are cut the way inspectFile cuts them. */
function inspect(file: Uint8Array, name: string, size = file.length) {
  return inspectDisk(file.subarray(0, HEAD_BYTES), file.subarray(Math.max(0, file.length - TAIL_BYTES)), {
    name,
    size,
  });
}

const raw = (size: number, bootable: boolean) => {
  const b = new Uint8Array(size);
  if (bootable) b.set([0x55, 0xaa], 510);
  return b;
};
const iso = (size: number, marker = true) => {
  const b = new Uint8Array(size);
  if (marker) text(b, 0x8001, "CD001");
  return b;
};
/** VHD footer: cookie at 0, disk type (big-endian) at 0x3C. */
const vhdFooter = (type: number) => {
  const f = new Uint8Array(512);
  text(f, 0, "conectix");
  new DataView(f.buffer).setUint32(0x3c, type, false);
  return f;
};
const fixedVhd = (bootable = true) => {
  const disk = raw(2 * MB, bootable);
  const out = new Uint8Array(disk.length + 512);
  out.set(disk);
  out.set(vhdFooter(2), disk.length);
  return out;
};
const dynamicVhd = (type: number) => {
  const out = new Uint8Array(MB);
  out.set(vhdFooter(type), 0);
  out.set(vhdFooter(type), out.length - 512);
  return out;
};

describe("inspectDisk: raw images", () => {
  it("accepts a raw disk with a boot signature", () => {
    expect(inspect(raw(2 * MB, true), "disk.img")).toEqual({
      format: "raw",
      media: "hdd",
      verdict: { level: "ok" },
    });
  });

  it("warns, without blocking, when there is no boot signature", () => {
    const r = inspect(raw(2 * MB, false), "disk.img");
    expect(r.format).toBe("raw");
    expect(r.verdict).toMatchObject({ level: "warning" });
    expect((r.verdict as { message: string }).message).toContain("no boot record");
  });

  it("still applies the size rules", () => {
    expect(inspect(raw(4096, true), "disk.img").verdict.level).toBe("blocked");
    expect(inspect(new Uint8Array(0), "disk.img").verdict.level).toBe("blocked");
  });

  it("blocks a .iso without the CD001 marker instead of booting it as a disk", () => {
    const r = inspect(iso(64 * 1024, false), "install.iso");
    expect(r.verdict).toMatchObject({ level: "blocked" });
    const { message } = r.verdict as { message: string };
    expect(message).toContain("isn't an ISO 9660 CD image");
    expect(message).toContain("UDF");
    expect(message).not.toContain("damaged");
  });
});

describe("inspectDisk: ISO 9660", () => {
  it("boots an ISO as a CD", () => {
    expect(inspect(iso(64 * 1024), "install.iso")).toEqual({
      format: "iso",
      media: "cdrom",
      verdict: { level: "ok" },
    });
  });

  it("accepts a small ISO that just holds the descriptors, and refuses one cut before them", () => {
    expect(inspect(iso(0x8800), "tiny.iso").verdict.level).toBe("ok"); // 17 sectors
    expect(inspect(iso(0x8000, false), "short.iso").verdict.level).toBe("blocked"); // no room for the marker
  });

  it("treats a hybrid ISO (with a boot signature too) as a CD", () => {
    const b = iso(64 * 1024);
    b.set([0x55, 0xaa], 510);
    expect(inspect(b, "hybrid.iso").media).toBe("cdrom");
  });

  it("warns, and still boots it as a CD, when the size is a multiple of 512 but not 2048", () => {
    const r = inspect(iso(64 * 1024 + 512), "padded.iso");
    expect(r.verdict.level).toBe("warning");
    expect(r.media).toBe("cdrom");
  });

  it("rejects an ISO that cuts a 512-byte sector", () => {
    expect(inspect(iso(64 * 1024 + 100), "odd.iso").verdict.level).toBe("blocked");
  });

  it("copes with a file shorter than the marker's offset", () => {
    expect(inspect(new Uint8Array(1000), "short.bin").format).toBe("raw");
  });
});

describe("inspectDisk: VHD", () => {
  it("accepts a fixed VHD as it is", () => {
    expect(inspect(fixedVhd(), "disk.vhd")).toEqual({
      format: "vhd-fixed",
      media: "hdd",
      verdict: { level: "ok" },
    });
  });

  it("warns for a fixed VHD without a boot signature", () => {
    expect(inspect(fixedVhd(false), "disk.vhd").verdict.level).toBe("warning");
  });

  it("blocks dynamic and differencing VHDs with the conversion command", () => {
    for (const [type, format] of [
      [3, "vhd-dynamic"],
      [4, "vhd-differencing"],
    ] as const) {
      const r = inspect(dynamicVhd(type), "disk.vhd");
      expect(r.format).toBe(format);
      expect(r.verdict).toMatchObject({ level: "blocked" });
      expect((r.verdict as { message: string }).message).toContain(
        "qemu-img convert -O raw disk.vhd disk.img",
      );
    }
  });

  it("recognises a dynamic VHD from the copy at offset 0 when the tail is missing", () => {
    const b = new Uint8Array(MB);
    b.set(vhdFooter(3), 0);
    expect(inspect(b, "disk.vhd").format).toBe("vhd-dynamic");
  });
});

describe("inspectDisk: other containers", () => {
  const blocked = (b: Uint8Array, name: string) => {
    const r = inspect(b, name);
    expect(r.verdict.level).toBe("blocked");
    return { r, message: (r.verdict as { message: string }).message };
  };

  it("blocks VDI with both conversion commands", () => {
    const b = new Uint8Array(MB);
    text(b, 0, "<<< Oracle VM VirtualBox Disk Image >>>\n");
    new DataView(b.buffer).setUint32(0x40, 0xbeda107f, true);
    const { r, message } = blocked(b, "win.vdi");
    expect(r.format).toBe("vdi");
    expect(message).toContain("VDI");
    expect(message).toContain("qemu-img convert -O raw win.vdi disk.img");
    expect(message).toContain("VBoxManage clonemedium disk win.vdi disk.img --format RAW");
  });

  it("blocks VMDK, both sparse and descriptor forms", () => {
    const sparse = new Uint8Array(MB);
    text(sparse, 0, "KDMV");
    expect(blocked(sparse, "a.vmdk").r.format).toBe("vmdk");
    const desc = new Uint8Array(1024);
    text(desc, 0, "# Disk DescriptorFile\nversion=1");
    const { r, message } = blocked(desc, "a.vmdk");
    expect(r.format).toBe("vmdk");
    expect(message).toContain("qemu-img convert -O raw a.vmdk disk.img");
    expect(message).not.toContain("VBoxManage");
  });

  it("blocks QCOW and QCOW2", () => {
    const b = new Uint8Array(MB);
    b.set([0x51, 0x46, 0x49, 0xfb], 0);
    expect(blocked(b, "a.qcow2").r.format).toBe("qcow");
  });

  it("names the container even when the file is tiny or oddly sized", () => {
    const b = new Uint8Array(70);
    text(b, 0, "KDMV");
    expect(inspect(b, "a.vmdk").format).toBe("vmdk");
  });

  it("does not mistake a boot sector that merely mentions a format for it", () => {
    const b = raw(2 * MB, true);
    text(b, 3, "conectix"); // not at offset 0
    expect(inspect(b, "disk.img").format).toBe("raw");
  });
});

describe("inspectFile", () => {
  it("reads only the head and tail slices", async () => {
    const real = new File([iso(256 * 1024)], "big.iso");
    const slices: [number, number | undefined][] = [];
    const spy = {
      name: real.name,
      size: real.size,
      slice: (a: number, b?: number) => {
        slices.push([a, b]);
        return real.slice(a, b);
      },
    } as unknown as File;
    const r = await inspectFile(spy);
    expect(r.format).toBe("iso");
    expect(slices).toEqual([
      [0, HEAD_BYTES],
      [real.size - TAIL_BYTES, undefined],
    ]);
  });

  it("handles a file shorter than both slices", async () => {
    expect((await inspectFile(new File([raw(512, true)], "tiny.img"))).verdict.level).toBe("blocked");
  });
});

describe("ImageStore media", () => {
  it("remembers that an image is a CD", async () => {
    const { dir } = memoryDir();
    const store = new ImageStore(async () => dir);
    const meta = await store.save("windows-98", new File([iso(64 * 1024)], "install.iso"), "cdrom");
    expect(meta.media).toBe("cdrom");
    expect((await store.get("windows-98"))?.meta.media).toBe("cdrom");
  });
});
