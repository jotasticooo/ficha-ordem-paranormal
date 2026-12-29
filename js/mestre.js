// Aba do mestre. Tudo aqui, menos as fichas dos jogadores, fica num lugar que eles não conseguem ler.
import { html, useState, useEffect, useRef, Campo, Numero, sinal } from "./comum.js";
import { calcula, novaFicha, novoId, rolaTeste, leTeste, ordemCombate, avancaTurno, tiraDeCena, estadoAmeaca } from "./regras.js";
import { nuvem, abrePainel, carregaAmeacas } from "./loja.js";
import { diferenca } from "./diferenca.js";
import { Recurso } from "./ficha.js";
import { Monstros, Condicoes } from "./monstros.js";
import { Sessoes } from "./sessoes.js";

const VISTAS = [["fichas", "Fichas"], ["monstros", "Monstros"], ["combate", "Combate"], ["testes", "Testes secretos"], ["sessoes", "Sessões"]];

export function PainelMestre({ codigo, vista = "fichas", sub, fichas, C, rola, avisa }) {
  const [s, setS] = useState(null), [npcs, setNpcs] = useState([]), [ameacas, setAmeacas] = useState(null), sessao = useRef(null), ultimo = useRef(null);
  useEffect(() => {
    sessao.current = abrePainel(codigo, (n) => { ultimo.current = n.dados; setS(n); });
    const para = nuvem.npcs(codigo, setNpcs, (e) => { console.error(e); avisa("Os NPCs não abriram. Confira se as regras novas do Firebase foram publicadas."); });
    carregaAmeacas().then(setAmeacas, (e) => { console.error(e); avisa("Os monstros não carregaram. Recarregue a página."); });
    return () => { sessao.current.fecha(); para(); };
  }, [codigo]);
  const muda = (fn) => { if (!ultimo.current) return; const n = structuredClone(ultimo.current); fn(n); ultimo.current = n; sessao.current.muda(n); };
  const pronto = (l) => l.map((x) => ({ ...x, r: calcula(x.ficha, C) })), agentes = pronto(fichas);
  const altera = (x, fn) => {
    const n = structuredClone(x.ficha); fn(n);
    nuvem.mudaFicha(codigo, x.id, diferenca(x.ficha, n)).catch((e) => { console.error(e); avisa("Não foi possível mudar a ficha."); });
  };
  const p = { codigo, agentes, npcs: pronto(npcs), altera, C, muda, painel: s?.dados, ameacas, rola, sub, avisa };
  const Vista = { monstros: Monstros, combate: Combate, testes: Testes, sessoes: Sessoes }[vista] || Fichas;
  return html`<div class="mestre-topo"><nav class="vistas" aria-label="Ferramentas do mestre">${VISTAS.map(([k, n]) => html`<a class="botao" href=${`#/mesa/${codigo}/mestre/${k}`} aria-current=${vista === k ? "true" : undefined}>${n}</a>`)}</nav>
      <span class=${"estado e-" + (s?.estado || "salvo")} role="status">${s?.estado === "erro" ? "Não foi possível salvar" : s?.estado === "salvando" ? "Salvando…" : "Só você vê esta aba"}</span></div>
    ${!s?.dados ? html`<p class="carregando">${s?.estado === "erro" ? "Não foi possível abrir. Confira se as regras novas do Firebase foram publicadas." : "Abrindo…"}</p>` : html`<${Vista} ...${p} />`}`;
}

