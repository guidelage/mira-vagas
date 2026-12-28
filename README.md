# MiraVagas

Radar pessoal de vagas e freelas. Coleta anúncios, dá nota comparando cada um com o que você já fez e escreve o rascunho do currículo, da proposta e do dossiê, com a prova ao lado de cada frase. Roda no seu computador ou na sua conta da Vercel, para qualquer profissão.

![Tela Hoje, com dados de exemplo](docs/hoje.png)

## Rodar

Precisa do [Node.js](https://nodejs.org) 22.18 ou mais novo.

```bash
npm install
npm run dev
```

Abra `http://localhost:3001`, ligue uma chave de IA em Conexões e solte seu currículo em PDF em Perfis. O MiraVagas lê, separa os fatos e monta a busca. Você confere e aprova.

Prefere ser guiado? `npm run setup` faz a instalação e oferece perfis de exemplo e o acesso pelo celular. Para o uso diário, `npm start` é mais leve que `npm run dev`; na primeira vez ele compila, o que leva cerca de um minuto.

## O que ele faz

| Tela | Para quê |
| --- | --- |
| **Hoje** | O começo do dia: o funil inteiro, o que espera você e o que falta ligar. |
| **Vagas** | O que passou da sua nota de corte, com o fato que comprova cada requisito e o que falta. Dá para filtrar por data e pôr na ordem de nota, data ou salário. |
| **Fontes** | Cada coletor nas últimas 24 horas e por que algum falhou. |
| **Esteira** | Da encontrada à fechada, com há quantos dias cada uma está parada. |
| **Perfis** | Um por tipo de busca, com o Fact Bank: os fatos sobre você que podem ser citados. É também onde ficam as regras aprendidas com os seus votos. |
| **Evals e custos** | Se a nota acerta o seu gosto, medido pelos seus 👍 e 👎, e quanto custou, chamada por chamada. O histórico antigo pode ser limpo; o gasto de hoje fica. |
| **Conexões** | Em três abas: IA e custos, Fontes e publicação, Agentes e acesso. |
| **Material** | Currículo, proposta e dossiê, com a prova de cada frase ao lado. |

**O 👎 ensina.** Diga por que uma vaga não serviu e o MiraVagas sugere uma regra pronta: um termo que não deve mais aparecer, um valor mínimo, um nível, um lugar ou uma empresa. Você confirma ou ajusta, a lista muda na hora e a regra vale nas próximas coletas. Se o termo também está na sua busca, a tela diz qual e oferece tirar de lá e bloquear, tudo junto. Dá para desfazer ali mesmo. Em Perfis, "Aprendido com seus votos" mostra cada regra e cada voto que vai como exemplo para a IA, e tudo pode ser corrigido ou removido.

**Ou peça em palavras.** Em Perfis, "Ajustar com IA" lê um pedido como "não quero estágio, só analista de RH no Rio acima de R$ 2.200" e propõe as mudanças na busca. Você desmarca o que não quiser e aplica. Nada muda antes disso, e dá para desfazer.

**Arquivar não é votar.** Guarde a vaga que você não quer mais acompanhar, em Vagas ou na Esteira. Ela sai das listas e das contas, e volta à mesma etapa em Arquivadas.

Três regras valem em todo lugar:

- **Coletar não gasta IA.** Só a nota e os textos usam o modelo, com registro de tokens e custo e um teto por dia.
- **Frase sem fato fica marcada.** Só fato que você confirmou entra no currículo.
- **Nada sai sozinho.** O MiraVagas prepara o rascunho. Quem revisa e envia é você.

## Qual IA usar

Uma chave basta: Anthropic, OpenAI, Google Gemini, Groq, NVIDIA, OpenRouter ou um endereço compatível com a OpenAI, como o Ollama no seu computador. Dá para pôr mais de um modelo em ordem, e o seguinte assume quando o primeiro falha.

A **NVIDIA** dá créditos de avaliação para modelos abertos. Crie a chave em [build.nvidia.com](https://build.nvidia.com/settings/api-keys), cole em Conexões e ela é reconhecida pelo começo `nvapi-`. Se o modelo que você quer não está na lista, digite o nome dele.

## Fontes

Gupy, Vagas.com, Riovagas, LinkedIn, Remotive, Remote OK, Himalayas, We Work Remotely, Hacker News, 99Freelas e Reddit. Cada uma roda em um processo separado: se uma quebra, as outras seguem.

**LinkedIn e Reddit pedem atenção.** O MiraVagas lê só páginas públicas, sem login, com intervalo entre as chamadas, e para no primeiro bloqueio. Mesmo assim, os termos e o `robots.txt` dos dois restringem leitura automática sem autorização. O uso é por sua conta. As duas fontes limitam rápido e podem parar de responder. No Reddit, quem tem acesso à API oficial pode cadastrá-lo em Conexões.

## No celular

```bash
npm run senha
npm start
```

O endereço para abrir no celular aparece no terminal. Sem senha, o MiraVagas só atende o próprio computador e não pede login.

- Use `npm start`. O `npm run dev` nunca abre para a rede, porque o servidor de desenvolvimento responde a algumas ferramentas antes de pedir a senha.
- O Windows pode perguntar se o Node pode usar a rede. Permita só em redes privadas.
- A conversa entre os aparelhos é `http`, sem cifra. Use em casa, não em rede pública. Fora de casa, prefira uma VPN pessoal ou um proxy com `https`.

## Com um agente

Em Conexões, crie uma chave e cole no terminal o comando que aparece:

```bash
claude mcp add --transport http miravagas http://localhost:3001/api/mcp --header "Authorization: Bearer mira_..."
```

Depois é só pedir: "roda o radar e me diz o que vale a pena hoje".

| Endereço | O que é |
| --- | --- |
| `/api/mcp` | Servidor MCP por HTTP. |
| `/api/v1` | API REST. A raiz devolve o mapa de tudo que dá para fazer. |
| `/api/v1/openapi.json` | A mesma lista em OpenAPI 3.1. |
| `/api/v1/skills` | Os roteiros da pasta [`skills/`](skills), prontos para o agente seguir. |

Toda chamada exige chave, até no próprio computador. Há chave que só consulta e chave que também trabalha. A que trabalha coleta, pede nota e rascunho, guarda anúncio, move na Esteira e arquiva. Nenhuma vota, aprova currículo, envia, muda limite ou apaga.

Em Conexões, Agentes e acesso, dá para importar skills de um repositório público do GitHub. Elas servem ao agente que você ligar; a IA do MiraVagas não as lê. Leia antes de importar. O agente informa o gasto dele em `POST /api/v1/costs`, e o valor aparece em Evals e custos.

## Na nuvem, 24 horas

Com Vercel e Supabase, o MiraVagas fica no ar sem o seu computador ligado. O plano grátis dos dois serve para começar.

1. No [Supabase](https://supabase.com), crie um projeto. Em **Connect**, copie dois endereços: **Transaction pooler** (porta 6543) e **Session pooler** (porta 5432).
2. Faça um fork deste repositório e importe na [Vercel](https://vercel.com/new).
3. Antes de publicar, cadastre em **Environment Variables**, para Production:

| Variável | O que pôr |
| --- | --- |
| `DATABASE_URL` | O endereço do Transaction pooler. |
| `DIRECT_URL` | O endereço do Session pooler. Serve para criar as tabelas. |
| `MIRA_SECRET` | 32 caracteres ou mais, ao acaso. Protege as chaves guardadas no banco. Guarde uma cópia: trocar obriga a cadastrar tudo de novo. |
| `MIRA_SENHA` | A senha para entrar, com 12 caracteres ou mais. |
| `CRON_SECRET` | 16 caracteres ou mais, ao acaso. Libera a coleta diária. |
| `MIRA_FUSO` | Opcional. Padrão: `America/Sao_Paulo`. |

4. Publique. Para usar um domínio seu, cadastre-o em **Settings, Domains**, na Vercel. As tabelas são criadas no build. Se faltar algo, a página diz o que é, em vez de abrir sem proteção.

Para gerar um segredo:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

O que muda em relação ao computador:

- O banco começa vazio. Os dados não passam do SQLite para o Postgres.
- A coleta roda sozinha uma vez por dia, às 9h UTC (6h de Brasília), que é o limite do plano grátis da Vercel. Mude em `vercel.json`. Ela traz os anúncios, mas não dá nota: a IA só roda quando você pede.
- Cada tarefa tem até 5 minutos. Coleta ou nota que passar disso continua de onde parou na próxima vez.
- Currículo em arquivo vai até 4 MB, por limite da Vercel.

**Tinha a versão com Prospecção?** Ela virou outro produto. No SQLite, as tabelas dela saem sozinhas na próxima abertura: copie a pasta `dados` antes, se quiser guardá-las. No Postgres, a publicação para e avisa; com o endereço do banco no `.env`, rode `npm run db -- --tirar-prospeccao` uma vez. Não faça isso em um banco que o outro produto ainda usa.

**Só o Postgres, no seu computador ou servidor:** aponte `DATABASE_URL` no `.env` e rode `npm run db`. Em servidor próprio, defina também `MIRA_SENHA` e `MIRA_SECRET` e ponha `https` na frente.

## Como é por dentro

```
src/app           telas, API e MCP (Next.js, React)
src/lib           regras: triagem, materiais, evals, acesso, API
services          coletores, sem acesso ao banco
prisma            schema único para SQLite e Postgres
skills            roteiros para agentes
dados             seu banco e sua chave de cifra, fora do git
```

Uma fonte nova é um arquivo em `services/collectors/plugins` e uma linha em `sources.ts`. Os detalhes estão em [ARCHITECTURE.md](ARCHITECTURE.md), e as regras de tela, em [DESIGN.md](DESIGN.md).

```bash
npm test
npm run lint
npm run types
npm run build
```

## Seus dados

Ficam em `dados/`, que o git ignora, junto com o `.env`. As chaves de API são cifradas com AES-256. Para copiar tudo, leve a pasta `dados` inteira: o banco sem o `mira.key` não abre as chaves.

Quando você usa uma IA, o texto do anúncio e seus fatos vão para o provedor que você escolheu. Telefone, e-mail e CPF saem do currículo antes do envio. Se você ligar a Cloudflare, os dossiês que publicar ficam em um endereço público da sua conta.

## Créditos

A importação de skills do GitHub veio do **Garimpo**, de Matheus Mongarde (MIT), adaptada para o MiraVagas. O texto da licença está em [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Licença

[MIT](LICENSE)
