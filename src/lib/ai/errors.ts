/** O que deu errado, em código estável. O texto é o que a pessoa lê. */
export type Failure =
  | "no_provider"
  | "key"
  | "permission"
  | "credit"
  | "cap"
  | "model"
  /** Limite por minuto: passa sozinho. */
  | "rate"
  /** A cota do dia acabou. */
  | "quota"
  /** O pedido não cabe no plano da conta. */
  | "size"
  /** A pessoa mandou parar. */
  | "stopped"
  | "offline"
  | "timeout"
  | "refusal"
  | "cut"
  | "format"
  /** O provedor não entendeu o pedido. */
  | "request"
  | "provider";

export interface Usage {
  tokensIn: number;
  tokensOut: number;
  costMicroUsd: number;
}

/** A mensagem vai para a tela e para o registro: frase inteira, e nunca a chave. */
export class AiError extends Error {
  override name = "AiError";
  readonly failure: Failure;
  /** Resposta que não serviu também é cobrada. */
  readonly usage: Usage | undefined;
  /** Quanto o provedor pediu para esperar, em milissegundos. */
  readonly retryAfter: number | undefined;
  constructor(failure: Failure, message: string, usage?: Usage, retryAfter?: number) {
    super(message);
    this.failure = failure;
    this.usage = usage;
    this.retryAfter = retryAfter;
  }
}
