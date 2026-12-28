import type { Line } from "../../../services/collectors/types.ts";
import type { Collect, Report } from "./spawn.ts";

/** Um pouco menos que o prazo do processo separado: aqui ninguém de fora encerra a leitura. */
const LIMIT = 45_000;

/**
 * A mesma leitura de `collectInProcess`, sem abrir outro processo. Só na nuvem: a função
 * da Vercel já é descartável, e o que uma fonte derrubasse seria só aquele pedido. Os
 * leitores são carregados na hora, então no computador da pessoa o painel continua sem eles.
 */
export const collectInline: Collect = async (order): Promise<Report> => {
  const [{ PLUGINS }, { run }] = await Promise.all([import("../../../services/collectors/index.ts"), import("../../../services/collectors/run.ts")]);
  const report: Report = { ads: [], seen: 0, error: null, missing: null };
  const missing: string[] = [];
  const read = (line: Line) => {
    if (line.type === "warn") return void missing.push(line.message);
    report.seen = Math.max(report.seen, line.seen);
    if (line.type === "ad") report.ads.push(line.ad);
    else if (line.error) missing.push(line.error);
  };
  await run(PLUGINS[order.source], order, read, { signal: AbortSignal.timeout(LIMIT) });
  const problem = missing.join(" ") || null;
  return report.ads.length > 0 ? { ...report, missing: problem } : { ...report, error: problem };
};
