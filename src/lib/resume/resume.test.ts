import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { connectKey } from "../ai/connections.ts";
import { AiError } from "../ai/errors.ts";
import { claudeReply, fakeFetch } from "../ai/testing.ts";
import type { Db } from "../db/client.ts";
import { memoryDb } from "../db/testing.ts";
import { verifyFacts } from "../profiles/facts.ts";
import { InvalidInput } from "../profiles/input.ts";
import { loadRecord, saveFocus, saveSection } from "../profiles/profiles.ts";
import { parseDraft, withoutContacts } from "./extract.ts";
import { buildProfile, createFromResume } from "./import.ts";
import { MAX_FILE_BYTES } from "./limits.ts";
import { readPastedResume, readResumeFile } from "./read.ts";

const file = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const refused = (pattern: RegExp) => (error: unknown) => error instanceof InvalidInput && pattern.test(error.message);

const ROLE = {
  categoria: "experience", fato: "Analista de Departamento Pessoal", evidencia: "Fechamento da folha de 480 colaboradores em três filiais",
  metrica: "480 colaboradores", onde: "Grupo Aurora Alimentos", inicio: "2021-03", fim: "",
  trecho: "Fechamento da folha de 480 colaboradores em três filiais",
};
const GOOD = { ...ROLE, categoria: "education", fato: "Tecnólogo em Gestão de Recursos Humanos", evidencia: "", metrica: "", trecho: "Tecnólogo em Gestão de Recursos Humanos" };
const DRAFT = {
  nome: "Recursos Humanos", resumo: "Folha de pagamento e admissão em operações de mais de um estado", local: "Rio de Janeiro, RJ", foco: "job",
  termos_de_busca: ["Analista de RH", "Analista de Departamento Pessoal", "analista de rh"],
  habilidades: ["Folha de pagamento", "eSocial", "Python"],
  fatos: [
    ROLE,
    { ...ROLE, categoria: "result", fato: "Fechamento da folha de 6 para 3 dias", evidencia: "Conferência automática em planilha", metrica: "3 dias", trecho: "Reduzi o tempo de fechamento da folha de 6 para 3 dias" },
  ],
};

test("lê o PDF em colunas e o DOCX sem a sujeira da página", async () => {
  const pdf = await readResumeFile(file("curriculo.pdf"));
  assert.match(pdf, /Fechamento da folha de 480 colaboradores em três filiais/);
  assert.doesNotMatch(pdf, /Page 1 of 1/);
  assert.match(await readResumeFile(file("curriculo.docx")), /Tecnólogo em Gestão de Recursos Humanos/);
});

test("arquivo que não serve explica o que fazer", async () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  await assert.rejects(readResumeFile(new Uint8Array()), refused(/vazio/));
  await assert.rejects(readResumeFile(new Uint8Array(MAX_FILE_BYTES + 1)), refused(/8 MB/));
  await assert.rejects(readResumeFile(bytes("%PDF-1.7 quebrado")), refused(/não abre/));
  await assert.rejects(readResumeFile(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])), refused(/DOCX/));
  await assert.rejects(readResumeFile(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), refused(/\.doc antigo/));
  await assert.rejects(readResumeFile(new Uint8Array([0xff, 0xd8, 0xff, 0])), refused(/PDF, DOCX ou TXT/));
  await assert.rejects(readResumeFile(bytes("curto")), refused(/pouco texto/));
  assert.throws(() => readPastedResume("a ".repeat(30_000)), refused(/40\.000/));
});

test("contato não sai do computador, e data não é confundida com telefone", () => {
  const hidden = withoutContacts("ana@x.com.br, 123.456.789-00, (21) 90000-0000, +55 21 90000-0000, 21 90000-0000");
  assert.equal(hidden, Array(5).fill("[contato]").join(", "));
  for (const text of ["2015 - 2017", "03/2018 a 02/2021", "480 colaboradores", "R$ 12.000.000,00"]) assert.equal(withoutContacts(text), text);
});

