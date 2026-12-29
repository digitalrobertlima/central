/* Ensina a usar a Central de dois jeitos:
   apresentar(): quatro cenas desenhadas, para quem nunca viu. Dá para mexer nelas.
   guiar(): acende uma parte de cada vez da tela de verdade e explica o que ela faz. */
const $ = (i) => document.getElementById(i);
const parado = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- Apresentação: um dia na cidade, da manhã à noite ---------- */
const CENAS = [
  { h: 'manha', t: 'Cada projeto é uma casa', x: 'Aqui a sua vida fica numa cidade só sua. Um projeto novo é uma casa nova.' },
  { h: 'dia', t: 'A casa conta como vai o projeto', x: 'Toque na casa e veja como ela muda.' },
  { h: 'tarde', t: 'Um passo por vez', x: 'Toque nos círculos. Cada passo feito vira uma bandeirinha, e a Central lembra onde você parou.' },
  { h: 'noite', t: 'Só você tem a chave', x: 'Doze palavras abrem a sua Central em qualquer aparelho. Não precisa de conta nem de cadastro. Você entra com a digital e anota as palavras no papel depois. Sem elas, trocar de celular é perder tudo.' },
];
const ESTADOS = [['Precisa de você', 'A bandeira na casa chama você'], ['Em andamento', 'Andaime: está em obra'], ['No ar', 'Pronta e aberta'], ['Parado', 'De portas fechadas, para depois']];
const CORES = ['#b93f26', '#ffc93c', '#1c5fa8', '#7a2f5c'];
const RUA = [['Em andamento', 'a'], ['No ar', 'b'], ['Precisa de você', 'c'], ['Em teste', 'a'], ['No ar', 'c']];
const VISTO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const bandeira = (x, y, c, k = 1) => `<path class="sobe" d="M${x - 9 * k} ${y}h${18 * k}v${25 * k}l${-9 * k}-${8 * k}-${9 * k} ${8 * k}z" fill="${c}"/>`;
const ceu = (h) => `<svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
${h === 'noite' ? [[40, 60], [90, 130], [140, 40], [270, 50], [330, 120], [372, 40], [20, 170], [300, 180], [110, 200]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${1 + (i % 3) * 0.6}" fill="#fff"/>`).join('')
    + '<circle cx="200" cy="152" r="54" fill="var(--orb)"/><path d="M200 124a15 15 0 0 1 8 27.700l6 26.300h-28l6-26.300a15 15 0 0 1 8-27.700z" fill="#16294f"/>'
    : `<circle cx="${h === 'manha' ? 90 : 310}" cy="${h === 'tarde' ? 210 : h === 'dia' ? 80 : 150}" r="${h === 'tarde' ? 42 : 30}" fill="var(--orb)"/>${h === 'tarde' ? '' : '<g fill="#fff" opacity=".8"><path d="M210 128q4-16 20-13 8-15 24-6 14-4 17 9 13 1 12 10h-73z"/><path d="M36 78q3-10 14-8 7-10 17-4 10-2 12 6 9 1 8 6h-51z"/></g>'}`}
<path d="M-250 280C-160 210-110 216-60 250s80-58 136-56 62 52 110 40 60-44 112-36 60 46 110 34 160-30 260 40v250h-930z" fill="var(--m1)"/>
<path d="M-250 300Q-90 240 10 280t130-30q50-20 100 16t130-16 280 30v260h-900z" fill="var(--m2)"/>
<path d="M-250 326Q-60 272 60 298t170-18 180 14 240 0v260h-900z" fill="var(--m3)"/>
<path d="M-250 362Q-60 324 90 330t222 4 340 60v100h-900z" fill="var(--hill)"/></svg>${h === 'tarde' ? '<svg class="cordao" viewBox="0 0 400 150" aria-hidden="true"><path d="M-10 22Q200 102 410 14" fill="none" stroke="var(--on)" stroke-width="1.800"/><g id="ap-varal"></g></svg>' : ''}`;

export function apresentar({ casa, ultimo, fim }) {
  const d = $('ap'); let n = 0; let estado = 0; let feitos = 0;
  const arte = [
    () => `<div class="fila">${RUA.map(([s, k], i) => `<div style="--i:${i}">${casa(s, k)}</div>`).join('')}</div>`,
    () => `<button class="grande" id="ap-casa" aria-describedby="ap-placa">${casa(ESTADOS[estado][0], 'a')}</button><p class="placa" id="ap-placa" aria-live="polite"><b>${ESTADOS[estado][0]}</b>${ESTADOS[estado][1]}</p>`,
    () => `<ul class="passos">${['Comprar a tinta', 'Lixar a parede', 'Pintar a sala'].map((p, i) => `<li><button data-i="${i}" aria-pressed="false"><i>${i + 1}</i>${p}</button></li>`).join('')}</ul>`,
    () => `<div class="fila">${RUA.map(([, k], i) => `<div style="--i:${i}">${casa(i % 2 ? 'No ar' : 'Precisa de você', k)}</div>`).join('')}</div>`,
  ];
  const desenha = () => {
    const c = CENAS[n]; d.dataset.h = c.h; feitos = 0;
    d.innerHTML = `<div class="ceu">${ceu(c.h)}${arte[n]()}</div><div class="txt"><div class="conta" role="img" aria-label="Parte ${n + 1} de ${CENAS.length}">${CENAS.map((_, i) => `<i class="${i <= n ? 'on' : ''}" style="--c:${CORES[i]}"></i>`).join('')}</div>
