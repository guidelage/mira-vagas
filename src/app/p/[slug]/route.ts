import { db } from "@/lib/db";
import { localPage } from "@/lib/dossier/dossier";
import { HEADERS, POLICY, SANDBOX } from "@/lib/dossier/page";

/**
 * O dossiê neste endereço é a prévia da pessoa: traz o contato dela, então o proxy pede a sessão.
 * Para os outros, ele vai pela Cloudflare. "sandbox" tira a origem da página: ela não lê cookie
 * nem chama nada do MiraVagas.
 */
export async function GET(_request: Request, { params }: RouteContext<"/p/[slug]">) {
  const html = await localPage(db, (await params).slug);
  if (!html) return new Response("Esta página não existe mais.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", ...HEADERS } });
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": `${POLICY}; ${SANDBOX}`, ...HEADERS },
  });
}
