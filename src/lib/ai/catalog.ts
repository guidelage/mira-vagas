/*
 * Provedores, modelos e preços. Conferido em 26/12/2026 nas páginas de preço de
 * cada um (Groq em 27/12/2026, NVIDIA em 28/12/2026). Preço muda: ao atualizar, mude aqui e a data acima.
 */

export const PROVIDERS = ["anthropic", "openai", "gemini", "groq", "nvidia", "openrouter", "custom"] as const;
export type Provider = (typeof PROVIDERS)[number];

export const TASKS = ["extraction", "triage", "material"] as const;
export type Task = (typeof TASKS)[number];

/** Dólares por milhão de tokens, que é o mesmo que milionésimos de dólar por token. */
export interface Price {
  input: number;
  output: number;
}

export interface Model extends Price {
  id: string;
  name: string;
}

interface ProviderInfo {
  name: string;
  article: "a" | "o";
  /** Como as pessoas conhecem os modelos dele. */
  family: string;
  /** Onde criar a chave. */
  keysUrl: string;
  models: readonly Model[];
  /** Oferece muito mais modelos do que cabe aqui: a pessoa pode escrever o nome de outro. */
  open?: true;
  /** O que o MiraVagas usa se a pessoa não escolher: capricho para ler currículo, custo baixo para dar nota. */
  suggested: Record<Task, string>;
}

