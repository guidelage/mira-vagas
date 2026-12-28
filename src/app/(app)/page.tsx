import type { Metadata } from "next";
import type { Passo } from "@/components/affect/passos";
import { HojeSemPerfil, TelaHoje } from "@/components/hoje/hoje";
import { loadConnections } from "@/lib/ai/connections";
import { summarize } from "@/lib/collectors/status";
import { db } from "@/lib/db";
import { loadHost } from "@/lib/dossier/host";
import { aroundCutoff, loadJudged } from "@/lib/evals/calibration";
import { waitingForYou } from "@/lib/home";
import { loadBoard } from "@/lib/opportunities/board";
import { countAboveCutoff, loadToday } from "@/lib/opportunities/today";
import type { ProfileSummary } from "@/lib/profiles/types";
import { loadRadar } from "@/lib/radar";
import { requestTime } from "@/lib/request";
import { countUnverified, loadHealth, loadProfiles } from "@/lib/shell";

export const metadata: Metadata = { title: "Hoje" };

async function carregar(perfil: ProfileSummary) {
  const [chegou, itens, saude, semConferir, fatos, acima, { judged }] = await Promise.all([
    loadToday(db, perfil.id),
    loadBoard(db, perfil.id),
    loadHealth(perfil),
    countUnverified(perfil.id),
    db.factBankItem.count({ where: { profileId: perfil.id } }),
    countAboveCutoff(db, perfil),
    loadJudged(db, perfil.id),
  ]);
  return {
    fatos,
    dia: {
      perfil,
      itens,
      esperando: waitingForYou(chegou, perfil.cutoff, semConferir),
      acima,
      fontes: summarize(saude),
      precisao: aroundCutoff(judged, perfil.cutoff).above,
      radar: loadRadar(perfil.id),
    },
  };
}

/** O começo do dia. Não grava nada: junta o que as outras telas já sabem. */
export default async function Hoje() {
  const agora = requestTime();
  const { active } = await loadProfiles();
  const [conexoes, hospedagem, dados] = await Promise.all([loadConnections(db), loadHost(db), active && carregar(active)]);
  const passos: Passo[] = [
    { titulo: "Criar ou importar um perfil de carreira", texto: "O currículo que você já usa preenche quase tudo.", href: "/perfis/importar", feito: active !== null },
    { titulo: "Confirmar os fatos no Banco de Fatos", texto: "Só o que você confirma entra no currículo e na proposta.", href: active ? "/perfis#banco-de-fatos" : "/perfis/importar", feito: dados !== null && dados.fatos > 0 && dados.dia.esperando.facts === 0 },
    { titulo: "Ligar uma chave de IA", texto: "Ela dá nota aos anúncios e escreve os rascunhos.", href: "/conexoes#chaves", feito: Object.values(conexoes.keys).some(Boolean) },
    { titulo: "Rodar a primeira coleta de vagas e freelas", texto: "Leva menos de um minuto e não gasta IA.", href: active ? "/fontes" : "/perfis/importar", feito: Boolean(dados?.dia.fontes.lastRun) },
    { titulo: "Ligar Cloudflare Pages", texto: "Para publicar dossiês em um endereço público.", href: "/conexoes#cloudflare", feito: hospedagem.status === "on", opcional: true },
  ];
  return dados ? <TelaHoje {...dados.dia} passos={passos} agora={agora} /> : <HojeSemPerfil passos={passos} agora={agora} />;
}
