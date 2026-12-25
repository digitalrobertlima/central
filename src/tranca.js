/* Tranca deste aparelho. As 12 palavras ficam guardadas aqui só trancadas: com a digital (passkey) ou com uma senha.
   Todas as páginas de um mesmo github.io dividem este armazenamento, por isso nunca se guarda nada aberto nem com PIN curto. */
import * as P from './aparelho.js';

const enc = new TextEncoder(); const dec = new TextDecoder();
export const b64 = (b) => { let t = ''; new Uint8Array(b).forEach((n) => { t += String.fromCharCode(n); }); return btoa(t); };
export const deB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const sorte = (n) => crypto.getRandomValues(new Uint8Array(n));
export async function trancar(chave, texto) { const iv = sorte(12); return { iv: b64(iv), d: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, enc.encode(texto))) }; }
export const destrancar = async (chave, x) => dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(x.iv) }, chave, deB64(x.d)));
export async function chaveLocal(sk) {
  const h = await crypto.subtle.digest('SHA-256', new Uint8Array([...enc.encode('central:local:'), ...sk]));
  return crypto.subtle.importKey('raw', h, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/* ---------- Senha ---------- */
const VOLTAS = 1000000;
export const limparSenha = (t) => t.normalize('NFC').trim().replace(/\s+/g, ' ');
export const senhaFraca = (s) => (limparSenha(s).length < 12 || new Set(limparSenha(s).toLowerCase()).size < 6);
async function daSenha(senha, sal, voltas) {
  const base = await crypto.subtle.importKey('raw', enc.encode(limparSenha(senha)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: voltas }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function criarComSenha(senha, palavras) {
  const sal = sorte(16);
  return { v: 1, modo: 'senha', voltas: VOLTAS, sal: b64(sal), ...(await trancar(await daSenha(senha, sal, VOLTAS), palavras)) };
}

/* ---------- Digital, rosto ou PIN do aparelho: a passkey devolve um segredo (PRF) que só sai depois da digital ---------- */
async function daPrf(bruto) {
  const base = await crypto.subtle.importKey('raw', bruto, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('central:tranca') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const prf = (cred) => { const r = cred.getClientExtensionResults().prf; return r && r.results && r.results.first ? r.results.first : null; };
async function pedir(id, sal) {
  const cred = await navigator.credentials.get({ publicKey: { challenge: sorte(32), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id }], userVerification: 'required', timeout: 120000, extensions: { prf: { eval: { first: sal } } } } });
  return prf(cred);
}
export async function temDigital() {
  if (P.APP) return P.temDigital();
  try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}
export async function criarComDigital(palavras) {
  if (P.APP) return P.trancar(palavras); // chave dentro do chip do celular
  const sal = sorte(32);
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: sorte(32), rp: { name: 'Central', id: location.hostname }, user: { id: sorte(16), name: 'Central', displayName: 'Central' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' }, timeout: 120000,
    extensions: { prf: { eval: { first: sal } } },
  } });
  const r = cred.getClientExtensionResults().prf;
  const bruto = prf(cred) || (r && r.enabled ? await pedir(cred.rawId, sal) : null);
  if (!bruto) throw Object.assign(new Error('Este aparelho não consegue trancar com a digital. Use uma senha.'), { semPrf: true });
  return { v: 1, modo: 'digital', cred: b64(cred.rawId), sal: b64(sal), ...(await trancar(await daPrf(bruto), palavras)) };
}
export async function abrir(t, senha) {
  if (t.modo === 'aparelho') return P.abrir(t);
  if (t.modo === 'senha') return destrancar(await daSenha(senha, deB64(t.sal), t.voltas), t);
  const bruto = await pedir(deB64(t.cred), deB64(t.sal));
  if (!bruto) throw new Error('A digital não abriu.');
  return destrancar(await daPrf(bruto), t);
}
