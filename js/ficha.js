import { html, useState, useEffect, useMemo, useRef, Campo, Texto, Numero, Passo, Catalogo, sinal, limita, ROMANO } from "./comum.js";
import { ATRIBUTOS, GRAUS, NEX, CUSTO_CIRCULO, calcula, novoId, leCritico, danoFixo } from "./regras.js";
import { abreFicha, local, nuvem, eNpc } from "./loja.js";

const ABAS = [["principal", "Principal"], ["pericias", "Perícias"], ["habilidades", "Habilidades"], ["rituais", "Rituais"], ["inventario", "Inventário"], ["historia", "História"]];
const ELEMENTOS = { conhecimento: "Conhecimento", energia: "Energia", morte: "Morte", sangue: "Sangue", medo: "Medo" };
const RECURSOS = { pv: "Pontos de Vida", pe: "Pontos de Esforço", san: "Sanidade", pd: "Determinação" };
const ESTADO = { salvo: "Tudo salvo", salvando: "Salvando…", offline: "Sem internet: envio quando voltar", erro: "Não foi possível salvar" };

const ordena = (mapa) => Object.entries(mapa).map(([uid, x]) => ({ uid, ...x })).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
const limpa = (o) => JSON.parse(JSON.stringify(o));

export function Recurso({ k, r, muda, trava }) {
  const max = r.max[k], v = r.atual[k];
  const poe = (n) => muda((f) => { const x = limita(n, 0, max); f.atual[k] = x === max ? null : x; });
  return html`<div class=${"recurso r-" + k} role="group" aria-label=${RECURSOS[k]}>
    <span class="recurso-nome">${RECURSOS[k]}</span>
    <span class="recurso-valor"><${Numero} valor=${v} muda=${poe} min=${0} max=${max} trava=${trava} rotulo=${RECURSOS[k] + " atuais"} /><span>/ ${max}</span></span>
    <div class="barra"><i style=${{ width: (max ? limita((v / max) * 100, 0, 100) : 0) + "%" }}></i></div>
    ${!trava && html`<div class="recurso-botoes">${[-5, -1, 1, 5].map((n) => html`<button type="button" aria-label=${(n < 0 ? "Perder " : "Recuperar ") + Math.abs(n)} onClick=${() => poe(v + n)}>${sinal(n)}</button>`)}</div>`}
  </div>`;
}

