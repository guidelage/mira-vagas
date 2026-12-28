import assert from "node:assert/strict";
import { test } from "node:test";
import { profileFilter } from "./filters.ts";
import { createHttp, each, SourceError } from "./http.ts";
import { PLUGINS } from "./index.ts";
import { readProjects } from "./plugins/freelas99.ts";
import { toAd as toHimalayasAd } from "./plugins/himalayas.ts";
import { readFreelance, readHiring } from "./plugins/hackernews.ts";
import { readCards, readDetails, scopesOf } from "./plugins/linkedin.ts";
import { readFeed as readRedditFeed, toAd as toRedditAd } from "./plugins/reddit.ts";
import { readFeed } from "./plugins/weworkremotely.ts";
import { run } from "./run.ts";
import type { SourceId } from "./sources.ts";
import { areaQueries, portalQueries, relevance } from "./terms.ts";
import { calm, formatOf, locationOf, parseDay, parsePay, plainText, unglue } from "./text.ts";
import type { Access, Line, NormalizedOpportunity, Search } from "./types.ts";

const NOW = new Date("2026-12-27T15:00:00Z");
const HR: Search = {
  tracks: ["job"], queries: ["Analista de Recursos Humanos"], skills: ["eSocial", "Excel"], regimes: ["employee"],
  workModes: ["onsite", "hybrid"], location: "Niterói, RJ", maxAgeDays: 30, refusals: { terms: [], levels: [], places: [], floors: [] }, known: [],
};
const DEV: Search = {
  tracks: ["job", "gig"], queries: ["Automação com n8n", "Desenvolvedor Full Stack"], skills: ["TypeScript", "PostgreSQL", "Playwright"],
  regimes: [], workModes: ["remote"], location: "Curitiba, PR", maxAgeDays: 30, refusals: { terms: [], levels: [], places: [], floors: [] }, known: [],
};

const noSleep = async () => {};
type Reply = string | object | number;
/** Rede de mentira: a primeira regra que casa com o endereço responde. Número é status de erro. */
function network(rules: [RegExp, Reply | (() => Reply)][]) {
  const urls: string[] = [];
  const fake: typeof fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    const rule = rules.find(([pattern]) => pattern.test(url));
    const reply = typeof rule?.[1] === "function" ? (rule[1] as () => Reply)() : rule?.[1];
    if (reply === undefined) throw new TypeError(`sem resposta para ${url}`);
    // O construtor não aceita o 999 do LinkedIn, mas a rede entrega.
    if (typeof reply === "number") return Object.defineProperty(new Response("", { status: 400 }), "status", { value: reply });
    return new Response(typeof reply === "string" ? reply : JSON.stringify(reply));
  };
  return { fetch: fake, urls };
}

async function collectFrom(source: SourceId, search: Search, rules: Parameters<typeof network>[0], access: Access | null = null) {
  const { fetch, urls } = network(rules);
  const lines: Line[] = [];
  await run(PLUGINS[source], { source, search, access }, (line) => lines.push(line), { fetch, sleep: noSleep, now: NOW });
  const end = lines.at(-1);
  assert.equal(end?.type, "end");
  return {
    ads: lines.flatMap((line) => (line.type === "ad" ? [line.ad] : [])),
    warnings: lines.flatMap((line) => (line.type === "warn" ? [line.message] : [])),
    seen: end.type === "end" ? end.seen : 0,
    error: end.type === "end" ? end.error : null,
    urls,
  };
}

test("valor: moeda, período, faixa e o que não é salário", () => {
  const read = (text: string, track: "job" | "gig" = "job") => {
    const pay = parsePay(text, track);
    return pay && [pay.cents / 100, pay.currency, pay.period];
  };
  assert.deepEqual(read("R$ 6.000,00"), [6000, "BRL", "month"]);
  assert.deepEqual(read("De R$ 2.885,65 a R$ 3.200,00"), [2885.65, "BRL", "month"]);
  assert.deepEqual(read("$75k - $95k"), [75_000, "USD", "year"]);
  assert.deepEqual(read("$160k–$230k + 0.25%"), [160_000, "USD", "year"]);
  assert.deepEqual(read("$20-30/hr"), [20, "USD", "hour"]);
  assert.deepEqual(read("$76k-98k / $22-27/h"), [76_000, "USD", "year"]);
  assert.deepEqual(read("$3.5k–$5k/month"), [3500, "USD", "month"]);
  assert.deepEqual(read("Part-time | $25 USD/hour"), [25, "USD", "hour"]);
  assert.deepEqual(read("Budget: $500", "gig"), [500, "USD", "total"]);
  assert.deepEqual(read("€70,000"), [70_000, "EUR", "year"]);
  for (const none of ["a combinar", "Pretensão salarial", "CA$120k", "£50k", "401k", "US$ 300 per year"]) assert.equal(read(none), null, none);
});

