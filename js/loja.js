// Onde as fichas moram: neste navegador (local) ou numa mesa (nuvem).
import cfg from "../config.js";
import { diferenca, aplica } from "./diferenca.js";
import { normaliza, novoId } from "./regras.js";

// ---------- Local ----------
const PRE = "ordem:ficha:";
const ouvintes = new Set();
const avisa = (chave) => ouvintes.forEach((f) => f(chave));
addEventListener("storage", (e) => { if (!e.key || e.key.startsWith(PRE)) avisa(e.key); });

const leLocal = (id) => { try { const t = localStorage.getItem(PRE + id); return t && normaliza(JSON.parse(t)); } catch { return null; } };
export const local = {
  lista() {
    return Object.keys(localStorage).filter((k) => k.startsWith(PRE)).map((k) => ({ id: k.slice(PRE.length), ficha: leLocal(k.slice(PRE.length)) }))
      .filter((x) => x.ficha).sort((a, b) => (b.ficha.editadaEm || 0) - (a.ficha.editadaEm || 0));
  },
  le: leLocal,
  salva(id, ficha) { localStorage.setItem(PRE + id, JSON.stringify({ ...ficha, editadaEm: Date.now() })); avisa(PRE + id); },
  cria(ficha) { const id = novoId(); local.salva(id, normaliza(ficha)); return id; },
  apaga(id) { localStorage.removeItem(PRE + id); avisa(PRE + id); },
  observa(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
};

function sessaoLocal(id, aoMudar) {
  let atual = leLocal(id);
  aoMudar({ ficha: atual, estado: "salvo", podeEditar: true });
  const para = local.observa((k) => { if (!k || k === PRE + id) { atual = leLocal(id); aoMudar({ ficha: atual, estado: "salvo", podeEditar: true }); } });
  return {
    muda(ficha) {
      try { local.salva(id, ficha); } catch { aoMudar({ ficha, estado: "erro", podeEditar: true }); }
    },
    fecha: para,
  };
}

// ---------- Nuvem ----------
export const temNuvem = !!cfg;
let fb, db, auth, pronto;
function liga() {
  return (pronto ||= import("../vendor/firebase.js").then((m) => {
    fb = m;
    const app = m.initializeApp(cfg);
    auth = m.getAuth(app); db = m.getFirestore(app);
    if (cfg.emulador) {
      m.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
      m.connectFirestoreEmulator(db, "127.0.0.1", 8085);
    }
  }));
}
const ref = (...p) => fb.doc(db, ...p);
const col = (...p) => fb.collection(db, ...p);
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const codigoNovo = () => Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => ALFABETO[n % ALFABETO.length]).join("");
export const limpaCodigo = (t) => (String(t).split("/").pop() || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const eu = () => auth.currentUser;
// Fichas de NPC ficam numa pasta que só o mestre lê.
export const eNpc = (id) => String(id).startsWith("npc-");
const pasta = (id) => (eNpc(id) ? "npcs" : "fichas");
const meuNome = () => eu().displayName || "Agente";

// Liga um ouvinte que depende do carregamento do Firebase e devolve a função que o encerra.
function assina(comecar, erro) {
  let para = null, morto = false;
  liga().then(() => { if (!morto) para = comecar(); }).catch(erro);
  return () => { morto = true; para?.(); };
}

export const nuvem = {
  usuario(fn) { return assina(() => fb.onAuthStateChanged(auth, (u) => fn(u && { uid: u.uid, nome: u.displayName || "Agente" })), () => fn(null)); },
  async entra() {
    await liga();
    if (cfg.emulador) {
      const n = new URLSearchParams(location.search).get("teste") || "Agente";
      return fb.signInWithCredential(auth, fb.GoogleAuthProvider.credential(JSON.stringify({ sub: n, email: n + "@exemplo.com", email_verified: true, name: n })));
    }
    return fb.signInWithPopup(auth, new fb.GoogleAuthProvider());
  },
  async sai() { await liga(); await fb.signOut(auth); },
  mesas(fn, erro) { return assina(() => fb.onSnapshot(ref("usuarios", eu().uid), (s) => fn(Object.entries(s.data()?.mesas || {}).map(([codigo, nome]) => ({ codigo, nome }))), erro), erro); },
  async criaMesa(nome) {
    await liga();
    const c = codigoNovo();
    await fb.setDoc(ref("mesas", c), { nome, mestre: eu().uid, criadaEm: fb.serverTimestamp() });
    await nuvem.entraMesa(c);
    return c;
  },
  async entraMesa(texto) {
    await liga();
    const c = limpaCodigo(texto);
    const m = c && (await fb.getDoc(ref("mesas", c)));
    if (!m || !m.exists()) throw new Error("Não existe campanha com esse código. Confira com o mestre.");
    await fb.setDoc(ref("mesas", c, "membros", eu().uid), { nome: meuNome() });
    await fb.setDoc(ref("usuarios", eu().uid), { mesas: { [c]: m.data().nome } }, { merge: true });
    return c;
  },
  async saiMesa(c) {
    await liga();
    await fb.deleteDoc(ref("mesas", c, "membros", eu().uid));
    await fb.setDoc(ref("usuarios", eu().uid), { mesas: { [c]: fb.deleteField() } }, { merge: true });
  },
  mesa(c, fn, erro) {
    return assina(() => {
      const est = {}, emite = (k) => (v) => { est[k] = v; if (est.mesa && est.membros && est.fichas) fn({ ...est, souMestre: est.mesa.mestre === eu().uid }); };
      const paras = [
        fb.onSnapshot(ref("mesas", c), (s) => (s.exists() ? emite("mesa")(s.data()) : erro(new Error("Esta campanha não existe."))), erro),
        fb.onSnapshot(col("mesas", c, "membros"), (s) => emite("membros")(s.docs.map((d) => ({ uid: d.id, ...d.data() }))), erro),
        fb.onSnapshot(col("mesas", c, "fichas"), (s) => emite("fichas")(s.docs.map((d) => ({ id: d.id, dono: d.data().dono, donoNome: d.data().donoNome, ficha: normaliza(d.data().dados) }))), erro),
      ];
      return () => paras.forEach((p) => p());
    }, erro);
  },
  async enviaFicha(c, ficha, npc = false) {
    await liga();
    const id = (npc ? "npc-" : "") + novoId();
    await fb.setDoc(ref("mesas", c, pasta(id), id), { dono: eu().uid, donoNome: meuNome(), dados: normaliza(ficha) });
    return id;
  },
  async mudaFicha(c, id, ops) {
    if (!ops.length) return;
    await liga();
    const args = ops.flatMap((o) => [new fb.FieldPath("dados", ...o.caminho), o.apaga ? fb.deleteField() : o.valor]);
    await fb.updateDoc(ref("mesas", c, pasta(id), id), ...args);
  },
  rolagens(c, fn, erro) {
    return assina(() => fb.onSnapshot(fb.query(col("mesas", c, "rolagens"), fb.orderBy("em", "desc"), fb.limit(30)), (s) =>
      fn(s.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { ...x, id: d.id, em: x.em?.toMillis() || Date.now(), minha: x.uid === eu()?.uid }; })), erro), erro);
  },
  async publicaRolagem(c, { id, quem, nome, total, det, critico }) {
    await liga();
    const corta = (t, n) => String(t || "").slice(0, n);
    await fb.setDoc(ref("mesas", c, "rolagens", id), { uid: eu().uid, autor: corta(meuNome(), 120), quem: corta(quem, 120), nome: corta(nome, 160), total, det: corta(det, 400), critico: !!critico, em: fb.serverTimestamp() });
  },
  async apagaFicha(c, id) { await liga(); await fb.deleteDoc(ref("mesas", c, pasta(id), id)); },
  npcs(c, fn, erro) { return assina(() => fb.onSnapshot(col("mesas", c, "npcs"), (s) => fn(s.docs.map((d) => ({ id: d.id, npc: true, ficha: normaliza(d.data().dados) }))), erro), erro); },
  sessoes(c, fn, erro) { return assina(() => fb.onSnapshot(col("mesas", c, "sessoes"), (s) => fn(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.numero - b.numero)), erro), erro); },
  // Começar uma sessão também guarda, na anterior, como os agentes terminaram.
  async criaSessao(c, dados, anterior) {
    await liga();
    const id = novoId();
    if (anterior) await fb.updateDoc(ref("mesas", c, "sessoes", anterior.id), { agentes: anterior.agentes });
    await fb.setDoc(ref("mesas", c, "sessoes", id), dados);
    return id;
  },
  async apagaSessao(c, id) { await liga(); await fb.deleteDoc(ref("mesas", c, "sessoes", id)); },
};

