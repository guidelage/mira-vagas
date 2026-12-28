import type { Metadata } from "next";
import Link from "next/link";
import { botao } from "@/components/botao";
import { Simbolo } from "@/components/simbolo";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NaoEncontrada() {
  return (
    <main className="grid min-h-dvh content-start justify-items-center bg-fundo px-4 pt-[8dvh] pb-8 mesa:content-center mesa:pt-8">
      <div className="w-full max-w-104 rounded-janela bg-superficie p-6 shadow-contorno mesa:p-8">
        <Simbolo tamanho={40} />
        <h1 className="mt-6 mb-2 text-folha">
          Nada aqui<span className="text-acao">.</span>
        </h1>
        <p className="text-tinta-2">Este endereço não existe, ou o que estava nele foi apagado.</p>
        <Link href="/" className={botao("acao", "mt-8 h-12! w-full rounded-cartao!")}>
          Ir para Hoje
        </Link>
      </div>
    </main>
  );
}
