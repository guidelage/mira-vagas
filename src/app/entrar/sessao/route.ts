import { isPassword, readPassword } from "@/lib/access/password";
import { issueSession, sessionCookie } from "@/lib/access/session";
import { createThrottle } from "@/lib/access/throttle";
import { inCloud } from "@/lib/cloud";

const throttle = createThrottle();
/** Na Vercel o endereço de quem pede é ela que escreve. Em casa ele pode ser inventado, e a conta é uma só. */
const origins = new Map<string, ReturnType<typeof createThrottle>>();
function throttleOf(request: Request) {
  const ip = inCloud() ? request.headers.get("x-real-ip") : null;
  if (!ip) return throttle;
  if (origins.size > 5_000) origins.clear();
  const own = origins.get(ip) ?? createThrottle();
  origins.set(ip, own);
  return own;
}
const go = (location: string, headers: Record<string, string> = {}) => new Response(null, { status: 303, headers: { location, "cache-control": "no-store", ...headers } });

/** Rota comum, e não Server Action: quem ainda não entrou não alcança ação nenhuma. */
export async function POST(request: Request) {
  const { password } = readPassword();
  if (!password) return go("/");
  // Outro site não pode tentar senhas usando o navegador de quem o visita.
  const origin = request.headers.get("origin");
  if (origin && URL.parse(origin)?.host !== request.headers.get("host")) return new Response(null, { status: 403 });
  const attempts = throttleOf(request);
  if (!attempts.take()) return go("/entrar?erro=espera");
  const form = Number(request.headers.get("content-length") ?? 0) <= 4_000 ? await request.formData().catch(() => null) : null;
  const attempt = form?.get("senha");
  if (typeof attempt !== "string" || !isPassword(attempt.trim(), password)) return go("/entrar?erro=senha");
  attempts.reset();
  const https = inCloud() || Boolean(request.headers.get("x-forwarded-proto")?.startsWith("https"));
  return go("/", { "set-cookie": sessionCookie(issueSession(password), https) });
}
