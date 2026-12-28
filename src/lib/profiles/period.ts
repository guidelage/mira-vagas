/** Mês ou ano, como a pessoa lembra: "2019", "03/2019" ou "2019-03". Fora disso, `null`. */
export function parseMonth(text: string): string | null {
  const [, year] = /^(\d{4})$/.exec(text) ?? [];
  if (year) return valid(year);
  const [, before, after] = /^(\d{1,2})\/(\d{4})$/.exec(text) ?? [];
  if (before && after) return valid(after, before);
  const [, isoYear, isoMonth] = /^(\d{4})-(\d{2})$/.exec(text) ?? [];
  return isoYear && isoMonth ? valid(isoYear, isoMonth) : null;
}

function valid(year: string, month?: string): string | null {
  if (Number(year) < 1900 || Number(year) > 2100) return null;
  if (month === undefined) return year;
  return Number(month) >= 1 && Number(month) <= 12 ? `${year}-${month.padStart(2, "0")}` : null;
}

/** "2019-03" vira "03/2019"; "2019" fica como está. */
export function formatMonth(value: string): string {
  const [year, month] = value.split("-");
  return month ? `${month}/${year}` : value;
}

/** Compara só até onde os dois informam: 2019 e 03/2019 não se contradizem. */
export function endsBeforeStart(start: string, end: string): boolean {
  const known = Math.min(start.length, end.length);
  return end.slice(0, known) < start.slice(0, known);
}

/** "desde 2019", "03/2020 a 07/2024", "até 2018" ou "2024". */
export function formatPeriod(start: string | null, end: string | null): string | null {
  if (!start) return end && `até ${formatMonth(end)}`;
  if (!end) return `desde ${formatMonth(start)}`;
  return start === end ? formatMonth(start) : `${formatMonth(start)} a ${formatMonth(end)}`;
}
