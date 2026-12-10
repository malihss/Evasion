import {Component,inject,Input,signal} from '@angular/core';
import {CurrencyPipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {Api,message} from './core';
import type {Offer} from './booking';
interface Request{id:string;destination:string;date:string;nights:number;travelers:number;budget:number;preferences:string;response:string;proposalListingIds:string[];client:string;partner:string;received:boolean}

import {Icon} from './core';
@Component({selector:'ev-requests',standalone:true,imports:[FormsModule,RouterLink,CurrencyPipe,Icon],template:`
<section class="request-list"><div class="section-head compact"><div><p class="overline">{{professional?'Personal travel planning':'My travel'}}</p><h2>{{professional?'Client planning requests':'My requests'}}</h2>@if(!professional){<p class="muted">Trips you asked a guide or agency to prepare. When a proposal arrives, review it and turn it into a booking.</p>}</div><button class="outline" (click)="load()">Refresh ↻</button></div>
@for(r of requests();track r.id){<article class="panel request-card"><div class="section-head compact"><div><small>{{r.date}} · {{r.travelers}} traveler(s) · {{r.nights}} nights</small><h3>{{r.destination}} · {{professional?r.client:r.partner}}</h3></div><span class="status-pill">{{r.response?'Proposal received':'Awaiting proposal'}}</span></div><p><b>Budget EUR {{r.budget}}</b></p><p>{{r.preferences}}</p>
@if(r.response){<div class="proposal"><b>Travel specialist’s proposal</b><p>{{r.response}}</p>@for(o of proposalOffers(r);track o.id){<div class="summary-line"><span>{{o.title}}</span><b>{{price(o,r)|currency:'EUR'}}</b></div>}<b>Estimated total: {{proposalTotal(r)|currency:'EUR'}}</b></div>}
@if(professional){<label>Write or revise the proposal<textarea rows="4" [(ngModel)]="drafts[r.id]" placeholder="Suggested flights, accommodations, itinerary and price estimate"></textarea></label><h4>Build a proposal from the catalogue</h4><div class="proposal-options">@for(o of options(r);track o.id){<label class="proposal-option"><input type="checkbox" [checked]="chosen[r.id]?.includes(o.id)" (change)="select(r,o)"><span>{{o.title}} · {{price(o,r)|currency:'EUR'}}</span></label>}</div><p>Proposal total: {{chosenTotal(r)|currency:'EUR'}} / EUR {{r.budget}}</p><button [disabled]="busy()||!drafts[r.id]?.trim()||!chosen[r.id]?.length" (click)="respond(r)">Send proposal</button>}
@else if(r.response&&r.proposalListingIds.length){<a class="btn" routerLink="/market" [queryParams]="{slug:r.destination,date:r.date,travelers:r.travelers,nights:r.nights,budget:r.budget,proposal:r.id}">Review and book this proposal →</a>}</article>}@empty{@if(professional){<div class="empty">No client requests yet.</div>}@else{<div class="empty-state"><ev-icon name="inbox"/><h3>No request yet</h3><p>Describe your dream trip and a guide or agency will send you a tailored proposal.</p><a class="btn gold-btn" routerLink="/ask">Ask a professional</a></div>}}
@if(notice()){<p role="status">{{notice()}}</p>}</section>`})
export class JourneyRequests{
 @Input() professional=false;private api=inject(Api);requests=signal<Request[]>([]);notice=signal('');busy=signal(false);drafts:Record<string,string>={};chosen:Record<string,string[]>={};offers=signal<Offer[]>([]);
 ngOnInit(){void this.load();}
 async load(){try{const [rows,offers]=await Promise.all([this.api.get<Request[]>('market/journey-requests'),this.api.get<Offer[]>('market/listings')]);this.offers.set(offers);const filtered=rows.filter(r=>r.received===this.professional);this.requests.set(filtered);for(const r of filtered){this.drafts[r.id]=r.response||'';this.chosen[r.id]=[...r.proposalListingIds];}}catch(e){this.notice.set(message(e));}}
 options(r:Request){return this.offers().filter(o=>o.slug===r.destination&&o.from<=r.date&&o.until>=r.date);}
 price(o:Offer,r:Request){return o.kind==='Hotel'?o.price*Math.ceil(r.travelers/2)*r.nights:o.price*r.travelers;}
 proposalOffers(r:Request){return this.offers().filter(o=>r.proposalListingIds.includes(o.id));}
 proposalTotal(r:Request){return this.proposalOffers(r).reduce((a,o)=>a+this.price(o,r),0);}
 chosenTotal(r:Request){return this.offers().filter(o=>this.chosen[r.id]?.includes(o.id)).reduce((a,o)=>a+this.price(o,r),0);}
 select(r:Request,o:Offer){const selected=this.chosen[r.id]||[];this.chosen[r.id]=selected.includes(o.id)?selected.filter(id=>id!==o.id):[...selected.filter(id=>!['Flight','Hotel'].includes(o.kind)||this.offers().find(x=>x.id===id)?.kind!==o.kind),o.id];}
 async respond(r:Request){this.busy.set(true);try{await this.api.send('PUT','market/journey-requests/'+r.id,{text:this.drafts[r.id],listingIds:this.chosen[r.id]});await this.load();this.notice.set('Proposal sent.');}catch(e){this.notice.set(message(e));}finally{this.busy.set(false);}}
}
@Component({standalone:true,imports:[JourneyRequests],template:'<main class="wrap"><ev-requests/></main>'})
export class ClientRequests{}
