import { PLUGINS } from "./index.ts";
import { run } from "./run.ts";
import type { Order } from "./types.ts";

/*
 * Um processo por fonte. O pedido entra em JSON pela entrada padrão; cada anúncio
 * sai em uma linha de JSON. Se este processo travar, estourar a memória ou cair, o
 * painel continua de pé e fica com o que já saiu. O protocolo não depende da
 * linguagem: um coletor em Python só precisa falar o mesmo.
 *
 *   echo '{"source":"remotive","access":null,"search":{…}}' | node services/collectors/cli.ts
 */

/** Antes de o painel encerrar o processo, para a resposta sair completa. */
const LIMIT = 45_000;

let input = "";
for await (const chunk of process.stdin.setEncoding("utf8")) input += String(chunk);
const order = JSON.parse(input) as Order;
await run(PLUGINS[order.source], order, (line) => process.stdout.write(`${JSON.stringify(line)}\n`), { signal: AbortSignal.timeout(LIMIT) });
