// Coleta partidas ranqueadas de alto elo pela API oficial da Riot (TFT).
// Uso: RIOT_API_KEY=... node collect-matches.mjs [maxPartidas] [plataforma] [regiao]
// A chave vem só da variável de ambiente; nunca coloque no código.
import fs from 'node:fs';
import path from 'node:path';

const KEY = process.env.RIOT_API_KEY;
if (!KEY) { console.error('Defina RIOT_API_KEY'); process.exit(1); }
const MAX = Number(process.argv[2] || 200);
const PLATFORM = process.argv[3] || 'br1';
const REGION = process.argv[4] || 'americas';
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../data/matches.json');

// Limite da chave de desenvolvimento: 20 req/s e 100 req/2min.
const stamps = [];
async function throttle() {
  for (;;) {
    const now = Date.now();
    while (stamps.length && now - stamps[0] > 121000) stamps.shift();
    const lastSec = stamps.filter(t => now - t < 1050).length;
    if (stamps.length < 98 && lastSec < 19) { stamps.push(now); return; }
    await new Promise(r => setTimeout(r, 300));
  }
}
async function get(url) {
  for (let tent = 0; tent < 5; tent++) {
    await throttle();
    const r = await fetch(url, { headers: { 'X-Riot-Token': KEY } });
    if (r.status === 429) { const w = Number(r.headers.get('retry-after') || 10); await new Promise(s => setTimeout(s, w * 1000)); continue; }
    if (r.status >= 500) { await new Promise(s => setTimeout(s, 2000)); continue; }
    if (!r.ok) throw new Error(`${r.status} ${url.replace(/\?.*/, '')}`);
    return r.json();
  }
  throw new Error('muitas tentativas: ' + url);
}

const existing = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { matches: {} };
const save = () => fs.writeFileSync(OUT, JSON.stringify(existing));

const ladder = [];
for (const tier of ['challenger', 'grandmaster', 'master']) {
  const d = await get(`https://${PLATFORM}.api.riotgames.com/tft/league/v1/${tier}?queue=RANKED_TFT`);
  ladder.push(...d.entries.sort((a, b) => b.leaguePoints - a.leaguePoints));
  if (ladder.length >= 300) break;
}
console.log('jogadores de alto elo:', ladder.length);

const ids = new Set();
for (const p of ladder) {
  if (ids.size >= MAX * 1.5) break;
  const list = await get(`https://${REGION}.api.riotgames.com/tft/match/v1/matches/by-puuid/${p.puuid}/ids?count=20`);
  list.forEach(i => ids.add(i));
}
const todo = [...ids].filter(i => !existing.matches[i]).slice(0, MAX);
console.log('partidas novas para baixar:', todo.length);

let n = 0;
for (const id of todo) {
  try {
    const m = await get(`https://${REGION}.api.riotgames.com/tft/match/v1/matches/${id}`);
    const info = m.info;
    if (info.queue_id !== 1100) continue; // só ranqueada
    existing.matches[id] = {
      date: info.game_datetime, platform: PLATFORM, version: info.game_version, set: info.tft_set_number,
      players: info.participants.map(p => ({
        placement: p.placement, level: p.level,
        traits: p.traits.filter(t => t.tier_current > 0).map(t => ({ name: t.name, units: t.num_units, style: t.style, tier: t.tier_current })),
        units: p.units.map(u => ({ id: u.character_id, star: u.tier, items: u.itemNames || [] })),
        augments: p.augments || [],
      })),
    };
  } catch (e) { console.error(e.message); }
  if (++n % 20 === 0) { save(); console.log(`${n}/${todo.length}`); }
}
save();
console.log('total salvo:', Object.keys(existing.matches).length);
