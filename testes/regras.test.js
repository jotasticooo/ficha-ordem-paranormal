import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calcula, novaFicha, normaliza, rolaTeste, rolaDano, leCritico, danoFixo, ordemCombate, avancaTurno } from "../js/regras.js";
import { diferenca, aplica } from "../js/diferenca.js";
const C = JSON.parse(readFileSync(new URL("../dados/conteudo.json", import.meta.url)));
const F = (m) => normaliza({ ...novaFicha(), ...m });
const at = (AGI, FOR, INT, PRE, VIG) => ({ AGI, FOR, INT, PRE, VIG });

test("combatente NEX 5: PV 20+VIG, PE 2+PRE, SAN 12", () => {
  const r = calcula(F({ classe: "combatente", atributos: at(2, 3, 1, 1, 2) }), C);
  assert.deepEqual([r.max.pv, r.max.pe, r.max.san, r.defesa, r.dt, r.limitePe], [22, 3, 12, 12, 12, 1]);
});
test("ocultista NEX 99 conta como nível 20", () => {
  const r = calcula(F({ classe: "ocultista", nex: 99, atributos: at(1, 1, 3, 3, 2) }), C);
  assert.deepEqual([r.nivel, r.max.pv, r.max.pe, r.max.san, r.circulo], [20, 14 + 19 * 4, 7 + 19 * 7, 20 + 19 * 5, 4]);
});
test("origens com efeito numérico", () => {
  const c = (origem, nex = 25) => calcula(F({ classe: "combatente", origem, nex }), C);
  const base = c("academico");
  assert.equal(c("desgarrado").max.pv - base.max.pv, 5);
  assert.equal(c("vitima").max.san - base.max.san, 5);
  assert.equal(c("universitario").max.pe - base.max.pe, 3);
  assert.equal(c("universitario").limitePe, 6);
  assert.equal(c("universitario").dt, base.dt);
  assert.equal(c("policial").defesa - base.defesa, 2);
  assert.equal(c("cultista-arrependido", 5).max.san, 6);
});
test("trilha entra sozinha no NEX certo", () => {
  const c = (nex) => calcula(F({ classe: "combatente", trilha: "tropa-de-choque", nex }), C);
  assert.equal(c(5).daTrilha.length, 0);
  assert.equal(c(10).daTrilha[0].nome, "Casca Grossa");
  assert.equal(c(99).daTrilha.length, 4);
});
test("perícias de origem trocam junto com a origem", () => {
  const f = F({ classe: "ocultista", origem: "policial" });
  assert.equal(calcula(f, C).per.percepcao.bonus, 5);
  f.origem = "chef";
  assert.equal(calcula(f, C).per.percepcao.bonus, 0);
  assert.equal(calcula(f, C).per.ocultismo.grau, 1);
});
test("proteção pesada e sobrecarga", () => {
  const f = F({ itens: { a: { nome: "Proteção Pesada", defesa: 10, pesada: true, espacos: 5, equipado: true } } });
  let r = calcula(f, C);
  assert.deepEqual([r.defesa, r.per.furtividade.bonus, r.carga.sobrecarga], [21, -5, false]);
  f.itens.b = { nome: "x", espacos: 1 };
  r = calcula(f, C);
  assert.deepEqual([r.defesa, r.per.furtividade.bonus, r.desloc], [16, -10, 6]);
});
test("ficha pronta não tem pendências", () => {
  const f = F({ classe: "combatente", origem: "militar", atributos: at(2, 3, 1, 1, 2), pericias: { luta: { grau: 1 }, fortitude: { grau: 1 }, atletismo: { grau: 1 }, percepcao: { grau: 1 } } });
  assert.deepEqual(calcula(f, C).pendencias, []);
});
test("sobrevivente não soma atributo por estágio", () => {
  const r = calcula(F({ classe: "sobrevivente", estagio: 3, atributos: at(1, 1, 1, 2, 2) }), C);
  assert.deepEqual([r.max.pv, r.max.pe, r.max.san, r.limitePe], [14, 6, 12, 1]);
});
test("sobrevivente: trilha por estágio, atributos e perícias", () => {
  const r = calcula(F({ classe: "sobrevivente", trilha: "durao", estagio: 3 }), C);
  assert.equal(r.max.pv, 8 + 1 + 4 + 6);
  assert.deepEqual(r.daTrilha.map((h) => h.nome), ["Durão", "Durão, 3º estágio"]);
  assert.ok(r.pendencias.some((p) => p.texto.includes("mais 4 pontos")));
});
test("poder que treina perícia, ou dá +2 se já treinada", () => {
  const f = F({ classe: "combatente", habilidades: { a: { nome: "Atlético", efeitos: { treina: ["atletismo"] } } } });
  assert.deepEqual([calcula(f, C).per.atletismo.grau, calcula(f, C).per.atletismo.bonus], [1, 5]);
  f.pericias.atletismo = { grau: 1 };
  assert.equal(calcula(f, C).per.atletismo.bonus, 7);
});
test("ordem de combate e troca de rodada", () => {
  const c = { rodada: 1, turno: "", lista: { a: { ini: 5 }, b: { ini: 18 }, c: { ini: 5 } } };
  assert.deepEqual(ordemCombate(c.lista).map((x) => x.uid), ["b", "a", "c"]);
  const seq = []; for (let i = 0; i < 4; i++) { Object.assign(c, avancaTurno(c)); seq.push(c.rodada + c.turno); }
  assert.deepEqual(seq, ["1b", "1a", "1c", "2b"]);
  assert.deepEqual(avancaTurno({ rodada: 3, turno: "z", lista: {} }), { rodada: 3, turno: "" });
});
test("dados", () => {
  const seq = (...v) => () => v.shift();
  assert.equal(rolaTeste(2, 5, seq(0.1, 0.9)).total, 24);
  assert.equal(rolaTeste(0, 0, seq(0.1, 0.9)).total, 3);
  assert.deepEqual(leCritico("19/x3"), { margem: 19, mult: 3 });
  assert.deepEqual(leCritico("18"), { margem: 18, mult: 2 });
  assert.deepEqual(leCritico("x4"), { margem: 20, mult: 4 });
  assert.deepEqual(leCritico("x2"), { margem: 20, mult: 2 });
  assert.equal(rolaDano("2d6+3", 1, 2, () => 0).total, 8);
  assert.equal(danoFixo({ pericia: "luta" }, calcula(F({ origem: "lutador" }), C)), 3);
});
test("edições simultâneas se juntam", () => {
  const base = { atual: { pv: 20 }, itens: { a: { nome: "Faca", qtd: 1 } }, l: [1] };
  const eu = { atual: { pv: 20 }, itens: { a: { nome: "Faca", qtd: 2 }, b: { nome: "Corda" } }, l: [1, 2] };
  const mestre = { atual: { pv: 9 }, itens: { a: { nome: "Faca", qtd: 1 } }, l: [1] };
  assert.deepEqual(aplica(mestre, diferenca(base, eu)), { ...eu, atual: { pv: 9 } });
  assert.deepEqual(aplica({ atual: { pv: 9 }, itens: {}, l: [1] }, diferenca(base, eu)).itens, { b: { nome: "Corda" } });
});
test("conteudo.json é coerente", () => {
  const pids = new Set(C.pericias.map((p) => p.id)), classes = new Set(C.classes.map((c) => c.id));
  assert.equal(pids.size, 28);
  for (const k of ["pericias", "classes", "origens", "trilhas", "poderes", "rituais", "itens"]) {
    assert.equal(new Set(C[k].map((x) => x.id)).size, C[k].length, "id repetido em " + k);
    for (const x of C[k]) { assert.ok(x.id && x.nome, k); if (x.fonte) assert.ok(C.fontes[x.fonte], x.nome); }
  }
  for (const o of C.origens) for (const p of o.pericias || []) assert.ok(pids.has(p), o.nome + ": " + p);
  for (const t of C.trilhas) if (t.classe) assert.ok(classes.has(t.classe), t.nome);
});
