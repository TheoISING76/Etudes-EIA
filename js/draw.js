// Géométrie (mm, y vers le haut) -> SVG / 3D / folio / DXF
const CAT_COLOR = { CFO: '#d64545', CFA: '#2f6fd6', Autre: '#8a8a8a', Mixte: '#8a8a8a' };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function geometry(sol, p) {
  const P = [];
  const L = (x1, y1, x2, y2, layer = 'CHEMIN') => P.push({ t: 'line', x1, y1, x2, y2, layer });
  const T = (x, y, s, h = 6, layer = 'TEXTE', anchor = 'middle') => P.push({ t: 'text', x, y, s, h, layer, anchor });
  const C = (cx, cy, r, cat, label) => P.push({ t: 'circle', cx, cy, r, cat, label, layer: 'CABLES_' + cat });
  const dimH = (x1, x2, y, s) => { L(x1, y, x2, y, 'COTES'); L(x1, y - 3, x1, y + 3, 'COTES'); L(x2, y - 3, x2, y + 3, 'COTES'); T((x1 + x2) / 2, y - 9, s, 6, 'COTES'); };
  const dimV = (x, y1, y2, s) => { L(x, y1, x, y2, 'COTES'); L(x - 3, y1, x + 3, y1, 'COTES'); L(x - 3, y2, x + 3, y2, 'COTES'); T(x + 5, (y1 + y2) / 2 - 2, s, 6, 'COTES', 'start'); };
  if (sol.trays[0].conduit) {
    sol.trays.forEach((t, i) => {
      const ox = i * (t.D + 30) + t.D / 2, oy = t.D / 2;
      P.push({ t: 'circle', cx: ox, cy: oy, r: t.D / 2, layer: 'CHEMIN' }, { t: 'circle', cx: ox, cy: oy, r: t.Di / 2, layer: 'CHEMIN' });
      t.items.forEach(c => C(ox + c.cx, oy + c.cy, c.d / 2, c.cat, c.rep));
      dimH(ox - t.D / 2, ox + t.D / 2, -10, `Ø${t.D}`);
      T(ox, t.D + 6, `Remplissage ${t.fill.toFixed(0)} %`, 5);
    });
    return P;
  }
  const gapY = p.tabSpacing || 200;
  sol.trays.forEach((t, i) => {
    const oy = i * (t.H + gapY);
    L(0, oy, t.W, oy); L(0, oy, 0, oy + t.H); L(t.W, oy, t.W, oy + t.H);
    (t.sepX || []).forEach(x => L(x, oy, x, oy + t.H * 0.95, 'SEPARATION'));
    t.comps.forEach(cp => {
      let y = oy;
      cp.pack.rows.forEach(r => {
        let x = cp.x + (cp.w - r.used) / 2;
        r.items.forEach(c => { C(x + c.d / 2, y + c.d / 2, c.d / 2, c.cat, c.rep); x += c.d + p.gap; });
        y += r.h;
      });
      if (t.comps.length > 1) T(cp.x + cp.w / 2, oy + t.H + 4, cp.cat, 6);
    });
    dimH(0, t.W, oy - 14, `${t.W}`);
    dimV(t.W + 14, oy, oy + t.H, `${t.H}`);
    T(-8, oy + t.H / 2, `T${i + 1}${t.cat ? ' ' + t.cat : ''}`, 6, 'TEXTE', 'end');
    T(t.W / 2, oy + t.H + (t.comps.length > 1 ? 14 : 6), `Remplissage ${t.fill.toFixed(0)} %`, 5);
  });
  return P;
}

function bbox(P) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  P.forEach(e => e.t === 'line' ? (add(e.x1, e.y1), add(e.x2, e.y2)) : e.t === 'circle' ? (add(e.cx - e.r, e.cy - e.r), add(e.cx + e.r, e.cy + e.r)) : add(e.x + (e.anchor === 'end' ? -30 : 0), e.y + e.h));
  return { x0: x0 - 10, y0: y0 - 10, x1: x1 + 30, y1: y1 + 10 };
}

