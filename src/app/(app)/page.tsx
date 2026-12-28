import type { Metadata } from "next";
import { Mesa } from "@/components/hoje/mesa";
import { SemPerfil } from "@/components/hoje/sem-perfil";
import { loadChain } from "@/lib/ai/connections";
import { db } from "@/lib/db";
import { loadToday } from "@/lib/opportunities/today";
import { loadRadar } from "@/lib/radar";
import { requestTime } from "@/lib/request";
import { loadProfiles } from "@/lib/shell";

export const metadata: Metadata = { title: "Hoje" };

export default async function Hoje() {
  const agora = requestTime();
  const { active } = await loadProfiles();
  if (!active) return <SemPerfil agora={agora} />;
  // A chave recomeça a mesa quando o perfil muda: corte, filtro e item aberto são de cada um.
  const [hoje, modelos] = await Promise.all([loadToday(db, active.id), loadChain(db, "triage")]);
  return <Mesa key={active.id} hoje={hoje} agora={agora} perfil={active} radar={loadRadar(active.id)} temIA={modelos.length > 0} />;
}