test("só passa o que está no currículo", async () => {
  const resume = await readResumeFile(file("curriculo.pdf"));
  // Com um fato bom junto, para olhar só o que foi feito do outro.
  const facts = (...fatos: object[]) => parseDraft({ ...DRAFT, fatos: [...fatos, GOOD] }, resume).facts.slice(0, -1);

  const [role] = facts(ROLE);
  assert.deepEqual(
    [role?.claim, role?.metric, role?.organization, role?.startedOn, role?.endedOn],
    ["Analista de Departamento Pessoal", "480 colaboradores", "Grupo Aurora Alimentos", "2021-03", null],
  );
  assert.match(role?.origin ?? "", /^Currículo: “Fechamento/);
  // Quebra de linha do PDF no meio do trecho não atrapalha.
  assert.equal(facts({ ...ROLE, trecho: "zerei as multas por atraso em 2023" }).length, 1);
  // Trecho inventado, ou número que não consta, derruba o fato.
  assert.equal(facts({ ...ROLE, trecho: "Liderou equipe de vendas" }).length, 0);
  assert.equal(facts({ ...ROLE, evidencia: "Fechamento da folha de 900 colaboradores" }).length, 0);
  assert.equal(facts({ ...ROLE, fato: "5 anos de experiência" }).length, 0);
  assert.equal(facts({ ...ROLE, categoria: "outra" }, { ...ROLE, fato: "" }, { ...ROLE }, null as never).length, 1);
  // Detalhe errado sai sozinho; o fato continua.
  const [loose] = facts({ ...ROLE, metrica: "30%", onde: "Empresa Que Não Consta", inicio: "2009", fim: "agora" });
  assert.deepEqual([loose?.metric, loose?.organization, loose?.startedOn, loose?.endedOn], [null, null, null, null]);
  assert.equal(facts({ ...ROLE, inicio: "2021", fim: "2018" })[0]?.endedOn, null);
  assert.equal(facts(ROLE, ROLE).length, 1);

  const long = facts({ ...ROLE, fato: "Fechamento da folha de pagamento ".repeat(6) })[0];
  assert.ok(long && long.claim.length <= 120 && long.claim.endsWith("…") && long.detail.length <= 300);
  const { skills, searchQueries } = parseDraft(DRAFT, resume);
  assert.deepEqual([skills, searchQueries], [["Folha de pagamento", "eSocial"], ["Analista de RH", "Analista de Departamento Pessoal"]]);

  const where = (local: string, text = resume) => parseDraft({ ...DRAFT, local, fatos: [GOOD] }, `${text}\nTecnólogo em Gestão de Recursos Humanos`).location;
  // A sigla vale com o estado por extenso. O que não consta sai.
  assert.deepEqual([where("Rio de Janeiro, RJ"), where("Rio de Janeiro, Brasil"), where("Curitiba, PR"), where("")], ["Rio de Janeiro, RJ", "Rio de Janeiro, Brasil", null, null]);
  assert.deepEqual([where("Niterói, RJ", "Ana | Niterói/RJ"), where("Ji-Paraná, RO", "Ji-Paraná - RO"), where("Lisboa, Portugal", "Lisboa, Portugal")], ["Niterói, RJ", "Ji-Paraná, RO", "Lisboa, Portugal"]);
  assert.deepEqual([where("Recife, PE", "Recife, desde 2010, em peças"), where("Rio, RJ", "Trio de marjoram")], ["Recife", null]);

  assert.throws(() => parseDraft({ ...DRAFT, fatos: [] }, resume), AiError);
  assert.equal(parseDraft({ ...DRAFT, foco: "tudo" }, resume).focus, "both");
  for (const wrong of [null, [], {}, { fatos: "x" }]) assert.throws(() => parseDraft(wrong, resume), TypeError);
});

let db: Db;
const cipherKey = randomBytes(32);
before(async () => {
  db = await memoryDb();
});
beforeEach(async () => {
  await db.setting.deleteMany();
  await db.triageLog.deleteMany();
  await db.profile.deleteMany();
});
after(() => db.$disconnect());
const connect = () => connectKey(db, { key: "sk-ant-teste-000000000000-A1b2" }, { ...fakeFetch(() => ({ body: { data: [] } })), cipherKey });

test("o currículo vira perfil completo, com tudo por conferir, e um clique confirma", async () => {
  await connect();
  const resume = await readResumeFile(file("curriculo.pdf"));
  await db.profile.create({ data: { name: "recursos humanos" } });
  const id = await createFromResume(db, resume);
  const { fetch, sent } = fakeFetch(() => claudeReply(JSON.stringify(DRAFT)));
  await buildProfile(db, id, { fetch, cipherKey });
  assert.ok(!JSON.stringify(sent[0]?.body).includes("marina.teles@example.com"));

  const record = await loadRecord(db, id);
  assert.deepEqual([record?.name, record?.headline, record?.location, record?.focus, record?.baseResume], ["Recursos Humanos 2", DRAFT.resumo, "Rio de Janeiro, RJ", "job", resume]);
  assert.deepEqual(record?.facts.map(({ claim, verifiedAt }) => [claim, verifiedAt]), [
    ["Analista de Departamento Pessoal", null],
    ["Fechamento da folha de 6 para 3 dias", null],
  ]);
  const [log] = await db.triageLog.findMany();
  assert.deepEqual([log?.task, log?.profileId, log?.status, log?.costMicroUsd], ["extraction", id, "ok", 14_000]);

  // De novo não repete fato nem troca o que já está preenchido.
  await saveSection(db, id, "identity", { name: "Folha", headline: "Outra frase" });
  await saveFocus(db, id, "both");
  await buildProfile(db, id, { fetch, cipherKey });
  const again = await loadRecord(db, id);
  assert.deepEqual([again?.name, again?.headline, again?.focus, again?.facts.length], ["Folha", "Outra frase", "both", 2]);

  const [first, second] = again!.facts;
  await verifyFacts(db, id, [first!.id]);
  assert.deepEqual((await loadRecord(db, id))?.facts.map(({ verifiedAt }) => verifiedAt !== null), [true, false]);
  await verifyFacts(db, "outro-perfil", [second!.id]);
  assert.equal((await loadRecord(db, id))?.facts[1]?.verifiedAt, null);
});

test("sem chave, ou se a IA falha, o texto já está salvo e o motivo aparece", async () => {
  const resume = await readResumeFile(file("curriculo.docx"));
  const id = await createFromResume(db, resume);
  await assert.rejects(buildProfile(db, id), (error) => error instanceof AiError && error.failure === "no_provider");
  assert.deepEqual([(await loadRecord(db, id))?.baseResume, await db.triageLog.count()], [resume, 0]);

  await connect();
  await assert.rejects(buildProfile(db, id, { ...fakeFetch(() => ({ status: 500, body: {} })), cipherKey, sleep: async () => {} }), AiError);
  const failed = await loadRecord(db, id);
  assert.match(failed?.reading.error ?? "", /fora do ar/);
  assert.equal(failed?.name, "Currículo importado");
  // O provedor fica de castigo, mas a pessoa pedir de novo vale uma nova tentativa.
  await buildProfile(db, id, { sleep: async () => {}, ...fakeFetch(() => claudeReply(JSON.stringify({ ...DRAFT, fatos: [ROLE] }))), cipherKey });
  const built = await loadRecord(db, id);
  assert.deepEqual([built?.name, built?.facts.length, built?.reading.error], ["Recursos Humanos", 1, null]);
});