// Rend les primitives dans un cadre (fx,fy,fw,fh) en coordonnées SVG
function renderInto(P, fx, fy, fw, fh, fontScale = 1) {
  const b = bbox(P), s = Math.min(fw / (b.x1 - b.x0), fh / (b.y1 - b.y0));
  const X = x => fx + (x - b.x0) * s + (fw - (b.x1 - b.x0) * s) / 2, Y = y => fy + fh - (y - b.y0) * s - (fh - (b.y1 - b.y0) * s) / 2;
  const fs = h => Math.max(1.6, Math.min(h * s, 3.2)) * fontScale;
  let o = '';
  for (const e of P) {
    if (e.t === 'line') o += `<line x1="${X(e.x1)}" y1="${Y(e.y1)}" x2="${X(e.x2)}" y2="${Y(e.y2)}" stroke="${e.layer === 'SEPARATION' ? '#444' : e.layer === 'COTES' ? '#2a7' : '#222'}" stroke-width="${e.layer === 'CHEMIN' ? 0.6 : 0.25}" ${e.layer === 'SEPARATION' ? 'stroke-dasharray="1.5,1"' : ''}/>`;
    else if (e.t === 'circle') {
      o += `<circle cx="${X(e.cx)}" cy="${Y(e.cy)}" r="${e.r * s}" fill="${e.cat ? CAT_COLOR[e.cat] + '55' : 'none'}" stroke="${e.cat ? CAT_COLOR[e.cat] : '#222'}" stroke-width="${e.cat ? 0.25 : 0.6}"/>`;
      if (e.label && e.r * s > 1.2) o += `<text x="${X(e.cx)}" y="${Y(e.cy) + Math.min(e.r * s, 2.2) * 0.35}" font-size="${Math.min(e.r * s, 2.2)}" text-anchor="middle" font-family="Arial">${e.label}</text>`;
    } else o += `<text x="${X(e.x)}" y="${Y(e.y)}" font-size="${fs(e.h)}" text-anchor="${e.anchor}" font-family="Arial" fill="${e.layer === 'COTES' ? '#2a7' : '#222'}">${esc(e.s)}</text>`;
  }
  return { svg: o, scale: s };
}

// Vue 3D (projection cavalière) de la tranche
function render3D(P, fx, fy, fw, fh) {
  const b0 = bbox(P.filter(e => e.t !== 'text' && e.layer !== 'COTES')), len = Math.min(600, Math.max(150, 1.2 * Math.max(b0.x1 - b0.x0, b0.y1 - b0.y0)));
  const vx = len * 0.5 * Math.cos(Math.PI / 6), vy = len * 0.5 * Math.sin(Math.PI / 6);
  const geo = P.filter(e => e.t !== 'text' && e.layer !== 'COTES');
  const b = bbox(geo); b.x1 += vx; b.y1 += vy;
  const s = Math.min(fw / (b.x1 - b.x0), fh / (b.y1 - b.y0));
  const X = x => fx + (x - b.x0) * s, Y = y => fy + fh - (y - b.y0) * s;
  let back = '', mid = '', front = '';
  geo.filter(e => e.t === 'line').forEach(e => {
    back += `<line x1="${X(e.x1 + vx)}" y1="${Y(e.y1 + vy)}" x2="${X(e.x2 + vx)}" y2="${Y(e.y2 + vy)}" stroke="#999" stroke-width="0.3"/>`;
    back += `<polygon points="${X(e.x1)},${Y(e.y1)} ${X(e.x2)},${Y(e.y2)} ${X(e.x2 + vx)},${Y(e.y2 + vy)} ${X(e.x1 + vx)},${Y(e.y1 + vy)}" fill="#cfd6de" fill-opacity="0.5" stroke="#777" stroke-width="0.2"/>`;
    front += `<line x1="${X(e.x1)}" y1="${Y(e.y1)}" x2="${X(e.x2)}" y2="${Y(e.y2)}" stroke="#222" stroke-width="0.5"/>`;
  });
  const n = Math.hypot(vx, vy), px = -vy / n, py = vx / n;
  geo.filter(e => e.t === 'circle').sort((a, b) => (b.cx + b.cy) - (a.cx + a.cy)).forEach(e => {
    const col = e.cat ? CAT_COLOR[e.cat] : '#888', r = e.r;
    const pts = [[e.cx + px * r, e.cy + py * r], [e.cx + px * r + vx, e.cy + py * r + vy], [e.cx - px * r + vx, e.cy - py * r + vy], [e.cx - px * r, e.cy - py * r]];
    if (e.cat) mid += `<polygon points="${pts.map(q => X(q[0]) + ',' + Y(q[1])).join(' ')}" fill="${col}" fill-opacity="0.55" stroke="${col}" stroke-width="0.15"/><circle cx="${X(e.cx)}" cy="${Y(e.cy)}" r="${r * s}" fill="${col}" stroke="#222" stroke-width="0.15"/>`;
    else back += `<polygon points="${pts.map(q => X(q[0]) + ',' + Y(q[1])).join(' ')}" fill="#cfd6de" fill-opacity="0.35" stroke="#777" stroke-width="0.2"/><circle cx="${X(e.cx + vx)}" cy="${Y(e.cy + vy)}" r="${r * s}" fill="none" stroke="#999" stroke-width="0.3"/><circle cx="${X(e.cx)}" cy="${Y(e.cy)}" r="${r * s}" fill="none" stroke="#222" stroke-width="0.4"/>`;
  });
  return back + mid + front;
}

