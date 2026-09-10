import { readFileSync } from "node:fs";
import { emptyBoard } from "@repo/checkin/checkin";
import { get, put } from "@vercel/blob";
import { ledgerSchema } from "../server/hosted-schema";

const CSV_LINE_BREAK_PATTERN = /\r?\n/;
const CSV_HEADER_ROW_PATTERN = /^code$/i;
const CODE_DELIMITER_PATTERN = /[,\s]/;

async function seed() {
  process.loadEnvFile(".env.local");
  const eventId = process.env.LUMA_EVENT_ID;
  if (!eventId) {
    throw new Error("Missing event ID.");
  }
  const path = "production/ledger.json";
  if (await get(path, { access: "private", useCache: false })) {
    throw new Error("Production is already initialized. It was not changed.");
  }
  const csv = readFileSync("data/codes.csv", "utf8");
  const codes = csv
    .split(CSV_LINE_BREAK_PATTERN)
    .map((line) => line.trim())
    .filter((line) => line && !CSV_HEADER_ROW_PATTERN.test(line));
  if (
    codes.length !== new Set(codes).size ||
    codes.some((code) => CODE_DELIMITER_PATTERN.test(code)) ||
    !codes.length
  ) {
    throw new Error("Use a one-column Code CSV with unique values.");
  }
  const connection: unknown = JSON.parse(
    readFileSync("data/luma-oauth.json", "utf8")
  );
  const ledger = ledgerSchema.parse({
    board: emptyBoard({
      capacity: Number(process.env.EVENT_CAPACITY ?? 200),
      unusedCodes: codes,
    }),
    connection,
    eventId,
    lastSyncAt: null,
    nextSyncAt: 0,
    rosterCount: 0,
    syncLease: null,
    version: 1,
  });
  await put("production/source/credits.csv", csv, {
    access: "private",
    addRandomSuffix: false,
    contentType: "text/csv",
  });
  await put(path, JSON.stringify(ledger), {
    access: "private",
    addRandomSuffix: false,
    cacheControlMaxAge: 60,
    contentType: "application/json",
  });
  if (
    !(await get("security/login-window.json", {
      access: "private",
      useCache: false,
    }))
  ) {
    await put(
      "security/login-window.json",
      JSON.stringify({ attempts: 0, start: 0 }),
      {
        access: "private",
        addRandomSuffix: false,
        cacheControlMaxAge: 60,
        contentType: "application/json",
      }
    );
  }
  console.info(
    `Imported ${codes.length} unused codes. No assignments or emails were made.`
  );
}
seed().catch(() => {
  console.error(
    "Import did not complete. Review private storage before retrying; no overwrite is allowed."
  );
  process.exitCode = 1;
});
