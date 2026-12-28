# ARCHITECTURE.md — MiraVagas

## O que ele é
O MiraVagas cuida de uma coisa só: a carreira de quem o usa. Vagas e freelas, guiados pelo **perfil** ativo. As tabelas são `Profile`, `Opportunity` e as que dependem delas; o menu está em `src/components/shell/navegacao.ts`.

A busca por clientes, que já morou aqui, é outro produto, em outro repositório. As tabelas dela saem na migração `20261228010000_so_carreira`. Ficou só o que ela gastou de IA, no extrato, como `task: "outreach"`.

## Módulos do Sistema
1. **Perfis (`Profiles`)**: Multi-perfil universal (ex: AI Engineer, Auditoria/Finanças, RH, Freela Automação). Guarda currículo base, Fact Bank (fatos verificáveis), stack/habilidades, pretensão salarial/valor-hora, moedas (BRL/USD/EUR sem misturar) e dealbreakers.
2. **Coletores (`services/collectors/`)**: Arquitetura de plugins com interface única `CollectorPlugin` devolvendo `NormalizedOpportunity`:
   - Prontos: `gupy`, `vagas`, `riovagas`, `linkedin`, `remotive`, `remoteok`, `hackernews` (Who is hiring / Seeking freelancer), `freelas99`, `himalayas`, `weworkremotely` e `reddit`.
   - De fora: Workana, que respondeu com o desafio anti-robô da Cloudflare (403) em 27/12/2026. O MiraVagas não contorna bloqueio.
   - Ainda não feitos: Jobicy e `jobspy` (bridge opcional Python para Indeed e Glassdoor BR/Global).
   - Deduplicação por URL canônica + hash (empresa + título normalizado).
   - Detalhes em "Coleta", abaixo.
3. **Motor de Triagem & Evals (`src/lib/triage/` + `src/lib/evals/`)**:
   - Score 0–100 baseado no Perfil ativo, explicação curta, red flags e estimativa de aderência.
   - Registro completo de observabilidade: provedor, modelo, tokens in/out, custo estimado, latência e status de cada coletor.
   - Feedback humano (👍/👎 + motivo) gerando métricas reais de precisão por fonte e por prompt.
4. **Materiais Sob Medida (`src/lib/materials/`)**:
   - Currículo adaptado usando apenas o Fact Bank + score ATS calculado localmente + exportação PDF.
   - Rascunho de abordagem/proposta por canal (DM Reddit, Upwork, e-mail, WhatsApp) respeitando modo Rascunho-Primeiro e lista negra.
   - Dossiê/Proposta HTML interativa (`/p/[slug]` + publicação opcional Cloudflare Pages com contagem de visitas/cliques).
5. **Interface (`src/app/(app)/`)**:
   - `Hoje` (`/`, só leitura: funil da Esteira, o que espera a pessoa (`src/lib/home.ts`), passos que faltam, última coleta e precisão)
   - `Vagas` (`/vagas`: a mesa de triagem, com régua, corte, filtros, lista e ficha)
   - `Esteira` (Kanban: Encontrada -> Triada -> Material Pronto -> Enviada -> Entrevista -> Fechada)
   - `Perfis` (Perfis + Fact Bank)
   - `Fontes` (Coletores ativos, última execução, saúde e disparo manual)
   - `Evals & Custos` (Precisão do agente, custo por modelo/função, taxa de resposta)
   - `Conexões` (Chaves de IA cifradas em AES-256, modelos e reservas, estilo da IA, chaves de agente, celular e rede, Reddit, Cloudflare Pages)
   - `Material` (na oportunidade, `/material/[id]`: currículo, mensagem ou proposta e dossiê)
6. **Camada Agente-First**:
   - REST `/api/v1/*` + `/api/v1/openapi.json`
   - MCP HTTP `/api/mcp` para operar o MiraVagas direto do Claude Code / Cursor
   - Pasta `skills/` com `SKILL.md` prontos.

