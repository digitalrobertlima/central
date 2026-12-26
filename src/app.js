/* Central: as telas. Tudo o que é pessoal chega trancado e só abre depois da digital, da senha ou das 12 palavras.
   Fonte de app.js. Para gerar de novo: npm run build */
import * as N from './nucleo.js';
import * as T from './tranca.js';
import { publicar, buscar } from './rede.js';
import { apresentar, guiar } from './passeio.js';
import * as P from './aparelho.js';
import { resumoIA, TETO } from './resumo.js';
import { RELAYS, RESERVAS, CAIXA } from './config.js';

const VERSAO = '1.4.0', TRANCA = 'central:tranca:v1', DADOS = 'central:dados:v1';
const $=i=>document.getElementById(i);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const SIT=["Precisa de você","Em andamento","Em teste","No ar","Parado"],RUA=["Esperam você","Em obra","Em teste","Prontas e no ar","De portas fechadas"];
const PRI=["1. Urgente","2. Esta semana","3. Este mês","4. Sem pressa"],FAZ=["A fazer","Em andamento","Em espera"];
const rank=s=>{const i=SIT.findIndex(x=>norm(x)===norm(s));return i<0?4:i};
const br=d=>d?d.slice(8,10)+"/"+d.slice(5,7):"";
const ymd=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"),today=()=>ymd(new Date());
const https=u=>/^https:\/\/[^\s"'<>]+$/.test(u||"")?u:"";
const nomeCurto=n=>norm(n).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,90)||"x";
const uid=()=>Date.now().toString(36)+[...crypto.getRandomValues(new Uint8Array(5))].map(n=>(n%36).toString(36)).join("");
const ler=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
const gravar=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};

/* ---------- Estado, só na memória enquanto a Central está aberta ---------- */
let sk=null,pub="",local=null,A=null,who="Todas",skip=0,estado={quando:0,ok:null};
const vazio=()=>({itens:{},completa:0,vistas:[],diario:[],relogio:0});
const pega=c=>N.listar(A?A.itens:{},c);
const ajuste=n=>{const x=pega("ajustes").find(x=>x.id===n);return x?String(x.valor):""};
const lk=(u,t)=>https(u)?{u:https(u),t:t||"Abrir"}:null;
const projects=()=>pega("projetos").map(r=>({id:r.id,name:r.projeto,sit:r.situacao||"",next:r.proximo,now:r.agora,who:r.quem,link:lk(r.link,r.botao),last:r.mudou,pri:r.prioridade||"",grupo:r.grupo||"",din:r.dinheiro||0,why:r.porque,proj:true})).filter(p=>p.name).sort((a,b)=>a.pri.localeCompare(b.pri)||a.name.localeCompare(b.name));
const tasks=()=>pega("tarefas").map(r=>({coll:"tarefas",id:r.id,name:r.tarefa,pri:r.prioridade||"",next:r.proximo||"",link:lk(r.link,r.botao),who:r.quem||"",due:r.prazo||"",sit:r.situacao||"",grupo:r.grupo||"",din:r.dinheiro||0,why:r.porque,feito:r.feito})).filter(t=>t.name).sort((a,b)=>a.pri.localeCompare(b.pri)||(a.due||"9").localeCompare(b.due||"9")||a.name.localeCompare(b.name));
const steps=()=>pega("roadmap").map(r=>({coll:"roadmap",id:r.id,fase:r.fase||"",name:r.tarefa,goal:r.meta,sit:r.situacao||"",who:r.quem||"",due:r.prazo||"",link:lk(r.link,r.botao),ordem:r.ordem??999,feito:r.feito})).filter(t=>t.name).sort((a,b)=>a.fase.localeCompare(b.fase,"pt",{numeric:true})||a.ordem-b.ordem);
const done=t=>!!t.feito;
// Os três do alto do morro: os escolhidos ou, sem escolha, os três primeiros projetos.
const lugares=()=>{const v=ajuste("vital");return v?v.split("|"):projects().filter(p=>!p.grupo).slice(0,3).map(p=>p.name)};

/* ---------- Guardar: primeiro neste aparelho, depois nos servidores ---------- */
let fila=Promise.resolve();
function salvar(){const c=local,t=JSON.stringify(A);return fila=fila.then(async()=>{if(!gravar(DADOS,await T.trancar(c,t)))toast("Este aparelho está sem espaço para guardar.")})}
function muda(coll,id,campos,diario){
  N.mudar(A.itens,coll,id,campos);if(diario)A.diario=[...A.diario,diario].slice(-200);
  salvar();tudo();sincronizarLogo();
}
let relogioSync=0,rodando=null,denovo=false;
function sincronizarLogo(ms=900){clearTimeout(relogioSync);relogioSync=setTimeout(sincronizar,ms)}
// No navegador, a caixa deste site. No aplicativo, que serve a qualquer pessoa, só a caixa que ela tiver escolhido.
const caixa=()=>https(ajuste("caixa"))||(P.APP?"":CAIXA);
async function lerCaixa(){
  const u=caixa();if(!u)return 0;
  const r=await fetch(u,{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});if(r.status===404)return 0;if(!r.ok)throw new Error("caixa");
  const x=await r.json(),L=Array.isArray(x.envelopes)?x.envelopes:[],vi=new Set(A.vistas);let n=0;
  for(const e of L){if(!e||typeof e.de!=="string"||typeof e.d!=="string"||vi.has(e.de))continue;const it=N.abrirEnvelope(e,sk);if(it)n+=N.juntar(A.itens,it)}
  A.vistas=L.map(e=>e&&e.de).filter(Boolean);return n;
}
function sincronizar(){
  if(!sk)return Promise.resolve();if(rodando){denovo=true;return rodando}
  estado.indo=true;situacao();
  rodando=(async()=>{
    const minha=sk,nomes=await N.nomes(minha);
    const[red,cx]=await Promise.allSettled([buscar(RELAYS,{kind:N.KIND,pub,nomes},{sk:minha}),lerCaixa()]);
    if(sk!==minha)return;
    const r=red.status==="fulfilled"?red.value:{eventos:[],responderam:0},la=Array.from({length:N.GAVETAS},()=>({}));
    for(const e of r.eventos){
      const n=nomes.indexOf((e.tags.find(t=>t[0]==="d")||[])[1]),it=N.abrirGaveta(e,minha);if(n<0||!it)continue;
      A.relogio=Math.max(A.relogio,Math.min(e.created_at,Math.floor(Date.now()/1000)+600));N.juntar(la[n],it);N.juntar(A.itens,it);
    }
    if(digitou&&faltaAnotar()){digitou=false;N.mudar(A.itens,"ajustes","palavras",{valor:"ok"})}
    await salvar();tudo();
    let ok=r.responderam>0;
    if(ok){
      const semana=Date.now()-A.completa>6048e5,g=N.separar(A.itens),vai=g.map((x,n)=>n).filter(n=>Object.keys(g[n]).length&&(semana||N.falta(g[n],la[n])));
      if(vai.length){
        A.relogio=Math.max(A.relogio+1,Math.floor(Date.now()/1000));
        const ev=vai.map(n=>N.docGaveta(minha,nomes[n],g[n],A.relogio)),c=await publicar(RELAYS,ev,{sk:minha});
        ok=ev.every(e=>c.get(e.id)>=Math.min(2,RELAYS.length));if(ok&&semana)A.completa=Date.now();
      }
    }
    if(sk!==minha)return;
    estado={quando:ok?Date.now():estado.quando,ok,n:r.responderam,caixa:cx.status==="fulfilled"};await salvar();
  })().catch(e=>{console.error(e);estado.ok=false;if(/texto demais/.test(e&&e.message))toast(e.message)}).finally(()=>{rodando=null;estado.indo=false;situacao();if(denovo){denovo=false;sincronizarLogo()}});
  return rodando;
}
function situacao(){
  const h=t=>new Date(t).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  $("when").textContent=estado.indo?"Conferindo…":estado.ok?`Em dia às ${h(estado.quando)}`:estado.ok===false?"Guardado neste aparelho. Os servidores não responderam.":"Conferindo…";
  $("reload").disabled=!!estado.indo;
}