export function PaginaFicha({ onde, id, C, rola, avisa }) {
  const [s, setS] = useState({ estado: "carregando" });
  const [aba, setAba] = useState("principal");
  const sessao = useRef(null), ultima = useRef(null);
  useEffect(() => {
    setS({ estado: "carregando" });
    sessao.current = abreFicha(onde, id, (n) => { ultima.current = n.ficha; setS(n); });
    return () => sessao.current.fecha();
  }, [onde, id]);
  const r = useMemo(() => s.ficha && calcula(s.ficha, C), [s.ficha, C]);
  useEffect(() => { if (s.ficha) document.title = (s.ficha.nome || "Agente sem nome") + " · Arquivo da Ordem"; return () => { document.title = "Arquivo da Ordem"; }; }, [s.ficha?.nome]);

  // As rolagens feitas nesta ficha saem com o nome do personagem.
  useEffect(() => { rola.quem.current = s.podeEditar ? s.ficha?.nome || "" : ""; return () => { rola.quem.current = ""; }; }, [s.ficha?.nome, s.podeEditar]);

  if (s.estado === "carregando") return html`<p class="carregando">Abrindo a ficha…</p>`;
  if (!r) return html`<div class="aviso-pagina"><h1>Ficha não encontrada</h1><p>${s.falha ? "Você não tem acesso a esta ficha. Entre na campanha com o código que o mestre passou." : "Ela foi apagada, ou foi criada em outro navegador."}</p><a class="botao" href="#/">Voltar às fichas</a></div>`;

  const f = r.ficha, trava = !s.podeEditar;
  const muda = (fn) => { if (trava) return; const n = structuredClone(ultima.current || f); fn(n); ultima.current = n; sessao.current.muda(n); };
  const gasta = (n, nome) => {
    if (!n) return;
    const k = f.semSanidade ? "pd" : "pe";
    if (r.atual[k] < n) return avisa(`${nome} custa ${n} ${k.toUpperCase()} e só restam ${r.atual[k]}.`);
    muda((x) => { x.atual[k] = r.atual[k] - n; });
    avisa(n > r.limitePe ? `${nome}: −${n} ${k.toUpperCase()} (acima do seu limite por turno, ${r.limitePe})` : `${nome}: −${n} ${k.toUpperCase()}`);
  };
  const p = { r, f, C, muda, trava, rola, gasta, avisa };
  const Aba = { principal: Principal, pericias: Pericias, habilidades: Habilidades, rituais: Rituais, inventario: Inventario, historia: Historia }[aba];
  const conta = (a) => r.pendencias.filter((x) => x.aba === a).length;

  return html`<article class="ficha">
    <header class="ficha-topo">
      <div class="ficha-id">
        <input class="nome" aria-label="Nome do personagem" placeholder="Nome do personagem" value=${f.nome} disabled=${trava} onInput=${(e) => muda((x) => { x.nome = e.target.value; })} />
        <p>${[r.classe?.nome, r.sobrevivente ? "Estágio " + r.nivel : f.nex + "% de NEX", r.origem?.nome || f.origemNome, eNpc(id) ? "NPC, só você vê" : s.donoNome && "Jogador: " + s.donoNome].filter(Boolean).join(" · ")}</p>
      </div>
      <div class="ficha-acoes">
        <span class=${"estado e-" + s.estado} role="status">${trava ? "Só leitura" : onde === "local" && s.estado === "salvo" ? "Salvo neste navegador" : ESTADO[s.estado]}</span>
        <${Acoes} onde=${onde} id=${id} f=${f} avisa=${avisa} trava=${trava} />
      </div>
    </header>
    <section class="painel" aria-label="Estado do personagem">
      ${(f.semSanidade ? ["pv", "pd"] : ["pv", "san", "pe"]).map((k) => html`<${Recurso} key=${k} k=${k} r=${r} muda=${muda} trava=${trava} />`)}
      <dl class="numeros">
        <div><dt>Defesa</dt><dd>${r.defesa}</dd></div>
        <div><dt>Esquiva</dt><dd title=${r.esquiva == null ? "Precisa de treino em Reflexos" : ""}>${r.esquiva ?? "—"}</dd></div>
        <div><dt>Bloqueio</dt><dd title=${r.bloqueio == null ? "Precisa de treino em Fortitude" : "Resistência a dano"}>${r.bloqueio ?? "—"}</dd></div>
        <div><dt>Desloc.</dt><dd>${r.desloc}<small>m</small></dd></div>
        <div><dt>${f.semSanidade ? "PD" : "PE"} por turno</dt><dd>${r.limitePe}</dd></div>
        <div><dt>DT</dt><dd>${r.dt}</dd></div>
      </dl>
    </section>
    ${r.pendencias.length > 0 && !trava && html`<section class="pendencias" aria-label="Falta resolver"><h2>Falta resolver</h2><ul>${r.pendencias.map((x) => html`<li><button type="button" onClick=${() => setAba(x.aba)}>${x.texto}</button></li>`)}</ul></section>`}
    <nav class="abas" aria-label="Partes da ficha">${ABAS.map(([k, n]) => html`<button type="button" aria-current=${aba === k ? "page" : undefined} onClick=${() => setAba(k)}>${n}${conta(k) && !trava ? html`<b aria-label=${conta(k) + " pendências"}>${conta(k)}</b>` : ""}</button>`)}</nav>
    <${Aba} ...${p} />
  </article>`;
}

function Acoes({ onde, id, f, avisa, trava }) {
  const baixar = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(f, null, 2)], { type: "application/json" }));
    a.download = (f.nome || "ficha").replace(/[^\p{L}\p{N}]+/gu, "-") + ".json"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const apagar = async () => {
    if (!confirm(`Apagar a ficha de ${f.nome || "agente sem nome"}? Não dá para desfazer.`)) return;
    try { if (onde === "local") local.apaga(id); else await nuvem.apagaFicha(onde, id); location.hash = onde === "local" ? "#/" : `#/mesa/${onde}${eNpc(id) ? "/mestre" : ""}`; }
    catch { avisa("Não foi possível apagar a ficha. Tente de novo."); }
  };
  return html`<button type="button" onClick=${baixar}>Baixar cópia</button><button type="button" onClick=${() => print()}>Imprimir aba</button>${!trava && html`<button type="button" class="perigo" onClick=${apagar}>Apagar</button>`}`;
}

