import { hasSession } from "@/server/auth/session";
import { boardEvents } from "@/server/board/stream";
export const runtime = "nodejs";
export const maxDuration = 180;
export async function GET(request: Request) {
  if (!(await hasSession())) {
    return new Response(null, { status: 401 });
  }
  const abort = new AbortController();
  const signal = AbortSignal.any([
    request.signal,
    abort.signal,
    AbortSignal.timeout(120_000),
  ]);
  const encoder = new TextEncoder();
  const iterator = boardEvents(signal);
  const stream = new ReadableStream<Uint8Array>({
    async cancel() {
      abort.abort();
      await iterator.return(undefined);
    },
    async pull(controller) {
      try {
        const item = await iterator.next();
        if (item.done) {
          controller.close();
        } else {
          controller.enqueue(
            encoder.encode(
              `event: ${item.value.type}\ndata: ${JSON.stringify(item.value.data)}\n\n`
            )
          );
        }
      } catch {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Cache-Control": "private, no-store, no-transform",
      "Content-Type": "text/event-stream",
      "X-Accel-Buffering": "no",
    },
  });
}
