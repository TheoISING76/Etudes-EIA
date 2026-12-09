# EIA Études – Outils

Site web statique (HTML/CSS/JavaScript, sans serveur) d'aide aux études EIA, hébergé sur GitHub Pages.

## Fonctionnement
- **Connexion** : identifiant et mot de passe locaux (non sécurisés) pour retrouver ses projets.
- **Projet** : N° d'affaire, intitulé, client, phase, auteur, vérificateur, approbateur, logo client.
- **Module Dimensionnement de cheminement** :
  1. Paramètres de base : nombre et type de cheminements, tailles maxi, réserve, séparation CFO/CFA, couches maxi, espacement.
  2. Tableau des câbles par cheminement (type, section, nombre, CFO/CFA/Autre) ; diamètre extérieur estimé automatiquement, modifiable.
  3. Choix automatique de la plus petite solution conforme, coupe cotée, vue 3D, folio A3, export PDF et DXF.

## Données
Les données sont stockées dans le navigateur (localStorage). Utiliser « Exporter » pour sauvegarder un projet en `.json` et « Importer » pour le reprendre sur un autre poste.

## Avertissement
Les diamètres extérieurs sont estimés et doivent être confirmés avec la documentation fabricant. Les résultats doivent être vérifiés par un ingénieur qualifié.

## Structure
- `index.html`, `css/style.css`
- `js/cables.js` catalogue câbles et chemins, `js/calc.js` dimensionnement, `js/draw.js` coupes, 3D, folio, DXF, `js/app.js` interface
- `vendor/` jsPDF 2.5.2 et svg2pdf.js 2.2.4 (licence MIT)
