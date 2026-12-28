import { ApiError, objectSchema } from "./fields.ts";
import type { Agent } from "./keys.ts";
import { RULES } from "./map.ts";
import { allows, OPERATIONS, type Operation } from "./operations.ts";

/*
 * MCP sobre HTTP, sem sessão: cada pedido se resolve sozinho. As ferramentas são as
 * operações da API, com a mesma chave, as mesmas travas e os mesmos campos.
 */

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
const INSTRUCTIONS = ["MiraVagas: radar de vagas e freelas da pessoa dona desta chave.", "Comece por list_skills e read_skill em 00-operar-o-miravagas.", ...RULES].join("\n");

type Run = (one: Operation, input: Record<string, unknown>) => Promise<object>;

/** `null` para aviso, que não pede resposta. */
export async function answerMcp(message: Record<string, unknown>, { level }: Agent, run: Run): Promise<object | null> {
  const { id, method } = message;
  const answer = (body: object) => ({ jsonrpc: "2.0", id: id ?? null, ...body });
  const refuse = (code: number, text: string) => answer({ error: { code, message: text } });
  if (typeof method !== "string") return refuse(-32600, "Pedido inválido.");
  if (id === undefined || id === null) return null;
  const params = (typeof message.params === "object" && message.params !== null ? message.params : {}) as Record<string, unknown>;

  if (method === "initialize") {
    const protocolVersion = VERSIONS.find((version) => version === params.protocolVersion) ?? VERSIONS[0];
    return answer({ result: { protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "miravagas", title: "MiraVagas", version: "1" }, instructions: INSTRUCTIONS } });
  }
  if (method === "ping") return answer({ result: {} });

  const tools = OPERATIONS.filter((one) => allows(level, one.level));
  if (method === "tools/list") {
    return answer({
      result: {
        tools: tools.map((one) => ({
          name: one.name,
          description: one.about,
          inputSchema: objectSchema(one.input),
          annotations: { readOnlyHint: one.method === "GET", destructiveHint: false, openWorldHint: one.outside === true },
        })),
      },
    });
  }
  if (method === "tools/call") {
    const tool = tools.find(({ name }) => name === params.name);
    if (!tool) return refuse(-32602, "Esta ferramenta não existe para esta chave.");
    const input = (typeof params.arguments === "object" && params.arguments !== null ? params.arguments : {}) as Record<string, unknown>;
    // Falha da ferramenta é resultado, e não erro de protocolo: assim o agente lê o motivo.
    const { text, isError } = await run(tool, input).then(
      (result) => ({ text: JSON.stringify(result), isError: false }),
      (error: unknown) => ({ text: error instanceof ApiError ? JSON.stringify({ error: error.code, message: error.message, fields: error.fields }) : "O MiraVagas não respondeu.", isError: true }),
    );
    return answer({ result: { content: [{ type: "text", text }], isError } });
  }
  return refuse(-32601, "Este método não existe aqui.");
}
