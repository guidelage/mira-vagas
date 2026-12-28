import type { SourcesStatus } from "@/lib/collectors/status";
import { clock } from "@/lib/format";
import { Enlace } from "./enlace";

/** Um ponto e uma frase no pé da barra: quantas fontes respondem agora. Leva à tela que explica. */
export function Indicador({ fontes }: { fontes?: SourcesStatus | null }) {
  const estado = fontes?.total ? `${fontes.online} de ${fontes.total} fontes no ar` : "Nenhuma coleta ainda";
  const ultima = fontes?.lastRun ? `Última coleta às ${clock(fontes.lastRun)}` : null;
  const cor = !fontes?.total ? "bg-linha-campo" : fontes.online < fontes.total ? "bg-alerta" : "bg-ok";
  return (
    <Enlace
      rota="/fontes"
      title={[estado, ultima, "Abrir Fontes"].filter(Boolean).join(". ")}
      className="flex min-h-10 gap-2 rounded-controle px-2 py-2 text-meta text-tinta-2 transition-[background-color] duration-120 ease-out hover:bg-rebaixo/60 hover:text-tinta max-mesa:min-h-11 mesa:recolhida:justify-center mesa:recolhida:px-0"
    >
      <span aria-hidden="true" className={`mt-1.5 size-2 flex-none rounded-pilula ${cor}`} />
      <span className="mesa:recolhida:sr-only">
        {estado}
        {ultima && <span className="block text-tinta-3">{ultima}</span>}
      </span>
    </Enlace>
  );
}
