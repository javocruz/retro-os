// `make screenshots`: writes docs/screenshots/<screen>-<width>.png. Kept out of `make smoke`
// so running checks never dirties git. Add one entry per main screen.
import { test } from "@playwright/test";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const screens: { name: string; path: string }[] = [
  { name: "launcher", path: "/?system=macos-8.1" },
  { name: "bring-your-own", path: "/?system=windows-98" },
];

for (const width of [390, 1440]) {
  for (const s of screens) {
    test(`${s.name} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(s.path);
      await page.screenshot({ path: `docs/screenshots/${s.name}-${width}.png`, fullPage: true });
    });
  }
}
