import { debugFlag } from "../launcher/debug";
import { InfiniteMacMachine } from "./infinite-mac";
import type { Machine, SystemSpec } from "./types";
import { V86Machine } from "./v86";

/** Pick the adapter for a system. The launcher only ever talks to the `Machine` interface. */
export function createMachine(spec: SystemSpec): Machine {
  switch (spec.engine.kind) {
    case "infinite-mac":
      return new InfiniteMacMachine(
        spec,
        debugFlag("short-timeouts")
          ? { softTimeoutMs: 1500, hardTimeoutMs: 10_000, probeTimeoutMs: 2000 }
          : {},
      );
    case "v86":
      return new V86Machine(spec);
  }
}

export type { Machine, SystemSpec } from "./types";
