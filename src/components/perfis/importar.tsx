"use client";

import { ClipboardPaste, FileUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { flushSync } from "react-dom";
import { buildProfileAction, importResumeAction } from "@/app/(app)/perfis/actions";
import { MAX_FILE_BYTES, TOO_BIG } from "@/lib/resume/limits";
import { Pensando } from "../affect/pensando";
import { botao } from "../botao";
import { Campo, Formulario, useEdicao, type Resposta } from "../formulario";

type Fase = "parado" | "lendo" | "montando";

/** O arquivo, ou o texto colado, vira um perfil. Escolher o arquivo já começa. */
export function Importar({ leitor }: { leitor: string | null }) {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>("parado");
  const [erro, setErro] = useState("");
  const [arrastando, setArrastando] = useState(false);
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  const arquivo = useRef<HTMLInputElement>(null);
  const naTela = useRef(false);
  useEffect(() => {
    naTela.current = true;
    return () => {
      naTela.current = false;
    };
  }, []);

  // Na hora, mesmo dentro da transição do formulário, que seguraria a mudança até o fim.
  const mostrar = (nova: Fase) => flushSync(() => setFase(nova));

  async function importar(dados: FormData): Promise<Resposta> {
    setErro("");
    mostrar("lendo");
    try {
      const resposta = await importResumeAction(dados);
      if (!resposta.id) {
        mostrar("parado");
        return resposta;
      }
      if (leitor) mostrar("montando");
      // Sem chave ela só atualiza a tela. Com falha, o perfil mostra o motivo.
      await buildProfileAction(resposta.id).catch(() => false);
      // Quem saiu da tela durante a leitura não é puxado de volta.
      if (naTela.current) router.push(`/perfis/${resposta.id}`);
      return resposta;
    } catch (falha) {
      mostrar("parado");
      throw falha;
    }
  }

  async function aoEscolher({ target }: ChangeEvent<HTMLInputElement>) {
    const escolhido = target.files?.[0];
    if (!escolhido) return;
    let problema = escolhido.size > MAX_FILE_BYTES ? TOO_BIG : "";
    if (!problema) {
      const dados = new FormData();
      dados.set("file", escolhido);
      try {
        problema = (await importar(dados)).errors?.file ?? "";
      } catch {
        problema = "O arquivo não foi importado. Tente de novo.";
      }
    }
    target.value = ""; // o mesmo arquivo, corrigido, pode ser escolhido de novo
    if (!problema) return;
    flushSync(() => setErro(problema));
    arquivo.current?.focus();
  }

  const ocupado = fase !== "parado";
  return (
    <section aria-labelledby="importar">
      <h2 id="importar" className="text-nota">
        Importar currículo
      </h2>
      <p className="mt-1 max-w-[66ch] text-tinta-2">
        Envie o currículo que você já usa, ou o PDF que o LinkedIn exporta. O perfil sai preenchido e você só confere.
      </p>

      <div role="status" className={ocupado ? "mt-6 border-y border-linha py-6" : ""}>
        {ocupado && (
          <>
            <p className="font-semibold">
              <Pensando fases={[fase === "lendo" ? "Lendo o texto do currículo" : "Montando o perfil"]} />
            </p>
            <p className="mt-1 max-w-[66ch] text-tinta-2">
              {fase === "lendo"
                ? "Isso acontece neste computador."
                : `${leitor}, está separando os fatos. Pode levar um ou dois minutos. Se você sair desta tela, a leitura continua.`}
            </p>
            <div aria-hidden="true" className="mt-4 h-0.5 overflow-hidden rounded-pilula bg-rebaixo">
              <div className="andamento h-full w-1/3 rounded-pilula bg-acao" />
            </div>
          </>
        )}
      </div>

      {/* Escondido, e não desmontado: se a leitura falhar, o texto colado continua lá. */}
      <div hidden={ocupado}>
        <div
          onDragEnter={() => setArrastando(true)}
          onDragLeave={() => setArrastando(false)}
          onDrop={() => setArrastando(false)}
          className={`relative mt-6 grid justify-items-center gap-3 rounded-folha border border-dashed px-4 py-8 text-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-acao ${
            arrastando ? "border-acao bg-acao-suave" : "border-linha-campo"
          }`}
        >
          <label htmlFor="arquivo-curriculo" className={botao("acao")}>
            <FileUp size={16} />
            Escolher arquivo
          </label>
          <p id="arquivo-ajuda" className="text-meta text-tinta-3">
            ou solte aqui. PDF, DOCX ou TXT de até 8 MB
          </p>
          {/* O campo nativo cobre a área toda: clicar, soltar e teclado funcionam sem código. */}
          <input
            ref={arquivo}
            id="arquivo-curriculo"
            type="file"
            accept=".pdf,.docx,.txt,.md"
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? "arquivo-erro arquivo-ajuda" : "arquivo-ajuda"}
            onChange={aoEscolher}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </div>
        <p id="arquivo-erro" className="mt-2 text-erro empty:hidden">
          {erro}
        </p>

        <div className="mt-4">
          {aberta ? (
            <Formulario
              rotulo="Colar o currículo"
              gravar={(dados) => {
                const envio = new FormData();
                envio.set("text", String(dados.text ?? ""));
                return importar(envio);
              }}
              aoGravar={() => {}}
              aoCancelar={fechar}
              textoGravar="Importar texto"
              variante="linha"
            >
              <Campo nome="text" rotulo="Texto do currículo" ajuda="Cole o texto inteiro.">
                {(atributos) => <textarea {...atributos} rows={10} className="campo max-h-120 min-h-60" />}
              </Campo>
            </Formulario>
          ) : (
            <button ref={refBotao} type="button" onClick={abrir} className={botao("fantasma")}>
              <ClipboardPaste size={16} />
              Colar o texto
            </button>
          )}
        </div>
      </div>

      <p className="mt-4 max-w-[66ch] text-tinta-2">
        {leitor ? (
          <>Quem lê é o {leitor}. Telefone, e-mail e CPF ficam aqui: só o resto do texto é enviado.</>
        ) : (
          <>
            Nenhuma IA ligada: o texto vai para o currículo base e o resto fica para depois. Para o perfil sair pronto,{" "}
            <Link href="/conexoes" className="text-acao underline underline-offset-2">
              ligue uma chave em Conexões
            </Link>
            .
          </>
        )}
      </p>
    </section>
  );
}
