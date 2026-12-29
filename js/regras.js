// Motor de regras: funções puras, sem tela e sem rede. Tudo aqui é recalculado a cada mudança.
export const ATRIBUTOS = [["AGI", "Agilidade"], ["FOR", "Força"], ["INT", "Intelecto"], ["PRE", "Presença"], ["VIG", "Vigor"]];
export const GRAUS = ["Destreinado", "Treinado", "Veterano", "Expert"];
export const NEX = [...Array.from({ length: 19 }, (_, i) => (i + 1) * 5), 99];
export const CUSTO_CIRCULO = { 1: 1, 2: 3, 3: 6, 4: 10 };
const CREDITO = ["Baixo", "Médio", "Alto", "Ilimitado"];
const PATENTES = [
  [200, "Agente de Elite", 3, [3, 3, 3, 2]],
  [100, "Oficial de Operações", 2, [3, 3, 2, 1]],
  [50, "Agente Especial", 1, [3, 2, 1, 0]],
  [20, "Operador", 1, [3, 1, 0, 0]],
  [-Infinity, "Recruta", 0, [2, 0, 0, 0]],
];

export const novoId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function novaFicha() {
  return {
    v: 1, nome: "", jogador: "", classe: "", origem: "", trilha: "", nex: 5, estagio: 1, prestigio: 0,
    semSanidade: false, origemNome: "", origemPericias: ["", ""], profissao: "",
    atributos: { AGI: 1, FOR: 1, INT: 1, PRE: 1, VIG: 1 },
    // null = cheio. Assim o valor atual acompanha o máximo enquanto o personagem está inteiro.
    atual: { pv: null, pe: null, san: null, pd: null },
    ajuste: { pv: 0, pe: 0, san: 0, pd: 0, defesa: 0, desloc: 0, carga: 0 },
    pericias: {}, habilidades: {}, rituais: {}, itens: {}, condicoes: {},
    historia: { aparencia: "", personalidade: "", historico: "", objetivo: "", notas: "" },
  };
}

// Completa fichas antigas ou importadas com os campos que faltarem.
export function normaliza(f) {
  const base = novaFicha(), r = { ...base, ...(f && typeof f === "object" ? f : {}) };
  for (const k of Object.keys(base)) {
    const eObj = base[k] && typeof base[k] === "object" && !Array.isArray(base[k]);
    if (eObj) r[k] = { ...base[k], ...(r[k] && typeof r[k] === "object" ? r[k] : {}) };
  }
  if (!Array.isArray(r.origemPericias)) r.origemPericias = ["", ""];
  return r;
}

const num = (v) => Number(v) || 0;
const acha = (lista, id) => (lista || []).find((x) => x.id === id);

