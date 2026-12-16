// Junta dados estáticos do Data Dragon (pt_BR) com as partidas coletadas
// e gera app/data/app-data.json + ícones, usados pelo app desktop.
// Uso: node build-data.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MATCHES = path.join(ROOT, 'data/matches.json');
const OUTDIR = path.join(ROOT, 'app/data');
const ICONS = path.join(OUTDIR, 'icons');
fs.mkdirSync(ICONS, { recursive: true });

const DD = 'https://ddragon.leagueoflegends.com';
const version = (await (await fetch(`${DD}/api/versions.json`)).json())[0];
const dd = async f => (await (await fetch(`${DD}/cdn/${version}/data/pt_BR/${f}.json`)).json()).data;
const [champs, traits, items, augs] = await Promise.all(['tft-champion', 'tft-trait', 'tft-item', 'tft-augments'].map(dd));

const { matches } = JSON.parse(fs.readFileSync(MATCHES, 'utf8'));
const setNum = Math.max(...Object.values(matches).map(m => m.set));
const games = Object.values(matches).filter(m => m.set === setNum);
const boards = games.flatMap((m, gi) => m.players.map(p => ({ ...p, gi })));
console.log(`Set ${setNum}: ${games.length} partidas, ${boards.length} tabuleiros`);

const COMPONENTS = new Set(['BFSword', 'RecurveBow', 'NeedlesslyLargeRod', 'TearOfTheGoddess', 'ChainVest', 'NegatronCloak', 'GiantsBelt', 'SparringGloves', 'Spatula', 'FryingPan'].map(x => 'DA_' + x));
const name = (tbl, id) => tbl[id]?.name || id.replace(/^DA_(19_)?/, '').replace(/19$/, '');
const stat = () => ({ n: 0, sum: 0, top4: 0, win: 0 });
const add = (s, pl) => { s.n++; s.sum += pl; if (pl <= 4) s.top4++; if (pl === 1) s.win++; };
const fin = s => ({ jogos: s.n, colocacaoMedia: +(s.sum / s.n).toFixed(2), top4: +(s.top4 / s.n * 100).toFixed(1), vitoria: +(s.win / s.n * 100).toFixed(1) });
const isUnique = t => /UniqueTrait/.test(t);

// ----- Composições: trait principal (mais unidades) + carry (unidade com mais itens) -----
function compKey(b) {
  const main = b.traits.filter(t => !isUnique(t.name)).sort((a, c) => c.style - a.style || c.units - a.units)[0];
  const carry = [...b.units].sort((a, c) => c.items.length - a.items.length || (champs[c.id]?.cost || 0) - (champs[a.id]?.cost || 0) || c.star - a.star)[0];
  if (!main || !carry) return null;
  return `${main.name}|${carry.id}`;
}
const comps = {};
for (const b of boards) {
  const k = compKey(b); if (!k) continue; b.comp = k;
  const c = comps[k] ??= { s: stat(), units: {}, carryItems: {}, levels: {}, traits: {} };
  add(c.s, b.placement);
  c.levels[b.level] = (c.levels[b.level] || 0) + 1;
  for (const u of b.units) c.units[u.id] = (c.units[u.id] || 0) + 1;
  for (const t of b.traits) if (!isUnique(t.name)) c.traits[`${t.name}|${t.units}`] = (c.traits[`${t.name}|${t.units}`] || 0) + 1;
  const carry = b.units.find(u => u.id === k.split('|')[1]);
  for (const it of carry.items) c.carryItems[it] = (c.carryItems[it] || 0) + 1;
}
const MIN_COMP = Math.max(8, Math.round(boards.length * 0.006));
const top = (obj, n, min = 0) => Object.entries(obj).sort((a, b) => b[1] - a[1]).filter(([, v]) => v >= min).slice(0, n);
const compList = Object.entries(comps).filter(([, c]) => c.s.n >= MIN_COMP).map(([k, c]) => {
  const [trait, carry] = k.split('|');
  return {
    id: k, nome: `${name(traits, trait)} · ${name(champs, carry)}`, trait, carry, ...fin(c.s),
    unidades: top(c.units, 9).map(([id, v]) => ({ id, freq: +(v / c.s.n * 100).toFixed(0) })),
    itensCarry: top(c.carryItems, 5).filter(([id]) => !COMPONENTS.has(id)).map(([id, v]) => ({ id, freq: +(v / c.s.n * 100).toFixed(0) })),
    traitsAtivas: top(c.traits, 5).map(([tk, v]) => ({ id: tk.split('|')[0], unidades: +tk.split('|')[1], freq: +(v / c.s.n * 100).toFixed(0) })),
    nivelFinal: +top(c.levels, 1)[0][0],
  };
}).sort((a, b) => a.colocacaoMedia - b.colocacaoMedia);
const tierOf = avg => avg <= 3.9 ? 'S' : avg <= 4.25 ? 'A' : avg <= 4.6 ? 'B' : 'C';
compList.forEach(c => c.tier = tierOf(c.colocacaoMedia));

