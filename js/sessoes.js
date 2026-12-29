// Sessões da campanha. Assuntos em aberto ficam na campanha, por isso seguem sozinhos de uma sessão para a outra.
import { html, useState, useEffect, useRef, Campo, Texto } from "./comum.js";
import { novoId, assuntosDaSessao, retratoAgentes } from "./regras.js";
import { nuvem, abreSessao } from "./loja.js";

const TIPOS = ["Pista", "Objetivo", "Gancho"];
const dia = (d) => (d ? new Date(d + "T12:00").toLocaleDateString("pt-BR") : "");
const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

export function Sessoes({ codigo, painel, muda, agentes, sub, avisa }) {
  const [lista, setLista] = useState(null), [ocupado, setOcupado] = useState(false), url = `#/mesa/${codigo}/mestre/sessoes`;
  useEffect(() => nuvem.sessoes(codigo, setLista, (e) => { console.error(e); avisa("Não foi possível abrir as sessões."); }), [codigo]);
  if (!lista) return html`<p class="carregando">Abrindo as sessões…</p>`;
  const ultima = lista.at(-1), proxima = (ultima?.numero || 0) + 1;
  const comeca = async () => {
    setOcupado(true);
    try { location.hash = `${url}/${await nuvem.criaSessao(codigo, { numero: proxima, titulo: "", data: hoje(), notas: "", resumo: "", parada: "", agentes: [] }, ultima && { id: ultima.id, agentes: retratoAgentes(agentes) })}`; }
    catch (e) { console.error(e); avisa("Não foi possível criar a sessão. Tente de novo."); }
    setOcupado(false);
  };
  const p = { codigo, painel, muda, lista, url, avisa };
  if (sub) return html`<${Sessao} key=${sub} id=${sub} ...${p} />`;
  const abertos = assuntosDaSessao(painel.assuntos, Infinity).filter((x) => !x.resolvido);
  return html`<section class="secao"><div class="bloco-topo"><h2>Sessões</h2><button type="button" class="forte" disabled=${ocupado} onClick=${comeca}>Começar sessão ${proxima}</button></div>
      ${!lista.length && html`<p class="vazio">Nenhuma sessão ainda. Ao começar a próxima, os assuntos em aberto e o estado dos agentes passam sozinhos.</p>`}
      <ul class="cartoes">${lista.toReversed().map((s) => html`<li key=${s.id}><a href=${`${url}/${s.id}`}><strong>Sessão ${s.numero}${s.titulo ? ": " + s.titulo : ""}</strong><small>${dia(s.data)}</small>${s.parada && html`<span class="trecho">${s.parada}</span>`}</a></li>`)}</ul></section>
    ${abertos.length > 0 && html`<section class="bloco"><h2>Em aberto na campanha</h2><ul class="resultados">${abertos.map((x) => html`<li key=${x.id}><span>${x.texto}<small>${x.tipo}, desde a sessão ${x.criado}</small></span></li>`)}</ul></section>`}
    <section class="bloco"><${Campo} rotulo="Anotações da campanha (valem para todas as sessões)"><${Texto} longo rows="12" placeholder="Vilões, segredos, lugares, linha do tempo" valor=${painel.notas} muda=${(v) => muda((x) => { x.notas = v; })} /></${Campo}></section>`;
}