function sessaoNuvem(c, id, aoMudar) {
  let base = null, minha = null, meta = {}, relogio = null, erro = false, enviando = 0;
  const estado = () => (erro ? "erro" : !navigator.onLine ? "offline" : relogio || enviando ? "salvando" : "salvo");
  const emite = () => aoMudar({ ficha: minha, estado: estado(), ...meta });
  const falha = (e) => { console.error(e); aoMudar({ ficha: null, falha: e, estado: "erro" }); };
  async function envia() {
    clearTimeout(relogio); relogio = null;
    const ops = base && minha ? diferenca(base, minha) : [];
    if (!ops.length) return emite();
    enviando++; emite();
    try { await nuvem.mudaFicha(c, id, ops); erro = false; }
    catch (e) { console.error(e); erro = true; }
    enviando--; emite();
  }
  const paras = [
    assina(() => fb.onSnapshot(ref("mesas", c), (s) => { meta.mestre = s.data()?.mestre; meta.podeEditar = eu()?.uid === meta.mestre || eu()?.uid === meta.dono; if (minha) emite(); }, falha), falha),
    assina(() => fb.onSnapshot(ref("mesas", c, pasta(id), id), (s) => {
      if (!s.exists()) { base = minha = null; return aoMudar({ ficha: null, estado: "salvo" }); }
      const servidor = s.data().dados;
      // Mantém por cima o que eu digitei e ainda não foi enviado.
      minha = normaliza(base ? aplica(servidor, diferenca(base, minha)) : servidor);
      base = servidor;
      meta.dono = s.data().dono; meta.donoNome = s.data().donoNome;
      meta.podeEditar = eu()?.uid === meta.dono || eu()?.uid === meta.mestre;
      emite();
    }, falha), falha),
  ];
  const rede = () => emite();
  addEventListener("online", rede); addEventListener("offline", rede); addEventListener("pagehide", envia);
  return {
    muda(ficha) { if (!meta.podeEditar) return; minha = ficha; clearTimeout(relogio); relogio = setTimeout(envia, 350); emite(); },
    fecha() { if (relogio) envia(); paras.forEach((p) => p()); removeEventListener("online", rede); removeEventListener("offline", rede); removeEventListener("pagehide", envia); },
  };
}

