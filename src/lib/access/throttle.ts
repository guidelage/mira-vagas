const FREE = 5;
export const WAIT = 60_000;

/**
 * Cinco tentativas e, daí em diante, uma por minuto, somando todos os aparelhos: o
 * endereço de quem tenta pode ser inventado. Quem já entrou não é afetado.
 */
export function createThrottle(now: () => number = Date.now) {
  let failures = 0;
  let last = 0;
  return {
    /** Conta a tentativa antes de conferir. `false` = ainda não pode tentar. */
    take(): boolean {
      if (failures >= FREE && now() - last < WAIT) return false;
      failures++;
      last = now();
      return true;
    },
    reset() {
      failures = 0;
    },
  };
}
