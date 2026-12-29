/* Usa a Central inteira num navegador de verdade, com servidores Nostr e caixa simulados. Precisa do Playwright instalado. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import * as N from '../src/nucleo.js';

const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g', { encoding: 'utf8' }).trim()}/playwright`); }
const TIPO = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const srv = createServer((q, r) => { const c = new URL(q.url, 'http://x').pathname.replace('/central/', '') || 'index.html'; if (!existsSync(c)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TIPO[c.split('.').pop()] || 'text/plain' }); return r.end(readFileSync(c)); });
await new Promise((ok) => { srv.listen(0, ok); }); const URL0 = `http://localhost:${srv.address().port}/central/`;
mkdirSync('test/telas', { recursive: true });

const rede = { docs: new Map(), fora: false, caixa: null };
const nav = await pw.chromium.launch(); const erros = [];
async function aparelho(nome, { w = 390, h = 844, esquema = 'light', digital = false } = {}) {
  const c = await nav.newContext({ viewport: { width: w, height: h }, colorScheme: esquema, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR', serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
  await c.routeWebSocket(/^wss:/, (ws) => {
    if (rede.fora) { ws.close(); return; }
    const meu = ws.url(); if (!rede.docs.has(meu)) rede.docs.set(meu, new Map()); const D = rede.docs.get(meu);
    ws.onMessage((t) => { const m = JSON.parse(t);
      if (m[0] === 'EVENT') { const e = m[1]; const k = e.pubkey + e.tags[0][1]; const a = D.get(k); const ok = N.verifyEvent(e) && (!a || e.created_at > a.created_at); if (ok) D.set(k, e); ws.send(JSON.stringify(['OK', e.id, ok, ok ? '' : 'replaced: have newer'])); }
      if (m[0] === 'REQ') { for (const e of D.values()) if (m[2].authors.includes(e.pubkey) && m[2]['#d'].includes(e.tags[0][1])) ws.send(JSON.stringify(['EVENT', m[1], e])); ws.send(JSON.stringify(['EOSE', m[1]])); } });
  });
  await c.route('https://raw.githubusercontent.com/**', (r) => (rede.caixa ? r.fulfill({ json: rede.caixa, headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } })));
  const p = await c.newPage(); p.on('pageerror', (e) => erros.push(`${nome}: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error' && !/404|WebSocket/.test(m.text())) erros.push(`${nome}: ${m.text()}`); });
  if (digital) { const s = await c.newCDPSession(p); await s.send('WebAuthn.enable'); await s.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true } }); }
  await p.goto(URL0); return p;
}
const emDia = (p) => p.waitForFunction(() => /^Em dia/.test(document.getElementById('when').textContent), null, { timeout: 30000 });
const ir = (p, v) => p.click(`nav a[href="#${v}"]`);
const foto = (p, n) => p.screenshot({ path: `test/telas/${n}.jpg`, type: 'jpeg' });

/* 1. Celular novo: cria, anota, confere, tranca com a digital */
const cel = await aparelho('celular', { digital: true }); await foto(cel, '1-porta');
/* Apresentação: quatro cenas, dá para mexer, e termina em criar */
await cel.click('#p-ver'); await cel.waitForTimeout(900); await foto(cel, '1-cena-a'); await cel.click('#ap-vai'); assert.match(await cel.textContent('#ap-placa'), /Precisa de você/); await cel.click('#ap-casa'); assert.match(await cel.textContent('#ap-placa'), /Em andamento/); await foto(cel, '1-cena-b');
await cel.click('#ap-vai'); await cel.click('.passos button >> nth=1'); await cel.click('.passos button >> nth=0'); assert.equal(await cel.locator('#ap-varal path').count(), 2); await cel.waitForTimeout(600); await foto(cel, '1-cena-c'); await cel.click('#ap-volta'); await cel.click('#ap-vai'); await cel.click('#ap-vai'); await cel.waitForTimeout(1200); await foto(cel, '1-cena-d');
await cel.click('#ap-vai'); await foto(cel, '2-digital'); await cel.click('#p-d'); await cel.waitForSelector('#fc'); await cel.fill('#c-n', 'Bia'); await foto(cel, '3-nome'); await cel.click('#fc .b'); await emDia(cel); assert.match(await cel.textContent('#oi'), /, Bia$/); await foto(cel, '3-vazia'); await cel.click('#cena .como'); assert.ok(await cel.isVisible('.balao')); await cel.keyboard.press('Escape');
/* As 12 palavras ficam para depois, e o lembrete só some quando ela anota e confere */
assert.ok(await cel.isVisible('#lembrete')); await cel.locator('#lembrete').scrollIntoViewIfNeeded(); await foto(cel, '3-lembrete'); await cel.click('#lembrete .b'); await cel.waitForSelector('#pal'); const palavras = (await cel.locator('#pal li').allInnerTexts()).map((t) => t.replace(/^\d+\s*/, '').trim()); assert.equal(palavras.length, 12); await foto(cel, '2-palavras');
await cel.click('#p-dep'); assert.ok(await cel.isVisible('#lembrete')); await cel.click('#aj'); await cel.click('#j-sair'); assert.match(await cel.textContent('#dlg'), /perde tudo/); await cel.click('#dlg [data-close]'); await cel.reload(); await cel.click('#p-abrir'); await cel.waitForSelector('#porta', { state: 'hidden' });
await cel.click('#lembrete .b'); await cel.click('#p-ok'); const campos = cel.locator('#p-f input'); assert.equal(await campos.count(), 3); await campos.first().fill('errada'); await cel.click('#p-f .b'); assert.match(await cel.textContent('#perro'), /diferente/);
for (let i = 0; i < 3; i++) { const n = Number((await campos.nth(i).getAttribute('id')).slice(1)); await campos.nth(i).fill(palavras[n]); }
await cel.click('#p-f .b'); await cel.waitForSelector('#porta', { state: 'hidden' }); assert.ok(await cel.isHidden('#lembrete')); await cel.waitForTimeout(1200); await emDia(cel);
const guardado = await cel.evaluate(() => JSON.stringify({ ...localStorage })); assert.ok(!palavras.every((w) => guardado.includes(w)), 'palavras não ficam abertas');
await cel.click('#novo summary'); await cel.click('#novo [data-codigo]'); const pub = (await cel.evaluate(() => navigator.clipboard.readText())).match(/[0-9a-f]{64}/)[0];

