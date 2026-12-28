---
name: miravagas-trazer-de-fora
description: Guarda no MiraVagas vagas e freelas achadas fora das fontes dele, como um link que a pessoa mandou, um e-mail ou a página de carreiras de uma empresa. Use quando ela colar um anúncio ou pedir para procurar em um lugar que o MiraVagas não lê.
---

# Trazer de fora

1. Leia o anúncio na origem. Se a página pedir login ou bloquear leitura automática, pare e peça o texto à pessoa.
2. `add_opportunity` com o título e o texto **como estão no anúncio**. A nota sai desse texto, então resumir muda o resultado.
3. Se `added` vier falso, já existia, está na lista negra, cai em uma regra do perfil (`learned`, em `read_profile`) ou a empresa tem um processo em andamento. Não tente de novo com outro endereço.
4. `run_radar` com `work: "score"` para dar nota ao que entrou. Acompanhe em `read_radar`.

## Cuidado

- Um anúncio por chamada, com o endereço dele, e não o da lista em que estava.
- Sem data no anúncio, deixe `published_at` de fora.
- Anúncio que cobra taxa, pede dados bancários ou não diz quem contrata: guarde só se a pessoa quiser, e avise.
