import { html, render, useState, useEffect, useMemo, useRef, Campo, sinal, limita } from "./comum.js";
import { calcula, novaFicha, normaliza, rolaTeste, rolaDano } from "./regras.js";
import { local, nuvem, temNuvem, observaConteudo, limpaCodigo } from "./loja.js";
import { PaginaFicha } from "./ficha.js";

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

  const poe = (x) => setRolagens((l) => [{ id: Math.random(), ...x }, ...l].slice(0, 12));
  const rola = useMemo(() => ({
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
    else if (!usuario) pagina = html`<div class="aviso-pagina"><h1>Entre para ver a mesa</h1><p>Depois do login você cai direto nela.</p><${Entrar} avisa=${avisa} /></div>`;
    else if (r[2]) pagina = html`<p class="volta"><a href=${"#/mesa/" + r[1]}>Voltar à mesa</a></p><${PaginaFicha} key=${r[2]} onde=${r[1]} id=${r[2]} C=${C} rola=${rola} avisa=${avisa} />`;
    else pagina = html`<${PaginaMesa} key=${r[1]} codigo=${limpaCodigo(r[1])} C=${C} avisa=${avisa} />`;
  } else pagina = html`<${Inicio} C=${C} usuario=${usuario} avisa=${avisa} />`;

  return html`<header class="topo"><a href="#/" class="marca-site">Arquivo da Ordem</a><div>
      ${usuario && html`<span class="quem">${usuario.nome}</span><button type="button" class="leve" onClick=${() => nuvem.sai()}>Sair</button>`}
      <${Tema} /></div></header>
    <main>${pagina}</main>
    <footer class="rodape">Projeto de fã, sem ligação com a Jambô Editora. Ordem Paranormal RPG pertence aos seus autores. Tenha os livros para consultar os textos completos.</footer>
    ${rolagens.length > 0 && html`<${Rolagens} lista=${rolagens} limpa=${() => setRolagens([])} />`}
    <div class="avisos" role="status">${aviso && html`<p>${aviso}</p>`}</div>`;
}

function Tema() {
  const escuroSistema = matchMedia("(prefers-color-scheme: dark)").matches;
  const [t, setT] = useState(document.documentElement.dataset.tema || (escuroSistema ? "escuro" : "claro"));
  const outro = t === "escuro" ? "claro" : "escuro";
  return html`<button type="button" class="leve" onClick=${() => { document.documentElement.dataset.tema = outro; try { localStorage.setItem("ordem:tema", outro); } catch {} setT(outro); }}>Tema ${outro}</button>`;
}

function Rolagens({ lista: [a, ...resto], limpa }) {
  return html`<aside class="rolagens" aria-label="Rolagens" aria-live="polite">
    <div class=${"rolagem" + (a.critico ? " critico" : "")} key=${a.id}><div><span>${a.nome}</span><small>${a.det}</small></div><strong>${a.total}</strong></div>
    ${a.dano && html`<button type="button" class="forte largo" onClick=${a.dano}>${a.mult ? `Acerto crítico: rolar dano x${a.mult}` : "Rolar dano"}</button>`}
    ${resto.length > 0 && html`<details><summary>Anteriores</summary><ul>${resto.map((x) => html`<li key=${x.id}><span>${x.nome}</span><b>${x.total}</b></li>`)}</ul></details>`}
    <button type="button" class="leve" onClick=${limpa}>Fechar</button>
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
    <h2>Mesas</h2>
    ${!temNuvem ? html`<p class="vazio">A mesa ao vivo ainda não foi ligada neste site. O dono do site encontra o passo a passo no README.</p>`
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
  useEffect(() => nuvem.mesas(setMesas, (e) => { console.error(e); avisa("Não foi possível carregar suas mesas."); }), []);
  const faz = (fn) => async (e) => {
    e.preventDefault(); setOcupado(true);
    try { location.hash = "#/mesa/" + (await fn()); } catch (x) { console.error(x); avisa(x.code ? "Não deu certo. Confira a internet e tente de novo." : x.message); }
    setOcupado(false);
  };
  return html`<ul class="cartoes">${(mesas || []).map((m) => html`<li key=${m.codigo}><a href=${"#/mesa/" + m.codigo}><strong>${m.nome}</strong><small>Código ${m.codigo}</small></a></li>`)}</ul>
    <div class="formularios">
      <form onSubmit=${faz(() => nuvem.entraMesa(cod))}><${Campo} rotulo="Código ou link da mesa"><input type="text" required value=${cod} onInput=${(e) => setCod(e.target.value)} /></${Campo}><button disabled=${ocupado}>Entrar na mesa</button></form>
      <form onSubmit=${faz(() => nuvem.criaMesa(nome.trim() || "Mesa sem nome"))}><${Campo} rotulo="Nome da nova mesa"><input type="text" required maxlength="80" value=${nome} onInput=${(e) => setNome(e.target.value)} /></${Campo}><button disabled=${ocupado}>Criar mesa como mestre</button></form>
    </div>`;
}

function PaginaMesa({ codigo, C, avisa }) {
  const [m, setM] = useState(null), [falha, setFalha] = useState(null), [tentou, setTentou] = useState(0);
  useEffect(() => { setFalha(null); return nuvem.mesa(codigo, setM, setFalha); }, [codigo, tentou]);
  const roda = async (fn, msg) => { try { await fn(); } catch (e) { console.error(e); avisa(e.code ? msg : e.message); } };
  if (falha) return html`<div class="aviso-pagina"><h1>Entrar nesta mesa?</h1><p>Você ainda não participa da mesa ${codigo}.</p><div class="acoes"><button type="button" class="forte" onClick=${() => roda(async () => { await nuvem.entraMesa(codigo); setTentou((n) => n + 1); }, "Não foi possível entrar na mesa.")}>Entrar na mesa</button><a class="botao" href="#/">Voltar</a></div></div>`;
  if (!m) return html`<p class="carregando">Abrindo a mesa…</p>`;
  const minhas = local.lista();
  const envia = (ficha) => roda(async () => { location.hash = `#/mesa/${codigo}/${await nuvem.enviaFicha(codigo, ficha)}`; }, "Não foi possível levar a ficha para a mesa.");
  const altera = (x, r, k, n) => { const v = limita(r.atual[k] + n, 0, r.max[k]); return roda(() => nuvem.mudaFicha(codigo, x.id, [{ caminho: ["atual", k], valor: v === r.max[k] ? null : v }]), "Não foi possível mudar a ficha."); };
  const copia = () => navigator.clipboard.writeText(`${location.origin}${location.pathname}#/mesa/${codigo}`).then(() => avisa("Link da mesa copiado."), () => avisa("Código da mesa: " + codigo));
  return html`<section class="inicio">
    <div class="bloco-topo"><div><h1>${m.mesa.nome}</h1><p class="nota">Código ${codigo} · ${m.membros.map((x) => x.nome + (x.uid === m.mesa.mestre ? " (mestre)" : "")).join(", ")}</p></div>
      <div class="acoes"><button type="button" onClick=${copia}>Copiar convite</button>${!m.souMestre && html`<button type="button" class="leve" onClick=${() => confirm("Sair desta mesa? Suas fichas continuam nela.") && roda(async () => { await nuvem.saiMesa(codigo); location.hash = "#/"; }, "Não foi possível sair.")}>Sair da mesa</button>`}</div></div>
    ${!m.fichas.length && html`<p class="vazio">Nenhuma ficha na mesa. Crie uma aqui ou traga uma que já existe.</p>`}
    <ul class="cartoes mesa">${m.fichas.map((x) => { const r = calcula(x.ficha, C), conds = Object.keys(x.ficha.condicoes), k3 = x.ficha.semSanidade ? ["pv", "pd"] : ["pv", "san", "pe"];
      return html`<li key=${x.id}><a href=${`#/mesa/${codigo}/${x.id}`}><${Resumo} r=${r} /><small>${x.donoNome} · Defesa ${r.defesa} · Percepção ${r.per.percepcao.dados}d20${sinal(r.per.percepcao.bonus)}</small>${conds.length > 0 && html`<em>${conds.join(", ")}</em>`}</a>
        ${m.souMestre && html`<div class="mestre">${k3.map((k) => html`<span><b>${k.toUpperCase()}</b>${[-5, -1, 1, 5].map((n) => html`<button type="button" aria-label=${`${k.toUpperCase()} de ${x.ficha.nome || "agente"}: ${sinal(n)}`} onClick=${() => altera(x, r, k, n)}>${sinal(n)}</button>`)}</span>`)}</div>`}</li>`; })}</ul>
    <h2>Levar ficha para a mesa</h2>
    <div class="acoes"><button type="button" class="forte" onClick=${() => envia(novaFicha())}>Criar ficha nova</button>${minhas.map(({ id, ficha }) => html`<button type="button" key=${id} onClick=${() => envia(ficha)}>Copiar ${ficha.nome || "agente sem nome"}</button>`)}</div>
    <p class="nota">A cópia vira a ficha da mesa. A original continua no seu navegador, sem acompanhar as mudanças.</p>
  </section>`;
}

const raiz = document.getElementById("app");
raiz.textContent = "";
render(html`<${App} />`, raiz);
