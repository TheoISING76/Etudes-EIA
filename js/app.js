// ---------- Stockage (navigateur) ----------
const DB_KEY = 'eia_db_v1';
const db = JSON.parse(localStorage.getItem(DB_KEY) || '{"users":{},"projects":[]}');
const save = () => { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { alert('Stockage du navigateur plein : exportez puis supprimez d\'anciens projets.'); } };
const $ = s => document.querySelector(s), app = () => $('#app');
let user = sessionStorage.getItem('eia_user');
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const opt = (list, v) => list.map(x => `<option ${x == v ? 'selected' : ''}>${esc(x)}</option>`).join('');
const download = (name, data, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const safe = s => String(s).replace(/[\\/:*?"<>|]+/g, '_');

// ---------- Navigation ----------
window.addEventListener('hashchange', route);
function route() {
  $('#who').innerHTML = user ? `👤 ${esc(user)} · <a href="#" onclick="logout()">Changer d'utilisateur</a>` : '';
  if (!user) return viewLogin();
  const [, page, id] = location.hash.split('/');
  const proj = db.projects.find(p => p.id === id && p.owner === user);
  if (page === 'projet' && proj) return viewProject(proj);
  if (page === 'chemin' && proj) return viewChemin(proj);
  viewProjects();
}
function logout() { sessionStorage.removeItem('eia_user'); user = null; location.hash = ''; route(); }

// ---------- Connexion ----------
function viewLogin() {
  app().innerHTML = `<section class="card narrow"><h2>Connexion</h2>
  <p class="muted">Identifiant et mot de passe locaux pour retrouver vos projets. Ce n'est pas une authentification sécurisée.</p>
  <label>Identifiant<input id="lg" autocomplete="username"></label>
  <label>Mot de passe<input id="pw" type="password" autocomplete="current-password"></label>
  <div class="row"><button onclick="login(false)">Se connecter</button><button class="ghost" onclick="login(true)">Créer le compte</button></div>
  <p id="msg" class="err"></p></section>`;
}
async function login(create) {
  const l = $('#lg').value.trim(), h = await hash($('#pw').value);
  if (!l) return $('#msg').textContent = 'Saisissez un identifiant.';
  if (create) { if (db.users[l]) return $('#msg').textContent = 'Ce compte existe déjà.'; db.users[l] = { h }; save(); }
  else if (!db.users[l] || db.users[l].h !== h) return $('#msg').textContent = 'Identifiant ou mot de passe incorrect.';
  user = l; sessionStorage.setItem('eia_user', l); location.hash = '#/projets'; route();
}

// ---------- Projets ----------
const FIELDS = [['affaire', 'N° d\'affaire'], ['intitule', 'Intitulé du projet'], ['client', 'Client'], ['phase', 'Phase du projet'], ['auteur', 'Auteur'], ['verif', 'Vérificateur'], ['approb', 'Approbateur']];
function viewProjects() {
  const mine = db.projects.filter(p => p.owner === user);
  app().innerHTML = `<div class="grid2"><section class="card"><h2>Nouveau projet</h2>
    ${FIELDS.map(([k, l]) => `<label>${l}<input id="f_${k}" ${k === 'phase' ? 'list="phases"' : ''}></label>`).join('')}
    <datalist id="phases">${['ESQ', 'APS', 'APD', 'PRO', 'DCE', 'EXE', 'DOE'].map(x => `<option>${x}</option>`).join('')}</datalist>
    <label>Logo du client (JPG ou PNG)<input id="f_logo" type="file" accept="image/png,image/jpeg"></label>
    <button onclick="createProject()">Créer le projet</button><p id="msg" class="err"></p></section>
    <section class="card"><h2>Mes projets</h2>
    ${mine.length ? mine.map(p => `<div class="proj"><a href="#/projet/${p.id}"><b>${esc(p.affaire)}</b> – ${esc(p.intitule)}<br><span class="muted">${esc(p.client)} · Phase ${esc(p.phase)}</span></a>
      <span><button class="ghost sm" onclick="exportProject('${p.id}')">Exporter</button><button class="ghost sm danger" onclick="deleteProject('${p.id}')">Supprimer</button></span></div>`).join('') : '<p class="muted">Aucun projet pour l\'instant.</p>'}
    <label class="mt">Importer un projet (.json)<input type="file" accept=".json" onchange="importProject(this)"></label></section></div>`;
}
function readLogo(file) {
  return new Promise(res => {
    if (!file) return res('');
    const img = new Image(), fr = new FileReader();
    fr.onload = () => { img.onload = () => { const k = Math.min(1, 400 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/png')); }; img.src = fr.result; };
    fr.readAsDataURL(file);
  });
}
async function createProject() {
  const p = { id: uid(), owner: user, created: new Date().toISOString(), modules: {} };
  FIELDS.forEach(([k]) => p[k] = $('#f_' + k).value.trim());
  if (!p.affaire || !p.intitule) return $('#msg').textContent = 'Le N° d\'affaire et l\'intitulé sont obligatoires.';
  p.logo = await readLogo($('#f_logo').files[0]);
  db.projects.push(p); save(); location.hash = '#/projet/' + p.id;
}
function deleteProject(id) { if (confirm('Supprimer définitivement ce projet ?')) { db.projects = db.projects.filter(p => p.id !== id); save(); route(); } }
function exportProject(id) { const p = db.projects.find(x => x.id === id); download(`${safe(p.affaire)}_${safe(p.intitule)}.json`, JSON.stringify(p, null, 1), 'application/json'); }
function importProject(inp) {
  const fr = new FileReader();
  fr.onload = () => { try { const p = JSON.parse(fr.result); p.id = uid(); p.owner = user; db.projects.push(p); save(); route(); } catch { alert('Fichier invalide.'); } };
  fr.readAsText(inp.files[0]);
}
function viewProject(p) {
  const ch = p.modules.chemin;
  app().innerHTML = `<p><a href="#/projets">← Mes projets</a></p>
  <section class="card head">${p.logo ? `<img src="${p.logo}" alt="logo">` : ''}<div><h2>${esc(p.affaire)} – ${esc(p.intitule)}</h2>
  <p class="muted">${FIELDS.slice(2).map(([k, l]) => `${l} : <b>${esc(p[k]) || '–'}</b>`).join(' · ')}</p></div></section>
  <h3>Modules</h3><div class="modules">
  <a class="module" href="#/chemin/${p.id}"><h4>Dimensionnement de cheminement</h4><p>Coupes de chemins de câbles à partir de la liste des câbles, folios PDF et DXF.</p>
  <span class="badge ${ch ? 'ok' : ''}">${ch ? `${ch.chemins.length} cheminement(s) enregistré(s)` : 'Non commencé'}</span></a>
  <div class="module off"><h4>Autres modules</h4><p>À venir.</p></div></div>`;
}

// ---------- Module : Dimensionnement de cheminement ----------
const BASE_DEFAULT = { type: 'Chemin de câbles tôle perforée', maxW: 600, maxH: 105, reserve: 30, sep: 'cloison', sepDist: 200, maxLayers: 2, gap: 2, tabMax: 3, tabSpacing: 200 };
let P, M, tab = 'base';
const persist = () => { P.modules.chemin = M; M.updated = new Date().toISOString(); save(); const s = $('#saved'); if (s) s.textContent = 'Enregistré ' + new Date().toLocaleTimeString('fr-FR'); };
const newChemin = i => ({ id: uid(), nom: `CH-${String(i + 1).padStart(2, '0')}`, type: M.base.type, rows: [{ type: 'U1000R2V (90°C)', section: '3G2,5', nb: 1, cat: 'CFO', d: '' }] });

function viewChemin(proj) {
  P = proj; M = P.modules.chemin || { base: { ...BASE_DEFAULT }, chemins: [] };
  if (!M.chemins.length) { M.chemins = [newChemin(0)]; }
  app().innerHTML = `<p><a href="#/projet/${P.id}">← ${esc(P.affaire)} – ${esc(P.intitule)}</a> <span id="saved" class="muted"></span></p>
  <h2>Dimensionnement de cheminement</h2>
  <nav class="tabs">${[['base', '1. Paramètres de base'], ['cables', '2. Câbles par cheminement'], ['res', '3. Coupes et exports']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="tab='${k}';drawTab()">${l}</button>`).join('')}</nav><div id="tab"></div>`;
  drawTab();
}
function drawTab() {
  document.querySelectorAll('.tabs button').forEach((b, i) => b.classList.toggle('on', ['base', 'cables', 'res'][i] === tab));
  ({ base: tabBase, cables: tabCables, res: tabRes })[tab]();
}
function setBase(k, v) { M.base[k] = typeof BASE_DEFAULT[k] === 'number' ? +v : v; persist(); if (k === 'sep') tabBase(); }
function tabBase() {
  const b = M.base, num = (k, l, h = '') => `<label>${l}<input type="number" value="${b[k]}" onchange="setBase('${k}',this.value)">${h ? `<small>${h}</small>` : ''}</label>`;
  $('#tab').innerHTML = `<div class="grid2"><section class="card"><h3>Nombre de cheminements à dimensionner</h3>
    <label>Nombre<input type="number" min="1" max="50" value="${M.chemins.length}" onchange="setCount(this.value)"></label>
    <table class="sheet"><tr><th>Nom</th><th>Type de cheminement</th></tr>${M.chemins.map((c, i) => `<tr><td><input value="${esc(c.nom)}" onchange="M.chemins[${i}].nom=this.value;persist()"></td><td><select onchange="M.chemins[${i}].type=this.value;persist()">${opt(Object.keys(CHEMIN_TYPES), c.type)}</select></td></tr>`).join('')}</table></section>
    <section class="card"><h3>Règles de base</h3>
    <label>Type de cheminement par défaut<select onchange="setBase('type',this.value)">${opt(Object.keys(CHEMIN_TYPES), b.type)}</select></label>
    <div class="grid2 tight">${num('maxW', 'Largeur maxi (mm)', 'Ø maxi pour un conduit')}${num('maxH', 'Hauteur de rive maxi (mm)')}
    ${num('reserve', 'Réserve (%)', 'Place libre conservée pour extensions')}${num('maxLayers', 'Nombre de couches maxi')}
    ${num('gap', 'Espacement entre câbles (mm)', 'Marge de manœuvre au tirage')}${num('tabMax', 'Nombre de tablettes / conduits maxi')}</div>
    <label>Séparation par type de signaux (CFO / CFA / Autre)<select onchange="setBase('sep',this.value)">${[['non', 'Non – câbles mélangés'], ['cloison', 'Oui – cloison séparatrice'], ['distance', 'Oui – distance minimale'], ['tablettes', 'Oui – tablettes distinctes']].map(([v, l]) => `<option value="${v}" ${b.sep === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${b.sep === 'distance' ? num('sepDist', 'Distance de séparation (mm)', 'Voir NF C 15-100 § 444 et NF EN 50174-2') : ''}
    ${num('tabSpacing', 'Entraxe vertical entre tablettes (mm)')}
    <button onclick="tab='cables';drawTab()">Suivant : saisir les câbles →</button></section></div>`;
}
function setCount(n) { n = Math.max(1, Math.min(50, +n || 1)); while (M.chemins.length < n) M.chemins.push(newChemin(M.chemins.length)); if (n < M.chemins.length && confirm(`Supprimer les ${M.chemins.length - n} dernier(s) cheminement(s) ?`)) M.chemins.length = n; persist(); tabBase(); }

let cur = 0;
function tabCables() {
  cur = Math.min(cur, M.chemins.length - 1);
  const c = M.chemins[cur];
  $('#tab').innerHTML = `<section class="card"><div class="row"><label>Cheminement<select onchange="cur=+this.value;tabCables()">${M.chemins.map((x, i) => `<option value="${i}" ${i === cur ? 'selected' : ''}>${esc(x.nom)} – ${esc(x.type)}</option>`).join('')}</select></label>
  <span class="muted">Ø ext. calculé automatiquement (estimation) : saisissez une valeur pour le remplacer.</span></div>
  <table class="sheet"><tr><th>N°</th><th>Type de câble</th><th>Section</th><th>Nombre</th><th>Type</th><th>Ø ext. (mm)</th><th></th></tr>
  ${c.rows.map((r, i) => `<tr><td>${i + 1}</td><td><select onchange="setRow(${i},'type',this.value)">${opt(Object.keys(CABLE_TYPES), r.type)}</select></td>
  <td><select onchange="setRow(${i},'section',this.value)">${opt(sectionsFor(r.type), r.section)}</select></td>
  <td><input type="number" min="0" value="${r.nb}" onchange="setRow(${i},'nb',this.value)"></td>
  <td><select onchange="setRow(${i},'cat',this.value)">${opt(CAT_ORDER, r.cat)}</select></td>
  <td><input type="number" step="0.1" value="${r.d}" placeholder="${estimateDiameter(r.type, r.section)}" onchange="setRow(${i},'d',this.value)"></td>
  <td><button class="ghost sm" title="Dupliquer" onclick="dupRow(${i})">⧉</button><button class="ghost sm danger" title="Supprimer" onclick="delRow(${i})">✕</button></td></tr>`).join('')}</table>
  <div class="row"><button class="ghost" onclick="addRow()">+ Ajouter un câble</button><button onclick="tab='res';drawTab()">Calculer les coupes →</button></div></section>`;
}
function setRow(i, k, v) { const r = M.chemins[cur].rows[i]; r[k] = v; if (k === 'type') { const s = sectionsFor(v); if (!s.includes(r.section)) r.section = s[0]; r.d = ''; } if (k === 'section') r.d = ''; persist(); tabCables(); }
function addRow() { const rs = M.chemins[cur].rows; rs.push({ ...(rs[rs.length - 1] || newChemin(0).rows[0]), d: '' }); persist(); tabCables(); }
function dupRow(i) { const rs = M.chemins[cur].rows; rs.splice(i + 1, 0, { ...rs[i] }); persist(); tabCables(); }
function delRow(i) { M.chemins[cur].rows.splice(i, 1); persist(); tabCables(); }

let results = [];
function tabRes() {
  results = M.chemins.map(c => ({ c, sol: dimension(c.rows, c.type, M.base) }));
  const ok = results.filter(r => !r.sol.error);
  $('#tab').innerHTML = `<section class="card"><div class="row"><button onclick="exportPDF()" ${ok.length ? '' : 'disabled'}>Exporter tous les folios (PDF)</button>
  <button class="ghost" onclick="exportAllDXF()" ${ok.length ? '' : 'disabled'}>Exporter tous les DXF</button></div></section>
  ${results.map((r, i) => `<section class="card"><div class="row between"><h3>${esc(r.c.nom)} – ${esc(r.c.type)}</h3>
  ${r.sol.error ? `<span class="badge ko">${r.sol.error}</span>` : `<span><span class="badge ok">${r.sol.label}</span> <button class="ghost sm" onclick="exportDXF(${i})">DXF</button> <button class="ghost sm" onclick="exportPDF(${i})">PDF</button></span>`}</div>
  ${r.sol.error ? '' : `<div class="folio">${folioSVG(P, r.c, r.sol, M.base, ok.indexOf(r) + 1, ok.length)}</div>`}</section>`).join('')}`;
}
function exportDXF(i) { const r = results[i]; download(`${safe(r.c.nom)}_${safe(r.sol.label)}.dxf`, toDXF(P, r.c, r.sol, M.base), 'application/dxf'); }
function exportAllDXF() { results.forEach((r, i) => !r.sol.error && setTimeout(() => exportDXF(i), i * 400)); }
async function exportPDF(only) {
  const { jsPDF } = window.jspdf, doc = new jsPDF({ orientation: 'l', unit: 'mm', format: 'a3' });
  const ok = results.filter(r => !r.sol.error), list = only === undefined ? ok : [results[only]];
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(host);
  for (let k = 0; k < list.length; k++) {
    const r = list[k]; host.innerHTML = folioSVG(P, r.c, r.sol, M.base, ok.indexOf(r) + 1, ok.length);
    if (k) doc.addPage('a3', 'l');
    await doc.svg(host.firstChild, { x: 0, y: 0, width: 420, height: 297 });
  }
  host.remove();
  doc.save(only === undefined ? `${safe(P.affaire)}_Coupes_cheminements.pdf` : `${safe(list[0].c.nom)}.pdf`);
}
route();
