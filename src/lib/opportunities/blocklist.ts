import type { Db } from "../db/client.ts";
import { InvalidInput, splitList } from "../profiles/input.ts";
import { getSetting, setSetting } from "../settings.ts";
import { normalize } from "./dedupe.ts";

/*
 * Lista negra: vale para todos os perfis e para o que já foi coletado. Quem
 * esconde é a leitura, então tirar um nome da lista traz tudo de volta.
 */

const KEY = "blocklist";
const MAX_ITEMS = 300;
const MAX_LENGTH = 100;

export async function loadBlocklist(db: Db): Promise<string[]> {
  const value = await getSetting(db, KEY);
  return value ? (JSON.parse(value) as string[]) : [];
}

export async function saveBlocklist(db: Db, input: unknown): Promise<void> {
  const { blocklist } = (input ?? {}) as Record<string, unknown>;
  const typed = splitList(typeof blocklist === "string" ? blocklist : "", true);
  // Endereço colado inteiro vira só o domínio, e aí dois podem ficar iguais.
  const items = splitList(typed.map((item) => toDomain(item) ?? item).join("\n"), false);
  const long = items.find((item) => item.length > MAX_LENGTH);
  if (long) throw new InvalidInput({ blocklist: `Cada item vai até ${MAX_LENGTH} caracteres. Encurte "${long.slice(0, 24)}…".` });
  if (items.length > MAX_ITEMS) throw new InvalidInput({ blocklist: `Use até ${MAX_ITEMS} itens. Agora são ${items.length}.` });
  await setSetting(db, KEY, JSON.stringify(items));
}

/** "https://www.acme.com.br/vagas" e "acme.com.br" viram "acme.com.br". Nome de empresa devolve `null`. */
function toDomain(text: string): string | null {
  const url = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  if (/\s/.test(text) || !URL.canParse(url)) return null;
  const host = new URL(url).hostname.replace(/^www\./, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(host) ? host : null;
}

const LEGAL_FORM = /( (ltda|s a|sa|me|mei|epp|eireli|inc|llc|ltd|corp|gmbh))+$/;
/** O mesmo nome sem acento, pontuação nem "Ltda". */
export const companyKey = (name: string) => normalize(name).replace(LEGAL_FORM, "");

/** Empresa pelo nome inteiro, sem o "Ltda"; domínio com os subdomínios. "Vale" não bloqueia "Vale Verde". */
export function blocker(items: readonly string[]): (ad: { company: string | null; url: string | null }) => boolean {
  const domains = items.filter((item) => toDomain(item) !== null);
  const companies = new Set(items.map(companyKey));
  return ({ company, url }) => {
    if (company && companies.has(companyKey(company))) return true;
    const host = url && URL.canParse(url) ? new URL(url).hostname : null;
    return host !== null && domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
  };
}
