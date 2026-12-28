import type { Prisma } from "../../src/generated/prisma/client.ts";
import type { Channel, Currency, FactCategory, FeedbackReason, MaterialKind, PayPeriod, Stage, Track } from "../../src/generated/prisma/enums.ts";

/*
 * Exemplos para desenvolver e conferir a tela. Pessoas, empresas e valores são
 * inventados, e os links apontam para example.com.
 */

export interface AdSeed {
  score: number | null;
  track?: Track;
  title: string;
  company?: string;
  location?: string;
  engagement?: string;
  pay?: [amount: number, currency: Currency, period?: PayPeriod];
  source: string;
  /** Há quantas horas foi publicada. */
  hours: number;
  deadlineDays?: number;
  /** Requisitos. O que bate com um fato do perfil aparece comprovado. */
  asks: string[];
  redFlags?: string[];
  /** Fora de "found" e "triaged", a oportunidade já saiu do Hoje. */
  stage?: Stage;
  feedback?: "up" | FeedbackReason;
  material?: {
    kind: MaterialKind;
    channel: Channel;
    minutesAgo: number;
    sentences: [sentence: string, fact: string | null][];
  };
}

interface FactExtra {
  metric?: string;
  where?: string;
  start?: string;
  end?: string;
  origin?: string;
  /** Tirado do currículo e ainda sem a palavra da pessoa. */
  unverified?: true;
}

export interface ProfileSeed {
  id: string;
  profile: Omit<Prisma.ProfileCreateManyInput, "id" | "sample">;
  facts: [category: FactCategory, claim: string, detail: string, extra?: FactExtra][];
  ads: AdSeed[];
}

