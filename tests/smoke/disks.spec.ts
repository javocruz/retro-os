// Roadmap 10.2: the picker looks inside a chosen file (VDI, raw without a boot record, ISO) before using it.
// Every file is generated in the test; nothing proprietary is involved.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11y, watchProblems } from "./helpers";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const MB = 1024 * 1024;
const SECTOR = 2048;

const pick = (page: Page, name: string, buffer: Buffer) =>
  page.getByLabel("Choose disk image…").setInputFiles({ name, mimeType: "application/octet-stream", buffer });

/**
 * A minimal El Torito CD: the volume descriptors, a boot catalog and one floppy image (1.44 MB, floppy
 * emulation) as the boot image. With no image the CD still has a valid ISO 9660 marker but nothing to boot.
 */
function buildIso(bootImage?: Buffer): Buffer {
  const bootSectors = bootImage ? Math.ceil(bootImage.length / SECTOR) : 0;
  const total = 20 + Math.max(bootSectors, 1) + 1;
  const iso = Buffer.alloc(total * SECTOR);
  const descriptor = (sector: number, type: number) => {
    const at = sector * SECTOR;
    iso[at] = type;
    iso.write("CD001", at + 1, "ascii");
    iso[at + 6] = 1;
    return at;
  };
  const both32 = (at: number, v: number) => {
    iso.writeUInt32LE(v, at);
    iso.writeUInt32BE(v, at + 4);
  };
  const pvd = descriptor(16, 1);
  iso.write("TESTOS".padEnd(32), pvd + 40, "ascii");
  both32(pvd + 80, total);
  iso.writeUInt16LE(1, pvd + 120);
  iso.writeUInt16BE(1, pvd + 122);
  iso.writeUInt16LE(SECTOR, pvd + 128);
  iso.writeUInt16BE(SECTOR, pvd + 130);
  iso[pvd + 156] = 34; // root directory record: just its length, an empty directory
  if (!bootImage) return iso;

  const boot = descriptor(17, 0);
  iso.write("EL TORITO SPECIFICATION", boot + 7, "ascii");
  iso.writeUInt32LE(19, boot + 0x47);
  descriptor(18, 255);

  const cat = 19 * SECTOR;
  iso[cat] = 1; // validation entry, x86
  iso[cat + 30] = 0x55;
  iso[cat + 31] = 0xaa;
  let sum = 0;
  for (let i = 0; i < 32; i += 2) sum += iso.readUInt16LE(cat + i);
  iso.writeUInt16LE((0x10000 - (sum & 0xffff)) & 0xffff, cat + 28);
  iso[cat + 32] = 0x88; // bootable
  iso[cat + 33] = 2; // 1.44 MB floppy emulation
  iso.writeUInt16LE(1, cat + 38); // sectors to load
  iso.writeUInt32LE(20, cat + 40); // where the boot image starts
  bootImage.copy(iso, 20 * SECTOR);
  return iso;
}

test("a VirtualBox disk is refused with the command that converts it", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  await page.goto("/?system=windows-98");
  const vdi = Buffer.alloc(2 * MB);
  vdi.write("<<< Oracle VM VirtualBox Disk Image >>>\n", 0, "ascii");
  vdi.writeUInt32LE(0xbeda107f, 0x40);
  await pick(page, "win98.vdi", vdi);

  const alert = page.getByRole("alert");
  await expect(alert).toContainText("VirtualBox VDI");
  await expect(alert).toContainText("qemu-img convert -O raw win98.vdi disk.img");
  await expect(alert).toContainText("VBoxManage clonemedium disk win98.vdi disk.img --format RAW");
  await expect(page.getByRole("button", { name: "Power on" })).toBeDisabled();
  await expectNoSeriousA11y(page, "picker, converted format refused");
  await assertClean();
});

test("a raw disk without a boot record is accepted with a visible warning", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  await page.goto("/?system=windows-98");
  await pick(page, "blank.img", Buffer.alloc(4 * MB));

  await expect(page.locator(".byo-ready")).toContainText("Using blank.img");
  const warning = page.getByTestId("byo-warning");
  await expect(warning).toBeVisible();
  await expect(warning).toContainText("no boot record");
  await expect(warning).toContainText("check you picked the system disk");
  await expect(page.getByRole("button", { name: "Power on" })).toBeEnabled();
  await expectNoSeriousA11y(page, "picker, warning shown");
  await assertClean();
});

test("a raw disk with a boot record shows no warning", async ({ page }) => {
  await page.goto("/?system=windows-98");
  const disk = Buffer.alloc(4 * MB);
  disk.writeUInt16LE(0xaa55, 510);
  await pick(page, "boot.img", disk);
  await expect(page.locator(".byo-ready")).toContainText("Using boot.img");
  await expect(page.getByTestId("byo-warning")).toHaveCount(0);
});

test("an ISO starts as a CD-ROM and boots from it", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  await page.goto("/?system=windows-98");
  // The free KolibriOS floppy, wrapped as an El Torito boot image: if v86 gets the CD in its cdrom drive and
  // boots from it, the BIOS loads KolibriOS and the screen switches to a graphics mode.
  const kolibri = readFileSync("public/free-images/kolibri.img");
  await pick(page, "boot.iso", buildIso(kolibri));

  await expect(page.locator(".byo-ready")).toContainText("CD image");
  await expect(page.getByTestId("byo-warning")).toHaveCount(0);
  await expectNoSeriousA11y(page, "picker, CD image ready");
  await page.getByRole("button", { name: "Power on" }).click();
  await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 30_000 });
  await expect(page.locator(".v86-screen canvas")).toBeVisible({ timeout: 45_000 });
  await assertClean();
});

test("an ISO with nothing to boot ends in the BIOS's own message, not an app error", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  await page.goto("/?system=windows-98");
  await pick(page, "data.iso", buildIso());
  await expect(page.locator(".byo-ready")).toContainText("CD image");
  await page.getByRole("button", { name: "Power on" }).click();
  await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 30_000 });
  await expect(page.locator(".v86-text")).toContainText(/Booting from DVD\/CD/, { timeout: 30_000 });
  await assertClean();
});
