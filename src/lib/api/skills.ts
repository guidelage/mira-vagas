import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "../db/client.ts";
import { InvalidInput } from "../profiles/input.ts";

/** turbopackIgnore: a pasta é lida em execução, para uma skill nova valer sem compilar de novo. */
const FOLDER = "skills";

export interface Skill {
  slug: string;
  name: string;
  about: string;
  content: string;
  /** De onde veio, quando a pessoa importou do GitHub. */
  source?: string;
}

/** Um campo do cabeçalho, em uma linha, entre aspas ou no bloco recuado do YAML. */
export function readHead(content: string, name: string): string {
  const head = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(content)?.[1]?.replace(/\r/g, "") ?? "";
  const found = new RegExp(`^${name}:[ \\t]*(.*(?:\\n[ \\t]+.*)*)`, "m").exec(head)?.[1] ?? "";
  return found.replace(/^[>|][+-]?\s*/, "").replace(/\s+/g, " ").trim().replace(/^(["'])(.*)\1$/, "$2");
}

export function loadSkills(folder = FOLDER): Skill[] {
  return readdirSync(/* turbopackIgnore: true */ folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .sort()
    .flatMap((slug): Skill[] => {
      let content: string;
      try {
        content = readFileSync(/* turbopackIgnore: true */ join(folder, slug, "SKILL.md"), "utf8");
      } catch {
        return [];
      }
      return [{ slug, name: readHead(content, "name") || slug, about: readHead(content, "description"), content }];
    });
}

/** As do MiraVagas e, depois delas, as que a pessoa importou. */
export async function allSkills(db: Db): Promise<Skill[]> {
  const imported = await db.importedSkill.findMany({ orderBy: { slug: "asc" } });
  return [...loadSkills(), ...imported.map(({ slug, name, description, body, source }) => ({ slug, name, about: description, content: body, source }))];
}

/* ---------- Do GitHub ----------
 *
 * Só texto, e só para o agente de fora que a pessoa liga: o que vem daqui nunca entra no pedido
 * da IA do MiraVagas, porque quem escreve o repositório passaria a escrever nos currículos dela.
 */

const MAX_SKILLS = 60;
const MAX_CHARS = 200_000;
const API = "https://api.github.com/repos";
const RAW = "https://raw.githubusercontent.com";

export interface ImportedView {
  id: string;
  name: string;
  about: string;
  source: string;
}

export const listImported = async (db: Db): Promise<ImportedView[]> =>
  (await db.importedSkill.findMany({ orderBy: { slug: "asc" }, select: { id: true, name: true, description: true, source: true } })).map(({ description, ...rest }) => ({ ...rest, about: description }));

export const removeImported = async (db: Db, id: string): Promise<void> => void (await db.importedSkill.deleteMany({ where: { id } }));

const refuse = (address: string) => new InvalidInput({ address });

/** "github.com/dono/repo", com ou sem a pasta. Qualquer outro endereço é recusado antes de sair pedido. */
export function parseRepo(text: string): { owner: string; repo: string; branch: string | null; folder: string } | null {
  const found = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/\s?#]+)(?:\/([^\s?#]*))?)?\/?(?:[?#].*)?$/i.exec(text.trim());
  if (!found?.[1] || !found[2] || /^\.+$/.test(found[2])) return null;
  const folder = (found[4] ?? "").replace(/(^|\/)SKILL\.md$/i, "").replace(/\/+$/, "");
  return { owner: found[1], repo: found[2], branch: found[3] ?? null, folder };
}

const slugOf = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
const path = (text: string) => text.split("/").map(encodeURIComponent).join("/");

/** Lê os SKILL.md de um repositório público. Importar de novo atualiza os que já existem. */
export async function importSkills(db: Db, input: unknown, { fetch: request = fetch }: { fetch?: typeof fetch } = {}): Promise<number> {
  const { address } = (input ?? {}) as { address?: unknown };
  const repo = parseRepo(typeof address === "string" ? address : "");
  if (!repo) throw refuse("Use o endereço de um repositório, como https://github.com/dono/repositorio.");
  const { owner, repo: name, folder } = repo;
  const ask = async (url: string) => {
    let answer: Response;
    try {
      answer = await request(url, { headers: { accept: "application/vnd.github+json", "user-agent": "miravagas" }, signal: AbortSignal.timeout(20_000) });
    } catch {
      throw refuse("O GitHub não respondeu. Tente de novo daqui a pouco.");
    }
    if (answer.status === 404) throw refuse("Não achei este repositório. Ele precisa ser público.");
    if (answer.status === 403 || answer.status === 429) throw refuse("O GitHub limitou os pedidos deste endereço. Tente de novo em uma hora.");
    if (!answer.ok) throw refuse(`O GitHub respondeu com erro ${answer.status}.`);
    return answer;
  };
  const home = `${API}/${owner}/${name}`;
  const branch = repo.branch ?? ((await (await ask(home)).json()) as { default_branch: string }).default_branch;
  const { tree } = (await (await ask(`${home}/git/trees/${encodeURIComponent(branch)}?recursive=1`)).json()) as { tree?: { path: string; type: string; size?: number }[] };
  const files = (tree ?? []).filter((one) => one.type === "blob" && /(^|\/)SKILL\.md$/.test(one.path) && (!folder || one.path.startsWith(`${folder}/`)) && (one.size ?? 0) <= MAX_CHARS).slice(0, MAX_SKILLS);
  if (files.length === 0) throw refuse("Não achei nenhum arquivo SKILL.md neste endereço.");

  // Tudo baixado antes de gravar: uma falha no meio não deixa metade.
  const read = await Promise.all(files.map(async ({ path: file }) => ({ file, body: await (await ask(`${RAW}/${owner}/${name}/${path(branch)}/${path(file)}`)).text() })));
  const taken = new Set(loadSkills().map(({ slug }) => slug));
  for (const { file, body } of read) {
    if (body.length > MAX_CHARS) continue;
    const place = file.replace(/\/?SKILL\.md$/, "");
    let slug = slugOf(`${owner}-${place.split("/").pop() || name}`);
    if (taken.has(slug)) slug = slugOf(`${owner}-${name}-${place}`);
    taken.add(slug);
    const data = { name: (readHead(body, "name") || place.split("/").pop() || name).slice(0, 120), description: readHead(body, "description").slice(0, 1_000), body, source: `https://github.com/${owner}/${name}/tree/${branch}${place && `/${place}`}` };
    await db.importedSkill.upsert({ where: { slug }, create: { slug, ...data }, update: data });
  }
  return read.length;
}
