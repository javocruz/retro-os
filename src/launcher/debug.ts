/**
 * Debug switches read from the URL: `?debug=perf,crash-stage`. They only add diagnostics or simulate a
 * failure for tests; none of them changes what a machine does.
 */
export type DebugFlag = "perf" | "crash-stage";

export function debugFlags(search: string): Set<DebugFlag> {
  const raw = new URLSearchParams(search).get("debug") ?? "";
  const known: DebugFlag[] = ["perf", "crash-stage"];
  return new Set(raw.split(",").filter((f): f is DebugFlag => (known as string[]).includes(f)));
}

export function debugFlag(flag: DebugFlag): boolean {
  return typeof window !== "undefined" && debugFlags(window.location.search).has(flag);
}
