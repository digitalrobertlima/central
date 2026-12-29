/* Tira as fotos do README (docs/telas) com dados inventados e sem internet. Precisa do Playwright. Uso: node tools/fotos.mjs */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import * as N from '../src/nucleo.js';

const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g', { encoding: 'utf8' }).trim()}/playwright`); }
const TIPO = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2' };
const srv = createServer((q, r) => { const c = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html'; if (!existsSync(c)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TIPO[c.split('.').pop()] || 'text/plain' }); return r.end(readFileSync(c)); });
await new Promise((ok) => { srv.listen(0, ok); }); mkdirSync('docs/telas', { recursive: true });

const palavras = N.novasPalavras(); const pub = N.getPublicKey(N.chaveDasPalavras(palavras));
const casa = (id, projeto, situacao, proximo, mais = {}) => ({ coll: 'projetos', id, campos: { projeto, situacao, proximo, prioridade: '2. Esta semana', quem: 'Ana', ...mais } });
const tarefa = (id, t, proximo, prioridade, mais = {}) => ({ coll: 'tarefas', id, campos: { tarefa: t, proximo, prioridade, situacao: 'A fazer', quem: 'Ana', ...mais } });
const passo = (n, titulo, mais = {}) => ({ coll: 'passos', id: `horta-${n}`, campos: { guia: 'horta', titulo, ordem: n, ...mais } });
const ops = [
  { coll: 'ajustes', id: 'nome', campos: { valor: 'Ana' } }, { coll: 'ajustes', id: 'viu', campos: { valor: 'passeio|v15|hoje|guia|projetos|tarefas|cofre|ideias' } }, { coll: 'ajustes', id: 'vital', campos: { valor: 'Padaria|Escola|Clínica' } },
  casa('padaria', 'Padaria', 'Em andamento', 'Testar a receita do pão de queijo', { dinheiro: 1, porque: 'Encomendas de fim de semana.' }), casa('escola', 'Escola', 'No ar', 'Abrir inscrições'), casa('clinica', 'Clínica', 'Em teste', 'Receber os primeiros pacientes'),
  casa('ateli', 'Ateliê', 'Precisa de você', 'Escolher as cores'), casa('livro', 'Livro de receitas', 'Precisa de você', 'Revisar o capítulo 2', { dinheiro: 2, porque: 'Venda pela internet.' }), casa('blog', 'Blog da roça', 'Em andamento', 'Escrever'), casa('feira', 'Feira do bairro', 'Em andamento', 'Montar a barraca'), casa('radio', 'Rádio', 'No ar', 'Gravar'), casa('coral', 'Coral', 'No ar', 'Ensaiar'), casa('trilha', 'Trilha', 'Parado', 'Retomar'),
  tarefa('forno', 'Buscar o forno', 'Levar a caminhonete', '1. Urgente'), tarefa('logo', 'Aprovar o logotipo', 'Escolher entre os três desenhos', '2. Esta semana'), tarefa('foto', 'Fotografar os pães', 'De manhã, com luz natural', '2. Esta semana'), tarefa('preco', 'Fechar os preços do cardápio', 'Somar os custos da receita', '1. Urgente', { dinheiro: 1 }), tarefa('mesa', 'Encomendar as mesas', 'Medir o salão antes', '2. Esta semana', { prazo: '2030-05-09' }), tarefa('sabado', 'Combinar a música de sábado', 'Falar com o coral', '3. Este mês'), tarefa('receita', 'Testar a broa de milho', 'Pedir a receita da avó', '3. Este mês'), tarefa('placa', 'Pintar a placa da entrada', 'Escolher a cor', '4. Sem pressa'), tarefa('nota', 'Pedir o alvará', 'Entregue na prefeitura', '1. Urgente', { feito: '2030-05-02T10:00:00Z' }), tarefa('site', 'Publicar o cardápio', 'No ar', '1. Urgente', { feito: '2030-05-03T10:00:00Z' }), tarefa('conta', 'Abrir a conta', 'Feita', '1. Urgente', { feito: '2030-05-04T10:00:00Z' }),
  { coll: 'guias', id: 'horta', campos: { titulo: 'Montar a horta', porque: 'Um passo por vez.', ordem: 1 } },
  passo(1, 'Escolher o canto do quintal', { feito: '2030-05-01T10:00:00Z' }), passo(2, 'Comprar terra e sementes', { feito: '2030-05-02T10:00:00Z' }), passo(3, 'Montar os canteiros', { feito: '2030-05-03T10:00:00Z' }), passo(4, 'Plantar a primeira muda', { texto: 'Abra um buraco do tamanho da mão.\nPonha a muda e cubra até a base.\nRegue devagar.', aviso: 'Plante no fim da tarde, com o sol fraco.', botao: 'Ver o vídeo', url: 'https://example.com' }), passo(5, 'Regar por uma semana'), passo(6, 'Colher a primeira alface'),
  { coll: 'roadmap', id: 'a', campos: { fase: '1. Preparar', tarefa: 'Pintar a loja', situacao: 'Feito', feito: '2030-05-01T10:00:00Z', ordem: 1 } }, { coll: 'roadmap', id: 'b', campos: { fase: '2. Abrir as portas', tarefa: 'Primeira fornada', meta: 'Dez clientes no sábado', situacao: 'A fazer', quem: 'Ana', ordem: 2 } },
];
const caixa = { v: 1, envelopes: [N.fecharEnvelope(pub, ops, Date.UTC(2020, 0, 1))] };
const nav = await pw.chromium.launch();
async function abrir({ w, h, hora, esquema = 'light' }) {
  const c = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: esquema, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR', serviceWorkers: 'block' });
  await c.routeWebSocket(/^wss:/, (ws) => { ws.onMessage((t) => { const m = JSON.parse(t); ws.send(JSON.stringify(m[0] === 'EVENT' ? ['OK', m[1].id, true, ''] : ['EOSE', m[1]])); }); });
  await c.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ json: caixa, headers: { 'access-control-allow-origin': '*' } }));
  const p = await c.newPage(); await p.clock.setFixedTime(new Date(`2030-05-04T${hora}:20:00-03:00`)); await p.goto(`http://localhost:${srv.address().port}/`);
  return p;
}
async function entrar(p) {
  await p.click('#p-pal'); await p.fill('#p-w', palavras); await p.click('#p-f .b'); await p.fill('#p-s', 'uma senha de teste'); await p.click('#p-f .btns .b');
  await p.waitForFunction(() => /^Em dia/.test(document.getElementById('when').textContent) && document.querySelector('#continuar .cont')); await p.waitForTimeout(300);
}
const foto = async (p, nome) => { await p.evaluate(() => document.activeElement?.blur()); await p.screenshot({ path: `docs/telas/${nome}.jpg`, type: 'jpeg', quality: 82 }); };
const cel = async () => {
  const p = await abrir({ w: 390, h: 844, hora: '10' }); await foto(p, 'porta');
  await p.click('#p-ver'); await p.waitForTimeout(1300); await foto(p, 'cena-1'); await p.click('#ap-vai'); await p.click('#ap-casa'); await foto(p, 'cena-2'); await p.click('#ap-vai'); await p.click('.passos button >> nth=0'); await p.click('.passos button >> nth=1'); await p.waitForTimeout(700); await foto(p, 'cena-3'); await p.click('#ap-vai'); await p.waitForTimeout(1300); await foto(p, 'cena-4'); await p.click('#ap-pula');
  await entrar(p); await foto(p, 'hoje');
  await p.click('nav a[href="#tarefas"]'); await p.waitForSelector('#tarefas:not([hidden])'); await foto(p, 'tarefas'); await p.click('#tasks .pt >> nth=1'); await foto(p, 'tarefa'); await p.click('#dlg [data-close]'); await p.click('#b-ordem'); await foto(p, 'ordem'); await p.click('#feito-ordem'); await p.click('#b-organizar'); await foto(p, 'organizar'); await p.click('#dlg [data-close]'); await p.click('nav a[href="#hoje"]');
  await p.click('#continuar .cont'); await p.waitForSelector('#guia:not([hidden])'); await foto(p, 'passo-a-passo'); await p.click('nav a[href="#projetos"]'); await foto(p, 'cidade'); await p.click('#ia'); await foto(p, 'para-ia');
};
const pc = async (nome, hora, esquema) => { const p = await abrir({ w: 1280, h: 800, hora, esquema }); await entrar(p); await foto(p, nome); if (esquema === 'light') { await p.click('nav a[href="#tarefas"]'); await p.waitForSelector('#tarefas:not([hidden])'); await foto(p, 'tarefas-computador'); await p.click('#ia'); await foto(p, 'para-ia-computador'); } };
const tablet = async () => { const p = await abrir({ w: 820, h: 1100, hora: '17' }); await entrar(p); await p.click('nav a[href="#tarefas"]'); await p.waitForSelector('#tarefas:not([hidden])'); await foto(p, 'tarefas-tablet'); await p.click('#ia'); await foto(p, 'para-ia-tablet'); };
/* A imagem que aparece quando alguém manda o link (WhatsApp, redes): 1200 por 630, com a própria cidade. */
const capa = async () => {
  const p = await abrir({ w: 1200, h: 630, hora: '17' }); await entrar(p);
  await p.evaluate(() => {
    const cena = document.querySelector('#cena svg').cloneNode(true); cena.querySelectorAll('text,rect.pl').forEach((e) => e.remove());
    const casas = [...document.querySelectorAll('.casa svg')]; const fila = [0, 2, 5, 6].map((i) => casas[i % casas.length].outerHTML);
    document.body.innerHTML = `<div data-h="tarde" id="capa"><div class="cena">${cena.outerHTML}</div><svg class="chao" viewBox="0 0 1200 160" preserveAspectRatio="none"><path d="M0 62Q300 6 640 74T1200 92V160H0z" fill="var(--hill2)"/></svg><div class="fila">${fila.map((c) => `<div>${c}</div>`).join('')}</div><h1>Sua vida numa cidade só sua</h1><p>Projetos, tarefas e ideias.<br>Só você abre.</p></div>`;
    const e = document.createElement('style'); e.textContent = `body{padding:0}#capa{position:fixed;inset:0;overflow:hidden;background:linear-gradient(var(--s1),var(--s2));color:var(--on)}#capa .cena{position:absolute;left:440px;top:-196px;width:780px;height:858px}#capa .cena svg{width:100%;height:100%;overflow:visible}#capa .chao{position:absolute;left:0;bottom:0;width:100%;height:160px}#capa .fila{position:absolute;left:44px;bottom:26px;display:flex;gap:6px}#capa .fila div{width:122px}#capa .fila svg{display:block;width:100%}#capa h1{position:absolute;left:56px;top:52px;width:480px;font-size:84px;line-height:.96;font-weight:800;letter-spacing:-.02em}#capa p{position:absolute;left:60px;top:398px;font-size:31px;line-height:1.25;font-weight:700;color:#fff0d6}`; document.head.append(e);
  });
  await p.waitForTimeout(400); await p.screenshot({ path: 'capa.jpg', type: 'jpeg', quality: 84, scale: 'css' });
};
if (process.argv[2] === 'capa') await capa(); else if (process.argv[2] === 'ia') await Promise.all([cel(), tablet(), pc('computador', '17', 'light')]); else await Promise.all([capa(), tablet(), cel(), pc('computador', '17', 'light'), pc('noite', '21', 'dark')]);
await nav.close(); srv.close();
