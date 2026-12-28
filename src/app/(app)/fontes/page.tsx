import type { Metadata } from "next";
import { Fontes } from "@/components/fontes/fontes";
import { SemPerfil } from "@/components/hoje/sem-perfil";
import { loadSources, summarize } from "@/lib/collectors/status";
import { db } from "@/lib/db";
import { loadRadar } from "@/lib/radar";
import { requestTime } from "@/lib/request";
import { loadProfiles } from "@/lib/shell";

export const metadata: Metadata = { title: "Fontes" };

export default async function PaginaFontes() {
  const agora = requestTime();
  const { active } = await loadProfiles();
  if (!active) return <SemPerfil agora={agora} titulo="Fontes" />;
  const [fontes, { location }] = await Promise.all([
    loadSources(db, active, new Date(agora)),
    db.profile.findUniqueOrThrow({ where: { id: active.id }, select: { location: true } }),
  ]);
  return <Fontes key={active.id} fontes={fontes} estado={summarize(fontes)} radar={loadRadar(active.id)} agora={agora} perfil={active} local={location} />;
}
