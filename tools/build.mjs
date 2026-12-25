/* Gera app.js e sw.js e troca o número da versão nos endereços do index.html. */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

await build({ entryPoints: ['src/app.js'], bundle: true, format: 'iife', minify: true, target: 'es2022', legalComments: 'inline', charset: 'utf8', outfile: 'app.js' });
const v = createHash('sha256').update(readFileSync('app.js')).update(readFileSync('estilo.css')).update(readFileSync('src/sw.js')).digest('hex').slice(0, 10);
writeFileSync('index.html', readFileSync('index.html', 'utf8').replace(/(estilo\.css|app\.js)\?v=\w+/g, `$1?v=${v}`));
writeFileSync('sw.js', readFileSync('src/sw.js', 'utf8').replaceAll('VERSAO', v));
console.log('Versão', v);