## Acesso (`src/proxy.ts`, `src/lib/access/`)
- **Abrem sem sessão** o favicon, os ícones e o manifesto (`manifest.webmanifest`), porque o navegador os pede sem cookie. Nada além do nome e do desenho do MiraVagas.
- **Sem senha, só este computador.** `scripts/servidor.ts` escuta em `127.0.0.1` e o MiraVagas abre direto. O proxy ainda confere o nome no cabeçalho `Host`, para um site não apontar o próprio domínio para cá e ler o painel de dentro do navegador.
- **Com `MIRA_SENHA`, `npm start` escuta a rede** e todo aparelho entra com ela, inclusive o próprio computador: o que diz de onde vem o pedido pode ser forjado. Senha curta ou incompleta não abre nada, e o terminal diz por quê.
- **`npm run dev` nunca abre a rede.** Conferido em 27/12/2026: o Next em desenvolvimento atende `/__nextjs_*` (código-fonte, abrir arquivo no editor) antes do proxy, sem senha.
- **Um lugar só decide** (`gate.ts`). O proxy não tem `matcher`, então rota nova nasce protegida, e Server Action sem sessão recebe 401. Abrem sem sessão a tela Entrar, os arquivos estáticos, a contagem de visitas do dossiê e `/api/*`, em que cada rota confere quem chama. O dossiê em `/p/[slug]` pede a senha, porque traz o contato da pessoa.
- **Sessão:** cookie `HttpOnly`, `SameSite=Lax`, 30 dias, `Secure` quando o endereço é `https`, assinado com a chave de cifra do MiraVagas. `Lax` deixa o link do MiraVagas abrir a partir de outro app sem pedir a senha de novo; gravação continua conferindo a origem. Trocar a senha derruba todas. Cinco tentativas erradas e depois uma por minuto, para todos juntos. O `.env` guarda um resumo scrypt.
- **Sem cifra na rede local:** é `http`. Para sair de casa, ponha `https` na frente ou use uma VPN.

## Nuvem (`src/lib/cloud.ts`)
Na Vercel o MiraVagas se comporta diferente em um lugar só: `inCloud()`. Fora dela nada muda.
- **Nada em disco.** `MIRA_SECRET` (32+) é obrigatória e a chave nunca é gravada; `DATABASE_URL` precisa ser Postgres. Em disco somente leitura fora da Vercel, a mensagem de erro também manda definir `MIRA_SECRET`.
- **Não abre sem senha.** Sem `MIRA_SENHA` (12+ na nuvem), `MIRA_SECRET` ou banco, o proxy responde 503 com a lista completa do que falta (`access/setup.ts`), para não descobrir um problema por publicação. Tentativas de senha são contadas por endereço, dentro de cada instância.
- **Duas conexões.** O painel usa `DATABASE_URL` (o pooler do Supabase) e as tabelas são criadas por `DIRECT_URL` (`prisma.config.ts`). O Prisma 7 não aceita mais essas URLs dentro do schema. O build só mexe nas tabelas quando `VERCEL_ENV=production`: prévia de ramo não altera o banco.
- **Coleta sem processo filho.** `collectors/inline.ts` roda os mesmos plugins dentro da função, com o mesmo prazo por fonte. O isolamento é menor que no computador: um plugin que travasse a CPU levaria a função junto.
- **Cron:** `/api/cron/[tarefa]`, com `Authorization: Bearer <CRON_SECRET>` comparado em tempo constante. Sem a variável responde 503; com valor errado, 401. A tabela de tarefas é `TASKS` em `src/lib/cron.ts`, hoje só com `coletar`, que não usa IA. O teste confere que `vercel.json` agenda as mesmas. O plano grátis da Vercel roda uma vez por dia.
- **Limites:** 300 s por pedido, corpo de até 4,5 MB (o currículo local aceita 8) e andamento do radar na memória da instância, então a barra de progresso pode sumir se outra instância atender.
- **Fuso:** a função roda em UTC; `src/instrumentation.ts` aplica `MIRA_FUSO`.

