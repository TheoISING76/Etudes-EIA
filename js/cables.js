// Catalogue des câbles et estimation des diamètres extérieurs.
// Les diamètres sont ESTIMÉS (règles proches de la NF C 32-321 / CEI 60502-1) :
// ils restent modifiables ligne par ligne et doivent être vérifiés sur le catalogue du fabricant.
const SECTIONS = [0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300];
const ALU_SECTIONS = SECTIONS.filter(s => s >= 16);

// opts : alu, flex (âme souple), sheath (gaine), armour (armure acier), rubber, single (1 conducteur sans gaine), cores (compositions possibles)
const CABLE_TYPES = {
  'CR1-C1 (90°C)':            { sheath: 1, cores: [2, 3, 4, 5, 7, 12, 19], min: 1.5 },
  'FR-N1 X1G1 (90°C)':        { sheath: 1, cores: [1, 2, 3, 4, 5, 7, 12, 19], min: 1.5 },
  'H07RN-F (85°C)':           { sheath: 1, flex: 1, rubber: 1, cores: [1, 2, 3, 4, 5, 7, 12], min: 1 },
  'H07V-K (70°C)':            { single: 1, flex: 1, cores: [1], min: 1.5, max: 240 },
  'H07V-R (70°C)':            { single: 1, cores: [1], min: 1.5, max: 240 },
  'H07ZZ-F (90°C)':           { sheath: 1, flex: 1, cores: [1, 2, 3, 4, 5, 7, 12], min: 1 },
  'U1000 ARVFV (90°C)':       { sheath: 1, alu: 1, armour: 1, cores: [1, 2, 3, 4, 5] },
  'U1000 RGPFV (90°C)':       { sheath: 1, armour: 1, cores: [1, 2, 3, 4, 5, 7, 12], min: 1.5 },
  'U1000AR2V (90°C)':         { sheath: 1, alu: 1, cores: [1, 2, 3, 4, 5] },
  'U1000AR2V TORSADE (90°C)': { torsade: 1 },
  'U1000R2V (90°C)':          { sheath: 1, cores: [1, 2, 3, 4, 5, 7, 12, 19], min: 1.5 },
  'U1000RVFV (90°C)':         { sheath: 1, armour: 1, cores: [1, 2, 3, 4, 5, 7, 12], min: 1.5 },
};
const TORSADES = ['2x16', '4x16', '2x25', '4x25', '3x35+1x54.6', '3x50+1x54.6', '3x70+1x54.6', '3x95+1x54.6', '3x150+1x70'];

function fmt(s) { return String(s).replace('.', ','); }

// Liste des compositions proposées pour un type : "1x240", "3G2,5", "4x95"...
function sectionsFor(type) {
  const t = CABLE_TYPES[type];
  if (!t) return [];
  if (t.torsade) return TORSADES.map(fmt);
  const list = (t.alu ? ALU_SECTIONS : SECTIONS).filter(s => s >= (t.min || 0) && s <= (t.max || 1e9));
  const out = [];
  for (const n of t.cores) for (const s of list) {
    if (n >= 7 && s > 4) continue;            // multiconducteurs de contrôle : petites sections
    if (n > 1 && s > 300 / (n > 3 ? 1.25 : 1)) continue;
    out.push(`${n}${n > 1 && n !== 2 && !t.alu && s <= 16 ? 'G' : 'x'}${fmt(s)}`);
  }
  return out;
}

function insul(s) { // épaisseur d'isolant (mm)
  return s <= 16 ? 0.7 : s <= 35 ? 0.9 : s <= 50 ? 1.0 : s <= 95 ? 1.1 : s <= 120 ? 1.2 : s <= 150 ? 1.4 : s <= 185 ? 1.6 : s <= 240 ? 1.7 : 1.8;
}
const LAY = { 1: 1, 2: 2, 3: 2.16, 4: 2.42, 5: 2.7, 7: 3, 12: 4.16, 19: 5 };

// Diamètre extérieur estimé (mm) d'un câble "type" + "composition".
function estimateDiameter(type, comp) {
  const t = CABLE_TYPES[type];
  if (!t || !comp) return 0;
  const parse = c => { const m = String(c).replace(',', '.').match(/^(\d+)[xG]([\d.]+)/); return m ? [+m[1], +m[2]] : [1, 1.5]; };
  if (t.torsade) {
    const [n, s] = parse(comp);
    const core = 1.13 * Math.sqrt(s) * 1.1 + 2 * (s <= 25 ? 1.4 : 1.6);
    return r1(core * (n === 2 ? 2 : 2.42));
  }
  const [n, s] = parse(comp);
  const dc = 1.13 * Math.sqrt(s) * (t.flex ? 1.2 : 1.08);
  const ti = insul(s) * (t.rubber ? 1.4 : 1) + (t.single ? 0.1 : 0);
  let d = (dc + 2 * ti) * (LAY[n] || 1 + 0.9 * Math.sqrt(n));
  if (t.single) return r1(d);
  if (n > 1) d += 0.8;                                   // bourrage
  if (t.armour) d += 2 * (1.0 + 0.5) + 2 * 0.5;          // gaine interne + armure feuillards
  const ts = Math.max(1.4, 0.035 * d + 1.0) * (t.rubber ? 1.3 : 1);
  return r1(d + 2 * ts);
}
function r1(x) { return Math.round(x * 10) / 10; }

// Types de cheminement : dimensions catalogue (mm). Pour les conduits : diamètre extérieur -> intérieur.
const CHEMIN_TYPES = {
  'Chemin de câbles tôle perforée': { W: [50, 75, 100, 150, 200, 300, 400, 500, 600], H: [35, 54, 85, 105] },
  'Échelle à câbles':               { W: [100, 150, 200, 300, 400, 500, 600, 800, 1000], H: [60, 85, 105, 110] },
  'Chemin de câbles fil':           { W: [50, 100, 150, 200, 300, 400, 500, 600], H: [30, 54, 105] },
  'Goulotte':                       { W: [25, 40, 60, 80, 100, 130, 150, 200], H: [25, 40, 60, 80, 100] },
  'Conduit (tube IRL / ICTA)':      { conduit: 1, D: [16, 20, 25, 32, 40, 50, 63], Di: [10.7, 14.1, 18.3, 24.3, 31.2, 39.6, 52.6] },
};