/* 2. O Claude manda itens pela caixa, só com o código público */
const ops = [['ajustes', 'nome', { valor: 'Ana' }], ['ajustes', 'vital', { valor: 'Ponte|Farol|Horta' }],
  ['projetos', 'farol', { projeto: 'Farol', situacao: 'Precisa de você', proximo: 'Pintar', prioridade: '1. Urgente', link: 'https://example.com/a', botao: 'Abrir página' }], ['projetos', 'ponte', { projeto: 'Ponte', situacao: 'Em andamento', dinheiro: 1, porque: 'Rende logo.', proximo: 'Medir', prioridade: '2. Esta semana' }], ['projetos', 'horta', { projeto: 'Horta', situacao: 'No ar', prioridade: '3. Este mês' }], ['projetos', 'loja', { projeto: 'Loja', situacao: 'Parado', grupo: 'Bairro da loja', prioridade: '4. Sem pressa' }],
  ['tarefas', 'tinta', { tarefa: 'Comprar tinta', proximo: 'Ir à loja', prioridade: '1. Urgente', situacao: 'A fazer', quem: 'Ana', prazo: '2020-01-02' }], ['tarefas', 'corda', { tarefa: 'Achar <b>corda</b>', proximo: 'Procurar', prioridade: '2. Esta semana', situacao: 'A fazer', quem: 'Ana e Claude' }], ['roadmap', 'tinta', { fase: '1. Começo', tarefa: 'Comprar tinta', meta: 'Tinta em casa', situacao: 'A fazer', quem: 'Ana', ordem: 1 }], ['roadmap', 'fim', { fase: '2. Depois', tarefa: 'Festa', situacao: 'A fazer', ordem: 2 }],
  ['guias', 'barco', { titulo: 'Consertar o barco', porque: 'Um passo por vez.', ordem: 1 }], ['passos', 'barco-1', { guia: 'barco', titulo: 'Baixar o manual', texto: 'Abra a página.\nToque em Baixar.', aviso: 'Deixe só um pendrive encaixado.', botao: 'Abrir a página', url: 'https://example.com/m', ordem: 1 }], ['passos', 'barco-2', { guia: 'barco', titulo: 'Lixar', ordem: 2 }], ['passos', 'barco-3', { guia: 'barco', titulo: 'Pintar', ordem: 3 }],
  ['paravoce', 'a', { titulo: 'Aprovar o site', porque: 'Um toque.', botao: 'Abrir no GitHub', url: 'https://example.com', ordem: 1 }], ['paravoce', 'b', { titulo: 'Link ruim', porque: 'Não abre.', url: 'javascript:alert(1)', ordem: 2 }], ['cofre', 'k', { oque: 'Códigos', onde: '', criada: '1' }]].map(([coll, id, campos]) => ({ coll, id, campos }));