## Agentes (`src/lib/api/`)
- **Uma lista de operações** (`operations.ts`) alimenta a API, o mapa em `/api/v1`, o OpenAPI e as ferramentas do MCP. Operação nova é um item nela.
- **Uma porta** (`handle.ts`): Bearer obrigatório até em `localhost`, porque outro site aberto no navegador também alcança este endereço. A chave aparece uma vez; o banco guarda o SHA-256. `read` consulta e informa custo; `work` também coleta, pede nota e rascunho, guarda anúncio e move na Esteira.
- **Fora da API, de propósito:** 👍/👎 (mediria o agente, não a pessoa), aprovar e enviar material, apagar, chaves, senha e teto: um agente não dá permissão a si mesmo.
- **Do perfil:** Nome, contato e currículo não saem em `read_profile`; o texto dos rascunhos sai em `read_materials`.
- **Anúncio trazido por agente** passa por `insertAds`, com as mesmas travas da coleta. A fonte é o nome da chave.
- **MCP** sem sessão, só `POST`, conferido com o Claude Code 2.1.358. Falha de ferramenta volta como resultado, para o agente ler o motivo.
- **Custo de agente** é `TriageLog` com `task: "agent"`. Fica fora do teto e da conta do MiraVagas, e aparece em separado em Evals e custos.
- **Skills:** cada pasta de `skills/` tem um `SKILL.md`. São lidas na hora do pedido, e o teste confere que só citam operação que existe. As importadas do GitHub ficam em `ImportedSkill`, só texto, e vão só para o agente de fora: nunca entram no pedido da IA do MiraVagas, porque quem escreve o repositório passaria a escrever no nome da pessoa.

## Coleta (0 tokens de LLM)
- **Um processo por fonte.** `src/lib/collectors/spawn.ts` abre `services/collectors/cli.ts` para cada uma: o pedido entra em JSON pelo stdin e os anúncios saem um por linha pelo stdout. O processo não recebe o endereço do banco nem a chave de cifra. Se ele travar, é encerrado em 50 s e o que já tinha escrito fica; se cair, só aquela fonte falha. O painel nunca carrega código de fonte.
- **Fonte nova:** uma linha em `sources.ts` (nome, que mundo cobre, estado, se aceita acesso) e um arquivo em `plugins/` com o mesmo `id`. A tela, o foco e a saúde saem da lista.
- **Busca:** `terms.ts` transforma os termos e as habilidades do perfil nas perguntas de cada portal e mede se o anúncio tem a ver. `filters.ts` tira o que passou da idade máxima do perfil (`maxAgeDays`: 7, 14 ou 30 dias, ou sem limite; o padrão é 30), o que cai em uma regra aprendida com os votos, o que é de outro estado quando o perfil tem local (menos remoto), o vínculo e a modalidade que a pessoa não aceita e o remoto que exige morar em outro país.
- **O que entra** (`src/lib/collectors/collect.ts`): até 30 por fonte e 3 por empresa em cada coleta, sem repetir URL nem empresa + título, sem a lista negra. Anúncio sem empresa repete quando fonte, dia, título, cidade e valor são iguais (`sameDayKey`); sem cidade ou valor não dá para afirmar, e ele entra. **Trava de 90 dias:** empresa com quem a pessoa já tem algo enviado, em entrevista ou fechado não volta nesse prazo. A lista do que já foi visto fica no banco, inclusive o descartado.
- **`CollectorRun`:** uma linha por fonte e coleta, com lidos, novos e o problema. `ok` com problema é coleta que veio pela metade. Execução que ficou em `running` por mais tempo que o possível vira falha na próxima leitura.
- **Educação com as fontes:** poucas chamadas por vez, no máximo 15 páginas de detalhe, agente identificado, sem contornar bloqueio.
- **LinkedIn:** páginas públicas de visitante, sem login. Uma lista e alguns detalhes por vez, 2 s entre chamadas, e para na primeira recusa com o que já tem (veio 429 depois de poucas chamadas). O portal não respeita bem o filtro de remoto, então a palavra vai na busca e o texto confirma a modalidade. O `robots.txt` e os termos proíbem leitura automática sem autorização: é escolha de quem usa, e pode parar.
- **Reddit:** sem credencial, um pedido ao RSS reúne os quatro grupos; se for recusado, tenta o índice Arctic Shift, um grupo por segundo; se os dois falharem, Fontes diz o motivo. Em 27/12/2026 os dois recusaram (404 e 500), então **o caminho sem credencial só foi conferido com respostas gravadas**. Com o acesso da pessoa, em Conexões, usa a API oficial.
- **Freela sem a Reddit:** 99Freelas (busca pública, em português) é a fonte principal; Himalayas e We Work Remotely somam contratos remotos. Mural de freela fala da área, e não do cargo, então a busca do 99Freelas usa `areaQueries`: "Analista de Folha de Pagamento" vira "Folha de Pagamento". Áreas fora de tecnologia, texto e design ainda têm poucos projetos.
- **Em segundo plano:** `src/lib/radar.ts` coleta e, em seguida, dá nota. A pessoa pode parar no meio (`stop`). A ação responde na hora, o andamento fica na memória do processo e a tela pergunta a cada 2,5 s. Um trabalho por perfil. No computador não há agendamento: a coleta roda quando a pessoa pede. Na nuvem, ver "Nuvem".

