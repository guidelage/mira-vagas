import { FileUp, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { longDate } from "@/lib/format";
import type { ProfileSummary } from "@/lib/profiles/types";
import { botao } from "../botao";
import { Moldura } from "../moldura";
import { Abas } from "./abas";

/** Moldura da tela, abas dos perfis e a folha com rolagem própria. */
export function Pasta({
  perfis,
  ativo,
  aberto,
  resumo,
  agora,
  children,
}: {
  perfis: readonly ProfileSummary[];
  ativo: ProfileSummary | null;
  /** Perfil aberto. Sem nenhum, é a ficha de um perfil novo. */
  aberto: ProfileSummary | null;
  resumo: ReactNode;
  agora: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col mesa:h-full">
      <Moldura
        contexto={`${ativo ? `${ativo.name}, ` : ""}${longDate(agora)}${aberto?.sample ? ". Dados de exemplo." : ""}`}
        titulo="Perfis"
        resumo={resumo}
        className="w-full max-w-300"
        controles={
          aberto && (
            <div className="flex flex-wrap gap-2">
              <Link href="/perfis/importar" className={botao("linha")}>
                <FileUp size={16} />
                Importar currículo
              </Link>
              <Link href="/perfis/novo" className={botao("linha")}>
                <Plus size={16} />
                Novo perfil
              </Link>
            </div>
          )
        }
      />
      {perfis.length > 0 && <Abas perfis={perfis} ativo={ativo?.id} aberto={aberto?.id} />}
      <div className="relative flex-1 border-t border-linha bg-superficie mesa:min-h-0 mesa:overflow-y-auto mesa:[container-type:size]">
        {children}
      </div>
    </div>
  );
}
