import type { Metadata } from "next";
import { Custos } from "@/components/evals/custos";
import { Precisao } from "@/components/evals/precisao";
import { Moldura } from "@/components/moldura";
import { loadCapCents, spentToday } from "@/lib/ai/connections";
import { db } from "@/lib/db";
import { aroundCutoff, loadJudged } from "@/lib/evals/calibration";
import { loadAgentUsage } from "@/lib/evals/agents";
import { loadCalls, loadUsage } from "@/lib/evals/usage";
import { cost, longDate, money, percent } from "@/lib/format";
import { requestTime } from "@/lib/request";
import { loadProfiles } from "@/lib/shell";

export const metadata: Metadata = { title: "Evals e custos" };

const TRINTA_DIAS = 30 * 86_400_000;
const CHAMADAS = 30;

export default async function PaginaEvals() {
  const agora = requestTime();
  const { active } = await loadProfiles();
  const [{ judged, unscored }, gasto, tetoCents, linhas, { calls, total }, agentes] = await Promise.all([
    active ? loadJudged(db, active.id) : { judged: [], unscored: 0 },
    spentToday(db),
    loadCapCents(db),
    loadUsage(db, new Date(Date.parse(agora) - TRINTA_DIAS)),
    loadCalls(db, CHAMADAS),
    loadAgentUsage(db, new Date(Date.parse(agora) - TRINTA_DIAS)),
  ]);
  const { above } = aroundCutoff(judged, active?.cutoff ?? 0);
  const forte = "font-semibold text-tinta";

  return (
    <div className="flex flex-1 flex-col mesa:h-full">
      <Moldura
        contexto={`${active ? `${active.name}, ` : ""}${longDate(agora)}${active?.sample ? ". Votos de exemplo." : ""}`}
        titulo="Evals e custos"
        resumo={
          <>
            {above.total > 0 ? (
              <>
                <strong className={forte}>{percent(above.up, above.total)}</strong> de precisão
              </>
            ) : (
              "Sem votos para medir a precisão"
            )}
            {" e "}
            <strong className={forte}>{cost(gasto / 1_000_000)}</strong> gastos hoje, de {money({ amount: tetoCents / 100, currency: "USD" })}
          </>
        }
        className="w-full max-w-300"
      />
      <div className="relative flex-1 area area-rola mesa:min-h-0 mesa:overflow-y-auto">
        <div className="grid max-w-300 grid-cols-[minmax(0,1fr)] gap-2 p-2">
          {active && <Precisao votados={judged} semNota={unscored} corte={active.cutoff} />}
          <Custos gasto={gasto} tetoCents={tetoCents} linhas={linhas} chamadas={calls} total={total} agentes={agentes} />
        </div>
      </div>
    </div>
  );
}
