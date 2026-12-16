import type { RequestHandler } from './$types';

const encoder = new TextEncoder();

export const GET: RequestHandler = ({ locals, request }) => {
  let cleanup: (() => void) | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          teardown();
        }
      };

      const unsubscribe = locals.hub.bus.onAny((hubEvent) => {
        send(`event: hub\ndata: ${JSON.stringify(hubEvent)}\n\n`);
      });

      const heartbeat = setInterval(() => {
        send(': ping\n\n');
      }, 25_000);

      const teardown = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      cleanup = teardown;
      request.signal.addEventListener('abort', teardown, { once: true });

      send(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    },
    cancel() {
      cleanup?.();
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    }
  });
};
