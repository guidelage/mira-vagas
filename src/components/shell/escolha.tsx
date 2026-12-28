"use client";

import { ChevronsUpDown } from "lucide-react";
import { useId, useOptimistic, useState, useTransition } from "react";

/** "Auditoria e Finanças" vira "AF". */
const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter((palavra) => /^\p{Lu}/u.test(palavra))
    .slice(0, 2)
    .map((palavra) => palavra[0])
    .join("") || nome.slice(0, 2).toUpperCase();

/**
 * O perfil que guia a busca. Um select nativo ocupa a caixa inteira, então teclado, leitor de tela e o
 * seletor do celular já funcionam. Com a barra recolhida sobram as iniciais.
 */
export function Escolha({
  rotulo,
  opcoes,
  ativo,
  trocar: gravar,
  falha,
  compacta = false,
}: {
  rotulo: string;
  opcoes: readonly { id: string; name: string }[];
  ativo: string;
  trocar: (id: string) => Promise<void>;
  /** O recado se a troca não for salva. */
  falha: string;
  /** No alto do celular: uma linha, sem o rótulo à vista. */
  compacta?: boolean;
}) {
  const campo = useId();
  const [falhou, setFalhou] = useState(false);
  const [trocando, iniciar] = useTransition();
  const [escolhido, escolher] = useOptimistic(ativo);
  const nome = opcoes.find(({ id }) => id === escolhido)?.name ?? "";

  function trocar(id: string) {
    setFalhou(false);
    iniciar(async () => {
      escolher(id);
      try {
        await gravar(id);
      } catch {
        setFalhou(true);
      }
    });
  }

  return (
    <div className={compacta ? "min-w-0" : undefined}>
      <div className="relative" title={nome}>
        <label
          htmlFor={campo}
          className={compacta ? "sr-only" : "pointer-events-none absolute top-2 left-3 z-1 text-legenda text-tinta-3 recolhida:mesa:sr-only"}
        >
          {rotulo}
        </label>
        <select
          id={campo}
          value={escolhido}
          aria-busy={trocando}
          onChange={(evento) => trocar(evento.target.value)}
          className={`seletor truncate rounded-controle bg-superficie pr-8 border border-linha-forte font-semibold ${compacta ? "h-11 max-w-full pl-3" : "h-14 w-full pt-6 pl-3 text-transparent recolhida:mesa:h-10 recolhida:mesa:p-0"}`}
        >
          {opcoes.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        {/* O select estilizado não põe reticências: o nome à vista é este. */}
        {!compacta && (
          <span aria-hidden="true" className="pointer-events-none absolute right-8 bottom-2 left-3 truncate font-semibold recolhida:mesa:hidden">
            {nome}
          </span>
        )}
        <span className="pointer-events-none absolute inset-y-px right-px flex items-center rounded-controle bg-superficie px-2 text-tinta-3 recolhida:mesa:hidden">
          <ChevronsUpDown size={16} aria-hidden="true" />
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden items-center justify-center text-meta font-semibold recolhida:mesa:flex"
        >
          {iniciais(nome)}
        </span>
      </div>
      <p role="status" className="text-meta text-erro not-empty:pt-2">
        {falhou && falha}
      </p>
    </div>
  );
}
