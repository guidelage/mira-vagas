import type { Fetch } from "./providers.ts";

/* Provedores de mentira para os testes. Respondem no formato de cada API, sem rede. */

export interface Sent {
  url: string;
  headers: Headers;
  body: Record<string, unknown> | null;
}

type Reply = { status?: number; body: unknown; sse?: boolean };

/** `fetch` que anota cada pedido e devolve o que `reply` mandar. */
export function fakeFetch(reply: (sent: Sent) => Reply | Error): { fetch: Fetch; sent: Sent[] } {
  const sent: Sent[] = [];
  const fake: Fetch = async (input, init) => {
    const request = new Request(input, { ...init, signal: null });
    const text = await request.text();
    const entry: Sent = { url: request.url, headers: request.headers, body: text ? (JSON.parse(text) as Sent["body"]) : null };
    sent.push(entry);
    const answer = reply(entry);
    if (answer instanceof Error) throw answer;
    const { status = 200, body, sse = false } = answer;
    return new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status,
      headers: { "content-type": sse ? "text/event-stream" : "application/json" },
    });
  };
  return { fetch: fake, sent };
}

/** Resposta da Anthropic em eventos, como o SDK recebe. */
export function claudeReply(
  text: string,
  { stop = "end_turn", tokensIn = 1_000, tokensOut = 500, iterations = null as unknown, model = "claude-opus-5-6" } = {},
): Reply {
  const usage = { input_tokens: tokensIn, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
  const events = [
    { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, usage } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { ...usage, output_tokens: tokensOut, iterations } },
    { type: "message_stop" },
  ];
  return { sse: true, body: events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("") };
}

export const gptReply = (text: string, extra: object = {}): Reply => ({
  body: {
    status: "completed",
    incomplete_details: null,
    output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text }] }],
    usage: { input_tokens: 1_000, output_tokens: 500 },
    ...extra,
  },
});

export const geminiReply = (text: string, finishReason = "STOP"): Reply => ({
  body: {
    candidates: [{ finishReason, content: { parts: [{ text: "pensando", thought: true }, { text }] } }],
    usageMetadata: { promptTokenCount: 1_000, candidatesTokenCount: 300, thoughtsTokenCount: 200 },
  },
});

export const openRouterReply = (text: string, extra: object = {}): Reply => ({
  body: {
    choices: [{ finish_reason: "stop", message: { content: text } }],
    usage: { prompt_tokens: 1_000, completion_tokens: 500, cost: 0.0123 },
    ...extra,
  },
});
