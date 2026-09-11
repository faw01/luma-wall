import type { z } from "zod";

export type Change<T, R> = (value: T) => {
  value: T;
  result: R;
  changed: boolean;
};

/**
 * One JSON document per path with compare-and-set updates. `update` reads
 * the current version, applies `change`, and writes only if nothing else
 * wrote in between, retrying otherwise. Callers never see the version tag.
 */
export type JsonStore = {
  read: <T>(
    path: string,
    schema: z.ZodType<T>
  ) => Promise<{ etag: string; value: T }>;
  update: <T, R>(
    path: string,
    schema: z.ZodType<T>,
    change: Change<T, R>
  ) => Promise<R>;
};

/** In-memory store with the same compare-and-set contract, for tests and dry runs. */
export function memoryStore(
  initial: Record<string, unknown> = {}
): JsonStore & { snapshot: () => Record<string, unknown> } {
  const documents = new Map<string, { etag: string; json: string }>(
    Object.entries(initial).map(([path, value]) => [
      path,
      { etag: "1", json: JSON.stringify(value) },
    ])
  );
  const readDocument = <T>(path: string, schema: z.ZodType<T>) => {
    const document = documents.get(path);
    if (!document) {
      throw new Error("Private event storage is not initialized.");
    }
    return {
      etag: document.etag,
      value: schema.parse(JSON.parse(document.json)),
    };
  };
  return {
    read: (path, schema) => Promise.resolve(readDocument(path, schema)),
    snapshot: () =>
      Object.fromEntries(
        [...documents].map(([path, document]) => [
          path,
          JSON.parse(document.json),
        ])
      ),
    update: async (path, schema, change) => {
      const current = readDocument(path, schema);
      const next = change(current.value);
      if (next.changed) {
        documents.set(path, {
          etag: String(Number(current.etag) + 1),
          json: JSON.stringify(schema.parse(next.value)),
        });
      }
      await Promise.resolve();
      return next.result;
    },
  };
}