function Sessao({ id, codigo, painel, muda, lista, url, avisa }) {
  const [s, setS] = useState(null), sessao = useRef(null), ultimo = useRef(null), [novo, setNovo] = useState(""), [tipo, setTipo] = useState(TIPOS[0]);
  useEffect(() => { sessao.current = abreSessao(codigo, id, (n) => { ultimo.current = n.dados; setS(n); }); return () => sessao.current.fecha(); }, [codigo, id]);
  const d = s?.dados, i = lista.findIndex((x) => x.id === id), antes = lista[i - 1], depois = lista[i + 1];
  if (!d) return html`<p class="carregando">${s?.sumiu ? "Esta sessão foi apagada." : s?.estado === "erro" ? "Não foi possível abrir a sessão." : "Abrindo a sessão…"}</p>`;
  const set = (k) => (v) => { const n = { ...ultimo.current, [k]: v }; ultimo.current = n; sessao.current.muda(n); };
  const assuntos = assuntosDaSessao(painel.assuntos, d.numero), n = d.numero;
  const apaga = async () => { if (!confirm(`Apagar a sessão ${n} e as anotações dela? Não dá para desfazer.`)) return; try { await nuvem.apagaSessao(codigo, id); location.hash = url; } catch (e) { console.error(e); avisa("Não foi possível apagar a sessão."); } };
  const poe = (e) => { e.preventDefault(); const texto = novo.trim(); if (!texto) return; muda((x) => { x.assuntos[novoId()] = { texto, tipo, criado: n, resolvido: 0 }; }); setNovo(""); };
  return html`<div class="sessao-nav"><a href=${url}>Todas as sessões</a>${antes && html`<a href=${`${url}/${antes.id}`}>Sessão ${antes.numero}</a>`}${depois && html`<a href=${`${url}/${depois.id}`}>Sessão ${depois.numero}</a>`}</div>
    <div class="bloco-topo"><h2>Sessão ${n}</h2><div class="acoes"><span class=${"estado e-" + s.estado} role="status">${s.estado === "erro" ? "Não foi possível salvar" : s.estado === "salvando" ? "Salvando…" : "Tudo salvo"}</span><button type="button" class="perigo" onClick=${apaga}>Apagar sessão</button></div></div>
    <div class="grade"><${Campo} rotulo="Título"><${Texto} maxlength="120" valor=${d.titulo} muda=${set("titulo")} /></${Campo}><${Campo} rotulo="Data"><input type="date" value=${d.data} onInput=${(e) => set("data")(e.target.value)} /></${Campo}></div>
    ${antes && html`<section class="bloco anterior"><h2>Da sessão ${antes.numero}</h2><p class="texto-livre">${antes.parada || html`<span class="nota">Você não anotou onde pararam.</span>`}</p>
      ${antes.agentes?.length > 0 && html`<h3>Como os agentes terminaram</h3><ul class="resultados">${antes.agentes.map((a) => html`<li><span>${a.nome}<small>${a.condicoes || "Sem condições"}</small></span><b>${a.recursos}</b></li>`)}</ul>`}</section>`}
    <section class="bloco"><h2>Pistas, objetivos e ganchos</h2><p class="nota">O que ficar sem marcar passa sozinho para a próxima sessão.</p>
      <ul class="assuntos">${assuntos.map((x) => html`<li key=${x.id} class=${x.resolvido === n ? "feito" : ""}><label class="marca"><input type="checkbox" checked=${x.resolvido > 0} onChange=${() => muda((p) => { p.assuntos[x.id].resolvido = x.resolvido ? 0 : n; })} /><span>${x.texto}<small>${[x.tipo, x.criado < n && "desde a sessão " + x.criado, x.resolvido > n && "resolvido na sessão " + x.resolvido].filter(Boolean).join(" · ")}</small></span></label><button type="button" class="leve" aria-label=${"Apagar " + x.texto} onClick=${() => confirm("Apagar este assunto de todas as sessões?") && muda((p) => { delete p.assuntos[x.id]; })}>Apagar</button></li>`)}</ul>
      <form class="teste-form" onSubmit=${poe}><${Campo} rotulo="Novo assunto"><input type="text" required maxlength="300" value=${novo} onInput=${(e) => setNovo(e.target.value)} /></${Campo}><${Campo} rotulo="Tipo"><select value=${tipo} onChange=${(e) => setTipo(e.target.value)}>${TIPOS.map((t) => html`<option value=${t}>${t}</option>`)}</select></${Campo}><button>Adicionar</button></form></section>
    <section class="bloco historia dupla"><div class="inteiro"><${Campo} rotulo="Anotações desta sessão"><${Texto} longo rows="10" placeholder="Cenas planejadas, falas, improvisos" valor=${d.notas} muda=${set("notas")} /></${Campo}></div>
      <${Campo} rotulo="O que aconteceu"><${Texto} longo rows="6" valor=${d.resumo} muda=${set("resumo")} /></${Campo}>
      <${Campo} rotulo="Onde pararam (aparece no começo da próxima)"><${Texto} longo rows="6" valor=${d.parada} muda=${set("parada")} /></${Campo}></section>`;
}
