import {registerLocaleData} from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import {LOCALE_ID} from '@angular/core';
import {LANG,setLang,startTranslation} from './i18n';
registerLocaleData(localeFr);
import {StaysPage} from './stays';
import {Component,inject,provideAppInitializer,signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {bootstrapApplication} from '@angular/platform-browser';
import {provideHttpClient,withInterceptors} from '@angular/common/http';
import {filter} from 'rxjs';
import {NavigationEnd,Router,RouterLink,RouterLinkActive,RouterOutlet,provideRouter,Routes,withInMemoryScrolling} from '@angular/router';
import {authInterceptor,Session,signedIn,portalGuard,clientArea,browse,homeGate,guestOnly,isPro,Icon,Logo} from './core';
import {Discover,DestinationPage} from './discover';
import {Access,Workspace} from './account';
import {Plan,ItineraryPage,InvitePage} from './planner';
import {Market,Bookings,Desk} from './market';
import {Community} from './community';
import {ClientRequests} from './requests';
import {Experts,ExpertPage} from './experts';
import {WorldPage} from './world';
import {FlightsPage} from './flights';

@Component({standalone:true,imports:[RouterLink,Icon],template:`<main class="wrap"><div class="empty-state notfound"><ev-icon name="compass"/><p class="overline">Error 404</p><h1>This page does not exist</h1><p>The link may be broken or the page may have moved.</p><div class="actions"><a class="btn gold-btn" [routerLink]="s.user()?s.home():'/'">Back to my space</a></div></div></main>`})
class NotFound{s=inject(Session);}
import {BookTabs,ProTabs,TravelTabs} from './travel-tabs';
import {LegalPage} from './legal';
import {ResetPage} from './reset';
import {AssistantPage,AskProPage} from './assistant';
const routes:Routes=[
 {path:'',component:Discover,data:{home:true},canActivate:[homeGate],title:'ÉVASION · Explore. Plan. Travel.'},
 {path:'sign-in',component:Access,canActivate:[guestOnly],title:'Sign in · ÉVASION'},
 {path:'legal/:page',component:LegalPage,title:'Informations légales · ÉVASION'},
 {path:'reset-password',component:ResetPage,title:'Reset password · ÉVASION'},
 {path:'register',component:Access,canActivate:[guestOnly],data:{register:true},title:'Create an account · ÉVASION'},
 {path:'portals',redirectTo:'sign-in',pathMatch:'full'},
 // Traveler (Client portal) pages
 {path:'explore',component:Discover,canActivate:[browse],title:'Destinations · ÉVASION'},
 {path:'destination/:slug',component:DestinationPage,canActivate:[browse]},
 {path:'place',component:WorldPage,canActivate:[browse],title:'Destination · ÉVASION'},
 {path:'flights',component:FlightsPage,canActivate:[browse],title:'Flights · ÉVASION'},
 {path:'stays',component:StaysPage,canActivate:[browse],title:'Hotels & stays · ÉVASION'},
 {path:'market',component:Market,canActivate:[browse],title:'Trip builder · ÉVASION'},
 {path:'assistant',component:AssistantPage,canActivate:[browse],title:'AI trip assistant · ÉVASION'},
 {path:'ask',component:AskProPage,canActivate:[browse],title:'Ask a professional · ÉVASION'},
 {path:'plan',component:Plan,canActivate:[clientArea],title:'Itinerary planner · ÉVASION'},
 {path:'trip/:id',component:ItineraryPage,canActivate:[clientArea]},
 {path:'invite/:token',component:InvitePage,canActivate:[clientArea]},
 {path:'community',component:Community,canActivate:[browse],title:'Blog · ÉVASION'},
 {path:'experts',component:Experts,canActivate:[browse],title:'Our team · ÉVASION'},
 {path:'experts/:id',component:ExpertPage,canActivate:[browse],title:'Partner profile · ÉVASION'},
 {path:'client',component:Workspace,canActivate:[clientArea],title:'My space · ÉVASION'},
 {path:'workspace',redirectTo:'client',pathMatch:'full'},
 {path:'bookings',component:Bookings,canActivate:[clientArea],title:'My bookings · ÉVASION'},
 {path:'requests',component:ClientRequests,canActivate:[clientArea],title:'My requests · ÉVASION'},
 // Professional portals
 {path:'partners',component:Desk,canActivate:[signedIn],title:'Partner application · ÉVASION'},
 {path:'admin',redirectTo:'agency'},
 {path:'guide',component:Desk,canActivate:[portalGuard],data:{requiredRole:'Guide'},title:'Guide space · ÉVASION'},
 {path:'agency',component:Desk,canActivate:[portalGuard],data:{requiredRole:'Agency'},title:'Agency back-office · ÉVASION'},
 {path:'**',component:NotFound,title:'Page not found · ÉVASION'}
];
type Crumb={label:string;link?:string;q?:Record<string,string>};
const TABS:Record<string,string>={trips:'My trips',wishlist:'Wishlist',settings:'Settings'};
const MODES:Record<string,string>={assistant:'AI Planner',concierge:'Ask a professional'};
/** Where the visitor is, as "Section › Page", derived from the URL. */
function crumbsFor(url:string):Crumb[]{
 const u=new URL(url,'http://x');const seg=u.pathname.split('/').filter(Boolean);const q=u.searchParams;
 const discover={label:'Discover'},plan={label:'Plan & book myself',link:'/explore'},ask={label:'Ask a professional',link:'/ask'},mine={label:'My travel',link:'/client'},pro={label:'Professionals',link:'/portals'};
 const title=(x:string)=>decodeURIComponent(x).replace(/-/g,' ').replace(/\b\w/g,m=>m.toUpperCase());
 switch(seg[0]){
  case undefined:return [];
  case 'explore':return [plan,{label:'Destinations'}];
  case 'destination':return [plan,{label:'Destinations',link:'/explore'},{label:title(seg[1]||'')}];
  case 'experts':return seg[1]?[ask,{label:'Our team',link:'/experts'},{label:'Profile'}]:[ask,{label:q.get('role')==='Guide'?'Our guides':q.get('role')==='Agency'?'Évasion Voyages':'Our team'}];
  case 'community':return [discover,{label:'Blog'}];
  case 'market':return [plan,{label:'Trip builder'}];
  case 'assistant':return [{label:'AI trip assistant'}];
  case 'ask':return [ask,{label:'Tailor-made request'}];
  case 'flights':return [plan,{label:'Flights'}];
  case 'stays':return [plan,{label:'Hotels & stays'}];
  case 'place':return [plan,{label:'Destinations',link:'/explore'},{label:q.get('name')||'Place'}];
  case 'plan':return [plan,{label:'Itinerary planner'}];
  case 'trip':return [mine,{label:'My trips',link:'/client',q:{tab:'trips'}},{label:'Itinerary'}];
  case 'invite':return [mine,{label:'Trip invitation'}];
  case 'client':return q.get('tab')&&TABS[q.get('tab')!]?[mine,{label:TABS[q.get('tab')!]}]:[mine,{label:'My space'}];
  case 'bookings':return [mine,{label:'My bookings'}];
  case 'requests':return [mine,{label:'My requests'}];
  case 'portals':return [pro,{label:'Portals'}];
  case 'partners':return [pro,{label:'Become a partner'}];
  case 'sign-in':return [{label:'Sign in'}];
  case 'register':return [{label:'Create an account'}];
  default:return [];
 }}
@Component({selector:'ev-app',standalone:true,imports:[RouterOutlet,RouterLink,RouterLinkActive,FormsModule,Icon,Logo,BookTabs,ProTabs,TravelTabs],template:`
<a class="skip" href="#content">Skip navigation</a>
<div class="shell" [class.nav-open]="open()" [class.no-side]="!side()" [class.hero-mode]="!s.user()&&path()==='/'">
@if(side()){
<aside class="side" aria-label="Main navigation">
 <a class="side-brand" routerLink="/" (click)="open.set(false)" aria-label="Évasion home"><ev-logo class="side-logo"/><span>ÉVASION<small>Explore. Plan. Travel.</small></span></a>
 <nav class="side-nav" (click)="open.set(false)">
  @if(s.user()&&s.account().status==='Approved'&&s.account().role!=='Client'){<a class="ws" [routerLink]="s.home()" routerLinkActive="on"><ev-icon name="grid"/>{{s.account().role}} workspace</a>}
  <p class="side-group">Discover</p>
  <a routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{exact:true}"><ev-icon name="home"/>Home</a>
  <a routerLink="/community" routerLinkActive="on"><ev-icon name="chat"/>Blog</a>
  <p class="side-group">Plan &amp; book</p>
  <a routerLink="/explore" [class.on]="area()==='book'"><ev-icon name="compass"/>Plan &amp; book myself</a>
  <a routerLink="/assistant" [class.on]="area()==='ai'"><ev-icon name="spark"/>AI trip assistant</a>
  <a routerLink="/ask" [class.on]="area()==='pro'"><ev-icon name="users"/>Ask a professional</a>
  <p class="side-group">My travel</p>
  @if(s.user()){<a routerLink="/client" [class.on]="area()==='mine'"><ev-icon name="user"/>My travel</a>}
  @else{<a routerLink="/sign-in" [queryParams]="{portal:'Client',next:url()}"><ev-icon name="user"/>My trips &amp; bookings</a>}
 </nav>
 @if(!s.user()){<div class="side-guest"><p>Look around freely. Sign in only when you want to book or save a trip.</p><a class="btn gold-btn" routerLink="/sign-in" [queryParams]="{portal:'Client',mode:'register',next:url()}">Create a free account</a><a class="btn outline" routerLink="/sign-in" [queryParams]="{portal:'Client',next:url()}">Sign in</a></div>}

 @if(s.user()){<button class="side-out" (click)="logout()"><ev-icon name="logout"/>Sign out</button>}
</aside>
<div class="scrim" (click)="open.set(false)"></div>}
<div class="main-col">
 <header class="topbar">
  @if(side()){<button class="menu-btn" aria-label="Open menu" (click)="open.set(!open())"><ev-icon name="menu"/></button>}
  @else{<a class="top-brand" routerLink="/" aria-label="Évasion home"><ev-logo class="side-logo"/><span>ÉVASION</span></a>}
  @if(side()){<form class="top-search" role="search" (ngSubmit)="find()"><ev-icon name="search"/><input name="q" [(ngModel)]="q" placeholder="Search any city or country in the world…" aria-label="Search destinations"></form>}
  @if(!(path()==='/'&&!s.user())){<p class="top-tag">More than a trip… <em>a complete travel experience</em></p>}
  <div class="top-actions">
   <button type="button" class="lang-btn" translate="no" (click)="switchLang()" [attr.aria-label]="lang==='fr'?'Switch to English':'Passer en français'" [title]="lang==='fr'?'English':'Français'">{{lang==='fr'?'EN':'FR'}}</button>
   @if(s.user();as u){
    @if(client()){<a class="icon-btn" routerLink="/requests" aria-label="My requests"><ev-icon name="bell"/></a>}
    <a class="me" [routerLink]="s.home()"><span class="avatar">{{u.displayName.slice(0,1)}}</span><span class="me-name">{{u.displayName}}<small>{{portalName()}}</small></span></a>
    <button class="icon-btn out" (click)="logout()" aria-label="Sign out" title="Sign out"><ev-icon name="logout"/></button>}
   @else{<a class="btn outline top-reg" routerLink="/sign-in" [queryParams]="{portal:'Client',mode:'register',next:path()==='/'?null:url()}">Create an account</a><a class="btn gold-btn" routerLink="/sign-in" [queryParams]="{portal:'Client',next:path()==='/'?null:url()}"><ev-icon name="login"/>Sign in</a>}
  </div>
 </header>
 @if(side()&&crumbs().length){<nav class="crumbs" aria-label="Breadcrumb"><a routerLink="/"><ev-icon name="home"/></a>@for(c of crumbs();track $index){<ev-icon name="chev"/>@if(c.link&&!$last){<a [routerLink]="c.link" [queryParams]="c.q||{}">{{c.label}}</a>}@else{<span [attr.aria-current]="$last?'page':null">{{c.label}}</span>}}</nav>}
 @if(side()&&tabs();as t){<div class="section-tabs">@switch(t){@case('book'){<ev-book-tabs/>}@case('pro'){<ev-pro-tabs/>}@case('mine'){<ev-travel-tabs/>}}</div>}
 <div id="content" tabindex="-1"><router-outlet/></div>
 <footer><a class="brand" routerLink="/"><ev-logo/> ÉVASION</a><div>Explore. Plan. Travel together.</div>@if(!s.user()){<a routerLink="/sign-in">Agency &amp; guide spaces ↗</a>}<a href="/photography.txt">Photography credits</a><a routerLink="/legal/mentions-legales">Mentions légales</a><a routerLink="/legal/conditions">CGV</a><a routerLink="/legal/confidentialite">Confidentialité</a><a routerLink="/legal/cookies">Cookies</a></footer>
</div></div>`})
class App {lang=LANG;switchLang(){setLang(this.lang==='fr'?'en':'fr');}
 s=inject(Session);r=inject(Router);open=signal(false);crumbs=signal<Crumb[]>([]);path=signal(location.pathname);url=signal(location.pathname+location.search);
 /** Signed-in traveler: gets the traveler sidebar, search and breadcrumbs. */
 client(){return this.s.user()!==null&&!isPro(this.s.account());}
 /** The traveler sidebar: signed-in travelers everywhere, visitors on every page except the home hero, never on sign-in pages. */
 side(){const p=this.path();if(this.client())return true;if(this.s.user())return false;return p!=='/'&&!p.startsWith('/sign-in')&&!p.startsWith('/register')&&!p.startsWith('/reset-password');}
 /** Which sidebar entry the current page belongs to. */
 area(){const p=this.path(),u=this.url();
  if(p==='/assistant')return 'ai';
  if(p==='/ask')return 'pro';
  if(p==='/market')return 'book';
  if(p.startsWith('/experts'))return 'pro';
  if(['/explore','/destination','/place','/flights','/stays','/plan','/trip'].some(x=>p.startsWith(x)))return 'book';
  if(['/client','/bookings','/requests','/workspace'].some(x=>p.startsWith(x)))return 'mine';
  return '';}
 /** The section tab bar, drawn once by the shell so it never moves between pages. */
 tabs(){const p=this.path();
  if(['/explore','/flights','/stays','/market','/plan'].includes(p))return 'book';
  if(p==='/ask'||p==='/experts')return 'pro';
  if(p==='/client'||p==='/bookings'||p==='/requests')return this.s.user()?'mine':'';
  return '';}
 portalName(){const a=this.s.account();if(!isPro(a))return 'Traveler';if(a.status!=='Approved')return 'Guide · pending';return a.role==='Admin'?'Agency manager':a.role==='Agency'?'Agency team':'Évasion guide';}
 constructor(){this.r.events.pipe(filter(e=>e instanceof NavigationEnd)).subscribe(e=>{const u=(e as NavigationEnd).urlAfterRedirects;this.path.set(u.split(/[?#]/)[0]);this.url.set(u);this.crumbs.set(crumbsFor(u));});}q='';exactQ={paths:'exact',queryParams:'exact',matrixParams:'ignored',fragment:'ignored'} as const;
 async logout(){try{await this.s.logout();}catch{this.s.clear();}this.open.set(false);await this.r.navigateByUrl('/');}
 find(){const q=this.q.trim();void this.r.navigate(['/explore'],{queryParams:q?{search:q}:{}});}}
bootstrapApplication(App,{providers:[{provide:LOCALE_ID,useValue:LANG==='fr'?'fr-FR':'en-US'},provideRouter(routes,withInMemoryScrolling({scrollPositionRestoration:'top'})),provideHttpClient(withInterceptors([authInterceptor])),provideAppInitializer(()=>inject(Session).restore())]}).then(()=>startTranslation()).catch(console.error);
