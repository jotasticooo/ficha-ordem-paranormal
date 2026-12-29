import { html, render, useState, useEffect, useMemo, useRef, Campo, sinal, limita } from "./comum.js";
import { calcula, novaFicha, novoId, rolaTeste, rolaDano } from "./regras.js";
import { local, nuvem, temNuvem, observaConteudo, limpaCodigo, eNpc } from "./loja.js";
import { PaginaFicha } from "./ficha.js";
import { PainelMestre } from "./mestre.js";

const rota = () => location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
const erroLogin = (e) => (/popup-closed|cancelled/.test(e.code) ? null : /unauthorized-domain/.test(e.code) ? "O endereço deste site não está autorizado no Firebase (veja o README)." : /popup-blocked/.test(e.code) ? "O navegador bloqueou a janela de login. Libere pop-ups e tente de novo." : "Não foi possível entrar. Tente de novo.");

function App() {
  const [r, setR] = useState(rota), [C, setC] = useState(null), [falhou, setFalhou] = useState(false);
  const [usuario, setUsuario] = useState(undefined), [aviso, setAviso] = useState(null), [rolagens, setRolagens] = useState([]);
  const tempo = useRef();
  const avisa = (t) => { if (!t) return; setAviso(t); clearTimeout(tempo.current); tempo.current = setTimeout(() => setAviso(null), 4500); };
  useEffect(() => { const f = () => { setR(rota()); scrollTo(0, 0); }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  useEffect(() => observaConteudo((c, e) => (e ? setFalhou(true) : (setC(c), setFalhou(false))), () => avisa("Conteúdo novo do RPG disponível nas fichas.")), []);
  useEffect(() => (temNuvem ? nuvem.usuario(setUsuario) : setUsuario(null)), []);

  // Dentro de uma mesa, as rolagens vão para todos (menos as escondidas).
  const mesa = temNuvem && usuario && r[0] === "mesa" && r[1] ? limpaCodigo(r[1]) : null;
  const [feed, setFeed] = useState([]), [aberto, setAberto] = useState(false), [entrou, setEntrou] = useState(0), [ocultas, setOcultas] = useState({ mesa: false, mestre: true });
  // Na área do mestre as rolagens começam escondidas.
  const area = r[2] === "mestre" || eNpc(r[2] || "") ? "mestre" : "mesa", escondida = ocultas[area], setEscondida = (v) => setOcultas((o) => ({ ...o, [area]: v }));
  const ctx = useRef({}); ctx.current = { mesa, escondida, aberto };
  useEffect(() => {
    setFeed([]); setRolagens([]); setOcultas({ mesa: false, mestre: true });
    if (!mesa) return;
    let vistas = null;
    return nuvem.rolagens(mesa, (l) => {
      const nova = vistas && l.find((x) => !vistas.has(x.id) && !x.minha);
      vistas = new Set(l.map((x) => x.id)); setFeed(l);
      if (nova && !ctx.current.aberto) avisa(`${nova.quem || nova.autor} rolou ${nova.nome}: ${nova.total}`);
    }, (e) => console.warn("Rolagens da campanha indisponíveis:", e.code || e));
  }, [mesa, usuario?.uid, entrou]);
  const quem = useRef("");
  const poe = (x) => {
    const { mesa: m, escondida: esc } = ctx.current, nova = { id: novoId(), em: Date.now(), quem: quem.current, minha: true, escondida: !!m && esc, ...x };
    setRolagens((l) => [nova, ...l].slice(0, 30)); setAberto(true);
    if (m && !esc) nuvem.publicaRolagem(m, nova).catch((e) => { console.error(e); avisa("A mesa não recebeu esta rolagem. Só você está vendo."); });
  };
  const publicas = new Set(feed.map((x) => x.id)), minhas = new Map(rolagens.map((x) => [x.id, x]));
  const lista = [...rolagens.filter((x) => !publicas.has(x.id)), ...feed.map((x) => ({ ...x, dano: minhas.get(x.id)?.dano, mult: minhas.get(x.id)?.mult }))].sort((a, b) => b.em - a.em).slice(0, 30);
  const rola = useMemo(() => ({
    quem,
    livre(expr) {
      const e = expr.replace(/\s+/g, "");
      if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/i.test(e) || !/d/i.test(e)) return avisa("Escreva os dados assim: 2d6+3");
      const t = rolaDano(e); poe({ nome: e.toLowerCase(), total: t.total, det: t.rolagens.join(", "), critico: false });
    },
    teste(nome, dados, bonus) { const t = rolaTeste(dados, bonus); poe({ nome, total: t.total, det: `${t.rolagens.join(", ")}${t.pior ? " (fica o pior)" : ""}${bonus ? " " + sinal(bonus) : ""}`, critico: t.natural === 20 }); },
    ataque(nome, dados, bonus, arma) {
      const t = rolaTeste(dados, bonus), critico = t.natural >= arma.margem;
      poe({ nome: "Ataque: " + nome, total: t.total, critico, det: `${t.rolagens.join(", ")} ${sinal(bonus)}`, dano: arma.dano && (() => rola.dano(nome, arma.dano, arma.fixo, critico ? arma.mult : 1, arma.tipo)), mult: critico ? arma.mult : 0 });
    },
    dano(nome, expr, fixo, mult, tipo) { const t = rolaDano(expr, fixo, mult); poe({ nome: "Dano: " + nome, total: t.total, det: `${t.rolagens.join(", ")}${fixo ? " " + sinal(fixo) : ""}${mult > 1 ? `, crítico x${mult}` : ""}${tipo ? ", " + tipo : ""}` }); },
  }), []);

  let pagina;
  if (falhou) pagina = html`<div class="aviso-pagina"><h1>As regras não carregaram</h1><p>Confira sua internet e recarregue a página. Suas fichas continuam salvas.</p><button type="button" onClick=${() => location.reload()}>Recarregar</button></div>`;
  else if (!C) pagina = html`<p class="carregando">Abrindo o arquivo…</p>`;
  else if (r[0] === "ficha") pagina = html`<${PaginaFicha} key=${r[1]} onde="local" id=${r[1]} C=${C} rola=${rola} avisa=${avisa} />`;
  else if (r[0] === "mesa" && r[1]) {
    if (!temNuvem) pagina = html`<div class="aviso-pagina"><h1>Mesa ao vivo desligada</h1><p>Este site ainda não foi conectado ao Firebase.</p><a class="botao" href="#/">Voltar às fichas</a></div>`;
    else if (usuario === undefined) pagina = html`<p class="carregando">Entrando…</p>`;
    else if (!usuario) pagina = html`<div class="aviso-pagina"><h1>Entre para ver a campanha</h1><p>Depois do login você cai direto nela.</p><${Entrar} avisa=${avisa} /></div>`;
    else if (r[2] && r[2] !== "mestre") pagina = html`<p class="volta"><a href=${`#/mesa/${r[1]}${eNpc(r[2]) ? "/mestre" : ""}`}>Voltar à campanha</a></p><${PaginaFicha} key=${r[2]} onde=${r[1]} id=${r[2]} C=${C} rola=${rola} avisa=${avisa} />`;
    else pagina = html`<${PaginaMesa} key=${r[1]} codigo=${limpaCodigo(r[1])} aba=${r[2]} vista=${r[3]} sub=${r[4]} rola=${rola} C=${C} avisa=${avisa} aoEntrar=${() => setEntrou((n) => n + 1)} />`;
  } else pagina = html`<${Inicio} C=${C} usuario=${usuario} avisa=${avisa} />`;

  return html`<header class="topo"><a href="#/" class="marca-site">Arquivo da Ordem</a><div>
      ${usuario && html`<span class="quem">${usuario.nome}</span><button type="button" class="leve" onClick=${() => nuvem.sai()}>Sair</button>`}
      <${Tema} /></div></header>
    <main>${pagina}</main>
    <footer class="rodape">Projeto de fã, sem ligação com a Jambô Editora. Ordem Paranormal RPG pertence aos seus autores. Tenha os livros para consultar os textos completos.</footer>
    ${C && (aberto ? html`<${Rolagens} lista=${lista} rola=${rola} mesa=${mesa} escondida=${escondida} setEscondida=${setEscondida} fecha=${() => setAberto(false)} />`
      : html`<button type="button" class="forte abre-dados" onClick=${() => setAberto(true)}>Dados</button>`)}
    <div class="avisos" role="status">${aviso && html`<p>${aviso}</p>`}</div>`;
}

function Tema() {
  const escuroSistema = matchMedia("(prefers-color-scheme: dark)").matches;
  const [t, setT] = useState(document.documentElement.dataset.tema || (escuroSistema ? "escuro" : "claro"));
  const outro = t === "escuro" ? "claro" : "escuro";
  return html`<button type="button" class="leve" onClick=${() => { document.documentElement.dataset.tema = outro; try { localStorage.setItem("ordem:tema", outro); } catch {} setT(outro); }}>Tema ${outro}</button>`;
}

function Rolagens({ lista: [a, ...resto], rola, mesa, escondida, setEscondida, fecha }) {
  const [expr, setExpr] = useState("");
  const dono = (x) => (mesa ? (x.minha && !x.quem ? "Você" : x.quem || x.autor) + (x.escondida ? " (só você vê)" : "") : x.quem);
  return html`<aside class="rolagens" aria-label="Dados">
    <div class="rolagens-topo"><strong>${mesa ? "Dados da mesa" : "Dados"}</strong><button type="button" class="leve" onClick=${fecha}>Fechar</button></div>
    <div aria-live="polite">${a ? html`<div class=${"rolagem" + (a.critico ? " critico" : "")} key=${a.id}><div>${dono(a) && html`<small>${dono(a)}</small>`}<span>${a.nome}</span><small>${a.det}</small></div><strong>${a.total}</strong></div>` : html`<p class="nota">Nenhuma rolagem ainda.</p>`}</div>
    ${a?.dano && html`<button type="button" class="forte largo" onClick=${a.dano}>${a.mult ? `Acerto crítico: rolar dano x${a.mult}` : "Rolar dano"}</button>`}
    ${resto.length > 0 && html`<ul>${resto.map((x) => html`<li key=${x.id}><span>${dono(x) ? dono(x) + ": " : ""}${x.nome}</span><b class=${x.critico ? "carimbo" : ""}>${x.total}</b></li>`)}</ul>`}
    <div class="dados-livres">${[4, 6, 8, 10, 12, 20, 100].map((n) => html`<button type="button" onClick=${() => rola.livre("1d" + n)}>d${n}</button>`)}</div>
    <form onSubmit=${(e) => { e.preventDefault(); rola.livre(expr); }}><input type="text" aria-label="Outros dados" placeholder="Ex.: 2d6+3" value=${expr} onInput=${(e) => setExpr(e.target.value)} /><button>Rolar</button></form>
    ${mesa && html`<label class="marca"><input type="checkbox" checked=${escondida} onChange=${(e) => setEscondida(e.target.checked)} /> Rolar escondido</label>`}
  </aside>`;
}

function Entrar({ avisa }) {
  return html`<button type="button" class="forte" onClick=${() => nuvem.entra().catch((e) => { console.error(e); avisa(erroLogin(e)); })}>Entrar com Google</button>`;
}

function Inicio({ C, usuario, avisa }) {
  const [fichas, setFichas] = useState(local.lista), arq = useRef();
  useEffect(() => local.observa(() => setFichas(local.lista())), []);
  const nova = () => { try { location.hash = "#/ficha/" + local.cria(novaFicha()); } catch { avisa("O navegador não deixou salvar. Saia do modo anônimo ou libere espaço."); } };
  const importa = async (e) => {
    const file = e.target.files[0]; e.target.value = ""; if (!file) return;
    try { const d = JSON.parse(await file.text()); if (!d || !d.atributos) throw 0; location.hash = "#/ficha/" + local.cria(d); }
    catch { avisa("Esse arquivo não é uma ficha baixada deste site."); }
  };
  return html`<section class="inicio">
    <div class="bloco-topo"><h1>Fichas</h1><div class="acoes"><button type="button" onClick=${() => arq.current.click()}>Importar cópia</button><button type="button" class="forte" onClick=${nova}>Nova ficha</button></div></div>
    <input ref=${arq} type="file" accept=".json,application/json" hidden onChange=${importa} />
    ${!fichas.length && html`<p class="vazio">Nenhuma ficha neste navegador. Crie a primeira: escolha classe, origem e atributos, e o site calcula o resto.</p>`}
    <ul class="cartoes">${fichas.map(({ id, ficha }) => html`<li key=${id}><a href=${"#/ficha/" + id}><${Resumo} r=${calcula(ficha, C)} /></a></li>`)}</ul>
    <h2>Campanhas</h2>
    ${!temNuvem ? html`<p class="vazio">A campanha ao vivo ainda não foi ligada neste site. O dono do site encontra o passo a passo no README.</p>`
      : usuario === undefined ? html`<p class="vazio">Verificando login…</p>`
      : !usuario ? html`<div class="vazio"><p>Entre para o mestre e os jogadores verem as fichas mudando ao mesmo tempo.</p><${Entrar} avisa=${avisa} /></div>`
      : html`<${Mesas} key=${usuario.uid} avisa=${avisa} />`}
  </section>`;
}

function Resumo({ r }) {
  const f = r.ficha, ks = f.semSanidade ? ["pv", "pd"] : ["pv", "san", "pe"];
  return html`<strong>${f.nome || "Agente sem nome"}</strong><small>${[r.classe?.nome || "Sem classe", r.sobrevivente ? "Estágio " + r.nivel : f.nex + "%", r.origem?.nome || f.origemNome].filter(Boolean).join(" · ")}</small>
    <span class="mini-barras">${ks.map((k) => html`<span class=${"r-" + k}><i style=${{ width: (r.max[k] ? limita((r.atual[k] / r.max[k]) * 100, 0, 100) : 0) + "%" }}></i><b>${k.toUpperCase()} ${r.atual[k]}/${r.max[k]}</b></span>`)}</span>`;
}

function Mesas({ avisa }) {
  const [mesas, setMesas] = useState(null), [nome, setNome] = useState(""), [cod, setCod] = useState(""), [ocupado, setOcupado] = useState(false);
  useEffect(() => nuvem.mesas(setMesas, (e) => { console.error(e); avisa("Não foi possível carregar suas campanhas."); }), []);
  const faz = (fn) => async (e) => {
    e.preventDefault(); setOcupado(true);
    try { location.hash = "#/mesa/" + (await fn()); } catch (x) { console.error(x); avisa(x.code ? "Não deu certo. Confira a internet e tente de novo." : x.message); }
    setOcupado(false);
  };
  return html`<ul class="cartoes">${(mesas || []).map((m) => html`<li key=${m.codigo}><a href=${"#/mesa/" + m.codigo}><strong>${m.nome}</strong><small>Código ${m.codigo}</small></a></li>`)}</ul>
    <div class="formularios">
      <form onSubmit=${faz(() => nuvem.entraMesa(cod))}><${Campo} rotulo="Código ou link da campanha"><input type="text" required value=${cod} onInput=${(e) => setCod(e.target.value)} /></${Campo}><button disabled=${ocupado}>Entrar na campanha</button></form>
      <form onSubmit=${faz(() => nuvem.criaMesa(nome.trim() || "Campanha sem nome"))}><${Campo} rotulo="Nome da nova campanha"><input type="text" required maxlength="80" value=${nome} onInput=${(e) => setNome(e.target.value)} /></${Campo}><button disabled=${ocupado}>Criar campanha como mestre</button></form>
    </div>`;
}

function PaginaMesa({ codigo, aba, vista, sub, rola, C, avisa, aoEntrar }) {
  const [m, setM] = useState(null), [falha, setFalha] = useState(null), [tentou, setTentou] = useState(0);
  useEffect(() => { setFalha(null); return nuvem.mesa(codigo, setM, setFalha); }, [codigo, tentou]);
  const roda = async (fn, msg) => { try { await fn(); } catch (e) { console.error(e); avisa(e.code ? msg : e.message); } };
  if (falha) return html`<div class="aviso-pagina"><h1>Entrar nesta campanha?</h1><p>Você ainda não participa da campanha ${codigo}.</p><div class="acoes"><button type="button" class="forte" onClick=${() => roda(async () => { await nuvem.entraMesa(codigo); setTentou((n) => n + 1); aoEntrar(); }, "Não foi possível entrar na campanha.")}>Entrar na campanha</button><a class="botao" href="#/">Voltar</a></div></div>`;
  if (!m) return html`<p class="carregando">Abrindo a campanha…</p>`;
  const minhas = local.lista();
  const envia = (ficha) => roda(async () => { location.hash = `#/mesa/${codigo}/${await nuvem.enviaFicha(codigo, ficha)}`; }, "Não foi possível levar a ficha para a campanha.");
  const copia = () => navigator.clipboard.writeText(`${location.origin}${location.pathname}#/mesa/${codigo}`).then(() => avisa("Link da campanha copiado."), () => avisa("Código da campanha: " + codigo));
  return html`<section class="inicio">
    <div class="bloco-topo"><div><h1>${m.mesa.nome}</h1><p class="nota">Código ${codigo} · ${m.membros.map((x) => x.nome + (x.uid === m.mesa.mestre ? " (mestre)" : "")).join(", ")}</p></div>
      <div class="acoes"><button type="button" onClick=${copia}>Copiar convite</button>${!m.souMestre && html`<button type="button" class="leve" onClick=${() => confirm("Sair desta campanha? Suas fichas continuam nela.") && roda(async () => { await nuvem.saiMesa(codigo); location.hash = "#/"; }, "Não foi possível sair.")}>Sair da campanha</button>`}</div></div>
    ${m.souMestre && html`<nav class="abas" aria-label="Partes da campanha"><a class="botao" href=${"#/mesa/" + codigo} aria-current=${aba ? undefined : "page"}>Mesa</a><a class="botao" href=${`#/mesa/${codigo}/mestre`} aria-current=${aba ? "page" : undefined}>Mestre</a></nav>`}
    ${m.souMestre && aba === "mestre" ? html`<${PainelMestre} codigo=${codigo} vista=${vista} sub=${sub} rola=${rola} fichas=${m.fichas} C=${C} avisa=${avisa} />` : html`
    ${!m.fichas.length && html`<p class="vazio">Nenhuma ficha na campanha. Crie uma aqui ou traga uma que já existe.</p>`}
    <ul class="cartoes mesa">${m.fichas.map((x) => { const r = calcula(x.ficha, C), conds = Object.keys(x.ficha.condicoes);
      return html`<li key=${x.id}><a href=${`#/mesa/${codigo}/${x.id}`}><${Resumo} r=${r} /><small>${x.donoNome} · Defesa ${r.defesa} · Percepção ${r.per.percepcao.dados}d20${sinal(r.per.percepcao.bonus)}</small>${conds.length > 0 && html`<em>${conds.join(", ")}</em>`}</a></li>`; })}</ul>
    <h2>Levar ficha para a campanha</h2>
    <div class="acoes"><button type="button" class="forte" onClick=${() => envia(novaFicha())}>Criar ficha nova</button>${minhas.map(({ id, ficha }) => html`<button type="button" key=${id} onClick=${() => envia(ficha)}>Copiar ${ficha.nome || "agente sem nome"}</button>`)}</div>
    <p class="nota">A cópia vira a ficha da campanha. A original continua no seu navegador, sem acompanhar as mudanças.</p>`}
  </section>`;
}

const raiz = document.getElementById("app");
raiz.textContent = "";
render(html`<${App} />`, raiz);
