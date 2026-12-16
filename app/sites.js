// Baixa e normaliza dados do MetaTFT e do TFT Academy (uso pessoal).
// Endpoints internos dos sites, sem documentação: podem mudar a qualquer atualização deles.
// Poucas requisições (6 por atualização) e cache de 3h no app.
const UA = { 'User-Agent': 'Mozilla/5.0 (TFT Consulta, uso pessoal)', Accept: 'application/json' };
const MT = 'https://api-hc.metatft.com/tft-comps-api';
const RANKS = {
  platina: 'CHALLENGER,DIAMOND,EMERALD,GRANDMASTER,MASTER,PLATINUM',
  diamante: 'CHALLENGER,DIAMOND,GRANDMASTER,MASTER',
  mestre: 'CHALLENGER,GRANDMASTER,MASTER',
};

async function getJson(url, headers = {}) {
  const r = await fetch(url, { headers: { ...UA, ...headers } });
  if (!r.ok) throw new Error(`${r.status} em ${new URL(url).host}`);
  return r.json();
}

const placeStats = p => {
  const total = p[8] || p.slice(0, 8).reduce((a, b) => a + b, 0);
  if (!total) return null;
  const sum = p.slice(0, 8).reduce((a, n, i) => a + n * (i + 1), 0);
  return { jogos: total, colocacaoMedia: +(sum / total).toFixed(2), top4: +(p.slice(0, 4).reduce((a, b) => a + b, 0) / total * 100).toFixed(1), vitoria: +(p[0] / total * 100).toFixed(1) };
};

async function fetchMetaTFT() {
  const mh = { Origin: 'https://www.metatft.com', Referer: 'https://www.metatft.com/' };
  const data = await getJson(`${MT}/comps_data?queue=1100`, mh);
  const det = data.results.data.cluster_details;
  const stats = {}, amostra = {};
  for (const [k, rank] of Object.entries(RANKS)) {
    const s = await getJson(`${MT}/comps_stats?queue=1100&patch=current&days=3&rank=${rank}&permit_filter_adjustment=true&cluster_id=${data.cluster_id}`, mh);
    amostra[k] = s.filter_adjustment?.sample_size || 0;
    stats.patch = s.resolved_patch?.patch;
    for (const r of s.results) if (r.cluster) (stats[r.cluster] ??= {})[k] = placeStats(r.places);
  }
  const comps = Object.values(det).map(c => {
    const id = String(c.Cluster);
    const units = c.units_string.split(',').map(s => s.trim()).filter(Boolean);
    const traits = c.traits_string.split(',').map(s => s.trim()).filter(Boolean).map(t => { const m = t.match(/^(.*)_(\d+)$/); return { id: m ? m[1] : t, nivel: m ? +m[2] : 1 }; });
    return {
      id, fonte: 'metatft',
      nomeIds: c.name_string.split(',').map(s => s.trim()).filter(Boolean),
      unidades: units,
      traits,
      nivelamento: c.levelling || '',
      builds: (c.builds || []).map(b => ({ unidade: b.unit, itens: b.buildName, colocacaoMedia: b.avg, jogos: b.count })),
      itensTop: (c.top_itemNames || []).slice(0, 8).map(i => ({ id: i.itemNames, colocacaoMedia: i.avg })),
      stats: stats[id] || {},
      tendencia: (c.trends || []).map(t => ({ dia: t.day.slice(0, 10), media: t.avg, pick: +(t.pick * 100).toFixed(1) })),
    };
  }).filter(c => c.stats.platina?.jogos >= 300);
  return { atualizado: new Date(data.results.data?.updated || Date.now()).toISOString(), patch: stats.patch, set: data.tft_set, amostra, comps };
}

async function fetchAcademy(setNum = 19) {
  const j = await getJson(`https://tftacademy.com/api/tierlist/comps?set=${setNum}`, { Referer: 'https://tftacademy.com/tierlist/comps' });
  const u = x => ({ id: x.apiName, estrelas: x.stars || 1, itens: x.items || [], pos: x.boardIndex ?? null });
  const guias = j.guides.filter(g => g.isPublic && g.tier !== 'X').map(g => ({
    id: g.id, fonte: 'academy', titulo: g.title, tier: g.tier, estilo: g.style, dificuldade: g.difficulty,
    principal: g.mainChampion?.apiName, final: (g.finalComp || []).map(u), inicio: (g.earlyComp || []).map(u),
    alternativas: (g.altBuilds || []).map(u), capMaximo: (g.maxCap || []).map(u),
    dicas: (g.tips || []).map(t => ({ estagio: t.stage, dica: t.tip })), augmentsDica: g.augmentsTip || '',
    augments: (g.augments || []).filter(a => !a.disabled).map(a => a.apiName), carrossel: (g.carousel || []).map(c => c.apiName),
    slug: g.compSlug, ordem: g.displayIndex ?? 99, atualizado: g.updated,
  }));
  const ord = { S: 0, A: 1, B: 2, C: 3 };
  guias.sort((a, b) => (ord[a.tier] ?? 9) - (ord[b.tier] ?? 9) || a.ordem - b.ordem);
  return { atualizado: new Date().toISOString(), guias };
}

async function fetchAll(setNum) {
  const [m, a] = await Promise.allSettled([fetchMetaTFT(), fetchAcademy(setNum)]);
  return {
    buscadoEm: new Date().toISOString(),
    metatft: m.status === 'fulfilled' ? m.value : { erro: String(m.reason?.message || m.reason) },
    academy: a.status === 'fulfilled' ? a.value : { erro: String(a.reason?.message || a.reason) },
  };
}

module.exports = { fetchAll };
