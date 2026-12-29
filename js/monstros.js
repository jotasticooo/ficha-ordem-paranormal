// Aba de monstros do mestre: catálogo, quem está em cena e a ficha de cada ameaça.
import { html, useState, useEffect, Campo, Texto, Numero, Passo, sinal, semAcento } from "./comum.js";
import { ATRIBUTOS, novoId, leTeste, leCritico, estadoAmeaca, poeEmCena, tiraDeCena } from "./regras.js";
import { Recurso } from "./ficha.js";

const ACOES = ["Passiva", "Livre", "Movimento", "Padrão", "Completa", "Reação"];
const ELEMENTOS = ["Sangue", "Morte", "Conhecimento", "Energia", "Medo"];
const TESTES = [["percepcao", "Percepção"], ["iniciativa", "Iniciativa"], ["fortitude", "Fortitude"], ["reflexos", "Reflexos"], ["vontade", "Vontade"]];
export const escreveTeste = (t) => { const x = leTeste(t); return x ? `${x.dados || 2}d20${x.dados ? "" : " (fica o pior)"}${x.bonus ? sinal(x.bonus) : ""}` : "—"; };
const emCena = (painel, base) => Object.entries(painel.combate.lista).filter(([, x]) => !x.ficha && (!base || x.base === base)).map(([uid, x]) => ({ uid, ...x }));

export function Monstros({ codigo, painel, muda, ameacas, C, rola, sub, avisa }) {
  if (!ameacas) return html`<p class="carregando">Abrindo os monstros…</p>`;
  const todas = [...Object.entries(painel.ameacas).map(([id, x]) => ({ ...x, id, minha: true })), ...ameacas];
  const p = { codigo, painel, muda, C, rola, avisa, todas };
  if (!sub) return html`<${Lista} ...${p} />`;
  const a = todas.find((x) => x.id === sub);
  return a ? html`<${Pagina} key=${a.id} ...${p} a=${a} />` : html`<p class="vazio">Esta ameaça foi apagada. <a href=${`#/mesa/${codigo}/mestre/monstros`}>Ver todas</a></p>`;
}

const novaAmeaca = (nome) => ({ nome, tipo: "Criatura", fonte: "casa", vd: 20, tamanho: "Médio", elementos: [], atributos: { AGI: 1, FOR: 1, INT: 1, PRE: 1, VIG: 1 }, percepcao: "1d20+0", iniciativa: "1d20+0", fortitude: "1d20+0", reflexos: "1d20+0", vontade: "1d20+0", defesa: 15, pv: 20, deslocamento: "9m", ataques: [], habilidades: [] });

