// Aba do mestre. O que fica aqui (combate e anotações) é salvo num lugar que os jogadores não conseguem ler.
import { html, useState, useEffect, useRef, Campo, Texto, Numero, sinal } from "./comum.js";
import { calcula, novoId, rolaTeste, ordemCombate, avancaTurno } from "./regras.js";
import { nuvem, abrePainel } from "./loja.js";
import { diferenca } from "./diferenca.js";
import { Recurso } from "./ficha.js";

const VISTAS = [["agentes", "Agentes"], ["combate", "Combate"], ["testes", "Testes secretos"], ["notas", "Anotações"]];

export function PainelMestre({ codigo, fichas, C, avisa }) {
  const [vista, setVista] = useState("agentes"), [s, setS] = useState(null), sessao = useRef(null), ultimo = useRef(null);
  useEffect(() => {
    sessao.current = abrePainel(codigo, (n) => { ultimo.current = n.painel; setS(n); });
    return () => sessao.current.fecha();
  }, [codigo]);
  const muda = (fn) => { if (!ultimo.current) return; const n = structuredClone(ultimo.current); fn(n); ultimo.current = n; sessao.current.muda(n); };
  const agentes = fichas.map((x) => ({ ...x, r: calcula(x.ficha, C) }));
  const altera = (x, fn) => {
    const n = structuredClone(x.ficha); fn(n);
    nuvem.mudaFicha(codigo, x.id, diferenca(x.ficha, n)).catch((e) => { console.error(e); avisa("Não foi possível mudar a ficha."); });
  };
  const p = { codigo, agentes, altera, C, muda, painel: s?.painel };
  return html`<div class="mestre-topo"><nav class="vistas" aria-label="Ferramentas do mestre">${VISTAS.map(([k, n]) => html`<button type="button" aria-current=${vista === k ? "true" : undefined} onClick=${() => setVista(k)}>${n}</button>`)}</nav>
      <span class=${"estado e-" + (s?.estado || "salvo")} role="status">${s?.estado === "erro" ? "Não foi possível salvar" : s?.estado === "salvando" ? "Salvando…" : "Só você vê esta aba"}</span></div>
    ${vista === "agentes" ? html`<${Agentes} ...${p} />` : vista === "testes" ? html`<${Testes} ...${p} />`
      : !s?.painel ? html`<p class="carregando">${s?.estado === "erro" ? "Não foi possível abrir. Confira se as regras novas do Firebase foram publicadas." : "Abrindo…"}</p>`
      : vista === "combate" ? html`<${Combate} ...${p} />`
      : html`<section class="bloco"><${Campo} rotulo="Anotações secretas"><${Texto} longo rows="18" placeholder="Pistas, segredos, NPCs, próximos acontecimentos" valor=${s.painel.notas} muda=${(v) => muda((x) => { x.notas = v; })} /></${Campo}></section>`}`;
}

const recursos = (r) => (r.ficha.semSanidade ? ["pv", "pd"] : ["pv", "san", "pe"]);

