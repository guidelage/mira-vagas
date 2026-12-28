import type { Vote } from "@/lib/opportunities/feedback";
import type { ProfileRecord, ProfileSummary } from "@/lib/profiles/types";
import { Importar } from "./importar";
import { NovoPerfil } from "./novo";
import { Pasta } from "./pasta";
import { Prontuario } from "./prontuario";

function Resumo({ perfil }: { perfil: ProfileRecord }) {
  const total = perfil.facts.length;
  const aConferir = perfil.facts.filter((fato) => !fato.verifiedAt).length;
  if (total === 0) return <>Nenhum fato para comprovar</>;
  return (
    <>
      <strong className="font-semibold text-tinta">{total}</strong> {total === 1 ? "fato" : "fatos"}
      {aConferir === total ? (
        total === 1 ? ", falta conferir" : ", todos para conferir"
      ) : aConferir > 0 ? (
        <>
          {" e "}
          <strong className="font-semibold text-tinta">{aConferir}</strong> para conferir
        </>
      ) : total === 1 ? (
        ", conferido"
      ) : (
        ", todos conferidos"
      )}
    </>
  );
}

export function TelaPerfil({
  perfis,
  ativo,
  perfil,
  votos,
  leitor,
  agora,
}: {
  perfis: readonly ProfileSummary[];
  ativo: ProfileSummary;
  perfil: ProfileRecord;
  votos: readonly Vote[];
  leitor: string | null;
  agora: string;
}) {
  return (
    <Pasta perfis={perfis} ativo={ativo} aberto={perfil} resumo={<Resumo perfil={perfil} />} agora={agora}>
      {/* A chave fecha as edições abertas quando o perfil muda. */}
      <Prontuario key={perfil.id} perfil={perfil} ativo={perfil.id === ativo.id} votos={votos} leitor={leitor} agora={agora} />
    </Pasta>
  );
}

/** Importar vem primeiro; preencher à mão continua logo abaixo (CLAUDE.md, Zero Burocracia). */
export function TelaNovoPerfil({
  perfis,
  ativo,
  leitor,
  soImportar = false,
  agora,
}: {
  perfis: readonly ProfileSummary[];
  ativo: ProfileSummary | null;
  leitor: string | null;
  soImportar?: boolean;
  agora: string;
}) {
  const total = perfis.length;
  return (
    <Pasta
      perfis={perfis}
      ativo={ativo}
      aberto={null}
      resumo={total === 0 ? "Nenhum perfil cadastrado" : `${total} ${total === 1 ? "perfil cadastrado" : "perfis cadastrados"}`}
      agora={agora}
    >
      <div className="grid max-w-160 gap-8 px-4 py-6 mesa:p-8 mesa:pt-6">
        <Importar leitor={leitor} />
        {!soImportar && <NovoPerfil primeiro={total === 0} />}
      </div>
    </Pasta>
  );
}
