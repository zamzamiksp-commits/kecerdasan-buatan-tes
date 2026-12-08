// Kontroler aplikasi: navigasi, simulasi, dashboard, analisis, riwayat
(function () {
  const G = SE.graph, $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const ALG = { bfs: SE.bfs, dfs: SE.dfs, greedy: SE.greedy }, NAME = { bfs: 'BFS', dfs: 'DFS', greedy: 'Greedy' };
  const nm = (id) => G.nodes[id].name, route = (p) => p.map(nm).join(' → ');
  let sim = null, timer = null;
  const toast = (m, t) => { const e = $('#toast'); e.textContent = m; e.className = 'show ' + (t || ''); clearTimeout(toast.t); toast.t = setTimeout(() => (e.className = ''), 3800); };

  const vizSim = SE.createViz($('#svg-sim'), G, { onEdge(a, b) {
    const blocked = G.toggleEdge(a, b); resetSim(); toast((blocked ? 'Jalan diblokir: ' : 'Jalan dibuka: ') + nm(a) + ' – ' + nm(b));
  } });

  function nav(page) {
    if (!$('#p-' + page)) page = 'home';
    $$('.page').forEach((p) => (p.hidden = p.id !== 'p-' + page));
    $$('.top [data-page]').forEach((b) => b.classList.toggle('on', b.dataset.page === page));
    history.replaceState(null, '', '#' + page);
    if (page === 'home') renderHero(); if (page === 'dashboard') renderDash(); if (page === 'sim') resetSim();
    if (page === 'analysis') renderAnalysis(); if (page === 'history') renderHistory(); window.scrollTo(0, 0);
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b) nav(b.dataset.page); });

  function renderHero() {
    const v = SE.createViz($('#svg-hero'), G, { static: true }), r = SE.greedy(G, 0, 12);
    v.set({ start: 0, goal: 12, visited: r.order, path: r.path });
  }
  // ---------- Simulasi ----------
  const opts = G.nodes.filter((n) => n.type !== 'disaster').map((n) => `<option value="${n.id}">${n.name}</option>`).join('');
  $('#sel-start').innerHTML = opts; $('#sel-goal').innerHTML = opts; $('#sel-start').value = 0; $('#sel-goal').value = 12;
  ['#sel-start', '#sel-goal', '#sel-alg'].forEach((s) => $(s).addEventListener('change', resetSim));

  function resetSim() {
    clearInterval(timer); timer = null; sim = null; $('#btn-play').textContent = 'Play';
    vizSim.set({ start: +$('#sel-start').value, goal: +$('#sel-goal').value, visited: [], current: null, frontier: [], path: [] });
    $('#result').innerHTML = ''; $('#log').innerHTML = '';
  }
  function prepare() {
    resetSim();
    const s = +$('#sel-start').value, g0 = +$('#sel-goal').value, alg = $('#sel-alg').value;
    if (s === g0) { toast('Lokasi awal dan tujuan harus berbeda.', 'err'); return false; }
    const rules = SE.applyRules(s, g0), res = ALG[alg](G, s, rules.goal);
    sim = { s, g: rules.goal, alg, res, i: 0, done: false };
    vizSim.set({ goal: rules.goal });
    rules.notes.forEach((n) => addLog(n));
    return true;
  }
  const addLog = (t) => { const li = document.createElement('li'); li.textContent = t; $('#log').appendChild(li); $('#log').scrollTop = 1e6; };
  function stepOnce() {
    if (!sim && !prepare()) return;
    if (sim.done) return;
    const tr = sim.res.trace;
    if (sim.i < tr.length) {
      const t = tr[sim.i++];
      vizSim.set({ visited: sim.res.order.slice(0, sim.i - 1), current: t.cur, frontier: t.frontier });
      addLog(`Eksplorasi ${nm(t.cur)}. Daftar tunggu: ${t.frontier.map(nm).join(', ') || '(kosong)'}`);
    } else finish();
  }
  function finish() {
    clearInterval(timer); timer = null; sim.done = true; $('#btn-play').textContent = 'Play';
    const r = sim.res;
    vizSim.set({ visited: r.order, current: null, frontier: [], path: r.path });
    $('#result').innerHTML = r.success
      ? `<b>Berhasil</b><br>Jalur: ${route(r.path)}<br>Jarak: ${r.distance} m · Langkah: ${r.steps}<br>Node dieksplorasi: ${r.order.length} · ${r.ms} ms`
      : '<b class="no">Gagal</b><br>Tidak ada rute yang tersedia. Buka kembali sebagian jalan yang terblokir.';
    if (!r.success) toast('IF tidak ada jalur THEN: tidak ada rute yang tersedia.', 'err');
    SE.history.add({ alg: NAME[sim.alg], from: nm(sim.s), to: nm(sim.g), path: r.success ? route(r.path) : '-', distance: r.distance, ok: r.success, date: new Date().toLocaleString('id-ID') });
  }
  $('#btn-run').onclick = () => { if (!prepare()) return; timer = setInterval(stepOnce, 450); $('#btn-play').textContent = 'Pause'; };
  $('#btn-step').onclick = () => { clearInterval(timer); timer = null; $('#btn-play').textContent = 'Play'; stepOnce(); };
  $('#btn-play').onclick = () => {
    if (timer) { clearInterval(timer); timer = null; $('#btn-play').textContent = 'Play'; return; }
    if (!sim && !prepare()) return; if (sim.done) return;
    timer = setInterval(stepOnce, 450); $('#btn-play').textContent = 'Pause';
  };
  $('#btn-reset').onclick = resetSim;
  $('#btn-unblock').onclick = () => { G.clearBlocks(); resetSim(); toast('Semua jalan dibuka.'); };

  // ---------- Dashboard ----------
  function renderDash() {
    const h = SE.history.all(), safe = G.nodes.filter((n) => G.isSafe(n.id)).length;
    const cards = [['Total lokasi', G.nodes.length], ['Total jalur', G.edges.length - G.blockedEdges.size + ' / ' + G.edges.length + ' aktif'], ['Titik aman', safe], ['Status simulasi', h.length ? h.length + ' dijalankan' : 'Belum ada']];
    $('#stats').innerHTML = cards.map(([k, v]) => `<div class="card stat"><span>${k}</span><b>${v}</b></div>`).join('');
    const cnt = (a) => h.filter((x) => x.alg === a).length, max = Math.max(1, ...['BFS', 'DFS', 'Greedy'].map(cnt));
    $('#chart').innerHTML = ['BFS', 'DFS', 'Greedy'].map((a) => `<div class="bar"><span style="width:60px">${a}</span><i style="width:${cnt(a) / max * 70}%"></i>${cnt(a)}</div>`).join('');
    $('#recent').innerHTML = h.slice(0, 3).map((x) => `<p><b>${x.alg}</b>: ${x.from} → ${x.to} (${x.ok ? x.distance + ' m' : 'gagal'})</p>`).join('') || '<p>Belum ada riwayat. Jalankan simulasi pertama Anda.</p>';
  }
  // ---------- Analisis ----------
  function renderAnalysis() {
    const s = +$('#sel-start').value, rules = SE.applyRules(s, +$('#sel-goal').value), g = rules.goal;
    if (s === g) { $('#an-info').textContent = 'Lokasi awal dan tujuan sama. Ubah di halaman Simulasi.'; $('#an-table').innerHTML = ''; return; }
    $('#an-info').textContent = `Graf yang sama untuk ketiganya: ${nm(s)} → ${nm(g)}. ${rules.notes.join(' ')}`;
    const rs = ['bfs', 'dfs', 'greedy'].map((a) => ALG[a](G, s, g)), ok = rs.filter((r) => r.success), best = ok.length ? Math.min(...ok.map((r) => r.distance)) : 0;
    const rows = rs.map((r) => `<tr><td><b>${r.name}</b></td><td class="${r.success ? 'ok' : 'no'}">${r.success ? 'Berhasil' : 'Gagal'}</td><td>${r.order.map(nm).join(', ')}</td><td>${r.order.length}</td><td>${r.success ? route(r.path) : '-'}</td><td>${r.success ? r.distance + ' m' + (r.distance === best ? ' (terpendek)' : '') : '-'}</td><td>${r.steps}</td><td>${r.ms} ms</td></tr>`).join('');
    $('#an-table').innerHTML = '<tr><th>Algoritma</th><th>Status</th><th>Urutan dikunjungi</th><th>Dieksplorasi</th><th>Jalur</th><th>Jarak</th><th>Langkah</th><th>Waktu</th></tr>' + rows;
  }
  // ---------- Riwayat ----------
  function renderHistory() {
    const h = SE.history.all();
    $('#hist-table').innerHTML = '<tr><th>Algoritma</th><th>Awal</th><th>Tujuan</th><th>Jalur</th><th>Jarak</th><th>Tanggal</th></tr>' +
      (h.map((x) => `<tr><td>${x.alg}</td><td>${x.from}</td><td>${x.to}</td><td>${x.path}</td><td>${x.ok ? x.distance + ' m' : 'gagal'}</td><td>${x.date}</td></tr>`).join('') || '<tr><td colspan="6">Belum ada riwayat. Jalankan simulasi untuk mengisinya.</td></tr>');
  }
  $('#btn-clear').onclick = () => { SE.history.clear(); renderHistory(); toast('Riwayat dihapus.'); };
  nav(location.hash.slice(1) || 'home');
})();