// ----- Confrontos: quando duas comps estão no mesmo lobby, quem fica na frente -----
const vs = {};
const compIds = new Set(compList.map(c => c.id));
for (const m of games.map((_, gi) => boards.filter(b => b.gi === gi))) {
  for (const a of m) for (const b of m) {
    if (a === b || !compIds.has(a.comp) || !compIds.has(b.comp) || a.comp === b.comp) continue;
    const r = (vs[a.comp] ??= {})[b.comp] ??= { n: 0, ahead: 0 };
    r.n++; if (a.placement < b.placement) r.ahead++;
  }
}
for (const c of compList) {
  const rows = Object.entries(vs[c.id] || {}).filter(([, r]) => r.n >= 5).map(([o, r]) => ({ contra: o, jogos: r.n, naFrente: +(r.ahead / r.n * 100).toFixed(0) }));
  c.venceDe = rows.filter(r => r.naFrente >= 55).sort((a, b) => b.naFrente - a.naFrente).slice(0, 4);
  c.perdePara = rows.filter(r => r.naFrente <= 45).sort((a, b) => a.naFrente - b.naFrente).slice(0, 4);
}

// ----- Unidades -----
const units = {};
for (const b of boards) for (const u of b.units) {
  const x = units[u.id] ??= { s: stat(), s3: stat(), items: {}, combos: {} };
  add(x.s, b.placement); if (u.star === 3) add(x.s3, b.placement);
  const full = u.items.filter(i => !COMPONENTS.has(i));
  for (const it of full) (x.items[it] ??= stat(), add(x.items[it], b.placement));
  if (full.length === 3) { const k = [...full].sort().join('+'); (x.combos[k] ??= stat(), add(x.combos[k], b.placement)); }
}
const unitTraits = {};
for (const b of boards) for (const u of b.units) unitTraits[u.id] ??= new Set();
const unitList = Object.values(champs).map(ch => {
  const x = units[ch.id];
  const minIt = Math.max(5, (x?.s.n || 0) * 0.04);
  return {
    id: ch.id, nome: ch.name, custo: ch.cost,
    ...(x ? fin(x.s) : { jogos: 0 }),
    tresEstrelas: x && x.s3.n >= 5 ? fin(x.s3) : null,
    melhoresItens: x ? Object.entries(x.items).filter(([, s]) => s.n >= minIt).map(([id, s]) => ({ id, ...fin(s) })).sort((a, b) => a.colocacaoMedia - b.colocacaoMedia).slice(0, 6) : [],
    combos: x ? Object.entries(x.combos).filter(([, s]) => s.n >= 4).sort((a, b) => b[1].n - a[1].n).slice(0, 3).map(([k, s]) => ({ itens: k.split('+'), ...fin(s) })) : [],
    comps: compList.filter(c => c.unidades.some(u => u.id === ch.id && u.freq >= 50)).map(c => c.id),
  };
}).filter(u => u.jogos > 0).sort((a, b) => a.custo - b.custo || a.nome.localeCompare(b.nome));

