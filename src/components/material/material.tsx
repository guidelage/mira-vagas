"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { HostView } from "@/lib/dossier/host";
import type { Visits } from "@/lib/dossier/visits";
import { materialHref, type MaterialKind, type Workspace } from "@/lib/materials/types";
import { Pensando } from "../affect/pensando";
import { botao } from "../botao";
import { Moldura } from "../moldura";
import { Segmentado } from "../segmentado";
import { Comecar } from "./comecar";
import { Folha } from "./folha";
import { nomeDaPeca } from "./rotulos";

const INTERVALO = 2_000;

export function Material({
  mesa,
  hospedagem,
  visitas,
  inicial,
  agora,
}: {
  mesa: Workspace;
  hospedagem: HostView;
  visitas: Visits | null;
  inicial: MaterialKind;
  agora: string;
}) {
  const { opportunity, profile, pieces, work } = mesa;
  const router = useRouter();
  const [kind, setKind] = useState(inicial);
  const vaga = opportunity.track === "job";
  const ordem: MaterialKind[] = vaga ? ["resume", "proposal", "dossier"] : ["proposal", "resume", "dossier"];
  const escrevendo = Object.values(work).some((um) => um?.running);

  useEffect(() => {
    if (!escrevendo) return;
    const relogio = setInterval(() => router.refresh(), INTERVALO);
    return () => clearInterval(relogio);
  }, [escrevendo, router]);

  const peca = pieces[kind];
  const andamento = work[kind];
  const nome = nomeDaPeca(kind, opportunity.track);

  return (
    <div className="flex flex-1 flex-col mesa:h-full">
      <Moldura
        contexto={
          <>
            {profile.name}
            {profile.sample && ". Dados de exemplo."}
          </>
        }
        titulo="Material"
        resumo={
          <>
            Para <strong className="font-semibold text-tinta wrap-anywhere">{opportunity.title}</strong>
            {opportunity.company && `, ${opportunity.company}`}
          </>
        }
        controles={
          <div className="flex w-full items-center gap-2">
            <Segmentado
              nome="peca"
              legenda="Qual material"
              opcoes={ordem.map((valor) => ({ valor, rotulo: nomeDaPeca(valor, opportunity.track) }))}
              valor={kind}
              aoMudar={(novo) => {
                setKind(novo);
                window.history.replaceState(null, "", materialHref(opportunity.id, novo));
              }}
              className="max-mesa:w-full mesa:*:min-w-24"
            />
            {opportunity.url && (
              <a href={opportunity.url} target="_blank" rel="noreferrer" aria-label={vaga ? "Abrir vaga" : "Abrir freela"} title={vaga ? "Abrir vaga" : "Abrir freela"} className={botao("linha", "w-10 flex-none px-0! max-mesa:w-11")}>
                <ExternalLink size={16} />
              </a>
            )}
          </div>
        }
      />
      {peca && !andamento?.running ? (
        <Folha
          // Uma versão nova da IA recomeça a folha; a tecla da pessoa, não.
          key={`${peca.id}-${peca.writtenAt}-${peca.status}`}
          mesa={mesa}
          peca={peca}
          nome={nome}
          erro={andamento?.error ?? null}
          hospedagem={hospedagem}
          visitas={visitas}
          agora={agora}
        />
      ) : (
        <div className="relative flex-1 area area-rola px-4 py-8 mesa:min-h-0 mesa:overflow-y-auto mesa:px-8">
          {andamento?.running ? (
            <>
              <div aria-hidden="true" className="absolute inset-x-0 -top-px h-0.5 overflow-hidden">
                <div className="andamento h-full w-1/3 bg-acao" />
              </div>
              <div>
                <p className="text-secao">
                  <Pensando key={kind} fases={[`Escrevendo ${nome.toLowerCase()}`]} />
                </p>
                <p className="mt-1 max-w-[60ch] text-tinta-2">
                  {andamento.notice ?? `${mesa.writer ? `${mesa.writer},` : "A IA"} está lendo o anúncio e ${mesa.facts.length === 1 ? "1 fato confirmado" : `${mesa.facts.length} fatos confirmados`}. Pode sair desta tela: ele fica guardado aqui e em Vagas.`}
                </p>
              </div>
            </>
          ) : (
            <Comecar key={kind} mesa={mesa} kind={kind} erro={andamento?.error ?? null} />
          )}
          <p className="mt-10">
            <Link href="/esteira" className={botao("fantasma", "-ml-2")}>
              Voltar à Esteira
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