function Lista({ codigo, painel, muda, C, todas }) {
  const [busca, setBusca] = useState(""), [filtro, setFiltro] = useState("todas"), [ordem, setOrdem] = useState("nome");
  const cena = emCena(painel), q = semAcento(busca), quantos = (id) => cena.filter((x) => x.base === id).length;
  const passa = (x) => filtro === "todas" || (filtro === "cena" ? quantos(x.id) > 0 : filtro === "minhas" ? x.minha : x.tipo === filtro || x.elementos.includes(filtro));
  const achadas = todas.filter((x) => passa(x) && semAcento(x.nome).includes(q)).sort((a, b) => (ordem === "vd" && a.vd - b.vd) || a.nome.localeCompare(b.nome, "pt-BR"));
  const cria = () => { const id = novoId(); muda((x) => { x.ameacas[id] = novaAmeaca(busca.trim() || "Nova ameaça"); }); location.hash = `#/mesa/${codigo}/mestre/monstros/${id}/editar`; };
  return html`<section class="secao"><div class="bloco-topo"><h2>Em cena${cena.length ? ` (${cena.length})` : ""}</h2>
      ${cena.length > 0 && html`<button type="button" class="leve" onClick=${() => confirm("Tirar todas as ameaças de cena? Os PV e as condições delas se perdem.") && muda((x) => { for (const u of cena) delete x.combate.lista[u.uid]; })}>Tirar todas</button>`}</div>
      ${!cena.length && html`<p class="vazio">Nenhuma ameaça em cena. Escolha abaixo quantas de cada estão em uso.</p>`}
      <${EmCena} lista=${cena} ...${{ codigo, muda, C, todas }} /></section>
    <section class="bloco"><div class="bloco-topo"><h2>Todas as ameaças</h2><button type="button" onClick=${cria}>Criar ameaça</button></div>
      <div class="catalogo-topo"><input type="search" placeholder="Buscar pelo nome" aria-label="Buscar ameaça" value=${busca} onInput=${(e) => setBusca(e.target.value)} />
        <select aria-label="Mostrar" value=${filtro} onChange=${(e) => setFiltro(e.target.value)}><option value="todas">Todas</option><option value="cena">Só as que estão em cena</option><option value="minhas">Criadas por mim</option>
          <optgroup label="Tipo"><option value="Criatura">Criatura</option><option value="Pessoa">Pessoa</option><option value="Animal">Animal</option></optgroup><optgroup label="Elemento">${ELEMENTOS.slice(0, 4).map((e) => html`<option value=${e}>${e}</option>`)}</optgroup></select>
        <select aria-label="Ordenar" value=${ordem} onChange=${(e) => setOrdem(e.target.value)}><option value="nome">Por nome</option><option value="vd">Por VD</option></select></div>
      <ul class="ameacas">${achadas.map((x) => { const n = quantos(x.id); return html`<li key=${x.id} class=${n ? "usada" : ""}>
        <a href=${`#/mesa/${codigo}/mestre/monstros/${x.id}`}><strong>${x.nome}</strong><small>${["VD " + x.vd, x.elementos.join(" e ") || x.tipo, "PV " + x.pv, "Defesa " + (x.defesa ?? "—"), x.minha && "criada por você"].filter(Boolean).join(" · ")}</small></a>
        <${Passo} valor=${n} min=${0} max=${30} rotulo=${x.nome + " em cena"} muda=${(v) => muda((p) => { p.combate = ajusta(p.combate, x, v); })} /></li>`; })}
        ${!achadas.length && html`<li class="vazio">Nenhuma ameaça encontrada.</li>`}</ul></section>`;
}
const ajusta = (combate, ameaca, n) => { const tem = Object.values(combate.lista).filter((x) => x.base === ameaca.id).length; return n > tem ? poeEmCena(combate, ameaca, n - tem) : tiraDeCena(combate, ameaca.id, tem - n); };