export const abreFicha = (onde, id, aoMudar) => (onde === "local" ? sessaoLocal(id, aoMudar) : sessaoNuvem(onde, id, aoMudar));

// Documentos que as regras do Firestore só deixam o mestre ler: painel da campanha e sessões.
function abreSecreto(caminho, completa, podeCriar, aoMudar) {
  let base = null, meu = null, existe = false, relogio = null, enviando = 0, erro = false, sumiu = false;
  const emite = () => aoMudar({ dados: meu, sumiu, estado: erro ? "erro" : relogio || enviando ? "salvando" : "salvo" });
  async function envia() {
    clearTimeout(relogio); relogio = null;
    const ops = base && meu ? diferenca(base, meu) : [];
    if (!ops.length) return emite();
    const alvo = ref(...caminho), novo = !existe;
    enviando++; emite();
    try {
      if (novo) await fb.setDoc(alvo, meu);
      else await fb.updateDoc(alvo, ...ops.flatMap((o) => [new fb.FieldPath(...o.caminho), o.apaga ? fb.deleteField() : o.valor]));
      erro = false;
    } catch (e) { console.error(e); erro = true; }
    enviando--; emite();
  }
  const falha = (e) => { console.error(e); erro = true; emite(); };
  const para = assina(() => fb.onSnapshot(ref(...caminho), (s) => {
    existe = s.exists(); sumiu = !existe && !podeCriar;
    if (sumiu) { base = meu = null; return emite(); }
    const servidor = completa(s.data());
    meu = base ? completa(aplica(servidor, diferenca(base, meu))) : servidor; base = servidor; emite();
  }, falha), falha);
  addEventListener("pagehide", envia);
  return {
    muda(p) { if (sumiu) return; meu = p; clearTimeout(relogio); relogio = setTimeout(envia, 350); emite(); },
    fecha() { if (relogio) envia(); para(); removeEventListener("pagehide", envia); },
  };
}
const completaPainel = (p) => ({ notas: "", ameacas: {}, assuntos: {}, ...p, combate: { rodada: 1, turno: "", lista: {}, ...p?.combate } });
export const abrePainel = (c, fn) => abreSecreto(["mesas", c, "mestre", "painel"], completaPainel, true, fn);
export const abreSessao = (c, id, fn) => abreSecreto(["mesas", c, "sessoes", id], (p) => p, false, fn);

let ameacas = null;
export async function carregaAmeacas() {
  const r = await fetch("dados/ameacas.json", { cache: "no-cache" }).catch((e) => { if (!ameacas) throw e; });
  if (r?.ok) ameacas = (await r.json()).ameacas; else if (!ameacas) throw new Error("ameacas.json indisponível");
  return ameacas;
}

// ---------- Conteúdo do RPG ----------
// O site relê dados/conteudo.json de tempos em tempos: publicou no GitHub, as fichas abertas recebem.
export function observaConteudo(fn, novidade) {
  let texto = null;
  const busca = async () => {
    try {
      const r = await fetch("dados/conteudo.json", { cache: "no-cache" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const t = await r.text();
      if (t === texto) return;
      const c = JSON.parse(t);
      if (!Array.isArray(c.classes) || !Array.isArray(c.pericias)) throw new Error("conteudo.json incompleto");
      const primeira = texto === null;
      texto = t; fn(c);
      if (!primeira) novidade(c);
    } catch (e) { console.error("Conteúdo não atualizado, mantendo o anterior:", e); if (texto === null) fn(null, e); }
  };
  busca();
  const i = setInterval(busca, 5 * 60 * 1000);
  const foco = () => { if (!document.hidden) busca(); };
  document.addEventListener("visibilitychange", foco);
  return () => { clearInterval(i); document.removeEventListener("visibilitychange", foco); };
}