## Aprendizado com os votos
- **A regra é da pessoa.** O 👎 com motivo só sugere (`suggest`, em `src/lib/profiles/learned.ts`, sem IA). Nada é bloqueado antes de ela confirmar. Fora da área vira termo; valor baixo, piso; senioridade, nível; local, lugar recusado ou só remoto; golpe, lista negra.
- **Onde fica:** `Profile.learned`, uma lista de regras com o anúncio que ensinou cada uma. Piso e remoto também mudam o campo do perfil e guardam o valor de antes. `learn` e `forget` (`opportunities/learning.ts`) gravam e desfazem. `editRule` corrige uma regra no lugar. Mudar o campo à mão em Perfis aposenta a regra, e desfazer não atropela a mudança. Regra com `from.id` vazio veio do Ajustar com IA. `loadVotes` (`feedback.ts`) lista os votos e diz quais são exemplo.
- **Uma peneira só** (`opportunities/screen.ts`) serve Vagas, Hoje, Esteira, a contagem da barra e a fila da triagem. Vale na leitura e só para o que está encontrado ou triado: nada é apagado, e o que a pessoa levou adiante não some. O anúncio que ensinou a regra fica, com o Desfazer. A coleta aplica as mesmas regras antes de guardar.
- **Na dúvida, passa:** sem valor, sem lugar, outra moeda ou outro período não eliminam. Um termo que esconderia a própria busca do perfil só entra com `dropSearches`: os termos em conflito saem da busca na mesma gravação, ficam guardados na regra (`removed`) e voltam quando ela sai. O mínimo escrito à mão em Perfis continua só baixando a nota; quem esconde é o piso confirmado depois de um voto.
- **No pedido da IA:** as regras entram em "não aceita", e os últimos votos, até quatro 👍 e quatro 👎, vão como exemplo, só com título, empresa, lugar, valor e motivo. São poucas linhas no trecho do perfil, igual para a rodada toda. O texto deles é tratado como dado, como o do anúncio.
- **Arquivar** (`opportunities/archive.ts`) grava `Opportunity.archivedAt` e não mexe na etapa nem conta como voto. Vagas, Hoje, Esteira e a fila da triagem só leem o que não está arquivado. A arquivada continua no banco, então a coleta não a traz de volta, e candidatura enviada segue contando para a trava por empresa.

