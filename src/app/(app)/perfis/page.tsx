import type { Metadata } from "next";
import { TelaNovoPerfil, TelaPerfil } from "@/components/perfis/tela";
import { modelInCharge } from "@/lib/ai/view";
import { db } from "@/lib/db";
import { loadVotes } from "@/lib/opportunities/feedback";
import { loadRecord } from "@/lib/profiles/profiles";
import { requestTime } from "@/lib/request";
import { loadProfiles } from "@/lib/shell";

export const metadata: Metadata = { title: "Perfis" };

/** O prontuário do perfil ativo. Os outros ficam em /perfis/[id]. */
export default async function Perfis() {
  const agora = requestTime();
  const [{ profiles, active }, leitor] = await Promise.all([loadProfiles(), modelInCharge(db, "extraction")]);
  const perfil = active && (await loadRecord(db, active.id));
  if (!perfil) return <TelaNovoPerfil perfis={profiles} ativo={active} leitor={leitor} agora={agora} />;
  const votos = await loadVotes(db, perfil.id);
  return <TelaPerfil perfis={profiles} ativo={active} perfil={perfil} votos={votos} leitor={leitor} agora={agora} />;
}
