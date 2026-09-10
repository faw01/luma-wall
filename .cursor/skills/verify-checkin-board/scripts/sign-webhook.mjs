#!/usr/bin/env node
import { createHmac } from "node:crypto";

function arg(name) {
  const idx = process.argv.indexOf(name);
  if (idx === -1 || process.argv[idx + 1] === undefined) {
    return undefined;
  }
  return process.argv[idx + 1];
}

const secret = arg("--secret");
const body = arg("--body");
if (!secret || body === undefined) {
  process.stderr.write("usage: sign-webhook.mjs --secret whsec_… --body '<raw json>'\n");
  process.exit(1);
}

const timestamp = arg("--t") ?? String(Math.floor(Date.now() / 1000));
const digest = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
process.stdout.write(`t=${timestamp},v1=${digest}\n`);