rede.caixa = { v: 1, envelopes: [N.fecharEnvelope(pub, ops), N.fecharEnvelope(N.getPublicKey(N.generateSecretKey()), ops), { de: 1 }] };
await cel.click('#reload'); await cel.waitForFunction(() => /Comprar tinta/.test(document.querySelector('#passo').textContent)); await emDia(cel); await cel.waitForTimeout(1200); await emDia(cel);
assert.match(await cel.textContent('#oi'), /, Ana$/); assert.match(await cel.textContent('#passo'), /Comece por aqui, atrasada/); assert.match(await cel.textContent('#fila'), /2.*Aprovar o site/s);
for (const v of ['hoje', 'tarefas', 'projetos', 'cofre', 'ideias']) { await ir(cel, v); await foto(cel, `4-${v}`); }
await ir(cel, 'tarefas'); assert.equal(await cel.locator('#tasks a').count(), 1, 'link perigoso não vira botão'); assert.equal(await cel.locator('#tasks .tt b').count(), 0);
await ir(cel, 'hoje'); await cel.click('.lugar >> nth=0'); assert.match(await cel.textContent('#dlg'), /Farol/); await foto(cel, '5-projeto'); await cel.click('[data-close]');

/* Como usar: o convite, o passeio por todas as telas e a ajuda de uma tela só */
await ir(cel, 'projetos'); await cel.waitForSelector('#projetos .como.novo'); await ir(cel, 'hoje'); await cel.click('#convite [data-passeio=sim]'); for (let i = 0; i < 4; i++) await cel.click('#ap-vai');
await cel.waitForSelector('#foco .balao'); const vistas = []; for (let i = 0; i < 30; i++) {
  await cel.waitForTimeout(420); const t = await cel.textContent('#fo-t'); vistas.push(t);
  const q = await cel.evaluate(() => { const b = document.querySelector('.balao').getBoundingClientRect(); const f = document.querySelector('.furo').getBoundingClientRect(); return { dentro: b.top >= 0 && b.bottom <= innerHeight + 1 && b.left >= 0 && b.right <= innerWidth, cobre: b.top < f.bottom - 1 && b.bottom > f.top + 1 }; });
  assert.ok(q.dentro, `balão fora da tela: ${t}`); assert.ok(!q.cobre, `balão em cima do que explica: ${t}`); await foto(cel, `4-foco-${String(i).padStart(2, '0')}`);
  const fim = await cel.textContent('#fo-vai') === 'Entendi'; await cel.click('#fo-vai'); if (fim) break;
}
assert.ok(vistas.length > 14, vistas.join()); assert.equal(vistas.at(-1), 'Solte a ideia'); await cel.waitForSelector('#hoje:not([hidden])'); assert.ok(await cel.isHidden('#convite'));
await ir(cel, 'projetos'); await cel.click('#projetos .como'); assert.equal(await cel.textContent('#fo-t'), 'As ruas'); await cel.click('#fo-vai'); await cel.click('#fo-volta'); await cel.keyboard.press('Escape'); assert.equal(await cel.locator('#projetos .como.novo').count(), 0);
await cel.click('#aj'); await cel.click('#j-cidade'); await cel.selectOption('#c-0', 'loja'); await cel.click('#fc .b'); await ir(cel, 'hoje'); assert.match(await cel.textContent('#cena'), /Loja/); assert.match(await cel.textContent('#cena'), /Farol/);