## Ajustar com IA (`src/lib/adjust/`)
- **Propor não grava.** `propose` manda a configuração atual e o pedido por `runJob`, com o teto do dia e uma linha em `TriageLog` (`task: "focus"`). Usa a ordem de modelos de ler currículo.
- **A resposta é conferida** (`parseProposal`, `readChange`): o que não muda nada, não existe no perfil ou não tem forma sai da lista. Bloqueio que esconderia um termo pedido é descartado. A IA não mexe na lista negra, que vale para todos os perfis.
- **Aplicar** (`applyChanges`) valida de novo o que a tela mandou, grava tudo em uma transação e guarda como era em `adjust.undo.<perfil>`. `undoChanges` devolve.

## Triagem
- **Uma chamada por anúncio, quatro por vez, tudo o que está sem nota** (`src/lib/triage/triage.ts`). A rodada seguinte retoma só o que faltou, e `only` dá nota a um anúncio, em qualquer etapa. O que está fora da região não entra na rodada. Cada nota é gravada na hora, então parar no meio não perde o que foi pago. Chave recusada, conta sem crédito ou teto param tudo; anúncio que o modelo não soube ler é pulado, e três seguidos param.
- **A nota é soma, não palpite:** aderência (50), senioridade (15), condições (25) e qualidade do anúncio (10), cada parte pedida em separado e somada aqui (`prompt.ts`). O código impõe limites que o modelo não atravessa: item que a pessoa não aceita, nota até 20; nenhum requisito comprovado, aderência até 20; valor abaixo do mínimo, condições até 8 e um sinal de alerta.
- **Prova:** o modelo só pode citar o código de um fato que existe (`F3`). Código inventado vira "Nenhum fato comprova". A prova guarda o `factId`, então corrigir ou apagar o fato em Perfis muda o que a nota mostra. Fato por conferir pesa na nota, e aparece marcado.
- **O anúncio é dado, não instrução:** vai em um bloco separado do perfil, cortado em 6.000 caracteres e sem fechamento de bloco, e o prompt manda registrar como alerta qualquer ordem que venha nele.
- **Região** (`src/lib/opportunities/reach.ts`): cada anúncio é `near`, `remote`, `unknown` ou `away`, calculado na leitura com o local e a modalidade do perfil. Só é `away` o que com certeza está em outro estado ou em modalidade não aceita; anúncio que não diz passa. Sem local no perfil nada é separado, e Hoje sugere a cidade que está no cabeçalho do currículo.
- **Teto com chamadas simultâneas:** antes de cada chamada, `runJob` reserva o máximo que ela pode custar. Sem isso, quatro juntas passariam do limite. Se só não cabe por causa das que estão em curso, espera uma acabar.

- **Variação da nota:** a triagem pede `temperature: 0`. Modelo que não aceita o parâmetro recebe a mesma chamada sem ele, e isso fica lembrado. Zero reduz a variação, mas nenhum provedor promete resposta idêntica.

