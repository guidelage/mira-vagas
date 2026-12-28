---
name: miravagas-proposta-de-freela
description: Qualifica um freela no MiraVagas (escopo, prazo, valor e sinais de alerta) e prepara uma proposta curta para o canal certo. Use quando a pessoa quiser responder a um projeto, a um post do Reddit ou a um pedido de freela.
---

# Proposta de freela

## Qualificar primeiro

Em `read_opportunity`, responda a estas perguntas com o que está escrito no anúncio:

- **Escopo:** dá para dizer em uma frase o que será entregue?
- **Valor:** cobre as horas pelo mínimo do perfil (`hourly_rate_min`)? Moedas diferentes não se comparam sem dizer o câmbio.
- **Prazo:** cabe?
- **Alerta:** pagamento só no fim, teste grande de graça, conversa puxada para fora da plataforma, pedido de senha ou de documento.

Se duas respostas forem ruins, recomende não responder e diga por quê. É um resultado tão útil quanto uma proposta.

## Preparar

1. `write_material` com `kind: "proposal"`. O `channel` muda o tamanho e o tom: `reddit_dm`, `upwork`, `email`, `whatsapp` ou `portal`.
2. Projeto maior pode levar também `kind: "dossier"`, uma página com a prova do que a pessoa já fez.
3. `read_materials` até `running` ser falso, e revise: a primeira frase fala do problema de quem contrata? Há um fato com número? Termina com uma pergunta que se responde em uma linha?

Mostre as frases em `unproven`. Quem copia, envia ou publica é a pessoa, na tela Material.
