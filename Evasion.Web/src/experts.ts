import {Reviews} from './reviews';
import {Component,inject,signal} from '@angular/core';
import {CurrencyPipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Api,message} from './core';
import type {Offer} from './booking';


interface Expert{userId:string;role:string;name:string;biography:string;languages:string}
const langs=(e:Expert)=>e.languages.split(/[,;·]/).map(x=>x.trim()).filter(Boolean);

@Component({standalone:true,imports:[RouterLink,FormsModule],template:`
<section class="portal-intro"><div class="wrap"><p class="overline gold">Ask a professional</p><h1>{{role()==='Guide'?'Our guides.':role()==='Agency'?'Évasion Voyages.':'Our agency &amp; guides.'}}</h1><p>{{role()==='Guide'?'Local guides of the Évasion team, for tours and personal advice on the ground.':role()==='Agency'?'Our travel designers build your journey from A to Z and follow it until you are back.':'Verified experts who build tours, packages and personal proposals.'}}</p></div></section>
<main class="wrap">
<div class="toolbar"><label class="grow">Search experts<input type="search" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Name, language or speciality"></label>
<label>Type<select [ngModel]="role()" (ngModelChange)="role.set($event)"><option value="">Whole team</option><option value="Agency">Agency</option><option value="Guide">Guides</option></select></label></div>
@if(error()){<p role="alert">{{error()}} <button (click)="load()">Retry</button></p>}
@else if(loading()){<div class="skeleton"></div>}
@else{<div class="grid">@for(e of shown();track e.userId){<a class="panel expert-card" [routerLink]="['/experts',e.userId]"><span class="avatar lg">{{e.name.slice(0,1)}}</span><small>{{e.role}} · {{languages(e).length}} language(s)</small><h3>{{e.name}}</h3><p>{{e.biography}}</p><span class="muted">{{languages(e).join(' · ')}}</span><b>View profile →</b></a>}@empty{<p class="empty">No expert matches this search.</p>}</div>}
<p class="muted">Want to join them? <a routerLink="/sign-in" [queryParams]="{portal:'Guide',mode:'apply'}">Apply to become an Évasion guide →</a></p>
</main>`})
export class Experts{
 private api=inject(Api);list=signal<Expert[]>([]);q=signal('');role=signal('');loading=signal(true);error=signal('');languages=langs;
 private route=inject(ActivatedRoute);
 constructor(){this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(q=>this.role.set(q.get('role')||''));void this.load();}
 async load(){this.error.set('');this.loading.set(true);try{this.list.set(await this.api.get<Expert[]>('market/partners'));}catch(e){this.error.set(message(e));}finally{this.loading.set(false);}}
 shown(){const q=this.q().trim().toLowerCase(),r=this.role();return this.list().filter(e=>(!r||e.role===r)&&(!q||(e.name+' '+e.biography+' '+e.languages).toLowerCase().includes(q)));}
}

@Component({standalone:true,imports:[RouterLink,CurrencyPipe,Reviews],template:`
@if(e();as x){
<section class="expert-hero"><div class="wrap"><a routerLink="/experts">← All experts</a><div class="expert-head"><span class="avatar xl">{{x.name.slice(0,1)}}</span><div><p class="overline gold">{{x.role}} · verified partner</p><h1>{{x.name}}</h1><p>{{x.biography}}</p>
<div class="expert-stats"><div><strong>{{offers().length}}</strong><small>{{x.role==='Guide'?'Tours':'Offers'}}</small></div><div><strong>{{destinations()}}</strong><small>Destinations</small></div><div><strong>{{languages(x).length}}</strong><small>Languages</small></div></div></div></div></div></section>
<main class="wrap"><p class="overline">Languages</p><p>{{languages(x).join(' · ')||'—'}}</p>
<div class="section-head"><h2>Traveler reviews</h2></div><ev-reviews [owner]="x.userId"/>
<div class="section-head"><h2>{{x.role==='Guide'?'Tours':'Packages & offers'}}</h2><a class="btn outline" routerLink="/ask" [queryParams]="{partner:x.userId}">Ask for a personal proposal →</a></div>
<div class="portal-catalog">@for(o of offers();track o.id){<div class="panel"><img [src]="'images/'+o.slug+'.jpg'" alt=""><small>{{o.kind}} · {{o.slug}}</small><h3>{{o.title}}</h3><p>{{o.description}}</p><p><b>{{o.price|currency:'EUR':'symbol':'1.0-0'}}</b> · {{o.capacity}} places</p><small>{{o.from}} — {{o.until}}</small>
<a class="btn" routerLink="/market" [queryParams]="{slug:o.slug,kind:o.kind==='Package'?'Guide':o.kind}">Book a tour →</a></div>}@empty{<p class="empty">This partner has not published any offer yet.</p>}</div></main>}
@else if(error()){<main class="wrap"><p role="alert">{{error()}}</p><a routerLink="/experts">← All experts</a></main>}@else{<main class="wrap"><div class="skeleton"></div></main>}`})
export class ExpertPage{
 private api=inject(Api);private route=inject(ActivatedRoute);e=signal<Expert|null>(null);offers=signal<Offer[]>([]);error=signal('');languages=langs;private gen=0;
 constructor(){this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(()=>void this.load());}
 destinations(){return new Set(this.offers().map(o=>o.slug)).size;}
 async load(){const n=++this.gen,id=this.route.snapshot.paramMap.get('id')||'';this.error.set('');this.e.set(null);
  try{const [all,offers]=await Promise.all([this.api.get<Expert[]>('market/partners'),this.api.get<Offer[]>('market/listings?owner='+encodeURIComponent(id))]);if(n!==this.gen)return;const found=all.find(x=>x.userId===id);if(!found){this.error.set('This partner profile is not available.');return;}this.offers.set(offers);this.e.set(found);}
  catch(err){if(n===this.gen)this.error.set(message(err));}}
}