function OpcoesPorFonte({ lista, fontes }) {
  return Object.entries(fontes).map(([k, n]) => { const l = lista.filter((x) => (x.fonte || "casa") === k); return l.length ? html`<optgroup label=${n}>${l.map((x) => html`<option value=${x.id}>${x.nome}</option>`)}</optgroup>` : null; });
}

function Principal({ r, f, C, muda, trava, rola }) {
  const trilhas = C.trilhas.filter((t) => !t.classe || t.classe === f.classe);
  const livre = f.origem && !r.origem?.pericias;
  return html`<div class="colunas">
    <div class="coluna"><section class="bloco">
      <h2>Agente</h2>
      <div class="grade">
        <${Campo} rotulo="Jogador"><${Texto} valor=${f.jogador} trava=${trava} muda=${(v) => muda((x) => { x.jogador = v; })} /></${Campo}>
        <${Campo} rotulo="Classe"><select value=${f.classe} disabled=${trava} onChange=${(e) => muda((x) => { x.classe = e.target.value; x.trilha = ""; })}><option value="">Escolher</option><${OpcoesPorFonte} lista=${C.classes} fontes=${C.fontes} /></select></${Campo}>
        ${r.sobrevivente
          ? html`<${Campo} rotulo="Estágio"><select value=${f.estagio} disabled=${trava} onChange=${(e) => muda((x) => { x.estagio = +e.target.value; })}>${[1, 2, 3, 4, 5].map((n) => html`<option value=${n}>${n}</option>`)}</select></${Campo}>`
          : html`<${Campo} rotulo="NEX"><select value=${f.nex} disabled=${trava} onChange=${(e) => muda((x) => { x.nex = +e.target.value; })}>${NEX.map((n) => html`<option value=${n}>${n}%</option>`)}</select></${Campo}>`}
        <${Campo} rotulo="Origem"><select value=${f.origem} disabled=${trava} onChange=${(e) => muda((x) => { x.origem = e.target.value; })}><option value="">Escolher</option><${OpcoesPorFonte} lista=${C.origens} fontes=${C.fontes} /><option value="outra">Outra (criar a minha)</option></select></${Campo}>
        ${f.origem === "outra" && html`<${Campo} rotulo="Nome da origem"><${Texto} valor=${f.origemNome} trava=${trava} muda=${(v) => muda((x) => { x.origemNome = v; })} /></${Campo}>`}
        ${livre && [0, 1].map((i) => html`<${Campo} rotulo=${"Perícia da origem " + (i + 1)}><select value=${f.origemPericias[i] || ""} disabled=${trava} onChange=${(e) => muda((x) => { x.origemPericias[i] = e.target.value; })}><option value="">Escolher</option>${C.pericias.map((p) => html`<option value=${p.id} disabled=${f.origemPericias[1 - i] === p.id}>${p.nome}</option>`)}</select></${Campo}>`)}
        <${Campo} rotulo="Trilha"><select value=${f.trilha} disabled=${trava || !f.classe} onChange=${(e) => muda((x) => { x.trilha = e.target.value; })}><option value="">${f.classe ? (r.sobrevivente ? (r.nivel < 2 ? "A partir do 2º estágio" : "Escolher") : f.nex < 10 ? "A partir de 10% de NEX" : "Escolher") : "Escolha a classe antes"}</option><${OpcoesPorFonte} lista=${trilhas} fontes=${C.fontes} /></select></${Campo}>
      </div>
      ${r.origem && html`<p class="nota">${r.origem.poder ? html`<strong>${r.origem.poder}.</strong> ${r.origem.resumo}` : `Poder e perícias em ${C.fontes[r.origem.fonte]}${r.origem.pagina ? ", p. " + r.origem.pagina : ""}.`}</p>`}
      ${r.classe && html`<p class="nota"><strong>Proficiências.</strong> ${r.classe.proficiencias}</p>`}
      <label class="marca"><input type="checkbox" checked=${f.semSanidade} disabled=${trava} onChange=${(e) => muda((x) => { x.semSanidade = e.target.checked; })} /> Jogar sem Sanidade, usando Determinação</label>
    </section>
    <section class="bloco">
      <h2>Ajustes manuais</h2>
      <p class="nota">Some aqui bônus que o site não conhece. Eles entram no cálculo e continuam valendo quando o NEX mudar.</p>
      <div class="ajustes">${[["pv", "PV máximos"], ["pe", "PE máximos"], ["san", "Sanidade máxima"], ["pd", "PD máximos"], ["defesa", "Defesa"], ["desloc", "Deslocamento"], ["carga", "Carga"]].filter(([k]) => (f.semSanidade ? !["pe", "san"].includes(k) : k !== "pd")).map(([k, n]) => html`<div><span>${n}</span><${Passo} rotulo=${n} valor=${f.ajuste[k]} trava=${trava} min=${-99} max=${99} muda=${(v) => muda((x) => { x.ajuste[k] = v; })} /></div>`)}</div>
    </section>
    </div>
    <section class="bloco">
      <h2>Atributos</h2>
      <div class="atributos">${ATRIBUTOS.map(([k, n]) => html`<div class="atributo" key=${k}>
        <button type="button" class="atributo-valor" title=${"Rolar " + n} aria-label=${`Rolar ${n}, ${f.atributos[k]}`} onClick=${() => rola.teste(n, f.atributos[k], 0)}>${f.atributos[k]}</button>
        <span>${n}</span>
        ${!trava && html`<span class="mais-menos"><button type="button" aria-label=${"Diminuir " + n} disabled=${f.atributos[k] <= 0} onClick=${() => muda((x) => { x.atributos[k]--; })}>−</button><button type="button" aria-label=${"Aumentar " + n} disabled=${f.atributos[k] >= 5} onClick=${() => muda((x) => { x.atributos[k]++; })}>+</button></span>`}
      </div>`)}</div>
      <p class="nota">Clique no número para rolar os dados. Com atributo 0, rola dois e fica o pior.</p>
      <h2>Condições</h2>
      <div class="fichinhas">${C.condicoes.filter((c) => !trava || f.condicoes[c]).map((c) => html`<button type="button" aria-pressed=${!!f.condicoes[c]} disabled=${trava} onClick=${() => muda((x) => { if (x.condicoes[c]) delete x.condicoes[c]; else x.condicoes[c] = true; })}>${c}</button>`)}</div>
    </section>
  </div>`;
}

