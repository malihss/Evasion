import {FR} from './i18n-fr';

/**
 * Interface language. French is the default; English is kept as the source language.
 * Translation is applied to the rendered page (text, placeholders, titles), so templates stay in English.
 */
export type Lang='fr'|'en';
export const LANG:Lang=(()=>{try{return localStorage.getItem('ev-lang')==='en'?'en':'fr';}catch{return 'fr';}})();
/** Locale for numbers, prices and dates. */
export const LOC=LANG==='fr'?'fr-FR':'en-US';
export function setLang(l:Lang){try{localStorage.setItem('ev-lang',l);}catch{/* private mode */}location.reload();}

const M=(re:string,fr:string):[RegExp,string]=>[new RegExp('^'+re+'$'),fr];
/** Texts built from data: "{}" parts are kept as they are. */
const PATTERNS:[RegExp,string][]=[
 M('Member since (.+)','Membre depuis $1'),M('Total for (\\d+)','Total pour $1'),M('Posts by (.+)','Publications de $1'),M('Request sent to (.+)\\.','Demande envoyée à $1.'),M('(\\d+) places','$1 lieux'),M('Stay · (.+)','Séjour · $1'),M('Hotel · (\\d+) nights','Hôtel · $1 nuits'),M('(.+) wants to join your trip','$1 souhaite rejoindre votre voyage'),M('Request sent\\. You can chat once (.+) accepts\\.','Demande envoyée. Vous pourrez discuter dès que $1 acceptera.'),M('(.+) is blocked\\.','$1 est bloqué.'),M('Flight back to (.+)','Vol retour vers $1'),M('Land in (.+) and transfer to your hotel','Arrivée à $1 et transfert à l’hôtel'),M('Check in at (.+)','Arrivée à l’hôtel $1'),M('First walk: (.+)','Première balade : $1'),M('Coffee at (.+)','Café chez $1'),M('Breakfast at (.+)','Petit-déjeuner chez $1'),M('By (.+)','Par $1'),M('Nothing for “(.+)” yet\\. ','Rien pour « $1 » pour l’instant. '),M('From (.+) · (\\d+) nights · (.+)','Depuis $1 · $2 nuits · $3'),M('([\\d.]+) km from centre','$1 km du centre'),M('Chosen for its (.+)\\.','Choisi pour $1.'),
 M('Around (.+)','Autour de $1'),M('Attractions in (.+)','Attractions à $1'),M('Discover (.+)','Découvrir $1'),M('Get to know (.+)','Découvrez $1'),
 M('Go to (.+)','Aller à $1'),M('Hotels in (.+)','Hôtels à $1'),M('Day (\\d+)','Jour $1'),M('From (.+)','À partir de $1'),M('Total (.+)','Total $1'),
 M('Total · (.+)','Total · $1'),M('Booked (.+)','Réservé le $1'),M('Booked · (.+)','Réservé · $1'),M('Activity · (.+)','Activité · $1'),M('Flight · (.+)','Vol · $1'),
 M('Hotel · (.+)','Hôtel · $1'),M('Outbound · (.+)','Aller · $1'),M('Return · (.+)','Retour · $1'),M('Traveler (\\d+)','Voyageur $1'),M('Upcoming (.+)','$1 à venir'),
 M('Your trip to (.+)','Votre voyage à $1'),M('Building your trip to (.+)','Préparation de votre voyage à $1'),M('Ask a guide for (.+)','Demander un guide pour $1'),
 M('Book this trip · (.+)','Réserver ce voyage · $1'),M('Estimated total: (.+)','Total estimé : $1'),M('Proposal total: (.+)','Total de la proposition : $1'),
 M('Remaining budget: (.+)','Budget restant : $1'),M('Languages: (.+)','Langues : $1'),M('Show more destinations \\((.+)\\)','Voir plus de destinations ($1)'),
 M('Show more flights \\((.+)\\)','Voir plus de vols ($1)'),M('Show more hotels \\((.+)\\)','Voir plus d’hôtels ($1)'),M('Places matching “(.+)”','Lieux correspondant à « $1 »'),
 M('No place in the world matches “(.+)”\\.?','Aucun lieu ne correspond à « $1 ».'),M('No one has shared a story about (.+) yet\\.','Personne n’a encore partagé de récit sur $1.'),
 M('No flight needed or found to (.+)','Aucun vol nécessaire ou trouvé vers $1'),M('Sign in as (.+)','Se connecter en tant que $1'),M('Apply as (.+)','Postuler comme $1'),
 M('Welcome back, (.+)','Bon retour, $1'),M('Welcome, (.+)','Bienvenue, $1'),M('(\\d+) nights in (.+)','$1 nuits à $2'),M('(\\d+) nights','$1 nuits'),M('(\\d+) nights · (.+)','$1 nuits · $2'),
 M('(\\d+) night\\(s\\) · (.+)','$1 nuit(s) · $2'),M('(\\d+) traveler\\(s\\)','$1 voyageur(s)'),M('(\\d+) traveler\\(s\\) · (.+)','$1 voyageur(s) · $2'),M('(\\d+) travelers?','$1 voyageur(s)'),
 M('(\\d+) adults?','$1 adulte(s)'),M('(\\d+) rooms?','$1 chambre(s)'),M('(\\d+) room\\(s\\)','$1 chambre(s)'),M('(\\d+) activit(y|ies)','$1 activité(s)'),
 M('(\\d+) sights nearby','$1 lieux à voir à proximité'),M('(\\d+) options','$1 options'),M('(\\d+) flights? found','$1 vol(s) trouvé(s)'),M('(\\d+) hotels? found','$1 hôtel(s) trouvé(s)'),
 M('(\\d+) upcoming','$1 à venir'),M('(\\d+) in catalog','$1 au catalogue'),M('(\\d+) reserved item\\(s\\)','$1 élément(s) réservé(s)'),
 M('(\\d+) guide application\\(s\\) pending','$1 candidature(s) de guide en attente'),M('(.+) per day on site','$1 par jour sur place'),M('≈ (.+) / day','≈ $1 / jour'),
 M('(.+) traveler\\(s\\) · (.+) nights · (.+)','$1 voyageur(s) · $2 nuits · $3'),M('Direct','Direct'),M('(\\d+) stops?','$1 escale(s)'),
 M('(.+) · (\\d+) traveler\\(s\\) · (.+)','$1 · $2 voyageur(s) · $3'),M('By (.+)','Par $1'),M('by (.+)','par $1'),M('Pay (.+)','Payer $1'),M('Continue with (.+)','Continuer avec $1'),
 M('· ≈ (.+) / day','· ≈ $1 / jour'),M('(.+) per traveler','$1 par voyageur'),M('(\\d+) destinations to explore','$1 destinations à explorer'),M('(\\d+) capacity','$1 places'),M('(\\d+) guest\\(s\\)','$1 personne(s)'),
 M('Verified booking · (.+)','Réservation vérifiée · $1'),M('(\\d+) reviews?','$1 avis'),
 M('(.+) under your budget','$1 sous votre budget'),M('(.+) over your budget','$1 au-dessus de votre budget'),M('Step (\\d+) · (.+)','Étape $1 · $2'),
];
const SKIP=new Set(['SCRIPT','STYLE','CODE','PRE','TEXTAREA','NOSCRIPT']);
const ATTRS=['placeholder','title','aria-label'];