const AUDIT_ADS: AdSeed[] = [
  { score: 91, title: "Coordenação de Auditoria Interna", company: "Cobalto Saúde", location: "Remoto", engagement: "CLT", pay: [16500, "BRL"], source: "Gupy", hours: 1, deadlineDays: 12, asks: ["Auditoria interna", "Controles internos", "CRC ativo", "Gestão de equipe"] },
  { score: 87, title: "Analista de Controladoria Sênior", company: "Grupo Vereda", location: "São Paulo", engagement: "CLT, híbrido", pay: [14200, "BRL"], source: "Gupy", hours: 3, deadlineDays: 15, asks: ["CRC ativo", "Fechamento mensal", "Auditoria externa", "Inglês avançado"] },
  { score: 82, track: "gig", title: "Conciliação bancária automatizada", location: "Remoto", engagement: "Contrato de 6 semanas", pay: [3800, "USD"], source: "Hacker News", hours: 5, asks: ["Conciliação bancária", "Excel avançado", "Python básico"] },
  { score: 78, title: "Especialista em Compliance", company: "Lume Varejo", location: "Remoto", engagement: "CLT", source: "Vagas.com", hours: 6, asks: ["Controles internos", "Auditoria interna", "Certificação CPC-A"], redFlags: ["Salário não informado no anúncio"] },
  { score: 74, track: "gig", title: "Revisão de planilhas de custo", location: "Remoto", engagement: "Entrega única", pay: [900, "EUR"], source: "Reddit", hours: 9, asks: ["Análise de custos", "Excel avançado"], redFlags: ["Conta do anunciante criada há 4 dias", "Pagamento só na entrega"] },
  { score: 71, title: "Analista Fiscal Pleno", company: "Porto Raso", location: "Santos", engagement: "CLT, presencial", pay: [8700, "BRL"], source: "RioVagas", hours: 11, deadlineDays: 6, asks: ["Rotina fiscal", "Graduação em Contábeis", "SPED Fiscal"] },
  { score: 68, title: "Analista de Custos Industriais", company: "Metalúrgica Araçá", location: "Campinas", engagement: "CLT, presencial", pay: [9200, "BRL"], source: "Gupy", hours: 4, asks: ["Análise de custos", "SAP CO"] },
  { score: 66, title: "Consultoria de Riscos Pleno", company: "Trilho Consultores", location: "São Paulo", engagement: "PJ, híbrido", pay: [11000, "BRL"], source: "Vagas.com", hours: 7, asks: ["Controles internos", "Disponibilidade para viagens"] },
  { score: 66, title: "Analista de Contas a Pagar", company: "Rede Aurora", location: "Remoto", engagement: "CLT", pay: [6400, "BRL"], source: "Gupy", hours: 8, asks: ["Conciliação bancária", "SAP FI"] },
  { score: 63, track: "gig", title: "Painel de fluxo de caixa", location: "Remoto", engagement: "Contrato de 3 semanas", pay: [2100, "USD"], source: "Reddit", hours: 12, asks: ["Excel avançado", "Power BI"] },
  { score: 61, title: "Analista de Planejamento Financeiro", company: "Norte Energia Solar", location: "Belo Horizonte", engagement: "CLT, híbrido", pay: [10300, "BRL"], source: "Gupy", hours: 6, asks: ["Fechamento mensal", "Modelagem financeira"] },
  { score: 58, title: "Assistente de Auditoria", company: "Trilho Consultores", location: "São Paulo", engagement: "CLT", pay: [5200, "BRL"], source: "RioVagas", hours: 14, asks: ["Auditoria externa", "Recém-formado"] },
  { score: 57, title: "Analista de Tesouraria", company: "Cooperativa Lavra", location: "Ribeirão Preto", engagement: "CLT, presencial", pay: [7800, "BRL"], source: "Vagas.com", hours: 10, asks: ["Conciliação bancária", "Mesa de câmbio"] },
  { score: 55, title: "Controller", company: "Estúdio Farol", location: "Remoto", engagement: "PJ", source: "Remotive", hours: 16, asks: ["Fechamento mensal", "Inglês fluente", "Gestão de equipe"] },
  { score: 52, title: "Analista de Folha", company: "Rede Aurora", location: "Recife", engagement: "CLT, presencial", pay: [5600, "BRL"], source: "Gupy", hours: 9, asks: ["Excel avançado", "eSocial"] },
  { score: 52, track: "gig", title: "Prestação de contas de ONG", location: "Remoto", engagement: "Entrega única", pay: [2400, "BRL"], source: "Reddit", hours: 18, asks: ["Graduação em Contábeis", "Terceiro setor"] },
  { score: 49, title: "Analista de Crédito", company: "Banco Serra", location: "Curitiba", engagement: "CLT, híbrido", pay: [7100, "BRL"], source: "Vagas.com", hours: 13, asks: ["Excel avançado", "Modelos de crédito"] },
  { score: 47, title: "Analista de Compras", company: "Metalúrgica Araçá", location: "Campinas", engagement: "CLT, presencial", pay: [6200, "BRL"], source: "Gupy", hours: 15, asks: ["Análise de custos", "Negociação com fornecedores"] },
  { score: 41, title: "Gerente de Loja", company: "Lume Varejo", location: "Goiânia", engagement: "CLT, presencial", pay: [6900, "BRL"], source: "RioVagas", hours: 17, asks: ["Gestão de equipe", "Vendas"] },
  { score: 36, title: "Analista de Dados Júnior", company: "Estúdio Farol", location: "Remoto", engagement: "CLT", pay: [6000, "BRL"], source: "Remote OK", hours: 5, asks: ["Excel avançado", "SQL", "Python"] },
  { score: 29, title: "Corretor de Seguros", company: "Âncora Seguros", location: "Rio de Janeiro", engagement: "Comissionado", source: "RioVagas", hours: 20, asks: ["Registro na Susep", "Carteira de clientes"], redFlags: ["Remuneração só por comissão"] },
  { score: 22, title: "Engenharia de Software", company: "Remo Labs", location: "Remoto", engagement: "PJ", pay: [6500, "USD"], source: "Hacker News", hours: 21, asks: ["TypeScript", "Inglês fluente"] },
  { score: 12, title: "Enfermagem Assistencial", company: "Cobalto Saúde", location: "Niterói", engagement: "CLT, plantão", pay: [5900, "BRL"], source: "RioVagas", hours: 22, asks: ["Coren ativo"] },
  { score: 84, title: "Auditoria de Processos Pleno", company: "Cobalto Saúde", location: "Remoto", engagement: "CLT", pay: [12800, "BRL"], source: "Gupy", hours: 26, deadlineDays: 9, asks: ["Auditoria interna", "Controles internos", "Gestão de equipe"], stage: "material_ready", feedback: "up", material: { kind: "resume", channel: "portal", minutesAgo: 120, sentences: [["Mapeou 14 processos em 3 anos de auditoria interna.", "3 anos, 14 processos mapeados"], ["Revisou a matriz de riscos da empresa em 2024.", "Matriz de riscos revisada em 2024"], ["Liderou equipe de 5 analistas.", null]] } },
  { score: 80, track: "gig", title: "Organizar o fechamento mensal", company: "Ateliê Norte", location: "Remoto", engagement: "Contrato de 2 meses", pay: [4800, "BRL", "total"], source: "Reddit", hours: 30, asks: ["Fechamento mensal", "Excel avançado"], stage: "material_ready", feedback: "up", material: { kind: "proposal", channel: "reddit_dm", minutesAgo: 40, sentences: [["Fecho o mês de uma rede com 32 lojas há 4 anos.", "4 anos, rede com 32 lojas"], ["Já deixei 6 rotinas de conferência rodando em Power Query.", "Power Query em 6 rotinas ativas"], ["Entrego a primeira planilha revisada em 5 dias úteis.", "5 dias úteis"]] } },
  { score: 88, title: "Analista de Auditoria Sênior", company: "Banco Serra", location: "Remoto", engagement: "CLT", pay: [13900, "BRL"], source: "Vagas.com", hours: 98, asks: ["Auditoria interna", "CRC ativo"], stage: "sent", feedback: "up" },
  { score: 79, title: "Controladoria Pleno", company: "Norte Energia Solar", location: "Belo Horizonte", engagement: "CLT, híbrido", pay: [10900, "BRL"], source: "Gupy", hours: 190, asks: ["Fechamento mensal", "CRC ativo"], stage: "interview", feedback: "up" },
  { score: 76, title: "Gerente Regional de Vendas", company: "Âncora Seguros", location: "Curitiba", engagement: "CLT, presencial", pay: [9800, "BRL"], source: "RioVagas", hours: 52, asks: ["Análise de custos", "Vendas"], stage: "dismissed", feedback: "out_of_area" },
  { score: 73, track: "gig", title: "Planilha urgente com pagamento em cripto", location: "Remoto", engagement: "Entrega única", pay: [300, "USD"], source: "Reddit", hours: 47, asks: ["Excel avançado"], redFlags: ["Pede cópia de documento antes do contrato"], stage: "dismissed", feedback: "scam" },
];

