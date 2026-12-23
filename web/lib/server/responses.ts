export function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ code, message }, { status });
}

interface StreamEvent {
  type: string;
}

/** Turns a list of events into a text/event-stream response. */
export function sseResponse(events: AsyncGenerator<StreamEvent>): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await events.next();
      if (done) return controller.close();
      const { type, ...data } = value;
      controller.enqueue(encoder.encode(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`));
    },
    async cancel() {
      await events.return(undefined);
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" },
  });
}