const PAL=[["#ffc93c","#e5a51f","#b93f26"],["#5b9fdc","#3f80bd","#fffaf0"],["#f2957c","#d97358","#fffaf0"],["#fffaf0","#e3d8c5","#1c5fa8"],["#b9c3c9","#9aa7af","#6f7f89"]];
function house(sit,name){
  const i=rank(sit),[w,sh,tr]=PAL[i],n=[...name].reduce((a,c)=>a+c.charCodeAt(0),0)%3,shut=i===4,lit=shut?tr:i===1||i===2?"#14283a":tr;
  const win=(x,y)=>`<path d="M${x} ${y+17}v-11a7 7 0 0 1 14 0v11z" fill="${tr}"/>`+(shut?`<path d="M${x+3} ${y+5}h8M${x+3} ${y+9}h8M${x+3} ${y+13}h8" stroke="${w}" stroke-width="1.500"/>`:`<path d="M${x+2.500} ${y+15}v-9a4.500 4.500 0 0 1 9 0v9z" fill="${i===0||i===3?"#fff2c4":"#14283a"}"/><path d="M${x+7} ${y+2}v13" stroke="${tr}" stroke-width="1.500"/>`);
  const top=n===1?26:42,H=100;
  return`<svg viewBox="0 0 110 104" aria-hidden="true">${n===2?`<path d="M78 ${top-22}h11v20h-11z" fill="${sh}"/><path d="M76 ${top-25}h15v5h-15z" fill="#b9482f"/>`:""}
<path d="M16 ${top}h78v${H-top+4}H16z" fill="${w}"/><path d="M76 ${top}h18v${H-top+4}H76z" fill="${sh}"/>
<path d="M6 ${top+3}Q20 ${top-3} 27 ${top-20}H83Q90 ${top-3} 104 ${top+3}z" fill="#cf5a3c"/><path d="M83 ${top-20}Q90 ${top-3} 104 ${top+3}H88L76 ${top-20}z" fill="#a8412a"/>
<path d="M36 ${top-19}l-9 20M48 ${top-19}l-4 20M60 ${top-19}l1 20M71 ${top-19}l6 20" stroke="#a8412a" stroke-width="1.600" fill="none"/><path d="M6 ${top+3}h98v4H6z" fill="#fffaf0"/>
${n===1?win(24,38)+win(48,38)+win(72,38):""}${win(23,n===1?68:62)}${win(73,n===1?68:62)}
<path d="M46 104V${n===1?78:72}a9 9 0 0 1 18 0V104z" fill="${tr}"/><circle cx="60" cy="90" r="1.600" fill="${w}"/>
${i===1?`<path d="M12 104V48M98 104V48M12 62h86M12 84h86M12 84l22-22" stroke="#8a5a2b" stroke-width="2.500" fill="none"/>`:""}${i===0?`<path d="M94 50V22" stroke="#14283a" stroke-width="2"/><path d="M94 22h-0l15 5-15 6z" fill="#b93f26"/>`:""}</svg>`;
}
function keySvg(on){const c=on?"var(--sun)":"none",s=on?"#c98d12":"var(--soft)",d=on?"":'stroke-dasharray="4 4"';return`<svg viewBox="0 0 44 76" aria-hidden="true"><path fill-rule="evenodd" d="M22 3a16 16 0 0 1 5 31.200V62l8 0v6l-8 0v5H17V34.200A16 16 0 0 1 22 3zm0 9a7 7 0 1 0 0 14 7 7 0 0 0 0-14z" fill="${c}" stroke="${s}" stroke-width="2" ${d}/></svg>`}
function scene(){
  const nome=ajuste("nome").split(" ")[0],nomesV=lugares();
  const h=new Date().getHours(),q=h>=5&&h<10?"manha":h>=10&&h<16?"dia":h>=16&&h<19?"tarde":"noite";$("cena").dataset.h=q;
  $("oi").textContent=(h>=5&&h<12?"Bom dia":h>=12&&h<18?"Boa tarde":"Boa noite")+(nome?", "+nome:"");
  $("data").textContent=new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}).replace(/^./,c=>c.toUpperCase());
  const n=Math.min([...tasks(),...steps(),...pega("passos")].filter(done).length,14),P=projects();
  // Uma bandeirinha para cada tarefa concluída.
  const yq=t=>{const a=[-10,118],b=[200,206],c=[410,108],m=(i)=>(1-t)*(1-t)*a[i]+2*t*(1-t)*b[i]+t*t*c[i];return[m(0),m(1)]};
  const flags=Array.from({length:n},(_,i)=>{const[x,y]=yq((i+1.500)/(n+2)),c=["#b93f26","#ffc93c","#1c5fa8","#fffaf0"][i%4];return`<path d="M${(x-8).toFixed(1)} ${y.toFixed(1)}h16v21l-8-7-8 7z" fill="${c}"/>`}).join("");
  const w=(x,y,a=9,b=15)=>`<path d="M${x} ${y+b}v-${b-a/2}a${a/2} ${a/2} 0 0 1 ${a} 0v${b-a/2}z" fill="var(--win)"/>`;
  const roof=(x,y,W,H)=>`<path d="M${x-7} ${y}Q${x+4} ${y-4} ${x+10} ${y-H}H${x+W-10}Q${x+W-4} ${y-4} ${x+W+7} ${y}z" fill="#cf5a3c"/><path d="M${x+W-10} ${y-H}Q${x+W-4} ${y-4} ${x+W+7} ${y}h-15L${x+W-19} ${y-H}z" fill="#a8412a"/>`;
  const box=(x,y,W,H,s)=>`<path d="M${x} ${y}h${W}v${H}h-${W}z" fill="var(--wall)"/><path d="M${x+W-s} ${y}h${s}v${H}h-${s}z" fill="var(--shade)"/>`;
  const tag=(x,y,k)=>{let t=nomesV[k]||"";if(t.length>14)t=t.slice(0,13).trim()+"…";return!t?"":`<rect class="pl" x="${x-t.length*3.900-11}" y="${y}" width="${t.length*7.800+22}" height="28" rx="14"/><text x="${x}" y="${y+18.500}">${esc(t)}</text>`};
  const spot=(k,art)=>{const p=nomesV[k]&&P.find(p=>norm(p.name).includes(norm(nomesV[k])));return`<g class="lugar" ${p?`role="button" tabindex="0" data-open="${esc(p.id)}" aria-label="${esc(p.name+", "+p.sit)}"`:""}>${art}</g>`};
  const torre=(x)=>box(x,232,30,96,9)+`<path d="M${x-4} 232h38v-6H${x-4}z" fill="var(--shade)"/><path d="M${x} 226q2-20 15-26 13 6 15 26z" fill="#cf5a3c"/><path d="M${x+15} 200q13 6 15 26h-9q0-18-6-26z" fill="#a8412a"/><path d="M${x+15} 200v-13M${x+10} 192h10" stroke="var(--sun)" stroke-width="2.500"/>`+w(x+7,244,11,18);
  $("cena").querySelector("svg")?.remove();
  $("cena").insertAdjacentHTML("afterbegin",`<svg viewBox="0 0 400 440" preserveAspectRatio="xMidYMax meet">
${q==="noite"?[[40,130],[90,40],[150,120],[210,30],[262,118],[330,130],[372,70],[120,170],[300,24],[20,60],[240,160],[180,76]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${1+i%3*.6}" fill="#fff"/>`).join(""):""}
<circle cx="322" cy="${q==="tarde"?214:q==="manha"?190:128}" r="${q==="tarde"?40:30}" fill="var(--orb)"/>${q==="noite"?'<circle cx="310" cy="120" r="26" fill="#16294f"/>':`<g fill="#fff" opacity=".75"><path d="M28 168q4-16 20-13 8-15 24-6 14-4 17 9 13 1 12 10H28z"/><path d="M226 110q3-10 14-8 7-10 17-4 10-2 12 6 9 1 8 6h-51z"/></g>`}
<path d="M-250 300C-160 230-110 236-60 270S20 212 76 214s62 52 110 40 60-44 112-36 60 46 110 34 160-30 260 40v250H-250z" fill="var(--m1)"/>
<path d="M-250 320Q-90 260 10 300t130-30q50-20 100 16t130-16 280 30v260H-250z" fill="var(--m2)"/>
<path d="M-250 350Q-60 296 60 322t170-18 180 14 240 0v260H-250z" fill="var(--m3)"/>
<path d="M-250 92Q-110 74-10 118 200 206 410 108 510 70 650 92" fill="none" stroke="var(--on)" stroke-width="1.500"/><g id="varal">${flags}</g>
<path d="M-250 420Q-40 350 90 334 200 312 312 336q130 24 340 80v100H-250z" fill="var(--hill)"/>
<path d="M144 346q-11-34 0-62 11 28 0 62zM260 346q-11-34 0-62 11 28 0 62z" fill="var(--m3)"/>
${spot(1,torre(156)+torre(214)+box(180,262,40,68,0)+`<path d="M176 262q6-4 8-14 8 2 16-12 8 14 16 12 2 10 8 14z" fill="var(--wall)"/><circle cx="200" cy="257" r="5" fill="var(--win)"/><path d="M178 262h44v4h-44z" fill="#cf5a3c"/><path d="M190 330v-30a10 10 0 0 1 20 0v30z" fill="#1c5fa8"/><path d="M200 290v40" stroke="var(--wall)" stroke-width="1.500"/>`+w(183,274,9,14)+w(208,274,9,14)+tag(200,334,1))}
${spot(0,box(40,300,84,48,20)+roof(40,300,84,26)+w(47,309,11,18)+w(103,309,11,18)+`<circle cx="82" cy="326" r="14" fill="#1c5fa8"/><circle cx="82" cy="326" r="8" fill="none" stroke="var(--sun)" stroke-width="2.500"/><path d="M82 315v22M71 326h22" stroke="var(--sun)" stroke-width="2.500"/>`+tag(82,352,0))}
${spot(2,box(278,304,84,46,20)+roof(278,304,84,26)+w(286,314,11,18)+w(341,314,11,18)+`<path d="M308 350v-24a12 12 0 0 1 24 0v24z" fill="#b93f26"/><path d="M320 322v14M313 329h14" stroke="#fffaf0" stroke-width="4"/>`+tag(320,354,2))}
<path d="M-250 440Q-20 392 120 398t280-4 250 40v60H-250z" fill="var(--hill2)"/>
</svg>`);
}

/* ---------- Telas ---------- */
let gid="",gsel="";
const V=["hoje","para-voce","guia","projetos","tarefas","cofre","ideias"];
function route(){const h=location.hash.slice(1),g=h.startsWith("guia-")?h.slice(5):"";gid=g;gsel="";const v=g&&A&&guias().some(x=>x.id===g)?"guia":V.includes(h)&&h!=="guia"?h:"hoje";if(v==="guia")drawGuia();V.forEach(i=>$(i).hidden=i!==v);document.querySelectorAll("nav a").forEach(a=>a.hash==="#"+v?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));document.querySelectorAll(".como").forEach(b=>b.classList.toggle("novo",!!A&&!viu(v)));telaAtual=v;scrollTo(0,0)}
addEventListener("hashchange",route);

/* ---------- Aprender: o que já foi visto acompanha a pessoa em todos os aparelhos ---------- */
let telaAtual="hoje";
const viu=v=>ajuste("viu").split("|").includes(v);
function aprendeu(...L){const novos=L.filter(v=>!viu(v));if(novos.length)muda("ajustes","viu",{valor:[...ajuste("viu").split("|").filter(Boolean),...novos].join("|")})}
const quadro=()=>new Promise(ok=>setTimeout(ok,60));
const limpa=()=>{$("toast").hidden=true};
async function irPara(v){if(telaAtual===v)return;if(v==="guia"){const g=guias()[0];if(!g)return;location.hash="#guia-"+g.id}else location.hash="#"+v;await quadro()}
const comoUsar=()=>{const v=telaAtual;limpa();guiar([v],{ir:async()=>{},fim:()=>{aprendeu(v);marcaNovo()}})};
const marcaNovo=()=>document.querySelectorAll(".como").forEach(b=>b.classList.toggle("novo",!viu(telaAtual)));
const passear=()=>{limpa();guiar(V,{ir:irPara,fim:L=>{aprendeu("passeio",...L);location.hash="#hoje";marcaNovo()}})};
const apresentacao=()=>apresentar({casa:house,ultimo:A?"Ver tela por tela":"Criar a minha Central",fim:A?passear:criar});

const dlg=$("dlg");
dlg.addEventListener("click",e=>{if(e.target===dlg&&!dlg.querySelector("form")||e.target.closest("[data-close]"))dlg.close()});
dlg.addEventListener("close",()=>dlg.replaceChildren());
function mostrar(html){dlg.innerHTML=html;if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
const A_=(l,css="")=>l?`<a href="${esc(l.u)}" target="_blank" rel="noopener noreferrer" ${css}>${esc(l.t)}</a>`:"";
function abrirProjeto(id){
  const p=projects().find(p=>p.id===id);if(!p)return;const row=(t,v)=>v?`<dt>${t}</dt><dd>${esc(v)}</dd>`:"";
  mostrar(`<div class="topo">${house(p.sit,p.name)}<div><h2 id="dt">${esc(p.name)}</h2><p>${esc(p.sit)}</p></div></div><div class="in"><dl>${row("Próximo passo",p.next)}${row("Em que pé está",p.now)}${row("Prioridade",p.pri.replace(/^\d+\.\s*/,""))}${row("Quem faz",p.who)}${row("Última mudança",br(p.last))}</dl><div class="btns" style="margin-top:4px">${A_(p.link,'class="b" style="background:var(--ink);color:var(--bg)"')}<button class="b lt" data-edit="projetos/${esc(p.id)}">Mudar</button><button class="b lt" data-close>Fechar</button></div></div>`);
}

const prazo=(t,ok,f)=>t.due&&!ok?(t.due<today()?`<span class="late">${f?"Atrasada":"Atrasado"}, era para ${br(t.due)}</span>`:t.due===today()?'<span class="late">Para hoje</span>':"Até "+br(t.due)):"";
const linha=(t,meio,f)=>{const ok=done(t);return`<li><button class="ck ${ok?"on":""}" data-${ok?"undo":"do"}="${t.coll}/${esc(t.id)}" aria-label="${ok?"Reabrir":"Marcar como feito"}: ${esc(t.name)}"><i></i></button><div><h3><button class="tt" data-edit="${t.coll}/${esc(t.id)}">${esc(t.name)}</button></h3>${ok?"":meio}<p class="m">${[prazo(t,ok,f),ok?(f?"Feita":"Feito")+" em "+br(t.feito):esc(t.sit),esc(t.who),A_(t.link,'style="color:var(--blue);font-weight:600"')].filter(Boolean).join(" · ")}</p></div></li>`};
function draw(){
  const P=projects(),L=tasks(),now=today(),eu=norm(ajuste("nome").split(" ")[0]||"eu");scene();
  $("novo").hidden=P.length+L.length>0;$("convite").hidden=viu("passeio");$("lembrete").hidden=!faltaAnotar();
  const can=L.filter(t=>!done(t)&&!t.grupo&&norm(t.sit)==="a fazer"&&(!t.who||norm(t.who).includes(eu))&&/^[12]/.test(t.pri)).sort((a,b)=>a.pri.localeCompare(b.pri)||!a.din-!b.din);
  const t=can.length?can[skip%can.length]:null;
  $("passo").innerHTML=t?`<p class="eb">Seu próximo passo${t.due?t.due<now?", atrasado desde "+br(t.due):t.due===now?", para hoje":", até "+br(t.due):""}</p><h2>${esc(t.name)}</h2><p class="n">${esc(t.next)}</p><div class="btns"><button class="b" data-do="tarefas/${esc(t.id)}">Já fiz</button>${can.length>1?'<button class="b lt" data-skip>Ver outro</button>':""}</div>`:P.length+L.length?`<p class="eb">Tudo em dia</p><h2>Nada depende de você agora</h2><p class="n">Aproveite. Se vier uma ideia, guarde em Ideias.</p>`:`<p class="eb">Central pronta</p><h2>A cidade ainda está vazia</h2><p class="n">Crie o primeiro projeto e a primeira casa aparece.</p>`;
  const M=[...L.filter(x=>!done(x)),...P].filter(x=>x.din>0).sort((a,b)=>a.din-b.din);$("grana").hidden=!M.length;
  $("money").innerHTML=M.map(x=>{const inner=`<h3>${esc(x.name)}</h3><p>${esc(x.why)}</p><p class="m">${esc(x.next)}</p>`;return`<li><svg class="coin" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="28" r="23" fill="#c98d12"/><circle cx="26" cy="25" r="23" fill="#ffc93c"/><circle cx="26" cy="25" r="17" fill="none" stroke="#c98d12" stroke-width="2"/><text x="26" y="31" text-anchor="middle" font-size="16" font-weight="800" font-family="Gabarito,sans-serif" fill="#14283a">R$</text></svg><button ${x.proj?`data-open="${esc(x.id)}"`:`data-edit="tarefas/${esc(x.id)}"`}>${inner}</button></li>`}).join("");
  const R=steps();$("rota").hidden=!R.length;
  if(R.length){
    const was=new Map([...document.querySelectorAll("#fases details")].map(d=>[d.dataset.k,d.open])),F=[...new Set(R.map(x=>x.fase))],cur=F.find(k=>R.some(x=>x.fase===k&&!done(x)));
    $("fases").innerHTML=F.map((k,i)=>{const G=R.filter(x=>x.fase===k),n=G.filter(done).length,c=113.1,all=n===G.length;
      return`<details data-k="${esc(k)}" ${(was.has(k)?was.get(k):k===cur)?"open":""}><summary><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="${k===cur?"#ffc93c":"none"}" stroke="var(--line)" stroke-width="5"/>${n?`<circle cx="22" cy="22" r="18" fill="none" stroke="#cf5a3c" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(c*n/G.length).toFixed(1)} ${c}" transform="rotate(-90 22 22)"/>`:""}${all?'<path d="m15 22.500 5 5 9-10" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round"/>':`<text x="22" y="27.500" text-anchor="middle" font-size="16" font-weight="800" font-family="Gabarito,sans-serif" fill="${k===cur?"#14283a":"currentColor"}">${i+1}</text>`}</svg><span><b>${esc(k.replace(/^\d+\.\s*/,"")||"Sem fase")}</b><span>${n} de ${G.length} ${G.length===1?"feito":"feitos"}${k===cur?". Você está aqui":""}</span></span></summary><ul class="solta">${G.map(x=>linha(x,x.goal?`<p class="m">Pronto quando: ${esc(x.goal)}</p>`:"")).join("")}</ul></details>`}).join("");
  }
  const main=P.filter(p=>!p.grupo),grupos=[...new Set(P.map(p=>p.grupo).filter(Boolean))],casa=p=>`<button class="casa" data-open="${esc(p.id)}">${house(p.sit,p.name)}<span>${esc(p.name)}</span></button>`,n=main.filter(p=>rank(p.sit)===0).length;
  $("ptxt").textContent=(n?n===1?"1 casa espera você. ":n+" casas esperam você. ":"Nenhuma casa espera você. ")+"Toque para entrar.";
  $("ruas").innerHTML=RUA.map((r,i)=>{const G=main.filter(p=>rank(p.sit)===i);return G.length?`<section class="rua"><h2>${r}<span>${G.length}</span></h2><div class="casas">${G.map(casa).join("")}</div></section>`:""}).join("")+grupos.map(g=>`<section class="rua"><h2>${esc(g)}<span>para depois</span></h2><div class="casas">${P.filter(p=>p.grupo===g).map(casa).join("")}</div></section>`).join("")||'<p class="vazio">Nenhum projeto ainda.</p>';
  const openD=new Set([...document.querySelectorAll("#tasks details[open]")].map(d=>d.dataset.k)),has=(t,w)=>w==="eu"?!t.who||norm(t.who).includes(eu):norm(t.who).includes(w),openT=L.filter(t=>!done(t)&&!t.grupo),D=L.filter(done),show=openT.filter(t=>who==="Todas"||has(t,who));
  $("who").hidden=!L.some(t=>norm(t.who).includes("claude"));if($("who").hidden)who="Todas";
  $("who").innerHTML=[["Todas","Todas",openT.length],["eu","Suas",openT.filter(t=>has(t,"eu")).length],["claude","Do Claude",openT.filter(t=>has(t,"claude")).length]].map(([v,l,n])=>`<button data-who="${v}" aria-pressed="${who===v}">${l} ${n}</button>`).join("");
  $("ttxt").textContent=D.length+(D.length===1?" já resolvida":" já resolvidas")+". Toque no círculo quando terminar outra.";
  const item=t=>linha(t,`<p>${esc(t.next)}</p>`,true),fold=(k,h,G)=>G.length?`<details data-k="${esc(k)}" ${openD.has(k)?"open":""}><summary>${esc(h)} (${G.length})</summary><ul class="solta">${G.map(item).join("")}</ul></details>`:"";
  const groups=[...new Set(show.map(t=>t.pri))].sort((a,b)=>a.localeCompare(b,"pt",{numeric:true})),nm=g=>g.replace(/^\d+\.\s*/,"")||"Sem prioridade";
  $("tasks").innerHTML=(groups.filter(g=>/^[12]/.test(g)).map(g=>`<section class="g lista"><h2>${esc(nm(g))}</h2><ul>${show.filter(t=>t.pri===g).map(item).join("")}</ul></section>`).join("")||'<p class="vazio">Nada para esta semana aqui.</p>')+groups.filter(g=>!/^[12]/.test(g)).map(g=>fold(g,nm(g),show.filter(t=>t.pri===g))).join("")+[...new Set(L.map(t=>t.grupo).filter(Boolean))].map(g=>fold("g:"+g,g+", para depois",L.filter(t=>t.grupo===g&&!done(t)))).join("")+fold("ok","Já resolvidas",D);
}
function drawIdeas(){$("ilist").innerHTML=pega("ideias").sort((a,b)=>a.em<b.em?1:-1).map(i=>`<li><p class="x">${esc(i.texto)}</p><div><span class="sm">${esc(new Date(i.em).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}))}</span><button data-del="${esc(i.id)}">Apagar</button></div></li>`).join("")}
const mapa=()=>pega("cofre").sort((a,b)=>!!a.onde-!!b.onde||(a.criada<b.criada?-1:1));
function drawVault(){
  const L=mapa(),u=https(ajuste("cofre"));$("abrir").hidden=!u;if(u)$("abrir").querySelector("a").href=u;$("cvazio").hidden=L.length>0;
  $("chaves").innerHTML=L.map(k=>`<button class="chave ${k.onde?"":"sem"}" data-key="${esc(k.id)}">${keySvg(!!k.onde)}<div><h3>${esc(k.oque)}</h3>${k.onde?`<p>${esc(k.onde)}</p>`:'<p class="q">Onde está?</p>'}${k.nota?`<p class="m">${esc(k.nota)}</p>`:""}${k.onde&&k.conferido?`<p class="m">Conferida em ${esc(br(k.conferido)+"/"+k.conferido.slice(0,4))}</p>`:""}</div></button>`).join("");
}
const passosDe=g=>pega("passos").filter(p=>p.guia===g).sort((a,b)=>(a.ordem??999)-(b.ordem??999)||(a.id<b.id?-1:1));
const guias=()=>pega("guias").sort((a,b)=>(a.ordem??99)-(b.ordem??99)||(String(a.criada)<String(b.criada)?-1:1)).map(g=>({...g,p:passosDe(g.id)})).filter(g=>g.p.length);
const VISTO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function cartao(g){const n=g.p.filter(done).length,t=g.p.length,x=g.p.find(p=>!done(p)),c=163.4;
  return`<button class="cont" data-guia="${esc(g.id)}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" fill="none" stroke="#ffffff40" stroke-width="8"/>${n?`<circle cx="32" cy="32" r="26" fill="none" stroke="#ffc93c" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(c*n/t).toFixed(1)} ${c}" transform="rotate(-90 32 32)"/>`:""}<text x="32" y="38" text-anchor="middle" font-size="17" font-weight="800" font-family="Gabarito,sans-serif" fill="#fff">${n}/${t}</text></svg><span><b>${esc(g.titulo)}</b>${x?`${n?"Continue":"Comece"}: ${esc(x.titulo)}`:"Tudo pronto!"}</span></button>`}
