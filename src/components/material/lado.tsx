"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { deleteDossierAction, pullVisitsAction, unpublishDossierAction } from "@/app/(app)/material/actions";
import type { HostView } from "@/lib/dossier/host";
import type { Visits } from "@/lib/dossier/visits";
import { age, cost, integer } from "@/lib/format";
import type { Ats, Term } from "@/lib/materials/ats";
import type { Piece } from "@/lib/materials/types";
import { botao } from "../botao";
import { Apagar } from "../formulario";

/** O número da tela: um só, de 46px. */
function Numero({ valor, de, children }: { valor: string; de: string; children: string }) {
  return (
    <div>
      <p className="flex items-baseline gap-2">
        <strong className="text-numero">{valor}</strong>
        <span className="text-tinta-2">{de}</span>
      </p>
      <p className="mt-1 max-w-[42ch] text-meta text-tinta-2">{children}</p>
    </div>
  );
}

function Termos({ titulo, itens, falta = false }: { titulo: string; itens: readonly Term[]; falta?: boolean }) {
  if (itens.length === 0) return null;
  return (
    <div>
      <h2 className="font-semibold">{titulo}</h2>
      <ul className={`mt-1 grid gap-0.5 ${falta ? "" : "text-tinta-2"}`}>
        {itens.map(({ label }) => (
          <li key={label} className="wrap-anywhere">
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LadoCurriculo({ ats: { score, found, missing } }: { ats: Ats }) {
  return (
    <>
      <Numero valor={score === null ? "–" : String(score)} de={score === null ? "sem termos para comparar" : "de 100, nota ATS"}>
        {score === null
          ? "O anúncio não tem texto suficiente para a conta."
          : "Quanto do que o anúncio procura já está no texto. Feita aqui, sem IA, e muda enquanto você escreve."}
      </Numero>
      <div className="grid gap-6 max-larga:@md:grid-cols-2">
        <Termos titulo="Ainda não aparecem" itens={missing.toSorted((a, b) => b.weight - a.weight)} falta />
        <Termos titulo="Já aparecem" itens={found} />
      </div>
      {missing.length > 0 && <p className="text-meta text-tinta-3">Só inclua o que for verdade.</p>}
    </>
  );
}

export function LadoPerguntas({ perguntas, vaga }: { perguntas: Piece["questions"]; vaga: boolean }) {
  if (perguntas.length === 0) return null;
  return (
    <div>
      <h2 className="text-secao">{vaga ? "Leve para a entrevista" : "Leve para a conversa"}</h2>
      <ol className="mt-3 grid gap-4">
        {perguntas.map(({ question, why }) => (
          <li key={question}>
            <p className="font-medium wrap-anywhere">{question}</p>
            {why && <p className="text-meta text-tinta-2 wrap-anywhere">{why}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function LadoDossie({ peca, visitas, hospedagem, agora }: { peca: Piece; visitas: Visits | null; hospedagem: HostView; agora: string }) {
  const { id, slug, tracked, publicUrl } = peca;
  // As visitas do endereço público ficam anotadas na Cloudflare até o MiraVagas ir buscar.
  useEffect(() => {
    if (tracked) void pullVisitsAction(id).catch(() => {});
  }, [id, tracked]);

  return (
    <>
      <Numero valor={integer(visitas?.opens ?? 0)} de={visitas?.opens === 1 ? "abertura" : "aberturas"}>
        {publicUrl && !tracked
          ? "A página no ar não conta visitas: falta a permissão Workers KV Storage no token da Cloudflare."
          : "Sem cookie e sem saber quem abriu. A mesma pessoa abrindo duas vezes conta duas. A sua prévia não conta."}
      </Numero>
      {visitas && visitas.clicks.length > 0 && (
        <div>
          <h2 className="font-semibold">Cliques</h2>
          <ul className="mt-1 grid gap-0.5">
            {visitas.clicks.map(({ target, total }) => (
              <li key={target} className="flex justify-between gap-4">
                <span className="min-w-0 wrap-anywhere">{target}</span>
                <span>{integer(total)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {visitas?.last && <p className="text-meta text-tinta-2">Última visita {age(visitas.last, agora)}</p>}
      <div className="grid gap-2">
        <h2 className="font-semibold">Endereço</h2>
        {publicUrl ? (
          <a href={publicUrl} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2 text-acao underline-offset-3 wrap-anywhere hover:underline mesa:min-h-0">
            {publicUrl.replace("https://", "")}
          </a>
        ) : (
          <p className="text-tinta-2">Só neste computador.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {hospedagem.status === "on" ? (
            <a href={`/p/${slug}?eu`} target="_blank" rel="noreferrer" className={botao("linha")}>
              Ver prévia
              <ExternalLink size={16} />
            </a>
          ) : (
            <Link href="/conexoes#cloudflare" className={botao("linha")}>
              Ligar Cloudflare
            </Link>
          )}
        </div>
      </div>
      <div className="grid justify-items-start gap-2 border-t border-linha pt-4">
        {publicUrl && (
          <Apagar rotulo="Tirar do ar" aviso="Quem abrir o link não vê mais a página. O texto e as visitas continuam aqui." apagar={() => unpublishDossierAction(id)} />
        )}
        <Apagar
          rotulo="Apagar dossiê"
          aviso={publicUrl ? "A página sai do ar, e o texto e as visitas somem daqui. Não dá para desfazer." : "O texto e as visitas somem. Não dá para desfazer."}
          apagar={() => deleteDossierAction(id)}
        />
      </div>
    </>
  );
}

/** Quem escreveu e quanto custou. */
export function Recibo({ peca: { written } }: { peca: Piece }) {
  if (!written) return null;
  return (
    <p className="text-meta text-tinta-3">
      Escrito por {written.model}. {integer(written.tokens)} tokens, {cost(written.costUSD)}.
    </p>
  );
}
