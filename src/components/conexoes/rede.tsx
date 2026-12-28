import { logoutAction } from "@/app/(app)/conexoes/actions";
import { botao } from "../botao";
import { Comando } from "./comando";

export interface EstadoDaRede {
  /** Publicado na Vercel: qualquer aparelho entra pelo mesmo endereço, com a senha. */
  nuvem: boolean;
  aberta: boolean;
  comSenha: boolean;
  enderecos: readonly string[];
  /** A senha do .env não vale, e por quê. */
  problema: string | null;
}

const Sair = () => (
  <form action={logoutAction}>
    <button type="submit" className={botao("linha")}>
      Sair neste aparelho
    </button>
  </form>
);

export function Rede({ rede: { nuvem, aberta, comSenha, enderecos, problema } }: { rede: EstadoDaRede }) {
  if (nuvem) {
    return (
      <div className="grid gap-4">
        <p className="flex items-baseline gap-2 text-meta text-tinta-2">
          <span aria-hidden="true" className="size-2 flex-none rounded-pilula bg-ok" />
          Na nuvem, com senha e https
        </p>
        <p className="text-tinta-2">Abra este mesmo endereço em qualquer aparelho. Para trocar a senha, mude MIRA_SENHA no projeto da Vercel e publique de novo.</p>
        <Sair />
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <p className="flex items-baseline gap-2 text-meta text-tinta-2">
        <span aria-hidden="true" className={`size-2 flex-none rounded-pilula ${aberta ? "bg-ok" : problema ? "bg-alerta" : "bg-linha-campo"}`} />
        {problema ?? (aberta ? "Aberto na rede, com senha" : comSenha ? "Só este computador abre, porque o MiraVagas está em modo dev" : "Só este computador abre o MiraVagas")}
      </p>
      {aberta &&
        (enderecos.length > 0 ? (
          <Comando rotulo="No celular, na mesma rede, abra" texto={enderecos[0] ?? ""} />
        ) : (
          <p className="text-tinta-2">Este computador não está em nenhuma rede agora.</p>
        ))}
      {!aberta && <Comando rotulo={comSenha ? "Para abrir no celular, feche o MiraVagas e rode" : "Para abrir no celular, crie uma senha no terminal"} texto={comSenha ? "npm start" : "npm run senha"} />}
      {!aberta && !comSenha && <p className="text-meta text-tinta-3">Depois, feche o MiraVagas e abra com npm start.</p>}
      {comSenha && (
        <>
          <p className="text-tinta-2">
            Use em rede de confiança: a conversa entre os aparelhos não é cifrada. Para trocar a senha, rode npm run senha.
          </p>
          <Sair />
        </>
      )}
    </div>
  );
}
