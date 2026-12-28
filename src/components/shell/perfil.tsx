"use client";

import { usePathname, useRouter } from "next/navigation";
import { switchProfileAction } from "@/app/(app)/actions";
import { Escolha } from "./escolha";

export function Perfil({ perfis, ativo, compacta }: { perfis: readonly { id: string; name: string }[]; ativo: string; compacta?: boolean }) {
  const rota = usePathname();
  const router = useRouter();

  async function trocar(id: string) {
    await switchProfileAction(id);
    // Com o prontuário de outro perfil aberto, a escolha vale também para ele.
    if (/^\/perfis\/(?!novo$)/.test(rota)) router.push("/perfis");
  }

  return <Escolha rotulo="Foco de busca" opcoes={perfis} ativo={ativo} compacta={compacta} trocar={trocar} falha="O foco de busca não foi trocado. Tente de novo." />;
}
