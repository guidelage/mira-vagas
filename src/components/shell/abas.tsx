import { Ellipsis } from "lucide-react";
import type { ReactNode } from "react";
import type { Theme } from "@/lib/preferences";
import { Enlace } from "./enlace";
import { ABAS, MAIS, type Destino } from "./navegacao";
import { Tema } from "./tema";

const ABA = "flex min-h-12 w-full flex-col items-center justify-center text-legenda";

const Aba = ({ destino: { rotulo, icone: Icone, rota } }: { destino: Destino }) => (
  <li>
    <Enlace rota={rota} className={`${ABA} text-tinta-2 aria-[current=page]:font-semibold aria-[current=page]:text-acao`}>
      <Icone size={20} />
      {rotulo}
    </Enlace>
  </li>
);

const Resto = ({ destino: { rotulo, icone: Icone, rota } }: { destino: Destino }) => (
  <li>
    <Enlace rota={rota} className="flex h-11 items-center gap-2 aria-[current=page]:font-semibold aria-[current=page]:text-acao">
      <Icone size={20} />
      {rotulo}
    </Enlace>
  </li>
);

/** Navegação do celular. "Mais" é um popover nativo: Esc e toque fora já fecham. */
export function Abas({ tema, perfil, indicador }: { tema: Theme; perfil: ReactNode; indicador: ReactNode }) {
  return (
    <>
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-linha bg-superficie px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] mesa:hidden"
      >
        <ul className="grid grid-cols-5">
          {ABAS.map((destino) => (
            <Aba key={destino.rota} destino={destino} />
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
        className="menu-flutuante inset-auto right-4 bottom-20 m-0 w-64 rounded-folha border border-linha bg-elevado p-4 text-tinta shadow-alta mesa:hidden"
      >
        {perfil}
        <ul className="my-4 grid">
          {MAIS.map((destino) => (
            <Resto key={destino.rota} destino={destino} />
          ))}
        </ul>
        <Tema inicial={tema} />
        <div className="mt-4 border-t border-linha pt-2">{indicador}</div>
      </div>
    </>
  );
}
