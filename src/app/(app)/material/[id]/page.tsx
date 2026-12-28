import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Material } from "@/components/material/material";
import { db } from "@/lib/db";
import { loadHost } from "@/lib/dossier/host";
import { loadVisits } from "@/lib/dossier/visits";
import { loadWorkspace } from "@/lib/materials/materials";
import { KINDS, mainKind } from "@/lib/materials/types";
import { requestTime } from "@/lib/request";

export const metadata: Metadata = { title: "Material" };

export default async function PaginaMaterial({ params, searchParams }: PageProps<"/material/[id]">) {
  const [{ id }, { peca }] = await Promise.all([params, searchParams]);
  const mesa = await loadWorkspace(db, id);
  if (!mesa) notFound();
  const { dossier } = mesa.pieces;
  const [hospedagem, visitas] = await Promise.all([loadHost(db), dossier && loadVisits(db, dossier.id)]);
  const inicial = KINDS.find((kind) => kind === peca) ?? mainKind(mesa.opportunity.track);
  return <Material key={id} mesa={mesa} hospedagem={hospedagem} visitas={visitas} inicial={inicial} agora={requestTime()} />;
}