/* Passo a passo: um por vez, e lembra onde parou */
await ir(cel, 'hoje'); assert.match(await cel.textContent('#continuar'), /0\/3.*Comece: Baixar o manual/); await cel.click('#continuar .cont'); await cel.waitForSelector('#guia:not([hidden])'); await foto(cel, '5-guia-a');
await cel.click('#gpasso [data-do]'); assert.match(await cel.textContent('#gpasso'), /Passo 2 de 3Lixar/); await foto(cel, '5-guia-b'); await cel.click('#trilha button >> nth=0'); assert.match(await cel.textContent('#gpasso'), /Não estava pronto/); await cel.click('#trilha button >> nth=2'); assert.match(await cel.textContent('#gpasso'), /Pintar/);
await ir(cel, 'hoje'); assert.match(await cel.textContent('#continuar'), /1\/3.*Continue: Lixar/); await cel.click('#continuar .cont'); await cel.click('#gpasso [data-do]'); await cel.click('#gpasso [data-do]'); assert.match(await cel.textContent('#gpasso'), /Terminou/); await cel.click('#toast button'); assert.match(await cel.textContent('#gpasso'), /Passo 3 de 3/);
await ir(cel, 'tarefas'); await cel.click('.abas a >> nth=1'); await cel.click('#gnovo'); await cel.fill('#g-t', 'Fazer bolo'); await cel.fill('#g-p', '1. Bater\n- Assar\n\nComer'); await cel.click('#fg .b'); await cel.waitForSelector('#trilha li >> nth=2'); assert.match(await cel.textContent('#gt'), /Fazer bolo/); assert.match(await cel.textContent('#gpasso'), /Bater/); await cel.waitForTimeout(1300); await emDia(cel);