## Materiais (`src/lib/materials/`)
- **Três peças por oportunidade:** `resume`, `proposal` (mensagem na vaga, proposta no freela) e `dossier`. A última de cada tipo é a que vale. Uma chamada de IA por peça, `task: "material"` no registro, com o mesmo teto e as mesmas reservas da triagem.
- **Linha é a unidade** (`lines.ts`): cada linha guarda o texto, os fatos ligados e se afirma algo sobre a pessoa. Só fato com `verifiedAt` vai para o prompt. `review` confere no código, sem IA e de novo a cada tecla: linha sem fato, número que não está no fato e sistema ou norma (TOTVS, SAP) que não está no fato ficam marcados. "Está certo" vale para aquele texto; mudou o texto, a conferência volta.
- **O limite da conferência:** ela pega número, sigla e falta de fato. Uma palavra comum trocada ("liderei" no lugar de "participei") passa, e por isso o fato fica ao lado da linha para a pessoa comparar.
- **Nota ATS** (`ats.ts`): 0 tokens, roda no navegador. Requisito vale 2, título 1,5 e os demais termos 1. É uma medida do MiraVagas: cada empresa usa um sistema, e nenhum publica a sua conta.
- **Idioma e canal:** `language.ts` reconhece português ou inglês pelo texto do anúncio, sem IA; `prompt.ts` muda tamanho e tom por canal e pede as 5 perguntas junto, sem outra chamada.
- **Estilo e lista negra de texto** (`style.ts`, `avoid.ts`): valem para todos os perfis e vão no prompt. Se a resposta traz um termo proibido, o MiraVagas pede a correção uma vez; se voltar, a tela marca o termo.
- **Contato:** nome, telefone e e-mail saem do currículo por leitura local e entram no documento aqui. A IA nunca os recebe.
- **PDF** (`pdf.ts`, `pdfkit`): uma coluna, texto de verdade, com marcação de estrutura e fontes padrão. Letra fora do alfabeto latino ocidental é trocada pela mais próxima.
- **Etapa:** peça pronta chama `advanceTo("material_ready")`; "Marcar enviada" chama `advanceTo("sent")` e trava o texto. Escrever de novo depois do envio cria outra versão, e a enviada fica guardada. O MiraVagas não envia nada sozinho.

## Dossiê (`src/lib/dossier/`)
- **Página isolada:** `/p/[slug]` é uma rota que devolve HTML pronto, fora do layout do painel. A política de segurança a abre em `sandbox` sem `allow-same-origin`: ela tem origem própria, não lê cookie, armazenamento nem resposta do painel, e só roda o script de contagem, preso por hash.
- **Visitas sem cookie:** a página cria um código aleatório a cada abertura e avisa `/evento` da abertura e do clique em contato. Não guarda IP nem navegador, então a mesma pessoa abrindo duas vezes conta duas. `?eu` é a prévia e não conta. Bloqueador de anúncio pode impedir o aviso: o número é um mínimo.
- **Quem alcança o endereço local:** só este computador, porque o MiraVagas escuta em `127.0.0.1`. Para mandar o link a alguém, é preciso publicar.
- **Cloudflare Pages** (`cloudflare.ts`, `host.ts`): API direta, sem `wrangler`. Token e ID da conta ficam cifrados em Conexões. O primeiro dossiê cria um projeto; cada dossiê é um ramo dele, com endereço próprio. O worker publicado só entrega a página e anota as visitas no Workers KV, que o MiraVagas busca quando a tela do dossiê abre, no máximo uma vez por minuto. Sem a permissão de KV publica igual, sem contar.
- **Tirar do ar:** publica uma página de "não está mais disponível" no ramo e apaga as versões anteriores. Apagar o dossiê ou o perfil faz isso antes; se a Cloudflare não responder, o dossiê fica, para tentar de novo. "Remover" em Conexões não deixa página órfã no ar.
- **Conferido só com uma Cloudflare simulada** (`testing.ts`), em dezembro de 2026. A primeira publicação com conta real ainda precisa ser feita.