<h2 id="ap-t" tabindex="-1">${c.t}</h2><p>${c.x}</p><div class="btns"><button class="b" id="ap-vai">${n < CENAS.length - 1 ? 'Próximo' : ultimo}</button>${n ? '<button class="b lt" id="ap-volta">Voltar</button>' : ''}${n < CENAS.length - 1 ? '<button class="lk" id="ap-pula">Pular</button>' : '<button class="lk" id="ap-pula">Fechar</button>'}</div></div>`;
    $('ap-vai').onclick = () => { if (n < CENAS.length - 1) { n++; desenha(); } else { d.close(); fim(); } };
    if ($('ap-volta')) $('ap-volta').onclick = () => { n--; desenha(); };
    $('ap-pula').onclick = () => d.close();
    if ($('ap-casa')) $('ap-casa').onclick = () => { estado = (estado + 1) % ESTADOS.length; $('ap-casa').innerHTML = casa(ESTADOS[estado][0], 'a'); $('ap-placa').innerHTML = `<b>${ESTADOS[estado][0]}</b>${ESTADOS[estado][1]}`; };
    d.querySelectorAll('.passos button').forEach((b) => { b.onclick = () => {
      if (b.classList.contains('ok')) return;
      b.classList.add('ok'); b.setAttribute('aria-pressed', 'true'); b.firstElementChild.innerHTML = VISTO;
      const t = [0.3, 0.5, 0.7][feitos]; const y = (1 - t) ** 2 * 22 + 2 * t * (1 - t) * 102 + t * t * 14;
      $('ap-varal').insertAdjacentHTML('beforeend', bandeira(t * 420 - 10, y, CORES[feitos], 1.5)); feitos++;
    }; });
    $('ap-t').focus({ preventScroll: true });
  };
  desenha(); if (!d.open) d.showModal();
}

/* ---------- Como usar: a própria tela explica ---------- */
export const PARADAS = [
  { v: 'hoje', s: '#cena .lugar', t: 'O alto do morro', x: 'Ficam aqui os três projetos mais importantes. Toque em um para ver como ele está.' },
  { v: 'hoje', s: '#varal', t: 'Bandeirinhas', x: 'Cada tarefa ou passo que você termina vira uma bandeirinha.' },
  { v: 'hoje', s: '#passo', t: 'Comece por aqui', x: 'É a primeira da fila. Fez? Toque em Já fiz. Não é hora dela? Toque em Mudar para adiar, editar ou excluir.' },
  { v: 'hoje', s: '#fila', t: 'O que vem depois', x: 'As próximas, já numeradas. Primeiro o que venceu ou vence hoje, depois a ordem que você escolheu.' },
  { v: 'hoje', s: '#rapida-hoje', t: 'Lembrou de algo?', x: 'Escreva e toque em Anotar. Entra em Esta semana, e depois você muda.' },
  { v: 'hoje', s: '#continuar .cont', t: 'Onde você parou', x: 'O passo a passo que está no meio. Toque para continuar do ponto certo.' },
  { v: 'hoje', s: 'nav', t: 'As outras telas', x: 'Troque de tela por aqui. Cada uma tem um botão ? no alto, que explica como usar.' },
  { v: 'hoje', s: '#pe', t: 'Ajustes e cópia', x: 'Aqui você muda o seu nome, escolhe os três do morro, recupera o que excluiu e baixa uma cópia trancada de tudo.' },
  { v: 'guia', s: '#trilha', t: 'A trilha', x: 'Verde é passo feito. O contorno amarelo mostra onde você está. Toque em um número para ver aquele passo.' },
  { v: 'guia', s: '#gpasso', t: 'Só o passo de agora', x: 'Leia, faça e toque em Feito, próximo. Pode sair no meio: ele guarda o lugar.' },
  { v: 'projetos', s: '.rua', t: 'As ruas', x: 'As casas ficam separadas pela situação: as que esperam você, as que estão em obra e as prontas.' },
  { v: 'projetos', s: '.casa', t: 'Uma casa, um projeto', x: 'Toque para ver as tarefas dela, trocar a situação, editar ou excluir.' },
  { v: 'projetos', s: '#projetos [data-novo]', t: 'Construir mais uma', x: 'Dê um nome ao projeto e a casa aparece na rua.' },
  { v: 'tarefas', s: '#tasks .nv', t: 'Do mais importante ao menos', x: 'São quatro partes: Fazer agora, Esta semana, Este mês e Quando der. O número mostra a ordem.' },
  { v: 'tarefas', s: '#tasks .ck', t: 'Marcar como feito', x: 'Toque no círculo quando terminar. Errou? Dá para desfazer na hora.' },
  { v: 'tarefas', s: '#tasks .pt', t: 'Mudar ou excluir', x: 'Toque nos três pontos, ou no nome da tarefa. Ali você edita, exclui, adia e muda a prioridade.' },
  { v: 'tarefas', s: '#b-organizar', t: 'Está bagunçado?', x: 'Organizar mostra uma tarefa por vez, e você só escolhe quando quer fazer.' },
  { v: 'tarefas', s: '#b-ordem', t: 'A sua ordem', x: 'Toque em Ordem e arraste as tarefas para cima e para baixo, ou de uma parte para outra.' },
  { v: 'tarefas', s: '.abas', t: 'Lista, passo a passo e plano', x: 'Passo a passo é para o que tem várias etapas. Plano é o caminho mais longo, dividido em fases.' },
  { v: 'cofre', s: '#abrir', t: 'Seu cofre', x: 'As senhas e os arquivos ficam em outro endereço, separado desta página.' },
  { v: 'cofre', s: '#nova', t: 'O mapa', x: 'Anote onde guardou cada coisa importante, como “pasta azul”. Só o lugar, nunca a senha.' },
  { v: 'ideias', s: '#idea', t: 'Solte a ideia', x: 'Escreva ou dite pelo microfone do teclado, e toque em Guardar ideia. Depois ela pode virar tarefa.' },
];
let atual = null;
const alvo = (p) => [...document.querySelectorAll(p.s)].find((e) => e.getClientRects().length && e.getBoundingClientRect().width > 0);
/* Passa pelas paradas que existem agora. Na volta completa, troca de tela sozinho. */
export function guiar(telas, { ir, fim }) {
  const d = $('foco'); const L = PARADAS.filter((p) => telas.includes(p.v)); const inteiro = telas.length > 1; let i = -1; let el = null; const vistas = new Set();
  d.innerHTML = '<div class="furo"></div><div class="balao"><h2 id="fo-t" tabindex="-1"></h2><p id="fo-x"></p><div class="btns"><button class="b" id="fo-vai"></button><button class="b lt" id="fo-volta">Voltar</button><button class="lk" id="fo-sai">Sair</button></div></div>';
  const acha = async (de, passo) => { for (let k = de; k >= 0 && k < L.length; k += passo) { if (inteiro) await ir(L[k].v); if (alvo(L[k])) return k; } return -1; };
  const lugar = () => {
    if (!el || !d.open) return; const r = el.getBoundingClientRect(); const b = d.querySelector('.balao'); const f = d.querySelector('.furo'); const m = 8;
    const topo = Math.max(6, r.top - m); const h = Math.min(r.bottom + m, innerHeight - 6) - topo; const hb = b.offsetHeight + 16;
    const cabe = innerHeight - topo - h >= hb; const alto = cabe || topo >= hb ? h : Math.max(90, innerHeight - topo - hb - 6);
    const x = Math.max(6, r.left - m); f.style.cssText = `left:${x}px;top:${topo}px;width:${Math.min(r.right + m, innerWidth - 6) - x}px;height:${alto}px`;
    b.style.top = `${cabe || topo < hb ? Math.min(topo + alto + 14, innerHeight - hb) : topo - hb + 2}px`;
    b.style.left = `${Math.max(12, Math.min(r.left + r.width / 2 - b.offsetWidth / 2, innerWidth - b.offsetWidth - 12))}px`;
  };
  const vai = async (de, passo) => {
    const k = await acha(de, passo); if (!d.open) return; if (k < 0) { if (passo > 0) d.close(); return; }
    i = k; const p = L[k]; vistas.add(p.v); el = alvo(p); if (!inteiro) await ir(p.v);
    if (p.s !== 'nav') { const r = el.getBoundingClientRect(); scrollTo({ top: scrollY + r.top - Math.max(70, (innerHeight - r.height) / 3 - 40), behavior: 'instant' }); }
    const mais = L.slice(k + 1).some((q) => (inteiro && q.v !== p.v) || alvo(q)); const menos = L.slice(0, k).some((q) => (inteiro && q.v !== p.v) || alvo(q));
    $('fo-t').textContent = p.t; $('fo-x').textContent = p.x; $('fo-vai').textContent = mais ? 'Próximo' : 'Entendi'; $('fo-volta').hidden = !menos; $('fo-sai').hidden = !mais;
    $('fo-vai').onclick = () => (mais ? vai(i + 1, 1) : d.close()); $('fo-volta').onclick = () => vai(i - 1, -1);
    lugar(); $('fo-t').focus({ preventScroll: true });
  };
  $('fo-sai').onclick = () => d.close();
  atual?.abort(); atual = new AbortController(); const o = { signal: atual.signal };
  addEventListener('resize', lugar, o); addEventListener('scroll', lugar, { ...o, passive: true });
  d.classList.toggle('calmo', parado());
  d.addEventListener('close', () => { atual.abort(); d.replaceChildren(); fim([...vistas]); }, { ...o, once: true });
  d.showModal(); return vai(0, 1);
}
