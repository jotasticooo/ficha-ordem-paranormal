# Arquivo da Ordem

Fichas de personagem para Ordem Paranormal RPG (livro básico e Sobrevivendo ao Horror), em português.

- **Calcula sozinho:** PV, PE, Sanidade, Defesa, perícias, DT, carga e patente mudam junto com NEX, classe, origem, trilha e equipamento.
- **Salva sozinho** a cada mudança.
- **Ao vivo:** mestre e jogadores veem as fichas mudando na hora (precisa do Firebase, abaixo).
- **Campanhas:** cada uma é uma pasta separada, com seus jogadores, NPCs, monstros em cena e sessões.
- **Aba do mestre:** os jogadores não veem nem conseguem ler.
  - **Fichas:** todos os jogadores e os NPCs que o mestre criar, editáveis.
  - **Monstros:** ameaças dos livros e as criadas pelo mestre; quantas de cada estão em cena, com PV, estado, condições e anotação de cada uma.
  - **Combate:** iniciativa, turnos e rodadas. **Testes secretos:** uma perícia rolada por todos.
  - **Sessões:** anotações por sessão. Assuntos em aberto, onde pararam e o estado dos agentes passam sozinhos para a próxima.
- **Dados:** clique em perícia, atributo ou arma, ou use o botão "Dados". Dentro da campanha, todos veem a rolagem na hora; "Rolar escondido" mostra só para quem rolou.
- **Conteúdo atualizável:** as fichas abertas recebem o que você publicar em `dados/conteudo.json`.

## Colocar no ar (GitHub Pages)

No repositório: **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**. Em alguns minutos o endereço aparece nessa mesma página. Na conta gratuita do GitHub, o Pages exige repositório público.

## Ligar a campanha ao vivo (Firebase, plano gratuito)

1. Em <https://console.firebase.google.com>, crie um projeto.
2. **Authentication → Sign-in method:** ative **Google**.
3. **Authentication → Settings → Authorized domains:** adicione `SEU-USUARIO.github.io`.
4. **Firestore Database:** crie o banco em modo de produção. Na aba **Rules**, cole todo o arquivo `firestore.rules` e publique.
5. **Configurações do projeto → Seus apps → Web:** registre um app e copie o objeto `firebaseConfig`.
6. Em `config.js`, troque `null` por esse objeto:

```js
export default {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  appId: "...",
};
```

Esses valores podem ficar públicos: quem protege as fichas são as regras do passo 4. Não pule esse passo.

O mestre cria a campanha e manda o convite. Quem tem o convite entra e vê todas as fichas; cada jogador edita só as suas, e o mestre edita todas.

## Adicionar conteúdo novo

Edite `dados/conteudo.json` pelo próprio GitHub. Quem estiver com o site aberto recebe em até uns 15 minutos, ou ao voltar para a aba. Se o arquivo tiver erro, o site mantém o conteúdo anterior.

Exemplo de origem:

```json
{"id": "faroleiro", "nome": "Faroleiro", "fonte": "casa", "pericias": ["percepcao", "vontade"], "poder": "Luz Constante", "resumo": "O que o poder faz.", "efeitos": {"defesa": 1}}
```

Efeitos que o site calcula: `pv`, `pvNivel`, `peNivel`, `sanNivel`, `defesa`, `carga`, `limitePe`, `danoCorpo`, `danoFogo`, `pericias` (ex.: `{"luta": 2}`) e `treina` (ex.: `["crime"]`). Os que terminam em `Nivel` valem por cada 5% de NEX.

As ameaças ficam em `dados/ameacas.json`, uma por linha: copie uma e troque os valores. Testes são escritos como `3d20+10`. Para uma ameaça só da sua campanha, use o botão "Criar ameaça".

## Testar no computador

```bash
npm run dev
```

```bash
npm test
```

## Créditos

Projeto de fã, não oficial e sem fins lucrativos. Ordem Paranormal RPG pertence aos seus autores e à Jambô Editora. O site traz nomes, números e resumos próprios, sem os textos dos livros.

`dados/ameacas.json` traz os números das ameaças, os nomes das habilidades e a página do livro, sem as descrições.

Parte dos dados de `dados/conteudo.json` foi adaptada de [ordemparanormal_fvtt](https://github.com/SouOWendel/ordemparanormal_fvtt), sob [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.pt-br); esse arquivo segue a mesma licença. Bibliotecas: Preact e HTM, Firebase. Fonte Barlow (SIL OFL).
