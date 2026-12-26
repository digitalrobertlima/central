/* Resumo da Central para colar em qualquer IA. O tamanho tem teto: se passar, cada lista perde uma linha até caber.
   O mapa do cofre, as ideias, os links e os valores nunca entram. */
export const TETO = 1500;
const corta = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t; };
const br = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export function resumoIA({ tarefas, projetos, guias, hoje }) {
  const linha = (nome, ...mais) => `- ${corta(nome, 80)}${mais.filter(Boolean).map((x) => `. ${x}`).join('')}`;
  const T = tarefas.map((t) => linha(t.nome, t.prazo && `${t.prazo < hoje ? 'Atrasada, era para' : 'Prazo'}: ${br(t.prazo)}`, t.proximo && `Próximo passo: ${corta(t.proximo, 90)}`));
  const G = guias.map((g) => linha(g.titulo, `${g.feitos} de ${g.total} passos feitos`, `Agora: ${corta(g.agora, 80)}`));
  const P = projetos.map((p) => linha(p.nome, p.situacao && corta(p.situacao, 30), p.proximo && `Próximo passo: ${corta(p.proximo, 90)}`));
  const parte = (titulo, L, k) => (L.length ? `\n${titulo} (${L.length})\n${L.slice(0, k).join('\n')}${k && L.length > k ? '\n' : ''}${L.length > k ? `- E mais ${L.length - k}` : ''}\n` : '');
  const monta = (k) => `Estas são as minhas pendências em ${br(hoje)}, tiradas do aplicativo Central. Use só o que está aqui e responda em português simples. Comece dizendo qual é o próximo passo mais importante e por quê. Depois, espere a minha pergunta.
${parte('TAREFAS ABERTAS, da mais urgente para a menos', T, k)}${parte('PASSO A PASSO EM ANDAMENTO', G, k)}${parte('PROJETOS', P, k)}${T.length + G.length + P.length ? '' : '\nAinda não anotei nada. Pergunte o que eu tenho para fazer e me ajude a separar o que é urgente.\n'}`.trim();
  for (let k = 8; ; k--) { const x = monta(k); if (x.length <= TETO || !k) return x; }
}
