/** Quando foi publicada. Os dias contam em horas corridas; o intervalo, em dias do calendário de quem olha. */
export const PERIODS = ["any", "1", "3", "7", "14", "30", "range"] as const;
export interface Period {
  kind: (typeof PERIODS)[number];
  /** "2026-12-01", inclusive. Vazio = sem começo. */
  from: string;
  to: string;
}

export const ANY_DATE: Period = { kind: "any", from: "", to: "" };

const DAY = 86_400_000;
const localDay = (iso: string) => {
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

/** Limita alguma coisa? Intervalo ainda sem data não limita. */
export const limits = ({ kind, from, to }: Period) => (kind === "range" ? from !== "" || to !== "" : kind !== "any");

export function inPeriod(period: Period, publishedAt: string, now: string): boolean {
  if (!limits(period)) return true;
  if (period.kind !== "range") return Date.parse(now) - Date.parse(publishedAt) <= Number(period.kind) * DAY;
  const day = localDay(publishedAt);
  return (period.from === "" || day >= period.from) && (period.to === "" || day <= period.to);
}
