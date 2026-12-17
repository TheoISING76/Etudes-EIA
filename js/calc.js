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
function split(cables, k, keepEmpty = false) {
  const lots = Array.from({ length: k }, () => ({ s: 0, c: [] }));
  [...cables].sort((a, b) => b.d - a.d).forEach(c => { const l = lots.reduce((a, b) => (b.s < a.s ? b : a)); l.c.push(c); l.s += c.d; });
  const out = lots.map(l => l.c);
  return keepEmpty ? out : out.filter(l => l.length);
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
  if (!cables.length) return { conduit: true, D, Di, items: [], fill: 0 };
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
function dimension(rows, typeName, p, mode = 'dimensionner') {
  const cables = expandCables(rows);
  if (!cables.length) return { error: 'Aucun câble saisi.' };
  const T = CHEMIN_TYPES[typeName];
  if (!T) return { error: 'Type de cheminement inconnu.' };
  const limits = [
    ['largeur / diamètre', p.minW, p.maxW], ['hauteur', p.minH, p.maxH],
    ['réserve', p.minReserve, p.maxReserve], ['couches', p.minLayers, p.maxLayers],
    ['espacement', p.minGap, p.maxGap], ['tablettes / conduits', p.minTab, p.maxTab],
    ['distance de séparation', p.minSepDist, p.maxSepDist], ['entraxe', p.minTabSpacing, p.maxTabSpacing]
  ];
  if (limits.some(([, min, max]) => !Number.isFinite(+min) || !Number.isFinite(+max) || +min < 0 || +min > +max)) {
    return { error: 'Vérifiez les bornes : chaque minimum doit être inférieur ou égal au maximum.' };
  }
  if ([p.minLayers, p.maxLayers, p.minTab, p.maxTab].some(n => !Number.isInteger(+n)) || +p.minLayers < 1 || +p.minTab < 1) {
    return { error: 'Le nombre de couches et de tablettes / conduits doit être un entier positif.' };
  }
  if (+p.maxLayers > 100 || +p.maxTab > 50 || +p.maxReserve > 100 || +p.minReserve > 100) {
    return { error: 'Les couches sont limitées à 100, les tablettes / conduits à 50 et la réserve à 100 %.' };
  }
  const minW = +p.minW, maxW = +p.maxW, minH = +p.minH, maxH = +p.maxH;
  const minTab = +p.minTab, maxTab = mode === 'existant' ? minTab : +p.maxTab;
  const minLayers = +p.minLayers, maxLayers = mode === 'existant' ? minLayers : +p.maxLayers;
  const settings = { ...p, reserve: +p.minReserve, maxLayers: minLayers, gap: +p.minGap, sepDist: +p.minSepDist, tabSpacing: +p.minTabSpacing };
  const layerOptions = Array.from({ length: maxLayers - minLayers + 1 }, (_, i) => minLayers + i);
  if (T.conduit) {
    const sizes = T.D.map((D, i) => [D, T.Di[i]]).filter(([D]) => D >= minW && D <= maxW);
    if (mode === 'existant' && !sizes.some(([D]) => D === minW)) return { error: `Ø${minW} mm n’est pas une dimension catalogue de ce conduit.` };
    for (let n = minTab; n <= maxTab; n++) for (const [D, Di] of sizes) {
      const lots = split(cables, n, mode === 'existant'), sols = lots.map(l => layoutConduit(l, D, Di, settings));
      if (sols.every(Boolean)) return { type: typeName, cables, trays: sols, params: settings, label: `${n} x Ø${D} mm` };
    }
    return { error: 'Aucun conduit ne convient dans les dimensions et quantités indiquées.' };
  }
  const sizes = mode === 'existant' ? [[minW, minH]] : [];
  if (mode !== 'existant') T.W.forEach(W => T.H.forEach(H => { if (W >= minW && W <= maxW && H >= minH && H <= maxH) sizes.push([W, H]); }));
  sizes.sort((a, b) => a[0] * a[1] - b[0] * b[1] || a[0] - b[0]);
  for (let n = minTab; n <= maxTab; n++) for (const [W, H] of sizes) for (const maxLayer of layerOptions) {
    let lots, lotCats;
    if (p.sep === 'tablettes') {
      const groups = groupBy(cables); if (n < groups.length) continue;
      lots = []; lotCats = [];
      groups.forEach((gr, i) => {
        const count = Math.max(1, Math.floor(n / groups.length) + (i < n % groups.length ? 1 : 0));
        const groupLots = split(gr.cables, count, mode === 'existant');
        lots.push(...groupLots); lotCats.push(...groupLots.map(() => gr.cat));
      });
    } else { lots = split(cables, n, mode === 'existant'); lotCats = lots.map(() => null); }
    const pp = { ...settings, maxLayers, ...(p.sep === 'tablettes' ? { sep: 'non' } : {}) };
    const sols = lots.map(l => layoutTray(l, W, H, pp));
    if (sols.every(Boolean)) {
      sols.forEach((s, i) => s.cat = lotCats[i]);
      return { type: typeName, cables, trays: sols, params: { ...settings, maxLayers }, label: `${sols.length} tablette(s) ${W} x ${H} mm` };
    }
  }
  return { error: mode === 'existant' ? 'Les dimensions fixes du cheminement ne conviennent pas aux câbles.' : 'Aucune taille ne convient dans les plages indiquées.' };
}
