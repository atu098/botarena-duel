// Duel log export / import: a full duel as JSON, hash-checked on import.
import { hashString } from "./duel-engine.js";

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.format !== "botarena-duel/1") throw new Error("not a botarena-duel/1 log");
  if (!Array.isArray(log.legs) || log.legs.length !== 2) throw new Error("log must hold two legs");
  const expect = hashString(JSON.stringify({ ...log, hash: undefined }));
  if (expect !== log.hash) throw new Error(`hash mismatch: log says ${log.hash}, recomputed ${expect}`);
  return log;
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `botarena-seed-${log.seed}-${log.botA}-vs-${log.botB}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
