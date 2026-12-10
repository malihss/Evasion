import {LANG} from './i18n';
import {Component,Input,inject,signal} from '@angular/core';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {DomSanitizer,SafeResourceUrl} from '@angular/platform-browser';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Api,Heart,Icon,message} from './core';
import {PoiMap} from './poi-map';

export interface WorldPlace{id:string;name:string;kind:string;country:string;countryCode:string;region:string;lat:number;lon:number;label:string}
interface Attraction{title:string;description:string;image:string|null;lat:number|null;lon:number|null;url:string}
interface PlaceDetail{name:string;country:string;kind:string;lat:number;lon:number;summary:string;description:string|null;image:string|null;wikipediaUrl:string|null;attractions:Attraction[]}

/** Query params that open a worldwide place page. */
export const placeParams=(p:WorldPlace)=>({name:p.name,country:p.country,kind:p.kind,lat:p.lat.toFixed(4),lon:p.lon.toFixed(4)});

/** Result card for a place found by worldwide search. */
@Component({selector:'ev-world-card',standalone:true,imports:[RouterLink,Icon],template:`
<a class="world-card" routerLink="/place" [queryParams]="params()"><span class="world-pin"><ev-icon [name]="p.kind==='Country'?'map':'pin'"/></span><div><b>{{p.name}}</b><small>{{p.kind}}@if(p.label){ · {{p.label}}}</small></div><ev-icon name="arrow"/></a>`})
export class WorldCard{@Input({required:true}) p!:WorldPlace;params(){return placeParams(this.p);}}

@Component({standalone:true,imports:[RouterLink,Icon,PoiMap,Heart],template:`
@if(error()){<main class="wrap"><div class="empty-state"><ev-icon name="compass"/><h3>We could not open this place</h3><p>{{error()}}</p><button (click)="load()">Try again</button></div></main>}
@else if(!d()){<main class="wrap"><div class="skeleton" style="height:380px"></div></main>}
@else{@if(d();as p){
<section class="dest-hero world-hero" [style.backgroundImage]="p.image?'linear-gradient(90deg,#0e130fd9,#0e130f40 65%),linear-gradient(0deg,#0e130fb3,transparent 55%),url('+p.image+')':'linear-gradient(160deg,#26332a,#141a15)'">
 <div class="wrap hero-split"><div><a routerLink="/explore" [queryParams]="{search:p.name}">← Back to search</a><p class="overline gold">{{p.kind}}@if(p.country&&p.kind!=='Country'){ · {{p.country}}}</p><h1>{{p.name}}</h1>@if(p.description){<p class="world-tagline">{{p.description}}</p>}
  <div class="hero-facts">@if(p.attractions.length){<span><ev-icon name="pin"/>{{p.attractions.length}} sights nearby</span>}<span><ev-icon name="map"/>{{p.lat.toFixed(2)}}°, {{p.lon.toFixed(2)}}°</span></div></div>
  @if(gallery().length){<div class="hero-gallery">@for(g of gallery();track g.title){<a [href]="g.url" target="_blank" rel="noopener" [title]="g.title"><img [src]="g.image" alt="" loading="lazy"><span>{{g.title}}</span></a>}</div>}</div>
</section>
<nav class="place-tabs wrap"><a href="#about" (click)="go($event,'about')">Overview</a>@if(p.attractions.length){<a href="#sights" (click)="go($event,'sights')">Things to see</a>}<a href="#map" (click)="go($event,'map')">Map</a><a href="#book" (click)="go($event,'book')">Plan &amp; book</a></nav>
<main class="wrap detail">
 <article>
  <p class="overline" id="about">About this destination</p><h2>Discover {{p.name}}</h2><p class="world-summary">{{p.summary}}</p>
  @if(p.wikipediaUrl){<p class="muted">Source: <a [href]="p.wikipediaUrl" target="_blank" rel="noopener">Wikipedia ↗</a> · Photo may be subject to its own licence.</p>}
  @if(p.attractions.length){<h3 id="sights">Things to see nearby</h3><div class="sights">@for(a of p.attractions;track a.title){<a class="sight" [href]="a.url" target="_blank" rel="noopener">@if(a.image){<img [src]="a.image" alt="" loading="lazy">}<div><b>{{a.title}}</b>@if(a.description){<small>{{a.description}}</small>}</div></a>}</div>}
  @if(p.kind!=='Country'){<h3 id="map">Live map · hotels, restaurants &amp; sights</h3><ev-poi-map [lat]="p.lat" [lon]="p.lon" [name]="p.name"/>}@else{<h3 id="map">Map</h3><iframe class="dest-map" [title]="'Map of '+p.name" [src]="map()" loading="lazy"></iframe>}
 </article>
 <aside class="panel place-book" id="book">
  <p class="overline">Plan &amp; book</p><h3>Go to {{p.name}}</h3>
  <p class="muted">Search real flights to the nearest airport, then plan your days.</p>
  <a class="btn gold-btn" routerLink="/market" [queryParams]="{place:p.name,country:p.country,lat:p.lat,lon:p.lon}"><ev-icon name="trips"/>Build this trip</a>
  <ev-heart [place]="{name:p.name,country:p.country,kind:p.kind,lat:p.lat,lon:p.lon,image:p.image}" [label]="true"/>
  <a class="btn outline" routerLink="/flights" [queryParams]="{to:p.name,lat:p.lat,lon:p.lon}"><ev-icon name="plane"/>Find flights</a>
  
  <a class="btn outline" routerLink="/stays" [queryParams]="{name:p.name,lat:p.lat,lon:p.lon}"><ev-icon name="bed"/>Find a hotel</a>
  <a class="btn outline" routerLink="/ask" [queryParams]="{place:p.name,country:p.country,lat:p.lat,lon:p.lon}"><ev-icon name="chat"/>Ask a professional</a>
  <a [href]="'https://www.openstreetmap.org/?mlat='+p.lat+'&mlon='+p.lon+'#map='+(p.kind==='Country'?6:12)+'/'+p.lat+'/'+p.lon" target="_blank" rel="noopener">Open the full map ↗</a>
 </aside>
</main>}}`})
export class WorldPage{
 private api=inject(Api);private route=inject(ActivatedRoute);private san=inject(DomSanitizer);
 d=signal<PlaceDetail|null>(null);
 gallery(){return (this.d()?.attractions||[]).filter(a=>a.image&&!/flag|coat_of_arms|locator|map|svg/i.test(a.image)).slice(0,4);}
 go(e:Event,id:string){e.preventDefault();document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});}error=signal('');map=signal<SafeResourceUrl|null>(null);private gen=0;
 constructor(){this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(()=>void this.load());}
 async load(){const n=++this.gen;this.error.set('');this.d.set(null);const q=this.route.snapshot.queryParamMap;
  const qs=new URLSearchParams({name:q.get('name')||'',lat:q.get('lat')||'',lon:q.get('lon')||'',country:q.get('country')||'',kind:q.get('kind')||'City',lang:LANG});
  try{const p=await this.api.get<PlaceDetail>('world/place?'+qs);if(n!==this.gen)return;
   const r=p.kind==='Country'?4:p.kind==='Region'?1.2:.08,x=p.lon,y=p.lat;
   this.map.set(this.san.bypassSecurityTrustResourceUrl('https://www.openstreetmap.org/export/embed.html?bbox='+[x-r,y-r*.6,x+r,y+r*.6].join(',')+'&marker='+y+','+x));
   this.d.set(p);}catch(e){if(n===this.gen)this.error.set(message(e));}}
}
