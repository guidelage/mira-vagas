---
name: MiraVagas
status: aprovado (2026-12-26)
colors:
  fundo: "#F3F5F4"
  superficie: "#FFFFFF"
  rebaixo: "#E9EDEB"
  elevado: "#FFFFFF"
  tinta: "#141817"
  tinta-2: "#46504C"
  tinta-3: "#616B67"
  linha: "#DEE3E0"
  linha-forte: "#C3CAC7"
  linha-campo: "#828C88"
  acao: "#0F5257"
  acao-forte: "#0A3D41"
  acao-suave: "#E1ECEC"
  acao-texto: "#FFFFFF"
  ok: "#3F6620"
  ok-suave: "#EAF0E2"
  alerta: "#855200"
  alerta-suave: "#F7EDDB"
  erro: "#A2342B"
  erro-suave: "#F8E8E5"
  dark-fundo: "#0F1211"
  dark-superficie: "#171B1A"
  dark-rebaixo: "#202524"
  dark-elevado: "#262C2A"
  dark-tinta: "#E8ECEA"
  dark-tinta-2: "#B1BAB6"
  dark-tinta-3: "#8D9793"
  dark-linha: "#272D2B"
  dark-linha-forte: "#3B4340"
  dark-linha-campo: "#6C7672"
  dark-acao: "#8DBFC1"
  dark-acao-forte: "#A9D2D3"
  dark-acao-suave: "#1B2F30"
  dark-acao-texto: "#0B2224"
  dark-ok: "#A3C07F"
  dark-ok-suave: "#212A19"
  dark-alerta: "#DDB06A"
  dark-alerta-suave: "#2E2616"
  dark-erro: "#E59A8F"
  dark-erro-suave: "#331F1C"
type:
  sans: "Hanken Grotesk"
  mono: "Spline Sans Mono"
  scale: [12, 13, 15, 19, 23, 29, 37, 46]
radius: { marca: 6, segmento: 8, controle: 10, cartao: 12, folha: 16, janela: 24, pilula: 999 }
---

# Design System: MiraVagas

Este arquivo é a lei visual do MiraVagas. Onde o código divergir, a regra daqui ganha e a
tela é ajustada. Identidade definida só com o método `/cara-propria`. Telas prontas,
ligadas ao banco: Hoje, Vagas, Fontes, Esteira, Perfis, Evals e custos, Conexões e Material.

## Diretrizes obrigatórias de design

Estas 25 regras valem para toda tela, componente e mudança visual do MiraVagas, e são conferidas
uma a uma nas capturas reais (seção 7) antes de dizer que algo está pronto. As seções
seguintes dizem como o MiraVagas cumpre cada uma. Em caso de dúvida, estas ganham.

### D1. Cantos arredondados e formas
1. Use cantos arredondados diferentes para componentes de tamanhos diferentes.
2. Ajuste os cantos arredondados das camadas internas de acordo com os das camadas externas e o espaçamento (raios concêntricos).
3. Não faça todos os botões e rótulos em formato de cápsula.
4. Mantenha os cantos arredondados uniformes em componentes do mesmo tipo.

### D2. Espaçamento e áreas em branco
5. Dê preferência aos seguintes espaçamentos em pixels: `4, 8, 12, 16, 24, 32, 48`.
6. O espaçamento dentro dos grupos deve ser menor que o espaçamento entre grupos.
7. O texto não pode ficar colado nas bordas dos cartões.
8. Evite grandes áreas em branco sem propósito.

### D3. Alinhamento e layout
9. Alinhe rigorosamente títulos, textos, ícones e botões.
10. Padronize o tamanho e a espessura dos ícones e o espaçamento entre os caracteres.
11. Use recuos para diferenciar os níveis de menu.
12. Não transforme todo o conteúdo em cartões do mesmo tamanho.

### D4. Tipografia e hierarquia da informação
13. Cada área deve ter um foco visual claro.
14. Evite deixar todos os textos em negrito ao mesmo tempo.
15. Diminua a ênfase do texto auxiliar, mas mantenha-o claro e legível.
16. Destaque os números principais e padronize o alinhamento dos números (`tabular-nums`).

### D5. Cores e elementos decorativos
17. Não use gradientes azul-roxo e efeitos de brilho por padrão.
18. Não adicione fundos coloridos a todos os ícones.
19. Reduza os cartões dentro de cartões e as bordas repetidas.
20. Use sombras suaves e naturais, evitando sombras pesadas.
21. Não diferencie estados apenas pela cor (sempre acompanhe com texto, ícone ou forma).

### D6. Identidade do produto
22. Evite modelos de design de página inicial todos iguais.
23. Defina o estilo de design de acordo com a finalidade do produto.
24. Use conteúdo real, sem inventar dados e funcionalidades.
25. Mantenha a consistência da marca, da tipografia e do estilo de interação.

## 0. Ficha

- **O que é:** radar pessoal de vagas e freelas que coleta, dá nota e prepara o material.
- **Para quem:** uma pessoa, no próprio computador, de qualquer profissão. Abre de manhã, decide rápido e desconfia de nota dada por IA.
- **O que ganha em 5 segundos:** o que passou do corte hoje e o que está esperando por ela.
- **A ação que conta:** decidir sobre uma oportunidade (gerar o material ou descartar).
- **A prova que existe:** o fato do Fact Bank que sustenta cada requisito. Sem fato, a tela diz que não há.

## 1. Atmosfera

**Instrumento óptico.** MiraVagas é o que se usa para medir e apontar. A interface é
feita como um instrumento de precisão: vidro neutro, traço fino gravado, um índice
que marca a leitura.