/* 3. Computador: entra com as palavras e tranca com senha; os dois conversam */
const pc = await aparelho('pc', { w: 1280, h: 860 }); await pc.click('#p-pal'); await pc.fill('#p-w', 'abacate zzzz'); await pc.click('#p-f .b'); assert.match(await pc.textContent('#perro'), /zzzz/);
await pc.fill('#p-w', palavras.join(' ')); await pc.click('#p-f .b'); await pc.fill('#p-s', 'curta'); await pc.click('#p-f .btns .b'); assert.match(await pc.textContent('#perro'), /curta/i);
await pc.click('#p-sug'); const senha = await pc.inputValue('#p-s'); await pc.click('#p-f .btns .b'); await pc.waitForSelector('#porta', { state: 'hidden' }); await emDia(pc); await pc.waitForSelector('text=Comprar tinta'); assert.match(await pc.textContent('#continuar'), /2\/3/, 'o computador sabe onde o celular parou'); await foto(pc, '6-pc');
await pc.click('#passo [data-do]'); await pc.waitForTimeout(1300); await emDia(pc); await ir(cel, 'hoje'); await cel.click('#reload'); await cel.waitForFunction(() => !/Comprar tinta/.test(document.querySelector('#passo').textContent)); assert.match(await cel.textContent('#fases summary'), /1 de 1/, 'marca nos dois lugares');
await ir(cel, 'tarefas'); await cel.fill('#rapida-tarefas input', 'Minha tarefa'); await cel.click('#rapida-tarefas .b'); await cel.waitForSelector('#tasks >> text=Minha tarefa'); assert.equal(await cel.inputValue('#rapida-tarefas input'), '');
await cel.click('#tasks .tt >> text=Minha tarefa'); await foto(cel, '7-ficha'); await cel.click('#dlg [data-edit]'); await cel.click('#e-mais summary'); await foto(cel, '7-editar'); await cel.fill('#e-link', 'http://x'); await cel.click('#fe .b'); assert.match(await cel.textContent('#en'), /https/);
await cel.fill('#e-link', ''); await cel.fill('#e-proximo', 'senha: abc'); await cel.click('#fe .b'); assert.match(await cel.textContent('#en'), /não salvei/); await cel.fill('#e-proximo', 'Começar'); await cel.click('#fe .b'); await cel.waitForSelector('#tasks >> text=Começar');
await cel.click('#tasks .tt >> text=Minha tarefa'); await cel.click('#dlg [data-apaga]'); assert.equal(await cel.locator('#tasks >> text=Minha tarefa').count(), 0); await cel.click('#toast button'); await cel.waitForSelector('#tasks >> text=Minha tarefa');
/* Mudar à mão: nível, primeiro da lista, adiar, ordem com setas e arrastando, organizar uma por vez */
const nivelDe = (p, nome) => p.evaluate((n) => document.querySelector(`#tasks .nv li:has(.tt):is(${[...document.querySelectorAll('#tasks .nv li')].filter((l) => l.textContent.includes(n)).map((l) => `[data-item="${l.dataset.item}"]`).join() || 'x'})`)?.closest('ul').dataset.col, nome);
const ordemDe = (p) => p.locator('#tasks .nv li .tt, #tasks .nv li h3:not(:has(.tt))').allInnerTexts();
await cel.click('#tasks .tt >> text=Minha tarefa'); await cel.click('#dlg [data-nivel="1"]'); assert.equal(await nivelDe(cel, 'Minha tarefa'), '1'); await cel.click('#toast button'); assert.equal(await nivelDe(cel, 'Minha tarefa'), '2');
await cel.click('#tasks .tt >> text=Minha tarefa'); await cel.click('#dlg [data-topo]'); assert.equal((await ordemDe(cel))[0], 'Minha tarefa');
await cel.click('#tasks .tt >> text=Minha tarefa'); await cel.click('#dlg [data-dias="1"]'); await ir(cel, 'hoje'); assert.ok(!/Minha tarefa/.test(await cel.textContent('#lado'))); await ir(cel, 'tarefas'); await cel.click('#tasks .tt >> text=Minha tarefa'); await cel.click('#dlg [data-dias="0"]'); await ir(cel, 'hoje'); assert.match(await cel.textContent('#passo'), /Minha tarefa/);
await ir(cel, 'tarefas'); await cel.click('#b-ordem'); await cel.click('[data-desce] >> nth=0'); assert.equal((await ordemDe(cel))[1], 'Minha tarefa'); await cel.click('[data-sobe] >> nth=1'); assert.equal((await ordemDe(cel))[0], 'Minha tarefa'); await foto(cel, '7-ordem');
const antesDe = await ordemDe(cel); const arrasta = async (p, de, para) => { const a = await p.locator('.pega').nth(de).boundingBox(); const b = await p.locator(para).boundingBox(); await p.mouse.move(a.x + 20, a.y + 20); await p.mouse.down(); await p.mouse.move(a.x + 20, a.y + 60, { steps: 4 }); await p.mouse.move(b.x + 20, b.y + b.height - 6, { steps: 8 }); await foto(p, '7-arrastando'); await p.mouse.up(); };
await arrasta(cel, 0, '#tasks li >> nth=2'); assert.equal((await ordemDe(cel))[2], antesDe[0], 'arrastar muda a ordem'); await cel.click('#feito-ordem'); assert.equal((await ordemDe(cel))[2], antesDe[0]);
await cel.click('#b-busca'); await cel.fill('#busca', 'CÓRDA'); assert.equal((await ordemDe(cel)).length, 1); await cel.click('#b-busca'); assert.ok((await ordemDe(cel)).length > 1);
const quantas = (await ordemDe(cel)).length; await cel.click('#b-organizar'); await foto(cel, '7-organizar'); const nome1 = await cel.textContent('#dt'); await cel.click('#dlg [data-o="4"]'); await cel.click('#o-x'); await cel.click('#o-volta'); await cel.click('#o-volta'); assert.equal(await cel.textContent('#dt'), nome1); await cel.click('#dlg [data-o="1"]'); for (let i = 1; i < quantas; i++) await cel.click('#dlg [aria-pressed=true]'); assert.match(await cel.textContent('#dlg'), /Ficou 1 tarefa/); await cel.click('#dlg [data-close]'); assert.equal((await ordemDe(cel)).length, quantas); assert.equal((await ordemDe(cel))[0], nome1);
/* Editar e excluir o que o Claude mandou, passos, passo a passo, plano, projeto e ideia. Excluído volta pelos Ajustes */
await cel.click('#tasks .tt >> text=Link ruim'); await cel.click('#dlg [data-edit]'); await cel.fill('#e-titulo', 'Link bom'); await cel.click('#fe .b'); await cel.click('#tasks .tt >> text=Link bom'); await cel.click('#dlg [data-apaga]'); assert.equal(await cel.locator('#tasks >> text=Link bom').count(), 0);
await cel.click('#aj'); await cel.click('#j-lixo'); await cel.click('.lixo li:has-text("Link bom") button'); await cel.click('#dlg [data-close]'); assert.equal(await cel.locator('#tasks >> text=Link bom').count(), 1);
await cel.fill('#rapida-tarefas input', 'Arrumar a casa'); await cel.press('#rapida-tarefas input', 'Enter'); await cel.click('#tasks .tt >> text=Arrumar a casa'); await cel.click('#dlg [data-dividir]'); assert.equal(await cel.inputValue('#g-t'), 'Arrumar a casa'); await cel.fill('#g-p', 'Varrer\nLavar'); await cel.click('#fg .b'); await cel.waitForSelector('#guia:not([hidden])'); assert.equal(await cel.locator('#tasks .tt >> text=Arrumar a casa').count(), 0);
await cel.click('#gtodos summary'); await cel.click('#gtodos .pt >> nth=1'); await cel.click('#dlg [data-troca]'); await cel.click('#dlg [data-close]'); assert.match(await cel.textContent('#gpasso h2'), /Lavar/); await cel.click('#gpasso [data-ficha]'); await cel.click('#dlg [data-edit]'); await cel.fill('#e-titulo', 'Lavar o chão'); await cel.click('#fe .b'); assert.match(await cel.textContent('#gpasso h2'), /Lavar o chão/);
await cel.click('#gtodos .pt >> nth=0'); await cel.click('#dlg [data-apaga]'); assert.match(await cel.textContent('#gs'), /0 de 1 passo/); await cel.click('#gedita'); await cel.fill('#e-titulo', 'Faxina'); await cel.click('#fe .b'); assert.equal(await cel.textContent('#gt'), 'Faxina'); await cel.click('#gapaga'); await cel.waitForSelector('#aba-passos:not([hidden])'); assert.equal(await cel.locator('#guias >> text=Faxina').count(), 0);
await cel.click('.abas a >> nth=2'); await cel.click('#aba-plano [data-novo]'); await cel.fill('#e-tarefa', 'Passo novo'); await cel.fill('#e-fase', '2. Depois'); await cel.click('#fe .b'); await cel.click('#fases details:has-text("Depois") summary'); await cel.click('#fases .tt >> text=Passo novo'); await cel.click('#dlg [data-troca]'); await cel.click('#dlg [data-apaga]'); assert.equal(await cel.locator('#fases >> text=Passo novo').count(), 0);
await ir(cel, 'projetos'); await cel.click('.casa >> text=Farol'); await cel.click('#dlg [data-novo]'); await cel.fill('#e-tarefa', 'Trocar a lâmpada'); await cel.click('#fe .b'); await cel.click('.casa >> text=Farol'); assert.match(await cel.textContent('#dlg'), /Trocar a lâmpada/); await cel.click('#dlg [data-sit="No ar"]'); assert.match(await cel.textContent('#dlg .topo'), /No ar/); await foto(cel, '7-projeto'); await cel.click('#dlg [data-apaga]'); assert.equal(await cel.locator('.casa >> text=Farol').count(), 0); await cel.click('#toast button'); assert.equal(await cel.locator('.casa >> text=Farol').count(), 1);
await ir(cel, 'ideias'); await cel.fill('#idea', 'Vender limonada\nNa praça'); await cel.click('#save'); await cel.click('#ilist [data-tarefa]'); await ir(cel, 'tarefas'); assert.match(await cel.textContent('#tasks'), /Vender limonada.*Na praça/);
await ir(cel, 'ideias'); await cel.fill('#idea', palavras.join(' ')); await cel.click('#save'); assert.match(await cel.textContent('#inote'), /não guardei/); await cel.fill('#idea', 'Ideia boa'); await cel.click('#save'); await cel.waitForSelector('#ilist >> text=Ideia boa');
await ir(cel, 'cofre'); await cel.click('.chave.sem'); await cel.fill('#cd', 'Pasta azul'); await cel.click('#fk .b'); assert.equal(await cel.locator('.chave.sem').count(), 0);
await cel.waitForTimeout(1300); await emDia(cel);

