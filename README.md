# Central

Painel pessoal de projetos, tarefas, ideias e passo a passo. Abre no celular e no computador, funciona sem internet e não precisa de conta nem de servidor próprio.

**A página é pública. O conteúdo não.** Tudo o que é pessoal fica trancado e só abre com 12 palavras que nascem no aparelho e nunca saem dele. Este repositório tem só o código.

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
- Coleções e campos: `CAMPOS`, em [`src/nucleo.js`](src/nucleo.js).
- Mande só os campos que quer mudar. O campo enviado agora vale mais que o antigo, então não mande `feito` sem querer.
- Para apagar um item: `{ "_x": true }`.

## Mexer no código

```bash
npm ci
npm run build   # gera app.js e sw.js e troca a versão no index.html
npm test        # regras, criptografia e telas, com servidores simulados (precisa do Playwright)
```

`app.js` e `sw.js` são gerados: mude `src/` e gere de novo. Ao trocar um servidor, mude `src/config.js` e a linha `Content-Security-Policy` do `index.html`.

Código de terceiros dentro de `app.js`: nostr-tools (domínio público), @noble e @scure (MIT). Letras Figtree e Gabarito (SIL OFL 1.1), em `fontes/`.