function drawGuias(){const G=guias(),L=G.filter(g=>g.p.some(p=>!done(p)));$("continuar").innerHTML=L.slice(0,2).map(cartao).join("");$("guias").innerHTML=[...L,...G.filter(g=>!L.includes(g))].map(cartao).join("");if(gid)drawGuia()}
function drawGuia(){
  const g=guias().find(g=>g.id===gid);if(!g)return;const L=g.p,n=L.filter(done).length,i=Math.max(0,gsel?L.findIndex(p=>p.id===gsel):L.findIndex(p=>!done(p))),x=L[i],fim=n===L.length&&!gsel;
  $("gt").textContent=g.titulo;$("gs").textContent=`${n} de ${L.length} ${L.length===1?"passo feito":"passos feitos"}.${g.porque?" "+g.porque:""}`;
  $("trilha").innerHTML=L.map((p,k)=>`<li><button class="${done(p)?"ok":""}" data-passo="${esc(p.id)}" ${k===i&&!fim?'aria-current="step"':""} aria-label="Passo ${k+1}: ${esc(p.titulo)}${done(p)?", feito":""}">${done(p)?VISTO:k+1}</button></li>`).join("");
  $("gpasso").innerHTML=fim?`<p class="eb">Todos os passos feitos</p><h2>Terminou!</h2><p class="x">Mais bandeirinhas na sua cidade.</p><div class="btns"><a class="b" href="#hoje">Voltar para Hoje</a></div>`:`<p class="eb">Passo ${i+1} de ${L.length}</p><h2>${esc(x.titulo)}</h2>${x.texto?`<p class="x">${esc(x.texto)}</p>`:""}${x.aviso?`<p class="av">${esc(x.aviso)}</p>`:""}<div class="btns">${A_(lk(x.url,x.botao),'class="b"')}${done(x)?`<button class="b lt" data-undo="passos/${esc(x.id)}">Não estava pronto</button>`:`<button class="b ${https(x.url)?"lt":""}" data-do="passos/${esc(x.id)}">Feito, próximo</button>`}</div>`;
  $("gtodos").lastElementChild.innerHTML=L.map(p=>`<li><button class="ck ${done(p)?"on":""}" data-${done(p)?"undo":"do"}="passos/${esc(p.id)}" aria-label="${done(p)?"Reabrir":"Marcar como feito"}: ${esc(p.titulo)}"><i></i></button><div><h3><button class="tt" data-passo="${esc(p.id)}">${esc(p.titulo)}</button></h3>${p.texto?`<p class="m x">${esc(p.texto)}</p>`:""}</div></li>`).join("");
}
function novoGuia(id){
  const g=id?guias().find(g=>g.id===id):null;
  mostrar(`<form class="in" id="fg"><h2 id="dt" style="font-size:26px">${g?"Acrescentar passos":"Novo passo a passo"}</h2>${g?"":'<label for="g-t">O que você quer fazer</label><input id="g-t" maxlength="120" autocomplete="off">'}<label for="g-p">Passos, um por linha</label><textarea id="g-p" style="min-height:180px"></textarea><p class="erro" id="en" aria-live="polite" style="margin-top:12px"></p><div class="btns"><button class="b">Salvar</button><button type="button" class="b lt" data-close>Cancelar</button>${g?'<button type="button" class="b lt" id="g-x" style="color:var(--red)">Apagar este passo a passo</button>':""}</div></form>`);
  $("fg").onsubmit=e=>{e.preventDefault();const t=g?g.titulo:$("g-t").value.trim(),L=$("g-p").value.split("\n").map(l=>l.replace(/^\s*(\d+[.)]|[-*])\s*/,"").trim()).filter(Boolean).slice(0,60);
    if(!t||!L.length)return $("en").textContent="Escreva o nome e pelo menos um passo.";if([t,L.join(" "),...L].some(secret))return $("en").textContent="Isso parece uma senha, chave ou frase de recuperação, então não salvei.";
    const k=g?g.id:"g"+uid(),de=g?Math.max(...g.p.map(p=>p.ordem??0)):0;dlg.close();L.forEach((l,i)=>N.mudar(A.itens,"passos","p"+uid(),{guia:k,titulo:l.slice(0,300),ordem:de+i+1}));
    muda("guias",k,g?{titulo:t}:{titulo:t,criada:new Date().toISOString()},(g?"Mais passos em ":"Novo passo a passo: ")+t+": "+L.join("; "));location.hash="#guia-"+k;if(g)drawGuia()};
  if(g)$("g-x").onclick=()=>{dlg.close();muda("guias",g.id,{_x:true},"Apagado: "+g.titulo);location.hash="#hoje";toast("Apagado",()=>muda("guias",g.id,{_x:false}))};
}
function drawItens(){
  const I=pega("paravoce").sort((a,b)=>(a.ordem??99)-(b.ordem??99)||(String(a.criada)<String(b.criada)?-1:1)),L=I.filter(i=>!i.feito),D=I.filter(i=>i.feito),n=L.length;
  $("itens").innerHTML=L.map(i=>`<li><div><h2>${esc(i.titulo)}</h2><p>${esc(i.porque)}</p></div><div class="btns">${A_(lk(i.url,i.botao),'class="b"')}<button class="b lt" data-do="paravoce/${esc(i.id)}">Já fiz</button></div></li>`).join("");
  $("ivazio").hidden=n>0;$("ivazio").textContent="Nada esperando você. Quando surgir algo para abrir, aparece aqui.";
  $("vtxt").textContent=n?(n===1?"1 coisa espera você. ":n+" coisas esperam você. ")+"Comece pela primeira.":"Tudo o que você precisa abrir fica aqui.";
  $("atalho").hidden=!n;$("atxt").textContent=n===1?"1 coisa para abrir":n+" coisas para abrir";
  $("ifeitos").hidden=!D.length;$("ifeitos").firstElementChild.textContent=`Já resolvidas (${D.length})`;
  $("ifeitos").lastElementChild.innerHTML=D.map(i=>`<li><button class="ck on" data-undo="paravoce/${esc(i.id)}" aria-label="Reabrir: ${esc(i.titulo)}"><i></i></button><div><h3>${esc(i.titulo)}</h3><p class="m">${A_(lk(i.url,"Abrir de novo"),'style="color:var(--blue)"')}</p></div></li>`).join("");
}
function tudo(){draw();drawGuias();drawItens();drawVault();drawIdeas()}

