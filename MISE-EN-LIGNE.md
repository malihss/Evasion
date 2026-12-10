# Mettre ÉVASION en ligne

Aujourd'hui le site tourne seulement sur ce Mac (`http://127.0.0.1:8080`). Ce guide liste ce qu'il faut pour l'ouvrir au public. Les étapes marquées **(toi)** demandent tes comptes, tes contrats ou ta signature : elles ne peuvent pas être faites à ta place.

## 1. E-mails (le plus simple, à faire en premier)

Sans compte d'envoi, chaque e-mail (bienvenue, mot de passe oublié, confirmations de réservation, réponse d'un pro) est enregistré dans :
`~/Library/Application Support/Evasion/outbox/` (fichiers `.eml`, ouvrables avec Mail).

Pour les envoyer pour de vrai :
1. **(toi)** Crée un compte d'envoi, par exemple Brevo (gratuit jusqu'à 300 e-mails par jour), et valide ton domaine d'envoi.
2. Crée le fichier `~/Library/Application Support/Evasion/smtp.env` avec ce contenu (une valeur par ligne, sans guillemets) :
   ```
   SMTP_HOST=smtp-relay.brevo.com
   SMTP_PORT=587
   SMTP_USER=ton-identifiant-smtp
   SMTP_PASSWORD=ta-cle-smtp
   SMTP_FROM=Évasion Voyages <contact@ton-domaine.ma>
   ```
3. Protège-le : `chmod 600 ~/Library/Application\ Support/Evasion/smtp.env`, puis relance `start.sh`.

## 2. Hébergement, nom de domaine et HTTPS

1. **(toi)** Achète un nom de domaine (par exemple `evasion-voyages.ma`).
2. **(toi)** Loue un serveur : un VPS Linux avec 2 Go de RAM suffit pour commencer (OVH, Hetzner, DigitalOcean…), plus une base PostgreSQL.
3. Sur le serveur, installe .NET 10 et PostgreSQL, puis copie le dossier `app/` (c'est ce que produit `dotnet publish`).
4. Mets un serveur web devant l'application pour le HTTPS automatique, par exemple Caddy avec 2 lignes :
   ```
   ton-domaine.ma {
       reverse_proxy 127.0.0.1:8080
   }
   ```
5. Variables à définir sur le serveur (mêmes noms que dans `start.sh`) :
   `ConnectionStrings__Default`, `Jwt__Key` (long secret aléatoire), `Duffel__AccessToken`, `LiteApi__ApiKey`, `Smtp__*`, `ASPNETCORE_URLS=http://127.0.0.1:8080`.
   Ne mets **pas** `Demo__Password` en production : il crée les comptes de démonstration.

## 3. Vrais paiements

Aujourd'hui le paiement est une démonstration : rien n'est débité.
1. **(toi)** Ouvre un compte chez un prestataire de paiement accessible à une société marocaine : CMI (le réseau des banques marocaines), ou un agrégateur comme PayZone ou YouCan Pay. Stripe n'accepte pas, à ce jour, les sociétés établies au Maroc : vérifie avant de choisir.
2. Il faudra ensuite brancher son API dans `Evasion.Web/src/payment.ts` (formulaire) et côté serveur (validation du paiement avant de confirmer la réservation). Le formulaire actuel est déjà prêt à être remplacé.

## 4. Clés de production des fournisseurs

- **Vols (Duffel)** **(toi)** : demande le passage en mode « live ». Duffel vérifie ton entreprise. Ensuite, mets la clé `duffel_live_…` dans `duffel-token` et active `Duffel__AllowLive=true`. Tant que ce réglage est absent, les réservations restent des démonstrations, même avec une clé réelle.
- **Hôtels (Nuitée / LiteAPI)** **(toi)** : demande une clé de production et remplace la clé `sand_…` dans `liteapi-key`.

## 5. Obligations légales

- **(toi)** Licence d'agence de voyages (loi n° 31-96), auprès du ministère du Tourisme.
- **(toi)** Déclaration des traitements de données personnelles à la CNDP (loi n° 09-08).
- Complète les 4 pages légales du site (`/legal/mentions-legales`, `/legal/conditions`, `/legal/confidentialite`, `/legal/cookies`). Elles sont dans `Evasion.Web/src/legal.ts`. Remplace tout ce qui est entre crochets et fais relire le texte par un juriste.

## 6. Avant l'ouverture

- Change le mot de passe des comptes `admin@`, `agency@` et `guide@evasion.example`, ou crée les vrais comptes de l'équipe et supprime ces comptes de démonstration.
- Supprime les offres et données de démonstration du catalogue si tu ne veux vendre que des prestations réelles.
- Fais une sauvegarde automatique quotidienne de la base PostgreSQL (`pg_dump`).
