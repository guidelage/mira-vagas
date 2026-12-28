import { AiError } from "../ai/errors.ts";
import type { Db } from "../db/client.ts";
import { InvalidInput } from "../profiles/input.ts";
import { ApiError, parseFields } from "./fields.ts";
import { authenticate, type Agent } from "./keys.ts";
import { apiMap, openApi } from "./map.ts";
import { answerMcp } from "./mcp.ts";
import { allows, OPERATIONS, type Context, type Operation } from "./operations.ts";

/*
 * A porta da API e do MCP. Toda chamada passa por `guarded`, que exige a chave de um
 * agente mesmo neste computador: outro site aberto no navegador também alcança localhost.
 */

export interface ApiDeps {
  db: Db;
  later: Context["later"];
}

const MAX_BODY = 200_000;
export const PREFIX = "/api/v1";

export const reply = (body: object, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });

const failure = ({ status, code, message, fields }: ApiError, headers?: Record<string, string>) => reply({ ok: false, error: code, message, ...(fields && { fields }) }, status, headers);

async function guarded(request: Request, { db, later }: ApiDeps, work: (context: Context) => Promise<Response>): Promise<Response> {
  try {
    const agent = await authenticate(db, request.headers.get("authorization"));
    if (!agent) return failure(new ApiError(401, "unauthorized", "Mande Authorization: Bearer mira_… com uma chave criada em Conexões."), { "www-authenticate": "Bearer" });
    return await work({ db, later, agent });
  } catch (error) {
    return failure(toApiError(error));
  }
}

/** Defeito do MiraVagas vai para o terminal. Para o agente sai só que falhou. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof InvalidInput) return new ApiError(400, "invalid_input", error.message, error.fields);
  if (error instanceof AiError) return new ApiError(409, "ai_unavailable", error.message);
  console.error("[api]", error);
  return new ApiError(500, "internal", "O MiraVagas falhou ao atender. O detalhe está no terminal em que ele roda.");
}

export async function runOperation(one: Operation, context: Context, raw: Record<string, unknown>, loose: boolean): Promise<object> {
  if (!allows(context.agent.level, one.level)) throw new ApiError(403, "read_only", "Esta chave só consulta. A pessoa pode criar outra em Conexões.");
  return one.run(context, parseFields(one.input, raw, loose) as never);
}

/** Os campos do caminho, ou `null` se ele é de outra operação. */
function match(pattern: string, path: string): Record<string, string> | null {
  const [wanted, given] = [pattern.split("/"), path.split("/")];
  if (wanted.length !== given.length) return null;
  const values: Record<string, string> = {};
  for (const [at, part] of wanted.entries()) {
    const value = given[at] ?? "";
    if (part.startsWith("{")) values[part.slice(1, -1)] = safeDecode(value);
    else if (part !== value) return null;
  }
  return values;
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** O endereço por onde o agente chegou, para o mapa servir de qualquer aparelho. */
const baseOf = (request: Request) => `${request.headers.get("x-forwarded-proto")?.split(",")[0] ?? "http"}://${request.headers.get("host") ?? "localhost:3001"}`;

export const handleApi = (request: Request, deps: ApiDeps): Promise<Response> =>
  guarded(request, deps, async (context) => {
    const url = new URL(request.url);
    const path = url.pathname.slice(PREFIX.length).replace(/\/$/, "");
    if (request.method === "GET" && path === "") return reply({ ok: true, ...apiMap(baseOf(request), context.agent) });
    if (request.method === "GET" && path === "/openapi.json") return reply(openApi(baseOf(request)));

    const found = OPERATIONS.flatMap((one) => {
      const params = match(one.path, path);
      return params ? [{ one, params }] : [];
    });
    if (found.length === 0) throw new ApiError(404, "not_found", `Esta rota não existe. O mapa está em GET ${PREFIX}.`);
    const hit = found.find(({ one }) => one.method === request.method);
    if (!hit) throw new ApiError(405, "wrong_method", `Aqui só vale ${found.map(({ one }) => one.method).join(" ou ")}.`);
    const { one, params } = hit;
    const isGet = one.method === "GET";
    const sent = isGet ? Object.fromEntries(url.searchParams) : await readBody(request);
    // O caminho manda: o corpo não troca o id.
    const result = await runOperation(one, context, { ...sent, ...params }, isGet);
    return reply({ ok: true, ...result });
  });

async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) throw new ApiError(413, "too_large", "O corpo passa de 200 KB.");
  const text = await request.text();
  if (text.length > MAX_BODY) throw new ApiError(413, "too_large", "O corpo passa de 200 KB.");
  if (!text.trim()) return {};
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body === "object" && body !== null && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // cai no erro abaixo
  }
  throw new ApiError(400, "invalid_json", "O corpo precisa ser um objeto JSON.");
}

export const handleMcp = (request: Request, deps: ApiDeps): Promise<Response> =>
  guarded(request, deps, async (context) => {
    const message = await readBody(request);
    const answer = await answerMcp(message, context.agent, (one, input) => runOperation(one, context, input, false).catch((error: unknown) => Promise.reject(toApiError(error))));
    return answer ? reply(answer) : new Response(null, { status: 202 });
  });

export type { Agent };
