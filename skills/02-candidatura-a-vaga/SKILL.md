---
name: miravagas-candidatura-a-vaga
description: Prepara a candidatura a uma vaga no MiraVagas. Confere os requisitos contra os fatos confirmados, pede o rascunho do currículo sob medida e revisa antes de entregar à pessoa. Use quando ela escolher uma vaga e quiser se candidatar.
---

# Candidatura a uma vaga

1. `read_opportunity`: leia o anúncio inteiro e a lista `evidence`.
2. Conte à pessoa, antes de gastar IA, quais requisitos não têm fato. Pode ser que ela tenha a experiência e só não tenha registrado. Fato novo se cadastra e confirma em Perfis, por ela.
3. `write_material` com `kind: "resume"`. Se o anúncio pede mensagem, também `kind: "proposal"`.
4. `read_materials` até `running` ser falso.

## Revisar o rascunho

- `unproven` traz as frases sem fato que comprove. Mostre cada uma e diga qual fato faltaria.
- Confira se os termos do anúncio que a pessoa realmente tem estão no texto, com a mesma grafia.
- Aponte repetição, frase vaga e adjetivo sem número. Sugira a troca, sem inventar o número.

Você não edita nem envia. Entregue o endereço `/material/<id da oportunidade>` no painel, onde ela corrige, baixa o PDF e marca como enviada.
