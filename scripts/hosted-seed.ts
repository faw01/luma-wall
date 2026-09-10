import { readFileSync } from "node:fs";
import { get, put } from "@vercel/blob";
import { emptyBoard } from "../src/domain/checkin";
import { ledgerSchema } from "../src/server/hostedSchema";

async function seed() {
  process.loadEnvFile(".env.local");
  const eventId = process.env.LUMA_EVENT_ID;
  if (!eventId) throw new Error("Missing event ID.");
  const path = "production/ledger.json";
  if (await get(path, { access: "private", useCache: false })) throw new Error("Production is already initialized. It was not changed.");
  const csv = readFileSync("data/codes.csv", "utf8");
  const codes = csv.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !/^code$/i.test(line));
  if (codes.length !== new Set(codes).size || codes.some((code) => /[,\s]/.test(code)) || !codes.length) throw new Error("Use a one-column Code CSV with unique values.");
  const connection: unknown = JSON.parse(readFileSync("data/luma-oauth.json", "utf8"));
  const ledger = ledgerSchema.parse({
    version: 1, eventId, board: emptyBoard({ capacity: Number(process.env.EVENT_CAPACITY ?? 200), unusedCodes: codes }),
    nextSyncAt: 0, lastSyncAt: null, rosterCount: 0, syncLease: null, connection,
  });
  await put("production/source/credits.csv", csv, { access: "private", addRandomSuffix: false, contentType: "text/csv" });
  await put(path, JSON.stringify(ledger), { access: "private", addRandomSuffix: false, contentType: "application/json", cacheControlMaxAge: 60 });
  if (!(await get("security/login-window.json", { access: "private", useCache: false }))) await put("security/login-window.json", JSON.stringify({ start: 0, attempts: 0 }), { access: "private", addRandomSuffix: false, contentType: "application/json", cacheControlMaxAge: 60 });
  console.info(`Imported ${codes.length} unused codes. No assignments or emails were made.`);
}
seed().catch(() => { console.error("Import did not complete. Review private storage before retrying; no overwrite is allowed."); process.exitCode = 1; });
