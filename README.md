# Central

Painel pessoal de projetos, tarefas, ideias e passo a passo. Abre no celular e no computador, funciona sem internet e não precisa de conta nem de servidor próprio.

**A página é pública. O conteúdo não.** Tudo o que é pessoal fica trancado e só abre com 12 palavras que nascem no aparelho e nunca saem dele. Para começar, basta a digital: um lembrete fica na tela até a pessoa anotar as palavras. Este repositório tem só o código.

<p align="center"><img src="docs/telas/computador.jpg" width="820" alt="Tela Hoje no computador, ao entardecer: cidade colonial com bandeirinhas e, ao lado, a tarefa de agora e as próximas, numeradas"></p>

<table>
<tr>
<td><img src="docs/telas/porta.jpg" alt="Porta: criar a Central ou entrar com as 12 palavras"></td>
<td><img src="docs/telas/hoje.jpg" alt="Hoje: a tarefa para começar e as próximas, em ordem"></td>
<td><img src="docs/telas/passo-a-passo.jpg" alt="Passo a passo: trilha com 3 de 6 passos feitos"></td>
<td><img src="docs/telas/cidade.jpg" alt="Projetos: cada casa é um projeto"></td>
</tr>
<tr><td align="center"><b>Porta</b><br>Só abre com as 12 palavras</td><td align="center"><b>Hoje</b><br>O que fazer agora</td><td align="center"><b>Passo a passo</b><br>Lembra onde você parou</td><td align="center"><b>Cidade</b><br>Cada casa é um projeto</td></tr>
</table>

Quem chega pela primeira vez vê uma apresentação de quatro cenas, em que dá para tocar. Depois, o botão **?** de cada tela acende uma parte por vez e explica o que ela faz.

<table>
<tr>
<td><img src="docs/telas/cena-1.jpg" alt="Cena 1, de manhã: cada projeto é uma casa"></td>
<td><img src="docs/telas/cena-2.jpg" alt="Cena 2, de dia: a casa em obra mostra que o projeto está em andamento"></td>
<td><img src="docs/telas/cena-3.jpg" alt="Cena 3, à tarde: dois passos marcados viraram duas bandeirinhas"></td>
<td><img src="docs/telas/cena-4.jpg" alt="Cena 4, à noite: a lua é uma fechadura e só você tem a chave"></td>
</tr>
</table>

O céu acompanha a hora do dia, e cada tarefa feita vira uma bandeirinha na praça.

<p align="center"><img src="docs/telas/noite.jpg" width="820" alt="A mesma tela à noite, no modo escuro"></p>

<sub>Telas com dados inventados.</sub>

## Tarefas: mudar tudo à mão

Uma lista só, em quatro partes: **Fazer agora, Esta semana, Este mês** e **Quando der**. O número mostra a ordem. O nome da tarefa, ou os três pontos ao lado, abre tudo o que dá para fazer: editar, excluir, mudar a prioridade, adiar, pôr em primeiro e dividir em passos. O que foi excluído volta por Ajustes e cópia → **Ver excluídos**.

<table>
<tr>
<td><img src="docs/telas/tarefas.jpg" alt="Lista de tarefas no celular, numerada e separada por prioridade"></td>
<td><img src="docs/telas/tarefa.jpg" alt="Opções de uma tarefa: Já fiz, Editar, Excluir, quando fazer, adiar e dividir em passos"></td>
<td><img src="docs/telas/ordem.jpg" alt="Mudar a ordem: arrastar pelos três riscos ou usar as setas"></td>
<td><img src="docs/telas/organizar.jpg" alt="Organizar: uma tarefa por vez, e a pessoa só escolhe quando fazer"></td>
</tr>
<tr><td align="center"><b>Lista</b><br>Do mais importante ao menos</td><td align="center"><b>Uma tarefa</b><br>Editar, excluir, adiar</td><td align="center"><b>Ordem</b><br>Arrastar ou usar as setas</td><td align="center"><b>Organizar</b><br>Uma decisão por vez</td></tr>
</table>

| Tablet | Computador |
|---|---|
| <img src="docs/telas/tarefas-tablet.jpg" width="300" alt="Tarefas no tablet, em duas colunas"> | <img src="docs/telas/tarefas-computador.jpg" width="520" alt="Tarefas no computador, em quatro colunas"> |

A tela **Hoje** mostra as cinco primeiras. A regra está em [`src/ordem.js`](src/ordem.js): primeiro o que venceu ou vence hoje, depois a ordem da pessoa.

<sub>Telas da versão 1.5, com dados inventados.</sub>

## Perguntar a uma IA

No fim de cada tela, **Perguntar a uma IA** mostra um resumo pronto para colar em qualquer IA, mesmo sem conector: as tarefas abertas, os passo a passo em andamento e os projetos que ainda pedem algo. Nunca passa de 1.500 letras; se houver muita coisa, vão as mais urgentes e quantas ficaram de fora. O mapa do cofre, as ideias e os links não entram.

