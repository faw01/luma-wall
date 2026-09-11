import "server-only";
import { boardSnapshot } from "@repo/checkin/snapshot";
import { ledger } from "../ledger";

export async function hostedSnapshot() {
  const current = await ledger().read();
  return boardSnapshot(current.board, current.lastSyncAt);
}
