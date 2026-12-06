# Mon Budget — Suivi de budget personnel (PWA iPhone & Apple Pay)

Application web mobile (**PWA**) pensée pour **iPhone**, installable depuis Safari (« Sur l'écran d'accueil »), avec ajout automatique des paiements **Apple Pay** via l'app **Raccourcis** d'iOS.

## Fonctionnalités

- **Tableau de bord mensuel** : Solde total, Revenus du mois, Dépenses du mois, Reste du mois et navigation entre les mois.
- **Section « À compléter »** : les paiements Apple Pay arrivent automatiquement avec montant et commerçant pré-remplis, prêts à être confirmés en 1 tap ou complétés avec un titre et une catégorie.
- **Ajout manuel rapide** : dépense ou revenu, montant, titre, catégorie tactile, date.
- **Graphique des dépenses par catégorie** : anneau SVG interactif et barres de progression.
- **Liste des transactions** : filtrable, modifiable et supprimable.
- **Hors ligne (lecture) & synchronisation** : le Service Worker met en cache l'interface et IndexedDB conserve vos opérations localement ; l'application se resynchronise automatiquement au retour du réseau.
- **Export CSV** : export du mois affiché ou de tout l'historique (encodage UTF-8 avec BOM, prêt pour Excel et Apple Numbers).
- **Mode sombre automatique** : s'adapte automatiquement aux réglages d'iOS.

---

## 1. Configuration de la base Supabase (gratuit)

1. Créez un compte sur [supabase.com](https://supabase.com) puis un nouveau projet (**New Project**).
2. Dans le menu de gauche, ouvrez **SQL Editor** > **New query**.
3. Copiez-collez tout le contenu du fichier [`supabase/schema.sql`](./supabase/schema.sql) et cliquez sur **Run**.
4. Récupérez vos clés dans **Project Settings** > **API** :
   - **Project URL** → `SUPABASE_URL`
   - **service_role** (clé secrète serveur, ne jamais l'exposer côté client) → `SUPABASE_SERVICE_ROLE_KEY`

---

## 2. Variables d'environnement

Copiez `.env.example` vers `.env.local` pour le développement local, ou configurez ces variables dans Vercel :

| Variable | Description |
| :--- | :--- |
| `SUPABASE_URL` | URL de votre projet Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé `service_role` Supabase |
| `APP_PASSWORD` | Votre mot de passe personnel pour déverrouiller l'application |
| `SESSION_SECRET` | Chaîne aléatoire longue (min. 32 caractères) pour signer le cookie de session |
| `API_SECRET_TOKEN` | Token secret personnel pour protéger `POST /api/transactions` (Apple Pay) |

Pour générer des secrets robustes dans un terminal :
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 3. Déploiement sur Vercel (gratuit)

1. Poussez le code sur votre dépôt GitHub (`https://github.com/ilray03/FinancialTracker.git`) :
   ```bash
   git add .
   git commit -m "Initial commit: Mon Budget PWA"
   git push -u origin main
   ```
2. Connectez-vous sur [vercel.com](https://vercel.com) avec GitHub et cliquez sur **Add New... > Project**.
3. Sélectionnez le dépôt **FinancialTracker**.
4. Dans **Environment Variables**, ajoutez les 5 variables (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_PASSWORD`, `SESSION_SECRET`, `API_SECRET_TOKEN`).
5. Cliquez sur **Deploy**. Votre URL sera du type `https://financial-tracker-xxx.vercel.app`.

---

## 4. Installer la PWA sur iPhone

1. Ouvrez **Safari** sur votre iPhone et allez sur votre URL Vercel.
2. Connectez-vous avec votre `APP_PASSWORD`.
3. Appuyez sur le bouton **Partager** (icône carré avec flèche vers le haut).
4. Faites défiler et appuyez sur **Sur l'écran d'accueil** (`Add to Home Screen`), puis **Ajouter**.
5. Lancez l'app depuis votre écran d'accueil : elle s'ouvre en plein écran (`standalone`), sans barre Safari, avec votre session mémorisée.

---

## 5. Tutoriel Raccourcis iOS (Ajout automatique Apple Pay)

Chaque fois que vous payez avec Apple Pay (Wallet), votre iPhone peut envoyer automatiquement la transaction vers `POST /api/transactions`.

1. Ouvrez l'app **Raccourcis** (*Shortcuts*) sur votre iPhone.
2. Allez dans l'onglet **Automatisation** (en bas au centre) et appuyez sur **`+`** en haut à droite.
3. Choisissez **Transaction** (icône Cartes / Wallet).
4. Configurez le déclencheur :
   - **Cartes** : sélectionnez votre/vos carte(s) Apple Pay.
   - **Commerçants** : laissez « N'importe quel commerçant ».
   - Sélectionnez **Exécuter immédiatement** (et désactivez « M'avertir lors de l'exécution » si vous souhaitez une exécution silencieuse).
   - Appuyez sur **Suivant**.
5. Choisissez **Nouvelle automatisation vide**.
6. Ajoutez l'action **Obtenir le contenu de l'URL** (*Get Contents of URL*) :
   - **URL** : `https://VOTRE-DOMAINE.vercel.app/api/transactions`
   - Développez la flèche `>` pour afficher les options :
     - **Méthode** : `POST`
     - **En-têtes** (*Headers*) : ajoutez 2 en-têtes :
       - `Authorization` : `Bearer VOTRE_API_SECRET_TOKEN`
       - `Content-Type` : `application/json`
     - **Corps de la requête** (*Request Body*) : `JSON`
       - Ajoutez 3 champs texte :
         - `montant` (Texte) → sélectionnez la variable magique **Entrée du raccourci** puis touchez-la et choisissez **Montant**
         - `commercant` (Texte) → sélectionnez **Entrée du raccourci** > **Commerçant** (ou **Nom**)
         - `date` (Texte) → sélectionnez **Date actuelle** (format ISO 8601) — *optionnel : si omis, le serveur utilise la date de réception.*
7. Appuyez sur **OK**.

Dès votre prochain paiement Apple Pay, la dépense apparaîtra dans la section **« À compléter »** de l'application !

### Tester l'endpoint manuellement (curl)

```bash
curl -X POST https://VOTRE-DOMAINE.vercel.app/api/transactions \
  -H "Authorization: Bearer VOTRE_API_SECRET_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"montant":"12,50 €","commercant":"Boulangerie Paul"}'
```

---

## Développement local

```bash
npm install
npm run dev
```

Tests unitaires et build :

```bash
npm test
npm run lint
npm run build
```