| Celular | Tablet | Computador |
|---|---|---|
| <img src="docs/telas/para-ia.jpg" width="200" alt="Resumo para IA no celular, com o botão Copiar o resumo"> | <img src="docs/telas/para-ia-tablet.jpg" width="280" alt="O mesmo resumo no tablet"> | <img src="docs/telas/para-ia-computador.jpg" width="420" alt="O mesmo resumo no computador"> |

## Como funciona

| Peça | Onde fica | Quem consegue ler |
|---|---|---|
| Página | GitHub Pages | Todo mundo. Não há dado pessoal nela |
| Conteúdo | No aparelho e em quatro servidores Nostr, dividido em 16 documentos | Só quem tem as 12 palavras (NIP-44) |
| As 12 palavras no aparelho | Armazenamento do navegador, trancadas com a digital (passkey com PRF) ou com uma senha | Quem passar pela digital ou pela senha |
| Itens enviados pelo Claude | Ramo `caixa` deste repositório, em envelopes trancados | Só quem tem as 12 palavras. Nem quem enviou reabre |

Cada campo guarda a hora em que mudou. Quando dois aparelhos se encontram, vale o campo mais novo, e nada se perde se um deles estava sem internet.

Com as mesmas 12 palavras, a Central volta em qualquer aparelho. Sem as palavras e sem os aparelhos, ninguém recupera.

## Limites que convém conhecer

- Todas as páginas de `digitalrobertlima.github.io` dividem o mesmo armazenamento do navegador. Por isso nada fica aberto nele, e a Central se recusa a abrir dentro de outra página ou aberta por uma. Ainda assim, **senhas, chaves e palavras de carteira não entram aqui**: a página tenta barrar.
- Quem controlar a conta do GitHub pode trocar o código da página. Mantenha a verificação em duas etapas.
- O que foi enviado, mesmo trancado, pode ficar guardado para sempre. Se as 12 palavras vazarem, o que já foi enviado pode ser lido.
- Os servidores públicos são gratuitos e não prometem guardar para sempre. O aparelho é a cópia principal, e "Baixar cópia" faz mais uma.
- O Claude põe itens, mas não lê a Central. Para contar o que mudou: Ajustes e cópia → **Copiar resumo**.

## Pôr itens na Central

`CODIGO` é o código público da Central (Ajustes e cópia → **Copiar código**). Ele só serve para trancar.

```bash
npm ci
node tools/caixa.mjs CODIGO /tmp/itens.json
```

```json
[
  { "coll": "guias", "id": "horta", "campos": { "titulo": "Montar a horta", "porque": "Um passo por vez.", "ordem": 1 } },
  { "coll": "passos", "id": "horta-01", "campos": { "guia": "horta", "titulo": "Comprar terra", "texto": "Um saco de 20 kg basta.", "aviso": "", "botao": "Ver a lista", "url": "https://example.com", "ordem": 1 } }
]
```

- **O arquivo com os itens fica fora deste repositório.**
- `paravoce` (coisas para abrir) e `tarefas` aparecem na mesma lista. A `prioridade` começa com o número da parte: `1. Urgente`, `2. Esta semana`, `3. Este mês`, `4. Sem pressa`.
- Coleções e campos: `CAMPOS`, em [`src/nucleo.js`](src/nucleo.js).
- Mande só os campos que quer mudar. O campo enviado agora vale mais que o antigo, então não mande `feito` sem querer.
- Para apagar um item: `{ "_x": true }`.

## Aplicativo Android

A pasta `android/` põe a página inteira dentro de um APK. Da internet só passam dados trancados.

- As 12 palavras ficam trancadas com uma chave do chip do celular, que só funciona depois da digital, do rosto ou do bloqueio de tela.
- Com as 12 palavras na tela, o Android não deixa tirar print.
- Pede só duas permissões: internet e digital. Nada vai para a cópia na nuvem do celular.
- Links abrem fora do aplicativo.
- A caixa de itens deste repositório não é lida, a não ser que a pessoa tenha o ajuste `caixa` na Central dela.

O fluxo **App Android** monta o APK, usa ele num Android simulado (`android/teste.mjs`) e guarda o resultado. Sem a chave de assinatura do dono, sai o "Central teste", que instala ao lado do aplicativo de verdade e não recebe atualização por cima.

## Mexer no código

```bash
npm ci
npm run build   # gera app.js e sw.js e troca a versão no index.html
npm test        # regras, criptografia e telas, com servidores simulados (precisa do Playwright)
node tools/fotos.mjs   # tira de novo as fotos deste README, com dados inventados
```

`app.js` e `sw.js` são gerados: mude `src/` e gere de novo. Os textos da apresentação e do botão **?** estão em `src/passeio.js`. Ao trocar um servidor, mude `src/config.js` e a linha `Content-Security-Policy` do `index.html`.

Código de terceiros dentro de `app.js`: nostr-tools (domínio público), @noble e @scure (MIT). Letras Figtree e Gabarito (SIL OFL 1.1), em `fontes/`.
