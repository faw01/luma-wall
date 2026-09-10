import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { put, get, del } from "@vercel/blob";
import { emptyBoard } from "../src/domain/checkin";
import { ingestWebhook } from "../src/domain/ingest";
import { boardSchema } from "../src/server/hostedSchema";
import { readJson, updateJson } from "../src/server/blobJson";

async function verify() {
  process.loadEnvFile(".env.local");
  const path = `verification/${randomUUID()}.json`;
  const original = emptyBoard({ unusedCodes: Array.from({ length: 300 }, (_, i) => `TEST-${i}-not-a-real-credit-0123456789`) });
  const created = await put(path, JSON.stringify(original), { access: "private", addRandomSuffix: false, contentType: "application/json" });
  try {
    const publicResponse = await fetch(created.url);
    assert.notEqual(publicResponse.status, 200, "Private blob must reject unauthenticated reads");
    const apply = (i: number) => updateJson(path, boardSchema, (value) => {
      const next = ingestWebhook(value, { type: "guest.updated", data: { id: `test-${i}`, user_name: `Test ${i}`, user_email: `test-${i}@example.com`, event_tickets: [{ checked_in_at: "2026-09-11T10:00:00Z" }] } });
      return { value: next.state, result: next.effect.kind, changed: next.effect.kind === "checkedIn" };
    });
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => apply(i % 6)));
    const { value } = await readJson(path, boardSchema);
    assert.equal(value.checkIns.length, 6);
    assert.equal(results.filter((result) => result === "checkedIn").length, 6);
    assert.equal(Object.keys(value.creditByEmail).length, 6);
    assert.equal(new Set(Object.values(value.creditByEmail)).size, 6);
    assert.equal(value.unusedCodes.length, 294);
    const fresh = await get(path, { access: "private", useCache: false });
    assert.ok(fresh && fresh.statusCode === 200);
    console.info("PASS: private access blocked; 12 simultaneous deliveries produced 6 arrivals and 6 unique credits; fresh reads saw the final commit.");
  } finally { await del(path); }
}
verify().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Blob verification failed"); process.exitCode = 1; });
