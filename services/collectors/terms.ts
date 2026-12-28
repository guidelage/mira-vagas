import { normalize } from "../../src/lib/opportunities/normalize.ts";
import type { Search } from "./types.ts";

/*
 * O que procurar e o que serve, sem LLM. O perfil diz "Analista de Recursos
 * Humanos"; o anúncio pode dizer "RH" ou "HR". Quem dá a nota é a triagem: aqui
 * só sai o que é claramente de outra área.
 */

/** O mesmo trabalho com outros nomes: por extenso, sigla e inglês. Tudo sem acento. */
const SAME: readonly (readonly string[])[] = [
  ["recursos humanos", "rh", "dho", "gestao de pessoas", "human resources", "hr", "people operations", "people partner", "people ops"],
  ["departamento pessoal", "dp", "administracao de pessoal", "adm pessoal", "folha de pagamento", "folha", "payroll", "hr operations"],
  ["recrutamento", "recrutamento e selecao", "recrutador", "recrutadora", "recruiter", "recruiting", "recruitment", "talent acquisition", "sourcer"],
  ["treinamento", "treinamento e desenvolvimento", "learning and development", "instructional designer"],
  ["contabilidade", "contabil", "contador", "contadora", "accounting", "accountant", "bookkeeper", "bookkeeping", "cpa"],
  ["financeiro", "financeira", "financas", "finance", "financial", "fp a", "tesouraria", "treasury", "contas a pagar", "contas a receber"],
  ["auditoria", "auditor", "auditora", "audit", "auditing"],
  ["controladoria", "controller", "controles internos", "internal controls"],
  ["fiscal", "tributario", "tributaria", "tax"],
  ["compliance", "riscos", "risk"],
  ["compras", "comprador", "compradora", "suprimentos", "procurement", "buyer", "sourcing"],
  ["vendas", "comercial", "vendedor", "vendedora", "sales", "account executive", "sdr", "bdr", "closer"],
  ["atendimento", "atendimento ao cliente", "atendente", "sac", "customer service", "customer support", "customer success", "customer experience"],
  ["marketing", "marketing digital", "growth", "trafego pago", "paid media", "performance marketing", "seo"],
  ["social media", "midias sociais", "redes sociais", "community manager"],
  ["redator", "redatora", "redacao", "copywriter", "copywriting", "copy", "writer", "content writer", "ghostwriter"],
  ["tradutor", "tradutora", "traducao", "translator", "translation", "localization"],
  ["jornalista", "jornalismo", "journalist", "editor", "editora"],
  ["designer", "design", "designer grafico", "graphic designer", "ui ux", "ux", "ui", "product designer", "logo"],
  ["video", "editor de video", "edicao de video", "video editor", "videomaker", "motion"],
  ["fotografo", "fotografa", "fotografia", "photographer", "photography"],
  ["desenvolvedor", "desenvolvedora", "desenvolvimento", "desenvolvimento de software", "desenvolvimento web", "programador", "programadora", "developer", "dev", "software engineer", "software engineering", "engenharia de software", "engenheiro de software", "web developer", "backend", "back end", "frontend", "front end", "full stack", "fullstack"],
  ["dados", "data", "analytics", "business intelligence", "bi", "power bi"],
  ["inteligencia artificial", "ia", "ai", "llm", "llms", "genai", "machine learning", "ml", "rag", "chatbot", "agentes", "ai agent", "ai agents"],
  ["automacao", "automacoes", "automation", "automations", "automate", "automating", "n8n", "zapier", "make com", "integracao", "integracoes", "integration", "integrations", "rpa", "scraping", "scraper"],
  ["planilha", "planilhas", "excel", "google sheets", "spreadsheet", "spreadsheets"],
  ["devops", "sre", "site reliability", "infraestrutura", "infrastructure", "cloud", "platform engineer"],
  ["seguranca da informacao", "ciberseguranca", "cybersecurity", "security engineer", "infosec", "pentest", "appsec"],
  ["suporte", "suporte tecnico", "help desk", "helpdesk", "service desk", "technical support", "it support"],
  ["qa", "testes de software", "quality assurance", "test engineer"],
  ["produto", "product manager", "product owner", "gerente de produto"],
  ["projetos", "gestao de projetos", "gerente de projetos", "project manager", "project management", "program manager", "scrum master", "pmo"],
  ["administrativo", "administrativa", "administracao", "secretaria", "secretario", "recepcionista", "administrative", "admin", "office assistant", "executive assistant"],
  ["assistente virtual", "virtual assistant", "data entry", "digitador", "digitadora"],
  ["juridico", "juridica", "advogado", "advogada", "direito", "legal", "lawyer", "attorney", "paralegal"],
  ["enfermagem", "enfermeiro", "enfermeira", "nurse", "nursing"],
  ["medico", "medica", "medicina", "physician", "doctor"],
  ["farmaceutico", "farmaceutica", "farmacia", "pharmacist", "pharmacy"],
  ["fisioterapeuta", "fisioterapia", "physical therapist", "physiotherapist"],
  ["psicologo", "psicologa", "psicologia", "psychologist", "therapist"],
  ["nutricionista", "nutricao", "nutritionist", "dietitian"],
  ["professor", "professora", "docente", "educador", "educadora", "teacher", "tutor", "instructor"],
  ["pedagogia", "pedagogo", "pedagoga", "coordenacao pedagogica"],
  ["logistica", "estoque", "almoxarifado", "almoxarife", "logistics", "supply chain", "warehouse"],
  ["cozinheiro", "cozinheira", "cozinha", "chef", "cook"],
  ["arquiteto", "arquiteta", "arquitetura", "architectural", "interior designer", "design de interiores"],
  ["engenheiro civil", "engenheira civil", "engenharia civil", "civil engineer"],
];

