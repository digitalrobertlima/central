/* A ordem das tarefas, sem tela. Uma regra só, igual em todas as telas:
   primeiro o nível (fazer agora, esta semana, este mês, quando der) e, dentro dele, a ordem que a pessoa escolheu. */
export const NIVEIS = ['Fazer agora', 'Esta semana', 'Este mês', 'Quando der'];
export const PRI = ['1. Urgente', '2. Esta semana', '3. Este mês', '4. Sem pressa']; // o que fica guardado em cada item
export const SEM_ORDEM = 999999;
export const nivel = (p) => { const n = parseInt(p, 10); return n >= 1 && n <= 4 ? n : 4; };
export const comparar = (a, b) => nivel(a.pri) - nivel(b.pri) || (a.ordem ?? SEM_ORDEM) - (b.ordem ?? SEM_ORDEM)
  || (a.due || '9').localeCompare(b.due || '9') || !a.din - !b.din || a.name.localeCompare(b.name, 'pt', { numeric: true });
/* O que entra em Hoje: o que venceu ou vence hoje vem na frente; depois, a ordem da pessoa. Fora o que espera, o que foi adiado e o que é de outro. */
export function paraHoje(L, hoje, minha) {
  const venceu = (t) => !!t.due && t.due <= hoje;
  return L.filter((t) => !t.feito && !t.grupo && minha(t) && !/^em espera$/i.test(t.sit || '') && !(t.volta > hoje) && (nivel(t.pri) <= 2 || venceu(t)))
    .sort((a, b) => venceu(b) - venceu(a) || (venceu(a) ? a.due.localeCompare(b.due) : 0) || comparar(a, b));
}
/* Recebe a nova arrumação ({ nivel: [chaves] }) e devolve só o que mudou: [chave, campos]. */
export function arrumacao(colunas, itens) {
  const de = new Map(itens.map((t) => [`${t.coll}/${t.id}`, t])); const muda = [];
  for (const [n, chaves] of Object.entries(colunas)) chaves.forEach((k, i) => {
    const t = de.get(k); if (!t) return; const c = {};
    if (nivel(t.pri) !== Number(n)) c.prioridade = PRI[n - 1];
    if (t.ordem !== i + 1) c.ordem = i + 1;
    if (Object.keys(c).length) muda.push([k, c]);
  });
  return muda;
}
