// Coletor de teste: manda dois anúncios e trava, como uma página que nunca responde.
for (const n of [1, 2]) process.stdout.write(`${JSON.stringify({ type: "ad", seen: n, ad: { title: `Anúncio ${n}`, secret: process.env.MIRA_SECRET ?? null } })}\n`);
process.stdout.write('{"type":"ad","seen":3,"ad":{"ti');
setInterval(() => {}, 1_000);