test("texto: HTML vira parágrafo, título gritado fica calmo e data brasileira vira instante", () => {
  assert.equal(plainText("<p>Vaga&nbsp;&#8211; R&#38;D</p><ul><li>Fazer a folha</li><li>Gest&atilde;o</li></ul><script>x()</script>"), "Vaga – R&D\n\n- Fazer a folha\n- Gestão");
  assert.equal(unglue("Seja feliz.Somos uma rede (RJ).Usa Node.JS e 3.5 anos"), "Seja feliz. Somos uma rede (RJ). Usa Node.JS e 3.5 anos");
  assert.equal(calm("ANALISTA DE RH - RIO BONITO, RJ"), "Analista de RH - Rio Bonito, RJ");
  assert.equal(calm("ANALISTA DE RECURSOS HUMANOS - SP"), "Analista de Recursos Humanos - SP");
  assert.equal(calm("Analista de RH"), "Analista de RH");
  assert.equal(parseDay("07/12/2026", NOW), "2026-12-07T15:00:00.000Z");
  assert.equal(parseDay("Há 3 dias", NOW), "2026-12-24T15:00:00.000Z");
  assert.equal(parseDay("Hoje", NOW), NOW.toISOString());
  assert.equal(parseDay("em breve", NOW), null);
  assert.deepEqual([formatOf("employee", null, "hybrid"), formatOf(null, "Contrato", "remote"), formatOf(null, null, "onsite"), formatOf(null, null, null)], ["CLT, híbrido", "Contrato", "Presencial", null]);
  const where = (workMode: "remote" | "onsite", place: string | null, region: string | null) => locationOf({ workMode, place, region });
  assert.deepEqual([where("remote", null, "Worldwide"), where("remote", null, "LATAM only"), where("onsite", "Niterói, RJ", null)], ["Remoto", "Remoto, LATAM only", "Niterói, RJ"]);
});

test("relevância: sigla e inglês contam, cargo genérico não", () => {
  const hr = relevance(HR);
  const fits = (title: string, description: string | null = null) => hr({ title, description });
  for (const title of ["Assistente de RH", "HR Business Partner", "Coordenador(a) de Recursos Humanos", "ANALISTA DE GESTÃO DE PESSOAS", "Especialista eSocial"]) assert.ok(fits(title), title);
  for (const title of ["Analista Contábil", "Analista de Sistemas", "Chrome Developer", "Auxiliar de Cozinha"]) assert.ok(!fits(title), title);

  const welder = relevance({ ...HR, queries: ["Soldador de tubulação"], skills: [] });
  assert.ok(welder({ title: "Soldadora de Tubulações Industriais", description: null }));
  assert.ok(!welder({ title: "Encanador", description: "tubulação e soldador" }));

  const dev = relevance(DEV);
  assert.ok(dev({ title: "Build Zapier workflows", description: null }));
  assert.ok(dev({ title: "Várias vagas", description: "TypeScript, PostgreSQL e Playwright no dia a dia" }));
  assert.ok(!dev({ title: "Várias vagas", description: "TypeScript e React" }));
  assert.deepEqual(portalQueries({ ...HR, queries: ["Analista de Recursos Humanos", "analista de recursos humanos"] }), ["Analista de Recursos Humanos", "analista de RH"]);
  assert.deepEqual(
    areaQueries({ ...HR, queries: ["Analista de Folha de Pagamento Pleno", "Assistente de Recursos Humanos", "Analista de Recursos Humanos", "Redator", "Consultor"] }),
    ["Folha de Pagamento", "Recursos Humanos", "RH", "Redator", "Consultor"],
  );
});

test("filtro do perfil: vínculo, modalidade, lugar, idade e país", () => {
  const ad: NormalizedOpportunity = {
    track: "job", title: "Analista de RH", company: "Rede Aurora", url: "https://a.example/1", publishedAt: "2026-12-20T12:00:00Z", deadline: null,
    description: null, place: "Rio de Janeiro, RJ", workMode: "hybrid", regime: "employee", engagement: null, region: null, pay: null,
  };
  const hr = profileFilter(HR, NOW);
  const passes = (change: Partial<NormalizedOpportunity>) => hr({ ...ad, ...change });
  assert.ok(passes({}));
  assert.ok(passes({ workMode: null, regime: null, place: null }), "o que a fonte não diz não elimina");
  assert.ok(!passes({ place: "São Paulo, SP" }));
  assert.ok(!passes({ workMode: "remote" }));
  assert.ok(!passes({ regime: "contractor" }));
  assert.ok(!passes({ track: "gig" }));
  assert.ok(!passes({ publishedAt: "2026-11-01T12:00:00Z" }));
  assert.ok(!passes({ deadline: "2026-12-20T12:00:00Z" }));
  assert.ok(!passes({ url: "javascript:alert(1)" }));

  // Sem limite, a antiga entra; com sete dias, a de oito fica de fora.
  const aged = (maxAgeDays: number | null, days: number) => profileFilter({ ...HR, maxAgeDays }, NOW)({ ...ad, publishedAt: new Date(NOW.getTime() - days * 86_400_000).toISOString() });
  assert.deepEqual([aged(null, 200), aged(7, 6), aged(7, 8), aged(14, 8)], [true, true, false, true]);
  const taught = profileFilter({ ...HR, refusals: { terms: ["folha"], levels: ["internship"], places: ["Niterói"], floors: [{ cents: 200_000, currency: "BRL", period: "month" }] } }, NOW);
  assert.ok(taught(ad));
  for (const change of [{ title: "Analista de RH, Folha" }, { title: "Estágio em RH" }, { place: "Niterói, RJ" }, { pay: { cents: 189_400, currency: "BRL" as const, period: "month" as const } }]) assert.ok(!taught({ ...ad, ...change }), JSON.stringify(change));

  const remote = { ...ad, title: "Full Stack Developer", place: null, regime: null, workMode: "remote" as const };
  const dev = profileFilter(DEV, NOW);
  for (const region of ["", "Worldwide", "US or anywhere", "Americas & Europe", "LATAM", "Brazil"]) assert.ok(dev({ ...remote, region }), region);
  for (const region of ["US Only", "Boston, MA", "Europe", "CET ±2h", "UK"]) assert.ok(!dev({ ...remote, region }), region);
  assert.ok(profileFilter({ ...DEV, location: "Lisboa, Portugal" }, NOW)({ ...remote, region: "Europe" }));
});

