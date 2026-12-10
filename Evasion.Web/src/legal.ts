import {Component,inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {map} from 'rxjs';

/**
 * Legal pages (templates). Text in [brackets] must be completed with the agency's real details,
 * and the whole text reviewed by a lawyer before the site sells to the public.
 */
const PAGES:Record<string,{title:string;html:string}>={
 'mentions-legales':{title:'Mentions légales',html:`
<h2>Éditeur du site</h2><p>[Raison sociale], [forme juridique] au capital de [montant] MAD<br>Siège social : [adresse complète]<br>RC : [numéro] · ICE : [numéro] · IF : [numéro]<br>Licence d’agence de voyages n° [numéro] délivrée par [autorité]<br>Téléphone : [numéro] · E-mail : [adresse de contact]</p>
<h2>Directeur de la publication</h2><p>[Nom et fonction]</p>
<h2>Hébergement</h2><p>[Nom de l’hébergeur], [adresse], [site web]</p>
<h2>Propriété intellectuelle</h2><p>Les textes, logos et éléments graphiques du site appartiennent à [Raison sociale]. Les photos de destinations proviennent de Wikipédia / Wikimedia Commons et restent soumises à leur propre licence (voir les crédits photo). Les données de carte proviennent d’OpenStreetMap (© contributeurs OpenStreetMap).</p>
<h2>Prestataires</h2><p>Les tarifs aériens proviennent de Duffel et les tarifs hôteliers de Nuitée (LiteAPI).</p>`},
 'conditions':{title:'Conditions générales de vente',html:`
<h2>1. Objet</h2><p>Les présentes conditions régissent la vente de prestations de voyage (billets d’avion, hébergements, activités, forfaits et voyages sur mesure) par [Raison sociale], agence de voyages titulaire de la licence n° [numéro], via le site Évasion.</p>
<h2>2. Réservation</h2><p>La réservation est ferme après validation du paiement et l’envoi d’une confirmation, visible dans « Mes réservations ». Le voyageur vérifie l’exactitude des noms (identiques au passeport), dates et informations saisies.</p>
<h2>3. Prix</h2><p>Les prix sont indiqués en euros (EUR), taxes comprises sauf mention contraire. Les tarifs aériens et hôteliers proviennent des fournisseurs en temps réel et ne sont garantis qu’au moment de la confirmation.</p>
<h2>4. Paiement</h2><p>Le paiement s’effectue par carte bancaire ou par les moyens proposés lors du paiement, via un prestataire sécurisé. Les données de carte ne sont jamais conservées par l’agence.</p>
<h2>5. Annulation et modification</h2><p>Les conditions d’annulation dépendent de chaque prestation (tarif remboursable ou non, délais de l’hôtel ou de la compagnie) et sont affichées avant le paiement. [Préciser les frais de service de l’agence.]</p>
<h2>6. Formalités</h2><p>Le voyageur est responsable de ses documents de voyage (passeport, visa, santé). L’agence informe sur les formalités connues mais ne peut être tenue responsable d’un refus d’embarquement lié à des documents manquants.</p>
<h2>7. Responsabilité</h2><p>L’agence agit conformément à la loi n° 31-96 portant statut des agences de voyages et à la loi n° 31-08 édictant des mesures de protection du consommateur. [À compléter et faire valider par un juriste.]</p>
<h2>8. Réclamations</h2><p>Toute réclamation est à adresser à [adresse e-mail] dans un délai de [durée] après le retour.</p>
<h2>9. Droit applicable</h2><p>Les présentes conditions sont soumises au droit marocain. [Tribunal compétent à préciser.]</p>`},
 'confidentialite':{title:'Politique de confidentialité',html:`
<h2>Responsable du traitement</h2><p>[Raison sociale], [adresse]. Contact : [adresse e-mail].</p>
<h2>Données collectées</h2><p>Compte : nom, e-mail, mot de passe (chiffré). Réservations : noms des voyageurs, date de naissance, genre, téléphone et e-mail (exigés par les compagnies et les hôtels). Profil : préférences de voyage et photo, si vous les ajoutez. Contenus publiés : récits, demandes de compagnons, avis.</p>
<h2>Finalités</h2><p>Gérer votre compte, réserver et suivre vos voyages, répondre à vos demandes sur mesure, vous envoyer les e-mails liés à vos réservations, assurer la sécurité du site et la modération de la communauté.</p>
<h2>Destinataires</h2><p>L’équipe de l’agence et les guides chargés de votre voyage ; les fournisseurs nécessaires à la réservation (compagnies aériennes via Duffel, hôtels via Nuitée) ; notre prestataire d’e-mails. Nous ne vendons jamais vos données.</p>
<h2>Durée de conservation</h2><p>[Durées à préciser : par exemple, la durée du compte puis [x] ans pour les obligations comptables.]</p>
<h2>Vos droits</h2><p>Conformément à la loi n° 09-08 relative à la protection des personnes physiques à l’égard du traitement des données à caractère personnel, vous disposez d’un droit d’accès, de rectification et d’opposition, à exercer auprès de [adresse e-mail]. Ce traitement a fait l’objet d’une [déclaration / autorisation] auprès de la CNDP sous le n° [numéro].</p>`},
 'cookies':{title:'Cookies',html:`
<h2>Ce que nous utilisons</h2><p>Le site n’utilise <b>aucun cookie publicitaire ni de mesure d’audience</b>.</p>
<ul><li><b>ev_refresh</b> : cookie de session, strictement nécessaire pour rester connecté (14 jours, non lisible par les scripts).</li><li><b>ev-lang</b> (stockage local du navigateur) : mémorise la langue choisie (français ou anglais).</li></ul>
<h2>Services tiers</h2><p>Les cartes (OpenStreetMap) et les photos (Wikimedia) sont chargées depuis leurs serveurs, qui peuvent recevoir votre adresse IP comme pour toute page web.</p>
<p>Comme ces éléments sont strictement nécessaires au fonctionnement du site, aucun bandeau de consentement n’est requis. Si des outils de mesure ou de publicité sont ajoutés plus tard, un consentement devra être demandé.</p>`},
};

@Component({standalone:true,imports:[RouterLink],template:`
<main class="wrap narrow legal" translate="no">
 @if(page();as p){<p class="overline">Informations légales</p><h1>{{p.title}}</h1>
 <p class="legal-draft">Modèle à compléter : remplacez les passages entre crochets par les informations de l’agence et faites valider ce texte par un juriste avant l’ouverture au public.</p>
 <div [innerHTML]="p.html"></div>}
 @else{<h1>Page introuvable</h1>}
 <nav class="legal-nav">@for(k of keys;track k){<a [routerLink]="['/legal',k]">{{pages[k].title}}</a>}</nav>
</main>`})
export class LegalPage{
 pages=PAGES;keys=Object.keys(PAGES);
 page=toSignal(inject(ActivatedRoute).paramMap.pipe(map(m=>PAGES[m.get('page')||'']??null)),{initialValue:null});
}
