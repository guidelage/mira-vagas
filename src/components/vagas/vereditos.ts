import { startTransition, useOptimistic, useState } from "react";
import { saveVerdictAction } from "@/app/(app)/actions";
import type { Opportunity, Verdict } from "@/lib/opportunities/types";

const NADA_MARCADO: Record<string, Verdict | null> = {};

/** O 👍/👎 que a pessoa acabou de marcar, até o banco confirmar. Se falhar, volta sozinho ao que estava salvo. */
export function useVereditos() {
  const [marcados, marcar] = useOptimistic(NADA_MARCADO, (atuais, [id, veredito]: [string, Verdict | null]) => ({
    ...atuais,
    [id]: veredito,
  }));
  const [perdido, setPerdido] = useState<string | null>(null);

  /** O que a folha precisa para mostrar e receber o retorno de uma oportunidade. */
  return (item: Opportunity) => ({
    veredito: item.id in marcados ? (marcados[item.id] ?? null) : item.verdict,
    votoPerdido: perdido === item.id,
    aoJulgar(veredito: Verdict | null) {
      setPerdido(null);
      startTransition(async () => {
        marcar([item.id, veredito]);
        try {
          await saveVerdictAction(item.id, veredito);
        } catch {
          setPerdido(item.id);
        }
      });
    },
  });
}
