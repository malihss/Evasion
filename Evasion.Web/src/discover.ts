import {Reviews} from './reviews';
import {Component, DestroyRef, computed, inject, signal} from '@angular/core';
import {FormBuilder, ReactiveFormsModule} from '@angular/forms';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {CurrencyPipe} from '@angular/common';
import {DomSanitizer} from '@angular/platform-browser';
import {Heart,Api,Card,Destination,Detail,Icon,Listing,Session,fromPrices,message} from './core';
import {WorldCard,WorldPlace} from './world';
import {PoiMap} from './poi-map';


interface AtlasPlace{name:string;country:string;countryCode:string;continent:string;lat:number;lon:number;styles:string[];image:string|null;description:string|null}
@Component({standalone:true,imports:[Heart,Card,RouterLink,ReactiveFormsModule,CurrencyPipe,Icon,WorldCard],template:`
@if(home){
<div class="home">
<section class="hx">
 <div class="hx-inner">
  <h1>The world is<br>yours to discover.</h1>
  <p class="hx-sub">Plan. Book. Travel. Share.</p>
  <form [formGroup]="form" class="hx-search" (ngSubmit)="search()" role="search">
   <label class="hx-where"><ev-icon name="search"/><input [formControl]="form.controls.search" placeholder="Where to?" aria-label="Destination"></label>
   <label class="hx-field"><ev-icon name="calendar"/><input type="date" formControlName="date" [min]="today" aria-label="Travel date"></label>
   <label class="hx-field"><ev-icon name="user"/><select formControlName="travelers" aria-label="Travelers"><option value="">2 Travelers</option>@for(n of [1,2,3,4,5,6,8,10];track n){<option [value]="n">{{n}} Traveler{{n>1?'s':''}}</option>}</select></label>
   <button class="gold-btn">Search</button>
  </form>
  <nav class="hx-cats" aria-label="What are you looking for?">
   <a routerLink="/flights"><ev-icon name="plane"/>Flights</a>
   <a routerLink="/stays"><ev-icon name="bed"/>Hotels</a>
   <a routerLink="/market" [queryParams]="{kind:'Experience'}"><ev-icon name="calendar"/>Experiences</a>
   <a routerLink="/experts"><ev-icon name="map"/>Guides</a>
   <a routerLink="/community" [queryParams]="{tab:'Companion'}"><ev-icon name="users"/>Companions</a>
  </nav>
 </div>
</section>
<section class="hx-popular">
 <div class="section-head"><h2>Popular Destinations</h2><a class="view-all" routerLink="/explore">View all <ev-icon name="arrow"/></a></div>
 @if(error()){<div class="notice" role="alert">{{error()}} <button (click)="load()">Retry</button></div>}
 @else if(loading()){<div class="skeleton" aria-label="Loading destinations"></div>}
 @else{<div class="hx-tiles">@for(d of list().slice(0,4);track d.id){<a class="hx-tile" [routerLink]="['/destination',d.slug]"><img [src]="'images/'+d.slug+'.jpg'" alt="" loading="lazy"><ev-heart [dest]="d.id"/><div><h3>{{d.name}}</h3><p>{{d.country}}@if(d.dailyCostEstimate){ · ≈ {{d.dailyCostEstimate|currency:'EUR':'symbol':'1.0-0'}} / day}</p></div></a>}</div>}
 @if(!session.user()){<p class="guest-note">No account needed to look around: <a routerLink="/explore">browse all destinations</a>. Create a <a routerLink="/sign-in" [queryParams]="{portal:'Client',mode:'register'}">free account</a> only when you want to book or save a trip.</p>}
</section>
<section class="how"><div class="section-head"><div><p class="overline">How it works</p><h2>Your journey in four steps</h2></div><a class="view-all" [routerLink]="session.user()?'/client':'/sign-in'">{{session.user()?'Go to my space':'Get started'}} <ev-icon name="arrow"/></a></div>
<div class="features">
 <a routerLink="/explore"><span><ev-icon name="compass"/></span><i>Step 1</i><b>Choose a destination</b><small>Browse hundreds of places worldwide and save your favourites</small></a>
 <a routerLink="/market"><span><ev-icon name="plane"/></span><i>Step 2</i><b>Book your journey</b><small>Flights, hotels and activities: build it yourself or let the AI assistant do it</small></a>
 <a routerLink="/plan"><span><ev-icon name="calendar"/></span><i>Step 3</i><b>Plan your days</b><small>A day-by-day itinerary with map and budget</small></a>
 <a routerLink="/community"><span><ev-icon name="users"/></span><i>Step 4</i><b>Travel &amp; share</b><small>Review your stay and find travel companions</small></a>
</div></section>
<section class="pro-band">
 <a class="pro-card agency" routerLink="/experts"><div><h3>A real agency<br>behind every trip</h3><p>Our team designs, books and follows your journey</p><span class="btn gold-btn">Meet the team <ev-icon name="arrow"/></span></div></a>
 <a class="pro-card guide" routerLink="/sign-in" [queryParams]="{portal:'Guide',mode:'apply'}"><div><h3>Become an<br>Évasion guide</h3><p>Join our team of local guides</p><span class="btn gold-btn">Apply now <ev-icon name="arrow"/></span></div></a>
</section>
</div>
}@else{
<main class="wrap"><div class="section-head"><div><p class="overline">{{home?'Popular destinations':'Destination atlas'}}</p><h2>{{home?'The Évasion edit':'Explore destinations'}}</h2>@if(!home){<p class="muted">Our curated journeys first, then hundreds of destinations on every continent. Type any city or country to search the whole world.</p>}</div>@if(home){<a routerLink="/explore">All destinations →</a>}</div>
@if(!home){<form class="filters" [formGroup]="form" (ngSubmit)="search()"><label>Destination<input formControlName="search" placeholder="City, country or region"></label>
<label>Season<select formControlName="season"><option value="">Any season</option>@for(s of seasons;track s){<option>{{s}}</option>}</select></label>
<label>Travel style<select formControlName="style"><option value="">All styles</option>@for(s of styles;track s){<option>{{s}}</option>}</select></label>
<label>Daily budget (EUR)<input type="number" min="0" formControlName="maxDailyCost" placeholder="Any"></label><button>Find destinations</button></form>}
@if(error()){<div class="notice" role="alert">{{error()}} <button (click)="load()">Retry</button></div>}
@else if(loading()){<div class="skeleton" aria-label="Loading destinations"></div>}
@else{<div class="grid" [class.four]="home">@for(d of list();track d.id){<ev-card [d]="d" [from]="prices()[d.slug]||0"/>}@empty{@if(!term()){<p>No destinations match these filters. <a routerLink="/explore">Clear filters</a></p>}}</div>}
@if(!home){<section class="atlas"><div class="section-head compact"><div><p class="overline">Around the world</p><h2>{{atlasShown().length}} destination{{atlasShown().length===1?'':'s'}} to explore</h2><p class="muted">Cities, islands and national parks on every continent, with sights, hotels and real flights.</p></div></div>
 <div class="fare-filters"><div class="chips"><span class="muted">Region</span>@for(c of continents;track c){<button type="button" class="chip" [class.on]="continent()===c" (click)="continent.set(c);atlasLimit.set(24)">{{c||'All'}}</button>}</div></div>
 @if(atlasBusy()){<div class="skeleton" style="min-height:12rem"></div>}
 @else{<div class="atlas-grid">@for(a of atlasShown().slice(0,atlasLimit());track a.name+a.country){<a class="atlas-card" routerLink="/place" [queryParams]="{name:a.name,country:a.country,kind:'City',lat:a.lat.toFixed(4),lon:a.lon.toFixed(4)}"><ev-heart [place]="{name:a.name,country:a.country,kind:'City',lat:a.lat,lon:a.lon,image:a.image}"/>
  <div class="atlas-photo">@if(a.image){<img [src]="a.image" alt="" loading="lazy">}@else{<ev-icon name="compass"/>}<span>{{a.continent}}</span></div>
  <div class="atlas-body"><b>{{a.name}}</b><small>{{a.country}}</small>@if(a.description){<p>{{a.description}}</p>}<div class="atlas-tags">@for(t of a.styles;track t){<i>{{t}}</i>}</div></div></a>}
  @empty{<p class="muted">No destination matches these filters. <a routerLink="/explore">Clear filters</a></p>}</div>
 @if(atlasShown().length>atlasLimit()){<div class="more-row"><button type="button" class="btn outline" (click)="atlasLimit.set(atlasLimit()+24)">Show more destinations ({{atlasShown().length-atlasLimit()}} left)</button></div>}}
</section>}
@if(term()){<section class="world-results"><div class="section-head compact"><div><p class="overline">Anywhere in the world</p><h2>Places matching “{{term()}}”</h2><p class="muted">Every city, island, region and country, with photos, sights and real flights.</p></div></div>
@if(worldBusy()){<div class="skeleton" style="min-height:6rem"></div>}@else if(worldError()){<p role="alert">{{worldError()}}</p>}
@else{<div class="world-grid">@for(p of world();track p.id){<ev-world-card [p]="p"/>}@empty{<p class="muted">No place in the world matches “{{term()}}”. Check the spelling.</p>}</div>}</section>}
</main>}`})
export class Discover {
 private route=inject(ActivatedRoute);private router=inject(Router);private api=inject(Api);session=inject(Session);
 home=this.route.snapshot.data['home']===true;
 seasons=['spring','summer','autumn','winter'];styles=['Relaxed','Cultural','Adventure','Romantic','Foodie','Nature'];
 form=inject(FormBuilder).nonNullable.group({search:'',style:'',season:'',maxDailyCost:'',date:'',travelers:''});today=new Date().toISOString().slice(0,10);prices=signal<Record<string,number>>({});
 list=signal<Destination[]>([]);error=signal('');loading=signal(true);private generation=0;
 atlas=signal<AtlasPlace[]>([]);atlasBusy=signal(false);continent=signal('');atlasLimit=signal(24);
 continents=['','Europe','Africa','Middle East','Asia','North America','Latin America','Oceania'];
 private filters=signal({search:'',style:''});
 atlasShown=computed(()=>{const f=this.filters(),t=f.search.toLowerCase(),c=this.continent();return this.atlas().filter(a=>(!c||a.continent===c)&&(!f.style||a.styles.includes(f.style))&&(!t||(a.name+' '+a.country+' '+a.continent).toLowerCase().includes(t)));});
 world=signal<WorldPlace[]>([]);worldBusy=signal(false);worldError=signal('');term=signal('');
 constructor(){this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(q=>{this.form.reset({search:q.get('search')||'',season:q.get('season')||'',style:q.get('style')||'',maxDailyCost:q.get('maxDailyCost')||'',date:'',travelers:''});this.filters.set({search:(q.get('search')||'').trim(),style:q.get('style')||''});this.atlasLimit.set(24);void this.load();});if(!this.home)void this.loadAtlas();void this.api.get<Listing[]>('market/listings').then(l=>this.prices.set(fromPrices(l))).catch(()=>undefined);}
 async load(){const id=++this.generation;this.error.set('');this.loading.set(true);try{const results=await this.api.get<Destination[]>('destinations'+(this.home?'/trending':'?'+this.query()));if(id===this.generation)this.list.set(this.home?results.slice(0,4):results);if(!this.home)void this.searchWorld(id);}catch(e){if(id===this.generation)this.error.set(message(e));}finally{if(id===this.generation)this.loading.set(false);}}
 async loadAtlas(){this.atlasBusy.set(true);try{this.atlas.set(await this.api.get<AtlasPlace[]>('world/atlas'));}catch{/* the curated list still shows */}finally{this.atlasBusy.set(false);}}
 async searchWorld(id:number){const t=this.form.getRawValue().search.trim();this.term.set(t);this.world.set([]);this.worldError.set('');if(t.length<2)return;this.worldBusy.set(true);
  try{const r=await this.api.get<WorldPlace[]>('world/search?q='+encodeURIComponent(t));if(id===this.generation)this.world.set(r);}catch(e){if(id===this.generation)this.worldError.set(message(e));}finally{if(id===this.generation)this.worldBusy.set(false);}}
 query(){const params=new URLSearchParams();for(const [k,v] of Object.entries(this.form.getRawValue()))if(k!=='date'&&k!=='travelers'&&v!==null&&String(v).trim())params.set(k,String(v).trim());return params;}
 async search(){const f=this.form.getRawValue();const term=f.search.trim();
  if(this.home&&term&&(f.date||f.travelers)){try{const found=await this.api.get<Destination[]>('destinations?search='+encodeURIComponent(term));if(found.length===1){const qp:Record<string,string>={slug:found[0].slug};if(f.date&&f.date>=this.today)qp['date']=f.date;const n=Math.trunc(Number(f.travelers));if(n>=1&&n<=50)qp['travelers']=String(n);await this.router.navigate(['/market'],{queryParams:qp});return;}}catch{/* fall back to the atlas */}}
  await this.router.navigate(['/explore'],{queryParams:Object.fromEntries(this.query())});}
}
@Component({standalone:true,imports:[Heart,Reviews,RouterLink,CurrencyPipe,PoiMap],template:`
@if(d();as item){<section class="dest-hero" [style.backgroundImage]="'linear-gradient(90deg,#0e130fcc,#0e130f33 60%),linear-gradient(0deg,#0e130fb3,transparent 60%),url(images/'+item.slug+'.jpg)'"><div class="wrap"><a routerLink="/explore">← Destination atlas</a><p class="overline gold">{{item.region}} · {{item.country}}</p><h1>{{item.name}}</h1><p>{{item.summary}}</p></div></section>
<div class="wrap"><div class="tabs dest-tabs" role="tablist">@for(t of tabs;track t){<button role="tab" [attr.aria-selected]="tab()===t" [class.outline]="tab()!==t" (click)="tab.set(t)">{{t}}</button>}</div></div>
<main class="wrap detail"><article>
@if(tab()==='Overview'){<p class="overline">The field guide</p><h2>Get to know {{item.name}}</h2><p>{{item.description}}</p><h3>Worth the journey</h3><ul>@for(h of item.highlights;track h){<li>{{h}}</li>}</ul><h3>Traveler notes</h3><ul>@for(t of item.tips;track t){<li>{{t}}</li>}</ul><h3>Traveler reviews</h3><ev-reviews [slug]="item.slug"/>}
@if(tab()==='Map & places'){<p class="overline">Live map</p><h2>Around {{item.name}}</h2><p class="muted">Real hotels, restaurants, cafés, sights and nature spots, with their exact location. <a routerLink="/stays" [queryParams]="{name:item.name,lat:item.latitude,lon:item.longitude}">See hotel rates for your dates →</a></p><ev-poi-map [lat]="item.latitude" [lon]="item.longitude" [name]="item.name"/>}
@if(tab()==='Attractions'){<p class="overline">Places to explore</p><h2>Attractions in {{item.name}}</h2>@for(p of item.places;track p.id){<div class="row"><small>{{p.type}} · {{item.currency}} {{p.estimatedCost}}</small><h4>{{p.name}}</h4><p>{{p.description}}</p></div>}@empty{<p class="empty">No attraction is listed yet.</p>}}
@if(tab()==='Hotels'){<p class="overline">Where to stay</p><h2>Hotels in {{item.name}}</h2>@for(h of hotels();track h.id){<div class="row hotel-row"><div><small>Per room · per night</small><h4>{{h.title.split(' · ')[1]||h.title}}</h4><p>{{h.description}}</p></div><div><b>{{h.price|currency:'EUR':'symbol':'1.0-0'}}</b><a class="btn outline" routerLink="/market" [queryParams]="{slug:item.slug,kind:'Hotel'}">Choose a room →</a></div></div>}@empty{<p class="empty">No hotel is published for this destination yet.</p>}}
@if(tab()==='Stories'){<p class="overline">From the community</p><h2>Traveler stories</h2>@for(s of stories();track s.id){<div class="row"><small>{{s.kind==='Companion'?'Travel buddy request':'Story'}} · {{s.date}} · by {{s.author}}</small><h4>{{s.title}}</h4><p>{{s.body}}</p></div>}@empty{<p class="empty">No one has shared a story about {{item.name}} yet. <a routerLink="/community">Be the first →</a></p>}}
</article>
<aside class="panel"><p class="overline">At a glance</p><h3>{{item.style}} escape</h3>@if(fromPrice()){<p class="price-from">From<br><strong>{{fromPrice()|currency:'EUR':'symbol':'1.0-0'}}</strong> <small>per traveler · round trip</small></p>}<p>Best seasons<br><b>{{item.bestSeasons.join(' · ')}}</b></p><p>Estimated daily budget<br><b>{{item.currency}} {{item.dailyCostEstimate}} per traveler</b></p>
<a class="btn" routerLink="/market" [queryParams]="{slug:item.slug}">Book this destination →</a><a class="btn outline" routerLink="/plan" [queryParams]="{destination:item.id}">Plan my itinerary →</a><ev-heart [dest]="item.id" [label]="true"/>
<a [href]="'https://www.openstreetmap.org/?mlat='+item.latitude+'&mlon='+item.longitude+'#map=13/'+item.latitude+'/'+item.longitude" target="_blank" rel="noopener">Explore the map ↗</a></aside></main>}
@if(error()){<p role="alert" class="wrap">{{error()}} <button (click)="load()">Retry</button></p>}@else if(!d()){<div class="wrap skeleton"></div>}`})
export class DestinationPage {
 private api=inject(Api);private session=inject(Session);private route=inject(ActivatedRoute); private router=inject(Router);private san=inject(DomSanitizer);
 d=signal<Detail|null>(null);error=signal('');busy=signal(false);private gen=0;
 tabs=['Overview','Map & places','Attractions','Hotels','Stories'];tab=signal('Overview');hotels=signal<Listing[]>([]);fromPrice=signal(0);
 stories=signal<{id:string;kind:string;title:string;body:string;author:string;date:string}[]>([]);map=this.san.bypassSecurityTrustResourceUrl('about:blank');
 constructor(){this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(()=>void this.load());}
 async load(){const n=++this.gen;this.error.set('');this.d.set(null);this.tab.set('Overview');try{const slug=this.route.snapshot.paramMap.get('slug');const d=await this.api.get<Detail>('destinations/'+slug);if(n!==this.gen)return;
  const x=Number(d.longitude),y=Number(d.latitude);this.map=this.san.bypassSecurityTrustResourceUrl('https://www.openstreetmap.org/export/embed.html?bbox='+[x-.05,y-.03,x+.05,y+.03].join(',')+'&marker='+y+','+x);this.d.set(d);
  void this.extras(d.slug,n);}catch(e){if(n===this.gen)this.error.set(message(e));}}
 private async extras(slug:string,n:number){try{const [l,p]=await Promise.all([this.api.get<Listing[]>('market/listings?slug='+encodeURIComponent(slug)),this.api.get<{id:string;kind:string;title:string;body:string;author:string;date:string;slug:string}[]>('community/posts')]);if(n!==this.gen)return;this.hotels.set(l.filter(o=>o.kind==='Hotel'));this.fromPrice.set(fromPrices(l)[slug]||0);this.stories.set(p.filter(x=>x.slug===slug));}catch{/* optional sections stay empty */}}
 async save(){const d=this.d();if(!d)return;if(!this.session.user()){await this.router.navigate(['/sign-in'],{queryParams:{next:this.router.url}});return;}this.busy.set(true);try{await this.api.send(d.isSaved?'DELETE':'PUT','destinations/'+d.id+'/save');this.d.set({...d,isSaved:!d.isSaved});}catch(e){this.error.set(message(e));}finally{this.busy.set(false);}}
}