- **Material:** vidro óptico. Neutros puxados cerca de 2% para o verde frio do vidro, em três camadas: janela, painel, rebaixo.
- **Luz:** um fio de 1px separa tudo que está parado (`--contorno`). Sombra só no que flutua (menu, gaveta, item arrastado).
- **Cor de ação:** petróleo, a cor que a chapa de vidro tem quando vista pela aresta. É a única cor do produto fora dos estados.
- **Voz da letra:** uma família só, como em app nativo. Hanken Grotesk, limpa e com algarismos de largura igual por padrão.

**A assinatura é a régua.** Uma escala graduada que mostra dado real e responde à
mão. É o único elemento "de marca" dentro das telas (ver 4.1).

Travas:

- Sem vidro fosco, `backdrop-filter`, gradiente, brilho ou textura de fundo. "Vidro" aqui é cor e traço, nunca transparência.
- Sem varredura de radar, alvo, mira telescópica ou círculo concêntrico. A metáfora é a escala, não a arma nem o radar verde.
- Nada da cara do Garimpo e do ZapFlow: sem botão grafite, sem rótulo azul em caixa alta, sem hachura, sem número em mono, sem ícone em quadradinho, sem fileira de caixas.
- Do estilo-mongarde só a técnica (barra recolhível, tema sem piscar).

Temas: cada token de cor é um `light-dark(claro, escuro)`, e quem decide é o
`color-scheme`. Padrão é seguir o sistema. Só a escolha manual grava
`data-theme="light" | "dark"` no `<html>`; ela mora no cookie `miravagas-theme`, que o
servidor lê, então a página já chega no tema certo, sem script no `<head>`. O nome é
`data-theme`, e não `data-tema`, porque o affectui já lê esse atributo. O controle fica
no rodapé da barra lateral e, no celular, em "Mais".

## 2. Cores e papéis

Sempre o token, nunca o hex solto. Os valores moram em `src/app/tokens.css` e são
expostos ao Tailwind 4 por `@theme inline`. Proibido `dark:` por componente.

| Token | Claro | Escuro | Papel |
|---|---|---|---|
| `--fundo` | `#F3F5F4` | `#0F1211` | a janela: barra lateral, cabeçalho e a folha encaixada |
| `--superficie` | `#FFFFFF` | `#171B1A` | painel, ficha, campo e botão de linha |
| `--rebaixo` | `#E9EDEB` | `#202524` | trilho do segmentado, item ativo do menu, bloco de código |
| `--calha` | `--rebaixo` | `--superficie` | trilho da Esteira; o cartão, em `elevado`, sai dele nos dois temas |
| `--elevado` | `#FFFFFF` | `#262C2A` | menu, gaveta, segmento ligado |
| `--tinta` | `#141817` | `#E8ECEA` | texto principal, nota acima do corte |
| `--tinta-2` | `#46504C` | `#B1BAB6` | texto de apoio, rótulo |
| `--tinta-3` | `#616B67` | `#8D9793` | metadado, placeholder |
| `--linha` | `#DEE3E0` | `#272D2B` | divisória |
| `--linha-forte` | `#C3CAC7` | `#3B4340` | borda de botão e de janela, traço menor da régua |
| `--linha-campo` | `#828C88` | `#6C7672` | borda de campo e interruptor desligado (3:1) |
| `--acao` | `#0F5257` | `#8DBFC1` | botão primário, link (sempre sublinhado), foco, índice da régua, tela aberta, ponto do título |
| `--acao-forte` | `#0A3D41` | `#A9D2D3` | hover do primário |
| `--acao-suave` | `#E1ECEC` | `#1B2F30` | linha selecionada, marcação ligada, seleção de texto |
| `--acao-texto` | `#FFFFFF` | `#0B2224` | texto sobre a ação |
| `--ok` / `-suave` | `#3F6620` / `#EAF0E2` | `#A3C07F` / `#212A19` | só estado |
| `--alerta` / `-suave` | `#855200` / `#F7EDDB` | `#DDB06A` / `#2E2616` | só estado |
| `--erro` / `-suave` | `#A2342B` / `#F8E8E5` | `#E59A8F` / `#331F1C` | só estado |

- Contraste calculado nos dois temas: todo texto passa de 4,5:1 em fundo, superfície, rebaixo e elevado (o menor é `tinta-3` sobre `acao-suave`, 4,57). `linha-campo` passa de 3:1 em fundo e superfície.
- Fora de `tokens.css`, só o manifesto e a cor da barra do celular (`manifest.ts`, `layout.tsx`) repetem `--fundo`, porque não leem CSS. Os ícones do celular saem dos tokens por `npm run icones`.
- Não existe `--info`. Informação é texto; link e foco usam a ação.
- **Nota não tem cor de semáforo.** Nada de verde para 90 e vermelho para 40. Acima do corte é `tinta`, abaixo é `linha-campo` na régua e `tinta-3` em texto.
- Vaga e freela se distinguem por palavra, nunca por cor.
- Estado sempre leva ícone ou texto junto da cor.

## 3. Tipografia

- **Hanken Grotesk** variável (`font-sans`): tudo. Pesos 400, 500 e 600. Nunca 700.
- **Spline Sans Mono** variável (`font-mono`): só chave de API, log, JSON e comando. Número de interface nunca vai em mono.
- Servidas do próprio projeto: `@fontsource-variable/hanken-grotesk` e `@fontsource-variable/spline-sans-mono` (OFL), com `font-display: swap`. Nada de fonte por `<link>`: o MiraVagas roda offline. A latina é pedida junto com o HTML (`preload`), e a reserva "Hanken Reserva" tem as medidas dela, para a tela não pular na troca.
- `font-variant-numeric: tabular-nums` no `body`.

