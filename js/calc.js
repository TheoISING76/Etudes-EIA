// Dimensionnement d'un cheminement : choix de la plus petite solution qui respecte les règles.
const CAT_ORDER = ['CFO', 'CFA', 'Autre'];

// Développe les lignes du tableau en câbles individuels.
function expandCables(rows) {
  const out = [];
  rows.forEach((r, i) => {
    const d = +r.d || estimateDiameter(r.type, r.section);
    for (let k = 0; k < (+r.nb || 0); k++) if (d > 0) out.push({ rep: i + 1, d, cat: r.cat || 'Autre', type: r.type, section: r.section });
  });
  return out;
}

// Rangement en couches dans une largeur w : retourne null si couches/hauteur dépassées.
function packRows(cables, w, maxLayers, H, gap) {
  const list = [...cables].sort((a, b) => b.d - a.d);
  const rows = [];
  for (const c of list) {
    let row = rows.find(r => r.used + c.d + (r.items.length ? gap : 0) <= w + 1e-6);
    if (!row) { if (rows.length >= maxLayers) return null; row = { used: 0, items: [], h: 0 }; rows.push(row); }
    row.used += c.d + (row.items.length ? gap : 0); row.items.push(c); row.h = Math.max(row.h, c.d);
  }
  const height = rows.reduce((s, r) => s + r.h, 0);
  if (height > H + 1e-6) return null;
  return { rows, height, width: Math.max(0, ...rows.map(r => r.used)) };
}

// Largeur minimale nécessaire pour un groupe (recherche dichotomique).
function minWidth(cables, maxLayers, H, gap) {
  if (!cables.length) return 0;
  let hi = cables.reduce((s, c) => s + c.d + gap, 0), lo = Math.max(...cables.map(c => c.d));
  if (!packRows(cables, hi, maxLayers, H, gap)) return Infinity;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; packRows(cables, m, maxLayers, H, gap) ? hi = m : lo = m; }
  return hi;
}

const groupBy = cs => CAT_ORDER.map(cat => ({ cat, cables: cs.filter(c => c.cat === cat) })).filter(g => g.cables.length);

// Répartit les câbles en k lots équilibrés.
function split(cables, k) {
  const lots = Array.from({ length: k }, () => ({ s: 0, c: [] }));
  [...cables].sort((a, b) => b.d - a.d).forEach(c => { const l = lots.reduce((a, b) => (b.s < a.s ? b : a)); l.c.push(c); l.s += c.d; });
  return lots.map(l => l.c).filter(l => l.length);
}

// Tente de placer une liste de câbles sur UNE tablette W x H (avec compartiments si séparation).
function layoutTray(cables, W, H, p) {
  const usable = W * (1 - p.reserve / 100);
  const groups = p.sep === 'non' ? [{ cat: 'Mixte', cables }] : groupBy(cables);
  const extra = p.sep === 'cloison' ? (groups.length - 1) * 2 : p.sep === 'distance' ? (groups.length - 1) * p.sepDist : 0;
  const widths = groups.map(g => minWidth(g.cables, p.maxLayers, H, p.gap));
  const need = widths.reduce((a, b) => a + b, 0) + extra;
  if (!isFinite(need) || need > usable) return null;
  // largeur de chaque compartiment au prorata
  const free = W - extra, k = free / (need - extra || 1);
  let x = 0;
  const comps = groups.map((g, i) => {
    const cw = widths[i] * k, pack = packRows(g.cables, widths[i], p.maxLayers, H, p.gap);
    const c = { cat: g.cat, x, w: cw, pack };
    x += cw + (p.sep === 'cloison' ? 2 : p.sep === 'distance' ? p.sepDist : 0);
    return c;
  });
  const area = cables.reduce((s, c) => s + Math.PI * c.d * c.d / 4, 0);
  return { W, H, comps, fill: area / (W * H) * 100, sepX: comps.slice(1).map(c => c.x - (p.sep === 'cloison' ? 2 : 0)) };
}

// Conduit : règle NF C 15-100 (section occupée <= 1/3 de la section intérieure) + réserve.
function layoutConduit(cables, D, Di, p) {
  const area = cables.reduce((s, c) => s + Math.PI * c.d * c.d / 4, 0), inner = Math.PI * Di * Di / 4;
  if (area > inner / 3 * (1 - p.reserve / 100) || Math.max(...cables.map(c => c.d)) > Di * 0.9) return null;
  // placement simple en rangées dans le cercle
  const r = Di / 2, items = [], list = [...cables].sort((a, b) => b.d - a.d);
  let y = -r, row = [], rowH = 0;
  const flush = () => { let x = -chord(y + rowH / 2) / 2; row.forEach(c => { items.push({ ...c, cx: x + c.d / 2, cy: y + rowH / 2 }); x += c.d; }); y += rowH; row = []; rowH = 0; };
  const chord = yy => 2 * Math.sqrt(Math.max(0, r * r - yy * yy));
  for (const c of list) {
    const h = Math.max(rowH, c.d), used = row.reduce((s, a) => s + a.d, 0) + c.d;
    if (used > Math.min(chord(y), chord(y + h)) && row.length) flush();
    row.push(c); rowH = Math.max(rowH, c.d);
  }
  flush();
  return { conduit: true, D, Di, items, fill: area / inner * 100 };
}

// Point d'entrée : renvoie la meilleure solution pour un cheminement.
function dimension(rows, typeName, p) {
  const cables = expandCables(rows);
  if (!cables.length) return { error: 'Aucun câble saisi.' };
  const T = CHEMIN_TYPES[typeName];
  if (T.conduit) {
    for (let n = 1; n <= p.tabMax; n++) for (let i = 0; i < T.D.length; i++) {
      if (T.D[i] > p.maxW) continue;
      const lots = split(cables, n), sols = lots.map(l => layoutConduit(l, T.D[i], T.Di[i], p));
      if (sols.every(Boolean)) return { type: typeName, cables, trays: sols, label: `${n} x Ø${T.D[i]} mm` };
    }
    return { error: 'Aucun conduit ne convient : augmentez le diamètre maxi ou le nombre de conduits.' };
  }
  const sizes = [];
  T.W.forEach(W => T.H.forEach(H => { if (W <= p.maxW && H <= p.maxH) sizes.push([W, H]); }));
  sizes.sort((a, b) => a[0] * a[1] - b[0] * b[1] || a[0] - b[0]);
  for (let n = 1; n <= p.tabMax; n++) for (const [W, H] of sizes) {
    let lots;
    if (p.sep === 'tablettes') { const g = groupBy(cables); if (n < g.length) continue; lots = []; g.forEach((gr, i) => lots.push(...split(gr.cables, Math.max(1, Math.floor(n / g.length) + (i < n % g.length ? 1 : 0))))); }
    else lots = split(cables, n);
    const pp = p.sep === 'tablettes' ? { ...p, sep: 'non' } : p;
    const sols = lots.map(l => layoutTray(l, W, H, pp));
    if (sols.every(Boolean)) {
      sols.forEach((s, i) => s.cat = p.sep === 'tablettes' ? lots[i][0].cat : null);
      return { type: typeName, cables, trays: sols, label: `${sols.length} tablette(s) ${W} x ${H} mm` };
    }
  }
  return { error: 'Aucune taille ne convient : augmentez la taille maxi, le nombre de couches ou le nombre de tablettes.' };
}