/* ---------- Ações ---------- */
let tt;function toast(msg,undo){const t=$("toast");t.firstElementChild.textContent=msg;t.lastElementChild.hidden=!undo;t.lastElementChild.onclick=()=>{t.hidden=true;undo()};t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,8000)}
// Barra o que parece segredo: 12 a 24 palavras seguidas, chaves e tokens conhecidos. Senhas ficam no cofre, não aqui.
function secret(s){const w=norm(s).split(/\s+/);return[12,15,18,21,24].includes(w.length)&&w.every(x=>/^[a-z]{3,8}$/.test(x))||/\b(gh[pousr]_\w{20,}|github_pat_\w{20,}|sk-[\w-]{20,}|APP_USR-[\w-]{20,}|\d{8,10}:[\w-]{30,}|[5KL][1-9A-HJ-NP-Za-km-z]{50,51}|[0-9a-fA-F]{64}|[xyz]prv\w{50,}|nsec1\w{50,})\b/.test(s)||/-----BEGIN|\b(senha|pin)\s*[:=]\s*\S/i.test(s)}
const nomeDe=x=>x.tarefa||x.titulo||x.projeto||"";
const separa=c=>{const k=c.indexOf("/");return[c.slice(0,k),c.slice(k+1)]};
function marcar(chave,sim){
  const[coll,id]=separa(chave),x=pega(coll).find(x=>x.id===id);if(!x)return;const v=sim?new Date().toISOString():"",n=nomeDe(x);
  // A mesma tarefa pode estar em Tarefas e em Seu caminho: marca as duas.
  const iguais=!FORM[coll]?[[coll,id]]:["tarefas","roadmap"].flatMap(c=>pega(c).filter(y=>nomeCurto(nomeDe(y))===nomeCurto(n)).map(y=>[c,y.id]));
  for(const[c,i]of iguais)N.mudar(A.itens,c,i,{feito:v});
  muda(coll,id,{feito:v},(sim?"Feito: ":"Reaberto: ")+n);
  if(coll==="passos"&&sim){gsel="";drawGuia();if(!$("guia").hidden)scrollTo({top:0,behavior:"smooth"})}
  if(sim)toast(coll==="passos"?"Passo feito!":coll==="paravoce"?"Resolvido!":"Feito! Mais uma bandeirinha.",()=>marcar(chave,false));
}
const FORM={
  tarefas:["tarefa","Nova tarefa","Mudar tarefa",[["tarefa","O que é",1],["proximo","Próximo passo",2],["prioridade","Quando",PRI],["situacao","Situação",FAZ],["prazo","Prazo","date"],["quem","Quem faz"],["link","Link","url"]]],
  projetos:["projeto","Novo projeto","Mudar projeto",[["projeto","Nome",1],["situacao","Situação",SIT],["proximo","Próximo passo",2],["agora","Em que pé está",2],["prioridade","Prioridade",PRI],["quem","Quem faz"],["link","Link","url"]]],
  roadmap:["tarefa","Novo passo","Mudar passo",[["tarefa","O que fazer",1],["fase","Fase","fase"],["meta","Pronto quando"],["situacao","Situação",FAZ],["prazo","Prazo","date"],["quem","Quem faz"],["link","Link","url"]]],
};
function editar(coll,id){
  const[chave,novo,mudarT,campos]=FORM[coll],x=id?pega(coll).find(x=>x.id===id):null;if(id&&!x)return;const v=x||{quem:ajuste("nome"),situacao:campos.find(c=>c[0]==="situacao")[2][0],prioridade:PRI[1]};
  const campo=([c,r,tipo])=>{const a=`id="e-${c}" name="${c}"`,val=String(v[c]??"");
    if(tipo===2)return`<label for="e-${c}">${r}</label><textarea ${a} maxlength="2000">${esc(val)}</textarea>`;
    if(Array.isArray(tipo)||tipo==="fase"){const base=tipo==="fase"?[]:tipo,op=[...new Set([...base,...pega(coll).map(y=>y[c]).filter(Boolean),...(val?[val]:[])])];if(tipo==="fase"){op.sort((a,b)=>a.localeCompare(b,"pt",{numeric:true}));if(!op.length)op.push("1. Começo")}return`<label for="e-${c}">${r}</label><select ${a}>${op.map(o=>`<option value="${esc(o)}" ${o===val?"selected":""}>${esc(c==="situacao"?o:o.replace(/^\d+\.\s*/,""))}</option>`).join("")}</select>`}
    return`<label for="e-${c}">${r}</label><input ${a} type="${tipo==="date"?"date":"text"}" ${tipo==="url"?'inputmode="url" placeholder="https://"':""} maxlength="600" autocomplete="off" value="${esc(val)}">`};
  mostrar(`<form class="in" id="fe"><h2 id="dt" style="font-size:26px">${x?mudarT:novo}</h2>${campos.map(campo).join("")}<p class="erro" id="en" aria-live="polite" style="margin-top:12px"></p><div class="btns"><button class="b">Salvar</button><button type="button" class="b lt" data-close>Cancelar</button>${x?'<button type="button" class="b lt" id="ex" style="color:var(--red)">Apagar</button>':""}</div></form>`);
  $("fe").onsubmit=e=>{e.preventDefault();const d={};for(const[c]of campos){const n=$("e-"+c).value.trim();if(n!==String(x?.[c]??""))d[c]=n}
    const nome=$("e-"+chave).value.trim();if(!nome)return $("en").textContent="Escreva um nome.";
    if(d.link&&!https(d.link))return $("en").textContent="O link precisa começar com https://";
    if(Object.values(d).some(secret))return $("en").textContent="Isso parece uma senha, chave ou frase de recuperação, então não salvei.";
    dlg.close();if(!Object.keys(d).length)return;if(coll==="projetos")d.mudou=today();if(!x&&coll==="roadmap")d.ordem=Date.now()/1e9;
    muda(coll,x?x.id:"n"+uid(),d,(x?"Mudou: ":"Novo: ")+nome+" ("+coll+") "+JSON.stringify(d));toast("Salvo")};
  if(x)$("ex").onclick=()=>{dlg.close();muda(coll,id,{_x:true},"Apagado: "+nomeDe(x));toast("Apagado",()=>muda(coll,id,{_x:false},"Voltou: "+nomeDe(x)))};
}
function anotar(k){
  mostrar(`<form class="in" id="fk"><h2 id="dt" style="font-size:26px">${k?"Onde está esta?":"Anotar no mapa"}</h2><label for="co">O que é</label><input id="co" maxlength="120" autocomplete="off" placeholder="Chave do servidor"><label for="cd">Onde está guardada</label><textarea id="cd" maxlength="400" placeholder="Pasta azul, gaveta de baixo"></textarea><p class="soft sm" id="cn" style="margin-top:8px" aria-live="polite">Só o lugar. Nunca a senha, a chave ou as palavras. Se ainda não sabe, deixe em branco.</p><div class="btns"><button class="b">Salvar</button><button type="button" class="b lt" data-close>Cancelar</button>${k?'<button type="button" class="b lt" id="cx" style="color:var(--red)">Tirar do mapa</button>':""}</div></form>`);
  $("co").value=k?.oque||"";$("cd").value=k?.onde||"";
  $("fk").onsubmit=e=>{e.preventDefault();const oque=$("co").value.trim(),onde=$("cd").value.trim(),say=t=>{$("cn").textContent=t;$("cn").className="erro"};
    if(!oque)return say("Diga o que é, para você reconhecer depois.");
    if(secret(oque)||secret(onde))return say("Isso parece a própria senha ou chave, então não salvei. Anote só o lugar.");
    dlg.close();muda("cofre",k?.id||"c"+uid(),{oque,onde,...(k?{}:{criada:new Date().toISOString()}),conferido:onde?today():""});toast(onde?"Anotado no mapa":"Anotado. Falta achar.")};
  if(k)$("cx").onclick=()=>{dlg.close();muda("cofre",k.id,{_x:true});toast("Tirada do mapa",()=>muda("cofre",k.id,{_x:false}))};
}
async function copiar(t,msg){try{await(P.APP?P.copiar(t):navigator.clipboard.writeText(t));toast(msg);return true}catch{mostrar(`<div class="in"><h2 id="dt">Copie o texto</h2><textarea readonly style="margin-top:14px">${esc(t)}</textarea><div class="btns"><button class="b" data-close>Fechar</button></div></div>`);dlg.querySelector("textarea").select();return false}}
const copiarCodigo=()=>copiar("Código da minha Central: "+pub,"Código copiado. Cole na conversa com o Claude.");
/* ---------- Resumo para qualquer IA ---------- */
function paraIA(){
  const texto=resumoIA({hoje:today(),tarefas:tasks().filter(t=>!done(t)&&!t.grupo).map(t=>({nome:t.name,prazo:t.due,proximo:t.next})),
    guias:guias().map(g=>({titulo:g.titulo,feitos:g.p.filter(done).length,total:g.p.length,agora:g.p.find(p=>!done(p))?.titulo})).filter(g=>g.agora),
    projetos:projects().filter(p=>!p.grupo&&rank(p.sit)<3).sort((a,b)=>rank(a.sit)-rank(b.sit)).map(p=>({nome:p.name,situacao:p.sit,proximo:p.next}))});
  mostrar(`<div class="in"><h2 id="dt">Perguntar a uma IA</h2><p style="margin-top:10px">Copie e cole no ChatGPT, no Gemini, no Claude ou em outra. Ela ajuda você a decidir por onde começar.</p><div class="btns"><button class="b" id="i-copia">Copiar o resumo</button><button class="b lt" data-close>Fechar</button></div><p class="m" id="i-ok" role="status"></p><h3 style="margin-top:18px">É só isto que vai</h3><pre id="i-texto" tabindex="0">${esc(texto)}</pre><p class="soft sm" style="margin-top:12px">${texto.length.toLocaleString("pt-BR")} letras. Nunca passa de ${TETO.toLocaleString("pt-BR")}. O mapa do cofre e as ideias não entram. Quando você cola, a empresa da IA recebe o texto.</p></div>`);
  $("i-copia").onclick=async()=>{let ok=true;try{await(P.APP?P.copiar(texto):navigator.clipboard.writeText(texto))}catch{ok=false}
    if(!$("i-ok"))return;if(!ok)getSelection().selectAllChildren($("i-texto"));$("i-ok").textContent=ok?"Copiado. Agora abra a sua IA e cole.":"Não deu para copiar sozinho. O texto já está marcado: segure nele e toque em Copiar."};
}
function baixar(nome,texto){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([texto],{type:"text/plain"}));a.download=nome;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}