const AI_ADS: AdSeed[] = [
  { score: 93, title: "Engenharia de IA Sênior", company: "Remo Labs", location: "Remoto", engagement: "PJ", pay: [9500, "USD"], source: "Hacker News", hours: 2, asks: ["TypeScript", "Agentes com ferramentas", "Avaliação de LLM", "Inglês fluente"] },
  { score: 89, title: "Pessoa Engenheira de Machine Learning", company: "Estúdio Farol", location: "Remoto", engagement: "CLT", pay: [21000, "BRL"], source: "Gupy", hours: 4, deadlineDays: 10, asks: ["Python em produção", "RAG", "Kubernetes"] },
  { score: 85, title: "Applied AI Engineer", company: "Lantern Freight", location: "Remoto", engagement: "Tempo integral", pay: [148000, "USD", "year"], source: "Remote OK", hours: 7, asks: ["Agentes com ferramentas", "PostgreSQL", "Fuso dos Estados Unidos"] },
  { score: 81, track: "gig", title: "Assistente interno com busca em documentos", location: "Remoto", engagement: "Contrato de 8 semanas", pay: [70, "USD", "hour"], source: "Hacker News", hours: 6, asks: ["RAG", "TypeScript"] },
  { score: 77, title: "Engenharia de Plataforma de Dados", company: "Cooperativa Lavra", location: "Ribeirão Preto", engagement: "CLT, híbrido", pay: [17500, "BRL"], source: "Vagas.com", hours: 9, asks: ["Python em produção", "PostgreSQL", "Spark"] },
  { score: 69, title: "Desenvolvimento Full Stack", company: "Lume Varejo", location: "São Paulo", engagement: "CLT, híbrido", pay: [13000, "BRL"], source: "Gupy", hours: 5, asks: ["TypeScript", "PostgreSQL", "React Native"] },
  { score: 64, title: "Ciência de Dados Pleno", company: "Banco Serra", location: "Curitiba", engagement: "CLT, presencial", pay: [14500, "BRL"], source: "Vagas.com", hours: 12, asks: ["Python em produção", "Modelos de crédito"] },
  { score: 58, track: "gig", title: "Ajustar o tom de um chatbot", location: "Remoto", engagement: "Entrega única", pay: [450, "EUR"], source: "Reddit", hours: 15, asks: ["Avaliação de LLM", "Alemão fluente"], redFlags: ["Escopo descrito em uma frase"] },
  { score: 46, title: "Prompt Engineer Júnior", company: "Rede Aurora", location: "Recife", engagement: "CLT, presencial", pay: [4800, "BRL"], source: "RioVagas", hours: 18, asks: ["Avaliação de LLM", "Redação publicitária"] },
  { score: 31, title: "Suporte Técnico N2", company: "Porto Raso", location: "Santos", engagement: "CLT, escala", pay: [3900, "BRL"], source: "Gupy", hours: 20, asks: ["Redes", "Atendimento ao público"] },
  { score: null, title: "Machine Learning Ops", company: "Trilho Consultores", location: "Remoto", engagement: "PJ", source: "Remotive", hours: 1, asks: [] },
];

