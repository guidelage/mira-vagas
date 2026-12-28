import type { Db } from "../db/client.ts";
import { InvalidInput } from "../profiles/input.ts";
import { UnreadableSecretError } from "../secrets/cipher.ts";
import { deleteSettings, getSetting, readSecret, saveSecret, setSetting } from "../settings.ts";
import { cloudflare, HostError, type HostAccess, type Project } from "./cloudflare.ts";
import { randomCode } from "./slug.ts";

/* A conta da Cloudflare da pessoa. O token fica cifrado, como as chaves de IA. */

const ACCESS = "dossier.host.access";
const STATE = "dossier.host.state";

export interface HostDeps {
  fetch?: typeof fetch;
  cipherKey?: Buffer;
}

/** O que o MiraVagas já criou nessa conta. */
interface HostState {
  account: string;
  /** O token deixa contar visitas? */
  counts: boolean;
  project: Project | null;
  namespace: string | null;
}

export interface HostView {
  /** "locked": há um token, mas ele não abre mais neste computador. */
  status: "off" | "on" | "locked";
  counts: boolean;
  /** Dossiês no ar agora. */
  pages: number;
}

async function loadAccess(db: Db, cipherKey?: Buffer): Promise<HostAccess | "locked" | null> {
  try {
    const value = await readSecret(db, ACCESS, cipherKey);
    return value ? (JSON.parse(value) as HostAccess) : null;
  } catch (error) {
    if (error instanceof UnreadableSecretError) return "locked";
    throw error;
  }
}

const loadState = async (db: Db): Promise<HostState | null> => JSON.parse((await getSetting(db, STATE)) ?? "null") as HostState | null;
const saveState = (db: Db, state: HostState) => setSetting(db, STATE, JSON.stringify(state));
const countPages = (db: Db): Promise<number> => db.generatedMaterial.count({ where: { publicUrl: { not: null } } });

export async function loadHost(db: Db, cipherKey?: Buffer): Promise<HostView> {
  const [access, state, pages] = await Promise.all([loadAccess(db, cipherKey), loadState(db), countPages(db)]);
  return { status: access === null ? "off" : access === "locked" ? "locked" : "on", counts: state?.counts ?? false, pages };
}

/** Só guarda o que a Cloudflare aceitou: token errado apareceria só na hora de publicar. */
export async function saveHost(db: Db, input: unknown, deps: HostDeps = {}): Promise<void> {
  const raw = (input ?? {}) as Record<string, unknown>;
  const read = (field: string) => (typeof raw[field] === "string" ? raw[field].trim() : "");
  const access: HostAccess = { account: read("account").toLowerCase(), token: read("token") };
  const errors = {
    ...(!/^[a-f0-9]{32}$/.test(access.account) && { account: "O ID da conta tem 32 letras e números. Ele está no endereço do painel da Cloudflare." }),
    ...(!/^[\w-]{30,200}$/.test(access.token) && { token: "Cole o token inteiro, sem espaços." }),
  };
  if (Object.keys(errors).length > 0) throw new InvalidInput(errors);
  const [before, pages] = await Promise.all([loadState(db), countPages(db)]);
  const same = before?.account === access.account ? before : null;
  if (!same && pages > 0) throw new InvalidInput({ account: `Há ${pages === 1 ? "uma página" : `${pages} páginas`} no ar na outra conta. Tire do ar antes de trocar.` });
  const { counts } = await cloudflare(access, deps.fetch).check().catch((error: unknown) => {
    if (!(error instanceof HostError)) throw error;
    if (error.failure === "missing") throw new InvalidInput({ account: "A Cloudflare não achou esta conta." });
    if (error.failure === "permission") throw new InvalidInput({ token: "Este token não deixa publicar páginas nesta conta. Confira a conta e a permissão Cloudflare Pages, Editar." });
    throw new InvalidInput({ token: error.message });
  });
  await saveSecret(db, ACCESS, JSON.stringify(access), deps.cipherKey);
  await saveState(db, { account: access.account, counts, project: same?.project ?? null, namespace: same?.namespace ?? null });
}

/** Sem o token o MiraVagas não conseguiria mais tirar as páginas do ar. */
export async function removeHost(db: Db): Promise<void> {
  const pages = await countPages(db);
  if (pages > 0) throw new InvalidInput({ host: `Há ${pages === 1 ? "uma página" : `${pages} páginas`} no ar. Tire do ar antes: sem o token o MiraVagas não consegue mais.` });
  await deleteSettings(db, [ACCESS, STATE]);
}

/** A conta aberta e o que já existe nela. Lança HostError se não dá para usar. */
export async function openHost(db: Db, { fetch, cipherKey }: HostDeps) {
  const [access, state] = await Promise.all([loadAccess(db, cipherKey), loadState(db)]);
  if (access === null || access === "locked" || !state) throw new HostError("token", "Ligue a Cloudflare em Conexões.");
  return { client: cloudflare(access, fetch), state };
}

/** Garante o projeto e o lugar da contagem. Cria no primeiro dossiê, e nunca antes. */
export async function prepareHost(db: Db, deps: HostDeps) {
  const { client, state } = await openHost(db, deps);
  const current = { ...state };
  if (current.counts && !current.namespace) {
    current.namespace = await client.createNamespace(`miravagas-visitas-${randomCode(6)}`);
    await saveState(db, current);
    if (current.project) await client.bindNamespace(current.project.name, current.namespace);
  }
  const saved = current.project;
  const project = saved && (await client.findProject(saved.name));
  if (project) return { client, project, namespace: current.namespace };
  // Se a pessoa apagou o projeto na Cloudflare, o que estava nele já saiu do ar.
  if (saved) await db.generatedMaterial.updateMany({ where: { publicUrl: { not: null } }, data: { publicUrl: null, publishedAt: null, tracked: false } });
  current.project = await client.createProject(`miravagas-dossies-${randomCode(8)}`, current.namespace);
  await saveState(db, current);
  return { client, project: current.project, namespace: current.namespace };
}