function Agentes({ codigo, agentes, altera, C }) {
  if (!agentes.length) return html`<p class="vazio">Nenhuma ficha na mesa ainda. Mande o convite aos jogadores.</p>`;
  return html`<div class="agentes">${agentes.map((x) => { const { r } = x, f = r.ficha, per = (id) => { const p = r.per[id]; return p && `${p.dados}d20${sinal(p.bonus)}`; };
    return html`<section class="bloco agente" key=${x.id}>
      <div class="bloco-topo"><div><h2>${f.nome || "Agente sem nome"}</h2><small>${[x.donoNome, r.classe?.nome, r.sobrevivente ? "Estágio " + r.nivel : f.nex + "%", r.trilha?.nome].filter(Boolean).join(" · ")}</small></div><a class="botao" href=${`#/mesa/${codigo}/${x.id}`}>Abrir ficha</a></div>
      <div class="agente-recursos">${recursos(r).map((k) => html`<${Recurso} key=${k} k=${k} r=${r} muda=${(fn) => altera(x, fn)} />`)}</div>
      <dl class="fatos">${[["Defesa", r.defesa], ["Esquiva", r.esquiva ?? "—"], ["Bloqueio", r.bloqueio ?? "—"], ["DT", r.dt], ["Percepção", per("percepcao")], ["Intuição", per("intuicao")], ["Fortitude", per("fortitude")], ["Reflexos", per("reflexos")], ["Vontade", per("vontade")]].map(([n, v]) => html`<div><dt>${n}</dt><dd>${v}</dd></div>`)}</dl>
      <div class="fichinhas">${Object.keys(f.condicoes).map((c) => html`<button type="button" aria-pressed="true" title=${"Remover " + c} onClick=${() => altera(x, (n) => { delete n.condicoes[c]; })}>${c} ×</button>`)}
        <select aria-label=${"Adicionar condição a " + (f.nome || "agente")} value="" onChange=${(e) => { const c = e.target.value; e.target.value = ""; if (c) altera(x, (n) => { n.condicoes[c] = true; }); }}><option value="">+ Condição</option>${C.condicoes.filter((c) => !f.condicoes[c]).map((c) => html`<option value=${c}>${c}</option>`)}</select></div>
    </section>`; })}</div>`;
}

function Combate({ agentes, altera, muda, painel }) {
  const vazio = { nome: "", ini: "", pv: "", defesa: "" }, [nova, setNova] = useState(vazio);
  const c = painel.combate, ordem = ordemCombate(c.lista), campo = (k) => (e) => setNova({ ...nova, [k]: e.target.value });
  const numero = (t) => Math.round(Number(String(t).replace(",", "."))) || 0;
  const poeAmeaca = (e) => {
    e.preventDefault(); const pv = Math.max(0, numero(nova.pv));
    muda((x) => { x.combate.lista[novoId()] = { nome: nova.nome.trim() || "Ameaça", ini: numero(nova.ini), pv, pvMax: pv, defesa: numero(nova.defesa) }; });
    setNova(vazio);
  };
  const rolaAgentes = () => muda((x) => {
    for (const a of agentes) {
      const p = a.r.per.iniciativa, ini = rolaTeste(p.dados, p.bonus).total;
      const ja = Object.values(x.combate.lista).find((i) => i.ficha === a.id);
      if (ja) ja.ini = ini; else x.combate.lista[novoId()] = { ficha: a.id, nome: a.ficha.nome || "Agente sem nome", ini };
    }
  });
  const set = (uid, k, v) => muda((x) => { if (x.combate.lista[uid]) x.combate.lista[uid][k] = v; });
  return html`<section class="bloco">
    <div class="bloco-topo"><h2>Rodada ${c.rodada}</h2><div class="acoes">
      <button type="button" disabled=${!agentes.length} onClick=${rolaAgentes}>Rolar iniciativa dos agentes</button>
      <button type="button" class="forte" disabled=${!ordem.length} onClick=${() => muda((x) => { x.combate = { ...x.combate, ...avancaTurno(x.combate) }; })}>${c.turno ? "Próximo turno" : "Começar"}</button>
      <button type="button" class="leve" disabled=${!ordem.length} onClick=${() => confirm("Encerrar o combate e limpar a lista?") && muda((x) => { x.combate = { rodada: 1, turno: "", lista: {} }; })}>Encerrar</button></div></div>
    ${!ordem.length && html`<p class="vazio">Role a iniciativa dos agentes e adicione as ameaças. A lista se ordena sozinha.</p>`}
    <ol class="ordem">${ordem.map((i) => { const a = i.ficha && agentes.find((x) => x.id === i.ficha), nome = a?.ficha.nome || i.nome;
      return html`<li key=${i.uid} class=${i.uid === c.turno ? "vez" : ""} aria-current=${i.uid === c.turno ? "true" : undefined}>
        <${Numero} rotulo=${"Iniciativa de " + nome} valor=${i.ini} muda=${(v) => set(i.uid, "ini", v)} />
        <div class="ordem-nome"><strong>${nome}</strong><small>${[i.uid === c.turno && "É a vez", a ? "Defesa " + a.r.defesa : i.ficha ? "Ficha fora da mesa" : "Ameaça, Defesa " + i.defesa, a && Object.keys(a.ficha.condicoes).join(", ")].filter(Boolean).join(" · ")}</small></div>
        ${a ? html`<${Recurso} k="pv" r=${a.r} muda=${(fn) => altera(a, fn)} />`
          : !i.ficha && html`<${Recurso} k="pv" r=${{ max: { pv: i.pvMax || 0 }, atual: { pv: i.pv || 0 } }} muda=${(fn) => { const f = { atual: { pv: i.pv } }; fn(f); set(i.uid, "pv", f.atual.pv ?? i.pvMax); }} />`}
        <div class="ordem-botoes">${!i.ficha && html`<button type="button" onClick=${() => muda((x) => { x.combate.lista[novoId()] = { nome: i.nome, ini: i.ini, pv: i.pvMax, pvMax: i.pvMax, defesa: i.defesa }; })}>Duplicar</button>`}
        <button type="button" class="leve" aria-label=${"Tirar " + nome + " do combate"} onClick=${() => muda((x) => { if (x.combate.turno === i.uid) x.combate = { ...x.combate, ...avancaTurno(x.combate) }; delete x.combate.lista[i.uid]; if (x.combate.turno === i.uid) x.combate.turno = ""; })}>Tirar</button></div>
      </li>`; })}</ol>
    <form class="nova-ameaca" onSubmit=${poeAmeaca}><h3>Adicionar ameaça</h3>
      <${Campo} rotulo="Nome"><input type="text" required maxlength="80" value=${nova.nome} onInput=${campo("nome")} /></${Campo}>
      ${[["ini", "Iniciativa"], ["pv", "PV"], ["defesa", "Defesa"]].map(([k, n]) => html`<${Campo} rotulo=${n}><input type="text" inputmode="numeric" value=${nova[k]} onInput=${campo(k)} /></${Campo}>`)}
      <button class="forte">Adicionar</button></form>
  </section>`;
}

