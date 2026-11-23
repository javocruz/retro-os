/**
 * Prefetch on intent (roadmap 9.4): when a visitor lingers on a card, start what its Power on will need.
 * Skipped when the visitor asked to save data or is on a slow connection.
 */
import { INFINITE_MAC_ORIGIN } from "../machines/infinite-mac";
import type { SystemSpec } from "../machines/types";

type Connection = { saveData?: boolean; effectiveType?: string };

export function shouldPrefetch(connection: Connection | undefined): boolean {
  if (!connection) return true;
  if (connection.saveData) return false;
  return !["slow-2g", "2g", "3g"].includes(connection.effectiveType ?? "");
}

/** How long the selection must rest on a card before we prefetch (arrowing past cards costs nothing). */
export const LINGER_MS = 400;

export function prefetchFor(spec: SystemSpec, doc: Document = document): void {
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  if (!shouldPrefetch(connection)) return;
  if (spec.engine.kind === "v86") {
    const engine = spec.engine;
    void import("../machines/v86").then((m) => m.prefetchPc(engine));
  } else if (!doc.querySelector(`link[rel="preconnect"][href="${INFINITE_MAC_ORIGIN}"]`)) {
    const link = doc.createElement("link");
    link.rel = "preconnect";
    link.href = INFINITE_MAC_ORIGIN;
    doc.head.append(link);
  }
}
