// Interface do overlay. Tudo vem de data/app-data.json (gerado pelo coletor).
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let pecas = [], itemCat = 'completo';
let D, S, tab = 'comps', costFilter = 0, open = new Set(), fonte = 'metatft', rank = 'platina';

const nm = id => D.nomes[id] || D.nomes[id.replace(/_(HeroAugment|UniqueTrait|SuperstarTrait)$/, '')] || id.replace(/^(DA|TFT\d*)_(19_)?/, '').replace(/19(_.*)?$/, '').replace(/_/g, ' ');
const cost = id => D.custos?.[id] || D.unidades.find(u => u.id === id)?.custo || 1;
const img = (id, cls = '') => `<img class="ic ${cls}" src="data/icons/${esc(id)}.png" alt="" onerror="this.style.visibility='hidden'">`;
const unit = (id, extra = '') => `<span class="unit">${img(id, 'cost' + cost(id))}<span>${esc(nm(id))}${extra}</span></span>`;
const item = id => `<span class="pill">${img(id, 'sm')}${esc(nm(id))}</span>`;
const stats = s => `<span class="stats">média <b>${s.colocacaoMedia}</b> · top4 <b>${s.top4}%</b> · 1º <b>${s.vitoria}%</b> · <b>${s.jogos}</b> jogos</span>`;
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const match = (...txt) => { const q = norm($('#q').value.trim()); return !q || txt.some(t => norm(String(t)).includes(q)); };
const compName = id => D.comps.find(c => c.id === id)?.nome || id;

