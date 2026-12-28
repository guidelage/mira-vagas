import { db } from "@/lib/db";
import { checkCron, TASKS } from "@/lib/cron";

/** O máximo do plano grátis da Vercel. */
export const maxDuration = 300;

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** O agendador da Vercel chama com GET e `Authorization: Bearer <CRON_SECRET>`. */
export async function GET(request: Request, { params }: { params: Promise<{ tarefa: string }> }) {
  const gate = checkCron(request.headers.get("authorization"));
  if (gate === "unset") return reply({ ok: false, message: "Defina CRON_SECRET, com pelo menos 16 caracteres." }, 503);
  if (gate === "denied") return reply({ ok: false, message: "Segredo errado ou ausente." }, 401);
  const { tarefa } = await params;
  const task = Object.hasOwn(TASKS, tarefa) ? TASKS[tarefa] : undefined;
  if (!task) return reply({ ok: false, message: "Esta tarefa não existe." }, 404);
  try {
    return reply({ ok: true, ...(await task(db)) });
  } catch (error) {
    console.error("[cron]", error);
    return reply({ ok: false, message: "A tarefa parou no meio. O detalhe está no registro." }, 500);
  }
}
