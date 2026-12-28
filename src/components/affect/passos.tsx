/*
 * Adaptado de affectUI (MIT, Copyright (c) 2026 Florian Höller, adfects): progress-tracker-clean.
 * Reescrito com os tokens, os raios e o português do MiraVagas. Licença em THIRD_PARTY_NOTICES.md.
 */
import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";

export interface Passo {
  titulo: string;
  texto: string;
  href: string;
  feito: boolean;
  /** Não entra na conta: o MiraVagas trabalha sem ele. */
  opcional?: boolean;
}

/** O que falta ligar para o MiraVagas trabalhar inteiro. O próximo passo é o único que abre com o texto. */
export function Passos({ passos }: { passos: readonly Passo[] }) {
  const preciso = passos.filter(({ opcional }) => !opcional);
  const feitos = preciso.filter(({ feito }) => feito).length;
  const proximo = passos.findIndex(({ feito }) => !feito);
  return (
    <div>
      <div className="flex items-center gap-3">
        <div role="progressbar" aria-label="Passos prontos" aria-valuemin={0} aria-valuemax={preciso.length} aria-valuenow={feitos} className="h-1 flex-1 overflow-hidden rounded-pilula bg-rebaixo">
          <div className="h-full rounded-pilula bg-tinta" style={{ width: `${(feitos / preciso.length) * 100}%` }} />
        </div>
        <span className="text-meta text-tinta-2">
          {feitos} de {preciso.length}
        </span>
      </div>
      <ol className="mt-3 grid">
        {passos.map(({ titulo, texto, href, feito, opcional }, i) => (
          <li key={titulo}>
            {feito ? (
              <p className="flex min-h-10 items-center gap-3 text-tinta-2">
                <Check size={20} aria-hidden="true" className="text-ok" />
                {titulo}
                <span className="sr-only">, pronto</span>
              </p>
            ) : (
              <Link href={href} className="group -mx-2 flex min-h-10 items-start gap-3 rounded-segmento px-2 py-2 transition-[background-color] duration-120 hover:bg-acao-suave max-mesa:min-h-11">
                <span aria-hidden="true" className="flex size-5 flex-none items-center justify-center rounded-pilula border border-linha-campo text-legenda text-tinta-2">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={i === proximo ? "font-semibold" : ""}>{titulo}</span>
                  {opcional && <span className="text-meta text-tinta-3"> (opcional)</span>}
                  {i === proximo && <span className="block text-meta text-tinta-2">{texto}</span>}
                </span>
                <ArrowRight size={16} aria-hidden="true" className="mt-0.5 text-tinta-3 group-hover:text-acao" />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
