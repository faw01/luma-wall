// The safety net, not the primary path.
//
// Liveness comes from the webhook (convex/http.ts), which checks a guest in the
// moment Luma delivers and — at most once a minute — schedules a reconcile of
// its own. This cron exists for the case where the webhook is misconfigured,
// silently dropped, or Luma stops delivering: five minutes is the worst the
// wall can ever be out of date.
//
// COST, which is the entire reason for this migration. The Blob design polled
// every 1-3s and burned ~10K Blob operations a month doing nothing. Convex
// counts scheduled executions and subscription re-runs as function calls:
//
//   cron:          12/hour x 24 x 30            =  8,640 poll actions
//   per poll:      1 claim + 1 query + 1 mutation (+1 on token rotation)
//                  8,640 x 5 (worst case)       = 43,200 calls
//   subscriptions: the board query re-runs per connected wall each time
//                  lastSyncAt moves, so 8,640 x 2 walls left on 24/7
//                                                = 17,280 calls
//   webhooks:      ~1 http action + 2 mutations per arrival, ~100 guests
//                  plus <=1 debounced poll a minute during the event
//                                                = ~2,000 calls
//                                                 --------------------
//   worst case, walls running 24/7 all month      ~62,500 calls/month
//   realistic (walls on for the event only)       ~44,000 calls/month
//
// Comfortably inside a 100K/month budget, with room for a tighter interval if
// the event needs one. Halving to 10 minutes would save ~17K and cost five
// extra minutes of staleness in the one scenario where the webhook is dead.
//
// FAST-POLL MODE, and why this interval never changes.
//
// Five minutes is the wrong number at the door: a guest scans in and waits up
// to five minutes to see their bot. Thirty seconds is the right number at the
// door and the wrong number for the other 99% of the month —
//
//   30s cron, 24/7:  120/hour x 24 x 30           = 86,400 poll actions
//                    x ~5 calls each              = ~430,000 calls/month
//
// — which is the whole budget spent on an empty room. So the cadence is bought
// by the hour instead of set once. This cron stays the baseline heartbeat:
//
//   baseline:        12/hour x 24 x 30            =  ~8,640 polls/month
//   per live hour:   120 polls (30s chain)        =   ~+120 polls, ~600 calls
//                    the 12 cron ticks keep firing alongside and lose the
//                    claim, but a refused claim is the same one mutation every
//                    poll already pays, so they add nothing over baseline
//
// Two four-hour doors in a month is ~960 extra polls — about 11% on top of the
// baseline, and exactly zero on every month nobody runs goLive. The claim
// mutation is the price of the whole mechanism: one extra call per poll, ~8,640
// a month, which is what buys the guarantee that there is only ever one chain.
//
// The dial is admin:goLive / admin:standDown and it is runtime state, not
// configuration: crons are fixed at deploy time, so an env var holding the
// interval would still need a redeploy to move. luma:poll reschedules itself
// against a deadline on the event row instead, under a transactional claim
// that keeps this cron from forking a second chain on top of a running one.
import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("poll the luma roster", { minutes: 5 }, internal.luma.poll, {});

export default crons;
