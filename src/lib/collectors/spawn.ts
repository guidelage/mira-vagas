import { spawn } from "node:child_process";
import path from "node:path";
import type { Line, NormalizedOpportunity, Order } from "../../../services/collectors/types.ts";

/** O que uma fonte devolveu. Com anúncios, um erro no meio é coleta parcial, e não falha. */
export interface Report {
  ads: NormalizedOpportunity[];
  seen: number;
  /** Por que não veio nada. */
  error: string | null;
  /** O que faltou, quando o resto veio. */
  missing: string | null;
}

export type Collect = (order: Order) => Promise<Report>;

const TIMEOUT = 50_000;
const MAX_OUTPUT = 40_000_000;
/** O processo não recebe a chave de cifra nem o endereço do banco. Só o que a rede do Windows e a da empresa pedem. */
const PASSED = ["SystemRoot", "PATH", "TEMP", "TMP", "HOME", "USERPROFILE", "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "NODE_USE_ENV_PROXY", "NODE_EXTRA_CA_CERTS"];

interface Options {
  script?: string;
  timeout?: number;
}

/**
 * Roda uma fonte em um processo só dela e junta o que ela for mandando. Se passar
 * do tempo, o processo é encerrado e o que já chegou vale. Nunca lança.
 */
export function collectInProcess(order: Order, { script, timeout = TIMEOUT }: Options = {}): Promise<Report> {
  const file = script ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "services", "collectors", "cli.ts");
  return new Promise((resolve) => {
    const env = Object.fromEntries(PASSED.flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])));
    const child = spawn(process.execPath, [file], { env: env as NodeJS.ProcessEnv, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const ads: NormalizedOpportunity[] = [];
    const warnings: string[] = [];
    let seen = 0;
    let end: Extract<Line, { type: "end" }> | null = null;
    let stopped: string | null = null;
    let rest = "";
    let size = 0;

    const stop = (reason: string) => {
      stopped ??= reason;
      child.kill();
    };
    const timer = setTimeout(() => stop("O tempo acabou antes de ler tudo."), timeout);

    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      size += chunk.length;
      if (size > MAX_OUTPUT) return stop("A fonte devolveu dados demais.");
      const lines = (rest + chunk).split("\n");
      rest = lines.pop() ?? "";
      for (const text of lines) {
        const line = parse(text);
        if (line?.type === "ad") {
          ads.push(line.ad);
          seen = line.seen;
        } else if (line?.type === "warn") warnings.push(line.message);
        else if (line?.type === "end") end = line;
      }
    });
    child.stderr.setEncoding("utf8").on("data", (text: string) => console.error(`[${order.source}] ${text.slice(0, 2_000).trimEnd()}`));
    // Se o processo nem abriu ou já morreu, "close" ou "error" conta o que houve.
    child.stdin.on("error", () => {});
    child.on("error", () => finish("Não deu para abrir o leitor desta fonte."));
    child.on("close", () => finish(end ? null : (stopped ?? "O leitor desta fonte parou no meio.")));
    child.stdin.end(JSON.stringify(order));

    function finish(failure: string | null) {
      clearTimeout(timer);
      const problem = failure ?? end?.error ?? null;
      const missing = [...warnings, problem].filter((text) => text !== null).join(" ");
      resolve({
        ads,
        seen: Math.max(seen, end?.seen ?? 0),
        error: ads.length === 0 ? problem : null,
        missing: ads.length > 0 || !problem ? missing || null : null,
      });
    }
  });
}

function parse(text: string): Line | null {
  try {
    return JSON.parse(text) as Line;
  } catch {
    return null; // linha cortada quando o processo foi encerrado
  }
}
