/**
 * Roda uma vez, antes do primeiro pedido. O servidor da Vercel vive em UTC, e sem isto
 * "hoje", o teto do dia e as horas na tela virariam às 21h de Brasília. A Vercel reserva a
 * variável TZ, então o fuso vem de MIRA_FUSO.
 */
export async function register() {
  const { inCloud } = await import("./lib/cloud");
  if (process.env.NEXT_RUNTIME === "nodejs" && inCloud()) process.env.TZ = process.env.MIRA_FUSO?.trim() || "America/Sao_Paulo";
}
