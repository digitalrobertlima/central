import assert from 'node:assert/strict';
import * as N from '../src/nucleo.js';
import * as O from '../src/ordem.js';
import { resumoIA, TETO } from '../src/resumo.js';

const p = N.novasPalavras(); const sk = N.chaveDasPalavras(p); const pub = N.getPublicKey(sk);
assert.equal(p.split(' ').length, 12); assert.ok(N.palavrasValidas(p)); assert.ok(N.palavrasValidas(`  ${p.toUpperCase()} `));
assert.ok(!N.palavrasValidas(p.split(' ').slice(0, 11).join(' '))); assert.deepEqual(N.palavrasEstranhas('abacate zzzz'), ['zzzz']);
assert.ok(!N.palavrasValidas('abandon '.repeat(11) + 'about'), 'palavras de carteira em inglês não entram');

// Junção: a ordem não importa e repetir não muda nada
const t = Date.now(); const a = {}; const b = {};
N.mudar(a, 'tarefas', 'x', { tarefa: 'Um', situacao: 'A fazer' }, t); N.juntar(b, structuredClone(a));
N.mudar(a, 'tarefas', 'x', { feito: '2026-01-01' }, t + 5); N.mudar(b, 'tarefas', 'x', { tarefa: 'Dois' }, t + 9);
const ab = structuredClone(a); N.juntar(ab, b); const ba = structuredClone(b); N.juntar(ba, a);
assert.deepEqual(N.listar(ab, 'tarefas'), N.listar(ba, 'tarefas')); assert.equal(N.listar(ab, 'tarefas')[0].tarefa, 'Dois'); assert.equal(N.listar(ab, 'tarefas')[0].feito, '2026-01-01');
assert.equal(N.juntar(ab, ba), 0);
const e1 = {}; const e2 = {}; const x = { 'ideias/i': { texto: ['a', t] } }; const y = { 'ideias/i': { texto: ['b', t] } };
N.juntar(e1, x); N.juntar(e1, y); N.juntar(e2, y); N.juntar(e2, x); assert.deepEqual(e1, e2, 'empate decide igual');
// Apagar e voltar
N.mudar(ab, 'tarefas', 'x', { _x: true }); assert.equal(N.listar(ab, 'tarefas').length, 0); N.mudar(ab, 'tarefas', 'x', { _x: false }); assert.equal(N.listar(ab, 'tarefas').length, 1);
// O que não pode entrar
const z = {}; N.juntar(z, { 'senhas/a': { x: ['1', t] }, 'tarefas/../a': { tarefa: ['1', t] }, 'tarefas/a': { onclick: ['1', t], tarefa: [{ a: 1 }, t], proximo: ['futuro', t + 9e8] }, '__proto__/a': { a: ['1', t] } }); assert.deepEqual(z, {});
assert.throws(() => N.mudar({}, 'tarefas', 'A B', { tarefa: '1' })); assert.throws(() => N.mudar({}, 'tarefas', 'a', { outro: '1' }));

// Gavetas: ida e volta, e nada legível
const n = await N.nomes(sk); assert.equal(new Set(n).size, N.GAVETAS);
const doc = N.docGaveta(sk, n[0], ab, 1000); assert.ok(N.verifyEvent(doc)); assert.deepEqual(N.abrirGaveta(doc, sk), ab); assert.ok(!JSON.stringify(doc).includes('Dois'));
const outra = N.chaveDasPalavras(N.novasPalavras()); assert.equal(N.abrirGaveta(doc, outra), null);
assert.ok(N.falta(ab, {})); assert.ok(!N.falta(ab, ab)); assert.throws(() => N.docGaveta(sk, n[0], { 'ideias/a': { texto: ['x'.repeat(61000), t] } }, 1));

// Envelope: só com o código público dá para fechar, e só as palavras abrem
const env = N.fecharEnvelope(pub, [{ coll: 'paravoce', id: 'a', campos: { titulo: 'Olá ção' } }]);
assert.equal(N.abrirEnvelope(env, sk)['paravoce/a'].titulo[0], 'Olá ção'); assert.equal(N.abrirEnvelope(env, outra), null); assert.equal(N.abrirEnvelope({ de: 'x', d: 'y' }, sk), null); assert.ok(!JSON.stringify(env).includes(pub));

// Resumo para IA: curto mesmo com a Central lotada, e a mais urgente primeiro
const longo = 'palavra comprida '.repeat(40); const cheia = resumoIA({ hoje: '2030-05-04', tarefas: Array.from({ length: 900 }, () => ({ nome: longo, prazo: '2030-05-01', proximo: longo })), guias: Array.from({ length: 90 }, () => ({ titulo: longo, feitos: 1, total: 9, agora: longo })), projetos: Array.from({ length: 300 }, () => ({ nome: longo, situacao: longo, proximo: longo })) });
assert.ok(cheia.length <= TETO, String(cheia.length)); assert.match(cheia, /E mais 89\d/); assert.match(cheia, /Atrasada, era para: 01\/05\/2030/);
assert.match(resumoIA({ hoje: '2030-05-04', tarefas: [], guias: [], projetos: [] }), /Ainda não anotei nada/);

// Ordem: nível, depois a ordem da pessoa. Em Hoje, o que venceu vem na frente e o adiado não aparece
const it = (id, pri, mais) => ({ coll: 'tarefas', id, name: id, pri, sit: 'A fazer', ...mais }); const LT = [it('c', '2. Esta semana', { ordem: 1 }), it('a', '1. Urgente', { ordem: 2 }), it('b', '1. Urgente', { ordem: 1 }), it('d', '3. Janeiro', { due: '2030-01-01' }), it('e', '1. Urgente', { volta: '2030-02-02' }), it('f', '1. Urgente', { sit: 'Em espera' }), it('g', '')];
assert.deepEqual([...LT].sort(O.comparar).map((i) => i.id), ['b', 'a', 'e', 'f', 'c', 'd', 'g']); assert.deepEqual(O.paraHoje(LT, '2030-01-01', () => true).map((i) => i.id), ['d', 'b', 'a', 'c']); assert.ok(O.paraHoje(LT, '2030-02-02', () => true).some((i) => i.id === 'e'));
assert.deepEqual(O.arrumacao({ 1: ['tarefas/b', 'tarefas/c', 'tarefas/a'], 2: [] }, LT), [['tarefas/c', { prioridade: '1. Urgente', ordem: 2 }], ['tarefas/a', { ordem: 3 }]]);
console.log('núcleo: tudo certo');
