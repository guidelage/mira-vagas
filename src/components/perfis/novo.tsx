"use client";

import { useRouter } from "next/navigation";
import { createProfileAction } from "@/app/(app)/perfis/actions";
import { Campo, Formulario, Seletor } from "../formulario";
import { CamposIdentidade } from "./identidade";
import { FOCOS } from "./rotulos";

/** Só o nome é preciso para começar. O resto se preenche no prontuário. */
export function NovoPerfil({ primeiro }: { primeiro: boolean }) {
  const router = useRouter();
  return (
    <section aria-labelledby="a-mao" className="border-t border-linha pt-8">
      <h2 id="a-mao" className="text-nota">
        Ou comece à mão
      </h2>
      <p className="mt-1 mb-6 max-w-[66ch] text-tinta-2">
        Um perfil é um jeito de procurar trabalho. Quem busca vaga de contabilidade e freela de planilha tem dois.
      </p>
      <Formulario
        rotulo="Novo perfil"
        variante="linha"
        focar={false}
        gravar={createProfileAction}
        aoGravar={({ id }) => router.push(`/perfis/${id}`)}
        aoCancelar={primeiro ? undefined : () => router.push("/perfis")}
        textoGravar="Criar perfil"
      >
        <CamposIdentidade />
        <Campo nome="focus" rotulo="O que procurar" ajuda="Dá para trocar depois, no próprio perfil.">
          {(atributos) => (
            <Seletor
              {...atributos}
              opcoes={{ both: FOCOS.both.nome, job: FOCOS.job.nome, gig: FOCOS.gig.nome }}
              defaultValue="both"
              className="max-w-64"
            />
          )}
        </Campo>
      </Formulario>
    </section>
  );
}
