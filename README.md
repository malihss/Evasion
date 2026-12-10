# ÉVASION V2 — version macOS sans Docker

Application de voyage avec Angular, C# / ASP.NET Core .NET 10, Entity Framework et PostgreSQL. Compatible avec les Mac Intel et Apple Silicon disposant d'une version de macOS compatible avec .NET 10.

## Lancer le site

1. Extraire le fichier ZIP.
2. Ouvrir le dossier EVASION dans le Finder.
3. Double-cliquer sur **Start-Evasion.command**.

Si macOS bloque l'ouverture du script, ouvrir le dossier EVASION dans VS Code, ouvrir **Terminal > New Terminal**, puis entrer :

```bash
bash start.sh
```

Au premier lancement, une connexion Internet est nécessaire. Le script récupère le runtime officiel ASP.NET Core 10 (s'il n'est pas déjà disponible) et PostgreSQL 17 en version native. Il initialise une base de données dédiée. Le frontend Angular et le backend C# sont déjà compilés. Aucun Docker, Homebrew, Node.js ou SDK .NET n'est nécessaire pour exécuter ce site.

Le site s'ouvre automatiquement dans le navigateur sur http://127.0.0.1:8080. Laisser le terminal ouvert. Appuyer sur Ctrl+C pour arrêter le serveur web et sa base de données. Relancer le même script pour continuer.

## Comptes

Créer un compte client via Sign in → Create an account.

Les identifiants des comptes de démonstration sont affichés dans le terminal après le démarrage :

- admin@evasion.example
- agency@evasion.example
- guide@evasion.example

Le mot de passe des trois comptes est généré localement et affiché au démarrage. Le lien **Portals** ouvre le sélecteur des quatre espaces. La connexion redirige automatiquement vers le portail correspondant au rôle du compte.

Les données locales et les paramètres de connexion sont conservés dans `~/Library/Application Support/Evasion`, même si le projet est fermé. PostgreSQL utilise le port local 55432. Si le port 8080 est déjà utilisé, exécuter `EVASION_PORT=8081 bash start.sh`, puis ouvrir http://127.0.0.1:8081.

En cas d'erreur, les journaux sont dans le sous-dossier `logs` du dossier de données. Le fichier application.log contient les messages du serveur C#.

## Nouveautés V2 — quatre portails distincts

- Client (/client) : réservations autonomes, itinéraire, budget, favoris, demandes aux professionnels.
- Agence (/agency) : création de forfaits, réservations, propositions de voyages et revenu.
- Guide (/guide) : publication des visites, réservations, demandes de clients et profil.
- Administration (/admin) : utilisateurs, validation des partenaires, réservations et modération.

Dans **Design your journey**, choisir l'un des trois modes : réservation manuelle, assistant de recommandations selon la destination, le budget et les préférences, ou demande personnalisée à un guide/une agence. Les propositions des professionnels sont accessibles dans My requests et transformables en réservations.

Le parcours comprend les vols aller-retour depuis Casablanca, la sélection des sièges sur les deux trajets, les bagages, les hôtels et chambres, les visites et les guides/forfaits. Le prix est recalculé côté C# et les disponibilités sont vérifiées dans PostgreSQL. Les offres, photos et prix sont illustratifs ; aucun fournisseur réel n'est connecté. L'assistant utilise un moteur de recommandation local, sans service IA externe.

Les données de la V1 sont conservées grâce à une mise à niveau additive de la base de données au démarrage.

## Modifier le projet dans VS Code

- `Evasion.Web` : composants Angular et TypeScript.
- `Wayfarer.Api` : contrôleurs et démarrage du backend C#.
- `Wayfarer.Application` : services métier.
- `Wayfarer.Domain` : entités.
- `Wayfarer.Infrastructure` : persistance et sécurité.
- `Wayfarer.Shared` : DTO.
- `Evasion.Tests` : tests unitaires C#.
- `app` : version compilée utilisée par le lanceur.