/* ---------- Ajustes ---------- */
function cidade(nova){
  const P=projects(),T3=["No centro","À esquerda","À direita"],K=[1,0,2],E=lugares(),de=k=>E[k]&&P.find(p=>norm(p.name).includes(norm(E[k])));
  mostrar(`<form class="in" id="fc"><h2 id="dt" style="font-size:26px">${nova?"Sua Central está pronta":"Sua cidade"}</h2><label for="c-n">Como você quer ser chamado?</label><input id="c-n" maxlength="40" autocomplete="off" value="${esc(ajuste("nome"))}">${P.length?`<h3 style="margin-top:22px">No alto do morro</h3>`+K.map((k,i)=>`<label for="c-${k}">${T3[i]}</label><select id="c-${k}"><option value="">Vazio</option>${P.map(p=>`<option value="${esc(p.id)}" ${de(k)?.id===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select>`).join(""):""}<p class="erro" id="en" aria-live="polite" style="margin-top:12px"></p><div class="btns"><button class="b">Salvar</button><button type="button" class="b lt" data-close>${nova?"Pular":"Cancelar"}</button></div></form>`);
  $("fc").onsubmit=e=>{e.preventDefault();const n=$("c-n").value.trim();if(secret(n))return $("en").textContent="Isso parece uma senha, chave ou frase de recuperação, então não salvei.";
    // Quem não mudou de lugar mantém o nome curto que já tinha.
    const v=P.length?[0,1,2].map(k=>{const id=$("c-"+k).value;return id===(de(k)?.id||"")?E[k]||"":(P.find(p=>p.id===id)?.name||"").replaceAll("|","/")}).join("|"):"";
    dlg.close();if(P.length&&v!==E.join("|"))N.mudar(A.itens,"ajustes","vital",{valor:v});if(n!==ajuste("nome")||P.length)muda("ajustes","nome",{valor:n});toast("Salvo")};
}
function ajustes(){
  const n=A.diario.length;
  mostrar(`<div class="in"><h2 id="dt" style="font-size:26px;margin-bottom:18px">Ajustes e cópia</h2>
<section class="grupo"><h3>Sua cidade</h3><p>O seu nome e os três projetos do alto do morro.</p><div class="btns"><button class="b lt" id="j-cidade">Mudar</button></div></section>
<section class="grupo"><h3>Aprender a usar</h3><p>Veja a apresentação ou passeie por todas as telas.</p><div class="btns"><button class="b lt" id="j-ap">Ver a apresentação</button><button class="b lt" id="j-pas">Passear pelas telas</button></div></section>
<section class="grupo"><h3>Contar ao Claude</h3><p>${n?`${n===1?"1 mudança sua":n+" mudanças suas"} desde a última vez. Copie e cole na conversa.`:"Nenhuma mudança nova sua para contar."}</p><p class="m">O mapa do cofre nunca entra neste resumo.</p><div class="btns">${n?'<button class="b" id="j-resumo">Copiar resumo</button>':""}<button class="b lt" data-codigo>Copiar código</button></div></section>
<section class="grupo"><h3>Cópia de segurança</h3><p>Um arquivo trancado com tudo. Só abre com as suas 12 palavras.</p><div class="btns"><button class="b" id="j-copia">Baixar cópia</button><button class="b lt" id="j-volta">Trazer uma cópia</button><input type="file" id="j-arq" accept=".txt,text/plain" hidden></div></section>
<section class="grupo"><h3>Servidores</h3><p>Sua Central fica trancada em vários servidores. Se um cair, os outros respondem.</p><ul id="srv"></ul><div class="btns"><button class="b lt" id="j-teste">Testar os servidores</button></div></section>
<section class="grupo"><h3>Sair deste aparelho</h3><p>Tira a Central daqui. Para voltar, você vai precisar das 12 palavras.</p><div class="btns"><button class="b lt" id="j-trancar">Só trancar agora</button><button class="b lt" id="j-sair" style="color:var(--red)">Tirar deste aparelho</button></div></section>
<div class="btns"><button class="b lt" data-close>Fechar</button></div></div>`);
  $("j-cidade").onclick=()=>cidade();$("j-ap").onclick=()=>{dlg.close();apresentacao()};$("j-pas").onclick=()=>{dlg.close();passear()};
  if(n)$("j-resumo").onclick=async()=>{const q=A.diario.length;if(await copiar("Mudanças na minha Central:\n"+[...A.diario,...pega("ideias").filter(i=>i.em>(ajusteLocal()||"")).map(i=>"Ideia: "+i.texto)].join("\n"),"Resumo copiado. Cole na conversa com o Claude.")){A.diario=A.diario.slice(q);A.contado=new Date().toISOString();salvar();dlg.close()}};
  $("j-copia").onclick=async()=>{const nome=`central-${today()}.txt`,texto=(JSON.stringify({tipo:"central",v:1,...(await T.trancar(local,JSON.stringify({itens:A.itens})))}));if(P.APP){try{await P.salvar(nome,texto)}catch(e){return toast(e.message)}}else baixar(nome,texto);toast("Cópia baixada. Guarde em outro lugar além deste aparelho.")};
  $("j-volta").onclick=()=>$("j-arq").click();
  $("j-arq").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const x=JSON.parse(await f.text());if(x.tipo!=="central")throw 0;const d=JSON.parse(await T.destrancar(local,x)),q=N.juntar(A.itens,d.itens);salvar();tudo();sincronizarLogo();dlg.close();toast(q?"Cópia trazida de volta.":"Tudo o que está nesta cópia já estava aqui.")}catch{toast("Este arquivo não abre com as suas 12 palavras.")}};
  $("j-teste").onclick=testar;
  $("j-trancar").onclick=()=>location.reload();
  $("j-sair").onclick=()=>{mostrar(`<div class="in"><h2 id="dt">Tirar deste aparelho?</h2><p style="margin-top:10px">${faltaAnotar()?"<b>Você ainda não anotou as 12 palavras. Se tirar agora, perde tudo.</b>":"Você só volta a entrar aqui com as 12 palavras do papel."}${estado.ok?"":" Atenção: a última mudança ainda não chegou aos servidores."}</p><div class="btns"><button class="b" id="j-sim" style="background:var(--red);color:var(--bg)">Tirar</button><button class="b lt" data-close>Cancelar</button></div></div>`);$("j-sim").onclick=async()=>{sk=null;await fila;localStorage.removeItem(TRANCA);localStorage.removeItem(DADOS);P.esquecer();location.reload()}};
}
const ajusteLocal=()=>A.contado;
async function testar(){
  const b=$("j-teste");b.disabled=true;const nome=[...crypto.getRandomValues(new Uint8Array(20))].map(n=>n.toString(16).padStart(2,"0")).join(""),chave=N.generateSecretKey(),quem=N.getPublicKey(chave),ev=N.docGaveta(chave,nome,{},Math.floor(Date.now()/1000)),L=[...RELAYS,...RESERVAS];
  $("srv").innerHTML=L.map((u,i)=>`<li id="s${i}">${esc(u.slice(6))}: testando…</li>`).join("");
  await Promise.all(L.map(async(u,i)=>{let p="";const porque=(_,t)=>{p=t},op={sk:chave,porque},g=(await publicar([u],[ev],op)).get(ev.id),r=g?await buscar([u],{kind:N.KIND,pub:quem,nomes:[nome]},op):null,ok=r&&r.eventos.length>0,li=$("s"+i);if(li)li.textContent=`${ok?"✓":"✗"} ${u.slice(6)}${i>=RELAYS.length?" (reserva)":""}${ok?"":": "+(p||"guardou, mas não devolveu")}`}));
  if($("j-teste"))$("j-teste").disabled=false;
}

/* ---------- Toques ---------- */
document.addEventListener("keydown",e=>{const g=e.target.closest?.(".lugar[data-open]");if(g&&(e.key==="Enter"||e.key===" ")){e.preventDefault();abrirProjeto(g.dataset.open)}});
document.addEventListener("click",e=>{const b=e.target.closest("[data-do],[data-undo],[data-open],[data-del],[data-skip],[data-key],[data-edit],[data-novo],[data-who],[data-codigo],[data-guia],[data-passo],[data-como],[data-passeio],[data-anotar]");if(!b||!A)return;const d=b.dataset;
  if("anotar"in d)return anotarPalavras();if("como"in d)return comoUsar();if(d.passeio)return d.passeio==="sim"?apresentacao():aprendeu("passeio");
  if(d.guia){location.hash="#guia-"+d.guia;return}
  if(d.passo){gsel=d.passo;drawGuia();$("gpasso").scrollIntoView({block:"center"});return}
  if(d.open)abrirProjeto(d.open);else if("skip"in d){skip++;draw();document.querySelector("[data-skip]")?.focus()}
  else if(d.do)marcar(d.do,true);else if(d.undo)marcar(d.undo,false);
  else if(d.edit)editar(...separa(d.edit));else if(d.novo)editar(d.novo);else if(d.key)anotar(mapa().find(k=>k.id===d.key));
  else if(d.who){who=d.who;draw();document.querySelector(`[data-who="${who}"]`).focus()}else if("codigo"in d)copiarCodigo();
  else if(d.del){muda("ideias",d.del,{_x:true});toast("Ideia apagada",()=>muda("ideias",d.del,{_x:false}))}
});
$("nova").onclick=()=>anotar();$("gnovo").onclick=()=>novoGuia();$("gmais").onclick=()=>novoGuia(gid);$("aj").onclick=ajustes;$("ia").onclick=paraIA;$("reload").onclick=$("retry").onclick=()=>sincronizar();$("versao").textContent="Central "+VERSAO+".";
$("idea").oninput=()=>{$("save").disabled=!$("idea").value.trim()};
$("save").onclick=()=>{const v=$("idea").value.trim();if(!v)return;
  if(secret(v)){$("inote").textContent="Isso parece uma senha, chave ou frase de recuperação, então não guardei. Apague daqui.";return}
  muda("ideias","i"+uid(),{texto:v.slice(0,8000),em:new Date().toISOString()});$("idea").value="";$("save").disabled=true;$("inote").textContent="Sem senhas, chaves ou frases de recuperação.";toast("Ideia guardada")};

/* ---------- Porta ---------- */
const casinha=()=>house("Em andamento","ab").replace("<svg ",'<svg class="casa1" ');
function porta(html,secreta){P.secreta(secreta);document.body.className="fora";$("porta").hidden=false;$("arte").innerHTML=casinha();$("pc").innerHTML=html;$("pc").querySelector("input,textarea")?.focus()}
const falha=t=>{const e=$("perro");if(e)e.textContent=t};
const ERRO='<p class="erro" id="perro" role="alert"></p>';
function inicio(){
  let t=ler(TRANCA);
  // Sem a chave no chip, esta tranca não abre mais: só as 12 palavras.
  if(t&&P.semChave(t)){localStorage.removeItem(TRANCA);t=null}
  if(t&&(t.modo==="digital"||t.modo==="aparelho")){porta(`<h1>Sua Central</h1><p>Trancada neste aparelho.</p>${ERRO}<div class="btns"><button class="b" id="p-abrir">Abrir com a digital</button></div><button class="lk" id="p-pal">Entrar com as 12 palavras</button>`);$("p-abrir").onclick=()=>destrancar(t)}
  else if(t&&t.modo==="senha"){porta(`<h1>Sua Central</h1><form id="p-f"><label for="p-s">Senha deste aparelho</label><input type="password" id="p-s" autocomplete="current-password">${ERRO}<div class="btns"><button class="b" id="p-abrir">Abrir</button></div></form><button class="lk" id="p-pal">Entrar com as 12 palavras</button>`);$("p-f").onsubmit=e=>{e.preventDefault();destrancar(t,$("p-s").value)}}
  else{porta(`<h1>Sua Central</h1><p>Projetos, tarefas e ideias num lugar só seu. O que você põe aqui só abre com as suas 12 palavras.</p><div class="btns"><button class="b" id="p-criar">Criar a minha Central</button><button class="b lt" id="p-ver">Como funciona?</button></div><button class="lk" id="p-pal">Já tenho as 12 palavras</button>`);$("p-criar").onclick=criar;$("p-ver").onclick=apresentacao}
  $("p-pal").onclick=digitar;
}
async function destrancar(t,senha){
  const b=$("p-abrir");b.disabled=true;falha("");
  try{await entrar(await T.abrir(t,senha))}catch(e){console.warn(e&&e.name);b.disabled=false;falha(t.modo==="senha"?"A senha não confere.":"Não abriu. Tente de novo ou use as 12 palavras.")}
}
// Criar não pede para anotar nada: a pessoa entra com a digital, e o lembrete em Hoje fica até ela anotar as palavras.
const criar=()=>escolher(N.novasPalavras(),true);
const faltaAnotar=()=>ajuste("palavras")==="falta";
const voltaPorta=()=>{P.secreta(false);$("porta").hidden=true;$("pc").replaceChildren();document.body.className="";tudo()};
async function anotarPalavras(){
  const t=ler(TRANCA);if(!t)return;
  if(t.modo!=="senha"){try{mostrarPalavras(await T.abrir(t))}catch(e){console.warn(e&&e.name);toast("Não abriu. Tente de novo.")}return}
  porta(`<h1>Suas 12 palavras</h1><form id="p-f"><label for="p-s">Senha deste aparelho</label><input type="password" id="p-s" autocomplete="current-password">${ERRO}<div class="btns"><button class="b">Ver as palavras</button><button type="button" class="b lt" id="p-dep">Agora não</button></div></form>`);
  $("p-dep").onclick=voltaPorta;
  $("p-f").onsubmit=async e=>{e.preventDefault();try{mostrarPalavras(await T.abrir(t,$("p-s").value))}catch{falha("A senha não confere.")}};
}
function mostrarPalavras(p){
  porta(`<h1>Suas 12 palavras</h1><p>Anote no papel, na ordem. Elas abrem a Central em qualquer aparelho. Sem elas, ninguém recupera.</p><ol id="pal">${p.split(" ").map((w,i)=>`<li><span>${i+1}</span>${w}</li>`).join("")}</ol><p class="soft sm">Não tire print e não mande para ninguém, nem para o Claude. Não são palavras de carteira.</p><div class="btns"><button class="b" id="p-ok">Já anotei no papel</button><button class="b lt" id="p-dep">Agora não</button></div>`,true);
  $("p-ok").onclick=()=>conferir(p);$("p-dep").onclick=voltaPorta;
}
function conferir(p){
  const L=p.split(" "),q=new Set();while(q.size<3)q.add(crypto.getRandomValues(new Uint8Array(1))[0]%12);const Q=[...q].sort((a,b)=>a-b);
  porta(`<h1>Confira no papel</h1><p>Escreva estas três palavras.</p><form id="p-f">${Q.map(i=>`<label for="q${i}">Palavra ${i+1}</label><input id="q${i}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false">`).join("")}${ERRO}<div class="btns"><button class="b">Conferir</button><button type="button" class="b lt" id="p-ver">Ver as palavras de novo</button></div></form>`,true);
  $("p-f").onsubmit=e=>{e.preventDefault();const ruim=Q.find(i=>N.arrumar($("q"+i).value)!==L[i]);if(ruim===undefined){voltaPorta();muda("ajustes","palavras",{valor:"ok"});toast("Palavras conferidas. Guarde bem esse papel.")}else falha(`A palavra ${ruim+1} está diferente. Confira no papel.`)};
  $("p-ver").onclick=()=>mostrarPalavras(p);
}
function digitar(){
  porta(`<h1>Suas 12 palavras</h1><p>As palavras da Central, nunca as de uma carteira. Só em aparelho seu e de confiança.</p><form id="p-f"><label for="p-w">Na ordem, com espaço entre elas</label><textarea id="p-w" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></textarea>${ERRO}<div class="btns"><button class="b">Entrar</button><button type="button" class="b lt" id="p-volta">Voltar</button></div></form>`,true);
  $("p-volta").onclick=inicio;
  $("p-f").onsubmit=e=>{e.preventDefault();const t=N.arrumar($("p-w").value),n=t?t.split(" ").length:0,x=N.palavrasEstranhas(t);
    if(x.length)return falha(`Não conheço ${x.length===1?"a palavra":"as palavras"}: ${x.slice(0,3).join(", ")}.`);if(n!==12)return falha(`Você escreveu ${n} de 12 palavras.`);
    if(!N.palavrasValidas(t))return falha("Alguma palavra está trocada ou fora de ordem. Confira no papel.");escolher(t)};
}
let digitou=false; // entrou digitando as palavras: então já tem as palavras anotadas
async function escolher(p,nova){
  const dig=await T.temDigital();
  const comSenha=()=>{porta(`<h1>Senha deste aparelho</h1><p>Vale só aqui, com 12 letras ou mais. ${nova?"Se esquecer antes de anotar as suas 12 palavras, ninguém recupera.":"Se esquecer, você entra com as 12 palavras."}</p><form id="p-f"><label for="p-s">Senha</label><input id="p-s" type="text" autocomplete="off" autocapitalize="none" spellcheck="false"><button type="button" class="lk" id="p-sug">Sugerir uma senha</button>${ERRO}<div class="btns"><button class="b">Trancar e entrar</button></div></form>`);
    $("p-sug").onclick=()=>{$("p-s").value=N.sugerirSenha()};
    $("p-f").onsubmit=async e=>{e.preventDefault();const s=$("p-s").value,b=e.submitter;if(T.senhaFraca(s))return falha("Muito curta ou repetida. Use 12 letras ou mais, ou toque em Sugerir.");if(b)b.disabled=true;await fechar(()=>T.criarComSenha(s,p));if(b)b.disabled=false}};
  const fechar=async f=>{let t;try{t=await f()}catch(e){return falha(e&&e.semPrf?e.message:"Não deu certo. Tente de novo ou use uma senha.")}if(!gravar(TRANCA,t))return falha("Este navegador não deixa guardar. Saia da janela anônima e tente de novo.");navigator.storage?.persist?.().catch(()=>{});await entrar(p);if(!sk)return;if(nova){muda("ajustes","palavras",{valor:"falta"});cidade(true)}else digitou=true};
  if(!dig)return comSenha();
  porta(`<h1>Como abrir neste aparelho?</h1><p>${nova?"Só você vai conseguir abrir a sua Central aqui.":"Assim você não digita as 12 palavras toda vez."}</p>${ERRO}<div class="btns"><button class="b" id="p-d">Usar a digital</button><button class="b lt" id="p-n">Usar uma senha</button></div>`);
  $("p-d").onclick=async()=>{$("p-d").disabled=true;await fechar(()=>T.criarComDigital(p));if($("p-d"))$("p-d").disabled=false};$("p-n").onclick=comSenha;
}
async function abrirLocal(){const x=ler(DADOS);if(!x)return null;try{return JSON.parse(await T.destrancar(local,x))}catch{return null}} // de outras palavras: começa pelos servidores
async function entrar(p){
  const s=N.chaveDasPalavras(p),l=await T.chaveLocal(s);sk=s;pub=N.getPublicKey(s);local=l;A={...vazio(),...(await abrirLocal())};
  P.secreta(false);$("porta").hidden=true;$("pc").replaceChildren();document.body.className="";route();tudo();situacao();sincronizar();
}

/* ---------- Início ---------- */
let saiu=0;
document.addEventListener("visibilitychange",()=>{if(!sk)return;if(document.hidden){saiu=Date.now();return}if(Date.now()-saiu>9e5)location.reload();else sincronizarLogo(200)});
addEventListener("storage",async e=>{if(sk&&e.key===TRANCA&&!e.newValue)return location.reload();if(sk&&e.key===DADOS&&e.newValue){const x=await abrirLocal();if(x&&N.juntar(A.itens,x.itens))tudo()}}); // outra aba mudou algo
setInterval(()=>{if(sk&&!document.hidden){scene();sincronizar()}},12e4);
// Dentro de outra página, ou aberta por outra página do mesmo endereço, não abre: ela poderia ler o que está na tela.
if(window.top!==window.self||window.opener)porta(`<h1>Abra pelo endereço</h1><p>Por segurança, a Central só abre direto. Copie o endereço e abra numa aba nova.</p>`);
else if(!window.isSecureContext||!crypto.subtle)porta("<h1>Navegador antigo</h1><p>Atualize o navegador para abrir a Central.</p>");
else inicio();
// Botão Voltar do Android: fecha o que está aberto, volta para Hoje e só então sai.
window.__voltar=()=>{const d=[...document.querySelectorAll("dialog[open]")].pop();if(d){d.close();return true}if(sk&&telaAtual!=="hoje"){location.hash="#hoje";return true}return false};
if(!P.APP&&"serviceWorker"in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