/* 4. Sem servidores: continua funcionando e envia depois */
rede.fora = true; await ir(pc, 'ideias'); await pc.fill('#idea', 'Escrita sem rede'); await pc.click('#save'); await pc.waitForFunction(() => /Guardado neste aparelho/.test(document.getElementById('when').textContent), null, { timeout: 20000 });
await pc.reload(); await pc.fill('#p-s', 'senha errada mesmo'); await pc.click('#p-abrir'); await pc.waitForFunction(() => /não confere/.test(document.getElementById('perro').textContent));
await pc.fill('#p-s', senha); await pc.click('#p-abrir'); await pc.waitForSelector('#porta', { state: 'hidden' }); await pc.waitForSelector('#ilist >> text=Escrita sem rede', { state: 'attached' });
rede.fora = false; await pc.waitForTimeout(400); await ir(pc, 'hoje'); await pc.waitForFunction(() => !document.getElementById('reload').disabled, null, { timeout: 20000 }); await pc.click('#reload'); await emDia(pc); await pc.waitForSelector('#ilist >> text=Ideia boa', { state: 'attached' });
await cel.reload(); await foto(cel, '8-trancada'); await cel.click('#p-abrir'); await cel.waitForSelector('#porta', { state: 'hidden' }); await emDia(cel); await cel.waitForSelector('#ilist >> text=Escrita sem rede', { state: 'attached' }); // abriu com a digital