/** Só para as buscas dos portais: quem procura por extenso não acha o anúncio com a sigla. */
const ABBREVIATIONS: readonly (readonly [string, string])[] = [
  ["recursos humanos", "RH"], ["departamento pessoal", "DP"], ["tecnologia da informacao", "TI"], ["inteligencia artificial", "IA"],
  ["business intelligence", "BI"], ["product manager", "PM"],
];

/** Cargo e nível servem a qualquer área, então não dizem nada sobre ela. */
export const GENERIC = new Set(
  ("de da do das dos e em para com por a o as os na no ou the of and for in to with "
    + "analista assistente auxiliar ajudante operador operadora tecnico tecnica especialista consultor consultora consultoria coordenador coordenadora coordenacao "
    + "gerente gerencia supervisor supervisora lider lideranca encarregado encarregada diretor diretora estagio estagiario estagiaria aprendiz trainee profissional servicos servico "
    + "junior pleno senior jr pl sr i ii iii vaga vagas freela freelancer freelance trabalho area geral "
    + "analyst assistant associate specialist coordinator manager lead head director intern consultant expert staff principal officer remote remoto").split(" "),
);

/** Aparecem em anúncio de qualquer área. */
const WEAK_SKILLS = new Set(
  ("excel word office pacote office powerpoint outlook ingles espanhol portugues english comunicacao communication lideranca leadership gestao organizacao organization "
    + "planejamento planning trabalho em equipe teamwork negociacao proatividade informatica windows internet email canva").split(" "),
);

const MAX_QUERIES = 10;
const padded = (text: string) => ` ${normalize(text)} `;
const has = (text: string, phrase: string) => text.includes(` ${phrase} `);

/** As buscas para portais: as do perfil e, quando existe, a mesma com a sigla. */
export function portalQueries({ queries }: Search): string[] {
  const all = queries.flatMap((query) => {
    const plain = normalize(query);
    const pair = ABBREVIATIONS.find(([full]) => has(` ${plain} `, full));
    return pair ? [query, plain.replace(pair[0], pair[1])] : [query];
  });
  const seen = new Set<string>();
  return all.filter((query) => !seen.has(normalize(query)) && seen.add(normalize(query))).slice(0, MAX_QUERIES);
}

/** Mural de freela fala da área, e não do cargo: "Analista de Folha de Pagamento" vira "Folha de Pagamento". */
export function areaQueries(search: Search): string[] {
  const areas = search.queries.map((query) => {
    const words = query.split(/\s+/).filter(Boolean);
    const generic = (word: string) => GENERIC.has(normalize(word));
    const start = words.findIndex((word) => !generic(word));
    return start < 0 ? query : words.slice(start, words.findLastIndex((word) => !generic(word)) + 1).join(" ");
  });
  return portalQueries({ ...search, queries: areas });
}

/** O começo da palavra: "soldador", "soldadora" e "soldadores" são o mesmo. */
const stem = (word: string) => (word.length > 8 ? word.slice(0, -4) : word.length > 5 ? word.slice(0, -2) : word);

function titleTest(query: string): (title: string) => boolean {
  const text = padded(query);
  const names = SAME.filter((group) => group.some((name) => has(text, name))).flat();
  if (names.length > 0) return (title) => names.some((name) => has(title, name));
  const words = normalize(query).split(" ").filter(Boolean);
  const own = words.filter((word) => !GENERIC.has(word));
  const stems = (own.length > 0 ? own : words).map(stem);
  return (title) => stems.length > 0 && stems.every((part) => title.includes(` ${part}`));
}

/** Serve se o título é da área, cita uma habilidade própria, ou se o texto pede três das habilidades. */
export function relevance({ queries, skills }: Search): (ad: { title: string; description: string | null }) => boolean {
  const tests = queries.map(titleTest);
  const own = [...new Set(skills.map(normalize))].filter((skill) => skill.length >= 3 && !WEAK_SKILLS.has(skill));
  return ({ title, description }) => {
    const heading = padded(title);
    if (tests.some((test) => test(heading)) || own.some((skill) => has(heading, skill))) return true;
    if (own.length < 3 || !description) return false;
    const body = padded(description);
    return own.filter((skill) => has(body, skill)).length >= 3;
  };
}
