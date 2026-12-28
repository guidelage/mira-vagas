import { CircleUserRound, LogOut } from "lucide-react";
import Link from "next/link";
import { logoutAction } from "@/app/(app)/conexoes/actions";

/**
 * Quem está usando, no pé da barra. Hoje a instalação tem uma senha só, sem nome de pessoa: a tela
 * diz como se entrou. Leva a Conexões, onde o acesso se ajusta; com senha, também sai.
 */
export function Conta({ comSenha }: { comSenha: boolean }) {
  const nome = comSenha ? "Acesso com senha" : "Acesso local";
  const detalhe = comSenha ? "Neste aparelho" : "Só neste computador";
  return (
    <section aria-label="Conta" className="flex items-center gap-1 mesa:recolhida:flex-col">
      <Link
        href="/conexoes#rede"
        title={`${nome}. ${detalhe}. Ajustar em Conexões`}
        className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-controle px-2 py-2 text-meta text-tinta-2 transition-[background-color] duration-120 ease-out hover:bg-rebaixo/50 hover:text-tinta max-mesa:min-h-11 mesa:recolhida:w-full mesa:recolhida:flex-none mesa:recolhida:justify-center mesa:recolhida:px-0"
      >
        <CircleUserRound size={20} aria-hidden="true" />
        <span className="min-w-0 mesa:recolhida:sr-only">
          <span className="block font-semibold text-tinta">{nome}</span>
          <span className="block text-tinta-3">{detalhe}</span>
        </span>
      </Link>
      {comSenha && (
        <form action={logoutAction} className="flex-none">
          <button type="submit" aria-label="Sair" title="Sair neste aparelho" className="flex size-10 items-center justify-center rounded-controle text-tinta-2 transition-[background-color] duration-120 ease-out hover:bg-rebaixo/50 hover:text-tinta max-mesa:size-11 pointer-coarse:size-11">
            <LogOut size={16} aria-hidden="true" />
          </button>
        </form>
      )}
    </section>
  );
}