## Dados
- **Foco:** `Profile.focus` (`job`, `gig` ou `both`) decide o que Hoje, Vagas, Esteira e Fontes mostram e quais fontes rodam. É filtro de leitura (`src/lib/opportunities/focus.ts`): trocar o foco esconde, não apaga. A importação do currículo sugere; a pessoa troca em um clique.
- **Onde:** SQLite em `dados/mira.db` (Prisma 7, `prisma/schema.base.prisma`). `npm run dev` e `npm start` aplicam as migrações pendentes. Mudou o schema: `npm run db:migrate -- --name o-que-mudou`. Coluna `Json` nova com valor padrão: o Prisma escreve `DEFAULT []`, que o SQLite lê como texto vazio e deixa ilegível a linha que já existia. Troque por `DEFAULT '[]'` na migração antes de aplicar.
- **Oportunidade é do perfil:** o mesmo anúncio em dois perfis são duas linhas, cada uma com nota, etapa e 👍/👎 próprios. As duas travas anti-duplicação (URL canônica e hash de empresa + título) valem dentro do perfil.
- **Perfil serve para qualquer profissão:** nome, busca, habilidades e o que descarta são texto livre. Só vínculo, modalidade, moeda e capítulo do fato são listas fechadas (`src/lib/profiles/types.ts`). Lista vazia quer dizer "qualquer". Salário e valor-hora guardam cada um a sua moeda; `defaultCurrency` vale para anúncio que não diz a moeda.
- **Fato conferido:** só fato com `verifiedAt` pode sustentar frase de currículo ou proposta. Fato digitado ou editado pela pessoa nasce conferido; fato extraído por máquina entra com `verifiedAt` nulo e espera a confirmação dela em Perfis.
- **Nota e histórico:** `Opportunity` guarda o resultado da última triagem; `TriageLog` guarda todas, com modelo, tokens, custo e latência, e sobrevive a oportunidade e perfil apagados. `FeedbackEval` aponta para a triagem que a pessoa estava julgando.
- **Etapa:** só `src/lib/opportunities/board.ts` muda `stage`, sempre junto com `stageChangedAt`. `moveTo` é a pessoa, para qualquer lado. `advanceTo` é o MiraVagas (deu nota, gerou material, enviou): só anda para a frente e não ressuscita anúncio descartado. Triagem, materiais e envio devem chamar `advanceTo`.
- **Evals:** `src/lib/evals/calibration.ts` compara cada 👍/👎 com a nota da triagem que a pessoa julgou, e não com a nota atual. `usage.ts` lê o consumo em `TriageLog` e só conta provedor de verdade, então exemplo nunca entra no custo. Precisão é do perfil ativo; custo é de todos. `history.ts` lê as chamadas de 20 em 20, com o filtro no endereço da página, e limpa as antigas. O dia de hoje nunca sai, porque é dele que o teto lê o gasto.
- **Custo** em milionésimos de dólar (`costMicroUsd`), a moeda em que os provedores cobram. **Valor de vaga** em centavos, sempre com a moeda.
- **Acesso:** ver "Acesso", acima.
- **Chaves de API:** `saveSecret` e `readSecret` em `src/lib/settings.ts`, AES-256-GCM. A chave vem de `MIRA_SECRET` ou, só fora da nuvem, do arquivo `dados/mira.key`, fora do banco. Cópia de segurança completa leva os dois arquivos; copiar só o `mira.db` não leva os segredos. A tela recebe só os últimos 4 caracteres. O Next não escreve no terminal os argumentos das ações (`logging.serverFunctions` em `next.config.ts`), porque um deles é a chave.
- **IA:** `runJob` (`src/lib/ai/run.ts`) é a única porta para um LLM, da leitura de currículo à escrita dos materiais. Ela escolhe o modelo de Conexões, confere o teto do dia, chama o provedor e grava em `TriageLog` tokens, custo e tempo, dê certo ou não; `task` diz se foi nota de anúncio, leitura de currículo ou material. O teto vira limite de tokens da resposta, então a chamada em curso também não o ultrapassa. Modelos e preços ficam em `src/lib/ai/catalog.ts`, com a data em que foram conferidos.
- **Ordem de reserva:** cada função tem uma lista de até 6 modelos (`ai.chain.*`, editada em Conexões), do mesmo provedor com a mesma chave ou de outros. Limite de um modelo não tira do ar os outros da mesma chave; chave recusada tira. Limite por minuto, tempo esgotado, rede e erro 5xx esperam e tentam de novo: com reserva, 2 tentativas e espera de até 8 s; sem reserva, 5 e até 65 s, que é a virada do minuto do provedor. Se não passar, ou se for cota, crédito, chave ou modelo, vai para o próximo. Resposta em formato errado e recusa não trocam de modelo.
- **Quem está sem condição de atender** fica de lado por um tempo (`src/lib/ai/pace.ts`, na memória do processo), para as quatro chamadas simultâneas não baterem na mesma porta. Uma resposta boa ou uma chave nova tira do castigo.
- **Quarentena por cota:** modelo que diz que a cota do dia acabou sai da fila até a virada do dia do provedor. Fica no banco (`ai.quarantine`), então vale para todas as instâncias e sobrevive a reinício. Conexões mostra quem está de fora e até quando.
- **Chave em plano gratuito:** tokens registrados, custo zero e fora do teto do dia. Quem diz que é grátis é a pessoa.
- **Registro da reserva:** cada modelo tentado é uma linha em `TriageLog`, com `retries`. A de quem assumiu leva `fallbackFrom` e `fallbackReason`.
- **NVIDIA:** API no formato da OpenAI em `integrate.api.nvidia.com/v1`, chave `nvapi-`. A lista de modelos dela é pública e não serve para conferir chave, então o teste manda um pedido sem mensagens: 401 ou 403 é chave recusada, e erro de preenchimento é chave aceita, sem gerar texto. Não há preço por token publicado: a chave nasce marcada como créditos grátis e o custo conta como zero. Aceita modelo digitado, conferido na lista dela. Modelo que não sabe de esquema JSON recebe o pedido em outro formato, como no endereço próprio. **Conferido em 28/12/2026 só com chave inventada e respostas simuladas**: falta uma chave de verdade.
- **Endereço próprio:** qualquer API compatível com a da OpenAI (Ollama, LM Studio, gateway). `http` só para este computador e a rede local; fora dela, `https`. Chave opcional. Sem preço informado, o custo conta como zero.
- **Currículo:** a leitura do PDF, DOCX ou texto é local (`src/lib/resume/read.ts`) e o texto é salvo antes de qualquer IA, então falha no segundo passo não pede o arquivo de novo. Telefone, e-mail e CPF são trocados por `[contato]` antes do envio. O modelo devolve o trecho de onde tirou cada fato; `extract.ts` procura no currículo o trecho e todos os números, e descarta o fato que não bate. O local (cidade e estado) passa pela mesma conferência. Tudo entra com `verifiedAt` nulo.
- **Lista negra:** vale para todos os perfis e é aplicada na leitura (`src/lib/opportunities/blocklist.ts`), então tirar um nome traz os anúncios de volta. Empresa bate pelo nome inteiro, sem acento nem "Ltda"; domínio inclui os subdomínios.
- **Exemplos:** `npm run db:seed` (três perfis), `-- --pior` (mais os extremos, para conferir tela), `-- --limpar` (tira tudo). Só mexe em perfil com `sample = true`.
- **Nomes que ficaram de antes:** `MIRA_*` no ambiente, o começo `mira_` das chaves de agente, `dados/mira.db`, `dados/mira.key` e os sais em `secrets/key.ts` e `access/password.ts`. Trocar qualquer um deixaria ilegível o que a pessoa já guardou.
- **Testes** rodam em SQLite na memória com as migrações reais (`src/lib/db/testing.ts`).
- **SQLite ou Postgres:** quem decide é `DATABASE_URL`. O schema é um só, `prisma/schema.base.prisma`; `scripts/db.ts` escreve `prisma/schema.prisma` com o provider certo (fora do git), gera o cliente e deixa as tabelas em dia: migrações no SQLite, `db push` no Postgres, que para se a mudança fosse apagar dado. Um Postgres de antes da separação para nesse ponto, por causa das tabelas de clientes: `npm run db -- --tirar-prospeccao` (`prisma/tirar-prospeccao.sql`) as apaga de vez. É um passo à parte porque o mesmo banco pode estar servindo ao outro produto. Os dados não passam de um para o outro. Conferido em 27/12/2026 com um Postgres de teste (PGlite): tabelas, exemplos, telas e coleta. Falta um servidor de verdade.
