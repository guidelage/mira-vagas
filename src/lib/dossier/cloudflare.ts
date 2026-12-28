import { blake3 } from "@noble/hashes/blake3.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

/*
 * Cloudflare Pages por HTTP, sem instalar o wrangler. Os passos e o formato do
 * pacote são os que o próprio wrangler usa (cloudflare/workers-sdk, conferido em
 * 27/12/2026). Cada dossiê é um ramo do mesmo projeto, com endereço próprio.
 */

type Fetch = typeof fetch;

const API = "https://api.cloudflare.com/client/v4";
const TIMEOUT = 30_000;
/** O que a contagem usa do Workers. Só muda se worker() mudar. */
const COMPATIBILITY = "2026-01-01";
const BINDING = "VISITAS";
/** Visita que o MiraVagas não buscou em 90 dias some da Cloudflare. */
const KEEP_SECONDS = 90 * 24 * 60 * 60;

export type HostFailure = "token" | "permission" | "missing" | "limit" | "offline" | "request";

/** A mensagem vai para a tela. Nunca leva a chave nem o corpo da resposta. */
export class HostError extends Error {
  override name = "HostError";
  readonly failure: HostFailure;
  constructor(failure: HostFailure, message: string) {
    super(message);
    this.failure = failure;
  }
}

export interface HostAccess {
  account: string;
  token: string;
}

export interface Project {
  name: string;
  /** "miravagas-abc.pages.dev" */
  subdomain: string;
}

/** O ramo do endereço principal, que fica vazio. Cada dossiê é outro ramo, com o seu endereço. */
const PRODUCTION = "main";

export interface PageUpload {
  html: string;
  /** O arquivo _headers inteiro. */
  headers: string;
}

export interface RemoteVisit {
  id: string;
  at: Date;
  metadata: unknown;
}