function Pericias({ r, f, muda, trava, rola }) {
  return html`<section class="bloco">
    <h2>Perícias</h2>
    <p class="nota">Clique no nome para rolar. As marcadas com ◆ vêm da origem, da classe ou de um poder e mudam junto com eles.</p>
    <div class="tabela"><table class="pericias">
      <thead><tr><th>Perícia</th><th>Dados</th><th>Bônus</th><th>Grau</th><th>Outros</th></tr></thead>
      <tbody>${r.pericias.map((p) => html`<tr key=${p.id} class=${p.grau ? "treinada" : ""}>
        <td><button type="button" class="rolar" disabled=${p.bloqueada} title=${p.bloqueada ? "Só com treinamento" : "Rolar " + p.nome} onClick=${() => rola.teste(p.nome, p.dados, p.bonus)}>${p.nome}${p.auto ? " ◆" : ""}</button>
          ${p.id === "profissao" && html`<input type="text" class="curta" aria-label="Qual profissão" placeholder="Qual?" value=${f.profissao} disabled=${trava} onInput=${(e) => muda((x) => { x.profissao = e.target.value; })} />`}</td>
        <td><select class="atr" aria-label=${"Atributo de " + p.nome} value=${p.atributo} disabled=${trava} onChange=${(e) => muda((x) => { x.pericias[p.id] = { ...x.pericias[p.id], atributo: e.target.value }; })}>${ATRIBUTOS.map(([k]) => html`<option value=${k}>${f.atributos[k]}d20 ${k}</option>`)}</select></td>
        <td class="bonus" title=${p.pen ? `Inclui −${p.pen} de carga ou proteção` : ""}>${p.bloqueada ? "—" : sinal(p.bonus)}</td>
        <td><select aria-label=${"Grau de " + p.nome} value=${p.grau} disabled=${trava} onChange=${(e) => muda((x) => { x.pericias[p.id] = { ...x.pericias[p.id], grau: +e.target.value }; })}>${GRAUS.map((g, i) => html`<option value=${i} disabled=${i === 0 && p.auto}>${g}</option>`)}</select></td>
        <td><${Numero} rotulo=${"Outros bônus de " + p.nome} valor=${p.extra} trava=${trava} min=${-50} max=${50} muda=${(v) => muda((x) => { x.pericias[p.id] = { ...x.pericias[p.id], bonus: v }; })} /></td>
      </tr>`)}</tbody>
    </table></div>
  </section>`;
}

