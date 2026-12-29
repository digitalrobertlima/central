/* Regras da Central, sem tela: chaves, itens, junção entre aparelhos e envelopes.
   Cada campo de cada item guarda a hora em que mudou. Ao juntar duas cópias, vale o campo mais novo.
   Por isso a ordem de chegada não importa e repetir uma junção não muda nada. */
import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/portuguese.js';
import { HDKey } from '@scure/bip32';
import { finalizeEvent, generateSecretKey, getPublicKey, verifyEvent } from 'nostr-tools/pure';
import { v2 as nip44 } from 'nostr-tools/nip44';

export { wordlist, getPublicKey, finalizeEvent, verifyEvent, generateSecretKey };
export const KIND = 30078; // documento que se substitui (NIP-78)
export const GAVETAS = 16;
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((n) => n.toString(16).padStart(2, '0')).join('');

/* ---------- As 12 palavras ---------- */
export const novasPalavras = () => generateMnemonic(wordlist);
export const arrumar = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\s]/g, ' ').trim().split(/\s+/).filter(Boolean).join(' ');
export const palavrasEstranhas = (t) => arrumar(t).split(' ').filter((p) => p && !wordlist.includes(p));
export const palavrasValidas = (t) => arrumar(t).split(' ').length === 12 && validateMnemonic(arrumar(t), wordlist);
export const chaveDasPalavras = (t) => HDKey.fromMasterSeed(mnemonicToSeedSync(arrumar(t))).derive("m/44'/1237'/0'/0/0").privateKey;
export const sugerirSenha = () => [...crypto.getRandomValues(new Uint16Array(4))].map((n) => wordlist[n % 2048]).join(' '); // 2048 divide 65536: sorteio sem vício

