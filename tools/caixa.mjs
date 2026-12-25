/* Põe itens na Central sem conhecer as 12 palavras.
   Uso: node tools/caixa.mjs CODIGO itens.json
   itens.json: [{ "coll": "paravoce", "id": "exemplo", "campos": { "titulo": "Aprovar o site", "url": "https://..." } }]
   Mantenha o itens.json fora deste repositório: ele está aberto. Só o envelope trancado vai para o GitHub, no ramo "caixa". */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fecharEnvelope } from '../src/nucleo.js';

const [codigo, arquivo] = process.argv.slice(2);
if (!/^[0-9a-f]{64}$/.test(codigo || '') || !arquivo) { console.error('Uso: node tools/caixa.mjs CODIGO itens.json'); process.exit(1); }
const ops = JSON.parse(readFileSync(arquivo, 'utf8'));
if (/-----BEGIN|\b(gh[pousr]_\w{20,}|github_pat_\w{20,}|APP_USR-[\w-]{20,}|[xyz]prv\w{50,}|nsec1\w{50,})/.test(JSON.stringify(ops))) { console.error('Há algo que parece chave ou token. Nada foi enviado.'); process.exit(1); }
for (const { campos } of ops) for (const c of ['url', 'link']) if (campos[c] && !/^https:\/\//.test(campos[c])) throw new Error(`Link sem https: ${campos[c]}`);
const novos = []; for (let i = 0; i < ops.length; i += 25) novos.push(fecharEnvelope(codigo, ops.slice(i, i + 25)));

const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const aqui = new URL('..', import.meta.url).pathname; const url = git(aqui, 'remote', 'get-url', 'origin');
for (let vez = 1; ; vez++) {
  const dir = mkdtempSync(join(tmpdir(), 'caixa-'));
  try {
    git(dir, 'init', '-q', '-b', 'caixa'); git(dir, 'remote', 'add', 'origin', url);
    for (const c of ['user.name', 'user.email']) git(dir, 'config', c, git(aqui, 'config', c));
    if (git(dir, 'ls-remote', '--heads', 'origin', 'caixa')) { git(dir, 'fetch', '-q', '--depth', '1', 'origin', 'caixa'); git(dir, 'reset', '-q', '--hard', 'FETCH_HEAD'); }
    const f = join(dir, 'caixa.json'); const x = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { v: 1, envelopes: [] };
    x.envelopes = [...x.envelopes, ...novos].slice(-400);
    writeFileSync(f, `${JSON.stringify(x, null, 1)}\n`); git(dir, 'add', 'caixa.json'); git(dir, 'commit', '-q', '-m', 'Envelope trancado'); git(dir, 'push', '-q', 'origin', 'caixa');
    console.log(`${ops.length} itens em ${novos.length} envelopes. A Central mostra em até 5 minutos.`); break;
  } catch (e) { if (vez >= 4) throw e; } finally { rmSync(dir, { recursive: true, force: true }); }
}
