# CLAUDE.md – Projet « EIA Études »

Fichier de reprise pour Claude Code (VS Code). Langue de travail : **français**.

## Contexte
- Propriétaire : Théo, compte GitHub **TheoISING76** (vérifier `gh api user` / `git config` avant toute modification).
- Objectif : site web d'aide aux études EIA (électricité, instrumentation, automatisme), accessible à tous par URL.
- Hébergement : GitHub Pages, branche `main`, dossier racine → https://theoising76.github.io/Etudes-EIA/
- Modèle de présentation : https://fip-2026.github.io/Automatisation-FIP/accueil.html (accueil, choix d'outil, saisie à gauche, résultat à droite, impression PDF).
- **Règle : expliquer le mode opératoire et le faire valider par Théo AVANT toute modification.** Économiser les tokens (réponses courtes, pas de relance inutile).

## Choix techniques
- Site 100 % statique : HTML + CSS + JavaScript sans framework ni build. Ouvrir `index.html` directement suffit pour tester.
- Bibliothèques embarquées dans `vendor/` (pas de CDN) : jsPDF 2.5.2, svg2pdf.js 2.2.4 (MIT).
- Cache dans le `localStorage` du navigateur (clé `eia_db_v1`), jeton GitHub à accès fin dans `eia_github_token_v1`, export/import de projet en `.json`.
- Comptes et projets synchronisés dans `data/accounts/` du dépôt GitHub public via l'API Contents. Authentification volontairement simple (identifiant + empreinte SHA-256 du mot de passe), données publiques et non sécurisées. Jeton limité au dépôt, configuré par navigateur.

## Structure
| Fichier | Rôle |
|---|---|
| `index.html` | Page unique, charge les scripts dans l'ordre ci-dessous |
| `css/style.css` | Style (bleu, champs à saisir sur fond bleu clair) |
| `js/cables.js` | Catalogue des 12 types de câbles, sections, estimation du Ø extérieur, types de cheminements et tailles catalogue |
| `js/calc.js` | Dimensionnement : rangement en couches, compartiments CFO/CFA/Autre, choix de la plus petite solution, conduits (règle 1/3) |
| `js/draw.js` | Géométrie en mm → coupe SVG cotée, vue 3D cavalière, folio A3 avec cartouche, export DXF R12 |
| `js/app.js` | Interface : connexion, projets, retours d'assistance partagés, module en 3 onglets, exports PDF/DXF |

Navigation par hash : `#/projets`, `#/projet/<id>`, `#/chemin/<id>`.

## Modèle de données
- Projet : `affaire, intitule, client, phase, auteur, verif, approb, logo (dataURL PNG ≤400 px), owner, modules{}`.
- `modules.chemin` : `base` (type, maxW, maxH, reserve %, sep = non|cloison|distance|tablettes, sepDist, maxLayers, gap, tabMax, tabSpacing) et `chemins[]` (`nom, type, rows[]` avec `type, section, nb, cat, d`).
- Les `d` vides = Ø estimé par `estimateDiameter()`.
- `data/feedback.json` : `comments[]` partagés publiquement (`id, author, category, comment, page, createdAt`, `response` facultatif). La lecture est publique ; l'envoi exige une session applicative et utilise le jeton GitHub Contents du navigateur. Les réponses sont ajoutées manuellement au fichier.

## Module 1 : Dimensionnement de cheminement (fait)
1. Paramètres de base + nombre de cheminements (nom, type).
2. Tableau des câbles par cheminement (listes déroulantes type / section / CFO-CFA-Autre, nombre, Ø modifiable).
3. Résultats : solution retenue, folio A3 (coupe, 3D, liste câbles, synthèse, cartouche), export PDF (un ou tous) et DXF (un par cheminement, nommé d'après le cheminement).

## Reste à faire / idées
- Intégrer le **folio fourni par Théo** (pas encore reçu) à la place du cartouche standard.
- Remplacer les Ø estimés par une base fabricant si Théo la fournit.
- Option de stockage partagé entre postes (ex. Supabase) si besoin.
- Import de liste de câbles depuis Excel/CSV.
- Nouveaux modules à ajouter dans `viewProject()` (carte de module) + une vue dédiée.

## Tests
Pas de suite de tests. Vérification manuelle : ouvrir `index.html`, créer un compte, un projet, saisir des câbles, calculer, exporter PDF et DXF ; tester aussi l'ouverture du panneau Assistance, la lecture et l'envoi d'un commentaire. La console du navigateur ne doit afficher aucune erreur.

## Git
- Messages de commit en français. Pousser sur `main` publie le site (GitHub Pages).
