// Envia para a nuvem só o que mudou. Assim o mestre mexe nos PV enquanto o jogador edita o inventário, sem um apagar o outro.
const eObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function diferenca(antes, depois, caminho = []) {
  const ops = [];
  for (const k of new Set([...Object.keys(antes || {}), ...Object.keys(depois || {})])) {
    const a = antes?.[k], b = depois?.[k], c = [...caminho, k];
    if (b === undefined) { if (a !== undefined) ops.push({ caminho: c, apaga: true }); }
    else if (eObj(a) && eObj(b)) ops.push(...diferenca(a, b, c));
    else if (!igual(a, b)) ops.push({ caminho: c, valor: b });
  }
  return ops;
}

export function aplica(base, ops) {
  const r = structuredClone(base);
  for (const { caminho, valor, apaga } of ops) {
    let o = r;
    // Se alguém apagou o item inteiro enquanto eu editava um campo dele, a exclusão vence.
    const pai = caminho.slice(0, -1);
    if (!pai.every((k) => (eObj(o[k]) ? ((o = o[k]), true) : false))) continue;
    if (apaga) delete o[caminho.at(-1)]; else o[caminho.at(-1)] = structuredClone(valor);
  }
  return r;
}