export function calcula(ficha, C) {
  const f = normaliza(ficha), A = f.atributos;
  const classe = acha(C.classes, f.classe), origem = acha(C.origens, f.origem);
  const trilha = classe && acha(C.trilhas, f.trilha);
  const sobrev = !!classe?.sobrevivente;
  const nivel = sobrev ? num(f.estagio) || 1 : f.nex >= 99 ? 20 : Math.max(1, Math.floor(f.nex / 5));

  const ganhou = (h) => (sobrev ? nivel >= h.estagio : f.nex >= h.nex);
  const daClasse = (classe?.habilidades || []).filter(ganhou);
  const daTrilha = (trilha?.habilidades || []).filter(ganhou);
  const itens = Object.entries(f.itens).map(([uid, i]) => ({ uid, ...i }));
  const equipados = itens.filter((i) => i.equipado);

  // Soma os efeitos numéricos de tudo que está valendo.
  const ef = {}, efPer = {}, treinos = [];
  for (const e of [origem, ...daTrilha, ...Object.values(f.habilidades), ...equipados].map((x) => x?.efeitos).filter(Boolean))
    for (const [k, v] of Object.entries(e)) {
      if (k === "pericias") for (const [p, b] of Object.entries(v)) efPer[p] = (efPer[p] || 0) + num(b);
      else if (k === "treina") treinos.push(...v);
      else if (v === true) ef[k] = true;
      else ef[k] = (ef[k] || 0) + num(v);
    }

  const max = { pv: 0, pe: 0, san: 0, pd: 0 };
  if (classe) {
    const passos = nivel - 1, porNivel = (at) => (sobrev ? 0 : at);
    max.pv = classe.pv[0] + A.VIG + passos * (classe.pv[1] + porNivel(A.VIG)) + num(ef.pvNivel) * nivel + num(ef.pv);
    const peExtra = num(ef.peNivel) * nivel + num(ef.peMeioNivel) * Math.floor(nivel / 2)
      + (ef.peUniversitario ? 1 + Math.floor((nivel - 1) / 2) : 0);
    max.pe = classe.pe[0] + A.PRE + passos * (classe.pe[1] + porNivel(A.PRE)) + peExtra;
    max.san = (ef.sanInicialMetade ? Math.floor(classe.san[0] / 2) : classe.san[0]) + passos * classe.san[1] + num(ef.sanNivel) * nivel;
    max.pd = classe.pd[0] + A.PRE + passos * (classe.pd[1] + porNivel(A.PRE)) + peExtra;
    for (const k in max) max[k] = Math.max(1, max[k] + num(f.ajuste[k]));
  }
  const atual = {};
  for (const k in max) atual[k] = f.atual[k] == null ? max[k] : f.atual[k];

  // Carga
  const forcaCarga = A.FOR + (ef.cargaIntelecto ? A.INT : 0);
  const cargaMax = (forcaCarga > 0 ? forcaCarga * 5 : 2) + num(ef.carga) + (ef.cargaSomaIntelecto ? A.INT : 0) + num(f.ajuste.carga);
  const cargaUso = Math.round(itens.reduce((s, i) => s + num(i.espacos) * (i.qtd == null ? 1 : num(i.qtd)), 0) * 10) / 10;
  const sobrecarga = cargaUso > cargaMax;
  const pesada = equipados.some((i) => i.pesada);
  const penalidade = (pesada ? 5 : 0) + (sobrecarga ? 5 : 0);

  // Perícias: origem e classe treinam sozinhas; o jogador só guarda o que escolheu.
  const daOrigem = origem?.pericias || (f.origem ? f.origemPericias.filter(Boolean) : []);
  const fixas = classe?.periciasFixas || [];
  const auto = new Set([...daOrigem, ...fixas]);
  // Poder que treina uma perícia: se você já era treinado nela, vale +2.
  let treinosDePoder = 0;
  for (const p of treinos) {
    if (auto.has(p) || num(f.pericias[p]?.grau) > 0) efPer[p] = (efPer[p] || 0) + 2;
    else { auto.add(p); treinosDePoder++; }
  }
  const pericias = C.pericias.map((p) => {
    const reg = f.pericias[p.id] || {};
    const grau = Math.max(num(reg.grau), auto.has(p.id) ? 1 : 0);
    const atributo = reg.atributo || p.atributo;
    const pen = p.carga ? penalidade : 0;
    return {
      ...p, grau, auto: auto.has(p.id), atributo, dados: num(A[atributo]), extra: num(reg.bonus), pen,
      bonus: grau * 5 + num(reg.bonus) + num(efPer[p.id]) - pen, bloqueada: !!p.treinada && grau === 0,
    };
  });
  const per = Object.fromEntries(pericias.map((p) => [p.id, p]));

  const defesa = 10 + A.AGI + equipados.reduce((s, i) => s + num(i.defesa), 0) + num(ef.defesa)
    + (pesada ? num(ef.defesaPesada) : 0) + num(f.ajuste.defesa) - (sobrecarga ? 5 : 0);
  const limiteBase = sobrev ? 1 : nivel;

  const patente = PATENTES.find(([min]) => num(f.prestigio) >= min);
  const usoCategoria = [0, 0, 0, 0];
  for (const i of itens) if (i.categoria >= 1 && i.categoria <= 4) usoCategoria[i.categoria - 1] += i.qtd == null ? 1 : num(i.qtd);

  const r = {
    ficha: f, classe, origem, trilha, sobrevivente: sobrev, nivel, max, atual, efeitos: ef, pericias, per, daClasse, daTrilha, itens,
    defesa, esquiva: per.reflexos?.grau ? defesa + per.reflexos.bonus : null,
    bloqueio: per.fortitude?.grau ? per.fortitude.bonus + (ef.bloqueioVigor ? A.VIG : 0) : null,
    treinosDePoder, desloc: Math.max(0, 9 + num(f.ajuste.desloc) - (sobrecarga ? 3 : 0)),
    limitePe: limiteBase + (sobrev ? 0 : num(ef.limitePe)), dt: 10 + (sobrev ? 0 : limiteBase) + A.PRE,
    carga: { uso: cargaUso, max: cargaMax, sobrecarga }, penalidade,
    patente: { nome: patente[1], credito: CREDITO[Math.min(3, patente[2] + num(ef.credito))], limites: patente[3], uso: usoCategoria },
    circulo: classe?.conjurador ? (f.nex >= 85 ? 4 : f.nex >= 55 ? 3 : f.nex >= 25 ? 2 : 1) : 0,
  };
  r.pendencias = pendencias(r, daOrigem);
  return r;
}

