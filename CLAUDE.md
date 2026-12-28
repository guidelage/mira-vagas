# MiraVagas — Instruções para o Agente (Claude Code)

## O que é o MiraVagas
Radar agêntico open-source de **Vagas (qualquer profissão)** e **Freelas (Dev / AI / Serviços)** que roda local no PC do usuário (`npm install && npm run dev`, SQLite por padrão, pronto para Postgres/Supabase) e expõe API REST + servidor MCP para agentes de IA.

## Direção Visual (Inegociável)
- **Estética:** Limpa, precisa e silenciosa, inspirada na clareza de apps nativos da Apple (superfícies neutras em camadas, bordas hairline de 1px, tipografia impecável, números tabulares, bastante respiro, zero ruído visual), mas com **identidade própria do MiraVagas**.
- **Proibido:** cara de template de IA, gradientes roxo/azul, glow neon, emojis como ícones, textos clichês ("eleve sua carreira", "solução completa"), visual memético ou copiar a cara do ZapFlow/Garimpo.
- **As 25 diretrizes obrigatórias:** estão no começo do `DESIGN.md` ("Diretrizes obrigatórias de design", D1 a D6) e valem para toda tela, componente ou mudança visual. Antes de dizer que terminou, confira as 25, item por item, em capturas reais de 1440x900, 768x1024 e 390x844, no claro e no escuro.
- **Método obrigatório:** Seguir a skill `/cara-propria` (`DESIGN.md`, tokens semânticos claro/escuro reais, 1 única cor de ação contida). Antes de considerar qualquer tela pronta, rodar:
  `node "../_referencias/cara-propria/scripts/varredura.mjs" ./src`

## Stack Padrão
- **App & API:** Next.js 16 (App Router), React 19, TypeScript estrito, Tailwind CSS 4, Lucide Icons.
- **Banco:** Prisma com SQLite local (`dados/mira.db`) pronto para migrar para Postgres via `DATABASE_URL`.
- **Serviços isolados (`services/`):** coletores em plugins independentes (Node/TypeScript e conector opcional Python para JobSpy/Gupy) para que falhas de scraping nunca derrubem o painel.
- **Agente-First:** `/api/v1/*`, OpenAPI, `/api/mcp` (HTTP MCP) e pasta `skills/` com arquivos `SKILL.md`.

## Mapa de Referências Locais (`C:\delage-computaria\_referencias\`)
REGRA: Nunca leia todas as referências de uma vez. Consulte APENAS a pasta indicada para a tarefa atual:
1. `../_referencias/cara-propria` -> Método de design, tokens, `DESIGN.md`, `scripts/varredura.mjs` e `scripts/medir-no-navegador.js`.
2. `../_referencias/estilo-mongarde` -> Referência técnica de sidebar recolhível, troca de tema sem piscar e organização de componentes (NÃO copiar identidade visual).
3. `../_referencias/garimpo` -> Arquitetura Next.js + Prisma SQLite/Postgres, `servicos/` isolados, `/api/mcp`, `skills/`, travas, controle de custos por token, criptografia AES-256 de chaves e publicação de prévias no Cloudflare Pages.
4. `../_referencias/openprospect` -> Trilha dupla (vagas + freelas), coleta em Reddit/Hacker News/boards remotos, trava anti-duplicação e segurança de outbound.
5. `../_referencias/ai-job-scraper` -> Perfis universais (qualquer profissão via perfil/currículo) gerando queries e critérios de triagem dinamicamente.
6. `../_referencias/gupy-job-scrapper` -> Consumo direto da API JSON da Gupy (Brasil).
7. `../_referencias/Resume-Tailor-AI` -> Fact Bank (fatos reais sem alucinação), score ATS local sem gastar token e geração de PDF ATS-friendly.
8. `../_referencias/Upwork-AI-jobs-applier` -> Prompts de qualificação de freela (escopo, budget, sinais de alerta) e geração de proposta.

## Zero Burocracia (Automação Primeiro)
- O MiraVagas é feito para qualquer pessoa (como alguém de RH/DP), não só para programadores.
- Sempre prefira importar, inferir e preencher automaticamente (com revisão rápida em 1 clique) em vez de obrigar o usuário a digitar formulários longos.
- Todo cadastro deve ter um caminho rápido de entrada automática antes da edição manual.

## Regras de Engenharia
- Trabalhe em incrementos pequenos, testáveis e com build passando (`npm run build`).
- Nunca commite `.env`, chaves de API ou a pasta `dados/`.
- Separe coleta determinística (0 tokens de LLM) de triagem/geração (LLM com log obrigatório de tokens e custo na tabela de Observabilidade).
- Toda recomendação de vaga/freela precisa suportar feedback (👍/👎) para cálculo de precisão nos Evals.
