"use client";

import { usePathname, useRouter } from "next/navigation";
import { switchProfileAction } from "@/app/(app)/actions";
import { Escolha } from "./escolha";

export function Perfil({ perfis, ativo }: { perfis: readonly { id: string; name: string }[]; ativo: string }) {
  const rota = usePathname();
  const router = useRouter();

  async function trocar(id: string) {
    await switchProfileAction(id);
    // Com o prontuário de outro perfil aberto, a escolha vale também para ele.
    if (/^\/perfis\/(?!novo$)/.test(rota)) router.push("/perfis");
  }

  return <Escolha rotulo="Perfil ativo" opcoes={perfis} ativo={ativo} trocar={trocar} falha="O perfil não foi trocado. Tente de novo." />;
}
