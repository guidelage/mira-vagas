import Link from "next/link";
import { aroundCutoff, byBand, bySource, type Judged, type Rate } from "@/lib/evals/calibration";
import { percent } from "@/lib/format";
import { botao } from "../botao";
import { Curva } from "./curva";
import { LINHA, NOME, NUMERO, Tabela } from "./tabela";

/** Abaixo disso, um voto sozinho ainda mexe muito na curva. */
const VOTOS_QUE_BASTAM = 30;

const votos = (quantos: number) => `${quantos} ${quantos === 1 ? "voto" : "votos"}`;

function Taxas({ primeira, linhas }: { primeira: string; linhas: readonly (Rate & { nome: string })[] }) {
  return (
    <Tabela legenda={`Aprovação por ${primeira.toLowerCase()}`} colunas={[{ titulo: primeira }, { titulo: "Nota média" }, { titulo: "Aprovadas" }, { titulo: "Taxa" }]}>
      <tbody>
        {linhas.map(({ nome, mean, up, total }) => (
          <tr key={nome} className={LINHA}>
            <th scope="row" className={NOME}>
              {nome}
            </th>
            <td className={NUMERO}>{mean}</td>
            <td className={NUMERO}>
              {up} de {total}
            </td>
            <td className={NUMERO}>{percent(up, total)}</td>
          </tr>
        ))}
      </tbody>
    </Tabela>
  );
}

/** Dá para confiar na nota? O retorno de um perfil contra o que a IA disse. */
export function Precisao({ votados, semNota, corte }: { votados: readonly Judged[]; semNota: number; corte: number }) {
  const { above, below } = aroundCutoff(votados, corte);
  if (votados.length === 0) {
    return (
      <section aria-labelledby="precisao" className="grid justify-items-start gap-4 rounded-folha bg-superficie p-4 shadow-contorno mesa:p-6">
        <h2 id="precisao" className="text-secao">
          Dá para confiar na nota?
        </h2>
        <p className="max-w-[66ch] text-tinta-2">
          A resposta sai do seu retorno. Marque em Vagas o que foi boa e o que foi má recomendação, e aqui aparece a curva que
          compara a nota da IA com o que você achou.
        </p>
        <Link href="/vagas" className={botao("linha")}>
          Ir para Vagas
        </Link>
      </section>
    );
  }
  return (
    <section aria-labelledby="precisao" className="rounded-folha bg-superficie p-4 shadow-contorno mesa:p-6">
      <h2 id="precisao" className="text-secao">
        Dá para confiar na nota?
      </h2>
      <div className="mt-4 grid gap-8 larga:grid-cols-[minmax(0,8fr)_minmax(0,4fr)] larga:gap-12">
        <Curva faixas={byBand(votados)} corte={corte} />
        <div className="max-larga:order-first">
          {above.total > 0 ? (
            <>
              <p className="text-numero">{percent(above.up, above.total)}</p>
              <p className="mt-1 max-w-[40ch]">
                de precisão: você aprovou {above.up} de {above.total} acima do corte {corte}.
              </p>
            </>
          ) : (
            <p className="max-w-[40ch]">Nenhum voto acima do corte {corte} ainda, então não há precisão para medir.</p>
          )}
          <p className="mt-4 max-w-[48ch] text-tinta-2">
            {below.total > 0 && `Abaixo do corte, aprovou ${below.up} de ${below.total}. `}
            {votados.length < VOTOS_QUE_BASTAM &&
              `Com ${votos(votados.length)}, cada um ainda mexe muito na curva. A partir de ${VOTOS_QUE_BASTAM} ela firma. `}
            {semNota > 0 && `${votos(semNota)} em anúncio sem nota ${semNota === 1 ? "ficou" : "ficaram"} de fora.`}
          </p>
        </div>
      </div>
      <div className="mt-8 grid items-start gap-8 mesa:grid-cols-2 mesa:gap-12">
        <Taxas primeira="Faixa de nota" linhas={byBand(votados).toReversed().map((faixa) => ({ ...faixa, nome: `${faixa.from} a ${faixa.to}` }))} />
        <Taxas primeira="Fonte" linhas={bySource(votados).map((fonte) => ({ ...fonte, nome: fonte.source }))} />
      </div>
    </section>
  );
}
