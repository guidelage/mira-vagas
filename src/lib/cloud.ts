/*
 * Onde o MiraVagas está rodando. Na nuvem sob demanda (Vercel) não há disco que dure, então
 * o que ele costuma criar sozinho no computador da pessoa vira variável obrigatória.
 */

type Env = Record<string, string | undefined>;

/** A Vercel põe VERCEL=1 no build e em execução; a outra é da AWS, que ela usa por baixo. */
export const inCloud = (env: Env = process.env): boolean => Boolean(env.VERCEL || env.AWS_LAMBDA_FUNCTION_NAME);

/** Falta uma variável no projeto. A mensagem diz qual e como resolver. */
export class CloudSetupError extends Error {
  override name = "CloudSetupError";
}
