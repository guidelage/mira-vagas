import type { LlmTask } from "../../generated/prisma/enums.ts";

/** Como a tela chama cada função. A busca do histórico procura por estes nomes. */
export const TASK_NAMES: Record<LlmTask, string> = {
  triage: "Dar nota a anúncio",
  extraction: "Ler currículo",
  material: "Escrever material",
  focus: "Ajustar a busca",
  agent: "Agente de fora",
  outreach: "Uso de versão antiga",
};