const AUTOMATION_ADS: AdSeed[] = [
  { score: 90, track: "gig", title: "Integrar loja virtual ao sistema de estoque", company: "Ateliê Norte", location: "Remoto", engagement: "Contrato de 4 semanas", pay: [6500, "BRL"], source: "Reddit", hours: 3, asks: ["Integração por API", "Webhooks", "Loja virtual"] },
  { score: 83, track: "gig", title: "Automate invoice intake from email", location: "Remoto", engagement: "Projeto fechado", pay: [1800, "USD"], source: "Hacker News", hours: 5, asks: ["Leitura de PDF", "Integração por API", "Inglês técnico"] },
  { score: 76, track: "gig", title: "Robô de conferência de boletos", company: "Cooperativa Lavra", location: "Remoto", engagement: "Contrato de 6 semanas", pay: [5200, "BRL"], source: "Reddit", hours: 8, asks: ["Leitura de PDF", "Python"] },
  { score: 67, track: "gig", title: "Weekly report from three spreadsheets", location: "Remoto", engagement: "Recorrente, 5 h por semana", pay: [35, "EUR", "hour"], source: "Reddit", hours: 10, asks: ["Planilhas do Google", "Inglês técnico"] },
  { score: 59, track: "gig", title: "Migrar automações entre plataformas", location: "Remoto", engagement: "Projeto fechado", source: "Reddit", hours: 13, asks: ["Webhooks", "Salesforce"], redFlags: ["Valor não informado no anúncio"] },
  { score: 44, track: "gig", title: "Disparo de mensagens para lista comprada", location: "Remoto", engagement: "Entrega única", pay: [800, "BRL"], source: "Reddit", hours: 16, asks: ["Integração por API"], redFlags: ["Pede envio para contatos sem autorização"] },
  { score: 38, title: "Analista de Automação Industrial", company: "Metalúrgica Araçá", location: "Campinas", engagement: "CLT, presencial", pay: [8900, "BRL"], source: "Gupy", hours: 11, asks: ["CLP", "Python"] },
];

const AUDIT_FACTS: ProfileSeed["facts"] = [
  ["certification", "CRC ativo", "CRC-SP, desde 2019", { start: "2019", origin: "https://example.com/consulta-crc" }],
  ["experience", "Fechamento mensal", "4 anos, rede com 32 lojas", { metric: "5 dias úteis", where: "Lume Varejo", start: "2020-03", end: "2024-07", origin: "Carteira de trabalho" }],
  ["experience", "Auditoria externa", "2 ciclos como ponto focal", { metric: "0 ressalvas em 2023", where: "Lume Varejo", start: "2022", end: "2023", origin: "Carta da auditoria" }],
  ["experience", "Auditoria interna", "3 anos, 14 processos mapeados", { metric: "14 processos", where: "Trilho Consultores", start: "2017-02", end: "2020-02", origin: "Carteira de trabalho" }],
  ["experience", "Conciliação bancária", "11 contas por mês, 2021 a 2024", { metric: "99,4% conciliado", where: "Lume Varejo", start: "2021", end: "2024", origin: "currículo, página 1", unverified: true }],
  ["skill", "Excel avançado", "Power Query em 6 rotinas ativas", { origin: "Portfólio" }],
  ["result", "Controles internos", "Matriz de riscos revisada em 2024", { metric: "−22% de apontamentos", where: "Lume Varejo", start: "2024", end: "2024", origin: "Relatório anual" }],
  ["result", "Análise de custos", "Custo por loja, 32 unidades", { where: "Lume Varejo", start: "2023", end: "2023" }],
  ["education", "Graduação em Contábeis", "Bacharelado concluído em 2018", { end: "2018", origin: "Diploma" }],
  ["experience", "Rotina fiscal", "Apuração de ICMS por 2 anos", { where: "Porto Raso", start: "2015", end: "2017", origin: "currículo, página 2", unverified: true }],
  ["preference", "Prazo da primeira entrega", "5 dias úteis"],
];