Por que esta fonte: foram medidas cinco no navegador. Wix Madefor não tem numeral
tabular, Schibsted abre buraco na pontuação dos valores e Mona Sans corta o zero.
Na Hanken os algarismos têm a mesma largura sem ligar nada.

| Degrau | Uso | Peso | Tracking | Entrelinha |
|---|---|---|---|---|
| 46 | o número da tela, um por tela no máximo | 600 | −0,03em | 1,1 |
| 37 | título de tela (29 no celular) | 600 | −0,032em | 1,1 |
| 29 | título da folha (23 no celular), número principal | 600 | −0,022em | 1,15 |
| 23 | nota na lista, quantidade no trilho | 600 | −0,02em | 24px |
| 19 | seção dentro da folha | 600 | −0,015em | 1,3 |
| 15 | corpo, botão, campo, item de lista | 400 a 600 | 0 | 1,5 |
| 13 | metadado, rótulo de campo, tabela densa | 400 a 600 | 0 | 1,5 |
| 12 | número da régua, legenda da barra de abas | 400 | 0 | 1,3 |

Escala 1,25 a partir de 15. O 13 é a única exceção à razão: é o corpo do macOS e
serve para metadado e log. No código a escala está em `rem`. Texto corrido nunca desce de 15. No celular, campo de
texto usa 16 para o iOS não dar zoom. Medida de leitura: até 66 caracteres.

**Sem caixa alta.** Rótulo é frase normal, 13px, peso 400 ou 600.

## 4. Componentes

### 4.1 Régua

Escala horizontal que mostra uma distribuição real e tem um índice na cor de ação.

- Traço base e traços menores em `linha-forte`; traço de dezena em `tinta-3`; números a cada 10 (a cada 20 abaixo de 500px de largura).
- Pontos de 6px acima da escala, um por item. Item selecionado: 8px na cor de ação. Até 4 pontos empilhados; se alguma pilha passa disso, a régua inteira vira barras verticais de 2px com altura proporcional.
- Índice: a agulha, traço vertical de 4px com pontas redondas na cor de ação, com rótulo ("Corte 70") à esquerda. Abaixo de 15 o rótulo passa para a direita.
- Quando o índice é ajustável, é um `input type="range"` real por baixo: setas do teclado, nome acessível, alvo de 44px. Arrastar filtra a lista na hora e salva ao soltar.
- Sem animação de entrada. Mudança de seleção: 180ms.
- **Só aparece quando a tela tem um eixo de verdade.** Régua decorativa é reprovação.

| Onde | Eixo | Índice |
|---|---|---|
| Vagas | nota de 0 a 100 | nota de corte, ajustável |
| Fontes | últimas 24 horas | agora |
| Evals e custos | nota de 0 a 100 | nota de corte, só leitura |
| Trace de uma execução | duração em segundos | passo selecionado |

Hoje, Esteira, Perfis, Conexões e Material não têm régua.

### 4.2 Linha de oportunidade

Três colunas: nota (40px, à direita), título com organização e lugar, valor com
fonte e idade. Divisória começa no texto, não na nota. Selecionada: fundo
`acao-suave`, raio 10. O título quebra em até duas linhas antes de cortar. Em lista
estreita (menos de 448px) a fonte e a idade também quebram.

- Valor sempre com a moeda (`R$ 14.200`, `US$ 3.800`, `€ 900`). Por hora e por ano levam o período (`US$ 70/h`, `US$ 148.000/ano`); mensal e total, não. Moedas diferentes nunca se somam nem se ordenam juntas sem avisar.
- Sem valor informado: "sem valor". Sem nota: "sem nota", fora da régua.

### 4.3 Prova

Tabela de três colunas: marca, o que a vaga pede, o fato que comprova. `Check` em
`ok` quando há fato; `Minus` em `alerta` e "Nenhum fato comprova" quando não há. É
a explicação da nota e a base do currículo. Nunca trocar por parágrafo de IA.
Fato que a pessoa ainda não conferiu leva `CircleDashed` em `alerta` e a linha
"Falta você conferir em Perfis". Anúncio sem nota mostra o começo do próprio texto.

**Linha de fato** (Perfis): fato e onde aconteceu, evidência e de onde veio, métrica
à direita. `Check` em `ok` com a data da conferência; `CircleDashed` em `alerta` e
"Falta conferir" quando o fato foi extraído e ninguém confirmou, com o botão
Confirmar fato. Sem link nem documento, a linha diz "sem comprovante". Fato tirado
do currículo mostra o trecho de onde saiu. Com algum por conferir, o topo do banco
ganha Confirmar todos, que passa a ser o botão cheio; Adicionar fato vira linha.

### 4.4 Trilho e cartão da Esteira