test("cliente HTTP: insiste no que passa, respeita a espera e não insiste em recusa", async () => {
  let calls = 0;
  const waits: number[] = [];
  const flaky = createHttp({
    fetch: async () => (++calls < 3 ? new Response("", { status: 429, headers: { "retry-after": "2" } }) : new Response("ok")),
    sleep: async (ms) => void waits.push(ms),
  });
  assert.equal(await flaky.text("https://a.example"), "ok");
  assert.ok(waits.length === 2 && waits.every((ms) => ms >= 2_000 && ms < 2_400));

  const count = async (status: number, headers: Record<string, string> = {}) => {
    let tries = 0;
    const http = createHttp({ fetch: async () => (tries++, new Response("", { status, headers })), sleep: noSleep });
    const error = await http.text("https://a.example").catch((failure: unknown) => failure);
    assert.ok(error instanceof SourceError);
    return [tries, error.message];
  };
  assert.deepEqual(await count(403), [1, "A fonte recusou o acesso (HTTP 403)."]);
  assert.deepEqual(await count(503), [3, "A fonte está fora do ar (HTTP 503)."]);
  assert.deepEqual(await count(429, { "retry-after": "600" }), [1, "A fonte pediu para esperar (HTTP 429)."]);
});

test("buscas em lote: uma falha vira aviso; todas, vira erro", async () => {
  const warnings: string[] = [];
  const work = (bad: number) => async (n: number) => {
    if (n <= bad) throw new SourceError("Caiu.");
  };
  await each([1, 2, 3], work(1), (text) => warnings.push(text));
  assert.deepEqual(warnings, ["1 de 3 buscas ficaram sem resposta. Caiu."]);
  await assert.rejects(each([1, 2], work(2), () => {}), { message: "Caiu." });
});

test("Gupy: lê a API, junta buscas e troca nome de página por empresa", async () => {
  const job = (id: number, extra: object) => ({
    id, name: "Analista de RH", description: "Folha&nbsp;e admissão", careerPageName: "Rede Aurora", type: "vacancy_type_effective", publishedDate: "2026-12-20T12:00:00.000Z",
    applicationDeadline: "2027-01-20", workplaceType: "hybrid", city: "Niterói", state: "Rio de Janeiro", jobUrl: `https://rede-aurora.gupy.io/job/${id}?jobBoardSource=gupy_portal`, ...extra,
  });
  const { ads, seen, urls, warnings } = await collectFrom("gupy", HR, [
    [/jobName=analista\+de\+RH/, 500],
    [/jobs/, { data: [job(1, {}), job(2, { careerPageName: "Quem somos" }), job(3, { careerPageName: "Empresa Confidencial" }), job(4, { type: "vacancy_type_talent_pool" }), job(5, { state: "São Paulo" }), job(1, {})] }],
  ]);
  assert.deepEqual(ads.map(({ company, url }) => [company, url]), [
    ["Rede Aurora", "https://rede-aurora.gupy.io/job/1"], ["Rede Aurora", "https://rede-aurora.gupy.io/job/2"], [null, "https://rede-aurora.gupy.io/job/3"],
  ]);
  assert.deepEqual([ads[0]?.place, ads[0]?.workMode, ads[0]?.regime, ads[0]?.description], ["Niterói, RJ", "hybrid", "employee", "Folha e admissão"]);
  assert.equal(seen, 4);
  assert.ok(urls.every((url) => url.includes("state=Rio+de+Janeiro")));
  assert.match(warnings[0] ?? "", /^1 de 2 buscas/);
});

const VAGA = (id: number, title: string, place: string, date = "Há 2 dias") => `<li class="vaga odd"><header><div class="informacoes-header">
  <h2 class="cargo"><a class="link-detalhes-vaga" data-id-vaga="${id}" title="${title}" id="v${id}" href="/vagas/v${id}/analista">${title.replace("Recursos", "<mark>Recursos</mark>")}</a></h2>
  <span class="emprVaga">Confidencial</span><span class="nivelVaga">Pleno</span></div></header><div class="detalhes"><p>Cuidar de admissão&hellip;</p></div>
  <footer><div class="vaga-local"><i class="icon"></i> ${place} <div class="tooltip-place">e cidades próximas</div></div><span class="data-publicacao"><i></i>${date}</span></footer></li>`;