function Automatica({ h, gasta, trava, origem }) {
  return html`<li class="linha"><div class="linha-topo"><strong>${h.nome}</strong><small>${origem}</small>${h.custo && !trava ? html`<button type="button" onClick=${() => gasta(h.custo, h.nome)}>Usar (${h.custo} PE)</button>` : ""}</div>${h.resumo && html`<p>${h.resumo}</p>`}</li>`;
}

function Habilidades({ r, f, C, muda, trava, gasta }) {
  const [abre, setAbre] = useState(false);
  const poe = (h) => muda((x) => { x.habilidades[novoId()] = limpa({ ordem: Date.now(), ...h }); });
  const filtros = [
    { id: "classe", nome: r.classe ? "Poderes de " + r.classe.nome : "Poderes de classe", passa: (p) => p.grupo === f.classe },
    { id: "geral", nome: "Poderes gerais", passa: (p) => p.grupo === "geral" },
    { id: "paranormal", nome: "Poderes paranormais", passa: (p) => p.grupo === "paranormal" },
    { id: "todos", nome: "Todos", passa: () => true },
  ];
  const minhas = ordena(f.habilidades);
  return html`<div class="colunas">
    <section class="bloco">
      <h2>Vêm sozinhas</h2>
      <ul class="lista">
        ${r.origem?.poder && html`<${Automatica} h=${{ nome: r.origem.poder, resumo: r.origem.resumo }} origem=${"Origem: " + r.origem.nome} />`}
        ${r.daClasse.map((h) => html`<${Automatica} h=${h} gasta=${gasta} trava=${trava} origem=${r.classe.nome} />`)}
        ${r.daTrilha.map((h) => html`<${Automatica} h=${h} gasta=${gasta} trava=${trava} origem=${`${r.trilha.nome}, ${h.estagio ? h.estagio + "º estágio" : h.nex + "% de NEX"}`} />`)}
      </ul>
      ${r.trilha && !r.trilha.habilidades && html`<p class="nota">As habilidades de ${r.trilha.nome} estão em ${C.fontes[r.trilha.fonte]}${r.trilha.pagina ? ", p. " + r.trilha.pagina : ""}. Adicione-as ao lado conforme ganhar.</p>`}
      ${r.classe && !r.sobrevivente && html`<p class="nota">Trilha em 10, 40, 65 e 99%. Poder de classe em 15, 30, 45, 60, 75 e 90%. Em 50%, Versatilidade: um poder ou a primeira habilidade de outra trilha.</p>`}
    </section>
    <section class="bloco">
      <div class="bloco-topo"><h2>Escolhidas</h2>${!trava && html`<button type="button" class="forte" onClick=${() => setAbre(true)}>Adicionar</button>`}</div>
      ${!minhas.length && html`<p class="vazio">Nenhum poder escolhido ainda.</p>`}
      <ul class="lista">${minhas.map((h) => html`<li class="linha" key=${h.uid}>
        <div class="linha-topo"><input type="text" aria-label="Nome da habilidade" value=${h.nome} disabled=${trava} onInput=${(e) => muda((x) => { x.habilidades[h.uid].nome = e.target.value; })} />
          <label class="mini">PE <${Numero} rotulo="Custo em PE" valor=${h.custo || 0} min=${0} trava=${trava} muda=${(v) => muda((x) => { x.habilidades[h.uid].custo = v; })} /></label>
          ${h.custo > 0 && !trava && html`<button type="button" onClick=${() => gasta(h.custo, h.nome)}>Usar</button>`}
          ${!trava && html`<button type="button" class="leve" aria-label=${"Remover " + h.nome} onClick=${() => muda((x) => { delete x.habilidades[h.uid]; })}>Remover</button>`}</div>
        ${h.requisito && html`<small>Requisito: ${h.requisito}</small>`}
        <textarea rows="2" aria-label=${"Notas de " + h.nome} placeholder="O que ela faz" value=${h.notas || ""} disabled=${trava} onInput=${(e) => muda((x) => { x.habilidades[h.uid].notas = e.target.value; })}></textarea>
        <label class="marca"><input type="checkbox" checked=${!!h.poder} disabled=${trava} onChange=${(e) => muda((x) => { x.habilidades[h.uid].poder = e.target.checked; })} /> Conta como poder de classe</label>
      </li>`)}</ul>
    </section>
    ${abre && html`<${Catalogo} titulo="Adicionar poder" lista=${C.poderes} filtros=${f.classe ? filtros : filtros.slice(1)} fontes=${C.fontes} fecha=${() => setAbre(false)}
      jaTem=${(p) => minhas.some((h) => h.ref === p.id)} detalhe=${(p) => [ELEMENTOS[p.elemento], p.requisito && "requer " + p.requisito, p.custo && p.custo + " PE"].filter(Boolean).join(" · ")}
      escolhe=${(p) => poe({ ref: p.id, nome: p.nome, custo: p.custo || 0, requisito: p.requisito, efeitos: p.efeitos, notas: "", poder: true })}
      cria=${(n) => { poe({ nome: n || "Nova habilidade", custo: 0, notas: "", poder: false }); setAbre(false); }} />`}
  </div>`;
}

