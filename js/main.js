(() => {
/* High Street · Savills — lógica de la landing.
   Datos: data.json (operaciones por ciudad) y geo.json (contornos).
   Depende de js/vendor/d3-geo.js, que expone window.d3geo. */
'use strict';
const { geoOrthographic, geoPath, geoGraticule10, geoDistance } = window.d3geo;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const HUBS = ['madrid', 'barcelona'];

Promise.all([fetch('data.json').then(r => r.json()), fetch('geo.json').then(r => r.json())]).then(([d, g]) => init(d, g));

function init(data, geo) {
  const ES = data.es, PT = data.pt;
  ES.forEach(c => { c.m2 = c.ops.reduce((a, o) => a + (o.m2 || 0), 0); c.ops.sort((a, b) => (b.m2 || 0) - (a.m2 || 0)); });
  const byId = Object.fromEntries(ES.map(c => [c.id, c]));
  const TOT = { ops: ES.reduce((a, c) => a + c.ops.length, 0), cities: ES.length, m2: ES.reduce((a, c) => a + c.m2, 0) };
  const hubOps = HUBS.reduce((a, h) => a + byId[h].ops.length, 0);
  const hubOf = c => (c.lon > 0.5 && c.lat > 38.5) ? byId.barcelona : byId.madrid;
  // orden de encendido: eje prime primero, después por distancia al hub más cercano
  const seq = [byId.madrid, byId.barcelona, ...ES.filter(c => !HUBS.includes(c.id)).sort((a, b) => geoDistance([a.lon, a.lat], [hubOf(a).lon, hubOf(a).lat]) - geoDistance([b.lon, b.lat], [hubOf(b).lon, hubOf(b).lat]))];

  const esp = geo.ib.features.find(f => f.id === 'ESP'), prt = geo.ib.features.find(f => f.id === 'PRT');
  const neigh = { type: 'FeatureCollection', features: geo.ib.features.filter(f => f.id !== 'ESP' && f.id !== 'PRT') };
  const espMain = { type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: esp.geometry.coordinates.filter(p => p[0].some(([, y]) => y > 34)) } };
  const canarias = { type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: esp.geometry.coordinates.filter(p => p[0].every(([, y]) => y < 30)) } };
  const prtMain = { type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: prt.geometry.coordinates.filter(p => p[0].some(([x]) => x > -10)) } };
  const iberia = { type: 'FeatureCollection', features: [espMain, prtMain] };

  $$('[data-tot]').forEach(e => e.textContent = fmt(TOT[e.dataset.tot]));

  // ================= HERO: tira de locales =================
  const B = { rot: [3.4, -39.2] };
  {
    const picks = [], per = {};
    ES.flatMap(c => c.ops.map(o => ({ o, c }))).filter(x => x.o.m2).sort((a, b) => b.o.m2 - a.o.m2)
      .forEach(x => { if ((per[x.c.id] = (per[x.c.id] || 0) + 1) <= 2 && picks.length < 18) picks.push(x); });
    for (let i = picks.length - 1; i > 0; i--) { const j = (i * 7 + 3) % (i + 1); [picks[i], picks[j]] = [picks[j], picks[i]]; }
    for (let i = 1; i < picks.length; i++) if (picks[i].o.brand === picks[i - 1].o.brand) { const j = (i + 3) % picks.length; [picks[i], picks[j]] = [picks[j], picks[i]]; }
    const AR = [.72, .8, .66, .86, .76, .7];
    const item = ({ o, c }, dup, i) => `<a class="st" href="#${c.id}" style="--ar:${AR[i % AR.length]}"${dup ? ' aria-hidden="true" tabindex="-1"' : ''}><img src="img/${o.file}" alt="${dup ? '' : esc(o.brand + ', ' + c.name)}" loading="${i < 6 ? 'eager' : 'lazy'}" decoding="async"><span class="st-c">${esc(o.brand)} · ${esc(c.name)}</span></a>`;
    $('#strip').innerHTML = `<div class="track">${picks.map((x, i) => item(x, 0, i)).join('')}${picks.map((x, i) => item(x, 1, i)).join('')}</div>`;
  }
  // clic en una foto de la tira: abre su ciudad
  $('#strip').addEventListener('click', e => { const a = e.target.closest('a.st'); if (!a) return; e.preventDefault(); const id = a.getAttribute('href').slice(1); history.replaceState(null, '', '#' + id); openCity(id, true); });

  // ================= ÍNDICE DE CIUDADES =================
  const list = $('#index'), order = [...ES].sort((a, b) => b.ops.length - a.ops.length);
  const m2t = o => o.m2 ? `${fmt(o.m2)} m²` : `<span class="ph">[PLACEHOLDER]</span> m²`;
  const txt = o => o.text ? esc(o.text) : `<span class="ph">[PLACEHOLDER] texto de la operación</span>`;
  const loc = geoOrthographic().rotate(B.rot), lpath = geoPath(loc);
  function locator(c) {
    loc.fitExtent([[2, 2], [70, 58]], espMain);
    const [x, y] = c.id === 'las-palmas' ? [8, 54] : loc([c.lon, c.lat]);
    return `<svg class="loc" viewBox="0 0 72 60" aria-hidden="true"><path d="${lpath(espMain)}"/><path class="p" d="${lpath(prtMain)}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/></svg>`;
  }
  function renderES() {
    list.innerHTML = order.map((c, i) => `
      <li class="city" id="c-${c.id}">
        <h3><button class="row" aria-expanded="false" aria-controls="p-${c.id}" data-city="${c.id}">
          <span class="nm">${esc(c.name)}</span><sup>${c.ops.length}</sup><span class="m">${fmt(c.m2)} m²</span><i aria-hidden="true"></i>
        </button></h3>
        <div class="pane" id="p-${c.id}" hidden></div>
      </li>`).join('');
  }
  function renderPT() {
    list.innerHTML = PT.map(c => `<li class="city soon"><h3><span class="row"><span class="nm">${esc(c.name)}</span><span class="m">Próximamente</span></span></h3></li>`).join('')
      + `<li class="pt-note">Las operaciones de Portugal se incorporarán próximamente a este índice.</li>`;
  }
  function openCity(id, scroll) {
    const c = byId[id]; if (!c) return;
    if (country !== 'es') setCountry('es');
    $$('.city .row[aria-expanded="true"]').forEach(b => { if (b.dataset.city !== id) close(b); });
    const btn = $(`.row[data-city="${id}"]`), pane = $('#p-' + id);
    if (!pane.innerHTML) pane.innerHTML = `
      <div class="meta">${locator(c)}<p><b>${c.ops.length}</b> ${c.ops.length === 1 ? 'operación' : 'operaciones'}<br><b>${fmt(c.m2)} m²</b> firmados</p></div>
      <ol class="ops">${c.ops.map(o => `
        <li><details class="op">
          <summary data-img="img/${o.file}"><span class="b">${esc(o.brand)}<small>${esc(o.addr)}</small></span><span class="s">${m2t(o)}</span></summary>
          <div class="ob"><img src="img/${o.file}" alt="${esc(o.brand)}, ${esc(o.addr)}" loading="lazy" decoding="async"><p>${txt(o)}</p></div>
        </details></li>`).join('')}</ol>`;
    btn.setAttribute('aria-expanded', 'true'); pane.hidden = false;
    requestAnimationFrame(() => pane.classList.add('open'));
    current = id; drawMap();
    if (scroll) $('#c-' + id).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }
  function close(btn) { btn.setAttribute('aria-expanded', 'false'); const p = $('#p-' + btn.dataset.city); p.classList.remove('open'); p.hidden = true; if (current === btn.dataset.city) { current = null; drawMap(); } }
  list.addEventListener('click', e => {
    const b = e.target.closest('.row[data-city]'); if (!b) return;
    if (b.getAttribute('aria-expanded') === 'true') { close(b); history.replaceState(null, '', '#ciudades'); }
    else { history.replaceState(null, '', '#' + b.dataset.city); openCity(b.dataset.city, true); }
  });

  // país
  let country = 'es', current = null;
  function setCountry(k) {
    country = k; current = null;
    $$('.tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.k === k)));
    k === 'es' ? renderES() : renderPT();
    drawMap();
  }
  $$('.tab').forEach(t => t.addEventListener('click', () => { history.replaceState(null, '', t.dataset.k === 'pt' ? '#portugal' : '#espana'); setCountry(t.dataset.k); }));

  // mapa lateral (escritorio)
  const msvg = $('#map'), mp = geoOrthographic().rotate(B.rot), cp = geoOrthographic().rotate([15.6, -28.3]);
  const mpath = geoPath(mp), cpath = geoPath(cp);
  function drawMap() {
    if (!msvg || !msvg.clientWidth) return;
    const w = msvg.clientWidth, h = msvg.clientHeight; msvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    mp.fitExtent([[8, 8], [w - 8, h * .86]], iberia);
    cp.fitExtent([[8, h * .80], [w * .26, h - 6]], canarias);
    let s = `<path class="esp${country === 'es' ? '' : ' off'}" d="${mpath(espMain)}"/><path class="esp${country === 'es' ? '' : ' off'}" d="${cpath(canarias)}"/><path class="prt${country === 'pt' ? ' on' : ''}" d="${mpath(prtMain)}"/>`;
    for (const c of ES) {
      const [x, y] = (c.id === 'las-palmas' ? cp : mp)([c.lon, c.lat]), R = 3.4 * Math.sqrt(c.ops.length);
      const sel = current === c.id;
      s += `<a href="#${c.id}" class="pin${sel ? ' sel' : ''}${country === 'pt' ? ' off' : ''}" aria-label="${esc(c.name)}, ${c.ops.length} operaciones"><circle class="d" cx="${x}" cy="${y}" r="${R}"/><circle class="c" cx="${x}" cy="${y}" r="2"/>${sel ? `<text x="${x + R + 6}" y="${y + 4}">${esc(c.name)}</text>` : ''}</a>`;
    }
    for (const c of PT) { const [x, y] = mp([c.lon, c.lat]); s += `<circle class="soon${country === 'pt' ? ' on' : ''}" cx="${x}" cy="${y}" r="3.5"/>`; if (country === 'pt') s += `<text class="pl" x="${x - 8}" y="${y + 4}" text-anchor="end">${esc(c.name)}</text>`; }
    msvg.innerHTML = s;
  }
  if (msvg) new ResizeObserver(drawMap).observe(msvg);

  // vista previa de imagen que sigue al cursor (solo puntero fino)
  if (fine && !reduce) {
    const pv = $('#peek'), img = pv.querySelector('img');
    let tx = 0, ty = 0, x = 0, y = 0, on = false, raf = 0;
    const loop = () => { x += (tx - x) * .18; y += (ty - y) * .18; pv.style.transform = `translate3d(${x}px,${y}px,0)`; raf = on || Math.abs(tx - x) > .5 ? requestAnimationFrame(loop) : 0; };
    list.addEventListener('pointermove', e => {
      const s = e.target.closest('summary[data-img]');
      tx = e.clientX + 24; ty = e.clientY - 90;
      if (s && !s.parentElement.open && !s.dataset.hide) { if (img.getAttribute('src') !== s.dataset.img) img.src = s.dataset.img; if (!on) { on = true; pv.classList.add('show'); } }
      else if (on) { on = false; pv.classList.remove('show'); }
      if (!raf) raf = requestAnimationFrame(loop);
    });
    list.addEventListener('pointerleave', () => { on = false; pv.classList.remove('show'); });
    list.addEventListener('click', e => { if (e.target.closest('summary')) { on = false; pv.classList.remove('show'); } });
  }

  // índice superpuesto
  const ov = $('#ov'); let lastF = null;
  $('#ovList').innerHTML = `<li class="g">España</li>` + order.map(c => `<li><a href="#${c.id}" data-close>${esc(c.name)}<sup>${c.ops.length}</sup></a></li>`).join('')
    + `<li class="g">Portugal</li>` + PT.map(c => `<li><a href="#portugal" data-close class="dim">${esc(c.name)}<sup>Próx.</sup></a></li>`).join('');
  const openOv = () => { lastF = document.activeElement; ov.hidden = false; requestAnimationFrame(() => ov.classList.add('open')); document.documentElement.style.overflow = 'hidden'; $('#ovX').focus(); };
  const closeOv = () => { ov.classList.remove('open'); document.documentElement.style.overflow = ''; setTimeout(() => ov.hidden = true, reduce ? 0 : 350); lastF && lastF.focus(); };
  $$('[data-ov]').forEach(b => b.addEventListener('click', openOv));
  $('#ovX').addEventListener('click', closeOv);
  ov.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeOv(); });
  addEventListener('keydown', e => {
    if (ov.hidden) return;
    if (e.key === 'Escape') closeOv();
    if (e.key === 'Tab') { const f = $$('a,button', ov); if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); } }
  });

  // rutas: #madrid · #espana · #portugal
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (byId[h]) openCity(h, true);
    else if (h === 'portugal') { setCountry('pt'); $('#ciudades').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }
    else if (h === 'espana') { setCountry('es'); $('#ciudades').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }
  }
  setCountry('es');
  route();
  addEventListener('hashchange', route);

  const bar = $('.bar'); const onS = () => bar.classList.toggle('line', scrollY > 8);
  addEventListener('scroll', onS, { passive: true }); onS();
  const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -12% 0px' });
  $$('.rv').forEach(e => io.observe(e));
  document.documentElement.classList.add('ready');
}

})();
