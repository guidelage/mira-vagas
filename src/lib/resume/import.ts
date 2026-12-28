import type { Deps } from "../ai/connections.ts";
import { runJob } from "../ai/run.ts";
import type { Db } from "../db/client.ts";
import { listProfiles } from "../profiles/profiles.ts";
import { extractionJob, type Draft } from "./extract.ts";

/** Nome provisório. Enquanto for este, a leitura pela IA pode trocar por um melhor. */
const PLACEHOLDER = "Currículo importado";
export const isPlaceholder = (name: string) => new RegExp(`^${PLACEHOLDER}( \\d+)?$`).test(name);

/**
 * Primeiro passo: o texto já fica salvo em um perfil. Se a IA faltar ou falhar
 * no segundo, a pessoa não precisa enviar o arquivo de novo.
 */
export async function createFromResume(db: Db, resume: string): Promise<string> {
  const name = await freeName(db, PLACEHOLDER);
  return (await db.profile.create({ data: { name, baseResume: resume }, select: { id: true } })).id;
}

/**
 * Segundo passo: a IA separa os fatos do currículo base. Só preenche o que está
 * vazio, e nunca repete um fato, então dá para rodar de novo sem medo.
 */
export async function buildProfile(db: Db, profileId: string, deps: Deps = {}): Promise<void> {
  const { baseResume } = await db.profile.findUniqueOrThrow({ where: { id: profileId }, select: { baseResume: true } });
  if (!baseResume) throw new TypeError("O perfil não tem currículo base.");
  await apply(db, profileId, await runJob(db, extractionJob(profileId, baseResume), deps));
}

async function apply(db: Db, profileId: string, draft: Draft): Promise<void> {
  // Lido depois da resposta: a pessoa pode ter mexido no perfil enquanto esperava.
  const profile = await db.profile.findUniqueOrThrow({
    where: { id: profileId },
    select: { name: true, focus: true, headline: true, location: true, searchQueries: true, skills: true, facts: { select: { claim: true, organization: true, startedOn: true } } },
  });
  const isEmpty = (list: unknown) => (list as unknown[]).length === 0;
  const key = (fact: { claim: string; organization: string | null; startedOn: string | null }) =>
    [fact.claim, fact.organization, fact.startedOn].join("|").toLocaleLowerCase("pt-BR");
  const known = new Set(profile.facts.map(key));
  const now = Date.now();

  await db.$transaction([
    db.profile.update({
      where: { id: profileId },
      data: {
        ...(draft.name && isPlaceholder(profile.name) && { name: await freeName(db, draft.name, profileId) }),
        // Só na primeira leitura, e se a pessoa ainda não escolheu.
        ...(isPlaceholder(profile.name) && profile.focus === "both" && { focus: draft.focus }),
        ...(profile.headline === null && { headline: draft.headline }),
        ...(profile.location === null && { location: draft.location }),
        ...(isEmpty(profile.searchQueries) && { searchQueries: draft.searchQueries }),
        ...(isEmpty(profile.skills) && { skills: draft.skills }),
      },
    }),
    db.factBankItem.createMany({
      data: draft.facts
        .filter((fact) => !known.has(key(fact)))
        // Um milissegundo de diferença mantém a ordem do currículo.
        .map((fact, i) => ({ ...fact, profileId, verifiedAt: null, createdAt: new Date(now + i) })),
    }),
  ]);
}

/** "Enfermagem", "Enfermagem 2"… No seletor só aparece o nome. */
async function freeName(db: Db, wanted: string, except?: string): Promise<string> {
  const taken = new Set(
    (await listProfiles(db)).filter(({ id }) => id !== except).map(({ name }) => name.toLocaleLowerCase("pt-BR")),
  );
  let name = wanted;
  for (let n = 2; taken.has(name.toLocaleLowerCase("pt-BR")); n++) name = `${wanted.slice(0, 56)} ${n}`;
  return name;
}