function Fichas(p) {
  const { codigo, agentes, npcs, painel, muda, avisa } = p;
  const cria = async () => { try { location.hash = `#/mesa/${codigo}/${await nuvem.enviaFicha(codigo, novaFicha(), true)}`; } catch (e) { console.error(e); avisa("Não foi possível criar o NPC."); } };
  const noCombate = (id) => Object.entries(painel.combate.lista).find(([, x]) => x.ficha === id)?.[0];
  const extra = (x) => { const uid = noCombate(x.id); return html`<button type="button" aria-pressed=${uid ? "true" : "false"} onClick=${() => muda((y) => { if (uid) y.combate = tiraDeCena(y.combate, null, 1, uid); else y.combate.lista[novoId()] = { ficha: x.id, nome: x.ficha.nome || "NPC sem nome", ini: null }; })}>${uid ? "Tirar do combate" : "Pôr no combate"}</button>`; };
  return html`<section class="secao"><h2>Jogadores</h2><${Agentes} ...${p} vazio="Nenhuma ficha de jogador ainda. Mande o convite aos jogadores." /></section>
    <section class="secao"><div class="bloco-topo"><h2>NPCs</h2><button type="button" class="forte" onClick=${cria}>Criar NPC</button></div><${Agentes} ...${p} agentes=${npcs} extra=${extra} vazio="Nenhum NPC. Crie um com ficha completa de personagem, ou use Monstros para uma ficha mais simples." /></section>`;
}

const recursos = (r) => (r.ficha.semSanidade ? ["pv", "pd"] : ["pv", "san", "pe"]);

function Agentes({ codigo, agentes, altera, C, extra, vazio }) {
  if (!agentes.length) return html`<p class="vazio">${vazio}</p>`;
  return html`<div class="agentes">${agentes.map((x) => { const { r } = x, f = r.ficha, per = (id) => { const p = r.per[id]; return p && `${p.dados}d20${sinal(p.bonus)}`; };
    return html`<section class="bloco agente" key=${x.id}>
      <div class="bloco-topo"><div><h2>${f.nome || "Agente sem nome"}</h2><small>${[x.donoNome, r.classe?.nome, r.sobrevivente ? "Estágio " + r.nivel : f.nex + "%", r.trilha?.nome].filter(Boolean).join(" · ")}</small></div><div class="acoes">${extra?.(x)}<a class="botao" href=${`#/mesa/${codigo}/${x.id}`}>Abrir ficha</a></div></div>
      <div class="agente-recursos">${recursos(r).map((k) => html`<${Recurso} key=${k} k=${k} r=${r} muda=${(fn) => altera(x, fn)} />`)}</div>
      <dl class="fatos">${[["Defesa", r.defesa], ["Esquiva", r.esquiva ?? "—"], ["Bloqueio", r.bloqueio ?? "—"], ["DT", r.dt], ["Percepção", per("percepcao")], ["Intuição", per("intuicao")], ["Fortitude", per("fortitude")], ["Reflexos", per("reflexos")], ["Vontade", per("vontade")]].map(([n, v]) => html`<div><dt>${n}</dt><dd>${v}</dd></div>`)}</dl>
      <${Condicoes} C=${C} de=${f.nome || "agente"} tem=${Object.keys(f.condicoes)} poe=${(c) => altera(x, (n) => { n.condicoes[c] = true; })} tira=${(c) => altera(x, (n) => { delete n.condicoes[c]; })} />
    </section>`; })}</div>`;
}