function Rituais({ r, f, C, muda, trava, gasta }) {
  const [abre, setAbre] = useState(false);
  const poe = (h) => muda((x) => { x.rituais[novoId()] = { ordem: Date.now(), notas: "", ...h }; });
  const meus = ordena(f.rituais).sort((a, b) => a.circulo - b.circulo);
  const filtros = [
    ...(r.circulo ? [{ id: "pode", nome: `Que posso lançar (até ${r.circulo}º círculo)`, passa: (x) => x.circulo <= r.circulo }] : []),
    { id: "todos", nome: "Todos", passa: () => true },
    ...Object.entries(ELEMENTOS).map(([k, n]) => ({ id: k, nome: n, passa: (x) => x.elemento === k })),
  ];
  return html`<section class="bloco">
    <div class="bloco-topo"><h2>Rituais <small>DT ${r.dt}</small></h2>${!trava && html`<button type="button" class="forte" onClick=${() => setAbre(true)}>Adicionar</button>`}</div>
    ${!meus.length && html`<p class="vazio">Nenhum ritual conhecido.</p>`}
    <ul class="lista rituais">${meus.map((h) => html`<li class=${"linha el-" + h.elemento} key=${h.uid}>
      <div class="linha-topo"><input type="text" aria-label="Nome do ritual" value=${h.nome} disabled=${trava} onInput=${(e) => muda((x) => { x.rituais[h.uid].nome = e.target.value; })} />
        <select aria-label="Elemento" value=${h.elemento} disabled=${trava} onChange=${(e) => muda((x) => { x.rituais[h.uid].elemento = e.target.value; })}>${Object.entries(ELEMENTOS).map(([k, n]) => html`<option value=${k}>${n}</option>`)}</select>
        <select aria-label="Círculo" value=${h.circulo} disabled=${trava} onChange=${(e) => muda((x) => { x.rituais[h.uid].circulo = +e.target.value; })}>${[1, 2, 3, 4].map((n) => html`<option value=${n}>${n}º círculo</option>`)}</select>
        ${!trava && html`<button type="button" onClick=${() => gasta(CUSTO_CIRCULO[h.circulo], h.nome)}>Lançar (${CUSTO_CIRCULO[h.circulo]} PE)</button>
        <button type="button" class="leve" aria-label=${"Remover " + h.nome} onClick=${() => muda((x) => { delete x.rituais[h.uid]; })}>Remover</button>`}</div>
      <textarea rows="2" aria-label=${"Notas de " + h.nome} placeholder="Execução, alcance, duração, efeito, Discente e Verdadeiro" value=${h.notas || ""} disabled=${trava} onInput=${(e) => muda((x) => { x.rituais[h.uid].notas = e.target.value; })}></textarea>
    </li>`)}</ul>
    ${abre && html`<${Catalogo} titulo="Adicionar ritual" lista=${C.rituais} filtros=${filtros} fontes=${C.fontes} fecha=${() => setAbre(false)}
      jaTem=${(p) => meus.some((h) => h.ref === p.id)} detalhe=${(p) => `${ELEMENTOS[p.elemento]} ${p.circulo}`}
      escolhe=${(p) => poe({ ref: p.id, nome: p.nome, elemento: p.elemento, circulo: p.circulo })}
      cria=${(n) => { poe({ nome: n || "Novo ritual", elemento: "conhecimento", circulo: 1 }); setAbre(false); }} />`}
  </section>`;
}

