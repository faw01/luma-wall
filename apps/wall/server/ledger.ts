import { blobStore } from "@repo/ledger/blob-store";
import { ledgerPath, openLedger } from "@repo/ledger/ledger";

/** Production and previews never share a ledger; the namespace comes from the deployment. */
export function ledgerNamespace(): string {
  return (
    process.env.BOARD_BLOB_PREFIX ??
    (process.env.VERCEL_ENV === "production" ? "production" : "development")
  );
}

/** Built per call so scripts that switch namespaces mid-run see the change. */
export function ledger() {
  return openLedger(blobStore(), ledgerPath(ledgerNamespace()));
}