export const SAMPLES: ProfileSeed[] = [
  {
    id: "exemplo-auditoria",
    profile: {
      name: "Auditoria e Finanças",
      headline: "Contabilidade, controladoria e auditoria interna",
      skills: ["Auditoria interna", "Controladoria", "Power Query", "Conciliação"],
      searchQueries: ["auditoria interna", "controladoria", "analista contábil"],
      dealbreakers: ["Remuneração só por comissão", "Mudança de estado"],
      regimes: ["employee", "contractor"],
      workModes: ["remote", "hybrid"],
      location: "São Paulo",
      baseResume:
        "Contabilidade há 9 anos, com foco em controladoria e auditoria interna.\n\n" +
        "Lume Varejo, 2020 a 2024. Coordenação do fechamento mensal de 32 lojas, com conciliação de 11 contas.\n\n" +
        "Trilho Consultores, 2017 a 2020. Auditoria interna de processos em empresas médias.\n\n" +
        "Bacharelado em Ciências Contábeis, 2018. CRC-SP ativo.",
      salaryMinCents: 9_000_00,
      salaryCurrency: "BRL",
      hourlyRateMinCents: 110_00,
      hourlyRateCurrency: "BRL",
      cutoff: 70,
    },
    facts: AUDIT_FACTS,
    ads: AUDIT_ADS,
  },
  {
    id: "exemplo-ia",
    profile: {
      name: "Engenharia de IA",
      headline: "Produtos com LLM, do protótipo à produção",
      skills: ["TypeScript", "Python", "PostgreSQL", "RAG", "Agentes"],
      searchQueries: ["AI engineer", "engenharia de IA", "LLM"],
      dealbreakers: ["Presencial em tempo integral"],
      regimes: ["employee", "contractor"],
      workModes: ["remote"],
      salaryMinCents: 16_000_00,
      salaryCurrency: "BRL",
      hourlyRateMinCents: 60_00,
      hourlyRateCurrency: "USD",
      cutoff: 75,
    },
    facts: [
      ["skill", "TypeScript", "6 anos, 3 produtos no ar"],
      ["skill", "Python em produção", "Serviço com 40 mil chamadas por dia"],
      ["project", "Agentes com ferramentas", "Assistente interno com 12 ferramentas"],
      ["project", "RAG", "Busca em 18 mil documentos"],
      ["result", "Avaliação de LLM", "Conjunto de 400 casos revisados à mão"],
      ["skill", "PostgreSQL", "Modelagem e índices desde 2019"],
      ["skill", "Inglês fluente", "2 anos em equipe distribuída"],
    ],
    ads: AI_ADS,
  },
  {
    id: "exemplo-automacao",
    profile: {
      name: "Freela de Automação",
      headline: "Integrações e rotinas para pequenos negócios",
      skills: ["Integração por API", "Webhooks", "Python"],
      searchQueries: ["automation", "integração", "planilha"],
      dealbreakers: ["Envio de mensagem sem autorização"],
      focus: "gig",
      workModes: ["remote"],
      hourlyRateMinCents: 120_00,
      hourlyRateCurrency: "BRL",
      cutoff: 65,
    },
    facts: [
      ["project", "Integração por API", "9 integrações entregues"],
      ["project", "Webhooks", "Pedidos de 2 lojas em tempo real"],
      ["project", "Leitura de PDF", "1.200 notas por mês"],
      ["skill", "Python", "5 anos de uso diário"],
      ["skill", "Planilhas do Google", "Scripts em 14 planilhas de clientes"],
      ["skill", "Inglês técnico", "Leitura e escrita com clientes de fora"],
    ],
    ads: AUTOMATION_ADS,
  },
];