export const marcos = (nex, lista) => lista.filter((n) => nex >= n).length;

// O que ainda falta escolher, ou passou do limite. São avisos: a mesa sempre pode abrir exceção.
function pendencias(r, daOrigem) {
  const { ficha: f, classe, origem, sobrevivente } = r, A = f.atributos, av = [];
  const add = (aba, texto) => av.push({ aba, texto });
  const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  if (!classe) add("principal", "Escolha uma classe");
  if (!f.origem) add("principal", "Escolha uma origem");
  {
    const saldo = (sobrevivente ? 3 + (r.nivel >= 3 ? 1 : 0) : 4 + marcos(f.nex, [20, 50, 80, 95])) - Object.values(A).reduce((s, v) => s + num(v) - 1, 0);
    if (saldo > 0) add("principal", `Distribua mais ${pl(saldo, "ponto", "pontos")} de atributo`);
    if (saldo < 0) add("principal", `Atributos passaram do limite em ${pl(-saldo, "ponto", "pontos")}`);
    if ((sobrevivente || f.nex < 20) && Object.values(A).some((v) => v > 3)) add("principal", sobrevivente ? "Sobrevivente tem no máximo 3 em cada atributo" : "Na criação, o máximo de um atributo é 3");
  }
  if (f.origem && !origem?.pericias && daOrigem.length < 2) add("principal", "Informe as duas perícias da origem");
  if (classe && classe.periciasLivres != null) {
    const treinadas = r.pericias.filter((p) => p.grau > 0).length - r.treinosDePoder;
    const total = classe.periciasFixas.length + classe.periciasEscolha.length + classe.periciasLivres + num(A.INT) + (f.origem ? 2 : 0) + num(r.efeitos.periciaExtra);
    const falta = total - treinadas;
    if (falta > 0) add("pericias", `Treine mais ${pl(falta, "perícia", "perícias")}`);
    if (falta < 0) add("pericias", `${pl(-falta, "perícia treinada", "perícias treinadas")} além do limite`);
    for (const op of classe.periciasEscolha)
      if (!op.some((id) => r.per[id]?.grau)) add("pericias", `${classe.nome} treina ${op.map((id) => r.per[id].nome).join(" ou ")}`);
    if (!sobrevivente && f.nex >= 35) {
      const sobe = classe.promocao + num(A.INT);
      const feitas = r.pericias.reduce((s, p) => s + Math.max(0, p.grau - 1), 0);
      const devidas = sobe * marcos(f.nex, [35, 70]);
      if (feitas < devidas) add("pericias", `Aumente o grau de mais ${pl(devidas - feitas, "perícia", "perícias")}`);
    }
    const cedo = !sobrevivente && r.pericias.find((p) => (p.grau === 2 && f.nex < 35) || (p.grau === 3 && f.nex < 70));
    if (cedo) add("pericias", `${cedo.nome}: ${GRAUS[cedo.grau]} só a partir de ${cedo.grau === 2 ? 35 : 70}% de NEX`);
  }
  if (classe && !sobrevivente) {
    if (f.nex >= 10 && !f.trilha) add("habilidades", "Escolha uma trilha");
    const poderes = Object.values(f.habilidades).filter((h) => h.poder).length, vagas = marcos(f.nex, [15, 30, 45, 60, 75, 90]);
    if (poderes < vagas) add("habilidades", `Escolha mais ${pl(vagas - poderes, "poder", "poderes")} de classe`);
  }
  if (sobrevivente && r.nivel >= 2 && !f.trilha) add("habilidades", "Escolha uma trilha de sobrevivente");
  if (classe?.conjurador) {
    const falta = 2 + r.nivel - Object.keys(f.rituais).length;
    if (falta > 0) add("rituais", `Aprenda mais ${pl(falta, "ritual", "rituais")}`);
  }
  if (r.carga.sobrecarga) add("inventario", "Sobrecarregado: −5 na Defesa e em perícias de carga, −3 m");
  if (!sobrevivente) r.patente.limites.forEach((l, i) => { if (r.patente.uso[i] > l) add("inventario", `Itens de categoria ${"I II III IV".split(" ")[i]} acima do limite da patente`); });
  return av;
}

