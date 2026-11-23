// Browser smoke test: one test.step per SPEC demo-flow step, named "N ...".
// Tests use reduced motion so axe doesn't measure contrast mid-animation.
import { test } from "@playwright/test";
import { expectNoHorizontalScroll, expectNoSeriousA11y, watchProblems } from "./helpers";

test.use({ contextOptions: { reducedMotion: "reduce" } });

test("demo flow", async ({ page }) => {
  const { assertClean } = watchProblems(page);

  await test.step("1 open the app", async () => {
    await page.goto("/");
    await expectNoSeriousA11y(page, "home");
  });

  // await test.step("2 <action from SPEC step 2>", async () => { ... });

  assertClean();
});

test("phone layout", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expectNoHorizontalScroll(page);
  await expectNoSeriousA11y(page, "home 390px");
});

// Edge cases judges try (fill these in instead of writing throwaway scripts outside the repo):
test.fixme("edge cases: undo, empty states, failure paths", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  await page.goto("/");
  // delete or complete something, then Undo restores it
  // every list's empty state is designed and has a next action
  // a failing action (copy, save, network) shows a recoverable error
  assertClean();
});
