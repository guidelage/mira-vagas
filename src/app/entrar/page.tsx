import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { botao } from "@/components/botao";
import { Simbolo } from "@/components/simbolo";
import { readPassword } from "@/lib/access/password";
import { inCloud } from "@/lib/cloud";

export const metadata: Metadata = { title: "Entrar" };

const ERROS: Record<string, string> = {
  senha: "Senha errada. Confira e tente de novo.",
  espera: "Muitas tentativas. Espere um minuto e tente de novo.",
};

/** Formulário simples, que funciona antes de qualquer script carregar. */
export default async function Entrar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!readPassword().password) redirect("/");
  const { erro } = await searchParams;
  const recado = typeof erro === "string" ? ERROS[erro] : undefined;
  return (
    <main className="grid min-h-dvh content-start justify-items-center bg-fundo px-4 pt-[8dvh] pb-8 mesa:content-center mesa:pt-8">
      <div className="w-full max-w-104 rounded-janela bg-superficie p-6 shadow-contorno mesa:p-8">
        <Simbolo tamanho={40} />
        <h1 className="mt-6 mb-2 text-folha">
          Entrar<span className="text-acao">.</span>
        </h1>
        <p className="text-tinta-2">{inCloud() ? "Este MiraVagas tem senha. É a MIRA_SENHA do projeto na Vercel." : "Este MiraVagas tem senha. É a que você criou no computador em que ele roda."}</p>
        <form method="post" action="/entrar/sessao" className="mt-8 grid gap-4">
          <div>
            <label htmlFor="senha" className="mb-1 block text-meta font-semibold">
              Senha
            </label>
            <input
              id="senha"
              name="senha"
              type="password"
              required
              autoFocus
              autoComplete="current-password"
              aria-invalid={recado ? true : undefined}
              aria-describedby={recado ? "erro" : undefined}
              className="campo h-12 rounded-cartao! px-4!"
            />
            {recado && (
              <p id="erro" role="alert" className="mt-1 text-meta text-erro">
                {recado}
              </p>
            )}
          </div>
          <button type="submit" className={botao("acao", "h-12! rounded-cartao!")}>
            Entrar
          </button>
        </form>
      </div>
    </main>
  );
}
