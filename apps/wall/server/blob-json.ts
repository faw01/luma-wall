import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import type { z } from "zod";

export async function readJson<T>(path: string, schema: z.ZodType<T>) {
  const blob = await get(path, {
    access: "private",
    headers: { "Accept-Encoding": "identity" },
    useCache: false,
  });
  if (blob?.statusCode !== 200) {
    throw new Error("Private event storage is not initialized.");
  }
  if (blob.blob.etag.startsWith("W/")) {
    throw new Error("Storage returned a weak version tag.");
  }
  return {
    etag: blob.blob.etag,
    value: schema.parse(await new Response(blob.stream).json()),
  };
}

export async function updateJson<T, R>(
  path: string,
  schema: z.ZodType<T>,
  change: (value: T) => { value: T; result: R; changed: boolean }
): Promise<R> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: each attempt is one ETag compare-and-set retry; it must read the current version after the previous write lost the race and after the backoff delay.
    const current = await readJson(path, schema);
    const next = change(current.value);
    if (!next.changed) {
      return next.result;
    }
    const value = schema.parse(next.value);
    try {
      await put(path, JSON.stringify(value), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        cacheControlMaxAge: 60,
        contentType: "application/json",
        ifMatch: current.etag,
      });
      return next.result;
    } catch (error) {
      if (!(error instanceof BlobPreconditionFailedError)) {
        throw error;
      }
      await delay(25 + Math.random() * Math.min(400, 30 * 2 ** attempt));
    }
  }
  throw new Error("The event ledger is busy. Retry the request.");
}