// Folio A3 paysage (420 x 297 mm)
function folioSVG(proj, ch, sol, p, idx, total) {
  const P = geometry(sol, p), coupe = renderInto(P, 22, 30, 236, 170);
  const r = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#000" stroke-width="0.35"/>`;
  const t = (x, y, s, h = 3, w = 'normal', a = 'start') => `<text x="${x}" y="${y}" font-size="${h}" font-weight="${w}" text-anchor="${a}" font-family="Arial">${esc(s)}</text>`;
  let o = `<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 420 297"><rect width="420" height="297" fill="#fff"/>${r(10, 10, 400, 277)}`;
  o += t(22, 22, `COUPE TYPE – ${ch.nom}`, 6, 'bold');
  o += r(18, 26, 244, 178) + coupe.svg + t(22, 201, `Échelle ~ 1:${Math.round(1 / coupe.scale)}`, 2.5);
  o += r(266, 26, 140, 96) + t(270, 31, 'Vue 3D de la tranche', 3, 'bold') + render3D(P, 270, 34, 132, 84);
  // tableau câbles
  const rows = ch.rows.filter(x => +x.nb > 0);
  o += r(266, 126, 140, 78) + t(270, 131, 'Liste des câbles', 3, 'bold');
  const cols = [270, 278, 318, 345, 357, 372, 390];
  ['N°', 'Type', 'Section', 'Nb', 'Ø ext.', 'Cat.'].forEach((h, i) => o += t(cols[i], 137, h, 2.4, 'bold'));
  rows.slice(0, 22).forEach((x, i) => {
    const y = 141 + i * 2.85, d = +x.d || estimateDiameter(x.type, x.section);
    [ch.rows.indexOf(x) + 1, x.type.replace(/ \(.*\)/, ''), x.section, x.nb, d + ' mm', x.cat].forEach((v, j) => o += t(cols[j], y, v, 2.2));
  });
  if (rows.length > 22) o += t(270, 203, `… ${rows.length - 22} ligne(s) supplémentaire(s) dans l'export DXF`, 2.2);
  // synthèse
  o += r(18, 208, 388, 26);
  const sepTxt = { non: 'aucune', cloison: 'cloison séparatrice', distance: `distance ${p.sepDist} mm`, tablettes: 'tablettes distinctes' }[p.sep];
  o += t(22, 214, `Solution retenue : ${ch.type} – ${sol.label}`, 3.4, 'bold');
  o += t(22, 220, `Câbles : ${sol.cables.length}  ·  Réserve : ${p.reserve} %  ·  Couches maxi : ${p.maxLayers}  ·  Séparation CFO/CFA : ${sepTxt}  ·  Espacement entre câbles : ${p.gap} mm`, 2.8);
  o += t(22, 226, 'Références : NF C 15-100 (§ 444 séparation, § 52 canalisations, conduits <= 1/3 de la section), NF EN 61537 (chemins de câbles), NF EN 50174-2 (séparation courants faibles).', 2.5);
  o += t(22, 231, 'Diamètres extérieurs estimés si non saisis : à confirmer avec la documentation du fabricant. Résultat à vérifier par un ingénieur qualifié.', 2.5);
  // cartouche
  o += r(10, 238, 400, 49) + r(10, 238, 60, 49) + r(70, 238, 160, 49) + r(230, 238, 100, 49);
  if (proj.logo) o += `<image x="13" y="241" width="54" height="43" href="${proj.logo}" preserveAspectRatio="xMidYMid meet"/>`;
  [['Client', proj.client], ['N° d\'affaire', proj.affaire], ['Projet', proj.intitule]].forEach(([k, v], i) => o += t(74, 246 + i * 13, k, 2.5) + t(74, 251.5 + i * 13, v, 4, 'bold'));
  [['Phase', proj.phase], ['Auteur', proj.auteur], ['Vérificateur', proj.verif], ['Approbateur', proj.approb]].forEach(([k, v], i) => o += t(234, 247 + i * 11, k + ' :', 2.6) + t(258, 247 + i * 11, v, 3.2, 'bold'));
  o += t(334, 247, 'Dimensionnement de cheminement', 2.6) + t(334, 256, ch.nom, 5, 'bold');
  o += t(334, 266, `Date : ${new Date().toLocaleDateString('fr-FR')}`, 2.8) + t(334, 272, 'Indice : A', 2.8) + t(404, 282, `Folio ${idx}/${total}`, 4, 'bold', 'end');
  return o + '</svg>';
}

