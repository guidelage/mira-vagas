import type { Db } from "../db/client.ts";
import { ApiError, type Fields, type Values } from "./fields.ts";
import type { Agent, AgentLevel } from "./keys.ts";

/* A forma de uma operação. A lista delas fica em operations.ts. */

export interface Context {
  db: Db;
  agent: Agent;
  /** Continua um trabalho longo depois da resposta. */
  later: (job: () => Promise<void>) => void;
}

export interface Operation {
  /** Também é o nome da ferramenta no MCP. */
  name: string;
  method: "GET" | "POST";
  /** Depois de /api/v1. O que está entre chaves é um campo de `input`. */
  path: string;
  about: string;
  /** O mínimo que a chave precisa ter. */
  level: AgentLevel;
  /** Fala com alguém fora do MiraVagas: fonte, provedor ou IA. */
  outside?: true;
  input: Fields;
  run: (context: Context, input: never) => Promise<object>;
}

export const operation = <const F extends Fields>(one: Omit<Operation, "run" | "input"> & { input: F; run: (context: Context, input: Values<F>) => Promise<object> }) => one as Operation;

export const missing = (what: string) => new ApiError(404, "not_found", `${what} não existe.`);
