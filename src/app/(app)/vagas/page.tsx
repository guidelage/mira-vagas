import type { Metadata } from "next";
import { Mesa } from "@/components/vagas/mesa";
import { SemPerfil } from "@/components/sem-perfil";
import { loadChain } from "@/lib/ai/connections";
import { db } from "@/lib/db";
import { loadToday } from "@/lib/opportunities/today";
import { loadRadar } from "@/lib/radar";
import { requestTime } from "@/lib/request";
import { loadProfiles } from "@/lib/shell";

export const metadata: Metadata = { title: "Vagas" };

export default async function Vagas() {
  const agora = requestTime();
  const { active } = await loadProfiles();
  if (!active) return <SemPerfil agora={agora} titulo="Vagas" />;
  // A chave recomeça a mesa quando o perfil muda: corte, filtro e item aberto são de cada um.
  const [chegou, modelos] = await Promise.all([loadToday(db, active.id), loadChain(db, "triage")]);
  return <Mesa key={active.id} hoje={chegou} agora={agora} perfil={active} radar={loadRadar(active.id)} temIA={modelos.length > 0} />;
}