// --- Combate do mestre ---
// Quem ainda não tem iniciativa está em cena, mas fora da ordem.
export const ordemCombate = (lista) => Object.entries(lista).map(([uid, x]) => ({ uid, ...x })).filter((x) => x.ini != null)
  .sort((a, b) => num(b.ini) - num(a.ini) || (a.uid < b.uid ? -1 : 1));

export function avancaTurno({ rodada, turno, lista }) {
  const o = ordemCombate(lista), i = o.findIndex((x) => x.uid === turno);
  if (!o.length) return { rodada, turno: "" };
  if (i < 0) return { rodada, turno: o[0].uid };
  return i === o.length - 1 ? { rodada: rodada + 1, turno: o[0].uid } : { rodada, turno: o[i + 1].uid };
}

// Testes das ameaças são escritos como "3d20+10". Zero dados significa rolar 2 e ficar com o pior.
export function leTeste(t) {
  const m = String(t || "").replace(/\s+/g, "").match(/^(\d*)(?:d20|O)([+-]\d+)?$/i);
  return m && { dados: m[1] === "" ? 1 : Math.min(30, Number(m[1])), bonus: Number(m[2]) || 0 };
}

export function estadoAmeaca(pv, max) {
  if (num(pv) <= 0) return { id: "derrotada", nome: "Derrotada" };
  if (pv >= max) return { id: "ilesa", nome: "Ilesa" };
  return pv <= Math.floor(max / 2) ? { id: "machucada", nome: "Machucada" } : { id: "ferida", nome: "Ferida" };
}

export function poeEmCena(combate, a, qtd, id = novoId) {
  const lista = { ...combate.lista }, iguais = Object.values(lista).filter((x) => x.base === a.id);
  let n = Math.max(iguais.length, ...iguais.map((x) => Number(x.nome.match(/ (\d+)$/)?.[1]) || 0));
  for (let i = 0; i < qtd; i++) { n++; lista[id()] = { base: a.id, nome: n === 1 && qtd === 1 ? a.nome : `${a.nome} ${n}`, ini: null, pv: a.pv, pvMax: a.pv, defesa: a.defesa ?? 0, condicoes: {}, nota: "", ordem: n }; }
  return { ...combate, lista };
}

