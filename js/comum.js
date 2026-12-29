import { html, useState, useRef, useEffect } from "../vendor/preact-htm.js";
export * from "../vendor/preact-htm.js";

export const limita = (v, min, max) => Math.min(max, Math.max(min, v));
export const sinal = (n) => (n < 0 ? "−" + -n : "+" + n);
export const ROMANO = ["0", "I", "II", "III", "IV"];
export const semAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function Campo({ rotulo, children, classe = "" }) {
  return html`<label class=${"campo " + classe}><span>${rotulo}</span>${children}</label>`;
}
export function Texto({ valor, muda, trava, longo, ...resto }) {
  const p = { value: valor || "", disabled: trava, onInput: (e) => muda(e.target.value), ...resto };
  return longo ? html`<textarea rows="4" ...${p}></textarea>` : html`<input type="text" ...${p} />`;
}

// Campo numérico que só confirma ao sair ou apertar Enter, para dar para apagar e redigitar.
export function Numero({ valor, muda, min = -999, max = 999, trava, rotulo, passo = 1 }) {
  const [rasc, setRasc] = useState(null);
  const ok = () => {
    if (rasc === null) return;
    const n = Number(String(rasc).replace(",", "."));
    if (rasc.trim() !== "" && Number.isFinite(n)) muda(limita(passo === 1 ? Math.round(n) : n, min, max));
    setRasc(null);
  };
  return html`<input class="numero" inputmode=${min < 0 ? "text" : "decimal"} aria-label=${rotulo} disabled=${trava}
    value=${rasc ?? String(valor ?? 0)} onFocus=${(e) => e.target.select()} onInput=${(e) => setRasc(e.target.value)} onBlur=${ok}
    onKeyDown=${(e) => {
      if (e.key === "Enter") e.target.blur();
      if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); setRasc(null); muda(limita((Number(valor) || 0) + (e.key === "ArrowUp" ? passo : -passo), min, max)); }
    }} />`;
}
export function Passo(p) {
  const { valor, muda, min = -999, max = 999, trava, rotulo } = p;
  return html`<span class="passo">
    <button type="button" aria-label=${"Diminuir " + rotulo} disabled=${trava || valor <= min} onClick=${() => muda(valor - 1)}>−</button>
    <${Numero} ...${p} />
    <button type="button" aria-label=${"Aumentar " + rotulo} disabled=${trava || valor >= max} onClick=${() => muda(valor + 1)}>+</button>
  </span>`;
}

export function Janela({ titulo, fecha, children }) {
  const r = useRef();
  useEffect(() => { r.current.showModal(); }, []);
  return html`<dialog ref=${r} class="janela" aria-label=${titulo} onClose=${fecha} onClick=${(e) => e.target === r.current && r.current.close()}>
    <div class="janela-corpo">
      <header><h2>${titulo}</h2><button type="button" class="leve" onClick=${() => r.current.close()}>Fechar</button></header>
      ${children}
    </div>
  </dialog>`;
}

// Lista com busca para escolher poderes, rituais e itens.
export function Catalogo({ titulo, lista, filtros, jaTem, detalhe, escolhe, cria, fecha, fontes }) {
  const [busca, setBusca] = useState(""), [filtro, setFiltro] = useState(filtros[0].id);
  const f = filtros.find((x) => x.id === filtro) || filtros[0], q = semAcento(busca);
  const achados = lista.filter((x) => f.passa(x) && (!q || semAcento(x.nome).includes(q)));
  return html`<${Janela} titulo=${titulo} fecha=${fecha}>
    <div class="catalogo-topo">
      <input type="search" placeholder="Buscar pelo nome" aria-label="Buscar pelo nome" value=${busca} onInput=${(e) => setBusca(e.target.value)} />
      <select aria-label="Filtrar" value=${filtro} onChange=${(e) => setFiltro(e.target.value)}>${filtros.map((x) => html`<option value=${x.id}>${x.nome}</option>`)}</select>
    </div>
    <ul class="catalogo">
      ${achados.map((x) => html`<li key=${x.id}>
        <div><strong>${x.nome}</strong><small>${[detalhe(x), fontes[x.fonte] + (x.pagina ? ", p. " + x.pagina : "")].filter(Boolean).join(" · ")}</small></div>
        <button type="button" onClick=${() => escolhe(x)}>${jaTem(x) ? "Adicionar outra vez" : "Adicionar"}</button>
      </li>`)}
      ${!achados.length && html`<li class="vazio">Nada encontrado com esse nome.</li>`}
    </ul>
    <button type="button" class="largo" onClick=${() => cria(busca)}>Criar do zero${busca ? `: “${busca}”` : ""}</button>
  </${Janela}>`;
}