function tr(s:string):string|null{
 const k=s.replace(/\s+/g,' ').trim();if(!k||!/[A-Za-z]/.test(k))return null;
 const f=FR[k];if(f!==undefined)return f;
 for(const [re,out] of PATTERNS){if(re.test(k))return fill(k,re,out);}
 // Compound labels such as "Lisbon · Classic city room": translate each part.
 for(const sep of [' · ',', ']){if(!k.includes(sep))continue;let hit=false;const parts=k.split(sep).map(x=>{const t=x&&(FR[x]??pat(x));if(t){hit=true;return t;}return x;});if(hit)return parts.join(sep);}
 return null;}
function pat(k:string){for(const [re,out] of PATTERNS)if(re.test(k))return fill(k,re,out);return undefined;}
/** Applies a pattern; captured parts are translated too when the dictionary knows them (place names, styles…). */
function fill(k:string,re:RegExp,out:string){const g=re.exec(k)!;return out.replace(/\$(\d)/g,(_,i)=>{const v=g[+i]??'';return FR[v]??v;});}
function text(n:Text){const v=n.nodeValue||'';const t=tr(v);if(t===null)return;
 const o=n.parentElement;if(o?.tagName==='OPTION'&&!o.hasAttribute('value'))o.setAttribute('value',v.trim());const lead=/^\s*/.exec(v)![0],tail=/\s*$/.exec(v)![0];const nv=lead+t+tail;if(nv!==v)n.nodeValue=nv;}
function attrs(e:Element){for(const a of ATTRS){const v=e.getAttribute(a);if(v){const t=tr(v);if(t!==null&&t!==v)e.setAttribute(a,t);}}}
function walk(root:Node){
 if(root.nodeType===3){const p=root.parentElement;if(p&&!SKIP.has(p.tagName)&&!p.closest('[translate=no]'))text(root as Text);return;}
 if(root.nodeType!==1)return;const el=root as Element;if(SKIP.has(el.tagName)||el.closest('[translate=no]'))return;attrs(el);
 const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);let n:Node|null=w.nextNode();
 while(n){if(n.nodeType===1){const x=n as Element;if(SKIP.has(x.tagName)||x.getAttribute('translate')==='no'){n=nextOutside(w,x);continue;}attrs(x);}else text(n as Text);n=w.nextNode();}}
function nextOutside(w:TreeWalker,x:Element){let n:Node|null=x;while(n){if(n.nextSibling){w.currentNode=n.nextSibling;return n.nextSibling;}n=n.parentNode;if(n===w.root)return null;}return null;}

/** Starts translating the page (no-op in English). */
export function startTranslation(){
 document.documentElement.lang=LANG;if(LANG==='en')return;
 const titleFix=()=>{const t=tr(document.title);if(t&&t!==document.title)document.title=t;};
 walk(document.body);titleFix();
 const c=window.confirm.bind(window),p=window.prompt.bind(window),a=window.alert.bind(window);
 window.confirm=(m?:string)=>c(m&&tr(m)||m);window.prompt=(m?:string,d?:string)=>p(m&&tr(m)||m,d);window.alert=(m?:string)=>a(m&&tr(m)||m);
 new MutationObserver(list=>{for(const m of list){
   if(m.type==='characterData')text(m.target as Text);
   else if(m.type==='attributes')attrs(m.target as Element);
   else m.addedNodes.forEach(walk);}
  titleFix();}).observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
}