// Ao diminuir a quantidade, saem primeiro as derrotadas e depois as ilesas mais novas.
export function tiraDeCena(combate, base, qtd, uid) {
  const peso = (x) => (x.pv <= 0 ? 0 : x.pv >= x.pvMax ? 1 : 2);
  const saem = uid ? [uid] : Object.entries(combate.lista).filter(([, x]) => x.base === base).sort(([, a], [, b]) => peso(a) - peso(b) || num(b.ordem) - num(a.ordem)).slice(0, qtd).map(([k]) => k);
  let c = { ...combate, lista: { ...combate.lista } };
  for (const k of saem) {
    if (c.turno === k) c = { ...c, ...avancaTurno(c) };
    delete c.lista[k];
    if (c.turno === k) c.turno = "";
  }
  return c;
}

// --- Sessões ---
// Um assunto aparece da sessão em que surgiu até a sessão em que foi resolvido.
export const assuntosDaSessao = (assuntos, n) => Object.entries(assuntos).map(([id, x]) => ({ id, ...x }))
  .filter((x) => x.criado <= n && (!x.resolvido || x.resolvido >= n))
  .sort((a, b) => (a.resolvido > 0) - (b.resolvido > 0) || a.criado - b.criado || a.texto.localeCompare(b.texto, "pt-BR"));

export const retratoAgentes = (agentes) => agentes.map(({ r }) => ({
  nome: r.ficha.nome || "Agente sem nome",
  recursos: (r.ficha.semSanidade ? ["pv", "pd"] : ["pv", "san", "pe"]).map((k) => `${k.toUpperCase()} ${r.atual[k]}/${r.max[k]}`).join(" · "),
  condicoes: Object.keys(r.ficha.condicoes).join(", "),
}));

// --- Dados ---
const d = (faces, rnd) => 1 + Math.floor(rnd() * faces);

export function rolaTeste(dados, bonus, rnd = Math.random) {
  const pior = dados <= 0, qtd = pior ? 2 : dados;
  const rolagens = Array.from({ length: qtd }, () => d(20, rnd));
  const natural = pior ? Math.min(...rolagens) : Math.max(...rolagens);
  return { rolagens, natural, pior, bonus, total: natural + bonus };
}

export function leCritico(txt) {
  const s = String(txt || "");
  return { margem: Number(s.match(/(?:^|[^x\d])(1\d|20)/)?.[1]) || 20, mult: Number(s.match(/x\s*(\d+)/i)?.[1]) || 2 };
}

// Aceita "2d6+3", "1d8 + 1d6 - 1". O crítico multiplica só os dados.
export function rolaDano(expr, bonus = 0, mult = 1, rnd = Math.random) {
  const partes = String(expr || "").replace(/\s+/g, "").match(/[+-]?(?:\d*d\d+|\d+)/gi) || [];
  let total = bonus; const rolagens = [];
  for (const p of partes) {
    const sinal = p[0] === "-" ? -1 : 1, m = p.replace(/^[+-]/, "").match(/^(\d*)d(\d+)$/i);
    if (!m) { total += sinal * parseInt(p.replace(/^[+-]/, ""), 10); continue; }
    const n = Math.min(100, (Number(m[1]) || 1) * mult);
    for (let i = 0; i < n; i++) { const v = d(Number(m[2]) || 1, rnd); rolagens.push(v); total += sinal * v; }
  }
  return { rolagens, bonus, total: Math.max(0, total) };
}

export function danoFixo(arma, r) {
  const corpo = arma.pericia !== "pontaria";
  return (corpo ? num(r.ficha.atributos.FOR) + num(r.efeitos.danoCorpo) : 0) + (arma.fogo ? num(r.efeitos.danoFogo) : 0) + num(arma.danoBonus);
}
