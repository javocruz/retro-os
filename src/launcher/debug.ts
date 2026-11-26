/**
 * Debug switches read from the URL: `?debug=perf` shows the boot timeline. The crash-* switches simulate a
 * failure for the error-boundary tests and only exist in test builds (VITE_TEST_HOOKS=1), so a shared link
 * can't break the public site. Flags are read once at startup; the launcher then drops `debug` from the URL.
 */
export type DebugFlag = "perf" | "crash-stage" | "crash-panel" | "freeze" | "short-timeouts";

/**
 * `freeze` stops the first PC emulator behind the UI's back once it is running (for the frozen-guest test) and
 * shortens the watchdog's window; the machine started by Restart then runs normally. `short-timeouts` makes
 * Infinite Mac's boot give-up timers seconds instead of 20 s and 5 min, so "Infinite Mac down" can be tested.
 */
const TEST_ONLY: DebugFlag[] = ["crash-stage", "crash-panel", "freeze", "short-timeouts"];

let freezeSpent = false;
/** True once per page load when `?debug=freeze` is active, so a Restart gets a healthy machine. */
export function takeFreeze(): boolean {
  if (freezeSpent || !debugFlag("freeze")) return false;
  freezeSpent = true;
  return true;
}

export function debugFlags(search: string, testHooks: boolean): Set<DebugFlag> {
  const raw = new URLSearchParams(search).get("debug") ?? "";
  const known: DebugFlag[] = ["perf", ...(testHooks ? TEST_ONLY : [])];
  return new Set(raw.split(",").filter((f): f is DebugFlag => (known as string[]).includes(f)));
}

/** Read when this module loads, which is before the launcher drops `debug` from the address bar. */
const active: Set<DebugFlag> =
  typeof window === "undefined"
    ? new Set()
    : debugFlags(window.location.search, import.meta.env.VITE_TEST_HOOKS === "1");

export function debugFlag(flag: DebugFlag): boolean {
  return active.has(flag);
}
