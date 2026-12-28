import { FileUp, Plus } from "lucide-react";
import Link from "next/link";
import { longDate } from "@/lib/format";
import { botao } from "../botao";
import { Moldura } from "../moldura";

/** Banco recém-criado: sem perfil não há o que procurar. */
export function SemPerfil({ agora, titulo = "Hoje" }: { agora: string; titulo?: string }) {
  return (
    <div className="flex flex-1 flex-col mesa:h-full">
      <Moldura contexto={longDate(agora)} titulo={titulo} resumo="Nenhum perfil cadastrado" />
      <div className="grid flex-1 content-start justify-items-start gap-4 border-t border-linha bg-superficie px-4 py-8 mesa:px-10">
        <p className="max-w-[66ch] text-tinta-2">
          As oportunidades aparecem aqui quando houver um perfil para procurar por ele. O seu currículo já basta para começar.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/perfis/importar" className={botao("acao")}>
            <FileUp size={16} />
            Importar currículo
          </Link>
          <Link href="/perfis/novo" className={botao("linha")}>
            <Plus size={16} />
            Criar à mão
          </Link>
        </div>
      </div>
    </div>
  );
}