// ----- Traits (breakpoints observados nas partidas) -----
const tr = {};
for (const b of boards) for (const t of b.traits) {
  const x = tr[t.name] ??= { s: stat(), tiers: {} };
  add(x.s, b.placement);
  const y = x.tiers[t.tier] ??= { s: stat(), min: 99 };
  add(y.s, b.placement); y.min = Math.min(y.min, t.units);
}
const traitList = Object.entries(tr).map(([id, x]) => ({
  id, nome: name(traits, id), unica: isUnique(id), ...fin(x.s),
  niveis: Object.entries(x.tiers).sort((a, b) => a[0] - b[0]).map(([tier, y]) => ({ tier: +tier, unidades: y.min, ...fin(y.s) })),
})).filter(t => !t.unica || t.jogos >= 10).sort((a, b) => a.unica - b.unica || a.colocacaoMedia - b.colocacaoMedia);

// ----- Itens -----
const it = {};
for (const b of boards) for (const u of b.units) for (const i of u.items) (it[i] ??= stat(), add(it[i], b.placement));
const itemList = Object.entries(it).filter(([id, s]) => s.n >= 10 && !COMPONENTS.has(id)).map(([id, s]) => ({ id, nome: name(items, id), ...fin(s) })).sort((a, b) => a.colocacaoMedia - b.colocacaoMedia);

// ----- Augments (só texto/descrição; estatística se houver amostra) -----
const au = {};
for (const b of boards) for (const a of b.augments) (au[a] ??= stat(), add(au[a], b.placement));
const augList = Object.entries(au).filter(([, s]) => s.n >= 8).map(([id, s]) => ({ id, nome: name(augs, id), descricao: augs[id]?.description || '', ...fin(s) })).sort((a, b) => a.colocacaoMedia - b.colocacaoMedia);

// ----- Ícones -----
const icon = async (group, file, id) => {
  const dest = path.join(ICONS, `${id}.png`);
  if (fs.existsSync(dest) || !file) return;
  const r = await fetch(`${DD}/cdn/${version}/img/${group}/${file}`);
  if (r.ok) fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
};
// Ícones de tudo que o Data Dragon tem (as fontes externas citam ids que nossa amostra pode não ter).
const jobs = [
  ...Object.values(champs).map(c => icon('tft-champion', c.image.icon || c.image.full, c.id)),
  ...Object.values(traits).map(t => icon('tft-trait', t.image.full, t.id)),
  ...Object.values(items).map(i => icon('tft-item', i.image.full, i.id)),
  ...Object.values(augs).map(a => icon('tft-augment', a.image.full, a.id)),
];
for (let i = 0; i < jobs.length; i += 20) await Promise.all(jobs.slice(i, i + 20));

const names = {};
for (const tbl of [champs, traits, items, augs]) for (const [id, v] of Object.entries(tbl)) names[id] = v.name;
const out = {
  geradoEm: new Date().toISOString(), versaoDados: version, set: setNum,
  amostra: { partidas: games.length, tabuleiros: boards.length, fonte: `Partidas ranqueadas Challenger/GM/Master (${[...new Set(games.map(g => (g.platform || 'br1').toUpperCase()))].join(', ')}) via API oficial da Riot`, porServidor: Object.fromEntries([...new Set(games.map(g => g.platform || 'br1'))].map(p => [p, games.filter(g => (g.platform || 'br1') === p).length])) },
  nomes: names, custos: Object.fromEntries(Object.values(champs).map(c => [c.id, c.cost])),
  descricoes: Object.fromEntries(Object.values(augs).filter(a => a.description).map(a => [a.id, a.description])), comps: compList, unidades: unitList, traits: traitList, itens: itemList, augments: augList,
};
fs.writeFileSync(path.join(OUTDIR, 'app-data.json'), JSON.stringify(out));
console.log(`comps ${compList.length}, unidades ${unitList.length}, traits ${traitList.length}, itens ${itemList.length}, augments ${augList.length}`);
