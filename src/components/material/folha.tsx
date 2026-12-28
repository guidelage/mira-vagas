"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState, useTransition } from "react";
import {
  markSentAction,
  publishDossierAction,
  reopenMaterialAction,
  saveMaterialAction,
  writeMaterialAction,
} from "@/app/(app)/material/actions";
import { copyText } from "@/lib/copy";
import type { HostView } from "@/lib/dossier/host";
import type { Visits } from "@/lib/dossier/visits";
import { age } from "@/lib/format";
import { atsScore } from "@/lib/materials/ats";
import { findAvoided } from "@/lib/materials/avoid";
import { review, toText, type Line } from "@/lib/materials/lines";
import type { Channel, Piece, Workspace } from "@/lib/materials/types";
import { Divisa } from "../affect/divisa";
import { botao } from "../botao";
import { Seletor } from "../formulario";
import { Cabeca } from "./cabeca";
import { Documento } from "./documento";
import { LadoCurriculo, LadoDossie, LadoPerguntas, Recibo } from "./lado";
import { CANAIS } from "./rotulos";

const ESPERA = 700;
type Estado = "guardado" | "guardando" | "falhou";

interface Texto {
  subject: string;
  lines: Line[];
}

/**
 * Guarda sozinho, um pouco depois da última tecla, e uma gravação por vez, na ordem.
 * `descarregar` grava o que falta e espera: baixar, publicar e enviar passam por ele.
 */
function useGuardar(peca: Piece, texto: Texto) {
  const [estado, setEstado] = useState<Estado>("guardado");
  const pendente = useRef<Texto | null>(null);
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fila = useRef(Promise.resolve(true));

  const descarregar = () => {
    clearTimeout(relogio.current);
    fila.current = fila.current.then(async () => {
      const vez = pendente.current;
      if (!vez) return true;
      pendente.current = null;
      try {
        await saveMaterialAction(peca.id, { ...vez, writtenAt: peca.writtenAt });
        if (!pendente.current) setEstado("guardado");
        return true;
      } catch {
        pendente.current ??= vez;
        setEstado("falhou");
        return false;
      }
    });
    return fila.current;
  };
  const aoSair = useEffectEvent(() => void descarregar());
  useEffect(() => {
    const esconder = () => document.visibilityState === "hidden" && aoSair();
    document.addEventListener("visibilitychange", esconder);
    return () => {
      document.removeEventListener("visibilitychange", esconder);
      aoSair();
    };
  }, []);

  return {
    estado,
    descarregar,
    mudar(mudanca: Partial<Texto>) {
      pendente.current = { ...(pendente.current ?? texto), ...mudanca };
      setEstado("guardando");
      clearTimeout(relogio.current);
      relogio.current = setTimeout(descarregar, ESPERA);
    },
  };
}

function baixar(endereco: string) {
  const enlace = document.createElement("a");
  enlace.href = endereco;
  enlace.download = "";
  enlace.click();
}

