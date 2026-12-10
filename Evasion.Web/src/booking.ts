import {Component,inject,signal} from '@angular/core';
import {CurrencyPipe} from '@angular/common';
import {FormBuilder,ReactiveFormsModule,Validators} from '@angular/forms';
import {ActivatedRoute,Router,RouterLink} from '@angular/router';
import {Api,Destination,Session,message} from './core';
export interface Offer{id:string;slug:string;kind:string;title:string;description:string;price:number;capacity:number;from:string;until:string}
export interface Booking{id:string;status:string;total:number;date:string;nights:number;travelers:number;payment?:string;created?:string;lines:{title:string;subtotal:number;seats?:string[];returnSeats?:string[];checkedBags?:number;rooms?:number}[]}
interface Selection {listingId:string;seats?:string[];returnSeats?:string[];checkedBags?:number;rooms?:number}
interface SeatMap{all:string[];outbound:string[];inbound:string[];available:number}
interface Suggestion{listingIds:string[];selections:Selection[];total:number;explanation:string}
interface Partner{userId:string;name:string;role:string;biography:string;languages:string}
const dateInDays=(days:number)=>{const d=new Date();d.setDate(d.getDate()+days);return d.toISOString().slice(0,10);};
import {Checkout} from './payment';

import {DestPicker,WorldTrip,type TripPlace} from './world-trip';
import {Icon,ORIGIN,setOrigin,originText} from './core';
import {AirportField,type Airport} from './flights';
@Component({standalone:true,imports:[ReactiveFormsModule,RouterLink,CurrencyPipe,Checkout,Icon,DestPicker,WorldTrip,AirportField],template:`
<main class="booking-shell">
<section class="booking-banner" [style.backgroundImage]="'linear-gradient(90deg,#102e28ed,#102e2870),url('+(world()?.image||'images/'+form.controls.slug.value+'.jpg')+')'"><div><p class="overline gold">Trip builder</p><h1>Build your trip, step by step.</h1><p>Choose your destination, then your flight, your stay and what to do. Everything in one basket.</p><small class="sandbox-tag">{{world()?(world()!.name+' · real airlines & hotels · test mode · EUR').toUpperCase():'Évasion curated journey · demonstration inventory · EUR'.toUpperCase()}}</small></div></section>
<div class="wrap booking-wrap">
<form class="filters journey-filters" [formGroup]="form"><ev-airport label="Flying from" icon="plane" [code]="origin().code" [text]="originText(origin())" (picked)="pickOrigin($event)"/><label>Destination<ev-dest-picker [value]="picked()" [curated]="dest()" (chosen)="choose($event)"/></label><label>Arrival date<input type="date" formControlName="date" [min]="today"></label><label>Travelers<input type="number" min="1" max="50" formControlName="travelers"></label><label>Nights<input type="number" min="1" max="60" formControlName="nights"></label></form>
@if(mode()!=='manual'){
<section class="panel concierge-panel" [formGroup]="form">
<p class="overline">{{mode()==='assistant'?'Personalized recommendation':'Human concierge'}}</p>
<h2>{{mode()==='assistant'?'Tell us your travel style':'Let a specialist plan for you'}}</h2>
<div class="formgrid"><label>Total budget (EUR)<input type="number" min="1" formControlName="budget"></label><label>Travel style<select formControlName="style"><option>Best value</option><option>Sightseeing</option><option>Food & culture</option><option>Private guide</option></select></label></div>
@if(mode()==='assistant'){<p>The assistant checks local demo inventory, calculates your stay and selects available services within your budget. You can modify the proposal before booking.</p><button [disabled]="busy()" (click)="recommend()">✦ Build my trip</button>}
@else{<label>Choose your specialist<select formControlName="partnerId"><option value="">Select the agency or a guide</option>@for(p of partners();track p.userId){<option [value]="p.userId">{{p.name}} · {{p.role}}</option>}</select></label><label>Tell them what you want<textarea formControlName="preferences" rows="3" placeholder="A boutique hotel, local cuisine, relaxed schedule..."></textarea></label><button [disabled]="busy()" (click)="askPartner()">Send planning request →</button>@if(requestSent()){<p role="status">Your request has been sent. <a routerLink="/requests">View the response in My requests →</a></p>}}
</section>}
@if(mode()==='manual'&&world();as w){<ev-world-trip [place]="w" [origin]="origin().code" [date]="form.controls.date.value" [nights]="form.controls.nights.value" [travelers]="form.controls.travelers.value"/>}
@else if(mode()==='assistant'&&world();as w){<section class="panel"><p>The smart assistant works with our curated Évasion journeys. For {{w.name}}, use <a routerLink="/market">Build it myself</a> (real flights and hotels) or <a routerLink="/market" [queryParams]="{mode:'concierge'}">ask a professional</a>.</p></section>}
@else if(mode()!=='concierge'){
@if(suggestion()){<p class="suggestion-note">✦ {{suggestion()}}</p>}
<div class="booking-grid"><article>
<div class="booking-steps" aria-label="Booking steps">@for(k of steps;track k.value;let i=$index){<button [class.active]="kind()===k.value" (click)="kind.set(k.value)"><span>{{i+1}}</span>{{k.label}} @if(hasKind(k.value)){<b>✓</b>}</button>}</div>
@if(kind()!=='Review'){
<div class="section-head compact"><div><p class="overline">{{kind()}} selection</p><h2>{{stepTitle()}}</h2></div><span class="muted">{{visibleOffers().length}} options</span></div>
@if(loading()){<div class="skeleton" aria-label="Loading options"></div>}@else{
@for(o of visibleOffers();track o.id){
<section class="offer-card" [class.selected-offer]="isSelected(o)">
 <div class="offer-picture"><img [src]="'images/'+(o.kind==='Flight'?'flight':o.kind==='Hotel'?(o.title.toLowerCase().includes('suite')?'suite':'hotel'):o.slug)+'.jpg'" alt="" title="Illustrative photograph"></div>
 <div class="offer-info"><small>{{o.kind}} · DEMO</small><h3>{{o.title}}</h3><p>{{o.description}}</p><span class="muted">{{o.kind==='Flight'?'Round trip · from '+origin().city:o.kind==='Hotel'?'Up to two guests per room':'Per traveler'}} · {{o.capacity}} capacity</span></div>
 <div class="offer-price"><strong>{{o.price | currency:'EUR':'symbol':'1.0-2'}}</strong><small>{{o.kind==='Hotel'?'/ room / night':'/ traveler'}}</small><button [class.outline]="isSelected(o)" (click)="toggle(o)">{{isSelected(o)?'Remove':'Select'}}</button></div>
</section>
@if(isSelected(o)&&o.kind==='Flight'){
<section class="panel booking-extra"><div class="section-head compact"><div><h3>Choose seats</h3><p>{{form.controls.travelers.value}} travelers · choose both segments</p></div><button class="outline" (click)="autoSeats()">Auto assign</button></div>
@if(seatMap();as map){<div class="formgrid"><button [class.outline]="leg()==='outbound'" (click)="leg.set('outbound')">Outbound · {{outSeats().length}} selected</button><button [class.outline]="leg()==='inbound'" (click)="leg.set('inbound')">Return · {{returnSeats().length}} selected</button></div>
<div class="aircraft"><div class="nose">✈</div><div class="seat-grid">@for(seat of map.all;track seat;let i=$index){<button [class.aisle-seat]="i%6===2" [class.seat-picked]="seatSelected(seat)" [disabled]="!seatFree(seat)" [attr.aria-label]="leg()+' seat '+seat" [attr.aria-pressed]="seatSelected(seat)" (click)="pickSeat(seat)">{{seat}}</button>}</div></div><p class="seat-legend"><span>□ Available</span><span>■ Selected</span><span>× Occupied</span></p>}@else{<p>Loading seat availability…</p>}
<label>Checked bags (+€35 each, round trip)<input type="number" min="0" [max]="form.controls.travelers.value*2" [value]="bags()" (change)="setBags($event)"></label><small>One cabin bag is included per traveler.</small>
</section>}
@if(isSelected(o)&&o.kind==='Hotel'){<section class="panel booking-extra"><h3>Your stay</h3><label>Number of rooms<select [value]="rooms()" (change)="setRooms($event)">@for(n of roomOptions();track n){<option [value]="n">{{n}} room(s)</option>}</select></label><p>{{form.controls.nights.value}} nights · {{rooms()}} room(s) · {{line(o)|currency:'EUR'}}</p><small>Maximum two guests per room; dates are checked on confirmation.</small></section>}
}@empty{<p class="empty">No offers match these dates. Try another destination or travel period.</p>}
}
<div class="step-actions"><button class="outline" [disabled]="kind()==='Flight'" (click)="advance(-1)">← Previous</button><button (click)="advance(1)">Next step →</button></div>
}@else{
@if(receipt();as r){
<section class="panel print-receipt" role="status"><div class="rc-head"><span class="ticket-ok"><ev-icon name="check"/></span><div><p class="overline">Payment accepted</p><h2>Your journey is booked</h2><p class="muted">A confirmation has been added to My bookings.</p></div></div>
 <div class="rc-grid"><div><small>Booking reference</small><b class="pnr sm">{{r.id.slice(0,8).toUpperCase()}}</b></div><div><small>Travel date</small><b>{{r.date}}</b></div><div><small>Travelers · nights</small><b>{{r.travelers}} · {{r.nights}}</b></div><div><small>Paid with</small><b>{{paidWith()}}</b></div></div>
 <table class="rc-table"><thead><tr><th>Service</th><th>Amount</th></tr></thead><tbody>@for(l of r.lines;track l.title){<tr><td>{{l.title}}@if(l.seats?.length){<small>Seats {{l.seats?.join(', ')}} / {{l.returnSeats?.join(', ')}}</small>}@if(l.rooms){<small>{{l.rooms}} room(s) · {{r.nights}} nights</small>}</td><td>{{l.subtotal|currency:'EUR'}}</td></tr>}</tbody>
 <tfoot><tr><td>Total paid <small>Taxes and fees included</small></td><td>{{r.total|currency:'EUR'}}</td></tr></tfoot></table>
 <p class="muted rc-demo">Demonstration booking: no real payment was taken.</p>
 <div class="actions no-print"><button class="outline" (click)="print()"><ev-icon name="tag"/>Print receipt</button><a class="btn gold-btn" routerLink="/bookings">My bookings</a><a class="btn outline" routerLink="/plan">Plan my days</a><button class="outline" (click)="receipt.set(null);kind.set('Flight')">Book another journey</button></div>
</section>}
@else{
<section class="panel"><p class="overline">Step 5 · Review &amp; pay</p><h2>Ready to go?</h2><p>{{form.controls.travelers.value}} traveler(s) · {{form.controls.nights.value}} nights · {{form.controls.date.value}}</p>@for(o of selected();track o.id){<div class="row review-line"><div><strong>{{o.title}}</strong><p>{{detail(o)}} · {{line(o)|currency:'EUR'}}</p></div><button class="outline" (click)="kind.set(o.kind==='Package'?'Guide':o.kind)">Edit</button></div>}@empty{<div class="empty-state"><ev-icon name="tag"/><h3>Nothing selected yet</h3><p>Add at least one service to your booking.</p><button class="gold-btn" (click)="kind.set('Flight')">Choose a flight</button></div>}</section>
@if(selected().length){<ev-checkout [lines]="coLines()" [total]="total()" currency="EUR" [busy]="busy()" (paid)="checkout($event)"/>}}
}
</article><aside class="panel booking-summary"><p class="overline">Your journey</p><h3>Trip summary</h3>
@for(o of selected();track o.id){<div class="summary-line"><div><small>{{o.kind}}</small><strong>{{o.title.split(' · ')[1]||o.title}}</strong><span>{{detail(o)}}</span></div><b>{{line(o)|currency:'EUR':'symbol':'1.0-2'}}</b></div>}@empty{<p>Your selected services will appear here.</p>}
<div class="total"><span>Total EUR</span><strong>{{total()|currency:'EUR':'symbol':'1.0-2'}}</strong></div>
@if(mode()==='assistant'){<p>Remaining budget: {{form.controls.budget.value-total()|currency:'EUR'}}</p>}
@if(kind()!=='Review'&&!receipt()){<button class="gold-btn" [disabled]="!selected().length" (click)="kind.set('Review')">Review &amp; pay <ev-icon name="arrow"/></button>}
</aside></div>}
@if(error()){<p role="alert" class="booking-alert">{{error()}}</p>}
</div></main>`})
export class Market {
 origin=ORIGIN;originText=originText;pickOrigin(a:Airport){setOrigin({code:a.code,city:a.city||a.name});}
 private api=inject(Api);private session=inject(Session);private router=inject(Router);private route=inject(ActivatedRoute);
 today=dateInDays(0);
 form=inject(FormBuilder).nonNullable.group({slug:this.route.snapshot.queryParamMap.get('slug')||'santorini',date:[this.route.snapshot.queryParamMap.get('date')||dateInDays(30),Validators.required],travelers:[Number(this.route.snapshot.queryParamMap.get('travelers'))||2,[Validators.required,Validators.min(1),Validators.max(50)]],nights:[Number(this.route.snapshot.queryParamMap.get('nights'))||3,[Validators.required,Validators.min(1),Validators.max(60)]],budget:[Number(this.route.snapshot.queryParamMap.get('budget'))||2000,[Validators.min(1),Validators.max(1000000)]],style:'Best value',partnerId:'',preferences:''});
 mode=signal<'manual'|'assistant'|'concierge'>('manual');
 /** A destination outside the curated catalogue (any place in the world), or null for a curated journey. */
 world=signal<(TripPlace&{image?:string})|null>(null);
 picked(){const w=this.world();if(w)return w;const d=this.dest().find(x=>x.slug===this.form.controls.slug.value);return d?{name:d.name,country:d.country,lat:0,lon:0,slug:d.slug}:null;}
 choose(p:TripPlace){if(p.slug){this.world.set(null);this.form.controls.slug.setValue(p.slug);}else{this.world.set(p);this.reset();void this.api.get<{name:string;country:string;image:string|null}[]>('world/atlas').then(a=>{const m=a.find(x=>x.name===p.name&&x.country===p.country);if(m?.image&&this.world()?.name===p.name)this.world.set({...p,image:m.image});}).catch(()=>undefined);}
  void this.router.navigate([],{queryParams:p.slug?{slug:p.slug,place:null,country:null,lat:null,lon:null}:{slug:null,place:p.name,country:p.country,lat:p.lat.toFixed(4),lon:p.lon.toFixed(4),date:this.form.controls.date.value,nights:this.form.controls.nights.value,travelers:this.form.controls.travelers.value},queryParamsHandling:'merge',replaceUrl:true});}
 pickMode(m:'manual'|'assistant'|'concierge'){void this.router.navigate([],{queryParams:{mode:m==='manual'?null:m},queryParamsHandling:'merge',replaceUrl:true});}kind=signal(this.route.snapshot.queryParamMap.get('kind')||'Flight');
 steps=[{value:'Flight',label:'Flights'},{value:'Hotel',label:'Stay'},{value:'Experience',label:'Activities'},{value:'Guide',label:'Guide / packages'},{value:'Review',label:'Review'}];
 offers=signal<Offer[]>([]);dest=signal<Destination[]>([]);partners=signal<Partner[]>([]);selected=signal<Offer[]>([]);receipt=signal<Booking|null>(null);
 loading=signal(true);busy=signal(false);error=signal('');suggestion=signal('');requestSent=signal(false);private key=crypto.randomUUID();private seatGeneration=0;
 methods=[{id:'card',label:'Credit card',icon:'▭'},{id:'paypal',label:'PayPal',icon:'℗'},{id:'apple',label:'Apple Pay',icon:'◉'},{id:'google',label:'Google Pay',icon:'G'}];method=signal('card');paidWith=signal('Credit card');
 seatMap=signal<SeatMap|null>(null);leg=signal<'outbound'|'inbound'>('outbound');outSeats=signal<string[]>([]);returnSeats=signal<string[]>([]);bags=signal(0);rooms=signal(1);
 constructor(){
  this.route.queryParamMap.subscribe(q=>{const mode=q.get('mode');
   // The assistant and the professional request now have their own pages.
   if(mode==='assistant'||mode==='concierge'){const rest:Record<string,string>={};q.keys.filter(k=>k!=='mode').forEach(k=>rest[k]=q.get(k)!);void this.router.navigate([mode==='assistant'?'/assistant':'/ask'],{queryParams:rest,replaceUrl:true});return;}
   this.mode.set('manual');});
  {const q=this.route.snapshot.queryParamMap,lat=Number(q.get('lat')),lon=Number(q.get('lon'));if(q.get('place')&&isFinite(lat)&&isFinite(lon))this.choose({name:q.get('place')!,country:q.get('country')||'',lat,lon});}
  const f=this.form.controls;
  f.slug.valueChanges.subscribe(()=>this.reset());
  this.form.valueChanges.subscribe(v=>{if(this.world())void this.router.navigate([],{queryParams:{date:v.date,nights:v.nights,travelers:v.travelers},queryParamsHandling:'merge',replaceUrl:true});});f.date.valueChanges.subscribe(()=>this.reset());f.travelers.valueChanges.subscribe(()=>this.reset());f.nights.valueChanges.subscribe(()=>this.reset());
  this.load();
 }
 private preserve(){const state={form:this.form.getRawValue(),mode:this.mode(),ids:this.selected().map(o=>o.id),outbound:this.outSeats(),returning:this.returnSeats(),bags:this.bags(),rooms:this.rooms(),kind:this.kind()};sessionStorage.setItem('evasion-booking-draft',JSON.stringify(state));}
 private async restoreDraft(){const raw=sessionStorage.getItem('evasion-booking-draft');if(!raw||!this.session.user()||this.route.snapshot.queryParamMap.get('resume')!=='1')return;sessionStorage.removeItem('evasion-booking-draft');try{const d=JSON.parse(raw);this.form.patchValue(d.form);if(['manual','assistant','concierge'].includes(d.mode))this.mode.set(d.mode);this.kind.set(d.kind);this.selected.set(this.offers().filter(o=>d.ids.includes(o.id)));this.bags.set(d.bags);this.rooms.set(d.rooms);const flight=this.selected().find(o=>o.kind==='Flight');if(flight)await this.loadSeats(flight,{listingId:flight.id,seats:d.outbound,returnSeats:d.returning});}catch{this.reset();}}

