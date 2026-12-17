// ---------- Stockage (navigateur) ----------
const DB_KEY = 'eia_db_v1';
const TOKEN_KEY = 'eia_github_token_v1';
const GITHUB_REPO = 'TheoISING76/Etudes-EIA';
const FEEDBACK_PATH = 'data/feedback.json';
const db = JSON.parse(localStorage.getItem(DB_KEY) || '{"users":{},"projects":[]}');
const saveLocal = () => { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { alert('Stockage du navigateur plein : exportez puis supprimez d\'anciens projets.'); } };
const $ = s => document.querySelector(s), app = () => $('#app');
let user = sessionStorage.getItem('eia_user');
let accountPath = null, remoteSha = null, remoteSaveTimer = null, remoteSaveQueue = Promise.resolve();
let syncMessage = '';
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const opt = (list, v) => list.map(x => `<option ${x == v ? 'selected' : ''}>${esc(x)}</option>`).join('');
const download = (name, data, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const safe = s => String(s).replace(/[\\/:*?"<>|]+/g, '_');

function setSyncMessage(message, error = false) {
  syncMessage = message;
  const status = $('#syncStatus');
  if (status) {
    status.textContent = message;
    status.className = error ? 'err' : 'muted';
  }
}
function save() {
  saveLocal();
  if (!user || !accountPath || !localStorage.getItem(TOKEN_KEY)) {
    setSyncMessage('Non synchronisé avec GitHub', true);
    return;
  }
  clearTimeout(remoteSaveTimer);
  setSyncMessage('Modifications en attente de synchronisation…');
  remoteSaveTimer = setTimeout(() => {
    const targetUser = user, targetPath = accountPath;
    const snapshot = JSON.stringify({ userHash: db.users[user]?.h, projects: db.projects.filter(p => p.owner === user) }, null, 2);
    remoteSaveQueue = remoteSaveQueue.catch(() => {}).then(async () => {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token || !targetPath || user !== targetUser || accountPath !== targetPath) throw new Error('La session a changé avant la synchronisation.');
      const response = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${targetPath}`, {
        method: 'PUT',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: `Synchronisation des projets EIA (${user})`,
          content: encodeBase64(snapshot),
          ...(remoteSha ? { sha: remoteSha } : {})
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || `Erreur GitHub ${response.status}`);
      if (user === targetUser && accountPath === targetPath) {
        remoteSha = result.content.sha;
        setSyncMessage('Synchronisé avec GitHub');
      }
    }).catch(error => {
      if (user === targetUser && accountPath === targetPath) {
        setSyncMessage(`Échec de synchronisation : ${error.message}`, true);
        console.error('Synchronisation GitHub impossible', error);
      }
    });
  }, 900);
}
function encodeBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
function decodeBase64(text) {
  const binary = atob(text.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(binary, c => c.charCodeAt(0)));
}
async function readRemoteAccount(path, token) {
  const response = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'X-GitHub-Api-Version': '2022-11-28'
    }
  });
  if (response.status === 404) { remoteSha = null; return null; }
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || `Erreur GitHub ${response.status}`);
  remoteSha = result.sha;
  return JSON.parse(decodeBase64(result.content));
}
async function accountFilePath(login) { return `data/accounts/${await hash(login)}.json`; }

// ---------- Commentaires partagés ----------
function feedbackApiUrl() {
  return `https://api.github.com/repos/${GITHUB_REPO}/contents/${FEEDBACK_PATH}`;
}
async function readFeedbackFile(token) {
  const response = await fetch(feedbackApiUrl(), {
    headers: {
      Accept: 'application/vnd.github+json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'X-GitHub-Api-Version': '2022-11-28'
    }
  });
  if (response.status === 404) return { comments: [], sha: null };
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || `Erreur GitHub ${response.status}`);
  const data = JSON.parse(decodeBase64(result.content));
  if (!Array.isArray(data.comments)) throw new Error('Le fichier des commentaires est invalide.');
  return { comments: data.comments, sha: result.sha };
}
function renderFeedback(comments) {
  const list = $('#feedbackList');
  if (!comments.length) {
    list.innerHTML = '<p class="muted">Aucun commentaire pour le moment.</p>';
    return;
  }
  list.innerHTML = [...comments].reverse().map(item => {
    if (!item || !['Amélioration', 'Bug', 'Autre'].includes(item.category) ||
        typeof item.comment !== 'string' || typeof item.page !== 'string' ||
        typeof item.createdAt !== 'string' || Number.isNaN(Date.parse(item.createdAt)) ||
        (item.author !== undefined && typeof item.author !== 'string') ||
        (item.response !== undefined && typeof item.response !== 'string')) {
      throw new Error('Un commentaire enregistré est invalide.');
    }
    const author = item.author?.trim() || 'Identifiant non renseigné';
    const response = item.response?.trim()
      ? `<div class="feedback-response"><strong>Réponse</strong><p>${esc(item.response)}</p></div>`
      : '';
    return `<article class="feedback-item"><strong>${esc(item.category)}</strong> · <small>${esc(author)} · ${esc(new Date(item.createdAt).toLocaleString('fr-FR'))} · ${esc(item.page)}</small><p>${esc(item.comment)}</p>${response}</article>`;
  }).join('');
}
async function loadFeedback() {
  const status = $('#feedbackStatus');
  status.textContent = 'Chargement des commentaires…';
  try {
    const { comments } = await readFeedbackFile(localStorage.getItem(TOKEN_KEY));
    renderFeedback(comments);
    status.textContent = '';
  } catch (error) {
    status.textContent = `Impossible de charger les commentaires : ${error.message}`;
    console.error('Lecture des commentaires impossible', error);
  }
}
function toggleFeedback() {
  const panel = $('#feedbackPanel');
  const open = panel.hidden;
  panel.hidden = !open;
  $('#feedbackToggle').setAttribute('aria-expanded', String(open));
  if (open) {
    loadFeedback();
    $('#feedbackText').focus();
  }
}
async function appendFeedback(comment, token) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { comments, sha } = await readFeedbackFile(token);
    if (!comments.some(item => item.id === comment.id)) comments.push(comment);
    const response = await fetch(feedbackApiUrl(), {
      method: 'PUT',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: 'Ajout d’un commentaire EIA',
        content: encodeBase64(JSON.stringify({ comments }, null, 2)),
        ...(sha ? { sha } : {})
      })
    });
    const result = await response.json();
    if (response.ok) return;
    if (![409, 422].includes(response.status) || attempt === 2) {
      throw new Error(result.message || `Erreur GitHub ${response.status}`);
    }
  }
  throw new Error('Le fichier a été modifié simultanément. Réessaie dans un instant.');
}
async function submitFeedback(event) {
  event.preventDefault();
  const status = $('#feedbackStatus'), button = $('#feedbackSubmit');
  const token = localStorage.getItem(TOKEN_KEY);
  const text = $('#feedbackText').value.trim();
  const category = $('#feedbackCategory').value;
  if (!user) {
    status.textContent = 'Connecte-toi à ton compte pour publier un commentaire identifié.';
    return;
  }
  if (!token) {
    status.textContent = 'Configure un jeton GitHub avec Contents en lecture/écriture pour publier un commentaire.';
    return;
  }
  if (!text || text.length > 2000 || !['Amélioration', 'Bug', 'Autre'].includes(category)) {
    status.textContent = 'Saisis un commentaire valide (2 000 caractères maximum).';
    return;
  }
  const comment = {
    id: uid(),
    author: user,
    category,
    comment: text,
    page: location.hash || '#/projets',
    createdAt: new Date().toISOString()
  };
  button.disabled = true;
  status.textContent = 'Envoi du commentaire…';
  try {
    await appendFeedback(comment, token);
    $('#feedbackText').value = '';
    await loadFeedback();
    status.textContent = 'Commentaire publié.';
  } catch (error) {
    status.textContent = `Échec de publication : ${error.message}`;
    console.error('Publication du commentaire impossible', error);
  } finally {
    button.disabled = false;
  }
}

// ---------- Navigation ----------
window.addEventListener('hashchange', route);
function route() {
  $('#who').innerHTML = user ? `👤 ${esc(user)} · <span id="syncStatus" class="${syncMessage.includes('Échec') || syncMessage.includes('Non synchronisé') ? 'err' : 'muted'}">${esc(syncMessage)}</span> · <a href="#" onclick="logout()">Changer d'utilisateur</a>` : '';
  if (!user) return viewLogin();
  const [, page, id] = location.hash.split('/');
  const proj = db.projects.find(p => p.id === id && p.owner === user);
  if (page === 'projet' && proj) return viewProject(proj);
  if (page === 'chemin' && proj) return viewChemin(proj);
  viewProjects();
}
function logout() {
  clearTimeout(remoteSaveTimer);
  sessionStorage.removeItem('eia_user');
  user = null; accountPath = null; remoteSha = null;
  location.hash = ''; route();
}

// ---------- Connexion ----------
function viewLogin() {
  app().innerHTML = `<section class="card narrow login-card"><h2>Connexion</h2>
  <p class="muted login-intro">Connecte-toi pour retrouver tes projets depuis tes appareils. Le stockage GitHub est public et ne protège pas les données confidentielles.</p>
  <label>Identifiant<input id="lg" autocomplete="username"></label>
  <label>Mot de passe<input id="pw" type="password" autocomplete="current-password"></label>
  <details class="token-settings"><summary>Configuration GitHub (à faire sur chaque appareil)</summary>
    <label>Jeton à accès fin<input id="ghToken" type="password" autocomplete="off" placeholder="Colle ton jeton GitHub ici"></label>
    <small class="login-help">Limite le jeton au dépôt TheoISING76/Etudes-EIA et à Contents : lecture et écriture. Il reste enregistré dans ce navigateur.</small>
  </details>
  <div class="login-actions"><button onclick="login(false)">Se connecter</button><button class="ghost" onclick="login(true)">Créer un compte</button></div>
  <p id="msg" class="err"></p></section>`;
}
async function login(create) {
  const l = $('#lg').value.trim(), password = $('#pw').value, h = await hash(password);
  const enteredToken = $('#ghToken').value.trim();
  const token = enteredToken || localStorage.getItem(TOKEN_KEY);
  if (!l) return $('#msg').textContent = 'Saisissez un identifiant.';
  if (!password) return $('#msg').textContent = 'Saisissez un mot de passe.';
  if (!token) {
    $('.token-settings').open = true;
    return $('#msg').textContent = 'Ajoute ton jeton GitHub pour continuer.';
  }
  if (enteredToken) localStorage.setItem(TOKEN_KEY, enteredToken);
  try {
    const path = await accountFilePath(l);
    const remote = await readRemoteAccount(path, token);
    if (create) {
      if (remote || db.users[l]) return $('#msg').textContent = 'Ce compte existe déjà. Connectez-vous pour récupérer ses projets.';
      db.users[l] = { h };
      db.projects = db.projects.filter(p => p.owner !== l);
      user = l; accountPath = path;
      saveLocal();
      setSyncMessage('Création du compte en cours…');
      save();
    } else if (remote) {
      if (typeof remote.userHash !== 'string') throw new Error('Le fichier du compte est invalide.');
      if (remote.userHash !== h) return $('#msg').textContent = 'Identifiant ou mot de passe incorrect.';
      if (!Array.isArray(remote.projects)) throw new Error('Le fichier du compte est invalide.');
      db.users[l] = { h };
      db.projects = db.projects.filter(p => p.owner !== l).concat(remote.projects.map(p => ({ ...p, owner: l })));
      saveLocal();
      user = l; accountPath = path;
      setSyncMessage('Synchronisé avec GitHub');
    } else if (db.users[l]?.h === h) {
      user = l; accountPath = path;
      setSyncMessage('Migration des données locales vers GitHub…');
      save();
    } else {
      return $('#msg').textContent = 'Identifiant ou mot de passe incorrect.';
    }
    sessionStorage.setItem('eia_user', l);
    location.hash = '#/projets'; route();
  } catch (error) {
    $('#msg').textContent = `Connexion à GitHub impossible : ${error.message}`;
  }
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
const makeRules = b => ({
  minW: 0, maxW: b.maxW, minH: 0, maxH: b.maxH,
  minReserve: b.reserve, maxReserve: b.reserve,
  minLayers: 1, maxLayers: b.maxLayers, minGap: b.gap, maxGap: b.gap,
  minTab: 1, maxTab: b.tabMax, minSepDist: b.sepDist, maxSepDist: b.sepDist,
  minTabSpacing: b.tabSpacing, maxTabSpacing: b.tabSpacing,
  sep: b.sep
});
const newChemin = i => ({ id: uid(), nom: `CH-${String(i + 1).padStart(2, '0')}`, type: M.base.type, mode: 'dimensionner', rules: makeRules(M.base), rows: [{ type: 'U1000R2V (90°C)', section: '3G2,5', nb: 1, cat: 'CFO', d: '' }] });

function viewChemin(proj) {
  P = proj; M = P.modules.chemin || { base: { ...BASE_DEFAULT }, chemins: [] };
  M.base ||= { ...BASE_DEFAULT };
  M.chemins ||= [];
  if (!M.chemins.length) { M.chemins = [newChemin(0)]; }
  M.chemins.forEach(c => {
    c.type ||= M.base.type;
    if (!c.rules) { c.mode = 'dimensionner'; c.rules = makeRules({ ...M.base, type: c.type }); }
    c.mode ||= 'dimensionner';
  });
  app().innerHTML = `<p><a href="#/projet/${P.id}">← ${esc(P.affaire)} – ${esc(P.intitule)}</a> <span id="saved" class="muted"></span></p>
  <h2>Dimensionnement de cheminement</h2>
  <nav class="tabs">${[['base', '1. Paramètres de base'], ['cables', '2. Câbles par cheminement'], ['res', '3. Coupes et exports']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="tab='${k}';drawTab()">${l}</button>`).join('')}</nav><div id="tab"></div>`;
  drawTab();
}
function drawTab() {
  document.querySelectorAll('.tabs button').forEach((b, i) => b.classList.toggle('on', ['base', 'cables', 'res'][i] === tab));
  ({ base: tabBase, cables: tabCables, res: tabRes })[tab]();
}
const RANGE_FIELDS = [
  ['W', 'Largeur / diamètre (mm)', 'minW', 'maxW'],
  ['H', 'Hauteur (mm)', 'minH', 'maxH'],
  ['Réserve (%)', 'Réserve', 'minReserve', 'maxReserve'],
  ['Couches', 'Nombre de couches maxi', 'minLayers', 'maxLayers'],
  ['Écart (mm)', 'Espacement entre câbles (mm)', 'minGap', 'maxGap'],
  ['Tablettes / conduits', 'Nombre de tablettes / conduits', 'minTab', 'maxTab'],
  ['Séparation (mm)', 'Distance de séparation (mm)', 'minSepDist', 'maxSepDist'],
  ['Entraxe (mm)', 'Entraxe vertical entre tablettes (mm)', 'minTabSpacing', 'maxTabSpacing']
];
function setMode(i, mode) {
  const c = M.chemins[i];
  if (mode === 'existant') RANGE_FIELDS.forEach(([, , min, max]) => { c.rules[min] = c.rules[max]; });
  c.mode = mode; persist(); tabBase();
}
function setRule(i, k, v, paired) {
  const c = M.chemins[i], value = +v;
  c.rules[k] = value;
  if (paired) c.rules[paired] = value;
  persist();
}
function setRuleChoice(i, k, v) { M.chemins[i].rules[k] = v; persist(); tabBase(); }
function tabBase() {
  cur = Math.min(cur, M.chemins.length - 1);
  const c = M.chemins[cur], rules = c.rules, existing = c.mode === 'existant';
  const num = (k, label, mate) => {
    const integer = ['minLayers', 'maxLayers', 'minTab', 'maxTab'].includes(k);
    return `<label>${label}<input type="number" min="0" step="${integer ? '1' : 'any'}" value="${rules[k]}" onchange="setRule(${cur},'${k}',this.value,${mate ? `'${mate}'` : 'null'})"></label>`;
  };
  const fields = RANGE_FIELDS.filter(([key]) => !(CHEMIN_TYPES[c.type].conduit && key === 'H')).map(([key, label, minKey, maxKey]) => {
    if (key === 'W' && CHEMIN_TYPES[c.type].conduit) label = 'Diamètre extérieur (mm)';
    if (existing) return num(minKey, label, maxKey);
    return `${num(minKey, `${label} – min.`, null)}${num(maxKey, `${label} – max.`, null)}`;
  }).join('');
  $('#tab').innerHTML = `<div class="grid2"><section class="card"><h3>Nombre de cheminements à dimensionner</h3>
    <label>Nombre<input type="number" min="1" max="50" value="${M.chemins.length}" onchange="setCount(this.value)"></label>
    <table class="sheet"><tr><th>Nom</th><th>Type</th><th>Mode</th></tr>${M.chemins.map((x, i) => `<tr><td><input value="${esc(x.nom)}" onchange="M.chemins[${i}].nom=this.value;persist()"></td><td><select onchange="M.chemins[${i}].type=this.value;persist();tabBase()">${opt(Object.keys(CHEMIN_TYPES), x.type)}</select></td><td><select onchange="setMode(${i},this.value)"><option value="existant" ${x.mode === 'existant' ? 'selected' : ''}>Existant</option><option value="dimensionner" ${x.mode !== 'existant' ? 'selected' : ''}>À dimensionner</option></select></td></tr>`).join('')}</table>
    <label>Caractéristiques à modifier<select onchange="cur=+this.value;tabBase()">${M.chemins.map((x, i) => `<option value="${i}" ${i === cur ? 'selected' : ''}>${esc(x.nom)} – ${esc(x.type)}</option>`).join('')}</select></label></section>
    <section class="card"><h3>${esc(c.nom)} – ${existing ? 'Caractéristiques fixes' : 'Plage de dimensionnement'}</h3>
    <p class="muted">${existing ? 'Le calcul vérifie cette dimension exacte; il ne choisit pas une taille supérieure.' : 'Le calcul recherche la plus petite solution dans les plages autorisées. La réserve, les espacements et la séparation utilisent leur minimum; le nombre de couches/tablettes est choisi dans sa plage.'}</p>
    <div class="grid2 tight">${fields}</div>
    <label>Séparation par type de signaux (CFO / CFA / Autre)<select onchange="setRuleChoice(${cur},'sep',this.value)">${[['non', 'Non – câbles mélangés'], ['cloison', 'Oui – cloison séparatrice'], ['distance', 'Oui – distance minimale'], ['tablettes', 'Oui – tablettes distinctes']].map(([v, l]) => `<option value="${v}" ${rules.sep === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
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
function pathParameters(c) {
  const r = c.rules;
  return {
    ...r,
    maxW: r.maxW, maxH: r.maxH, reserve: r.minReserve, maxLayers: r.maxLayers,
    gap: r.minGap, tabMax: r.maxTab, sepDist: r.minSepDist, tabSpacing: r.minTabSpacing
  };
}
function tabRes() {
  results = M.chemins.map(c => ({ c, sol: dimension(c.rows, c.type, pathParameters(c), c.mode) }));
  const ok = results.filter(r => !r.sol.error);
  $('#tab').innerHTML = `<section class="card"><div class="row"><button onclick="exportPDF()" ${ok.length ? '' : 'disabled'}>Exporter tous les folios (PDF)</button>
  <button class="ghost" onclick="exportAllDXF()" ${ok.length ? '' : 'disabled'}>Exporter tous les DXF</button></div></section>
  ${results.map((r, i) => `<section class="card"><div class="row between"><h3>${esc(r.c.nom)} – ${esc(r.c.type)} <small>(${r.c.mode === 'existant' ? 'existant' : 'à dimensionner'})</small></h3>
  ${r.sol.error ? `<span class="badge ko">${r.sol.error}</span>` : `<span><span class="badge ok">${r.sol.label}</span> <button class="ghost sm" onclick="exportDXF(${i})">DXF</button> <button class="ghost sm" onclick="exportPDF(${i})">PDF</button></span>`}</div>
  ${r.sol.error ? '' : `<div class="folio">${folioSVG(P, r.c, r.sol, r.sol.params, ok.indexOf(r) + 1, ok.length)}</div>`}</section>`).join('')}`;
}
function exportDXF(i) { const r = results[i]; download(`${safe(r.c.nom)}_${safe(r.sol.label)}.dxf`, toDXF(P, r.c, r.sol, r.sol.params), 'application/dxf'); }
function exportAllDXF() { results.forEach((r, i) => !r.sol.error && setTimeout(() => exportDXF(i), i * 400)); }
async function exportPDF(only) {
  const { jsPDF } = window.jspdf, doc = new jsPDF({ orientation: 'l', unit: 'mm', format: 'a3' });
  const ok = results.filter(r => !r.sol.error), list = only === undefined ? ok : [results[only]];
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(host);
  for (let k = 0; k < list.length; k++) {
    const r = list[k]; host.innerHTML = folioSVG(P, r.c, r.sol, r.sol.params, ok.indexOf(r) + 1, ok.length);
    if (k) doc.addPage('a3', 'l');
    await doc.svg(host.firstChild, { x: 0, y: 0, width: 420, height: 297 });
  }
  host.remove();
  doc.save(only === undefined ? `${safe(P.affaire)}_Coupes_cheminements.pdf` : `${safe(list[0].c.nom)}.pdf`);
}
async function restoreSession() {
  if (!user) return route();
  try {
    accountPath = await accountFilePath(user);
    const token = localStorage.getItem(TOKEN_KEY);
    const remote = await readRemoteAccount(accountPath, token);
    if (!remote || typeof remote.userHash !== 'string' || !Array.isArray(remote.projects)) throw new Error('Compte distant introuvable ou invalide.');
    if (db.users[user]?.h && db.users[user].h !== remote.userHash) throw new Error('Le compte distant ne correspond pas à cette session.');
    db.users[user] = { h: remote.userHash };
    db.projects = db.projects.filter(p => p.owner !== user).concat(remote.projects.map(p => ({ ...p, owner: user })));
    saveLocal();
    setSyncMessage(token ? 'Synchronisé avec GitHub' : 'Données chargées en lecture seule : jeton GitHub absent', !token);
  } catch (error) {
    setSyncMessage(`Échec de synchronisation : ${error.message}`, true);
    console.error('Restauration GitHub impossible', error);
  }
  route();
}
restoreSession();
