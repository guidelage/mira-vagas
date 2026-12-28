import { db } from "@/lib/db";
import { parseEvent, recordVisit } from "@/lib/dossier/visits";

/** Abertura ou clique. Responde sempre igual: não conta a ninguém o que existe. */
export async function POST(request: Request, { params }: RouteContext<"/p/[slug]/evento">) {
  const size = Number(request.headers.get("content-length") ?? 0);
  const event = size <= 1_000 ? parseEvent(await request.text()) : null;
  if (event) await recordVisit(db, (await params).slug, event);
  return new Response(null, { status: 204 });
}