- **Trilho:** fundo `calha`, raio 16, recheio de 4px. Nome, quantidade em 23 e valores em cima, alinhados entre os seis; embaixo, a fila com rolagem própria. No mínimo 192px; quando não cabem, só o quadro rola de lado, nunca a página. Vazio diz o que entra ali.
- **Valores:** salário nunca se soma, porque a pessoa vai ficar com uma vaga só. A etapa mostra "média R$ 2.400 · até R$ 4.800", uma linha por moeda e período; com uma vaga só, o valor dela. Valor por hora vira faixa. Quando quase nenhuma informa o valor, "12 acima do corte". Soma ("R$ 9.600 em projetos") só de projeto e só quando o recorte é Freelas. Vale também para o funil de Hoje.
- **Cartão:** `elevado` com `--contorno`, raio 12, 8px entre um e outro; ao passar o mouse, `--contorno-forte`. Título (até 3), empresa ou "Freela", valor, nota e tempo na etapa. Com 7 dias em Pronta para enviar, Enviada ou Entrevista, o tempo ganha relógio e `alerta`.
- **Mover:** seta para a etapa seguinte e seletor com as seis, no pé do cartão. No mouse aparecem ao passar ou focar; no toque ficam sempre à vista, com 44px. Arrastar é o atalho do mouse, com o trilho de destino em `rebaixo`. O foco vai com o cartão.
- **Aviso:** toda mudança mostra para onde foi e Desfazer, por 12 segundos. Desfazer devolve também a data da etapa. Vários avisos se empilham no mesmo lugar.
- **Filtros:** um botão só, "Filtrar", com vaga ou freela, paradas, sem currículo ou proposta, sem valor informado e moeda, cada um com a contagem. Marcados do mesmo grupo se somam; de grupos diferentes, se cruzam. Os valores do trilho seguem o filtro. Ao lado dele, o período de publicação, igual ao de Vagas. Quem só procura vaga não vê o grupo de trilha, e quem tem uma moeda só não vê o de moeda.
- **Celular:** as seis etapas em blocos de raio 12, 3 por 2, com as quantidades, e um trilho por vez.

### 4.5 Curva de calibração

- Um ponto de 10px por faixa de dez notas, na nota média da faixa, ligado por linha de 2px em `tinta`. Abaixo do corte o ponto é `linha-campo`. A diagonal tracejada é onde nota e aprovação seriam iguais.
- Rótulo "3 de 4" do lado por onde a linha não passa; some abaixo de 512px e quando bateria no vizinho. A tabela por faixa, logo abaixo, tem todos os números.
- Menos de 30 votos: a tela diz que a curva ainda muda. Nenhum voto: sem gráfico, com o caminho para Vagas.
- **Medidor do teto:** barra de 8px em `tinta`; `alerta` a partir de 80%, `erro` ao atingir. Sempre com ícone e frase do que sobra.

### 4.6 Básicos

