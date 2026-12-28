import { Ellipsis } from "lucide-react";
import type { ReactNode } from "react";
import type { Theme } from "@/lib/preferences";
import { Pendente, type Contagens } from "./barra-lateral";
import { Enlace } from "./enlace";
import { ABAS, MAIS, type Destino } from "./navegacao";
import { Tema } from "./tema";

const ABA = "flex min-h-12 w-full flex-col items-center justify-center text-legenda";

const Aba = ({ destino: { rotulo, icone: Icone, rota }, contagem }: { destino: Destino; contagem?: Contagens[string] }) => (
  <li>
    <Enlace rota={rota} className={`${ABA} relative text-tinta-2 aria-[current=page]:before:absolute aria-[current=page]:before:-top-1.25 aria-[current=page]:before:h-0.75 aria-[current=page]:before:w-6 aria-[current=page]:before:rounded-pilula aria-[current=page]:before:bg-acao aria-[current=page]:font-semibold aria-[current=page]:text-acao`}>
      <span className="relative">
        <Icone size={20} />
        {contagem?.novidade && <Pendente />}
      </span>
      {rotulo}
      {contagem?.novidade && <span className="sr-only">, {contagem.total} {contagem.texto}</span>}
    </Enlace>
  </li>
);

const Resto = ({ destino: { rotulo, icone: Icone, rota } }: { destino: Destino }) => (
  <li>
    <Enlace rota={rota} className="flex h-11 items-center gap-3 aria-[current=page]:font-semibold aria-[current=page]:text-acao">
      <Icone size={20} />
      {rotulo}
    </Enlace>
  </li>
);

/** Navegação do celular. "Mais" é um popover nativo: Esc e toque fora já fecham. */
export function Abas({ tema, contagens, indicador, conta }: { tema: Theme; contagens: Contagens; indicador: ReactNode; conta: ReactNode }) {
  return (
    <>
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-10 bg-superficie border-t border-linha px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] mesa:hidden"
      >
        <ul className="grid grid-cols-5">
          {ABAS.map((destino) => (
            <Aba key={destino.rota} destino={destino} contagem={contagens[destino.rota]} />
          ))}
          <li>
            <button type="button" popoverTarget="mais" className={`${ABA} text-tinta-2`}>
              <Ellipsis size={20} />
              Mais
            </button>
          </li>
        </ul>
      </nav>
      <div
        id="mais"
        popover="auto"
        className="menu-flutuante inset-auto right-4 bottom-20 m-0 w-64 rounded-folha bg-elevado p-4 text-tinta shadow-alta mesa:hidden"
      >
        {MAIS.map(({ titulo, destinos }) => (
          <section key={titulo} aria-label={titulo} className="mb-3">
            <p aria-hidden="true" className="text-meta text-tinta-3">
              {titulo}
            </p>
            <ul className="grid pl-3">
              {destinos.map((destino) => (
                <Resto key={destino.rota} destino={destino} />
              ))}
            </ul>
          </section>
        ))}
        <Tema inicial={tema} />
        <div className="mt-4 border-t border-linha pt-2">
          {indicador}
          {conta}
        </div>
      </div>
    </>
  );
}
