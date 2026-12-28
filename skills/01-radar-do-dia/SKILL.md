---
name: miravagas-radar-do-dia
description: Rotina diária no MiraVagas. Coletar vagas e freelas novas, esperar as notas e entregar à pessoa um resumo curto do que vale a pena hoje, com motivo e ressalva. Use quando ela pedir "o que tem de novo", "roda o radar" ou um resumo das vagas do dia.
---

# Radar do dia

1. `read_radar`: se `activity` não for nulo, já está rodando. Só acompanhe.
2. `read_costs`: se o teto de hoje acabou, a coleta ainda roda, mas as notas ficam para amanhã. Avise.
3. `run_radar` com `work: "collect"`. Responde na hora e segue em segundo plano.
4. Consulte `read_radar` a cada 15 a 30 segundos até `activity` voltar a ser nulo. O normal é de um a três minutos.
5. `list_opportunities` com `stage: "triaged"` e `min_score` igual ao `cutoff` do perfil.
6. `read_opportunity` nas cinco melhores.

## O que entregar

Para cada uma, em até quatro linhas: título e empresa, nota, por que serve (o fato que comprova), o que falta ou preocupa (`red_flags` e requisito com `fact` nulo) e o endereço.

Comece pelo número: "8 novas, 3 acima do seu corte". Se nada passou, diga isso em uma linha e não force uma recomendação.

Fonte com problema aparece em `sources`. Cite só se alguma falhou, com o motivo que veio.