 async load(){try{const [d,o,p]=await Promise.all([this.api.get<Destination[]>('destinations'),this.api.get<Offer[]>('market/listings'),this.api.get<Partner[]>('market/partners')]);this.dest.set(d);this.offers.set(o);this.partners.set(p);this.rooms.set(this.minimumRooms());const id=this.route.snapshot.queryParamMap.get('proposal');if(id&&this.session.user())await this.loadProposal(id);else await this.restoreDraft();}catch(e){this.error.set(message(e));}finally{this.loading.set(false);}}
 async loadProposal(id:string){const reqs=await this.api.get<{id:string;received:boolean;response:string;proposalListingIds:string[]}[]>('market/journey-requests');const request=reqs.find(r=>r.id===id&&!r.received);if(!request)return;this.selected.set(this.offers().filter(o=>request.proposalListingIds.includes(o.id)&&o.slug===this.form.controls.slug.value));this.rooms.set(this.minimumRooms());const flight=this.selected().find(o=>o.kind==='Flight');if(flight)await this.loadSeats(flight);this.suggestion.set('Professional proposal: '+request.response);this.kind.set('Review');}
 changed(){this.key=crypto.randomUUID();this.receipt.set(null);this.error.set('');}
 reset(){this.selected.set([]);this.suggestion.set('');this.resetFlight();this.rooms.set(this.minimumRooms());this.changed();}
 resetFlight(){this.seatGeneration++;this.seatMap.set(null);this.outSeats.set([]);this.returnSeats.set([]);this.bags.set(0);}
 minimumRooms(){return Math.max(1,Math.ceil((this.form.controls.travelers.value||1)/2));}
 roomOptions(){return Array.from({length:Math.max(0,(this.form.controls.travelers.value||1)-this.minimumRooms()+1)},(_,i)=>i+this.minimumRooms());}
 visibleOffers(){const f=this.form.getRawValue();const end=new Date(f.date+'T00:00:00Z');if(!Number.isFinite(end.getTime()))return [];end.setUTCDate(end.getUTCDate()+Math.max(0,f.nights-1));const returnDate=new Date(f.date+'T00:00:00Z');returnDate.setUTCDate(returnDate.getUTCDate()+Math.max(0,f.nights));return this.offers().filter(o=>o.slug===f.slug&&(o.kind===this.kind()||(this.kind()==='Guide'&&o.kind==='Package'))&&o.from<=f.date&&(o.kind==='Hotel'?end.toISOString().slice(0,10):o.kind==='Flight'?returnDate.toISOString().slice(0,10):f.date)<=o.until);}
 isSelected(o:Offer){return this.selected().some(s=>s.id===o.id);}
 hasKind(k:string){return this.selected().some(o=>o.kind===k||(k==='Guide'&&o.kind==='Package'));}
 stepTitle(){return ({Flight:'Find your flight',Hotel:'Find your perfect stay',Experience:'Explore the destination',Guide:'Find a local expert'} as Record<string,string>)[this.kind()]||'Review';}
 advance(n:number){const i=this.steps.findIndex(k=>k.value===this.kind());this.kind.set(this.steps[Math.max(0,Math.min(this.steps.length-1,i+n))].value);}
 toggle(o:Offer){
  this.changed();const remove=this.isSelected(o);
  this.selected.update(s=>remove?s.filter(x=>x.id!==o.id):[...s.filter(x=>!['Flight','Hotel'].includes(o.kind)||x.kind!==o.kind),o]);
  if(o.kind==='Hotel')this.rooms.set(this.minimumRooms());
  if(o.kind==='Flight'){this.resetFlight();if(!remove)void this.loadSeats(o);}
 }
 async loadSeats(o:Offer,chosen?:Selection){const generation=++this.seatGeneration;try{const map=await this.api.get<SeatMap>('market/seats/'+o.id+'?date='+encodeURIComponent(this.form.controls.date.value)+'&nights='+this.form.controls.nights.value);if(generation!==this.seatGeneration)return;this.seatMap.set(map);if(chosen){this.outSeats.set(chosen.seats||[]);this.returnSeats.set(chosen.returnSeats||[]);}else this.autoSeats();}catch(e){if(generation===this.seatGeneration)this.error.set(message(e));}}
 autoSeats(){const m=this.seatMap();if(!m)return;const count=this.form.controls.travelers.value;this.outSeats.set(m.outbound.slice(0,count));this.returnSeats.set(m.inbound.slice(0,count));this.changed();}
 seatSelected(s:string){return (this.leg()==='outbound'?this.outSeats():this.returnSeats()).includes(s);}
 seatFree(s:string){const map=this.seatMap();return !!map&&(this.leg()==='outbound'?map.outbound:map.inbound).includes(s);}
 pickSeat(s:string){const state=this.leg()==='outbound'?this.outSeats:this.returnSeats;if(!this.seatFree(s))return;const current=state();if(current.includes(s))state.set(current.filter(x=>x!==s));else if(current.length<this.form.controls.travelers.value)state.set([...current,s]);else state.set([...current.slice(1),s]);this.changed();}
 setBags(event:Event){const input=event.target as HTMLInputElement;this.bags.set(Math.max(0,Math.min(this.form.controls.travelers.value*2,Math.trunc(Number(input.value)||0))));input.value=String(this.bags());this.changed();}
 setRooms(event:Event){this.rooms.set(Number((event.target as HTMLSelectElement).value));this.changed();}
 line(o:Offer){const f=this.form.getRawValue();return o.kind==='Hotel'?o.price*this.rooms()*f.nights:o.price*f.travelers+(o.kind==='Flight'?35*this.bags():0);}
 coLines(){const ic:Record<string,string>={Flight:'plane',Hotel:'bed',Activity:'pin',Guide:'map',Package:'trips'};return this.selected().map(o=>({icon:ic[o.kind]||'tag',label:o.title.split(' · ')[1]||o.title,sub:o.kind+' · '+this.detail(o),amount:this.line(o)}));}
 total(){return this.selected().reduce((sum,o)=>sum+this.line(o),0);}
 detail(o:Offer){if(o.kind==='Hotel')return this.rooms()+' room(s) · '+this.form.controls.nights.value+' nights';if(o.kind==='Flight')return 'Out: '+(this.outSeats().join(', ')||'—')+' / Return: '+(this.returnSeats().join(', ')||'—')+' · '+this.bags()+' checked bag(s)';return this.form.controls.travelers.value+' traveler(s)';}
 validTrip(){const f=this.form;return f.controls.date.valid&&f.controls.travelers.valid&&f.controls.nights.valid&&f.controls.date.value>=this.today;}
 async recommend(){
  if(!this.validTrip()||this.form.controls.budget.invalid){this.error.set('Enter valid dates, traveler count and budget.');return;}
  this.busy.set(true);this.error.set('');try{const f=this.form.getRawValue();const s=await this.api.send<Suggestion>('POST','market/suggest',f);this.selected.set(this.offers().filter(o=>s.listingIds.includes(o.id)));this.resetFlight();this.rooms.set(s.selections.find(x=>x.rooms)?.rooms||this.minimumRooms());const flight=this.selected().find(o=>o.kind==='Flight');if(flight)await this.loadSeats(flight,s.selections.find(x=>x.listingId===flight.id));this.suggestion.set(s.explanation);this.kind.set('Review');this.changed();}catch(e){this.error.set(message(e));}finally{this.busy.set(false);}
 }
 async askPartner(){if(!this.session.user()){this.preserve();await this.router.navigate(['/sign-in'],{queryParams:{next:'/market?resume=1'}});return;}const f=this.form.getRawValue();if(!this.validTrip()||this.form.controls.budget.invalid||!f.partnerId||!f.preferences.trim()){this.error.set('Choose a specialist, budget and travel preferences.');return;}this.busy.set(true);try{const w=this.world();await this.api.send('POST','market/journey-requests',w?{...f,preferences:'Destination: '+w.name+', '+w.country+'. '+f.preferences}:f);this.requestSent.set(true);this.error.set('');}catch(e){this.error.set(message(e));}finally{this.busy.set(false);}}
 print(){window.print();}
 async checkout(payment='Card'){
  if(!this.session.user()){this.preserve();await this.router.navigate(['/sign-in'],{queryParams:{next:'/market?resume=1'}});return;}
  if(!this.validTrip()){this.error.set('Enter valid dates and traveler count.');return;}
  const f=this.form.getRawValue(),flight=this.selected().find(o=>o.kind==='Flight'),hotel=this.selected().find(o=>o.kind==='Hotel');
  if(flight&&(this.outSeats().length!==f.travelers||this.returnSeats().length!==f.travelers)){this.kind.set('Flight');this.error.set('Select one outbound and return seat per traveler.');return;}
  const selections:Selection[]=[];if(flight)selections.push({listingId:flight.id,seats:this.outSeats(),returnSeats:this.returnSeats(),checkedBags:this.bags()});if(hotel)selections.push({listingId:hotel.id,rooms:this.rooms()});
  this.busy.set(true);this.error.set('');try{const result=await this.api.send<Booking>('POST','market/checkout',{...f,requestKey:this.key,listingIds:this.selected().map(o=>o.id),expectedTotal:this.total(),selections,payment});this.receipt.set(result);this.paidWith.set(payment);window.scrollTo({top:0});this.selected.set([]);this.resetFlight();this.key=crypto.randomUUID();}catch(e){this.error.set(message(e));}finally{this.busy.set(false);}
 }
}
