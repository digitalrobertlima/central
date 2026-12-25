/* Conversa com o aplicativo Android, quando a Central roda dentro dele. No navegador, nada disto existe. */
const N = window.CentralApp; let vez = 0; const espera = new Map();
export const APP = !!N;
if (APP) window.__central = (id, r) => { const f = espera.get(id); espera.delete(id); if (f) f(r); };
const pedir = (f) => new Promise((ok, erro) => { const id = ++vez; espera.set(id, (r) => (r.erro ? erro(new Error(r.erro)) : ok(r))); f(id); });
export const temDigital = () => N.temDigital();
export const semChave = (t) => APP && t.modo === 'aparelho' && !N.temChave();
export const trancar = async (texto) => ({ v: 1, modo: 'aparelho', ...(await pedir((id) => N.trancar(id, texto))) });
export const abrir = async (t) => (await pedir((id) => N.abrir(id, t.ct, t.iv))).texto;
export const esquecer = () => { if (APP) N.esquecer(); };
export const copiar = (t) => N.copiar(t);
export const salvar = (nome, texto) => pedir((id) => N.salvar(id, nome, texto));
/* Com as 12 palavras na tela, o Android não deixa tirar print nem gravar. */
export const secreta = (sim) => { if (APP) N.secreta(!!sim); };
