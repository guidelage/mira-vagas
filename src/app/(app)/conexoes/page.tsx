import type { Metadata } from "next";
import { headers } from "next/headers";
import { Painel } from "@/components/conexoes/painel";
import { loadConnections } from "@/lib/ai/connections";
import { planServer } from "@/lib/access/network";
import { readPassword } from "@/lib/access/password";
import { listAgentKeys } from "@/lib/api/keys";
import { listImported } from "@/lib/api/skills";
import { inCloud } from "@/lib/cloud";
import { hasRedditAccess } from "@/lib/collectors/access";
import { db } from "@/lib/db";
import { loadHost } from "@/lib/dossier/host";
import { loadWriting } from "@/lib/materials/style";
import { loadBlocklist } from "@/lib/opportunities/blocklist";
import { requestTime } from "@/lib/request";

export const metadata: Metadata = { title: "Conexões" };

export default async function Conexoes() {
  const [conexoes, bloqueados, reddit, escrita, hospedagem, agentes, skills] = await Promise.all([
    loadConnections(db),
    loadBlocklist(db),
    hasRedditAccess(db),
    loadWriting(db),
    loadHost(db),
    listAgentKeys(db),
    listImported(db),
  ]);
  const host = (await headers()).get("host") ?? "localhost:3001";
  const porta = /:\d+$/.exec(host)?.[0] ?? "";
  const { host: escuta, addresses, problem } = planServer(process.env.NODE_ENV === "production" ? "start" : "dev");
  // O agente costuma rodar no mesmo computador que o MiraVagas.
  const endereco = inCloud() ? `https://${host}` : `http://localhost${porta}`;
  return (
    <Painel
      conexoes={conexoes}
      bloqueados={bloqueados}
      reddit={reddit}
      escrita={escrita}
      hospedagem={hospedagem}
      agentes={agentes}
      skills={skills}
      endereco={endereco}
      rede={{
        nuvem: inCloud(),
        aberta: escuta === "0.0.0.0",
        comSenha: readPassword().password !== null,
        enderecos: addresses.map((endereco) => `http://${endereco}${porta}`),
        problema: problem,
      }}
      agora={requestTime()}
    />
  );
}