/** Para conferir a tela nos extremos: texto longo, campo vazio, volume alto e lista vazia. */
export function extremeSamples(): ProfileSeed[] {
  const undecided = AUDIT_ADS.filter((ad) => !ad.stage);
  const many: AdSeed[] = Array.from({ length: 300 }, (_, i) => ({
    ...(undecided[i % undecided.length] as AdSeed),
    // Sem isto, seriam o mesmo anúncio repetido no dia, e só o primeiro apareceria.
    company: `Empresa fictícia ${i + 1}`,
    score: i % 25 === 0 ? null : Math.round(50 + 45 * Math.sin(i * 1.7) * Math.cos(i * 0.31)),
  }));
  many[1] = { score: 100, title: "Coordenação Nacional de Auditoria Interna, Controles, Riscos e Conformidade Regulatória", company: "Companhia Intermunicipal de Desenvolvimento e Saneamento do Vale", location: "São José do Vale do Rio Preto", engagement: "Contrato temporário com possibilidade de efetivação", pay: [1284500.75, "BRL"], source: "Vagas.com", hours: 700, asks: ["Experiência comprovada em empresas de capital aberto com atuação internacional", "https://example.com/um-endereco-muito-longo-sem-nenhum-espaco-para-quebrar"], redFlags: ["O anúncio pede pagamento de uma taxa de inscrição antes da entrevista"] };
  many[2] = { score: 99, title: "TI", source: "Reddit", hours: 0, asks: [] };
  many[3] = { score: 98, title: "Desenvolvedor(a)Backend/Node.js/TypeScript/PostgreSQL/Kubernetes(Pleno/Sênior)-Remoto", company: "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft", location: "Remoto, Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch", pay: [148000, "USD", "year"], source: "We Work Remotely", hours: 3, asks: ["Kubernetes"] };
  const low = undecided.filter((ad) => (ad.score ?? 0) < 60);
  return [
    {
      id: "exemplo-pior-caso",
      profile: {
        name: "Pior caso: Auditoria, Controladoria e Finanças Corporativas",
        headline: "Coordenação de auditoria interna, controles, riscos e conformidade regulatória em grupos com muitas empresas, dentro e fora do Brasil, todo ano",
        skills: Array.from({ length: 40 }, (_, i) => `Habilidade número ${i + 1}`),
        searchQueries: ["coordenação de auditoria interna e conformidade regulatória", "TI"],
        dealbreakers: ["Exigência de mudança imediata para outra cidade, sem ajuda de custo, antes de a proposta ser assinada pelas duas partes", "https://exemplo.com/um-endereco-muito-longo-sem-espaco"],
        regimes: ["employee", "contractor", "temporary", "internship"],
        workModes: ["remote", "hybrid", "onsite"],
        location: "São José do Vale do Rio Preto e região metropolitana do Rio de Janeiro",
        salaryMinCents: 1_284_500_75,
        salaryCurrency: "USD",
        baseResume: Array.from({ length: 60 }, (_, i) => `Linha ${i + 1} do currículo, com o que foi feito naquele ano.`).join("\n"),
      },
      facts: [
        ["experience", "Coordenação nacional de auditoria interna, controles, riscos e conformidade regulatória em 27 estados ao mesmo tempo", "Texto longo de evidência que descreve o trabalho inteiro, com o período, o tamanho da equipe, o número de unidades visitadas, o resultado de cada ciclo e o nome do relatório em que tudo isso ficou registrado para consulta de quem precisar conferir depois, sem cortar nenhuma parte importante do que foi feito.", { metric: "R$ 1.284.500.750,75 em ativos revisados", where: "Companhia Intermunicipal de Desenvolvimento e Saneamento do Vale", start: "1998-01", end: "2024-12", origin: "https://example.com/um-endereco-muito-longo-sem-nenhum-espaco-para-quebrar/relatorio-anual-consolidado.pdf" }],
        ["skill", "R", "1 ano", { unverified: true }],
        ...AUDIT_FACTS,
        ...Array.from({ length: 30 }, (_, i): ProfileSeed["facts"][number] => ["skill", `Ferramenta ${i + 1}`, `${i + 1} projetos entregues`]),
      ],
      ads: many,
    },
    { id: "exemplo-nota-baixa", profile: { name: "Nada acima do corte" }, facts: AUDIT_FACTS, ads: low },
    { id: "exemplo-vazio", profile: { name: "Vazio" }, facts: [], ads: [] },
  ];
}