- **Botão:** 40px de altura (44 no toque, 48 na barra de ação do celular), raio 10, 15px/600, ícone de 16. Variantes: ação (cheio), linha (`superficie` e borda `linha-forte`), fantasma (texto `tinta-2`), perigo (linha com texto `erro`). `:active` escala 0,97. Um cheio por tela. Nunca em pílula.
- **Campo:** 40px (44 no toque), raio 10, fundo `superficie`, borda `linha-campo`, rótulo em cima. O erro toma o lugar da ajuda, embaixo, e diz o que fazer: o botão não foge de quem vai tocar nele.
- **Marcações:** opções de um clique que somam (vínculo, modalidade). Caixa de linha de 40px (44 no toque); marcada, fundo `acao-suave` e `Check`. Nenhuma marcada quer dizer "qualquer", e a ajuda diz isso.
- **Segmentado:** trilho `rebaixo` de raio 10, segmento ligado em `elevado`, raio 8, com `--contorno`. A marca desliza de uma opção à outra. No toque o segmento tem 44px de altura.
- **Seletor de perfil:** `select` nativo de 56px com o rótulo dentro, raio 10. A lista aberta segue o menu; no celular abre o seletor do sistema. Com a barra recolhida, caixa de 40px com as iniciais.
- **Abas de tela** (Perfis e Conexões): 44px, com linha embaixo; a aberta leva um traço de 2px na cor de ação e peso 600. Nome comprido corta em 320px e aparece inteiro na dica. A fila rola de lado, nunca a página, e traz a aba aberta para a vista: no celular a aba corta em 256px, para a aberta caber inteira; o que passa da borda esmaece em 56px e, no mouse, ganha uma seta.
- **Painel:** `superficie` com `--contorno` sobre a folha, raio 16, recheio de 24px (16 no celular). Painel dentro de painel, nunca: dentro dele, o que se repete se separa por linha.
- **Selo de estado:** ponto de 8px e texto. Pílula colorida só na Esteira e nos Evals.
- **Tabela:** 13px, cabeçalho em `tinta-3`, número à direita, linha de 40px. No celular vira lista com os três campos que importam.
- **Menu e gaveta:** menu em `elevado`, raio 12; gaveta em `superficie`, raio 24, a 8px das bordas da janela, os dois com `--sombra-alta`. Gaveta de até 440px à direita; no celular sobe de baixo. Fecha com Esc, clique fora e botão, e sai por onde entrou (200ms) antes de sumir. A peça é `src/components/janela.tsx`, um `<dialog>` com o véu em `--veu`.
- **Diálogo:** só para o que não tem volta e pede escolha, como Limpar histórico. Até 448px no meio da tela, embaixo no celular, em `elevado`, raio 24. Diz quanto sai antes do botão, que é de linha em `erro`. Tudo o que dá para desfazer dispensa pergunta.
- **Arquivadas:** botão quieto com a quantidade, junto dos filtros de Vagas e da Esteira. Só aparece quando há alguma. Abre a gaveta com Restaurar em cada linha.
- **Ajustar com IA:** gaveta em três passos no mesmo lugar: o pedido em palavras, as mudanças marcadas em grupos com o valor de hoje embaixo, e o que foi feito com Desfazer. Um botão cheio por passo.
- **Estado vazio:** uma frase com o que vai aparecer ali e um botão que faz aparecer. Sem ilustração.
- **Gravação:** a tela muda na hora. Se o banco recusar, volta ao que estava salvo e diz o que não foi salvo, perto de onde a pessoa clicou.
- **Edição no lugar:** um lápis por seção troca a leitura pelo formulário, no mesmo ponto da página. Esc fecha se nada mudou. Erro vai embaixo do campo, com o foco no primeiro. Ao fechar, o foco volta ao lápis. Com um formulário aberto, o botão cheio da tela vira linha e o cheio passa a ser o Salvar.
- **Entrada automática primeiro:** todo cadastro abre com o caminho que preenche sozinho (importar, colar, reconhecer), com o botão cheio. O formulário vem abaixo, com botão de linha.
- **Soltar arquivo:** área tracejada em `linha-campo`, raio 12, com o botão cheio no centro; arrastando por cima, `acao` e `acao-suave`. Escolher o arquivo já começa. O erro fica embaixo dela e diz o que fazer.
- **Espera longa:** o nome da etapa, quem está trabalhando, quanto costuma levar e um traço de 2px que corre. Sem porcentagem inventada. Sair da tela não interrompe.
- **Divisa:** em Vagas e, acima de 1100px, em Material, a fronteira entre as duas colunas é arrastável no mouse, anda com as setas e volta ao padrão com dois cliques. A largura fica no cookie `miravagas-divisa`, e a página já chega com ela.
- **Barra presa no pé da folha:** fica fora do que rola, com uma linha em cima. O texto termina 32px antes dela e nunca esmaece nem é cortado no meio dos botões.
- **Trabalho em segundo plano** (coleta e notas): o traço de 2px corre sobre a linha entre o cabeçalho e o miolo, e na fase das notas ele cresce com o que já foi feito. O resumo da tela conta: "Coletando: 3 de 9 fontes prontas", depois "11 novas coletadas. Dando nota: 5 de 15." Espera e troca de IA entram na mesma frase. Coletar vira Parar enquanto roda. Os números são reais. Nada trava, o que chega entra na lista, e ao fim o resumo diz o saldo a quem estava olhando.
- **Sem nota:** acima da lista de Vagas, o motivo em uma frase e o botão que resolve ("Dar nota às 5 pendentes", Abrir Conexões ou Mudar o teto). A folha de um anúncio sem nota tem o seu próprio "Dar nota".
- **Filtros de Vagas:** no alto da lista, sem caixa: busca por título ou empresa e, embaixo, região, fonte, nota, período e ordem em `select` nativo de 13px sem borda. Filtro fora do padrão fica em `acao` sobre `acao-suave`, 600, e "Limpar" aparece na linha da busca. Os pontos da régua seguem o filtro. "Escolher datas" abre De e Até logo abaixo, e uma data só já vale. Em "Maior salário", cada moeda forma o seu bloco, com o real primeiro. O que as regras da pessoa escondem vira uma linha quieta com a contagem e "Ver regras".
- **Ordem de modelos:** lista numerada por função: Primeiro, Reserva 1, Reserva 2. Cada linha tem o `select`, subir e tirar; "Outro modelo na chave Google" repete o provedor sem pedir chave; "Digitar outro modelo", só com a NVIDIA ligada, abre um campo no lugar; "Reserva de outro provedor" só aparece se houver um ligado fora da lista. Em tela estreita o papel vai para cima do campo.
- **Linha de documento** (Material): texto editável sem caixa, que ganha fundo `rebaixo` no mouse e contorno no foco. Enter cria a linha seguinte; Backspace na linha vazia a tira. À direita, na margem de 17rem, a prova em 13px: `Check` em `ok` e o fato, ou `Minus` em `alerta`, o problema em 600 ("O número 2024 não está no fato") e as saídas: ligar a um fato, Está certo, Tirar. Em tela estreita a prova vai para baixo da linha.
- **Nota ATS:** 46px na coluna lateral, com "Ainda não aparecem" antes de "Já aparecem" e o aviso "Só inclua o que for verdade". Muda a cada tecla. Sem medidor nem cor: nota alta não é o objetivo.
- **Barra do material:** estado à esquerda e "Guardado" à direita, sobre os botões. No celular gruda na barra de abas, e Escrever de novo vira ícone.
- **Foco do perfil:** seletor "O que procurar" na identidade, com o efeito escrito embaixo. Vale na hora. O que sai de foco some, sem aviso no lugar: nem filtro de trilha, nem valor-hora, nem fonte.
- **Apagar:** dois passos no lugar, sem modal. O primeiro clique diz o que vai junto ("11 fatos e 29 oportunidades") e põe o foco em Manter. Apagar perfil fica no fim da página.
- **Feedback:** `ThumbsUp` e `ThumbsDown` da Lucide, sempre na barra da folha. O 👎 abre o motivo no lugar, sem modal. Escolhido o motivo, o mesmo lugar traz a regra sugerida já preenchida, com um botão de linha para confirmar e "Agora não". Confirmada, vira uma frase com o que mudou ("13 saíram da lista") e Desfazer, que fica enquanto a regra existir. Em Perfis, "Aprendido com seus votos" lista as regras por tipo, com o anúncio que ensinou cada uma, um lápis que corrige no lugar e um X que tira em um clique; embaixo, os votos que a IA lê como exemplo, cada um com o seu X e Desfazer. Termo que também está na busca: a frase em `alerta` diz qual, e o botão passa a "Remover da busca e bloquear termo". Emoji nunca aparece na interface.
- **Foco:** contorno de 2px na ação, afastado 2px.