function Combate({ codigo, agentes, npcs, altera, muda, painel, ameacas }) {
  const vazio = { nome: "", ini: "", pv: "", defesa: "" }, [nova, setNova] = useState(vazio);
  const c = painel.combate, ordem = ordemCombate(c.lista), campo = (k) => (e) => setNova({ ...nova, [k]: e.target.value });
  const numero = (t) => Math.round(Number(String(t).replace(",", "."))) || 0;
  const todos = [...agentes, ...npcs], falta = Object.values(c.lista).filter((x) => x.ini == null).length;
  const baseDe = (x, id) => x.ameacas[id] || ameacas?.find((a) => a.id === id);
  const poeAmeaca = (e) => {
    e.preventDefault(); const pv = Math.max(0, numero(nova.pv));
    muda((x) => { x.combate.lista[novoId()] = { nome: nova.nome.trim() || "Ameaça", ini: nova.ini.trim() ? numero(nova.ini) : null, pv, pvMax: pv, defesa: numero(nova.defesa), condicoes: {}, nota: "" }; });
    setNova(vazio);
  };
  const rolaIniciativa = (soFalta) => muda((x) => {
    const lista = x.combate.lista;
    for (const a of agentes) if (!Object.values(lista).some((i) => i.ficha === a.id)) lista[novoId()] = { ficha: a.id, nome: a.ficha.nome || "Agente sem nome", ini: null };
    for (const i of Object.values(lista)) {
      if (soFalta && i.ini != null) continue;
      const p = i.ficha ? todos.find((a) => a.id === i.ficha)?.r.per.iniciativa : leTeste(baseDe(x, i.base)?.iniciativa) || { dados: 1, bonus: 0 };
      if (p) i.ini = rolaTeste(p.dados, p.bonus).total;
    }
  });
  const set = (uid, k, v) => muda((x) => { if (x.combate.lista[uid]) x.combate.lista[uid][k] = v; });
  return html`<section class="bloco">
    <div class="bloco-topo"><h2>Rodada ${c.rodada}</h2><div class="acoes">
      ${falta > 0 && ordem.length > 0 && html`<button type="button" onClick=${() => rolaIniciativa(true)}>Rolar de quem falta (${falta})</button>`}
      <button type="button" disabled=${!agentes.length && !falta} onClick=${() => rolaIniciativa(false)}>Rolar iniciativa de todos</button>
      <button type="button" class="forte" disabled=${!ordem.length} onClick=${() => muda((x) => { x.combate = { ...x.combate, ...avancaTurno(x.combate) }; })}>${c.turno ? "Próximo turno" : "Começar"}</button>
      <button type="button" class="leve" disabled=${!ordem.length} onClick=${() => confirm("Encerrar o combate? A ordem é limpa, e as ameaças continuam em cena com os PV atuais.") && muda((x) => { x.combate = { rodada: 1, turno: "", lista: Object.fromEntries(Object.entries(x.combate.lista).filter(([, i]) => !i.ficha).map(([k, i]) => [k, { ...i, ini: null }])) }; })}>Encerrar</button></div></div>
    ${!ordem.length && html`<p class="vazio">Escolha quem está em cena na aba Monstros e role a iniciativa de todos. A lista se ordena sozinha.</p>`}
    ${falta > 0 && html`<p class="nota">${falta === 1 ? "1 participante ainda sem iniciativa." : falta + " participantes ainda sem iniciativa."}</p>`}
    <ol class="ordem">${ordem.map((i) => { const a = i.ficha && todos.find((x) => x.id === i.ficha), nome = a?.ficha.nome || i.nome;
      return html`<li key=${i.uid} class=${i.uid === c.turno ? "vez" : ""} aria-current=${i.uid === c.turno ? "true" : undefined}>
        <${Numero} rotulo=${"Iniciativa de " + nome} valor=${i.ini} muda=${(v) => set(i.uid, "ini", v)} />
        <div class="ordem-nome"><strong>${nome}</strong><small>${[i.uid === c.turno && "É a vez", a ? "Defesa " + a.r.defesa : i.ficha ? "Ficha fora da campanha" : estadoAmeaca(i.pv, i.pvMax).nome + ", Defesa " + i.defesa, Object.keys((a ? a.ficha.condicoes : i.condicoes) || {}).join(", "), i.nota].filter(Boolean).join(" · ")}</small></div>
        ${a ? html`<${Recurso} k="pv" r=${a.r} muda=${(fn) => altera(a, fn)} />`
          : !i.ficha && html`<${Recurso} k="pv" r=${{ max: { pv: i.pvMax || 0 }, atual: { pv: i.pv || 0 } }} muda=${(fn) => { const f = { atual: { pv: i.pv } }; fn(f); set(i.uid, "pv", f.atual.pv ?? i.pvMax); }} />`}
        <div class="ordem-botoes">${i.base && html`<a class="botao" href=${`#/mesa/${codigo}/mestre/monstros/${i.base}`}>Ficha</a>`}${a && html`<a class="botao" href=${`#/mesa/${codigo}/${a.id}`}>Ficha</a>`}
        <button type="button" class="leve" aria-label=${"Tirar " + nome + " do combate"} onClick=${() => muda((x) => { x.combate = tiraDeCena(x.combate, null, 1, i.uid); })}>Tirar</button></div>
      </li>`; })}</ol>
    <form class="nova-ameaca" onSubmit=${poeAmeaca}><h3>Adicionar ameaça sem ficha</h3>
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