export function cloudflare({ account, token }: HostAccess, fetcher: Fetch = fetch) {
  const base = `/accounts/${account}`;

  async function call<T>(path: string, init: RequestInit = {}, bearer = token): Promise<{ result: T; info: Record<string, unknown> }> {
    let response: Response;
    let text: string;
    try {
      const headers = new Headers({ authorization: `Bearer ${bearer}` });
      if (typeof init.body === "string") headers.set("content-type", "application/json");
      response = await fetcher(API + path, { ...init, headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(TIMEOUT) });
      text = await response.text();
    } catch {
      throw new HostError("offline", "A Cloudflare não respondeu. Confira a internet e tente de novo.");
    }
    let reply: { success?: boolean; result?: T; result_info?: Record<string, unknown> } = {};
    try {
      reply = JSON.parse(text) as typeof reply;
    } catch {
      // Página de erro no lugar do JSON: o código da resposta já diz o que houve.
    }
    if (response.ok && reply.success !== false) return { result: reply.result as T, info: reply.result_info ?? {} };
    if (response.status === 401 || (response.status === 400 && /invalid (api token|request headers)|authentication error/i.test(text))) throw new HostError("token", "A Cloudflare não aceitou este token.");
    if (response.status === 403) throw new HostError("permission", "O token não tem permissão para isto nesta conta.");
    if (response.status === 404) throw new HostError("missing", "A Cloudflare não achou esta conta ou este projeto.");
    if (response.status === 429) throw new HostError("limit", "A Cloudflare pediu para esperar um pouco.");
    if (response.status >= 500) throw new HostError("offline", "A Cloudflare está com problema agora. Tente de novo daqui a pouco.");
    throw new HostError("request", `A Cloudflare recusou o pedido (erro ${response.status}).`);
  }
  const post = (body: unknown, method = "POST"): RequestInit => ({ method, body: JSON.stringify(body) });
  const configs = (namespace: string | null) => {
    const config = { compatibility_date: COMPATIBILITY, ...(namespace && { kv_namespaces: { [BINDING]: { namespace_id: namespace } } }) };
    return { preview: config, production: config };
  };

  /** Sobe a página, se a Cloudflare ainda não a tem, e devolve o manifesto: o caminho do arquivo e a marca dele. */
  async function upload(project: string, html: string): Promise<Record<string, string>> {
    const { jwt } = (await call<{ jwt: string }>(`${base}/pages/projects/${project}/upload-token`)).result;
    const value = Buffer.from(html, "utf8").toString("base64");
    const key = bytesToHex(blake3(utf8ToBytes(`${value}html`))).slice(0, 32);
    const { result: missing } = await call<string[]>("/pages/assets/check-missing", post({ hashes: [key] }), jwt);
    if (missing.includes(key)) await call("/pages/assets/upload", post([{ key, value, metadata: { contentType: "text/html; charset=utf-8" }, base64: true }]), jwt);
    await call("/pages/assets/upsert-hashes", post({ hashes: [key] }), jwt);
    return { "/index.html": key };
  }

  async function deploy(project: Project, branch: string, page: PageUpload, counting: boolean): Promise<string> {
    const manifest = await upload(project.name, page.html);
    const form = new FormData();
    form.set("manifest", JSON.stringify(manifest));
    form.set("branch", branch);
    form.set("commit_message", "MiraVagas");
    form.set("commit_dirty", "true");
    form.set("_headers", new File([page.headers], "_headers"));
    if (counting) {
      form.set("_worker.bundle", new File([await bundle(worker(branch))], "_worker.bundle"));
      form.set("_routes.json", new File([JSON.stringify({ version: 1, include: ["/evento"], exclude: [] })], "_routes.json"));
    }
    await call(`${base}/pages/projects/${project.name}/deployments`, { method: "POST", body: form });
    return `https://${branch}.${project.subdomain}`;
  }

  async function deploymentsOf(project: string, branch: string): Promise<string[]> {
    const ids: string[] = [];
    for (let page = 1; page <= 40; page++) {
      type Deployment = { id: string; deployment_trigger?: { metadata?: { branch?: string } } };
      const { result, info } = await call<Deployment[]>(`${base}/pages/projects/${project}/deployments?env=preview&page=${page}&per_page=25`);
      ids.push(...result.filter(({ deployment_trigger: trigger }) => trigger?.metadata?.branch === branch).map(({ id }) => id));
      if (result.length === 0 || page >= Number(info.total_pages ?? 1)) break;
    }
    return ids;
  }

  return {
    /** Confere as duas permissões. A de contagem pode faltar: a página sobe do mesmo jeito. */
    async check(): Promise<{ counts: boolean }> {
      await call(`${base}/pages/projects?per_page=1`);
      const counts = await call(`${base}/storage/kv/namespaces?per_page=20`).then(() => true, (error: unknown) => {
        if (error instanceof HostError && (error.failure === "permission" || error.failure === "token")) return false;
        throw error;
      });
      return { counts };
    },

    async createNamespace(title: string): Promise<string> {
      return (await call<{ id: string }>(`${base}/storage/kv/namespaces`, post({ title }))).result.id;
    },

    /** `null` se a pessoa apagou o projeto na Cloudflare. */
    async findProject(name: string): Promise<Project | null> {
      try {
        const { result } = await call<Project>(`${base}/pages/projects/${name}`);
        return { name: result.name, subdomain: result.subdomain };
      } catch (error) {
        if (error instanceof HostError && error.failure === "missing") return null;
        throw error;
      }
    },

    async createProject(name: string, namespace: string | null): Promise<Project> {
      const { result } = await call<Project>(`${base}/pages/projects`, post({ name, production_branch: PRODUCTION, deployment_configs: configs(namespace) }));
      return { name: result.name, subdomain: result.subdomain };
    },

    async bindNamespace(project: string, namespace: string): Promise<void> {
      await call(`${base}/pages/projects/${project}`, post({ deployment_configs: configs(namespace) }, "PATCH"));
    },

    /** Se a Cloudflare recusar o código da contagem, a página sobe sem ela, e quem chama fica sabendo. */
    async publish(project: Project, branch: string, page: PageUpload, counting: boolean): Promise<{ url: string; tracked: boolean }> {
      if (counting) {
        try {
          return { url: await deploy(project, branch, page, true), tracked: true };
        } catch (error) {
          if (!(error instanceof HostError) || error.failure !== "request") throw error;
        }
      }
      return { url: await deploy(project, branch, page, false), tracked: false };
    },

    /**
     * Tira do ar de verdade: apaga todas as versões do ramo. Se a Cloudflare segurar
     * alguma, um aviso entra no lugar do conteúdo e o resto é apagado.
     */
    async remove(project: Project, branch: string, gone: { html: string; headers: string }): Promise<void> {
      const drop = async (ids: readonly string[]) => {
        const left: string[] = [];
        for (const id of ids) {
          await call(`${base}/pages/projects/${project.name}/deployments/${id}?force=true`, { method: "DELETE" }).catch((error: unknown) => {
            if (!(error instanceof HostError)) throw error;
            if (error.failure !== "missing") left.push(id);
          });
        }
        return left;
      };
      try {
        const left = await drop(await deploymentsOf(project.name, branch));
        if (left.length === 0) return;
        await deploy(project, branch, gone, false);
        const stuck = await drop(left);
        if (stuck.length > 0) throw new HostError("request", "A Cloudflare não apagou todas as versões da página. O endereço principal já mostra o aviso de que ela saiu do ar.");
      } catch (error) {
        // O projeto inteiro já não existe: não há o que tirar.
        if (!(error instanceof HostError) || error.failure !== "missing") throw error;
      }
    },

    async visits(namespace: string, branch: string): Promise<RemoteVisit[]> {
      const found: RemoteVisit[] = [];
      let cursor = "";
      for (let page = 0; page < 10; page++) {
        const query = new URLSearchParams({ prefix: `${branch}:`, limit: "1000", ...(cursor && { cursor }) });
        const { result, info } = await call<{ name: string; metadata?: unknown }[]>(`${base}/storage/kv/namespaces/${namespace}/keys?${query}`);
        found.push(...result.map(({ name, metadata }) => ({ id: name, at: new Date(Number(name.split(":")[1])), metadata })));
        cursor = typeof info.cursor === "string" ? info.cursor : "";
        if (!cursor) break;
      }
      return found;
    },
  };
}

