import { NextResponse, type NextRequest } from "next/server";
import { decide } from "@/lib/access/gate";
import { readPassword } from "@/lib/access/password";
import { SESSION_COOKIE } from "@/lib/access/session";
import { cloudProblems } from "@/lib/access/setup";

/** As variáveis não mudam enquanto o servidor vive: confere uma vez só. */
let problems: string[] | undefined;

/** Roda antes de tudo, inclusive das Server Actions. Sem `matcher` de propósito: rota nova nasce protegida. */
export function proxy(request: NextRequest) {
  const host = request.headers.get("host");
  problems ??= cloudProblems();
  const decision = decide(
    { method: request.method, path: request.nextUrl.pathname, host, session: request.cookies.get(SESSION_COOKIE)?.value },
    readPassword().password,
  );
  if (decision === "setup" || problems.length > 0) {
    return new NextResponse(`O MiraVagas ainda não abre. ${problems.join(" ")} Crie ou corrija em Settings, Environment Variables, no projeto da Vercel, e publique de novo.`, {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  if (decision === "pass") return NextResponse.next();
  if (decision === "away") {
    return new NextResponse("Este MiraVagas só abre no computador em que roda. Para usar em outro aparelho, crie uma senha com: npm run senha", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  if (request.method !== "GET" && request.method !== "HEAD") return new NextResponse("Entre com a senha do MiraVagas.", { status: 401 });
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0] ?? "http";
  return NextResponse.redirect(new URL("/entrar", `${proto}://${host}`), 303);
}
