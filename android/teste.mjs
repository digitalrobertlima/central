/* Usa o aplicativo de verdade num Android simulado, com os servidores Nostr de verdade e palavras descartáveis.
   Precisa de adb e de um emulador ligado. Uso: node android/teste.mjs teste.apk final.apk */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import WebSocket from 'ws';

const [, , DEPURAR, FINAL] = process.argv; const APP = 'app.central.cidade.teste'; const PIN = '1379';
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 5e7 }); const sh = (...a) => adb('shell', ...a).toString();
const calma = (ms) => new Promise((r) => { setTimeout(r, ms); });
mkdirSync('android/telas', { recursive: true });
const foto = (n) => writeFileSync(`android/telas/${n}.png`, adb('exec-out', 'screencap', '-p'));
async function ate(que, f, ms = 60000) { const fim = Date.now() + ms; for (;;) { let r; try { r = await f(); } catch { r = null; } if (r) return r; if (Date.now() > fim) { foto('erro'); try { console.log('Na tela:', await js('document.getElementById("perro")?.textContent+" / "+document.body.innerText.slice(0,300)')); } catch { console.log('página sem resposta'); } throw new Error(`Não aconteceu: ${que}`); } await calma(400); } }

let ws; let n = 0; const espera = new Map();
const naFrente = () => new RegExp(`mCurrentFocus=.*${APP.replaceAll('.', '\\.')}/`).test(sh('dumpsys', 'window'));
async function ligar() {
  // A tela de bloqueio do emulador pode aparecer a qualquer momento no começo: destranca até o aplicativo ficar na frente.
  await ate('aplicativo na frente', async () => {
    sh('am', 'start', '-W', '-n', `${APP}/app.central.cidade.MainActivity`); await calma(2500); if (naFrente()) return true;
    foto('0-destrancar'); sh('input', 'keyevent', 'KEYCODE_WAKEUP'); sh('wm', 'dismiss-keyguard'); await calma(2000); sh('input', 'text', PIN); sh('input', 'keyevent', '66'); await calma(3000); return false;
  }, 120000);
  await ate('página do aplicativo', async () => {
    const pid = sh('pidof', APP).trim(); adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
    const [p] = (await (await fetch('http://127.0.0.1:9222/json')).json()).filter((x) => x.type === 'page'); if (!p) return false;
    ws = new WebSocket(p.webSocketDebuggerUrl, { perMessageDeflate: false }); await new Promise((ok, erro) => { ws.on('open', ok); ws.on('error', erro); });
    ws.on('message', (t) => { const m = JSON.parse(t); if (m.id) { espera.get(m.id)?.(m); espera.delete(m.id); } }); return true;
  });
  await ate('porta', () => js('!!document.querySelector("#p-criar,#p-abrir")'));
}
async function js(expression) {
  const id = ++n; const m = await new Promise((ok, erro) => { const t = setTimeout(() => erro(new Error('sem resposta')), 20000); espera.set(id, (x) => { clearTimeout(t); ok(x); }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture: true } })); });
  if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'erro na página'); return m.result.result.value;
}
const toque = (s) => js(`document.querySelector(${JSON.stringify(s)}).click()`);
const escreve = (s, v) => js(`(()=>{const e=document.querySelector(${JSON.stringify(s)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event("input",{bubbles:true}))})()`);
const secreta = () => sh('dumpsys', 'window', 'windows').split('Window #').some((w) => w.includes(`${APP}/`) && /fl=[^\n]*SECURE/.test(w));
const pedindo = () => /BiometricPrompt|AuthContainerView|ConfirmDeviceCredential|ConfirmLock/i.test(sh('dumpsys', 'window', 'windows'));
async function pin(nome) { // o campo demora a aceitar o teclado: digita de novo se o pedido continuar na tela
  await ate('pedido do bloqueio de tela', pedindo); await calma(2500); foto(nome);
  for (let i = 0; i < 4 && pedindo(); i++) { sh('input', 'text', PIN); sh('input', 'keyevent', '66'); await calma(4000); }
}
const aberta = () => ate('Central aberta', () => js('document.getElementById("porta").hidden'));