Em `tokens.css`: `--contorno` e `--contorno-forte` são o fio do que está parado; `--sombra-alta` é a única sombra, só do que flutua.

**Raios concêntricos.** O de dentro é o de fora menos o vão: folha 24, vão 8, painel 16; trilho
16, recheio 4, cartão 12; segmentado 10, recheio 2, segmento 8.

| Raio | Onde |
|---|---|
| 24 `janela` | folha, gaveta, cartão de Entrar |
| 16 `folha` | painel, trilho, aviso |
| 12 `cartao` | cartão da Esteira, menu, bloco de etapa no celular, campo e botão de 48px em Entrar |
| 10 `controle` | botão, campo, segmentado, linha selecionada |
| 8 `segmento` | segmento, item de menu |
| 6 `marca` | caixa de marcar |
| pílula | só interruptor, barra de medida, ponto e etiqueta de filtro ligado |

### 4.7 Peças do affectUI

Adaptadas à mão dos componentes gratuitos (MIT) de `../_referencias/affectui`, variantes
`-clean`, em `src/components/affect/` e `src/app/affect.css`. Nada do affectUI Pro.

| Peça | Veio de | Onde |
|---|---|---|
| `Numero` | `number-ticker` | funil e Pulso em Hoje, quantidades da Esteira |
| `Raios`, `Pensando` | `thinking-loader-clean` | material sendo escrito, currículo sendo lido, botão Coletar |
| `LinhasEsperando` | `shimmer-loader` | lista de Vagas na primeira coleta |
| `CaixaDeDecisoes` | `decision-inbox-clean` | "Esperando você", em Hoje |
| `Passos` | `progress-tracker-clean` | "Para o MiraVagas trabalhar inteiro", em Hoje |
| `MenuDeFiltros` | `filter-menu-clean` | Esteira |
| `PilhaDeAvisos` | `notification-stack-clean` | Esteira, Vagas e Perfis |
| `Divisa` | `resizable-clean` | Vagas e Material |
| `Revelar` | `text-reveal` | só o título da tela |
| `Segmentado` | `segmented-control-clean` | toda troca de vista |

Regras de adaptação:

1. Mapear `--aui-*` para os tokens: `ink`→`tinta`, `muted`→`tinta-2`, `placeholder`→`tinta-3`, `surface`→`superficie`, `subtle`→`rebaixo`, `border`→`linha`, `blue`, `primary` e `focus`→`acao`, `green` e `success`→`ok`, `amber` e `warning`→`alerta`, `red` e `danger`→`erro`, `purple`, `cyan` e `orange`→`tinta-2`.
2. Apagar o bloco escuro da cópia. Ele tem hex fixo (ex.: `#1c1c1e` no cartão), e os nossos tokens já trocam sozinhos com `light-dark()`.
3. Trocar os ícones por Lucide e a sombra de contorno por `--contorno`.
4. Manter o aviso de licença MIT no topo de cada arquivo adaptado.
5. Animação sem fim só enquanto o agente está de fato rodando, e parada em `prefers-reduced-motion`.
6. Toda execução mostra modelo, tokens, custo e duração em uma linha de 13px. Custo em dólar, até a quarta casa (`US$ 0,0028`).

### 4.8 Faixa de 24 horas

- Uma régua só no alto, com as horas cheias, número de 3 em 3 (de 6 em 6 em tela estreita) e "agora" na ponta direita, com a agulha na cor de ação. Ela acompanha a rolagem.
- Linha de base em `linha-forte`. Coleta inteira: traço de 3 por 24px em `ok`. Pela metade: 3 por 12px em `alerta`. Falha: a linha se abre em 28px, com um `X` em `erro`. Rodando: traço na ação. A altura e o buraco dizem tudo sem a cor.
- À direita, o estado da última com o tempo, e lidos e novos ou o motivo da falha. Abrir a linha mostra cada coleta em tabela.
- Fonte parada de propósito não tem faixa: uma frase diz por quê e, se depender da pessoa, um botão. Ela não conta como falha.
- No celular o nome, a faixa e o estado empilham. A legenda fica no pé.

### 4.9 Ícone e símbolo

- **Lucide**, traço 1,5, tamanhos 16 e 20. Ícone sozinho tem `aria-label` e dica.
- Menu: o ícone de cada tela está em `src/components/shell/navegacao.ts`, e em nenhum outro lugar.
- **Símbolo do MiraVagas** (`src/components/simbolo.tsx`): cinco traços pendurados na mesma linha, como na régua, formando um M. O do meio é o índice, na cor de ação. Grade de 16: traços de 2 com vão de 1, alturas 12, 7, 10, 7, 12. Legível a 16px; 24 na marca, 40 em Entrar. Não se mexe e não mostra estado.
- **Ícone de aplicativo:** o símbolo sobre o `--fundo` do escuro, igual nos dois temas. O favicon (`icon.svg`) segue o tema do navegador. `npm run icones` lê o desenho dele e refaz `apple-icon.png` e `public/icones/`.

## 5. Layout

