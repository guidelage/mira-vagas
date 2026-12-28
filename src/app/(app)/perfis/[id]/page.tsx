import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TelaPerfil } from "@/components/perfis/tela";
import { modelInCharge } from "@/lib/ai/view";
import { db } from "@/lib/db";
import { loadRecord } from "@/lib/profiles/profiles";
import { requestTime } from "@/lib/request";
import { loadProfiles } from "@/lib/shell";

export const metadata: Metadata = { title: "Perfis" };

export default async function PaginaPerfil({ params }: PageProps<"/perfis/[id]">) {
  const { id } = await params;
  const [{ profiles, active }, perfil, leitor] = await Promise.all([loadProfiles(), loadRecord(db, id), modelInCharge(db, "extraction")]);
  // Apagado, ou endereço antigo: volta para o perfil ativo.
  if (!active || !perfil) redirect("/perfis");
  return <TelaPerfil perfis={profiles} ativo={active} perfil={perfil} leitor={leitor} agora={requestTime()} />;
}