sh('locksettings', 'set-pin', PIN); sh('svc', 'power', 'stayon', 'true');
adb('install', '-r', DEPURAR); await ligar(); foto('1-porta');
await toque('#p-ver'); await calma(5000); foto('2-apresentacao'); sh('input', 'keyevent', '4'); await ate('Voltar fecha a apresentação', () => js('!document.getElementById("ap").open'));
await toque('#p-criar'); await ate('oferta da digital', () => js('!!document.getElementById("p-d")')); await toque('#p-d'); await pin('3-digital'); await aberta();
await escreve('#c-n', 'Ana'); await toque('#fc .b');
await toque('#lembrete .b'); await pin('3-palavras'); await ate('tela protegida', secreta); const palavras = await js('[...document.querySelectorAll("#pal li")].map(l=>l.lastChild.textContent.trim())'); assert.equal(palavras.length, 12);
await toque('#p-ok'); const quais = await js('[...document.querySelectorAll("#p-f input")].map(i=>+i.id.slice(1))'); for (const i of quais) await escreve(`#q${i}`, palavras[i]); await toque('#p-f .b'); await aberta(); await ate('print liberado', () => !secreta()); assert.ok(await js('document.getElementById("lembrete").hidden'));
assert.equal(await js('JSON.parse(localStorage.getItem("central:tranca:v1")).modo'), 'aparelho');
const guardado = await js('JSON.stringify({...localStorage})'); assert.ok(!palavras.every((p) => guardado.includes(p)));
await toque('#novo [data-novo=projetos]'); await escreve('#e-projeto', 'Horta'); await toque('#fe .b'); await calma(5000); foto('4-hoje'); assert.ok(await js('innerHeight>screen.height*.75'), 'a página volta ao tamanho certo depois do teclado');
await ate('gravar nos servidores de verdade', () => js('/^Em dia/.test(document.getElementById("when").textContent)'), 90000);
await toque('#aj'); await toque('#j-teste'); await ate('teste dos servidores', () => js('document.querySelectorAll("#srv li").length===6&&!/testando/.test(document.getElementById("srv").textContent)'), 60000); console.log('Servidores:', await js('[...document.querySelectorAll("#srv li")].map(l=>l.textContent).join(" | ")'));
await toque('#j-copia'); // O botão muda de lugar quando o teclado sobe: procura de novo a cada toque.
const salvar = () => { sh('uiautomator', 'dump', '/sdcard/tela.xml'); const m = sh('cat', '/sdcard/tela.xml').match(/<node[^>]*text="(?:SAVE|Save)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); return m && m.slice(1).map(Number); };
await ate('janela de salvar', salvar); await calma(2500);
await ate('salvar a cópia', async () => { const b = salvar(); if (!b) return true; sh('input', 'tap', String((b[0] + b[2]) / 2), String((b[1] + b[3]) / 2)); await calma(2500); return false; }); await ate('aviso da cópia', () => js('/Cópia baixada/.test(document.getElementById("toast").textContent)'));
const nome = sh('find', '/sdcard/', '-name', 'central-*.txt').trim().split('\n')[0]; const copia = sh('cat', nome); assert.equal(JSON.parse(copia).tipo, 'central'); assert.ok(!copia.includes('Horta'));
await js('document.querySelectorAll("dialog[open]").forEach(d=>d.close());location.hash="#projetos"'); await calma(800); foto('5-cidade');
sh('input', 'keyevent', '4'); await ate('Voltar leva para Hoje', () => js('location.hash==="#hoje"')); sh('input', 'keyevent', '4'); await ate('Voltar sai do aplicativo', () => !naFrente());

ws.close(); sh('am', 'force-stop', APP); await ligar(); await calma(4000); foto('6-trancada'); await toque('#p-abrir'); await pin('7-abrir'); await aberta(); await ate('projeto guardado', () => js('/Horta/.test(document.getElementById("ruas").textContent)'));
await toque('#aj'); await toque('#j-sair'); await toque('#j-sim'); await ate('saiu', () => js('!!document.getElementById("p-criar")&&localStorage.length===0'));
ws.close(); sh('am', 'force-stop', APP); await ligar(); assert.ok(await js('!!document.getElementById("p-criar")'), 'continua fora depois de reabrir');
ws.close(); adb('install', '-r', FINAL); sh('am', 'start', '-W', '-n', `${APP}/app.central.cidade.MainActivity`); await calma(6000); foto('8-final'); assert.ok(sh('pidof', APP).trim()); assert.doesNotMatch(sh('dumpsys', 'package', APP), /flags=\[[^\]]*DEBUGGABLE/, 'a versão final não pode ser espiada');
console.log('aplicativo: tudo certo'); process.exit(0);
