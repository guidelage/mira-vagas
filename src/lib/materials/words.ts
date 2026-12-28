/* Palavras para comparar: sem acento, sem caixa, sem o que não diz nada. */

/** Minúsculas, sem acento, e com um espaço no lugar de cada pontuação. */
export const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Guarda "c++", "c#" e "node.js" inteiros. */
export const words = (text: string): string[] =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#]*(?:\.[\p{L}\p{N}+#]+)*/gu) ?? [];

const PT = "a ao aos as ate com como da das de do dos e ela ele em entre era essa esse esta este eu foi for ha isso ja mais mas mesmo muito na nas nao nem no nos nossa nosso nossos o os ou para pela pelo pelos por qual quando que quem se sem ser sera seu seus sob sobre sua suas tambem te tem ter um uma voce voces";
const EN = "a about across all also an and any are as at be been but by can do for from had has have if in into is it its more must no not of on or other our out over so such than that the their them then these they this those through to up us was we were what when where which who will with within would you your";
export const PT_WORDS: ReadonlySet<string> = new Set(PT.split(" "));
export const EN_WORDS: ReadonlySet<string> = new Set(EN.split(" "));

/** Aparece em quase todo anúncio e não diz o que a vaga pede. */
const AD_NOISE =
  "vaga vagas empresa empresas trabalho trabalhar area areas atividade atividades atuar atuacao beneficio beneficios busca buscamos candidato candidatos candidatar conhecimento conhecimentos contratacao contrato desejavel desejaveis diferencial diferenciais equipe equipes experiencia experiencias habilidade habilidades horario horarios informacao informacoes necessario obrigatorio oportunidade oportunidades pessoa pessoas principais processo profissional profissionais qualificacao realizar requisito requisitos responsabilidade responsabilidades responsavel salario segunda sexta setor time vale refeicao alimentacao transporte saude odontologico plano seguro vida local modelo regime presencial hibrido remoto remota clt pj avancado avancada basico basica intermediario intermediaria fluente solido solida pleno senior junior nivel superior completo cursando ensino medio anos ano mes meses dia dias dentro garantir apoio apoiar demais outras outros nossos todas todos cada ambiente cliente clientes projeto projetos servico servicos " +
  "ability able account advanced apply based benefits best candidate candidates company contract day days deliver description equal excellent experience experienced full good great help including job join knowledge level looking need needed needs new opportunity part people plus position preferred project projects proven remote required requirements responsibilities responsible role salary skills solid strong support team teams time using well work working year years client clients service services make like want build";
const NOISE: ReadonlySet<string> = new Set([...PT_WORDS, ...EN_WORDS, ...AD_NOISE.split(" ")]);

export const meaningful = (text: string): string[] => words(text).filter((word) => word.length > 1 && !NOISE.has(word) && !/^\d+$/.test(word));

/** "auditor" e "auditoria", "contábil" e "contabilidade", singular e plural. "java" não é "javascript". */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const short = Math.min(a.length, b.length);
  if (short < 5) return a.replace(/s$/, "") === b.replace(/s$/, "");
  let shared = 0;
  while (shared < short && a[shared] === b[shared]) shared++;
  return shared >= Math.max(5, short - 2);
}

/** Siglas do contrato, do endereço e do cargo, que não são ferramenta. */
const NOT_TOOLS = new Set("CLT PJ PCD CEP CNPJ CPF LTDA VR VA VT USD BRL EUR US USA UK EU BR SP RJ MG RS PR SC BA PE CE DF GO ES AM PA HTTP HTTPS WWW FAQ CV EOE NDA TBD ASAP OK AND THE FOR NOT RH HR IA AI TI IT II III IV".split(" "));

/** Nomes que só podem ser ferramenta, sistema ou norma: SAP, SQL, PowerPoint, C++. */
export const toolNames = (text: string): string[] =>
  (text.match(/(?<![\p{L}\p{N}])(?:\p{Lu}[\p{Lu}\p{N}+#]{1,7}|\p{Lu}\p{Ll}+\p{Lu}\p{L}*)(?![\p{L}\p{N}])/gu) ?? []).filter((name) => !NOT_TOOLS.has(name));