test("Vagas.com: lista, detalhe só do que interessa e aviso se a página mudar", async () => {
  const detail = `<div class="infoVaga"><ul><li><span>Faixa salarial</span><span>De R$ 4.500,00 a R$ 5.000,00</span></li></ul></div><span class="info-modelo-contratual" title="x"> Regime CLT </span>
    <script type="application/ld+json">{"@type":"JobPosting","description":"<p>Texto
inteiro</p>","validThrough":"2027-01-06","jobBenefits":"Vale-refeição"}</script>`;
  const list = `<ul>${VAGA(1, "Analista de Recursos Humanos", "Niterói / RJ")}${VAGA(2, "Analista de Recursos Humanos", "Curitiba / PR")}${VAGA(3, "Motorista", "Niterói / RJ")}</ul>`;
  const { ads, urls, seen } = await collectFrom("vagas", HR, [[/\/vagas\/v1/, detail], [/vagas-de-/, list]]);
  assert.equal(seen, 3);
  assert.equal(ads.length, 1);
  const [ad] = ads;
  assert.deepEqual([ad?.title, ad?.company, ad?.place, ad?.regime, ad?.description, ad?.pay], [
    "Analista de Recursos Humanos", null, "Niterói, RJ", "employee", "Texto inteiro\n\nBenefícios: Vale-refeição", { cents: 450_000, currency: "BRL", period: "month" },
  ]);
  assert.ok(ad?.deadline?.startsWith("2027-01-07T02:59"));
  assert.ok(urls.includes("https://www.vagas.com.br/vagas-de-analista-de-recursos-humanos-em-niteroi?ordenar_por=mais_recentes"));
  assert.ok(!urls.some((url) => /v[23]\//.test(url)), "o que não serve não gasta uma página a mais");

  const empty = await collectFrom("vagas", HR, [[/vagas-de-/, "<h1>Não encontramos resultados para a sua busca</h1>"]]);
  assert.deepEqual([empty.ads.length, empty.error], [0, null]);
  assert.match((await collectFrom("vagas", HR, [[/vagas-de-/, "<main>outra página</main>"]])).error ?? "", /página de busca mudou/);
  const noDetail = await collectFrom("vagas", HR, [[/\/vagas\/v1/, 404], [/vagas-de-/, list]]);
  assert.match(noDetail.ads[0]?.description ?? "", /^Nível: Pleno\. Cuidar de admissão…$/);
});

test("RioVagas: API, e a página de busca quando ela fecha", async () => {
  const post = {
    link: "https://riovagas.com.br/riovagas/coordenador/", date: "2026-12-26T21:20:50",
    title: { rendered: "Coordenador(a) de Recursos Humanos &#8211; Bares e Restaurantes &#8211; até R$ 6.000,00 &#8211; Icaraí" },
    content: { rendered: "<p><strong>Cargo:</strong> Coordenador<br/><strong>Regime de Contratação:</strong> CLT &#8211; Efetivo<br/><strong>Forma de Trabalho:</strong> Presencial<br/><strong>Bairro:</strong> Icaraí<br/><strong>Cidade:</strong> Niterói<br/><strong>Salário:</strong> R$ 6.000,00</p>" },
  };
  const api = await collectFrom("riovagas", HR, [[/wp-json/, [post]]]);
  const [ad] = api.ads;
  assert.deepEqual([ad?.title, ad?.company, ad?.place, ad?.workMode, ad?.regime, ad?.pay?.cents, ad?.publishedAt], [
    "Coordenador(a) de Recursos Humanos, Bares e Restaurantes", null, "Niterói, RJ", "onsite", "employee", 600_000, "2026-12-27T00:20:50.000Z",
  ]);

  const page = `<article class="vce-post"><header><h2 class="entry-title"><a href="${post.link}" title="x">Analista de RH &#8211; R$ 3.000,00 &#8211; Centro</a></h2></header>
    <time datetime="2026-12-26T21:20:50-03:00">26/12</time><p>Empresa do setor&#8230;</p></article>`;
  const fallback = await collectFrom("riovagas", HR, [[/wp-json/, 403], [/\?s=/, page]]);
  assert.deepEqual(fallback.ads.map(({ title, place, pay }) => [title, place, pay?.cents]), [["Analista de RH, Centro", "RJ", 300_000]]);
  assert.match((await collectFrom("riovagas", HR, [[/wp-json/, 403], [/\?s=/, "<main></main>"]])).error ?? "", /mudou/);
  const busy = await collectFrom("riovagas", HR, [[/wp-json/, 429], [/\?s=/, page]]);
  assert.deepEqual([busy.ads.length, busy.error], [0, "A fonte pediu para esperar (HTTP 429)."]);
});

test("Remotive e Remote OK: contrato é freela, país fechado sai e zero não é salário", async () => {
  const remotive = await collectFrom("remotive", DEV, [[/remotive/, { jobs: [
    { url: "https://remotive.com/remote-jobs/1", title: "Full-Stack Developer", company_name: "Lantern", job_type: "contract", publication_date: "2026-12-20T10:00:00", candidate_required_location: "Worldwide", salary: "$50-$75 /hour", description: "<p>Oi</p>" },
    { url: "https://remotive.com/remote-jobs/2", title: "Full-Stack Developer", company_name: "Lantern", job_type: "full_time", publication_date: "2026-12-20T10:00:00", candidate_required_location: "USA", salary: "", description: "" },
  ] }]]);
  assert.deepEqual(remotive.ads.map(({ track, engagement, pay }) => [track, engagement, pay]), [["gig", "Contrato", { cents: 5_000, currency: "USD", period: "hour" }]]);

  const ok = await collectFrom("remoteok", DEV, [[/remoteok/, [
    { legal: "Link back" },
    { date: "2026-12-26T10:00:00+00:00", company: "Sky &amp; Co", position: "Backend Engineer", location: "", url: "https://remoteok.com/remote-jobs/1", salary_min: 90_000, description: "x" },
    { date: "2026-12-26T10:00:00+00:00", company: "Acme", position: "Contract Lifecycle Developer", location: "Worldwide", url: "https://remoteok.com/remote-jobs/2", salary_min: 0, description: "x" },
  ]]]);
  assert.deepEqual(ok.ads.map(({ track, company, pay }) => [track, company, pay?.period ?? null]), [["job", "Sky & Co", "year"], ["job", "Acme", null]]);
  assert.equal((await collectFrom("remotive", { ...DEV, tracks: ["job"] }, [[/remotive/, { jobs: [] }]])).error, null);
  assert.match((await collectFrom("remoteok", DEV, [[/remoteok/, "<html>"]])).error ?? "", /formato esperado/);
});

test("Hacker News: lê o cabeçalho e separa quem contrata de quem procura", async () => {
  const hit = (text: string) => ({ objectID: "9", parent_id: 1, comment_text: text, created_at: "2026-12-16T08:00:00Z" });
  const hiring = (text: string) => readHiring(hit(text), NOW);
  const contract = hiring("Osean (YC S26) | Software Engineer &#x2F; AI | REMOTE (US) | Contract | $40/hour<p>We build.");
  assert.deepEqual([contract?.track, contract?.company, contract?.title, contract?.region, contract?.workMode, contract?.pay?.period], ["gig", "Osean", "Software Engineer / AI", "US", "remote", "hour"]);
  const both = hiring("Lab | Full Stack Lead (TS) | REMOTE | Full-time (Contractor) | USD 3,000/month");
  assert.deepEqual([both?.track, both?.title, both?.engagement, both?.region], ["job", "Full Stack Lead (TS)", "Tempo integral ou contrato", ""]);
  assert.equal(hiring("X | Engineer | HYBRID (Berlin) or REMOTE (CET ±2h)")?.region, "CET ±2h");
  assert.equal(hiring("Navi | San Francisco | Full-Time | On-Site")?.title, "Navi: várias vagas");
  for (const noise of ["Location: Abuja | Remote", "SEEKING WORK | Remote", "APPLICATIONS CLOSED | Acme | Dev", "Hi James,"]) assert.equal(hiring(noise), null, noise);

  const freelance = readFreelance(hit("SEEKING FREELANCER | Remote | n8n automation developer<p>Budget $900"), NOW);
  assert.deepEqual([freelance?.track, freelance?.title, freelance?.region], ["gig", "n8n automation developer", ""]);
  assert.equal(readFreelance(hit("SEEKING WORK | Remote | Developer"), NOW), null);

  const story = { objectID: "1", title: "Ask HN: Who is hiring? (December 2026)", created_at: "2026-12-01T16:00:00Z" };
  const comment = hit("Lab | Full Stack Lead | REMOTE");
  const full = await collectFrom("hackernews", DEV, [[/tags=story/, { hits: [story] }], [/tags=comment/, { hits: [comment, { ...comment, objectID: "10", parent_id: 9 }] }]]);
  assert.deepEqual(full.ads.map(({ url }) => url), ["https://news.ycombinator.com/item?id=9"]);
  const late = await collectFrom("hackernews", DEV, [[/tags=story/, { hits: [{ ...story, created_at: "2026-10-01T16:00:00Z" }] }]]);
  assert.match(late.error ?? "", /ainda não foi aberto/);
});

test("Reddit com o acesso da pessoa: API oficial, e só quem está contratando", async () => {
  const post = (title: string, selftext = "", extra: object = {}) => ({ title, selftext, permalink: "/r/x/1/", created_utc: 1_798_000_000, ...extra });
  const read = (title: string, sub = "forhire", text = "") => toRedditAd(post(title, text), sub, NOW);
  const hiring = read("[Hiring] n8n developer for CRM automation - $900");
  assert.deepEqual([hiring?.track, hiring?.title, hiring?.pay], ["gig", "N8n developer for CRM automation - $900", { cents: 90_000, currency: "USD", period: "total" }]);
  assert.equal(read("[HIRING] Editor (US only)")?.region, "US only");
  for (const title of ["[For Hire] n8n developer", "[Offer] I will build your site", "Full stack developer available for work", "Is freelancing dead?"]) assert.equal(read(title), null, title);
  assert.equal(read("Looking for the best agent framework", "AI_Agents", "Which one is better?"), null);
  assert.ok(read("Looking for someone to build an agent", "AI_Agents", "Paid, budget around $2k"));

  const listing = { data: { children: [{ data: post("[Hiring] Zapier automation expert") }] } };
  const access = { id: "abcdefghijkl", secret: "segredo-de-teste-1" };
  const full = await collectFrom("reddit", DEV, [[/access_token/, { access_token: "t" }], [/r\/hiring/, 500], [/r\//, listing]], access);
  assert.equal(full.ads.length, 1);
  assert.match(full.warnings[0] ?? "", /^1 de 4 buscas/);
  assert.match((await collectFrom("reddit", DEV, [[/access_token/, 401]], access)).error ?? "", /recusou o acesso guardado/);
});

/** Um post como o Atom da Reddit entrega: HTML escapado dentro do XML. */
const entry = (title: string, id: string, body: string) => `
  <entry><author><name>/u/alguem</name></author><category term="forhire" label="r/forhire"/>
  <content type="html">&lt;!-- SC_OFF --&gt;&lt;div class=&quot;md&quot;&gt;&lt;p&gt;${body}&lt;/p&gt; &lt;/div&gt;&lt;!-- SC_ON --&gt; &amp;#32; submitted by &amp;#32; /u/alguem</content>
  <id>t3_${id}</id><link href="https://www.reddit.com/r/forhire/comments/${id}/titulo_do_post/" />
  <updated>2026-12-26T10:00:00+00:00</updated><published>2026-12-26T09:00:00+00:00</published><title>${title}</title></entry>`;

test("Reddit sem acesso: o feed primeiro, o índice público se ela recusar, e aviso limpo se nenhum responder", async () => {
  const feed = `<feed xmlns="http://www.w3.org/2005/Atom">${entry("[Hiring] n8n automation &amp;amp; CRM", "abc1", "Budget: $400, R&amp;amp;D team")}${entry("[For Hire] I build sites", "abc2", "x")}</feed>`;
  const [post] = readRedditFeed(feed);
  assert.deepEqual([post?.title, post?.subreddit, post?.created_utc], ["[Hiring] n8n automation & CRM", "forhire", 1_798_275_600]);

  const direct = await collectFrom("reddit", DEV, [[/\.rss/, feed]]);
  assert.deepEqual([direct.ads.length, direct.urls.length, direct.error], [1, 1, null], "um pedido só para os quatro grupos");
  assert.deepEqual([direct.ads[0]?.url, direct.ads[0]?.description], ["https://www.reddit.com/r/forhire/comments/abc1/", "r/forhire\n\nBudget: $400, R&D team"]);
  assert.doesNotMatch(direct.urls.join(), /oauth|access_token/);

  const indexed = { data: [{ id: "abc1", title: "[Hiring] n8n automation", selftext: "Paid", created_utc: 1_798_200_000 }] };
  for (const refusal of [403, 429, 404, "<feed></feed>"]) {
    const backup = await collectFrom("reddit", DEV, [[/\.rss/, refusal], [/arctic-shift.*subreddit=forhire/, indexed], [/arctic-shift/, { data: [] }]]);
    assert.deepEqual([backup.ads[0]?.url, backup.ads.length, backup.warnings, backup.error], ["https://www.reddit.com/r/forhire/comments/abc1/", 1, [], null]);
    assert.equal(backup.urls.filter((url) => url.includes(".rss")).length, 1, "a recusa é aceita na primeira");
  }
  const partial = await collectFrom("reddit", DEV, [[/\.rss/, 429], [/subreddit=hiring/, 500], [/arctic-shift/, indexed]]);
  assert.match(partial.warnings[0] ?? "", /^1 de 4 buscas/);
  assert.match((await collectFrom("reddit", DEV, [[/\.rss/, 403], [/arctic-shift/, { data: null, error: "Technical difficulties" }]])).error ?? "", /recusou a leitura sem acesso/);
});

const card = (id: number, title: string, place: string, day = "2026-12-21") => `
  <li><div class="base-card relative job-search-card" data-entity-urn="urn:li:jobPosting:${id}">
    <a class="base-card__full-link absolute" href="https://br.linkedin.com/jobs/view/x-${id}?refId=a"><span class="sr-only">${title}</span></a>
    <h3 class="base-search-card__title">
      ${title}
    </h3><h4 class="base-search-card__subtitle"><a class="hidden-nested-link" href="/company/x">
      Rede Aurora Ltda</a></h4>
    <div class="base-search-card__metadata"><span class="job-search-card__location">${place}</span>
    <time class="job-search-card__listdate" datetime="${day}">6 days ago</time></div></div></li>`;
const vacancy = (text: string, kind = "Full-time", extra = "") => `<section>${extra}<div class="show-more-less-html__markup relative">${text}</div></section>
  <ul class="description__job-criteria-list"><li><span class="description__job-criteria-text description__job-criteria-text--criteria">${kind}</span></li></ul>`;

test("LinkedIn: lê o cartão e o texto da vaga, com lugar em português", () => {
  const [one, ...rest] = readCards(`${card(11, "ANALISTA DE RH", "Niterói, Rio de Janeiro, Brazil")}<li>propaganda</li>${card(12, "Analista de RH", "Brazil")}`, NOW);
  assert.deepEqual([one?.title, one?.company, one?.place, one?.url, one?.publishedAt.slice(0, 10)], ["Analista de RH", "Rede Aurora Ltda", "Niterói, RJ", "https://www.linkedin.com/jobs/view/11", "2026-12-21"]);
  assert.deepEqual([rest.length, rest[0]?.place], [1, null]);
  assert.equal(readCards(card(1, "RH", "Greater Porto Alegre"), NOW)[0]?.place, "Região de Porto Alegre, RS");

  const read = (page: string, title = "Analista de RH") => readDetails(page, title, NOW);
  assert.deepEqual(read(vacancy("<p>Folha e ponto.</p><p>Modelo de trabalho: h&iacute;brido</p><p>Contrata&ccedil;&atilde;o CLT</p>")), {
    description: "Folha e ponto.\n\nModelo de trabalho: híbrido\n\nContratação CLT", workMode: "hybrid", engagement: "Tempo integral", regime: "employee",
  });
  assert.equal(read(vacancy("Atender times remotos")).workMode, null, "citar times remotos não faz a vaga remota");
  assert.equal(read(vacancy("x", "Internship")).regime, "internship");
  assert.ok(Date.parse(read(vacancy("x", "Full-time", "No longer accepting applications")).deadline ?? "") < NOW.getTime());

  assert.deepEqual(scopesOf({ location: "Niterói, RJ", workModes: ["onsite", "hybrid"] }), [{ location: "Niterói, Rio de Janeiro, Brazil", remote: false, modes: "1,3" }]);
  assert.deepEqual(scopesOf({ location: "Curitiba, PR", workModes: ["remote"] }), [{ location: "Brazil", remote: true, modes: "2" }]);
  assert.deepEqual(scopesOf({ location: null, workModes: [] }).map(({ location, modes }) => [location, modes]), [["Brazil", ""], ["Brazil", "2"]]);
});

test("LinkedIn: poucas chamadas, para no limite e entrega o que já leu", async () => {
  const cards = Array.from({ length: 10 }, (_, i) => card(100 + i, `Analista de RH ${i}`, "Niterói, Rio de Janeiro, Brazil")).join("");
  const page = vacancy("Folha de pagamento.");
  const whole = await collectFrom("linkedin", HR, [[/seeMoreJobPostings/, cards], [/jobPosting\/1\d\d$/, page]]);
  assert.ok(whole.urls.length <= 14, String(whole.urls.length));
  assert.ok(whole.ads.length > 0 && whole.ads.every(({ description }) => description === "Folha de pagamento."), "sem texto o anúncio espera a próxima coleta");
  assert.match(whole.urls[0] ?? "", /location=Niter%C3%B3i%2C\+Rio\+de\+Janeiro%2C\+Brazil.*f_WT=1%2C3/);
  assert.deepEqual([whole.warnings, whole.error], [[], null]);

  let read = 0;
  const limited = await collectFrom("linkedin", HR, [[/seeMoreJobPostings/, cards], [/jobPosting/, () => (++read > 2 ? 429 : page)]]);
  assert.deepEqual([limited.ads.length, limited.error], [2, null]);
  assert.match(limited.warnings[0] ?? "", /limitou a leitura no meio.*429/);
  assert.equal(limited.urls.length, 4, "depois do limite nada mais é pedido");

  assert.match((await collectFrom("linkedin", HR, [[/linkedin/, 999]])).error ?? "", /recusou o acesso \(HTTP 999\)/);
  assert.match((await collectFrom("linkedin", HR, [[/linkedin/, "<html>authwall</html>"]])).error ?? "", /pediu login/);
});

test("endereço já guardado não é lido de novo, e defeito no leitor não vaza", async () => {
  const job = { url: "https://remotive.com/remote-jobs/1?utm_source=x", title: "Full Stack Developer", publication_date: "2026-12-20T10:00:00", candidate_required_location: "" };
  const known = await collectFrom("remotive", { ...DEV, known: ["https://remotive.com/remote-jobs/1"] }, [[/remotive/, { jobs: [job] }]]);
  assert.deepEqual([known.ads.length, known.seen], [0, 1]);

  const lines: Line[] = [];
  const quiet = console.error;
  console.error = () => {};
  await run({ id: "gupy", collect: () => Promise.reject(new TypeError("undefined is not a function")) }, { source: "gupy", search: HR, access: null }, (line) => lines.push(line));
  console.error = quiet;
  assert.deepEqual(lines, [{ type: "end", seen: 0, error: "O leitor desta fonte não entendeu a resposta." }]);
});

const GIG: Search = { ...DEV, tracks: ["gig"], workModes: [], location: null };
const project = (id: number, title: string, extra = "") => `
  <li class=" result-item " data-id="${id}" data-nome="${title}"><hgroup><h1 class="title"><a href="/project/projeto-${id}?fs=t">${title}</a></h1>
  <p class="item-text information">Web &amp; Software | Intermedi&aacute;rio | Publicado: <b class="datetime" cp-datetime="1798230345000"></b> |
  Tempo restante: <b class="datetime-restante" cp-datetime="1799526345000"></b> | Propostas: <b>16</b></hgroup>
  <div class="item-text description formatted-text" data-content="# Escopo<br/>**Integrar** o CRM &quot;Nuvem&quot;"></div>
  <p class="item-text habilidades"><a class="habilidade" href="/x">n8n</a><a class="habilidade" href="/y">API</a></p>${extra}</li>`;

test("99Freelas: projeto, prazo e habilidades; busca vazia não é falha, página mudada é", async () => {
  const [ad] = readProjects(project(7, "AUTOMA&Ccedil;&Atilde;O DE BOLETOS COM N8N"), NOW);
  assert.deepEqual(ad, {
    track: "gig", title: "Automação de Boletos com N8N", company: null, url: "https://www.99freelas.com.br/project/projeto-7",
    publishedAt: "2026-12-25T20:25:45.000Z", deadline: "2027-01-09T20:25:45.000Z",
    description: 'Escopo\nIntegrar o CRM "Nuvem"\n\nHabilidades: n8n, API.\n\nCategoria: Web & Software. Nível: Intermediário.',
    place: null, workMode: "remote", regime: null, engagement: "Projeto", region: null, pay: null,
  });
  const page = `<ul>${project(1, "Automação de atendimento")}${project(2, "Logo para padaria")}</ul>`;
  const found = await collectFrom("freelas99", GIG, [[/q=Automa/, page], [/99freelas/, "<p>nenhum projeto foi encontrado</p>"]]);
  assert.deepEqual([found.ads.map(({ title }) => title), found.seen, found.error, found.warnings], [["Automação de atendimento"], 2, null, []]);

  const half = await collectFrom("freelas99", GIG, [[/q=Automa/, page], [/99freelas/, 403]]);
  assert.deepEqual([half.ads.length, half.error], [1, null]);
  assert.match(half.warnings[0] ?? "", /1 de 2 buscas/);
  assert.match((await collectFrom("freelas99", GIG, [[/99freelas/, "<html>outra coisa</html>"]])).error ?? "", /mudou/);
});

test("Himalayas: contrato é freela, o país vai na busca e o valor só entra se fizer sentido", async () => {
  const job = { title: "Automation Engineer", companyName: "Acme", employmentType: "Contractor", locationRestrictions: ["Brazil"], description: "<p>Build</p><p>Originally posted on Himalayas</p>", pubDate: 1798340836, expiryDate: 1803524836, applicationLink: "https://himalayas.app/companies/acme/jobs/automation-engineer?utm_source=api" };
  const ad = toHimalayasAd({ ...job, minSalary: 25, currency: "USD", salaryPeriod: "hourly" }, NOW);
  assert.deepEqual([ad?.track, ad?.engagement, ad?.region, ad?.pay, ad?.description, ad?.url], ["gig", "Contrato", "Brazil", { cents: 2_500, currency: "USD", period: "hour" }, "Build", job.applicationLink]);
  assert.equal(toHimalayasAd({ ...job, employmentType: "Full Time" }, NOW)?.track, "job");
  for (const pay of [{ minSalary: 100, currency: "USD", salaryPeriod: "annual" }, { minSalary: 900, currency: "INR", salaryPeriod: "monthly" }, { minSalary: 900, currency: "USD", salaryPeriod: "weekly" }]) {
    assert.equal(toHimalayasAd({ ...job, ...pay }, NOW)?.pay, null);
  }
  assert.equal(toHimalayasAd({ ...job, applicationLink: undefined }, NOW), null);

  const { ads, urls } = await collectFrom("himalayas", GIG, [[/himalayas/, { jobs: [job, { ...job, title: "Automation Lead", locationRestrictions: ["India"], applicationLink: "https://himalayas.app/2" }] }]]);
  assert.deepEqual(ads.map(({ title }) => title), ["Automation Engineer"]);
  assert.ok(urls.length === 2 && urls.every((url) => /country=BR/.test(url) && /employment_type=Contractor/.test(url)));
});

test("We Work Remotely: RSS com empresa no título, país aberto e texto limpo", async () => {
  const item = (title: string, type: string, country: string, id: number) => `<item><title>${title}</title><region>Anywhere in the World</region><country>${country}</country><skills>Node.js</skills><type>${type}</type>
    <description>&lt;p&gt;&lt;strong&gt;Headquarters:&lt;/strong&gt; NY&lt;br /&gt;URL: https://a.example&lt;/p&gt;&lt;p&gt;R&amp;amp;D work&lt;/p&gt;&lt;p&gt;&lt;strong&gt;To apply:&lt;/strong&gt; link&lt;/p&gt;</description>
    <pubDate>Tue, 22 Dec 2026 18:58:07 +0000</pubDate><expires_at>Thu, 21 Jan 2027 18:58:07 +0000</expires_at><guid>https://weworkremotely.com/remote-jobs/${id}</guid></item>`;
  const feed = `<rss><channel>${item("Acme &amp; Co: Automation: n8n builder", "Contract", "🇧🇷 Brazil, 🇨🇱 Chile", 1)}${item("Beta: Automation Engineer", "Contract", "🇺🇸 United States of America", 2)}${item("Gama: Automation Lead", "Full-Time", "", 3)}</channel></rss>`;
  const [first, second] = readFeed(feed, NOW);
  assert.deepEqual([first?.company, first?.title, first?.track, first?.region, first?.description], ["Acme & Co", "Automation: n8n builder", "gig", "", "R&D work\n\nSkills: Node.js."]);
  assert.equal(second?.region, "United States of America");
  const { ads, seen } = await collectFrom("weworkremotely", GIG, [[/\.rss$/, feed]]);
  assert.deepEqual([ads.map(({ company }) => company), seen], [["Acme & Co"], 3]);
  assert.match((await collectFrom("weworkremotely", GIG, [[/\.rss$/, "<html></html>"]])).error ?? "", /formato/);
});