- **Janela:** barra lateral de 240px (64 recolhida) e área de trabalho. A barra fica no `fundo`. A partir de 768px, o trabalho é uma folha em `fundo`, raio 24 e `--contorno`, a 8px do alto, da direita e de baixo da janela; dentro dela, o que se lê ou se decide fica em painel, com 8px de vão. No celular a folha ocupa a tela toda, sem respiro.
- **A moldura é presa às quatro bordas da janela** (`fixed`), e o fundo do navegador atrás dela é `fundo`: em nenhuma altura sobra faixa de outra cor.
- **Barra lateral, de cima para baixo:** símbolo e nome; o **Foco de busca**, que é o perfil que guia a coleta e as notas; o menu; tema; e, no rodapé, o estado das fontes e a conta. O símbolo leva a Hoje. O alto e o rodapé ficam presos nas pontas; em janela baixa (até 820px) os vãos apertam e, se ainda faltar altura, só o menu rola, com a borda de baixo esmaecida.
- **Foco não é conta.** O seletor do alto diz o que se procura, nunca "Perfil ativo". Quem está usando fica no rodapé: "Acesso local", sem senha, ou "Acesso com senha", com Sair. O bloco leva a Conexões. Com a barra recolhida sobram os ícones; no celular ele fica em Mais.
- **Tela aberta:** agulha de 4 por 16px na cor de ação, encostada à esquerda do item, que ganha fundo `rebaixo` e `--contorno`; no celular, 24 por 3px sobre a borda da barra de abas.
- **Menu em dois níveis:** Hoje sozinho no alto; depois os três momentos de quem procura trabalho, com o nome do grupo em `tinta-3` e as telas recuadas 12px: Procurar (Vagas, Fontes), Candidatar (Esteira, Perfis) e Ajustar (Evals e custos, Conexões). Vagas leva quantas estão acima do corte; Perfis, quantos fatos faltam conferir, que vira um ponto em `alerta` com a barra recolhida e no celular. Recolhida, a barra troca o nome do grupo por uma linha.
- **Celular:** a barra vira cinco abas embaixo: Hoje, Vagas, Esteira, Perfis e Mais. No alto, uma faixa com a marca e o foco de busca. O resto, nos mesmos grupos, o tema, as fontes e a conta ficam em Mais. Lista e folha viram duas telas empilhadas, com volta.
- **Espaço:** 4, 8, 12, 16, 24, 32 e 48. Dentro do grupo sempre menos que entre grupos.
- **Margem:** 32px na área de trabalho, 16 no celular.
- **Grade:** 12 colunas, goteira 24. Arranjos 5/7, 4/8, 8/4, 3/9.
- **Largura:** Vagas, Esteira e Material usam a janela inteira. As outras param em 1120px.
- **Quebras da moldura, pela janela:** abaixo de 768px, uma coluna e abas embaixo; de 768 a 1100px, duas colunas com a barra sempre recolhida; acima de 1100px, a barra abre e a pessoa pode recolher. Peça dentro da coluna (régua, linha da lista) quebra pela largura do contêiner.
- **Camadas:** 10 menu, 30 gaveta, 40 modal, 50 aviso.
- **Movimento:** 120ms em cor e borda (desligado durante a troca de tema), 180ms em seleção, 260ms `cubic-bezier(.22,1,.36,1)` em gaveta, na folha do celular, na agulha do corte e ao recolher a barra; a volta é mais curta. Só `transform` e `opacity`: a barra muda de largura de uma vez e o conteúdo desliza por cima. O segmentado leva a marca de uma opção à outra. Ação por teclado não anima. Em `prefers-reduced-motion`, o que abre por cima só esmaece e o resto não se mexe.
- **Nada pula:** botão que muda de texto guarda o lugar do rótulo original (`copiar.tsx`), rótulo que engrossa ao ser escolhido guarda a largura do negrito (`.guarda-negrito`), resumo que muda enquanto a pessoa filtra guarda duas linhas no celular, e nele a tela curta preenche a altura.

## 6. Regras de tela

### 6.1 Moldura igual em toda tela

1. Linha de contexto em `tinta-2`: perfil ativo e data ("Auditoria e Finanças, sábado, 26 de dezembro").
2. Título de 37px (29 no celular) com ponto final na cor de ação. O ponto é a mira.
3. Uma linha com os números que importam agora, nunca uma descrição da tela.
4. Controles à direita; no celular descem.

### 6.2 Miolo diferente em cada tela

| Tela | Estrutura dominante | Por quê |
|---|---|---|
| Hoje | **Funil e fila:** as seis etapas em uma faixa só, com quantidade, valor por moeda e o que está parado. Embaixo, 8/5: à esquerda, o que espera a pessoa, primeiro o que é para conferir (fatos e rascunhos), depois as cinco melhores novas, cada linha com um botão; à direita, o que falta ligar e o Pulso (fontes no ar e precisão da IA). MiraVagas novo: os passos ocupam o lugar da fila. | A pergunta é por onde começar o dia. Não grava nada e não tem número que não exista em outra tela. |
| Vagas | **Mesa de leitura:** régua no topo, lista 5/12 e folha aberta 7/12, com a divisa ajustável. O grupo "Esperando você" vem antes das oportunidades. | É uma decisão por vez. A pessoa lê, decide e passa para a próxima sem trocar de tela. |
| Esteira | **Seis trilhos** em fundo rebaixado, com cartões compactos e dias parados. | A pergunta é onde a fila travou. Vazio e acúmulo precisam aparecer de longe. |
| Perfis | **Prontuário:** em dois painéis, identidade fixa 3/12 (nunca menos de 304px) e Fact Bank em capítulos 9/12, com edição no lugar e a origem de cada fato. A identidade nunca tem rolagem própria: comprida, rola junto com a folha e para no fim. | É um documento sobre a pessoa, que o agente lê. Ler primeiro, corrigir onde está. |
| Fontes | **Faixas de 24 horas:** uma linha por coletor sobre a mesma régua de tempo, com cada execução no horário em que rodou. | A pergunta é quem parou e quando. Falha aparece como buraco na faixa. |
| Evals e custos | **Curva de calibração:** nota dada no eixo x, taxa de 👍 no eixo y, com a precisão em 46px ao lado. Custos embaixo, em extrato por modelo e função, e as chamadas de 20 em 20 com período, situação e busca. | A pergunta é se dá para confiar na nota. A curva responde; uma faixa de indicadores não. |
| Conexões | **Painel de ajustes em três abas:** IA e custos (chaves, modelos, estilo, teto), Fontes e publicação (Reddit, lista negra, Cloudflare), Agentes e acesso (agentes, skills do GitHub, celular e rede). Em cada uma, grupos com rótulo à esquerda e controle à direita (4/8). O que se cola em outro lugar (chave, comando, endereço) vem em mono sobre `rebaixo`, com botão de copiar. | A pergunta é se está tudo ligado. Ninguém ajusta tudo no mesmo dia, então cada assunto tem a sua aba, e um link para um grupo abre a aba dele. |
| Material (na oportunidade) | **Documento com margem de provas:** o currículo ou a proposta no centro e, na margem, o fato que sustenta cada frase. Ao lado, a nota ATS em outro painel, com a divisa ajustável. | O risco é a IA inventar. Frase sem fato fica marcada antes do envio. |

