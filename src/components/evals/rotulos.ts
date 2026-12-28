import type { Failure } from "@/lib/ai/errors";
import { cost, duration } from "@/lib/format";

/** Por que a primeira da ordem não atendeu. */
export const MOTIVOS: Partial<Record<Failure, string>> = {
  rate: "limite por minuto",
  quota: "cota do dia esgotada",
  credit: "conta sem crédito",
  key: "chave recusada",
  permission: "conta sem acesso ao modelo",
  model: "modelo fora do ar",
  size: "pedido grande demais para o plano",
  timeout: "demorou demais",
  offline: "sem conexão",
  provider: "provedor fora do ar",
};
export const usd = (micro: number) => cost(micro / 1_000_000);
export const tempo = (ms: number | null) => (ms === null ? "sem medida" : duration(ms));

/** Em contêiner estreito ficam os três campos que importam, e o resto desce para baixo do nome. */
export const SO_LARGO = "@max-2xl:hidden";
export const SO_ESTREITO = "block font-normal text-tinta-2 @2xl:hidden";