export const CATALOG: Record<Provider, ProviderInfo> = {
  anthropic: {
    name: "Anthropic",
    article: "a",
    family: "Claude",
    keysUrl: "https://platform.claude.com/settings/keys",
    models: [
      { id: "claude-opus-5-6", name: "Claude Opus 5.6", input: 4, output: 20 },
      { id: "claude-sonnet-5-6", name: "Claude Sonnet 5.6", input: 2, output: 10 },
      { id: "claude-haiku-5-5", name: "Claude Haiku 5.5", input: 0.1, output: 0.5 },
    ],
    suggested: { extraction: "claude-opus-5-6", triage: "claude-haiku-5-5", material: "claude-opus-5-6" },
  },
  openai: {
    name: "OpenAI",
    article: "a",
    family: "GPT",
    keysUrl: "https://platform.openai.com/api-keys",
    models: [
      { id: "gpt-6.2-sol", name: "GPT-6.2 Sol", input: 2, output: 10 },
      { id: "gpt-6.1-terra", name: "GPT-6.1 Terra", input: 1, output: 5 },
      { id: "gpt-6-luna", name: "GPT-6 Luna", input: 0.1, output: 0.5 },
    ],
    suggested: { extraction: "gpt-6.2-sol", triage: "gpt-6-luna", material: "gpt-6.2-sol" },
  },
  gemini: {
    name: "Google",
    article: "o",
    family: "Gemini",
    keysUrl: "https://aistudio.google.com/apikey",
    models: [
      { id: "gemini-4-neon", name: "Gemini 4 Neon", input: 3, output: 15 },
      { id: "gemini-helium", name: "Gemini Helium", input: 1.5, output: 7.5 },
      { id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite", input: 0.3, output: 2.5 },
    ],
    suggested: { extraction: "gemini-helium", triage: "gemini-3.5-flash-lite", material: "gemini-helium" },
  },
  groq: {
    name: "Groq",
    article: "a",
    family: "modelos abertos, com cota grátis",
    keysUrl: "https://console.groq.com/keys",
    models: [
      { id: "openai/gpt-oss-120b", name: "GPT-OSS 120B", input: 0.33, output: 0.71 },
      { id: "openai/gpt-oss-20b", name: "GPT-OSS 20B", input: 0.17, output: 0.36 },
    ],
    suggested: { extraction: "openai/gpt-oss-120b", triage: "openai/gpt-oss-120b", material: "openai/gpt-oss-120b" },
  },
  // O acesso é de avaliação, com créditos, e a NVIDIA não publica preço por token: por isso zero.
  nvidia: {
    name: "NVIDIA",
    article: "a",
    family: "modelos abertos, com créditos grátis",
    keysUrl: "https://build.nvidia.com/settings/api-keys",
    models: [
      { id: "nvidia/nemotron-3-ultra-550b-a55b", name: "Nemotron 3 Ultra", input: 0, output: 0 },
      { id: "moonshotai/kimi-k3.1-pro", name: "Kimi K3.1 Pro", input: 0, output: 0 },
      { id: "z-ai/glm-5.3-flash", name: "GLM 5.3 Flash", input: 0, output: 0 },
      { id: "nvidia/nemotron-3.5-lightning-30b-a3b", name: "Nemotron 3.5 Lightning", input: 0, output: 0 },
      { id: "qwen/qwen4-35b-a3b", name: "Qwen4 35B", input: 0, output: 0 },
    ],
    open: true,
    suggested: { extraction: "nvidia/nemotron-3-ultra-550b-a55b", triage: "qwen/qwen4-35b-a3b", material: "nvidia/nemotron-3-ultra-550b-a55b" },
  },
  openrouter: {
    name: "OpenRouter",
    article: "a",
    family: "vários modelos",
    keysUrl: "https://openrouter.ai/settings/keys",
    models: [
      { id: "anthropic/claude-opus-5.6", name: "Claude Opus 5.6", input: 4, output: 20 },
      { id: "openai/gpt-6.2-sol", name: "GPT-6.2 Sol", input: 2, output: 10 },
      { id: "google/gemini-helium", name: "Gemini Helium", input: 1.5, output: 7.5 },
      { id: "anthropic/claude-haiku-5.5", name: "Claude Haiku 5.5", input: 0.1, output: 0.5 },
      { id: "openai/gpt-6-luna", name: "GPT-6 Luna", input: 0.1, output: 0.5 },
    ],
    suggested: { extraction: "anthropic/claude-opus-5.6", triage: "anthropic/claude-haiku-5.5", material: "anthropic/claude-opus-5.6" },
  },
  // Endereço, modelo e preço vêm da pessoa e ficam na conexão (connections.ts).
  custom: { name: "Endereço próprio", article: "o", family: "compatível com OpenAI", keysUrl: "", models: [], suggested: { extraction: "", triage: "", material: "" } },
};

const inSentence = (provider: Provider) => (provider === "custom" ? "endereço próprio" : CATALOG[provider].name);
/** "A Anthropic", "O Google": começo de frase. */
export const theProvider = (provider: Provider) => `${CATALOG[provider].article.toUpperCase()} ${inSentence(provider)}`;
/** "da Anthropic", "do Google" */
export const ofProvider = (provider: Provider) => `d${CATALOG[provider].article} ${inSentence(provider)}`;

/** Modelos que a Anthropic pode acionar sozinha quando o escolhido recusa. Só entram na conta do custo. */
const FALLBACK_PRICES: Record<string, Price> = {
  "claude-opus-5": { input: 5, output: 25 },
  "claude-opus-4-8": { input: 5, output: 25 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-sonnet-5": { input: 2, output: 10 },
};

export const findModel = (provider: Provider, id: string): Model | undefined =>
  CATALOG[provider]?.models.find((model) => model.id === id);

export const fallbackPrice = (model: string): Price | undefined => FALLBACK_PRICES[model];

export const costMicroUsd = (price: Price, tokensIn: number, tokensOut: number) =>
  Math.ceil(tokensIn * price.input + tokensOut * price.output);

/** Uso típico de cada tarefa, para a tela dar uma ideia do custo antes da primeira chamada. */
const TYPICAL: Record<Task, { tokensIn: number; tokensOut: number; times: number }> = {
  extraction: { tokensIn: 4_000, tokensOut: 6_000, times: 1 },
  triage: { tokensIn: 2_500, tokensOut: 400, times: 100 },
  material: { tokensIn: 5_000, tokensOut: 3_000, times: 1 },
};

/** Em dólares: um currículo, um material ou cem anúncios. */
export function typicalCost(task: Task, price: Price): number {
  const { tokensIn, tokensOut, times } = TYPICAL[task];
  return (costMicroUsd(price, tokensIn, tokensOut) * times) / 1_000_000;
}

/** De quem é a chave, pelo começo dela. A ordem importa: as três primeiras começam com "sk-". */
const PREFIXES: [RegExp, Provider][] = [
  [/^sk-ant-/, "anthropic"],
  [/^sk-or-/, "openrouter"],
  [/^sk-/, "openai"],
  [/^(AIza|AQ\.)/, "gemini"],
  [/^gsk_/, "groq"],
  [/^nvapi-/, "nvidia"],
];

export const detectProvider = (key: string): Provider | null => PREFIXES.find(([prefix]) => prefix.test(key))?.[1] ?? null;
