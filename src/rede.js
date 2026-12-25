/* Conversa com vários servidores Nostr ao mesmo tempo. Nenhum é obrigatório: se um cair, os outros respondem.
   Baseado na agenda da Focinhos Amados (assets/js/loja-rede.mjs), com vários documentos por conexão. */
import { finalizeEvent, verifyEvent } from './nucleo.js';

function sessao(url, { sk, ms, aoAbrir, aoReceber, porque }) {
  return new Promise((resolve) => {
    let ws; let fim = false; let desafio = null; let idAuth = null; let esperando = false;
    const acabar = (ok) => { if (fim) return; fim = true; clearTimeout(relogio); try { ws.close(); } catch { /* ok */ } resolve(ok); };
    const relogio = setTimeout(() => { porque('não respondeu a tempo'); acabar(false); }, ms);
    const enviar = (m) => { try { ws.send(JSON.stringify(m)); } catch { acabar(false); } };
    const identificar = () => {
      if (!desafio || idAuth) return false;
      const e = finalizeEvent({ kind: 22242, created_at: Math.floor(Date.now() / 1000), tags: [['relay', url], ['challenge', desafio]], content: '' }, sk);
      idAuth = e.id; esperando = true; enviar(['AUTH', e]); return true;
    };
    try { ws = new WebSocket(url); } catch { porque('não conectou'); acabar(false); return; }
    ws.onopen = () => aoAbrir(enviar);
    ws.onerror = () => { if (!fim) porque('não conectou'); acabar(false); };
    ws.onclose = () => { if (!fim) porque('desligou a conversa'); acabar(false); };
    ws.onmessage = (x) => {
      let m; try { m = JSON.parse(x.data); } catch { return; }
      if (!Array.isArray(m)) return;
      if (m[0] === 'AUTH') { desafio = String(m[1]); return; }
      if (m[0] === 'OK' && idAuth && m[1] === idAuth) { esperando = false; if (m[2]) aoAbrir(enviar); else { porque(String(m[3] || 'não aceitou a identificação')); acabar(false); } return; }
      const pedeAuth = (m[0] === 'CLOSED' && /auth-required/.test(m[2])) || (m[0] === 'OK' && !m[2] && /auth-required/.test(m[3]));
      if (pedeAuth && (esperando || identificar())) return;
      if ((m[0] === 'OK' && !m[2]) || m[0] === 'CLOSED') porque(String(m[m.length - 1] || 'recusou'));
      const r = aoReceber(m); if (r !== undefined) acabar(r);
    };
  });
}

/* Manda todos os documentos para todos os servidores. Devolve Map(id do documento, quantos servidores guardaram). */
export async function publicar(relays, eventos, { sk, ms = 12000, porque = () => {} }) {
  const conta = new Map(eventos.map((e) => [e.id, 0]));
  await Promise.all(relays.map((url) => {
    const resta = new Set(conta.keys());
    return sessao(url, { sk, ms, porque: (t) => porque(url, t),
      aoAbrir: (enviar) => eventos.filter((e) => resta.has(e.id)).forEach((e) => enviar(['EVENT', e])),
      aoReceber: (m) => {
        if (m[0] !== 'OK' || !resta.delete(m[1])) return undefined;
        if (m[2] === true || /^duplicate/.test(m[3] || '')) conta.set(m[1], conta.get(m[1]) + 1);
        return resta.size ? undefined : true;
      } });
  }));
  return conta;
}

/* Busca os documentos do dono com estes nomes. Só entra o que tem a assinatura dele. */
export async function buscar(relays, { kind, pub, nomes }, { sk, ms = 9000, porque = () => {} }) {
  const eventos = new Map();
  const serve = (e) => e && e.kind === kind && e.pubkey === pub && Array.isArray(e.tags) && typeof e.content === 'string' && e.content.length < 200000
    && e.tags.some((t) => t[0] === 'd' && nomes.includes(t[1]));
  const r = await Promise.all(relays.map((url) => sessao(url, { sk, ms, porque: (t) => porque(url, t),
    aoAbrir: (enviar) => enviar(['REQ', 'a', { kinds: [kind], authors: [pub], '#d': nomes }]),
    aoReceber: (m) => {
      if (m[0] === 'EVENT' && m[1] === 'a' && serve(m[2]) && !eventos.has(m[2].id) && eventos.size < 500) { try { if (verifyEvent(m[2])) eventos.set(m[2].id, m[2]); } catch { /* inválido */ } }
      return m[0] === 'EOSE' ? true : m[0] === 'CLOSED' ? false : undefined;
    } })));
  return { eventos: [...eventos.values()], responderam: r.filter(Boolean).length };
}
