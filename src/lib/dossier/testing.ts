import { randomUUID } from "node:crypto";

/*
 * Uma Cloudflare de mentira, com memória. É exigente onde a de verdade é: chave
 * certa em cada endereço, arquivo enviado antes de publicado, formato do pacote.
 */

export interface FakeDeployment {
  id: string;
  branch: string;
  html: string;
  headers: string;
  worker: string | null;
}

export function fakeCloudflare({ kv = true, workers = true, stubborn = false }: { kv?: boolean; workers?: boolean; /** Recusa apagar a versão mais nova. */ stubborn?: boolean } = {}) {
  const state = {
    projects: new Map<string, { namespace: string | null }>(),
    namespaces: new Map<string, { name: string; metadata: unknown }[]>(),
    assets: new Map<string, string>(),
    deployments: [] as FakeDeployment[],
    calls: [] as string[],
    down: false,
    kv, workers, stubborn,
  };
  const ok = (result: unknown, info: object = {}) => Response.json({ success: true, errors: [], messages: [], result, result_info: info });
  const no = (status: number, message = "erro") => Response.json({ success: false, errors: [{ code: status, message }], messages: [], result: null }, { status });

  const fetcher = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    const path = url.pathname.replace("/client/v4", "");
    state.calls.push(`${method} ${path}`);
    if (state.down) throw new TypeError("fetch failed");
    const bearer = new Headers(init.headers).get("authorization");
    const json = () => JSON.parse(String(init.body)) as Record<string, never>;

    if (path.startsWith("/pages/assets/")) {
      if (bearer !== "Bearer jwt-de-teste") return no(401);
      if (path.endsWith("check-missing")) return ok((json() as unknown as { hashes: string[] }).hashes.filter((hash) => !state.assets.has(hash)));
      if (path.endsWith("upload")) for (const { key, value } of json() as unknown as { key: string; value: string }[]) state.assets.set(key, Buffer.from(value, "base64").toString());
      return ok(null);
    }
    if (bearer !== `Bearer ${TOKEN}`) return no(401);
    const [, , account, area, ...rest] = path.split("/");
    if (account !== ACCOUNT) return no(403);

    if (area === "storage") {
      if (!state.kv) return no(403);
      const [, , id] = rest;
      if (!id) {
        if (method === "GET") return ok([]);
        const fresh = randomUUID();
        state.namespaces.set(fresh, []);
        return ok({ id: fresh });
      }
      const keys = state.namespaces.get(id);
      if (!keys) return no(404);
      const all = keys.filter(({ name }) => name.startsWith(url.searchParams.get("prefix") ?? ""));
      const start = Number(url.searchParams.get("cursor") ?? 0);
      const size = 2; // página pequena de propósito: a paginação precisa funcionar
      return ok(all.slice(start, start + size), { cursor: start + size < all.length ? String(start + size) : "" });
    }

    const [, name, what, id] = rest;
    if (!name) {
      if (method === "GET") return ok([]);
      const body = json() as unknown as { name: string; deployment_configs: { preview: { kv_namespaces?: { VISITAS: { namespace_id: string } } } } };
      state.projects.set(body.name, { namespace: body.deployment_configs.preview.kv_namespaces?.VISITAS.namespace_id ?? null });
      return ok({ name: body.name, subdomain: `${body.name}.pages.dev` });
    }
    const project = state.projects.get(name);
    if (!project) return no(404);
    if (what === "upload-token") return ok({ jwt: "jwt-de-teste" });
    if (what === undefined) {
      if (method === "PATCH") project.namespace = (json() as unknown as { deployment_configs: { preview: { kv_namespaces: { VISITAS: { namespace_id: string } } } } }).deployment_configs.preview.kv_namespaces.VISITAS.namespace_id;
      return ok({ name, subdomain: `${name}.pages.dev` });
    }
    if (method === "POST") {
      const form = init.body as FormData;
      const manifest = JSON.parse(String(form.get("manifest"))) as Record<string, string>;
      const html = state.assets.get(manifest["/index.html"] ?? "");
      if (html === undefined) return no(400, "asset missing");
      const bundle = form.get("_worker.bundle") as File | null;
      if (bundle && !state.workers) return no(400, "worker refused");
      const deployment = { id: randomUUID(), branch: String(form.get("branch")), html, headers: await (form.get("_headers") as File).text(), worker: bundle && (await bundle.text()) };
      state.deployments.unshift(deployment);
      return ok({ id: deployment.id });
    }
    if (method === "DELETE") {
      const target = state.deployments.find((one) => one.id === id);
      if (!target) return no(404);
      if (state.stubborn && state.deployments.find(({ branch }) => branch === target.branch) === target) return no(400, "active deployment");
      state.deployments = state.deployments.filter((one) => one !== target);
      return ok(null);
    }
    const page = Number(url.searchParams.get("page"));
    return ok(state.deployments.slice((page - 1) * 2, page * 2).map((one) => ({ id: one.id, deployment_trigger: { metadata: { branch: one.branch } } })), { total_pages: Math.ceil(state.deployments.length / 2) });
  };
  return { state, fetch: fetcher as typeof fetch };
}

export const ACCOUNT = "0123456789abcdef0123456789abcdef";
export const TOKEN = "token-de-teste-000000000000000000000000";