function Testes({ agentes, C }) {
  const [pid, setPid] = useState("percepcao"), [dt, setDt] = useState("15"), [res, setRes] = useState(null);
  const rola = () => setRes({ nome: C.pericias.find((p) => p.id === pid).nome, dt: Number(dt) || 0, lista: agentes.map((a) => { const p = a.r.per[pid]; return { id: a.id, nome: a.ficha.nome || "Agente sem nome", bloqueada: p.bloqueada, bonus: p.bonus, ...rolaTeste(p.dados, p.bonus) }; }) });
  return html`<section class="bloco"><h2>Rolar por todos, em segredo</h2>
    <p class="nota">Bom para saber quem percebeu algo sem avisar que havia algo para perceber. Os jogadores não veem nada.</p>
    <div class="teste-form"><${Campo} rotulo="Perícia"><select value=${pid} onChange=${(e) => setPid(e.target.value)}>${C.pericias.map((p) => html`<option value=${p.id}>${p.nome}</option>`)}</select></${Campo}>
      <${Campo} rotulo="DT"><input type="text" inputmode="numeric" value=${dt} onInput=${(e) => setDt(e.target.value)} /></${Campo}>
      <button type="button" class="forte" disabled=${!agentes.length} onClick=${rola}>Rolar para ${agentes.length === 1 ? "1 agente" : agentes.length + " agentes"}</button></div>
    ${res && html`<h3>${res.nome}${res.dt ? `, DT ${res.dt}` : ""}</h3><ul class="resultados">${res.lista.map((x) => html`<li key=${x.id}><span>${x.nome}<small>${x.bloqueada ? "Só com treinamento" : `${x.rolagens.join(", ")} ${sinal(x.bonus)}`}</small></span>${x.bloqueada ? html`<b>—</b>` : html`<b>${x.total}${res.dt ? (x.total >= res.dt ? " · passou" : " · falhou") : ""}</b>`}</li>`)}</ul>`}
  </section>`;
}
