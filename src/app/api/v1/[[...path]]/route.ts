import { after } from "next/server";
import { handleApi } from "@/lib/api/handle";
import { db } from "@/lib/db";

/** Coletar, dar nota e escrever seguem depois da resposta e passam dos 60 segundos que a Vercel dá por padrão. */
export const maxDuration = 300;

/** Uma rota só. O que existe está em lib/api/operations.ts, e a chave é conferida antes de tudo. */
const handler = (request: Request) => handleApi(request, { db, later: (job) => after(job) });

export { handler as GET, handler as POST };
