import type { ReactNode } from "react";
import type { Theme } from "@/lib/preferences";
import { Enlace } from "./enlace";
import { Marca } from "./marca";
import { GRUPOS, type Destino } from "./navegacao";
import { Recolher } from "./recolher";
import { Tema } from "./tema";

const ITEM = "flex h-10 items-center gap-2 rounded-controle px-2 recolhida:justify-center recolhida:px-0";

/** Um número ao lado do nome, e o que ele conta para quem ouve a tela. */
export interface Contagem {
  total: number;
  texto: string;
}
export type Contagens = Partial<Record<string, Contagem>>;

function Item({ destino, contagem }: { destino: Destino; contagem?: Contagem }) {
  const { rotulo, icone: Icone, rota } = destino;
  return (
    <Enlace
      rota={rota}
      title={rotulo}
      className={`${ITEM} group text-tinta-2 hover:bg-rebaixo/50 aria-[current=page]:bg-rebaixo aria-[current=page]:font-semibold aria-[current=page]:text-tinta`}
    >
      <Icone size={20} className="group-aria-[current=page]:text-acao" />
      <span className="recolhida:sr-only">{rotulo}</span>
      {contagem && (
        <span className="ml-auto text-meta font-normal text-tinta-3 recolhida:sr-only">
          {contagem.total}
          <span className="sr-only"> {contagem.texto}</span>
        </span>
      )}
    </Enlace>
  );
}

function Menu({ contagens }: { contagens: Contagens }) {
  return (
    <nav aria-label="Principal" className="grid gap-6 baixa:gap-2">
      {GRUPOS.map((grupo) => (
        <ul key={grupo[0]?.rota} className="grid gap-1">
          {grupo.map((destino) => (
            <li key={destino.rota}>
              <Item destino={destino} contagem={contagens[destino.rota]} />
            </li>
          ))}
        </ul>
      ))}
    </nav>
  );
}

export function BarraLateral({
  perfil,
  contagens,
  indicador,
  tema,
  recolhida,
}: {
  /** O seletor do perfil que guia a busca. */
  perfil: ReactNode;
  /** Pela rota da tela. */
  contagens: Contagens;
  indicador: ReactNode;
  tema: Theme;
  recolhida: boolean;
}) {
  return (
    <aside className="relative flex min-h-0 w-60 flex-col px-4 pt-6 pb-4 max-mesa:hidden recolhida:w-16 recolhida:px-3">
      <div className="flex min-h-10 flex-none items-center justify-between gap-2 recolhida:flex-col">
        <Marca />
        <Recolher inicial={recolhida} />
      </div>

      <div className="mt-6 mb-5 flex-none baixa:mt-4 baixa:mb-3">{perfil}</div>

      {/* Em janela baixa só o menu rola. O alto e o rodapé ficam presos nas pontas. */}
      <div className="relative -mx-4 min-h-10 menu-lateral flex-1 overflow-y-auto px-4 pt-1 pb-5 recolhida:-mx-3 recolhida:px-3">
        <Menu contagens={contagens} />
      </div>

      <div className="grid flex-none gap-4 pt-4">
        <Tema inicial={tema} className="recolhida:flex-col recolhida:*:flex-none" />
        <div className="border-t border-linha pt-2">{indicador}</div>
      </div>
    </aside>
  );
}
