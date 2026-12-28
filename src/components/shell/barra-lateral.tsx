import type { ReactNode } from "react";
import type { Theme } from "@/lib/preferences";
import { Enlace } from "./enlace";
import { Marca } from "./marca";
import { GRUPOS, INICIO, type Destino } from "./navegacao";
import { Recolher } from "./recolher";
import { Tema } from "./tema";

const ITEM = "flex h-9 items-center gap-3 rounded-controle px-2 baixa:h-8 pointer-coarse:h-11 recolhida:justify-center recolhida:px-0";

/** Um número ao lado do nome, e o que ele conta para quem ouve a tela. */
export interface Contagem {
  total: number;
  texto: string;
  /** Espera a pessoa. Com a barra recolhida, e no celular, vira um ponto sobre o ícone. */
  novidade?: boolean;
}
export type Contagens = Partial<Record<string, Contagem>>;

/** O número está no nome da tela, para quem ouve, e na dica. */
export const Pendente = ({ className = "" }: { className?: string }) => <span aria-hidden="true" className={`absolute -top-0.5 -right-0.5 size-2 rounded-pilula bg-alerta ring-2 ring-fundo ${className}`} />;

function Item({ destino, contagem }: { destino: Destino; contagem?: Contagem }) {
  const { rotulo, icone: Icone, rota } = destino;
  return (
    <Enlace
      rota={rota}
      title={contagem ? `${rotulo}: ${contagem.total} ${contagem.texto}` : rotulo}
      className={`${ITEM} group relative text-tinta-2 hover:bg-rebaixo/60 aria-[current=page]:bg-rebaixo aria-[current=page]:shadow-contorno aria-[current=page]:font-semibold aria-[current=page]:text-tinta aria-[current=page]:before:absolute aria-[current=page]:before:left-0 aria-[current=page]:before:h-4 aria-[current=page]:before:w-1 aria-[current=page]:before:rounded-pilula aria-[current=page]:before:bg-acao`}
    >
      <span className="relative flex-none">
        <Icone size={20} className="group-aria-[current=page]:text-acao" />
        {contagem?.novidade && <Pendente className="hidden recolhida:block" />}
      </span>
      <span className="recolhida:sr-only">{rotulo}</span>
      {contagem && (
        <span className={`ml-auto text-meta tabular-nums recolhida:sr-only ${contagem.novidade ? "font-semibold text-acao" : "font-normal text-tinta-3"}`}>
          {contagem.total}
          <span className="sr-only"> {contagem.texto}</span>
        </span>
      )}
    </Enlace>
  );
}

function Menu({ contagens }: { contagens: Contagens }) {
  return (
    <nav aria-label="Principal" className="grid gap-4 baixa:gap-2">
      <Item destino={INICIO} contagem={contagens[INICIO.rota]} />
      {GRUPOS.map(({ titulo, destinos }) => (
        <section key={titulo} aria-label={titulo} className="recolhida:border-t recolhida:border-linha recolhida:pt-2">
          <p aria-hidden="true" className="px-2 pb-1 text-meta text-tinta-3 recolhida:hidden">
            {titulo}
          </p>
          {/* O recuo diz que a tela é de dentro do grupo. */}
          <ul className="grid gap-1 pl-3 recolhida:pl-0">
            {destinos.map((destino) => (
              <li key={destino.rota}>
                <Item destino={destino} contagem={contagens[destino.rota]} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}

export function BarraLateral({
  perfil,
  contagens,
  indicador,
  conta,
  tema,
  recolhida,
}: {
  /** O perfil que guia a busca. */
  perfil: ReactNode;
  /** Pela rota da tela. */
  contagens: Contagens;
  indicador: ReactNode;
  /** Quem está usando, no pé da barra. */
  conta: ReactNode;
  tema: Theme;
  recolhida: boolean;
}) {
  return (
    <aside className="relative flex h-full min-h-0 w-60 flex-col bg-fundo px-4 pt-6 pb-4 max-mesa:hidden recolhida:w-16 recolhida:px-3">
      <div className="flex min-h-10 flex-none items-center justify-between gap-2 recolhida:flex-col">
        <Marca />
        <Recolher inicial={recolhida} />
      </div>

      <div className="mt-4 mb-4 flex-none empty:mb-1 baixa:mt-4 baixa:mb-3">{perfil}</div>

      {/* Em janela baixa só o menu rola. O alto e o rodapé ficam presos nas pontas. */}
      <div className="relative -mx-4 min-h-10 menu-lateral flex-1 overflow-y-auto px-4 pt-1 pb-6 recolhida:-mx-3 recolhida:px-3">
        <Menu contagens={contagens} />
      </div>

      <div className="mt-auto grid flex-none gap-4 pt-4">
        <Tema inicial={tema} className="recolhida:flex-col recolhida:*:flex-none" />
        <div className="grid gap-1 border-t border-linha pt-2">
          {indicador}
          {conta}
        </div>
      </div>
    </aside>
  );
}
