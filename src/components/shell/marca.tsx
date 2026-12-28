import { Simbolo } from "../simbolo";
import { Enlace } from "./enlace";
import { HOJE } from "./navegacao";

/** A marca leva sempre para Hoje, de qualquer tela. */
export function Marca({ className = "" }: { className?: string }) {
  return (
    <Enlace
      rota={HOJE.rota}
      title={`MiraVagas: ir para ${HOJE.rotulo}`}
      className={`flex min-h-10 items-center gap-2 rounded-controle px-2 transition-[background-color,scale] duration-120 ease-out hover:bg-rebaixo/50 active:scale-98 max-mesa:min-h-11 max-mesa:min-w-11 ${className}`}
    >
      <Simbolo />
      <span className="text-secao mesa:recolhida:sr-only">MiraVagas</span>
    </Enlace>
  );
}