function Inventario({ r, f, C, muda, trava, rola }) {
  const [abre, setAbre] = useState(false);
  const itens = ordena(f.itens), armas = itens.filter((i) => i.tipo === "arma"), resto = itens.filter((i) => i.tipo !== "arma");
  const poe = (i) => muda((x) => { x.itens[novoId()] = limpa({ ordem: Date.now(), qtd: 1, equipado: i.tipo === "protecao" || !!i.efeitos, ...i }); });
  const set = (uid, k) => (v) => muda((x) => { x.itens[uid][k] = v; });
  const filtros = [["arma", "Armas"], ["protecao", "Proteções"], ["geral", "Equipamentos"], ["municao", "Munições"], ["paranormal", "Itens paranormais"]].map(([id, nome]) => ({ id, nome, passa: (x) => x.tipo === id }));
  filtros.unshift({ id: "todos", nome: "Todos", passa: () => true });
  const comuns = (i) => html`<label class="mini">Cat. <select value=${i.categoria || 0} disabled=${trava} onChange=${(e) => set(i.uid, "categoria")(+e.target.value)}>${ROMANO.map((n, k) => html`<option value=${k}>${n}</option>`)}</select></label>
    <label class="mini">Espaços <${Numero} rotulo="Espaços" valor=${i.espacos || 0} min=${0} passo=${0.5} trava=${trava} muda=${set(i.uid, "espacos")} /></label>
    <label class="mini">Qtd. <${Numero} rotulo="Quantidade" valor=${i.qtd ?? 1} min=${0} trava=${trava} muda=${set(i.uid, "qtd")} /></label>
    ${!trava && html`<button type="button" class="leve" aria-label=${"Remover " + i.nome} onClick=${() => muda((x) => { delete x.itens[i.uid]; })}>Remover</button>`}`;
  const nome = (i) => html`<input type="text" aria-label="Nome do item" value=${i.nome || ""} disabled=${trava} onInput=${(e) => set(i.uid, "nome")(e.target.value)} />`;
  return html`<section class="bloco">
    <div class="bloco-topo"><h2>Inventário</h2>${!trava && html`<button type="button" class="forte" onClick=${() => setAbre(true)}>Adicionar</button>`}</div>
    <div class="resumo">
      <div class=${r.carga.sobrecarga ? "alerta" : ""}><span>Carga</span><strong>${String(r.carga.uso).replace(".", ",")} / ${r.carga.max}</strong></div>
      <div><span>Prestígio</span><${Passo} rotulo="Prestígio" valor=${f.prestigio} min=${0} max=${9999} trava=${trava} muda=${(v) => muda((x) => { x.prestigio = v; })} /></div>
      <div><span>Patente</span><strong>${r.patente.nome}</strong></div>
      <div><span>Crédito</span><strong>${r.patente.credito}</strong></div>
      ${r.patente.limites.map((l, k) => html`<div class=${r.patente.uso[k] > l ? "alerta" : ""}><span>Cat. ${ROMANO[k + 1]}</span><strong>${r.patente.uso[k]} / ${l}</strong></div>`)}
    </div>
    <h3>Armas</h3>
    ${!armas.length && html`<p class="vazio">Nenhuma arma.</p>`}
    <ul class="lista">${armas.map((i) => {
      const p = r.per[i.pericia] || r.per.luta, at = i.atributo || p.atributo, cr = leCritico(i.critico), fixo = danoFixo(i, r), bonus = p.bonus + (Number(i.ataqueBonus) || 0);
      return html`<li class="linha" key=${i.uid}>
        <div class="linha-topo">${nome(i)}
          <button type="button" class="forte" onClick=${() => rola.ataque(i.nome, f.atributos[at], bonus, { dano: i.dano, fixo, tipo: i.tipoDano, ...cr })}>Atacar ${f.atributos[at]}d20${sinal(bonus)}</button>
          <button type="button" onClick=${() => rola.dano(i.nome, i.dano, fixo, 1, i.tipoDano)}>Dano ${i.dano || "—"}${fixo ? sinal(fixo) : ""}</button></div>
        <details><summary>${[i.tipoDano, "crítico " + (i.critico || "x2"), i.alcance, i.prof && "arma " + i.prof, i.empunhadura].filter(Boolean).join(" · ")}</summary><div class="linha-campos">
          <label class="mini">Dano <input type="text" class="curta" value=${i.dano || ""} disabled=${trava} onInput=${(e) => set(i.uid, "dano")(e.target.value)} /></label>
          <label class="mini">Tipo <input type="text" class="curta" value=${i.tipoDano || ""} disabled=${trava} onInput=${(e) => set(i.uid, "tipoDano")(e.target.value)} /></label>
          <label class="mini">Crítico <input type="text" class="curta" value=${i.critico || ""} disabled=${trava} onInput=${(e) => set(i.uid, "critico")(e.target.value)} /></label>
          <label class="mini">Alcance <input type="text" class="curta" value=${i.alcance || ""} disabled=${trava} onInput=${(e) => set(i.uid, "alcance")(e.target.value)} /></label>
          <label class="mini">Perícia <select value=${i.pericia} disabled=${trava} onChange=${(e) => set(i.uid, "pericia")(e.target.value)}><option value="luta">Luta</option><option value="pontaria">Pontaria</option></select></label>
          <label class="mini">Atributo <select value=${at} disabled=${trava} onChange=${(e) => set(i.uid, "atributo")(e.target.value)}>${ATRIBUTOS.map(([k]) => html`<option value=${k}>${k}</option>`)}</select></label>
          <label class="mini">+ Ataque <${Numero} rotulo="Bônus de ataque" valor=${i.ataqueBonus || 0} trava=${trava} muda=${set(i.uid, "ataqueBonus")} /></label>
          <label class="mini">+ Dano <${Numero} rotulo="Bônus de dano" valor=${i.danoBonus || 0} trava=${trava} muda=${set(i.uid, "danoBonus")} /></label>
          ${comuns(i)}</div></details>
      </li>`; })}</ul>
    <h3>Equipamento</h3>
    ${!resto.length && html`<p class="vazio">Nada na mochila.</p>`}
    <ul class="lista">${resto.map((i) => html`<li class="linha" key=${i.uid}>
      <div class="linha-topo">${nome(i)}
        <label class="marca"><input type="checkbox" checked=${!!i.equipado} disabled=${trava} onChange=${(e) => set(i.uid, "equipado")(e.target.checked)} /> Em uso</label>
        ${(i.defesa > 0 || i.tipo === "protecao") && html`<label class="mini">Defesa <${Numero} rotulo="Defesa" valor=${i.defesa || 0} trava=${trava} muda=${set(i.uid, "defesa")} /></label>`}
        ${comuns(i)}</div>
      <input type="text" class="notas" aria-label=${"Notas de " + (i.nome || "item")} placeholder="Notas" value=${i.notas || ""} disabled=${trava} onInput=${(e) => set(i.uid, "notas")(e.target.value)} />
    </li>`)}</ul>
    ${abre && html`<${Catalogo} titulo="Adicionar item" lista=${C.itens} filtros=${filtros} fontes=${C.fontes} fecha=${() => setAbre(false)}
      jaTem=${(p) => itens.some((h) => h.ref === p.id)}
      detalhe=${(p) => [p.dano && `${p.dano} ${p.tipoDano || ""}`.trim(), p.critico, p.alcance, p.defesa && "Defesa +" + p.defesa, "Cat. " + ROMANO[p.categoria || 0], `${String(p.espacos ?? 0).replace(".", ",")} esp.`].filter(Boolean).join(" · ")}
      escolhe=${({ id, fonte, pagina, ...p }) => poe({ ref: id, ...p })}
      cria=${(n) => { poe({ nome: n || "Novo item", tipo: "geral", categoria: 0, espacos: 1 }); setAbre(false); }} />`}
    ${!trava && html`<button type="button" class="leve" onClick=${() => poe({ nome: "Nova arma", tipo: "arma", categoria: 0, espacos: 1, dano: "1d6", tipoDano: "", critico: "x2", alcance: "", pericia: "luta" })}>Criar arma do zero</button>`}
  </section>`;
}

function Historia({ f, muda, trava }) {
  const campos = [["aparencia", "Aparência"], ["personalidade", "Personalidade"], ["historico", "Histórico"], ["objetivo", "Objetivo"], ["notas", "Anotações da campanha"]];
  return html`<section class="bloco historia">${campos.map(([k, n]) => html`<${Campo} key=${k} rotulo=${n} classe=${k === "notas" || k === "historico" ? "inteiro" : ""}><${Texto} longo rows=${k === "notas" || k === "historico" ? 9 : 4} valor=${f.historia[k]} trava=${trava} muda=${(v) => muda((x) => { x.historia[k] = v; })} /></${Campo}>`)}</section>`;
}
