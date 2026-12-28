import type { Metadata } from "next";
import { Esteira } from "@/components/esteira/esteira";
import { SemPerfil } from "@/components/hoje/sem-perfil";
import { loadChain } from "@/lib/ai/connections";
import { db } from "@/lib/db";
import { loadBoard } from "@/lib/opportunities/board";
import { loadRadar } from "@/lib/radar";
import { requestTime } from "@/lib/request";
import { loadProfiles } from "@/lib/shell";

export const metadata: Metadata = { title: "Esteira" };

export default async function PaginaEsteira() {
  const agora = requestTime();
  const { active } = await loadProfiles();
  if (!active) return <SemPerfil agora={agora} titulo="Esteira" />;
  const [itens, modelos] = await Promise.all([loadBoard(db, active.id), loadChain(db, "triage")]);
  return <Esteira key={active.id} itens={itens} agora={agora} perfil={active} radar={loadRadar(active.id)} temIA={modelos.length > 0} />;
}
