import "server-only";
import { get, put, BlobPreconditionFailedError } from "@vercel/blob";
import { setTimeout as delay } from "node:timers/promises";
import type { z } from "zod";

export async function readJson<T>(path: string, schema: z.ZodType<T>) {
  const blob = await get(path, { access: "private", useCache: false, headers: { "Accept-Encoding": "identity" } });
  if (!blob || blob.statusCode !== 200) throw new Error("Private event storage is not initialized.");
  if (blob.blob.etag.startsWith("W/")) throw new Error("Storage returned a weak version tag.");
  return { value: schema.parse(await new Response(blob.stream).json()), etag: blob.blob.etag };
}

export async function updateJson<T, R>(path: string, schema: z.ZodType<T>, change: (value: T) => { value: T; result: R; changed: boolean }): Promise<R> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const current = await readJson(path, schema);
    const next = change(current.value);
    if (!next.changed) return next.result;
    const value = schema.parse(next.value);
    try {
      await put(path, JSON.stringify(value), {
        access: "private", addRandomSuffix: false, allowOverwrite: true,
        ifMatch: current.etag, contentType: "application/json", cacheControlMaxAge: 60,
      });
      return next.result;
    } catch (error) {
      if (!(error instanceof BlobPreconditionFailedError)) throw error;
      await delay(25 + Math.random() * Math.min(400, 30 * 2 ** attempt));
    }
  }
  throw new Error("The event ledger is busy. Retry the request.");
}
