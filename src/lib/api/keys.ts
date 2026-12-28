import { createHash, randomBytes } from "node:crypto";
import type { AgentLevel } from "../../generated/prisma/enums.ts";
import type { Db } from "../db/client.ts";
import { InvalidInput } from "../profiles/input.ts";

export type { AgentLevel };

/** Quem está chamando. O nome assina o que ele trouxer e o que ele gastar. */
export interface Agent {
  id: string;
  name: string;
  level: AgentLevel;
}

export interface AgentKeyView extends Agent {
  prefix: string;
  calls: number;
  lastUsedAt: string | null;
  createdAt: string;
}

const PREFIX = "mira_";
const hashOf = (key: string) => createHash("sha256").update(key).digest("hex");

/** Devolve a chave inteira. É a única vez: o banco guarda só o resumo dela. */
export async function createAgentKey(db: Db, input: unknown): Promise<string> {
  const { name: rawName, level: rawLevel } = (input ?? {}) as Record<string, unknown>;
  const name = typeof rawName === "string" ? rawName.replace(/\s+/g, " ").trim() : "";
  const level = rawLevel === "read" || rawLevel === "work" ? rawLevel : null;
  const taken = name !== "" && (await db.agentKey.count({ where: { name } })) > 0;
  const errors = {
    ...(!name && { name: "Diga quem vai usar, como Claude Code." }),
    ...(name.length > 40 && { name: "Use até 40 caracteres." }),
    ...(taken && { name: "Já existe uma chave com este nome." }),
    ...(!level && { level: "Escolha o que ela pode fazer." }),
  };
  if (!level || Object.keys(errors).length > 0) throw new InvalidInput(errors);
  const key = PREFIX + randomBytes(32).toString("base64url");
  await db.agentKey.create({ data: { name, level, hash: hashOf(key), prefix: key.slice(0, PREFIX.length + 4) } });
  return key;
}

export async function listAgentKeys(db: Db): Promise<AgentKeyView[]> {
  const rows = await db.agentKey.findMany({ orderBy: { createdAt: "asc" } });
  return rows.map(({ id, name, level, prefix, calls, lastUsedAt, createdAt }) => ({
    id, name, level, prefix, calls, lastUsedAt: lastUsedAt?.toISOString() ?? null, createdAt: createdAt.toISOString(),
  }));
}

/** Quem usava a chave para na próxima chamada. O que ela já gastou continua na conta. */
export async function removeAgentKey(db: Db, id: string): Promise<void> {
  await db.agentKey.deleteMany({ where: { id } });
}

/** `null` se o cabeçalho não traz uma chave que exista. */
export async function authenticate(db: Db, header: string | null): Promise<Agent | null> {
  const key = /^Bearer\s+(mira_[\w-]{43})$/i.exec(header?.trim() ?? "")?.[1];
  const row = key && (await db.agentKey.findUnique({ where: { hash: hashOf(key) } }));
  if (!row) return null;
  await db.agentKey.updateMany({ where: { id: row.id }, data: { calls: { increment: 1 }, lastUsedAt: new Date() } });
  return { id: row.id, name: row.name, level: row.level };
}
