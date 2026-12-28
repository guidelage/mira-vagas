import type { Metadata } from "next";
import { TelaNovoPerfil } from "@/components/perfis/tela";
import { modelInCharge } from "@/lib/ai/view";
import { db } from "@/lib/db";
import { requestTime } from "@/lib/request";
import { loadProfiles } from "@/lib/shell";

export const metadata: Metadata = { title: "Importar currículo" };

export default async function PaginaImportar() {
  const [{ profiles, active }, leitor] = await Promise.all([loadProfiles(), modelInCharge(db, "extraction")]);
  return <TelaNovoPerfil perfis={profiles} ativo={active} leitor={leitor} soImportar agora={requestTime()} />;
}