// Export DXF (R12 ASCII), coupe à l'échelle 1 en mm + tableau et cartouche texte
function toDXF(proj, ch, sol, p) {
  const enc = s => String(s ?? '').replace(/[^\x20-\x7e]/g, c => '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));
  const col = { CHEMIN: 7, COTES: 3, TEXTE: 7, SEPARATION: 8, CABLES_CFO: 1, CABLES_CFA: 5, CABLES_Autre: 8 };
  const P = geometry(sol, p), b = bbox(P);
  let e = '';
  const ent = (type, layer, kv) => { e += `0\n${type}\n8\n${layer}\n62\n${col[layer] ?? 7}\n` + kv.map(([k, v]) => `${k}\n${v}`).join('\n') + '\n'; };
  const txt = (x, y, s, h, layer = 'TEXTE') => ent('TEXT', layer, [[10, x.toFixed(2)], [20, y.toFixed(2)], [30, 0], [40, h], [1, enc(s)]]);
  P.forEach(o => {
    if (o.t === 'line') ent('LINE', o.layer, [[10, o.x1], [20, o.y1], [30, 0], [11, o.x2], [21, o.y2], [31, 0]]);
    else if (o.t === 'circle') { ent('CIRCLE', o.layer, [[10, o.cx.toFixed(2)], [20, o.cy.toFixed(2)], [30, 0], [40, o.r.toFixed(2)]]); if (o.label && o.r > 4) txt(o.cx - 1.5, o.cy - 1.5, o.label, 3, o.layer); }
    else txt(o.anchor === 'end' ? o.x - o.s.length * o.h * 0.6 : o.anchor === 'middle' ? o.x - o.s.length * o.h * 0.3 : o.x, o.y, o.s, o.h, o.layer);
  });
  let y = b.y1 + 60;
  txt(b.x0, y + 20, `COUPE TYPE - ${ch.nom} - ${ch.type} - ${sol.label}`, 10);
  txt(b.x0, y + 6, `${proj.affaire} - ${proj.intitule} - ${proj.client} - Phase ${proj.phase}`, 6);
  const X = b.x1 + 60; let yy = b.y1;
  txt(X, yy, 'N°  Type  Section  Nb  Ø ext.  Cat.', 6); yy -= 10;
  ch.rows.forEach((r, i) => { if (+r.nb > 0) { txt(X, yy, `${i + 1}  ${r.type}  ${r.section}  ${r.nb}  ${+r.d || estimateDiameter(r.type, r.section)} mm  ${r.cat}`, 5); yy -= 8; } });
  return `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${e}0\nENDSEC\n0\nEOF\n`;
}
