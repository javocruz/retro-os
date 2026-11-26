/**
 * Look inside a picked file before copying it: what kind of disk is it, and will it boot here? v86 reads raw
 * sector images and ISO 9660 CDs, so every other container format gets a plain explanation and the exact
 * command that converts it. Only a few slices of the file are read, never the whole thing.
 */

import { checkImage } from "./image-store";

export type DiskFormat =
  "raw" | "iso" | "vhd-fixed" | "vhd-dynamic" | "vhd-differencing" | "vdi" | "vmdk" | "qcow";

export type DiskMedia = "hdd" | "cdrom";

export type DiskInspection = {
  format: DiskFormat;
  /** Which drive the guest gets it in. */
  media: DiskMedia;
  /** `ok`: use it. `warning`: usable, but tell the visitor. `blocked`: refuse, with a reason. */
  verdict: { level: "ok" } | { level: "warning" | "blocked"; message: string };
};

/** ISO 9660 puts "CD001" in the primary volume descriptor, after 16 sectors of 2048 bytes. */
const ISO_MARKER_AT = 0x8001;
/** Enough to see the ISO marker (0x8006); the tail only has to hold a 512-byte VHD footer. */
export const HEAD_BYTES = 64 * 1024;
export const TAIL_BYTES = 512;

const VHD_COOKIE = "conectix";
const VHD_TYPE_AT = 0x3c;
const VDI_SIGNATURE_AT = 0x40;
const VDI_SIGNATURE = 0xbeda107f;

const ascii = (bytes: Uint8Array, at: number, text: string) =>
  bytes.length >= at + text.length && [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));

const u32be = (b: Uint8Array, at: number) =>
  new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(at, false);
const u32le = (b: Uint8Array, at: number) =>
  new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(at, true);

function vhdFormat(head: Uint8Array, tail: Uint8Array): DiskFormat | undefined {
  // A dynamic or differencing VHD repeats the footer at offset 0; a fixed one only has it at the end.
  const footer = ascii(tail, 0, VHD_COOKIE) ? tail : ascii(head, 0, VHD_COOKIE) ? head : undefined;
  if (!footer) return undefined;
  if (footer.length < VHD_TYPE_AT + 4) return "vhd-dynamic";
  const type = u32be(footer, VHD_TYPE_AT);
  return type === 2 ? "vhd-fixed" : type === 4 ? "vhd-differencing" : "vhd-dynamic";
}

export function detectFormat(head: Uint8Array, tail: Uint8Array): DiskFormat {
  if (ascii(head, 0, "QFI\xfb")) return "qcow";
  if (ascii(head, 0, "KDMV") || ascii(head, 0, "# Disk DescriptorFile")) return "vmdk";
  if (head.length >= VDI_SIGNATURE_AT + 4 && u32le(head, VDI_SIGNATURE_AT) === VDI_SIGNATURE) return "vdi";
  const vhd = vhdFormat(head, tail);
  if (vhd) return vhd;
  // Before "raw": a hybrid ISO also carries a boot signature.
  if (ascii(head, ISO_MARKER_AT, "CD001")) return "iso";
  return "raw";
}

const NAMES: Record<Exclude<DiskFormat, "raw" | "iso" | "vhd-fixed">, string> = {
  "vhd-dynamic": "a dynamic VHD",
  "vhd-differencing": "a differencing VHD",
  vdi: "a VirtualBox VDI",
  vmdk: "a VMware VMDK",
  qcow: "a QEMU QCOW",
};

const convertMessage = (format: keyof typeof NAMES, fileName: string) => {
  const qemu = `qemu-img convert -O raw ${fileName} disk.img`;
  const vbox = format === "vdi" ? ` or VBoxManage clonemedium disk ${fileName} disk.img --format RAW` : "";
  return `This is ${NAMES[format]} disk, which can't be booted as it is. Convert it to a raw image with ${qemu}${vbox}, then pick disk.img.`;
};

const hasBootSignature = (head: Uint8Array) => head.length >= 512 && head[510] === 0x55 && head[511] === 0xaa;

const NO_BOOT_RECORD =
  "This doesn't look like a bootable disk (no boot record). It may still work; if it doesn't start, check you picked the system disk.";

/**
 * Decide what a picked file is and whether to accept it. Pure: `head` is the file's first bytes (64 KiB, or the
 * whole file when shorter) and `tail` its last 512 (or the whole file when shorter).
 */
export function inspectDisk(
  head: Uint8Array,
  tail: Uint8Array,
  file: { name: string; size: number },
): DiskInspection {
  const format = detectFormat(head, tail);
  const result = (verdict: DiskInspection["verdict"], media: DiskMedia = "hdd"): DiskInspection => ({
    format,
    media,
    verdict,
  });

  if (format !== "raw" && format !== "iso" && format !== "vhd-fixed") {
    return result({ level: "blocked", message: convertMessage(format, file.name) });
  }

  // A .iso without the CD001 marker isn't an ISO 9660 image (UDF-only and HFS discs, or the wrong file); booting
  // it as a disk would hang.
  if (format === "raw" && file.size > 0 && /\.iso$/i.test(file.name)) {
    return result({
      level: "blocked",
      message:
        "This file is named .iso but isn't an ISO 9660 CD image. Discs that are UDF-only or Mac HFS-only aren't supported; pick an ISO 9660 image, or a hard disk image instead.",
    });
  }
  const sizeCheck = checkImage(file, format);
  if (!sizeCheck.ok) return result({ level: "blocked", message: sizeCheck.reason });

  if (format === "iso") {
    return result(
      sizeCheck.warning ? { level: "warning", message: sizeCheck.warning } : { level: "ok" },
      "cdrom",
    );
  }
  // A fixed VHD is the raw disk followed by one 512-byte footer. v86 reads sectors from the start of the file, so
  // the guest sees the disk exactly as written plus one extra trailing sector it never touches.
  return hasBootSignature(head)
    ? result({ level: "ok" })
    : result({ level: "warning", message: NO_BOOT_RECORD });
}

/** Read only the slices `inspectDisk` needs, then inspect. */
export async function inspectFile(file: File): Promise<DiskInspection> {
  const [head, tail] = await Promise.all([
    file.slice(0, HEAD_BYTES).arrayBuffer(),
    file.slice(Math.max(0, file.size - TAIL_BYTES)).arrayBuffer(),
  ]);
  return inspectDisk(new Uint8Array(head), new Uint8Array(tail), file);
}
