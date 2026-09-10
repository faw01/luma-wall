#!/usr/bin/env node
// Print who received which Grok Bot credit code, as CSV, from the local ledger.
// Usage: node scripts/credits-export.mjs [path/to/board.json]
import { readFileSync } from "node:fs";

const file = process.argv[2] ?? process.env.BOARD_DATA_FILE ?? "data/board.json";
const board = JSON.parse(readFileSync(file, "utf8"));
const byEmail = board.creditByEmail ?? {};
const emails = board.creditEmails ?? {};

function cell(value) {
  const text = String(value ?? "").replaceAll('"', '""');
  return '"' + text + '"';
}

process.stdout.write("email,first_name,code,email_status,sent_at\n");
for (const entry of board.checkIns ?? []) {
  const key = String(entry.email ?? "").trim().toLowerCase();
  const code = byEmail[key];
  if (!code) continue;
  const mail = emails[key];
  const at = mail?.at ? new Date(mail.at).toISOString() : "";
  const row = [key, entry.firstName, code, mail?.status ?? "skipped", at].map(cell).join(",");
  process.stdout.write(row + "\n");
}
process.stdout.write("# unused codes left: " + (board.unusedCodes ?? []).length + "\n");
