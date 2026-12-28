import { normalize } from "./opportunities/normalize.ts";

export const STATES: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo",
  GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba",
  PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul",
  RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

const CAPITALS: Record<string, string> = {
  "rio branco": "AC", maceio: "AL", macapa: "AP", manaus: "AM", salvador: "BA", fortaleza: "CE", brasilia: "DF", vitoria: "ES",
  goiania: "GO", "sao luis": "MA", cuiaba: "MT", "campo grande": "MS", "belo horizonte": "MG", belem: "PA", "joao pessoa": "PB",
  curitiba: "PR", recife: "PE", teresina: "PI", natal: "RN", "porto alegre": "RS", "porto velho": "RO", "boa vista": "RR",
  florianopolis: "SC", aracaju: "SE", palmas: "TO",
};

const BY_NAME = new Map(Object.entries(STATES).map(([code, name]) => [normalize(name), code]));

/** "Niterói, RJ" em partes. A última costuma ser o estado. */
const segments = (place: string) => place.split(/[,/|()]|\s[-–]\s/).map((part) => part.trim()).filter(Boolean);

/** A sigla do estado: escrita, por extenso ou pela capital. `null` se não dá para saber. */
export function stateOf(place: string | null): string | null {
  const parts = segments(place ?? "").reverse();
  for (const part of parts) if (part.toUpperCase() in STATES) return part.toUpperCase();
  for (const part of parts) {
    const code = BY_NAME.get(normalize(part)) ?? CAPITALS[normalize(part)];
    if (code) return code;
  }
  return null;
}

/** "Niterói" em "Niterói, RJ". Só o estado, por sigla, não é cidade. */
export const cityOf = (place: string | null): string | null => segments(place ?? "").find((part) => !(part.toUpperCase() in STATES)) ?? null;

/** A cidade e o estado do cabeçalho do currículo, perto do contato. Mais abaixo já seria de um emprego ou de uma escola. */
export function suggestPlace(resume: string | null): string | null {
  const header = (resume ?? "").slice(0, 400);
  for (const [, city, code] of header.matchAll(/(\p{Lu}[\p{L}.']+(?: (?:d[aeo]s? )?\p{Lu}[\p{L}.']+){0,4})\s*[,/–-]\s*([A-Z]{2})\b/gu)) {
    if (city && code && code in STATES) return `${city}, ${code}`;
  }
  return null;
}

/** Mesmo estado; sem o estado de um dos dois, mesma cidade. */
export function isNear(wanted: string, place: string): boolean {
  const states = [stateOf(wanted), stateOf(place)];
  if (states[0] && states[1]) return states[0] === states[1];
  const cities = new Set(segments(wanted).map(normalize));
  return segments(place).some((part) => cities.has(normalize(part)));
}

/** O anúncio fica no lugar citado? "RJ" vale o estado; "Niterói", a cidade ou o bairro com esse nome. */
export function isIn(wanted: string, place: string): boolean {
  const [name] = segments(wanted);
  if (!name) return false;
  if (name.toUpperCase() in STATES) return stateOf(place) === name.toUpperCase();
  const states = [segments(wanted).length > 1 ? stateOf(wanted) : null, stateOf(place)];
  if (states[0] && states[1] && states[0] !== states[1]) return false;
  return segments(place).some((part) => normalize(part) === normalize(name));
}

const FOREIGN = /\b(portugal|espanha|spain|alemanha|germany|franca|france|italia|italy|irlanda|ireland|reino unido|united kingdom|uk|estados unidos|united states|usa|eua|canada|australia|japao|japan|argentina|chile|uruguai|uruguay|holanda|netherlands)\b/;
/** Sem local informado, vale o Brasil. */
export const livesAbroad = (place: string | null) => FOREIGN.test(normalize(place ?? ""));

/** Só nomes: em anúncio de fora, "Boston, MA" não é o Maranhão. */
const OPEN = /\b(world ?wide|anywhere|global(ly)?|any (location|country)|all (locations|countries)|latam|latin america|south america|americas|brazil|brasil|sao paulo|rio de janeiro|belo horizonte|curitiba|florianopolis|porto alegre|recife|international)\b/;
const NOT_A_PLACE = /\b(remote|fully|100|only|first|friendly|ok|or|and|in|from|the|with|(us|usa|est|edt|et|american?) (time ?zones?|hours)|time ?zones?)\b/g;

/** Restrição de país de um anúncio de fora. "US only" e "Berlin" ficam fechados; "Worldwide" e vazio, abertos. */
export function openToBrazil(region: string): boolean {
  const text = normalize(region);
  return OPEN.test(text) || text.replace(NOT_A_PLACE, "").trim() === "";
}