Pour recompiler après modification, installer le SDK .NET 10 et Node.js 24. Depuis le dossier EVASION :

```bash
cd Evasion.Web
npm ci
npm run build
cd ..
cp -R Evasion.Web/dist/evasion/browser/. Wayfarer.Api/wwwroot/
dotnet publish Wayfarer.Api/Wayfarer.Api.csproj -c Release -o app
bash start.sh
```

Tests unitaires : `dotnet test Evasion.Tests`. Tests navigateur et API : dans Evasion.Web, exécuter `npm ci`, `npx playwright install chromium` et `EVASION_URL=http://127.0.0.1:8080 npm run test:e2e` avec le serveur actif. Pour tester les espaces professionnels, fournir également le mot de passe local via Demo__Password. Utiliser une base de test : ces tests créent des utilisateurs et des réservations.

## Fonctionnalités et périmètre

Découverte de sept destinations, favoris, comptes, itinéraires, budget, réservation sandbox, compagnon de voyage, chat, avis et espaces clients, agences, guides et administration. Les réservations sont simulées. Aucun billet ni paiement réel, vérification documentaire d’identité ou remboursement bancaire n'est effectué. La carte utilise OpenStreetMap.

La version macOS conserve les sources et les fonctions de la version précédente. Le lanceur natif et le démarrage de l'API avec PostgreSQL ont été vérifiés en environnement Linux. Les binaires PostgreSQL macOS Intel et Apple Silicon ont été vérifiés dans leurs archives, sans exécution sur un Mac. Le premier démarrage sur un véritable Mac reste à confirmer.

## Mises à jour V2.1 — alignement sur les maquettes

Le frontend Angular a été complété d'après la maquette « Luxury Travel UI Showcase » (aucun changement côté C# / base de données ; les fichiers compilés `Wayfarer.Api/wwwroot` et `app/wwwroot` sont déjà mis à jour, `bash start.sh` suffit).

- **Accueil** : recherche destination + date + voyageurs, raccourcis (vols, hôtels, expériences, guides, compagnons), bandeau des quatre promesses, destinations populaires avec prix « From » (vol aller-retour le moins cher publié).
- **Fiche destination** : onglets Overview / Attractions / Hotels / Stories, carte OpenStreetMap intégrée, prix « From ».
- **Experts** (`/experts`, `/experts/:id`) : annuaire et profil public des guides et agences, avec leurs offres et bouton « Book a tour ».
- **Communauté** : recherche de compagnons par destination (cartes), résumé des avis (moyenne et répartition des notes), onglet ouvert via `?tab=`.
- **Profil client** (`/client`) : statistiques, menu, paramètres du profil (nom, style, budget, centres d'intérêt, photo).
- **Réservation** : choix du mode de paiement (démonstration : aucune donnée de carte n'est collectée, rien n'est débité).
- **Itinéraire** : boutons Share trip et Export PDF.
- **Agence / Guide** : tableau de bord (chiffres clés, graphiques revenus et réservations, prochains départs), calendrier de disponibilités, aperçu en direct d'une offre avant publication.
- **Admin** : tableau de bord avec graphiques, gestion des utilisateurs (recherche, filtre par rôle, export CSV, approbation), gestion des réservations par statut.

Non repris des maquettes, car cela demande des changements du backend : vols aller simple / multi-destinations, notes par destination, abonnés et « Following », courbe de croissance des utilisateurs, satisfaction client, durée d'un forfait, paiement réel.
Pour recompiler : voir la section « Modifier le projet » (`npm run build -- --output-hashing none`).

## Dépendances du lanceur

- Microsoft .NET : https://dot.net/v1/dotnet-install.sh
- PostgreSQL 17.12 via les archives natives du projet embedded-postgres (version d'empaquetage 17.12.0-beta.19), téléchargées après vérification SHA-512. https://github.com/leinelissen/embedded-postgres
- Crédits des photographies : Evasion.Web/public/photography.txt.
