import type { Metadata } from "next";
import Link from "next/link";
import { botao } from "@/components/botao";
import { Simbolo } from "@/components/simbolo";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NaoEncontrada() {
  return (
    <main className="grid min-h-dvh content-start justify-items-start px-4 pt-[18dvh] pb-10 mesa:pl-[max(2.5rem,calc(50vw-35rem))]">
      <Simbolo tamanho={40} />
      <h1 className="mt-8 mb-2 text-folha mesa:text-tela">
        Nada aqui<span className="text-acao">.</span>
      </h1>
      <p className="mb-8 max-w-96 text-tinta-2">Este endereço não existe, ou o que estava nele foi apagado.</p>
      <Link href="/" className={botao("acao")}>
        Ir para Hoje
      </Link>
    </main>
  );
}