export function EmCena({ lista, codigo, muda, C, todas }) {
  const set = (uid, fn) => muda((x) => { if (x.combate.lista[uid]) fn(x.combate.lista[uid]); });
  return html`<ul class="cena">${lista.map((x) => { const est = estadoAmeaca(x.pv, x.pvMax), conds = Object.keys(x.condicoes || {});
    return html`<li key=${x.uid} class=${"bloco cena-" + est.id}>
      <div class="cena-topo"><${Texto} aria-label="Nome em cena" valor=${x.nome} muda=${(v) => set(x.uid, (i) => { i.nome = v; })} /><span class="selo">${est.nome}</span></div>
      <${Recurso} k="pv" r=${{ max: { pv: x.pvMax || 0 }, atual: { pv: x.pv || 0 } }} muda=${(fn) => { const f = { atual: { pv: x.pv } }; fn(f); set(x.uid, (i) => { i.pv = f.atual.pv ?? x.pvMax; }); }} />
      <div class="cena-numeros"><label class="mini">Defesa <${Numero} rotulo=${"Defesa de " + x.nome} valor=${x.defesa ?? 0} min=${0} muda=${(v) => set(x.uid, (i) => { i.defesa = v; })} /></label>
        <label class="mini">PV máx. <${Numero} rotulo=${"PV máximos de " + x.nome} valor=${x.pvMax || 0} min=${0} max=${9999} muda=${(v) => set(x.uid, (i) => { i.pvMax = v; i.pv = Math.min(i.pv, v); })} /></label></div>
      <${Condicoes} C=${C} de=${x.nome} tem=${conds} poe=${(c) => set(x.uid, (i) => { i.condicoes = { ...i.condicoes, [c]: true }; })} tira=${(c) => set(x.uid, (i) => { delete i.condicoes[c]; })} />
      <${Texto} aria-label=${"Anotação sobre " + x.nome} placeholder="Anotação rápida" valor=${x.nota} muda=${(v) => set(x.uid, (i) => { i.nota = v; })} />
      <div class="acoes">${todas.some((a) => a.id === x.base) && html`<a class="botao" href=${`#/mesa/${codigo}/mestre/monstros/${x.base}`}>Ver ficha</a>`}<button type="button" class="leve" aria-label=${"Tirar " + x.nome + " de cena"} onClick=${() => muda((p) => { p.combate = tiraDeCena(p.combate, null, 1, x.uid); })}>Tirar de cena</button></div>
    </li>`; })}</ul>`;
}

export function Condicoes({ C, de, tem, poe, tira }) {
  return html`<div class="fichinhas">${tem.map((c) => html`<button type="button" key=${c} aria-pressed="true" title=${"Remover " + c} onClick=${() => tira(c)}>${c} ×</button>`)}
    <select aria-label=${"Adicionar condição a " + de} value="" onChange=${(e) => { const c = e.target.value; e.target.value = ""; if (c) poe(c); }}><option value="">+ Condição</option>${C.condicoes.filter((c) => !tem.includes(c)).map((c) => html`<option value=${c}>${c}</option>`)}</select></div>`;
}

function Pagina({ a, codigo, painel, muda, C, rola, todas }) {
  const editar = location.hash.endsWith("/editar"), [edita, setEdita] = useState(editar && a.minha), cena = emCena(painel, a.id), url = `#/mesa/${codigo}/mestre/monstros`;
  useEffect(() => { rola.quem.current = a.nome; return () => { rola.quem.current = ""; }; }, [a.nome]);
  const copia = () => { const id = novoId(), { id: _, minha: __, pagina: ___, ...d } = structuredClone(a); muda((x) => { x.ameacas[id] = { ...d, fonte: "casa" }; }); location.hash = `${url}/${id}/editar`; };
  const apaga = () => { if (!confirm(`Apagar a ficha de ${a.nome}? Não dá para desfazer.`)) return; muda((x) => { delete x.ameacas[a.id]; }); location.hash = url; };
  return html`<p class="volta"><a href=${url}>Todas as ameaças</a></p>
    ${cena.length > 0 && html`<section class="secao"><h2>Em cena (${cena.length})</h2><${EmCena} lista=${cena} ...${{ codigo, muda, C, todas }} /></section>`}
    <section class="bloco monstro"><div class="bloco-topo"><div><h1>${a.nome}</h1><small>${[a.tipo, a.tamanho, a.elementos.join(", "), "VD " + a.vd, a.minha ? "Criada por você" : `${C.fontes[a.fonte]}, p. ${a.pagina}`].filter(Boolean).join(" · ")}</small></div>
      <div class="acoes"><button type="button" class="forte" onClick=${() => muda((p) => { p.combate = poeEmCena(p.combate, a, 1); })}>Pôr em cena</button>
        ${a.minha ? html`<button type="button" onClick=${() => setEdita(!edita)}>${edita ? "Concluir edição" : "Editar"}</button><button type="button" class="perigo" onClick=${apaga}>Apagar</button>` : html`<button type="button" onClick=${copia}>Editar uma cópia</button>`}</div></div>
    ${edita ? html`<${Editor} a=${a} muda=${(fn) => muda((x) => { if (x.ameacas[a.id]) fn(x.ameacas[a.id]); })} />` : html`<${Bloco} a=${a} rola=${rola} />`}</section>`;
}

function Bloco({ a, rola }) {
  const teste = (nome, t) => { const x = leTeste(t); return html`<button type="button" class="rolar" disabled=${!x} onClick=${() => rola.teste(nome, x.dados, x.bonus)}>${nome} <b>${escreveTeste(t)}</b></button>`; };
  const dano = (h) => rola.dano(h.nome, h.dados, 0, 1, "");
  return html`<dl class="numeros"><div><dt>PV</dt><dd>${a.pv}</dd></div><div><dt>Machucado</dt><dd>${Math.floor(a.pv / 2)}</dd></div><div><dt>Defesa</dt><dd>${a.defesa ?? "—"}</dd></div>${ATRIBUTOS.map(([k, n]) => html`<div><dt>${n}</dt><dd>${a.atributos[k] ?? "—"}</dd></div>`)}</dl>
    <h3>Testes</h3><div class="acoes">${TESTES.map(([k, n]) => teste(n, a[k]))}${String(a.pericias || "").split(/,\s*/).map((t) => t.match(/^(.+?)\s+(\d+d20(?:\+\d+)?)$/)).filter(Boolean).map((m) => teste(m[1], m[2]))}</div>
    <dl class="fatos largos">${[["Deslocamento", a.deslocamento], ["Resistências", a.resistencias], ["Imunidades", a.imunidades], ["Vulnerabilidades", a.vulnerabilidades]].filter((x) => x[1]).map(([n, v]) => html`<div><dt>${n}</dt><dd>${v}</dd></div>`)}
      ${a.presenca?.dt > 0 && html`<div><dt>Presença perturbadora</dt><dd>Vontade DT ${a.presenca.dt}, ${a.presenca.dano} mental${a.presenca.nex ? ` (NEX ${a.presenca.nex}% ou mais é imune)` : ""} ${a.presenca.dano && html`<button type="button" onClick=${() => rola.dano("Presença perturbadora", a.presenca.dano, 0, 1, "mental")}>Rolar</button>`}</dd></div>`}</dl>
    ${a.ataques.length > 0 && html`<h3>Ataques</h3><ul class="lista">${a.ataques.map((t) => { const x = leTeste(t.teste); return html`<li class="linha"><div class="linha-topo"><strong>${t.nome}${t.vezes > 1 ? ` ×${t.vezes}` : ""}</strong><small>${[t.alcance, escreveTeste(t.teste), [t.dano, t.tipo].filter(Boolean).join(" "), t.critico && "crítico " + t.critico].filter(Boolean).join(" · ")}</small>
      <button type="button" class="forte" disabled=${!x} onClick=${() => rola.ataque(t.nome, x.dados, x.bonus, { ...leCritico(t.critico), dano: t.dano, fixo: 0, tipo: t.tipo })}>Atacar</button>${t.dano && html`<button type="button" onClick=${() => rola.dano(t.nome, t.dano, 0, 1, t.tipo)}>Dano</button>`}</div></li>`; })}</ul>`}
    ${a.habilidades.length > 0 && html`<h3>Habilidades</h3><ul class="lista">${a.habilidades.map((h) => html`<li class="linha"><div class="linha-topo"><strong>${h.nome}</strong><small>${[h.acao, h.dt, h.dados].filter(Boolean).join(" · ")}</small>${/\dd\d/.test(h.dados || "") && html`<button type="button" onClick=${() => dano(h)}>Rolar ${h.dados}</button>`}</div>${h.texto && html`<p>${h.texto}</p>`}</li>`)}</ul>`}
    ${a.enigma && html`<p class="nota">Tem Enigma de Medo.</p>`}${a.notas && html`<h3>Anotações</h3><p class="texto-livre">${a.notas}</p>`}
    ${!a.minha && html`<p class="nota">O efeito completo de cada habilidade está em ${a.fonte === "sah" ? "Sobrevivendo ao Horror" : "Ordem Paranormal RPG"}, p. ${a.pagina}.</p>`}`;
}

function Editor({ a, muda }) {
  const set = (k) => (v) => muda((x) => { x[k] = v; }), texto = (k, n, extra) => html`<${Campo} rotulo=${n}><${Texto} valor=${a[k]} muda=${set(k)} ...${extra} /></${Campo}>`;
  const num = (k, n, max = 9999) => html`<${Campo} rotulo=${n}><${Numero} rotulo=${n} valor=${a[k] ?? 0} min=${0} max=${max} muda=${set(k)} /></${Campo}>`;
  const item = (lista, i, k, n, extra) => html`<${Campo} rotulo=${n}><${Texto} valor=${a[lista][i][k]} muda=${(v) => muda((x) => { x[lista][i][k] = v; })} ...${extra} /></${Campo}>`;
  const tira = (lista, i) => html`<button type="button" class="leve" onClick=${() => muda((x) => { x[lista].splice(i, 1); })}>Remover</button>`;
  const pres = (k) => (v) => muda((x) => { x.presenca = { dt: 0, dano: "", nex: 0, ...x.presenca, [k]: v }; });
  return html`<p class="nota">Salva sozinho. Escreva os testes assim: 3d20+10.</p>
    <div class="grade">${texto("nome", "Nome")}
      <${Campo} rotulo="Tipo"><select value=${a.tipo} onChange=${(e) => set("tipo")(e.target.value)}><option value="Criatura">Criatura</option><option value="Pessoa">Pessoa</option><option value="Animal">Animal</option></select></${Campo}>
      <${Campo} rotulo="Tamanho"><select value=${a.tamanho} onChange=${(e) => set("tamanho")(e.target.value)}>${["Minúsculo", "Pequeno", "Médio", "Grande", "Enorme", "Colossal"].map((t) => html`<option value=${t}>${t}</option>`)}</select></${Campo}></div>
    <div class="acoes editor-elementos" role="group" aria-label="Elementos">${ELEMENTOS.map((e) => html`<label class="marca"><input type="checkbox" checked=${a.elementos.includes(e)} onChange=${() => muda((x) => { x.elementos = x.elementos.includes(e) ? x.elementos.filter((y) => y !== e) : [...x.elementos, e]; })} /> ${e}</label>`)}</div>
    <div class="editor-numeros">${num("vd", "VD")}${num("pv", "PV")}${num("defesa", "Defesa", 999)}${ATRIBUTOS.map(([k, n]) => html`<${Campo} rotulo=${n}><${Numero} rotulo=${n} valor=${a.atributos[k] ?? 0} min=${0} max=${20} muda=${(v) => muda((x) => { x.atributos[k] = v; })} /></${Campo}>`)}</div>
    <div class="grade">${TESTES.map(([k, n]) => texto(k, n, { placeholder: "1d20+5" }))}${texto("deslocamento", "Deslocamento")}${texto("resistencias", "Resistências")}${texto("imunidades", "Imunidades")}${texto("vulnerabilidades", "Vulnerabilidades")}${texto("pericias", "Outras perícias", { placeholder: "Furtividade 2d20+10" })}
      <${Campo} rotulo="Presença: DT de Vontade"><${Numero} rotulo="DT da presença" valor=${a.presenca?.dt || 0} min=${0} muda=${pres("dt")} /></${Campo}><${Campo} rotulo="Presença: dano mental"><${Texto} placeholder="3d6" valor=${a.presenca?.dano} muda=${pres("dano")} /></${Campo}><${Campo} rotulo="Presença: NEX imune (%)"><${Numero} rotulo="NEX imune" valor=${a.presenca?.nex || 0} min=${0} max=${99} muda=${pres("nex")} /></${Campo}></div>
    <h3>Ataques</h3><div class="lista">${a.ataques.map((t, i) => html`<div class="linha" key=${i}><div class="grade">${item("ataques", i, "nome", "Ataque")}${item("ataques", i, "alcance", "Alcance")}${item("ataques", i, "teste", "Teste", { placeholder: "2d20+5" })}${item("ataques", i, "dano", "Dano", { placeholder: "1d8+3" })}${item("ataques", i, "tipo", "Tipo de dano")}${item("ataques", i, "critico", "Crítico", { placeholder: "19/x3" })}
      <${Campo} rotulo="Ataques por ação"><${Numero} rotulo="Ataques por ação" valor=${t.vezes || 1} min=${1} max=${20} muda=${(v) => muda((x) => { x.ataques[i].vezes = v; })} /></${Campo}></div>${tira("ataques", i)}</div>`)}</div>
    <button type="button" onClick=${() => muda((x) => { x.ataques.push({ nome: "", alcance: "corpo a corpo", vezes: 1, teste: "1d20+5", dano: "1d6", tipo: "", critico: "" }); })}>Adicionar ataque</button>
    <h3>Habilidades</h3><div class="lista">${a.habilidades.map((h, i) => html`<div class="linha" key=${i}><div class="grade">${item("habilidades", i, "nome", "Habilidade")}<${Campo} rotulo="Ação"><select value=${h.acao} onChange=${(e) => { const v = e.target.value; muda((x) => { x.habilidades[i].acao = v; }); }}>${ACOES.map((t) => html`<option value=${t}>${t}</option>`)}</select></${Campo}>${item("habilidades", i, "dt", "Resistência", { placeholder: "Fortitude DT 15" })}${item("habilidades", i, "dados", "Dados", { placeholder: "3d6" })}</div>${item("habilidades", i, "texto", "O que faz", { longo: true })}${tira("habilidades", i)}</div>`)}</div>
    <button type="button" onClick=${() => muda((x) => { x.habilidades.push({ acao: "Padrão", nome: "", dt: "", dados: "", texto: "" }); })}>Adicionar habilidade</button>
    <h3>Anotações</h3><${Texto} longo aria-label="Anotações da ameaça" valor=${a.notas} muda=${set("notas")} />`;
}
