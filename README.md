# EIA Études – Outils

Site web statique (HTML/CSS/JavaScript, sans serveur) d'aide aux études EIA, hébergé sur GitHub Pages.

## Fonctionnement
- **Connexion** : identifiant et mot de passe locaux (non sécurisés) pour retrouver ses projets.
- **Projet** : N° d'affaire, intitulé, client, phase, auteur, vérificateur, approbateur, logo client.
- **Module Dimensionnement de cheminement** :
  1. Paramètres de base : nombre et type de cheminements, tailles maxi, réserve, séparation CFO/CFA, couches maxi, espacement.
  2. Tableau des câbles par cheminement (type, section, nombre, CFO/CFA/Autre) ; diamètre extérieur estimé automatiquement, modifiable.
  3. Choix automatique de la plus petite solution conforme, coupe cotée, vue 3D, folio A3, export PDF et DXF.
- **Assistance** : bouton fixe en bas à droite pour publier une amélioration, un bug ou un autre commentaire et consulter les retours communs. La publication nécessite une connexion ; l’identifiant du compte, le commentaire, la page et la date sont publics dans `data/feedback.json`. Le jeton GitHub configuré dans le navigateur doit avoir **Contents : lecture et écriture**.

## Données
Les comptes et projets sont stockés sous forme de fichiers JSON publics dans `data/accounts/` du dépôt GitHub. À la première connexion sur chaque navigateur, saisir un jeton GitHub à accès fin limité à ce dépôt, avec les permissions **Contents : lecture et écriture**. Le jeton est conservé dans le `localStorage` de ce navigateur et n'est pas envoyé dans les fichiers du dépôt.

Les retours d'assistance sont mutualisés dans `data/feedback.json` et visibles par tous les visiteurs. Pour répondre à un commentaire, modifier son objet dans ce fichier et ajouter un champ texte `"response": "..."` ; la réponse apparaîtra dans le panneau après publication sur GitHub Pages. Ne pas y saisir d'information confidentielle ou personnelle.

Les données et les empreintes SHA-256 des mots de passe sont publiques : cette connexion n'est pas sécurisée et ne doit pas servir à protéger des informations confidentielles. Une synchronisation récupère les données au login ou au rechargement de la page ; les modifications sont envoyées automatiquement avec un court délai. Les modifications simultanées depuis plusieurs machines peuvent entrer en conflit. L'export/import `.json` reste disponible.

## Avertissement
Les diamètres extérieurs sont estimés et doivent être confirmés avec la documentation fabricant. Les résultats doivent être vérifiés par un ingénieur qualifié.

## Structure
- `index.html`, `css/style.css`
- `js/cables.js` catalogue câbles et chemins, `js/calc.js` dimensionnement, `js/draw.js` coupes, 3D, folio, DXF, `js/app.js` interface
- `vendor/` jsPDF 2.5.2 et svg2pdf.js 2.2.4 (licence MIT)