// Tier relativo: 15% melhores S, 25% A, 30% B, resto C.
const tiers = list => list.forEach((c, i) => { const q = i / list.length; c._tier = q < .15 ? 'S' : q < .4 ? 'A' : q < .7 ? 'B' : 'C'; });
const RANK_NOME = { platina: 'Platina+', diamante: 'Diamante+', mestre: 'Mestre+' };
const fmtN = n => n >= 1e6 ? (n / 1e6).toFixed(1) + ' mi' : n >= 1e3 ? Math.round(n / 1e3) + ' mil' : n;
const sourceBar = () => `<div class="filters">
  ${[['metatft', 'MetaTFT'], ['riot', 'Nossa base (Riot)']].map(([k, l]) => `<button data-fonte="${k}" class="${fonte === k ? 'on' : ''}">${l}</button>`).join('')}
  ${fonte === 'metatft' ? `<span class="spacer"></span><select class="mini" id="rank">${Object.entries(RANK_NOME).map(([k, l]) => `<option value="${k}" ${k === rank ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
</div>`;
const board = units => {
  const cells = Array(28).fill(null); const semPos = [];
  units.forEach(u => (u.pos != null && u.pos < 28 && !cells[u.pos] ? cells[u.pos] = u : semPos.push(u)));
  return `<div class="board">${cells.map((u, i) => `<div class="hex r${Math.floor(i / 7)}">${u ? `${img(u.id, 'cost' + cost(u.id))}<span class="st">${u.estrelas > 1 ? '★'.repeat(u.estrelas) : ''}</span><span class="its">${u.itens.map(it => img(it, 'sm')).join('')}</span>` : ''}</div>`).join('')}</div>` +
    (semPos.length ? `<div class="row">${semPos.map(u => unit(u.id)).join('')}</div>` : '');
};

const views = {
  comps() {
    if (fonte === 'riot') return sourceBar() + views.riot();
    const M = S.metatft;
    if (!M || M.erro) return sourceBar() + `<div class="empty">MetaTFT indisponível: ${esc(M?.erro)}</div>`;
    const ok = M.comps.filter(c => c.stats[rank]?.jogos >= 100).sort((a, b) => a.stats[rank].colocacaoMedia - b.stats[rank].colocacaoMedia);
    tiers(ok);
    const list = ok.filter(c => match(...c.nomeIds.map(nm), ...c.unidades.map(nm), ...c.traits.map(t => nm(t.id)), ...c.builds.flatMap(b => b.itens.map(nm))));
    return sourceBar() + `<div class="stats" style="margin-bottom:6px">MetaTFT · patch ${esc(M.patch)} · ${RANK_NOME[rank]} · ${fmtN(M.amostra[rank])} tabuleiros (3 dias)${M.aviso ? ` · <span class="warn">${esc(M.aviso)}</span>` : ''}</div>` +
      (list.length ? list.map(c => {
        const st = c.stats[rank]; const us = [...c.unidades].sort((a, b) => cost(a) - cost(b));
        return `<div class="card click" data-open="${esc(c.id)}">
          <div class="row"><span class="tier ${c._tier}">${c._tier}</span><span class="title">${esc(c.nomeIds.map(nm).join(' · '))}</span></div>
          <div>${stats(st)}${c.nivelamento ? ` <span class="stats">· <b>${esc(c.nivelamento)}</b></span>` : ''}</div>
          <div class="row" style="margin-top:4px">${us.map(u => unit(u)).join('')}</div>
          ${open.has(c.id) ? `<div class="detail">
            <div class="sec">Builds dos carries</div>
            ${c.builds.map(b => `<div class="build">${unit(b.unidade)}<div><div class="row">${b.itens.map(item).join('')}</div><div class="stats">média ${b.colocacaoMedia.toFixed(2)} · ${fmtN(b.jogos)} jogos</div></div></div>`).join('')}
            <div class="sec">Traits</div><div class="row">${c.traits.map(t => `<span class="pill">${img(t.id, 'sm')}${esc(nm(t.id))}</span>`).join('')}</div>
            <div class="sec">Itens mais fortes na comp</div><div class="row">${c.itensTop.slice(0, 6).map(i => item(i.id) + `<span class="stats">${i.colocacaoMedia.toFixed(2)}</span>`).join(' ')}</div>
            ${Object.keys(RANK_NOME).filter(k => k !== rank && c.stats[k]).map(k => `<div class="stats">${RANK_NOME[k]}: média <b>${c.stats[k].colocacaoMedia}</b> · top4 <b>${c.stats[k].top4}%</b> · ${fmtN(c.stats[k].jogos)} jogos</div>`).join('')}
          </div>` : ''}
        </div>`; }).join('') : '<div class="empty">Nenhuma comp encontrada.</div>');
  },
  pecas() {
    const todos = D.unidades.filter(u => match(u.nome)).sort((a, b) => a.custo - b.custo || a.nome.localeCompare(b.nome));
    const picker = `<div class="sec">Clique nas peças que você tem (${pecas.length})${pecas.length ? ' · <a href="#" id="limpar">limpar</a>' : ''}</div>
      <div class="row">${todos.map(u => `<span class="unit pick ${pecas.includes(u.id) ? 'sel' : ''}" data-peca="${esc(u.id)}">${img(u.id, 'cost' + u.custo)}<span>${esc(u.nome)}</span></span>`).join('')}</div>`;
    if (!pecas.length) return picker + '<div class="empty">Escolha uma ou mais peças para ver as comps que usam elas.</div>';
    const M = S.metatft?.comps || [];
    const res = [];
    for (const c of M) { const st = c.stats[rank] || c.stats.platina; if (!st || st.jogos < 100) continue;
      const tem = pecas.filter(p => c.unidades.includes(p)); if (tem.length) res.push({ tipo: 'MetaTFT', nome: c.nomeIds.map(nm).join(' · '), unidades: c.unidades, tem, media: st.colocacaoMedia, extra: `top4 ${st.top4}% · ${fmtN(st.jogos)} jogos` }); }
    for (const g of S.academy?.guias || []) { const us = g.final.map(u => u.id);
      const tem = pecas.filter(p => us.includes(p)); if (tem.length) res.push({ tipo: 'TFT Academy', nome: g.titulo, unidades: us, tem, media: null, tier: g.tier, extra: g.estilo }); }
    res.sort((a, b) => b.tem.length - a.tem.length || (a.media ?? 9) - (b.media ?? 9));
    return picker + `<div class="sec">Comps que usam suas peças (${res.length})</div>` + res.slice(0, 25).map(r => `
      <div class="card"><div class="row"><span class="pill">${r.tem.length}/${pecas.length}</span><span class="title">${esc(r.nome)}</span><span class="muted" style="font-size:11px">${r.tipo}${r.tier ? ' · tier ' + esc(r.tier) : ''}</span></div>
      <div class="stats">${r.media != null ? `média <b>${r.media}</b> · ` : ''}${esc(r.extra)}</div>
      <div class="row" style="margin-top:4px">${[...r.unidades].sort((a, b) => cost(a) - cost(b)).map(u => `<span class="${pecas.includes(u) ? '' : 'falta'}">${unit(u)}</span>`).join('')}</div></div>`).join('');
  },
  guias() {
    const A = S.academy;
    if (!A || A.erro) return `<div class="empty">TFT Academy indisponível: ${esc(A?.erro)}</div>`;
    const list = A.guias.filter(g => match(g.titulo, g.estilo, ...g.final.map(u => nm(u.id)), ...g.final.flatMap(u => u.itens.map(nm))));
    return `<div class="stats" style="margin-bottom:6px">Guias do TFT Academy (texto em inglês)${A.aviso ? ` · <span class="warn">${esc(A.aviso)}</span>` : ''}</div>` + list.map(g => `
      <div class="card click" data-open="g${esc(g.id)}">
        <div class="row"><span class="tier ${g.tier}">${esc(g.tier)}</span><span class="title">${esc(g.titulo)}</span></div>
        <div class="stats">${esc(g.estilo)} · ${esc({ EASY: 'fácil', MEDIUM: 'média', HARD: 'difícil' }[g.dificuldade] || g.dificuldade)}</div>
        ${open.has('g' + g.id) ? `<div class="detail" data-stop>
          <div class="sec">Posicionamento final</div>${board(g.final)}
          ${g.capMaximo.length ? `<div class="sec">Cap máximo (nível 9+)</div><div class="row">${g.capMaximo.map(u => unit(u.id)).join('')}</div>` : ''}
          <div class="sec">Início (early)</div><div class="row">${g.inicio.map(u => unit(u.id)).join('')}</div>
          ${g.dicas.length ? `<div class="sec">Plano de jogo</div>${g.dicas.map(t => `<div class="tip"><b>${esc(t.estagio)}:</b> ${esc(t.dica)}</div>`).join('')}` : ''}
          ${g.carrossel.length ? `<div class="sec">Prioridade no carrossel</div><div class="row">${g.carrossel.map(item).join('')}</div>` : ''}
          ${g.augments.length ? `<div class="sec">Augments</div><div class="row">${g.augments.map(a => `<span class="pill" title="${esc(D.descricoes?.[a] || '')}">${img(a, 'sm')}${esc(nm(a))}</span>`).join('')}</div>` : ''}
          ${g.augmentsDica ? `<div class="tip muted">${esc(g.augmentsDica)}</div>` : ''}
          ${g.alternativas.length ? `<div class="sec">Alternativas</div><div class="row">${g.alternativas.map(u => unit(u.id)).join('')}</div>` : ''}
        </div>` : ''}
      </div>`).join('');
  },
  riot() {
    const list = D.comps.filter(c => match(c.nome, ...c.unidades.map(u => nm(u.id)), ...c.itensCarry.map(i => nm(i.id)), ...c.traitsAtivas.map(t => nm(t.id))));
    if (!list.length) return `<div class="empty">Nenhuma comp encontrada. ${D.comps.length ? '' : 'Rode o coletor para gerar dados.'}</div>`;
    return list.map(c => `
      <div class="card click" data-open="${esc(c.id)}">
        <div class="row"><span class="tier ${c.tier}">${c.tier}</span><span class="title">${esc(c.nome)}</span></div>
        <div>${stats(c)} <span class="stats">· nível <b>${c.nivelFinal}</b></span></div>
        <div class="row" style="margin-top:4px">${c.unidades.map(u => unit(u.id)).join('')}</div>
        ${open.has(c.id) ? `<div class="detail">
          <div class="sec">Itens do carry (${esc(nm(c.carry))})</div><div class="row">${c.itensCarry.map(i => item(i.id) + `<span class="stats">${i.freq}%</span>`).join(' ')}</div>
          <div class="sec">Traits ativas</div><div class="row">${c.traitsAtivas.map(t => `<span class="pill">${img(t.id, 'sm')}${t.unidades} ${esc(nm(t.id))} <span class="muted">${t.freq}%</span></span>`).join('')}</div>
          <div class="sec">Unidades (frequência)</div><div class="stats">${c.unidades.map(u => `${esc(nm(u.id))} ${u.freq}%`).join(' · ')}</div>
          <div class="sec">Confrontos no meta</div>
          ${c.venceDe.length ? `<div class="good">Fica na frente de: ${c.venceDe.map(r => `${esc(compName(r.contra))} (${r.naFrente}%)`).join(', ')}</div>` : ''}
          ${c.perdePara.length ? `<div class="bad">Fica atrás de: ${c.perdePara.map(r => `${esc(compName(r.contra))} (${100 - r.naFrente}%)`).join(', ')}</div>` : ''}
          ${!c.venceDe.length && !c.perdePara.length ? '<div class="muted">Amostra pequena para confrontos.</div>' : ''}
        </div>` : ''}
      </div>`).join('');
  },
  unidades() {
    const f = `<div class="filters">${[0, 1, 2, 3, 4, 5].map(c => `<button data-cost="${c}" class="${c === costFilter ? 'on' : ''}">${c ? c + '💰' : 'Todas'}</button>`).join('')}</div>`;
    const list = D.unidades.filter(u => (!costFilter || u.custo === costFilter) && match(u.nome, ...u.melhoresItens.map(i => nm(i.id))));
    return f + list.map(u => `
      <div class="card click" data-open="${esc(u.id)}">
        <div class="row">${img(u.id, 'cost' + u.custo)}<div><div class="title">${esc(u.nome)} <span class="muted">${u.custo}💰</span></div>${stats(u)}</div></div>
        ${open.has(u.id) ? `<div class="detail">
          ${u.tresEstrelas ? `<div class="stats">3★: média <b>${u.tresEstrelas.colocacaoMedia}</b> · top4 <b>${u.tresEstrelas.top4}%</b> (${u.tresEstrelas.jogos} jogos)</div>` : ''}
          <div class="sec">Melhores itens (por colocação média)</div>
          <div class="row">${u.melhoresItens.map(i => item(i.id) + `<span class="stats">${i.colocacaoMedia}</span>`).join(' ') || '<span class="muted">Amostra pequena.</span>'}</div>
          ${u.combos.length ? `<div class="sec">Builds de 3 itens mais usadas</div>${u.combos.map(c => `<div class="row">${c.itens.map(item).join('')}<span class="stats">média ${c.colocacaoMedia} · ${c.jogos}x</span></div>`).join('')}` : ''}
          ${u.comps.length ? `<div class="sec">Aparece em</div><div class="stats">${u.comps.map(c => esc(compName(c))).join(' · ')}</div>` : ''}
        </div>` : ''}
      </div>`).join('');
  },
  traits() {
    return D.traits.filter(t => match(t.nome)).map(t => `
      <div class="card">
        <div class="row">${img(t.id, 'sm')}<span class="title">${esc(t.nome)}</span>${t.unica ? '<span class="pill">única</span>' : ''}</div>
        <div class="row" style="margin-top:4px">${t.niveis.map(n => `<span class="pill">${n.unidades}+ · média ${n.colocacaoMedia} · ${n.jogos}x</span>`).join('')}</div>
      </div>`).join('');
  },
  itens() {
    const M = S.metatft;
    const fonteItens = M?.itens?.length ? M.itens : D.itens;
    const cat = id => /Emblem/.test(id) ? 'emblema' : /Radiant/.test(id) ? 'radiante' : /Artifact/.test(id) ? 'artefato' : /Component/.test(id) ? 'componente' : 'completo';
    const CATS = [['todos', 'Todos'], ['completo', 'Completos'], ['radiante', 'Radiantes'], ['artefato', 'Artefatos'], ['emblema', 'Emblemas']];
    const f = `<div class="filters">${CATS.map(([k, l]) => `<button data-cat="${k}" class="${itemCat === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="stats" style="margin-bottom:6px">${M?.itens?.length ? `MetaTFT · Platina+ · patch ${esc(M.patch)}` : 'Nossa base (Riot)'} · clique no item para ver em quais campeões ele rende mais</div>`;
    const list = fonteItens.filter(i => (itemCat === 'todos' || cat(i.id) === itemCat) && match(nm(i.id)));
    return f + list.map(i => {
      const tl = M?.itensCampeoes?.[i.id] || [];
      return `<div class="card click" data-open="i${esc(i.id)}"><div class="row">${img(i.id)}<div><div class="title">${esc(nm(i.id))}</div>${stats(i)}</div></div>
        ${open.has('i' + i.id) ? `<div class="detail">${tl.length ? ['S', 'A', 'B', 'C'].map(t => { const us = tl.filter(r => r.tier === t); return us.length ? `
          <div class="tierrow"><span class="tier ${t}">${t}</span><div class="row">${us.map(r => `<span class="unit" title="${esc(nm(r.unidade))}: média ${r.media} com o item${r.delta != null ? ` (${r.delta > 0 ? '+' : ''}${r.delta} vs. a média do campeão)` : ''} · ${fmtN(r.jogos)} jogos">${img(r.unidade, 'cost' + cost(r.unidade))}<span>${esc(nm(r.unidade))}</span><span class="${r.delta < 0 ? 'good' : 'bad'}">${r.media}</span></span>`).join('')}</div></div>` : ''; }).join('') +
          '<div class="muted" style="font-size:10.5px;margin-top:4px">Número = colocação média do campeão com esse item (menor é melhor). Passe o mouse para ver a diferença para a média do campeão.</div>'
          : '<div class="muted">Sem amostra suficiente de campeões com esse item.</div>'}</div>` : ''}
      </div>`; }).join('');
  },
  async pos() {
    $('#view').innerHTML = '<div class="empty">Carregando suas partidas…</div>';
    try {
      const ms = await window.tft.minhasPartidas();
      const avg = (ms.reduce((a, m) => a + m.colocacao, 0) / ms.length).toFixed(2);
      return `<div class="stats" style="margin-bottom:6px">Últimas ${ms.length} partidas · média <b>${avg}</b></div>` + ms.map(m => `
        <div class="card"><div class="row"><span class="tier ${m.colocacao <= 1 ? 'S' : m.colocacao <= 4 ? 'B' : 'C'}">${m.colocacao}</span>
        <span class="stats">${new Date(m.data).toLocaleString('pt-BR')} · nível ${m.nivel}${m.fila === 1100 ? ' · ranqueada' : ''}</span></div>
        <div class="row" style="margin-top:4px">${m.units.map(u => unit(u.id, ' ' + '★'.repeat(u.star))).join('')}</div>
        <div class="stats">${m.traits.filter(t => t.style >= 2).map(t => `${t.units} ${esc(nm(t.name))}`).join(' · ')}</div></div>`).join('');
    } catch (e) { return `<div class="empty">${esc(e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))}</div>`; }
  },
  async ajustes() {
    const c = await window.tft.cfgGet();
    return `<div class="card">
      <div class="title">Pós-jogo</div>
      <label>Seu Riot ID (Nome#TAG)</label><input class="f" id="riotId" value="${esc(c.riotId)}" placeholder="Nome#BR1">
      <label>Servidor</label><select class="f" id="plat">${['br1', 'la1', 'la2', 'na1', 'euw1', 'eun1', 'kr', 'jp1'].map(p => `<option ${p === c.plataforma ? 'selected' : ''}>${p}</option>`).join('')}</select>
      <label>Chave da API da Riot ${c.temChave ? '(já salva, deixe vazio para manter)' : ''}</label><input class="f" id="key" type="password" placeholder="RGAPI-...">
      <button class="act" id="save">Salvar</button> <span id="ok" class="muted"></span>
      <p class="muted">A chave fica só neste computador. A chave de desenvolvimento expira a cada 24h.</p></div>
      <div class="card"><div class="title">Atalhos</div>
      <p><kbd>Alt+Q</kbd> mostrar/esconder · <kbd>Alt+W</kbd> transparência · <kbd>Alt+F</kbd> buscar</p>
      <p class="muted">Arraste pela barra do topo para mover. Use o jogo em modo janela sem bordas para o overlay aparecer por cima.</p></div>
      <div class="card"><div class="title">Versão ${esc(await window.tft.versao())}</div><p class="muted">O app procura atualizações sozinho quando abre e a cada 3h.</p></div>
      <div class="card"><div class="title">Dados</div><p class="stats">MetaTFT e TFT Academy: buscados em ${new Date(S.buscadoEm).toLocaleString('pt-BR')}. Atualizam sozinhos a cada 3h quando o app abre.<br>Nossa base: ${esc(D.amostra.fonte)}, ${D.amostra.partidas} partidas.</p>
      <button class="act" id="refresh">Atualizar agora</button> <span id="rok" class="muted"></span></div>`;
  },
};

async function render() {

  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#searchrow').style.display = ['pos', 'ajustes'].includes(tab) ? 'none' : '';
  $('#view').innerHTML = await views[tab]();
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; open.clear(); return render(); }
  const c = e.target.closest('[data-cost]'); if (c) { costFilter = +c.dataset.cost; return render(); }
  const pc = e.target.closest('[data-peca]'); if (pc) { const id = pc.dataset.peca; pecas = pecas.includes(id) ? pecas.filter(x => x !== id) : [...pecas, id]; return render(); }
  if (e.target.id === 'limpar') { e.preventDefault(); pecas = []; return render(); }
  const ct = e.target.closest('[data-cat]'); if (ct) { itemCat = ct.dataset.cat; open.clear(); return render(); }
  const f = e.target.closest('[data-fonte]'); if (f) { fonte = f.dataset.fonte; open.clear(); return render(); }
  if (e.target.closest('[data-stop]') || e.target.id === 'rank') return;
  const o = e.target.closest('[data-open]'); if (o) { const id = o.dataset.open; open.has(id) ? open.delete(id) : open.add(id); return render(); }
  if (e.target.id === 'refresh') { $('#rok').textContent = 'Buscando…'; S = await window.tft.sites(true); $('#rok').textContent = S.metatft?.erro || S.academy?.erro ? 'Algumas fontes falharam.' : 'Atualizado.'; return; }
  if (e.target.id === 'save') {
    const p = { riotId: $('#riotId').value.trim(), plataforma: $('#plat').value }; const k = $('#key').value.trim(); if (k) p.apiKey = k;
    await window.tft.cfgSet(p); $('#ok').textContent = 'Salvo.';
  }
});
$('#q').addEventListener('input', render);
document.addEventListener('change', e => { if (e.target.id === 'rank') { rank = e.target.value; render(); } });
$('#btn-hide').onclick = () => window.tft.hide();
$('#btn-quit').onclick = () => window.tft.quit();
$('#btn-op').onclick = () => document.body.classList.toggle('ghost');
window.tft.on('update', (_, v) => {
  const f = $('#foot'); f.innerHTML = `Versão ${esc(v)} baixada. <a href="#" id="upd">Reiniciar e atualizar</a> (ou ela entra na próxima vez que abrir)`;
});
document.addEventListener('click', e => { if (e.target.id === 'upd') { e.preventDefault(); window.tft.instalarUpdate(); } });
window.tft.on('opacity', () => document.body.classList.toggle('ghost'));
window.tft.on('focus-search', () => { if (['pos', 'ajustes'].includes(tab)) { tab = 'comps'; render(); } $('#q').focus(); $('#q').select(); });

(async () => {
  D = await window.tft.data();
  S = await window.tft.sites(false);
  $('#meta').textContent = `Set ${D.set}${S.metatft?.patch ? ' · patch ' + S.metatft.patch : ''}`;
  $('#fonte').textContent = `Dados de ${new Date(S.buscadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`;
  render();
})();
