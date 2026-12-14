import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Snapshot } from "./types";

let cached: Snapshot | null = null;

/** The committed market-data snapshot (refreshed daily by CI). */
export function snapshot(): Snapshot {
  if (!cached) cached = JSON.parse(readFileSync(join(process.cwd(), "data", "snapshot.json"), "utf8")) as Snapshot;
  return cached;
}