/** O único código que roda na Cloudflare: anota a abertura ou o clique, e nada sobre quem fez. */
export const worker = (branch: string) => `const MARK = /^[a-f0-9]{8,32}$/;
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/evento") return env.ASSETS.fetch(request);
    if (request.method !== "POST" || request.headers.get("origin") !== url.origin) return new Response(null, { status: 403 });
    const text = await request.text();
    if (text.length > 400) return new Response(null, { status: 413 });
    let visit;
    try { visit = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
    if (!visit || !MARK.test(visit.s) || !["open", "click"].includes(visit.k)) return new Response(null, { status: 400 });
    const key = ${JSON.stringify(`${branch}:`)} + Date.now() + ":" + crypto.randomUUID();
    await env.${BINDING}.put(key, "", { metadata: { s: visit.s, k: visit.k, t: String(visit.t || "").slice(0, 80) }, expirationTtl: ${KEEP_SECONDS} });
    return new Response(null, { status: 204 });
  },
};
`;

/** O pacote do wrangler: um formulário com os metadados e o módulo, enviado como arquivo. */
async function bundle(code: string): Promise<Blob> {
  const form = new FormData();
  form.set("metadata", JSON.stringify({ main_module: "worker.js", compatibility_date: COMPATIBILITY }));
  form.set("worker.js", new File([code], "worker.js", { type: "application/javascript+module" }));
  return new Response(form).blob();
}