/* Resumo para qualquer IA: mostra o que vai, copia igual, e o mapa e as ideias ficam de fora */
await cel.click('#ia'); await foto(cel, '9-ia'); await cel.click('#i-copia'); await cel.waitForFunction(() => /Copiado/.test(document.getElementById('i-ok').textContent)); const paraIA = await cel.evaluate(() => navigator.clipboard.readText()); assert.equal(paraIA, await cel.textContent('#i-texto'));
assert.match(paraIA, /corda/); assert.match(paraIA, /Minha tarefa/); assert.match(paraIA, /Ponte/); assert.ok(!/Pasta azul|Códigos|Ideia boa|Loja|https?:/.test(paraIA), paraIA); assert.ok(paraIA.length <= 1500); await cel.click('#dlg [data-close]');
await cel.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('não')); }); await cel.click('#ia'); await cel.click('#i-copia'); await cel.waitForFunction(() => /já está marcado/.test(document.getElementById('i-ok').textContent)); assert.ok((await cel.evaluate(() => getSelection().toString())).length > 100); await cel.click('#dlg [data-close]'); await cel.evaluate(() => { delete navigator.clipboard.writeText; });

/* 5. Ajustes: resumo sem o mapa, cópia trancada que volta, e sair */
await cel.click('nav a[href="#ideias"]'); await cel.click('#aj'); await foto(cel, '9-ajustes'); await cel.click('#j-resumo'); const resumo = await cel.evaluate(() => navigator.clipboard.readText()); assert.match(resumo, /Novo: Minha tarefa/); assert.match(resumo, /Excluído: Faxina/); assert.match(resumo, /Ideia boa/); assert.ok(!resumo.includes('Pasta azul'));
await cel.click('#aj'); const [baixa] = await Promise.all([cel.waitForEvent('download'), cel.click('#j-copia')]); const arq = await baixa.path(); assert.ok(!readFileSync(arq, 'utf8').includes('Ideia'));
await cel.setInputFiles('#j-arq', { name: 'c.txt', mimeType: 'text/plain', buffer: readFileSync(arq) }); await cel.waitForSelector('#toast >> text=já estava aqui');
await cel.click('#aj'); await cel.click('#j-teste'); await cel.waitForFunction(() => document.querySelectorAll('#srv li').length === 6 && ![...document.querySelectorAll('#srv li')].some((l) => /testando/.test(l.textContent))); assert.ok((await cel.textContent('#srv')).split('✓').length === 7);
await cel.click('#j-sair'); await cel.click('#j-sim'); await cel.waitForSelector('#p-criar'); assert.equal(await cel.evaluate(() => Object.keys(localStorage).length), 0);