/* ---------- O que pode existir ---------- */
export const CAMPOS = {
  tarefas: ['tarefa', 'proximo', 'prioridade', 'quem', 'prazo', 'situacao', 'link', 'botao', 'grupo', 'dinheiro', 'porque', 'feito', 'ordem', 'volta', 'projeto'],
  projetos: ['projeto', 'prioridade', 'situacao', 'proximo', 'agora', 'quem', 'link', 'botao', 'mudou', 'grupo', 'dinheiro', 'porque'],
  roadmap: ['fase', 'tarefa', 'meta', 'situacao', 'quem', 'prazo', 'link', 'botao', 'ordem', 'feito'],
  paravoce: ['titulo', 'porque', 'botao', 'url', 'ordem', 'criada', 'feito', 'prioridade', 'prazo', 'volta', 'projeto', 'grupo'],
  guias: ['titulo', 'porque', 'ordem', 'criada'],
  passos: ['guia', 'titulo', 'texto', 'aviso', 'botao', 'url', 'ordem', 'feito'],
  ideias: ['texto', 'em'],
  cofre: ['oque', 'onde', 'nota', 'criada', 'conferido'],
  ajustes: ['valor'],
};
const ID = /^[a-z0-9][a-z0-9-]{0,89}$/;
const okValor = (v) => (typeof v === 'string' && v.length <= 20000) || (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean';
const okCampo = (coll, c) => c === '_x' || CAMPOS[coll].includes(c);
export const okItem = (coll, id) => Object.hasOwn(CAMPOS, coll) && typeof id === 'string' && ID.test(id);

/* ---------- Itens: { "coll/id": { campo: [valor, hora] } } ---------- */
const vence = (a, b) => !b || a[1] > b[1] || (a[1] === b[1] && JSON.stringify(a[0]) > JSON.stringify(b[0])); // empate: decide igual em todo aparelho
/* Junta "vem" em "itens". Devolve quantos campos mudaram. Hora no futuro é cortada: um relógio errado não pode ganhar para sempre. */
export function juntar(itens, vem, agora = Date.now()) {
  let n = 0; const teto = agora + 600000;
  for (const [chave, campos] of Object.entries(vem || {})) {
    const k = chave.indexOf('/'); const coll = chave.slice(0, k);
    if (!okItem(coll, chave.slice(k + 1)) || !campos || typeof campos !== 'object') continue;
    for (const [c, x] of Object.entries(campos)) {
      if (!okCampo(coll, c) || !Array.isArray(x) || !okValor(x[0]) || !(x[1] > 0) || x[1] > teto) continue;
      const meu = Object.hasOwn(itens, chave) ? itens[chave] : null;
      if (!vence(x, meu && meu[c])) continue;
      if (!meu) itens[chave] = {};
      itens[chave][c] = [x[0], x[1]]; n++;
    }
  }
  return n;
}
export function mudar(itens, coll, id, campos, agora = Date.now()) {
  if (!okItem(coll, id)) throw new Error('Item inválido');
  const chave = `${coll}/${id}`; const x = itens[chave] || {};
  const novo = { ...x };
  for (const [c, v] of Object.entries(campos)) {
    if (!okCampo(coll, c) || !okValor(v)) throw new Error(`Campo inválido: ${c}`);
    novo[c] = [v, Math.max(agora, (x[c] ? x[c][1] : 0) + 1)];
  }
  itens[chave] = novo;
}
export function listar(itens, coll) {
  return Object.entries(itens).filter(([k, x]) => k.startsWith(`${coll}/`) && !(x._x && x._x[0]))
    .map(([k, x]) => ({ id: k.slice(coll.length + 1), ...Object.fromEntries(Object.entries(x).map(([c, v]) => [c, v[0]])) }));
}

/* ---------- Gavetas: a Central vai para os servidores dividida em 16 documentos trancados ---------- */
export function gaveta(chave) { let h = 2166136261; for (const b of enc.encode(chave)) h = Math.imul(h ^ b, 16777619); return (h >>> 0) % GAVETAS; }
export function separar(itens) { const g = Array.from({ length: GAVETAS }, () => ({})); for (const k of Object.keys(itens).sort()) g[gaveta(k)][k] = itens[k]; return g; }
export const nomes = (sk) => Promise.all(Array.from({ length: GAVETAS }, async (_, n) => hex(await crypto.subtle.digest('SHA-256', new Uint8Array([...sk, ...enc.encode(`central:gaveta:${n}`)]))).slice(0, 40)));
const comigo = (sk) => nip44.utils.getConversationKey(sk, getPublicKey(sk));
export function docGaveta(sk, nome, itens, segundos) {
  const claro = JSON.stringify({ v: 1, itens });
  if (enc.encode(claro).length > 60000) throw new Error('Há texto demais guardado. Apague ideias antigas ou muito longas.');
  return finalizeEvent({ kind: KIND, created_at: segundos, tags: [['d', nome]], content: nip44.encrypt(claro, comigo(sk)) }, sk);
}
export function abrirGaveta(ev, sk) {
  try { const x = JSON.parse(nip44.decrypt(ev.content, comigo(sk))); return x.v === 1 && x.itens && typeof x.itens === 'object' ? x.itens : null; } catch { return null; }
}
/* Falta algo daqui na cópia de lá? */
export const falta = (meu, la) => Object.entries(meu).some(([k, x]) => Object.entries(x).some(([c, v]) => !(la[k] && la[k][c] && la[k][c][1] >= v[1])));

/* ---------- Envelopes: quem tem só o código público consegue trancar, mas não consegue abrir ---------- */
export function fecharEnvelope(pub, ops, em = Date.now()) {
  const itens = {};
  for (const { coll, id, campos } of ops) mudar(itens, coll, id, campos, em);
  const claro = JSON.stringify({ v: 1, itens });
  if (enc.encode(claro).length > 60000) throw new Error('Envelope grande demais: divida em partes.');
  const sk = generateSecretKey(); // chave de uso único: nem quem fechou consegue reabrir depois
  return { de: getPublicKey(sk), d: nip44.encrypt(claro, nip44.utils.getConversationKey(sk, pub)) };
}
export function abrirEnvelope(env, sk) {
  try { const x = JSON.parse(nip44.decrypt(env.d, nip44.utils.getConversationKey(sk, env.de))); return x.v === 1 && x.itens && typeof x.itens === 'object' ? x.itens : null; } catch { return null; }
}