export function Folha({
  mesa,
  peca,
  nome,
  erro,
  hospedagem,
  visitas,
  agora,
}: {
  mesa: Workspace;
  peca: Piece;
  nome: string;
  /** Por que a última tentativa de escrever de novo não deu. */
  erro: string | null;
  hospedagem: HostView;
  visitas: Visits | null;
  agora: string;
}) {
  const { opportunity, profile, header, facts, terms, avoid, ad } = mesa;
  const { kind } = peca;
  const travado = peca.status === "sent";
  const [texto, setTexto] = useState<Texto>({ subject: peca.subject ?? "", lines: peca.lines });
  const { estado, descarregar, mudar } = useGuardar(peca, texto);
  const [aviso, setAviso] = useState<string | null>(null);
  const [refazer, setRefazer] = useState(false);
  const [canal, setCanal] = useState<Channel>(peca.channel ?? mesa.channel);
  const [ocupado, iniciar] = useTransition();

  const editar = (mudanca: Partial<Texto>) => {
    setTexto((atual) => ({ ...atual, ...mudanca }));
    mudar(mudanca);
    setAviso(null);
  };
  const base = useMemo(() => ({ facts: new Map(facts.map((fato) => [fato.id, fato])), ad }), [facts, ad]);
  const corrido = toText(texto.lines);
  const ats = useMemo(() => atsScore(terms, corrido), [terms, corrido]);
  const semLastro = texto.lines.filter((line) => review(line, base).standing === "unproven").length;
  const proibidos = findAvoided(`${texto.subject}\n${corrido}`, avoid).length;
  const comAssunto = kind === "dossier" || peca.channel === "email";

  /** Grava o que falta e só então faz. */
  const fazer = (acao: () => Promise<string | null | void>) => {
    if (ocupado) return;
    setAviso(null);
    iniciar(async () => {
      try {
        if (!(await descarregar())) return;
        const recado = await acao();
        if (recado) setAviso(recado);
      } catch {
        setAviso("Não deu certo. Tente de novo.");
      }
    });
  };
  const copiar = (conteudo: string, dito: string) =>
    fazer(async () => {
      await copyText(conteudo);
      return dito;
    });
  const publicar = () => fazer(async () => Object.values((await publishDossierAction(peca.id)).errors ?? {})[0] ?? "No ar.");

  const mudou = peca.publishedAt !== null && (estado !== "guardado" || peca.updatedAt > peca.publishedAt);
  const principal =
    kind === "resume"
      ? { rotulo: "Baixar PDF", fazer: () => fazer(async () => baixar(`/material/${opportunity.id}/pdf`)) }
      : kind === "proposal"
        ? { rotulo: "Copiar texto", fazer: () => copiar([peca.channel === "email" && texto.subject, corrido].filter(Boolean).join("\n\n"), "Copiado.") }
        : peca.publicUrl && !mudou
          ? { rotulo: "Copiar link", fazer: () => copiar(peca.publicUrl ?? "", "Link copiado.") }
          : hospedagem.status === "on"
            ? { rotulo: peca.publicUrl ? "Atualizar página" : "Publicar", fazer: publicar }
            : { rotulo: "Ver prévia", fazer: () => fazer(async () => void window.open(`/p/${peca.slug}?eu`, "_blank", "noopener")) };

  const situacao =
    aviso ??
    (estado === "falhou"
      ? "O texto não foi guardado. Ele continua aqui: mude algo para tentar de novo."
      : [
          semLastro > 0 && `${semLastro} ${semLastro === 1 ? "linha sem prova" : "linhas sem prova"}`,
          proibidos > 0 && `${proibidos} ${proibidos === 1 ? "termo" : "termos"} da lista negra`,
          peca.publicUrl && mudou && "a página no ar está com a versão anterior",
        ]
          .filter(Boolean)
          .join(", "));

  const lado =
    kind === "resume" ? (
      <LadoCurriculo ats={ats} />
    ) : kind === "proposal" ? (
      <LadoPerguntas perguntas={peca.questions} vaga={opportunity.track === "job"} />
    ) : (
      <LadoDossie peca={peca} visitas={visitas} hospedagem={hospedagem} agora={agora} />
    );

  return (
    <>
      <div className="relative area mesa:min-h-0 flex-1 max-larga:mesa:overflow-y-auto mesa:px-2 larga:grid larga:gap-2 area-material">
        <section aria-label={nome} className="relative px-2 py-6 painel mesa:px-6 mesa:py-8 larga:min-h-0 larga:overflow-y-auto">
          <Documento
            lines={texto.lines}
            aoMudar={(lines) => editar({ lines })}
            base={base}
            proibidos={avoid}
            lista={facts}
            travado={travado}
            curriculo={kind === "resume"}
            cabeca={
              <>
                {kind !== "proposal" && <Cabeca perfilId={profile.id} header={header} travado={travado} />}
                {comAssunto && (
                  <div className="mb-4">
                    <label htmlFor="assunto" className="block px-2 text-meta font-semibold text-tinta-2">
                      {kind === "dossier" ? "Título da página" : "Assunto"}
                    </label>
                    <div data-texto={texto.subject} className="linha-doc text-secao">
                      <textarea
                        id="assunto"
                        rows={1}
                        maxLength={160}
                        readOnly={travado}
                        value={texto.subject}
                        onChange={(evento) => editar({ subject: evento.target.value.replace(/\n/g, " ") })}
                      />
                    </div>
                  </div>
                )}
              </>
            }
          />
        </section>
        <Divisa nome="material" rotulo="Largura do documento" className="max-larga:hidden!" />
        <aside aria-label="Sobre este material" className="relative @container grid content-start gap-6 border-linha px-4 py-6 max-mesa:border-t painel mesa:max-larga:mt-2 mesa:px-6 mesa:py-8 larga:min-h-0 larga:overflow-y-auto">
          {lado}
          <Recibo peca={peca} />
        </aside>
      </div>

      <div className="max-mesa:bg-superficie px-4 py-3 max-mesa:border-t max-mesa:border-linha max-mesa:sticky max-mesa:bottom-[calc(3.25rem+1px+max(0.25rem,env(safe-area-inset-bottom)))] max-mesa:pb-2 mesa:flex-none mesa:px-8 mesa:py-4">
        {refazer && (
          <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-linha pb-3">
            <p className="basis-full text-tinta-2">
              {travado ? "A IA escreve uma versão nova. A que você enviou fica guardada." : "A IA escreve de novo e o texto que está aqui se perde."}
            </p>
            {kind === "proposal" && (
              <Seletor name="canal" aria-label="Por onde vai" opcoes={CANAIS} defaultValue={canal} onChange={(valor) => setCanal(valor as Channel)} className="w-52" />
            )}
            <button type="button" aria-busy={ocupado} onClick={() => fazer(() => writeMaterialAction(opportunity.id, kind, kind === "proposal" ? canal : null))} className={botao("linha")}>
              Escrever
            </button>
            <button type="button" onClick={() => setRefazer(false)} className={botao("fantasma")}>
              Manter este
            </button>
          </div>
        )}
        <div className="mb-2 flex justify-between gap-4 text-meta">
          <p role="status" className={estado === "falhou" ? "text-erro" : "text-tinta-2"}>
            {situacao || erro}
          </p>
          <p className="flex-none text-tinta-3">
            {kind === "resume" && ats.score !== null && <span className="larga:hidden">Nota ATS {ats.score}. </span>}
            {travado && peca.sentAt ? `Enviada ${age(peca.sentAt, agora)}` : estado === "guardando" ? "Guardando" : estado === "guardado" ? "Guardado" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" aria-busy={ocupado} onClick={principal.fazer} className={botao("acao", "max-mesa:h-12 max-mesa:flex-1")}>
            {principal.rotulo}
          </button>
          {kind !== "dossier" &&
            (travado ? (
              <button type="button" onClick={() => fazer(() => reopenMaterialAction(peca.id))} className={botao("linha", "max-mesa:h-12")}>
                Editar de novo
              </button>
            ) : (
              <button type="button" onClick={() => fazer(() => markSentAction(opportunity.id))} className={botao("linha", "max-mesa:h-12 max-mesa:flex-1")}>
                Marcar enviada
              </button>
            ))}
          <button
            type="button"
            title="Escrever de novo"
            aria-expanded={refazer}
            onClick={() => setRefazer(!refazer)}
            className={botao("fantasma", "max-mesa:h-12 max-mesa:w-12 max-mesa:flex-none max-mesa:px-0!")}
          >
            <RotateCcw size={16} />
            <span className="max-mesa:sr-only">Escrever de novo</span>
          </button>
        </div>
      </div>
    </>
  );
}