/* Criou com senha e não anotou: o lembrete pede a senha. Quem entra digitando as palavras já tem as palavras */
const so = await aparelho('sem-digital'); await so.click('#p-criar'); await so.fill('#p-s', 'uma senha comprida'); await so.click('#p-f .btns .b'); await so.click('#fc [data-close]'); await emDia(so); await so.click('#lembrete .b'); await so.fill('#p-s', 'outra senha errada'); await so.click('#p-f .b'); await so.waitForFunction(() => /não confere/.test(document.getElementById('perro').textContent)); await so.fill('#p-s', 'uma senha comprida'); await so.click('#p-f .b'); await so.waitForSelector('#pal'); const outras = (await so.locator('#pal li').allInnerTexts()).map((t) => t.replace(/^\d+\s*/, '').trim()).join(' '); await so.click('#p-dep'); await so.waitForTimeout(1300); await emDia(so);
const dois = await aparelho('segundo'); await dois.click('#p-pal'); await dois.fill('#p-w', outras); await dois.click('#p-f .b'); await dois.fill('#p-s', 'uma senha comprida'); await dois.click('#p-f .btns .b'); await emDia(dois); await dois.waitForTimeout(300); assert.ok(await dois.isHidden('#lembrete')); await so.click('#reload'); await so.waitForSelector('#lembrete', { state: 'hidden' });

/* 6. Nada legível nos servidores */
const tudo = JSON.stringify([...rede.docs.values()].map((d) => [...d.values()])); for (const s of ['tinta', 'Farol', 'Ana', 'Pasta', 'Ideia', 'central']) assert.ok(!tudo.includes(s), s);

/* 7. Não abre dentro de outra página nem aberta por outra. Tamanhos e modo escuro */
await pc.evaluate((u) => { window.open(u); }, URL0); await pc.waitForTimeout(800); assert.match(await pc.context().pages()[1].textContent('#pc'), /Abra pelo endereço/);
for (const [n, w, h, esquema] of [['estreito', 360, 640, 'dark'], ['tablet', 760, 900, 'light'], ['largo', 1280, 720, 'light']]) {
  const p = await aparelho(n, { w, h, esquema }); await p.click('#p-ver');
  for (let i = 0; i < 4; i++) { await p.waitForTimeout(1200); await foto(p, `${n}-cena-${i}`); assert.ok(await p.evaluate(() => document.getElementById('ap').scrollWidth <= innerWidth), `${n} cena ${i}`); if (i < 3) await p.click('#ap-vai'); }
  await p.click('#ap-pula'); await p.click('#p-pal'); await p.fill('#p-w', palavras.join(' ')); await p.click('#p-f .b'); await p.fill('#p-s', senha); await p.click('#p-f .btns .b'); await p.waitForSelector('#porta', { state: 'hidden' }); await emDia(p);
  for (const v of ['hoje', 'tarefas', 'projetos', 'cofre', 'ideias']) { await ir(p, v); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n} ${v} passa da largura`); await p.click('#ia', { trial: true, timeout: 5000 }); await foto(p, `${n}-${v}`); }
  await ir(p, 'hoje'); await p.click('#continuar .cont'); await p.waitForSelector('#guia:not([hidden])'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await foto(p, `${n}-guia`);
}
assert.deepEqual(erros, []); console.log('telas: tudo certo'); await nav.close(); srv.close();