**Entrar** e o endereço que não existe são as únicas telas sem moldura: um cartão central de raio 24 sobre o `fundo`, com o símbolo, título, uma frase e um botão de 48px, de raio 12. Entrar tem também o campo da senha, e só existe quando há senha.

A página pública `/p/[slug]` é da pessoa, não do MiraVagas. O dossiê segue a seção 6.6.

### 6.3 Cor, número e texto

- Um bloco cheio na cor de ação por tela: o botão da decisão.
- Um número de 46px por tela, no máximo. Nada de faixa com quatro indicadores.
- Botão diz o que acontece: "Gerar currículo", "Coletar", "Abrir vaga".
- Frase curta, sem adjetivo de venda. O MiraVagas relata: "6 acima do corte e 2 rascunhos esperando você".
- Falta de dado é dita com todas as letras: "sem valor", "Nenhum fato comprova".
- Dado de demonstração sempre rotulado como exemplo.

### 6.4 Acessibilidade

AA nos dois temas, leitura a partir de 15px, toque a partir de 44px, uso completo a
360px sem rolagem lateral, tudo operável por teclado, um `h1` por tela.

### 6.5 Onde o MiraVagas se afasta do modelo da skill

| Modelo | MiraVagas | Motivo |
|---|---|---|
| Sobrelinha em caixa alta na cor de ação | linha de contexto normal, em `tinta-2` | caixa alta espaçada é a cara do Garimpo, e o perfil ativo muda tudo na tela |
| Família de título e família de texto | uma família | é assim que app nativo soa; a hierarquia vem de tamanho e peso |
| `data-tema` | `data-theme` | compatível com o affectui |
| Token `info` | não existe | mantém uma cor de marca só |

### 6.6 Dossiê público

Página de quem se candidata, lida por quem contrata, quase sempre no celular e com
pressa. Papel branco, tinta quase preta e um tijolo só para o que se clica. Sem
régua, sem símbolo e sem menção ao MiraVagas. Letra do sistema, para não carregar nada
de fora. Tokens em `src/lib/dossier/style.ts`.

| Papel | Claro | Escuro |
|---|---|---|
| papel | `#FFFFFF` | `#161514` |
| tinta / tinta-2 | `#1A1918` / `#57534F` | `#ECEAE7` / `#B4AFA9` |
| linha | `#DDD9D5` | `#34312E` |
| ação / texto na ação | `#8A3419` / `#FFFFFF` | `#E3A48E` / `#2A0F06` |

| Capítulo | Pergunta de quem lê | Forma |
|---|---|---|
| Abertura | Quem é e o que resolve? | nome em cima, título de até 56px, para quem |
| O que entendi | Leu o meu anúncio? | parágrafo curto |
| O que já fiz | Já fez isso antes? | lista com linha fina, só fatos com prova |
| Como eu faria | Como começa? | lista curta de passos |
| Próximo passo | O que eu faço agora? | uma frase |
| Contato | Como falo com a pessoa? | friso de 2px em `tinta`, o primeiro contato cheio e os outros em linha |

A partir de 768px, título do capítulo em 3 colunas e texto em 7. Nada de depoimento,
número grande nem selo: não há dado que os sustente.

## 7. Rotina de verificação

Obrigatória em toda tarefa que mexe em tela.

1. `node "../_referencias/cara-propria/scripts/varredura.mjs" ./src` sem ERRO.
2. Abrir a tela com `npm run dev` em 1440x900, 768x1024 e 390x844, claro e escuro, e conferir as 25 diretrizes nas capturas.
3. Rodar `scripts/medir-no-navegador.js` da skill no console.
4. Testar com o pior caso: título de 90 caracteres, sem valor, sem nota, lista vazia, 300 oportunidades no dia, coletor fora do ar. Use um `DATABASE_URL` à parte: o banco da pessoa não é de teste. `npm run db:seed -- --pior` cria um perfil para cada extremo.
5. Conferir moldura, estrutura dominante, um só bloco cheio, régua com eixo real e a lista anti-IA.
6. Corrigir e repetir até zerar. Prints não vão para o repositório, fora `docs/hoje.png`, feito com dados de exemplo.
