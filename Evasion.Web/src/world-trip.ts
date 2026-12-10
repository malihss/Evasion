import {LOC} from './i18n';
import type {CoLine} from './payment';
import {Component,EventEmitter,Input,OnChanges,Output,inject,signal,computed} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {Api,Icon,Session,message} from './core';
import {Checkout} from './payment';
import {SignInGate} from './travel-tabs';
import type {Offer as FlightOffer,FlightTicket} from './flights';
import type {Poi} from './poi-map';

/** A destination anywhere in the world: one of the curated journeys (slug) or a place from the atlas / world search. */
export interface TripPlace{name:string;country:string;lat:number;lon:number;slug?:string}
interface AtlasPlace{name:string;country:string;continent:string;lat:number;lon:number;image:string|null}
interface WorldHit{name:string;country:string;kind:string;lat:number;lon:number;label:string}
export interface Airport{code:string;name:string;city:string|null;kind:string;lat:number|null;lon:number|null}
export interface RoomOffer{offerId:string;room:string;board:string;refundable:boolean;total:number;currency:string;perNight:number}
export interface Hotel{id:string;name:string;address:string;lat:number;lon:number;distanceKm:number;stars:number|null;rating:number|null;reviews:number|null;photo:string|null;offers:RoomOffer[]}
interface Stay{reference:string;hotelName:string;room:string;total:number;currency:string}
interface Traveler{title:string;givenName:string;familyName:string;bornOn:string;gender:string;email:string;phone:string}

/** Searchable destination field: curated journeys, ~280 atlas destinations, then any place on Earth. */
@Component({selector:'ev-dest-picker',standalone:true,imports:[FormsModule,Icon],template:`
<div class="dest-picker">
 <input [ngModel]="text" (ngModelChange)="type($event)" (focus)="open.set(true)" (blur)="close()" placeholder="Any city, island or country" autocomplete="off" aria-label="Destination">
 @if(open()&&hits().length){<ul class="dest-list" role="listbox">@for(h of hits();track $index){<li role="option" (mousedown)="pick(h)">
  <ev-icon [name]="h.slug?'star':'pin'"/><span><b>{{h.name}}</b><small>{{h.country}}@if(h.slug){ · Évasion journey}</small></span></li>}</ul>}
</div>`})
export class DestPicker implements OnChanges{
 private api=inject(Api);
 @Input() value:TripPlace|null=null;@Input() curated:{slug:string;name:string;country:string}[]=[];
 @Output() chosen=new EventEmitter<TripPlace>();
 text='';open=signal(false);private atlas:AtlasPlace[]=[];private world=signal<WorldHit[]>([]);private q=signal('');private timer:any;private gen=0;
 constructor(){void this.api.get<AtlasPlace[]>('world/atlas').then(a=>this.atlas=a).catch(()=>undefined);}
 ngOnChanges(){if(this.value)this.text=this.value.name+(this.value.country?', '+this.value.country:'');}
 hits=computed(()=>{const t=fold(this.q());const cur:TripPlace[]=this.curated.map(c=>{const a=this.atlas.find(x=>fold(x.name)===fold(c.name));return {name:c.name,country:c.country,slug:c.slug,lat:a?.lat??0,lon:a?.lon??0};});
  const atl:TripPlace[]=this.atlas.filter(a=>!this.curated.some(c=>fold(c.name)===fold(a.name))).map(a=>({name:a.name,country:a.country,lat:a.lat,lon:a.lon}));
  const match=(p:TripPlace)=>!t||fold(p.name+' '+p.country).includes(t);
  const list=[...cur.filter(match),...atl.filter(match)];
  for(const w of this.world())if(!list.some(p=>fold(p.name)===fold(w.name)&&fold(p.country)===fold(w.country)))list.push({name:w.name,country:w.country,lat:w.lat,lon:w.lon});
  return list.slice(0,t?14:40);});
 type(v:string){this.text=v;this.q.set(v);this.open.set(true);clearTimeout(this.timer);this.world.set([]);const g=++this.gen;
  if(v.trim().length>=3)this.timer=setTimeout(async()=>{try{const r=await this.api.get<WorldHit[]>('world/search?q='+encodeURIComponent(v.trim()));if(g===this.gen)this.world.set(r.filter(x=>x.kind!=='Country'));}catch{}},350);}
 pick(p:TripPlace){this.text=p.name+', '+p.country;this.q.set('');this.open.set(false);this.chosen.emit(p);}
 close(){setTimeout(()=>{this.open.set(false);this.q.set('');},150);}
}

/** "Build it myself" for any destination: real flights (Duffel), real hotels (Nuitée) and real places (OpenStreetMap). */
@Component({selector:'ev-world-trip',standalone:true,imports:[FormsModule,RouterLink,Icon,Checkout,SignInGate],template:`
<div class="booking-grid" [class.paying]="step()==='review'&&signedIn()&&!!(flight()||room())"><article>
<div class="booking-steps" aria-label="Booking steps">@for(k of steps;track k.v;let i=$index){<button [class.active]="step()===k.v" (click)="step.set(k.v)"><span>{{i+1}}</span>{{k.l}} @if(done(k.v)){<b>✓</b>}</button>}</div>

@if(step()==='flight'){
 <div class="section-head compact"><div><p class="overline">Real airlines · {{origin}} → {{airport()?.code||'…'}}</p><h2>Find your flight</h2></div><span class="muted">{{flights().length}} options</span></div>
 @if(flightBusy()){<div class="skeleton" aria-label="Searching flights"></div>}
 @else if(flightError()){<p class="empty">{{flightError()}}</p>}
 @else{
  <div class="fare-filters"><div class="chips"><span class="muted">Stops</span>@for(x of [{v:-1,l:'Any'},{v:0,l:'Direct'},{v:1,l:'Up to 1 stop'}];track x.v){<button type="button" class="chip" [class.on]="stops()===x.v" (click)="stops.set(x.v);limit.set(10)">{{x.l}}</button>}</div></div>
  @for(o of shownFlights();track o.id){<section class="offer-card wt-flight" [class.selected-offer]="flight()?.id===o.id">
   <div class="wt-air">@if(o.logo){<img [src]="o.logo" alt="">}<b>{{o.airline}}</b></div>
   <div class="wt-legs">@for(s of o.slices;track $index){<div><b>{{time(s.departingAt)}}</b> {{s.from}} <span class="muted">— {{dur(s.duration)}} · {{s.stops?s.stops+' stop'+(s.stops>1?'s':''):'Direct'}} —</span> <b>{{time(s.arrivingAt)}}</b> {{s.to}} <small class="muted">{{day(s.departingAt)}}</small></div>}</div>
   <div class="offer-price"><strong>{{money(o.total,o.currency)}}</strong><small>{{travelers}} traveler(s)</small><button [class.outline]="flight()?.id===o.id" (click)="flight.set(flight()?.id===o.id?null:o)">{{flight()?.id===o.id?'Remove':'Select'}}</button></div>
  </section>}@empty{<p class="empty">No flight found for these dates. Try other dates.</p>}
  @if(filteredFlights().length>limit()){<div class="more-row"><button class="btn outline" (click)="limit.set(limit()+10)">Show more flights ({{filteredFlights().length-limit()}} left)</button></div>}
 }}

@if(step()==='stay'){
 <div class="section-head compact"><div><p class="overline">Real hotels · {{place.name}}</p><h2>Find your perfect stay</h2></div><span class="muted">{{hotels().length}} hotels</span></div>
 @if(hotelBusy()){<div class="skeleton" aria-label="Searching hotels"></div>}
 @else if(hotelError()){<p class="empty">{{hotelError()}}</p>}
 @else{@for(h of hotels().slice(0,hotelLimit());track h.id){<section class="offer-card wt-hotel" [class.selected-offer]="room()?.hotel?.id===h.id">
   <div class="offer-picture">@if(h.photo){<img [src]="h.photo" alt="" loading="lazy">}</div>
   <div class="offer-info"><small>@if(h.stars){{{stars(h.stars)}} · }{{h.distanceKm.toFixed(1)}} km from centre@if(h.rating){ · {{h.rating}}/10}</small><h3>{{h.name}}</h3><p>{{h.address}}</p>
    @for(r of h.offers.slice(0,3);track r.offerId){<div class="wt-room"><span>{{r.room}} <small class="muted">· {{r.board}} · {{r.refundable?'Free cancellation':'Non-refundable'}}</small></span><b>{{money(r.total,r.currency)}}</b><button [class.outline]="room()?.offer?.offerId===r.offerId" (click)="pickRoom(h,r)">{{room()?.offer?.offerId===r.offerId?'Remove':'Select'}}</button></div>}
   </div></section>}@empty{<p class="empty">No hotel with free rooms for these dates.</p>}
  @if(hotels().length>hotelLimit()){<div class="more-row"><button class="btn outline" (click)="hotelLimit.set(hotelLimit()+10)">Show more hotels ({{hotels().length-hotelLimit()}} left)</button></div>}}
}

@if(step()==='activities'){
 <div class="section-head compact"><div><p class="overline">OpenStreetMap · {{place.name}}</p><h2>Things to see &amp; do</h2></div><span class="muted">{{sights().length}} places</span></div>
 @if(poiBusy()){<div class="skeleton"></div>}
 @else{<div class="wt-sights">@for(p of sights();track p.id){<label class="wt-sight" [class.on]="picked(p)"><input type="checkbox" [checked]="picked(p)" (change)="togglePoi(p)"><span><b>{{p.name}}</b><small>{{p.type}} · {{p.distanceKm.toFixed(1)}} km@if(p.openingHours){ · {{p.openingHours}}}</small></span></label>}@empty{<p class="empty">No sights found nearby.</p>}</div>
 <p class="muted">Activities are added to your itinerary for free; entrance fees are paid on site.</p>}
}

@if(step()==='review'){
 @if(result();as r){
 <section class="panel print-receipt" role="status"><div class="rc-head"><span class="ticket-ok"><ev-icon name="check"/></span><div><p class="overline">Payment accepted</p><h2>Your trip to {{place.name}} is booked</h2><p class="muted">Everything is in My bookings.</p></div></div>
  <table class="rc-table"><tbody>
   @if(r.ticket;as t){<tr><td>Flight · {{t.airline}} <small>{{t.route}} · airline reference {{t.bookingReference}}</small></td><td>{{money(t.total,t.currency)}}</td></tr>}
   @if(r.stay;as s){<tr><td>Hotel · {{s.hotelName}} <small>{{s.room}} · reference {{s.reference}}</small></td><td>{{money(s.total,s.currency)}}</td></tr>}
   @for(p of pois();track p.id){<tr><td>Activity · {{p.name}} <small>Pay on site</small></td><td>—</td></tr>}
  </tbody></table>
  @if(r.problem){<p role="alert">{{r.problem}}</p>}
  <p class="muted rc-demo">Demonstration booking: no ticket was issued, no room was reserved and nothing was charged.</p>
  <div class="actions no-print"><button class="outline" (click)="print()">Print receipt</button><a class="btn gold-btn" routerLink="/bookings">My bookings</a><a class="btn outline" routerLink="/ask" [queryParams]="{place:place.name,country:place.country,lat:place.lat,lon:place.lon}">Ask a guide for {{place.name}}</a></div>
 </section>}
 @else{
 <section class="panel"><p class="overline">Review &amp; pay</p><h2>Ready to go?</h2><p>{{place.name}}, {{place.country}} · {{travelers}} traveler(s) · {{nights}} nights · {{date}} → {{back()}}</p>
  @if(!signedIn()&&(flight()||room())){<ev-signin-gate title="Sign in to book this trip" text="Create a free account or sign in. You will come back to this page; your destination, dates and travelers are kept."/>}
  @if(!flight()&&!room()){<div class="empty-state"><ev-icon name="tag"/><h3>Nothing selected yet</h3><p>Choose a flight or a hotel first.</p><button class="gold-btn" (click)="step.set('flight')">Choose a flight</button></div>}
 </section>
 @if(signedIn()&&(flight()||room())){
 <section class="panel"><h3>Travelers</h3><p class="muted">Names exactly as on the passport.@if(!flight()){ Only the lead guest is needed for the hotel.}</p>
  @for(t of people();track $index){<div class="wt-traveler"><b>Traveler {{$index+1}}</b><div class="formgrid">
   <label>Title<select [(ngModel)]="t.title"><option value="mr">Mr</option><option value="ms">Ms</option><option value="mrs">Mrs</option></select></label>
   <label>First name<input [(ngModel)]="t.givenName" required></label><label>Last name<input [(ngModel)]="t.familyName" required></label>
   @if(flight()){<label>Date of birth<input type="date" [(ngModel)]="t.bornOn"></label><label>Gender<select [(ngModel)]="t.gender"><option value="f">Female</option><option value="m">Male</option></select></label>}
   @if($index===0){<label>Email<input type="email" [(ngModel)]="t.email"></label><label>Phone<input [(ngModel)]="t.phone" placeholder="+212600000000"></label>}
  </div></div>}
 </section>
 <ev-checkout [lines]="coLines()" [total]="total()" [currency]="currency()" [busy]="busy()" (paid)="pay($event)"/>}}
}
@if(error()){<p role="alert" class="booking-alert">{{error()}}</p>}

@if(step()!=='review'){<div class="step-actions"><button class="outline" [disabled]="step()==='flight'" (click)="move(-1)">← Previous</button><button (click)="move(1)">Next step →</button></div>}
</article>
<aside class="panel booking-summary"><p class="overline">Your journey</p><h3>{{place.name}}</h3>
 @if(flight();as f){<div class="summary-line"><div><small>Flight</small><strong>{{f.airline}}</strong><span>{{f.slices[0].from}} → {{f.slices[0].to}} · round trip</span></div><b>{{money(f.total,f.currency)}}</b></div>}
 @if(room();as r){<div class="summary-line"><div><small>Stay</small><strong>{{r.hotel.name}}</strong><span>{{r.offer.room}} · {{nights}} nights</span></div><b>{{money(r.offer.total,r.offer.currency)}}</b></div>}
 @for(p of pois();track p.id){<div class="summary-line"><div><small>Activity</small><strong>{{p.name}}</strong></div><b>—</b></div>}
 @if(!flight()&&!room()&&!pois().length){<p>Your selected services will appear here.</p>}
 <div class="total"><span>Total {{currency()}}</span><strong>{{money(total(),currency())}}</strong></div>
 @if(step()!=='review'&&!result()){<button class="gold-btn" [disabled]="!flight()&&!room()" (click)="step.set('review')">Review &amp; pay <ev-icon name="arrow"/></button>}
 <p class="muted wt-note">Live test inventory from Duffel and Nuitée.</p>
</aside></div>`})
export class WorldTrip implements OnChanges{
 private api=inject(Api);private session=inject(Session);signedIn=()=>!!this.session.user();
 @Input({required:true}) place!:TripPlace;@Input() date='';@Input() nights=3;@Input() travelers=2;
 /** A ready-made selection (from the AI assistant): opens directly on Review. */
 @Input() preset:{flight:FlightOffer|null;room:{hotel:Hotel;offer:RoomOffer}|null;pois:Poi[]}|null=null;
 @Input() origin='CMN';
 steps=[{v:'flight',l:'Flights'},{v:'stay',l:'Stay'},{v:'activities',l:'Activities'},{v:'review',l:'Review'}];
 step=signal('flight');
 airport=signal<Airport|null>(null);flights=signal<FlightOffer[]>([]);flight=signal<FlightOffer|null>(null);flightBusy=signal(false);flightError=signal('');stops=signal(-1);limit=signal(10);
 hotels=signal<Hotel[]>([]);room=signal<{hotel:Hotel;offer:RoomOffer}|null>(null);hotelBusy=signal(false);hotelError=signal('');hotelLimit=signal(10);
 sights=signal<Poi[]>([]);pois=signal<Poi[]>([]);poiBusy=signal(false);
 people=signal<Traveler[]>([]);busy=signal(false);error=signal('');result=signal<{ticket:FlightTicket|null;stay:Stay|null;problem:string}|null>(null);
 private gen=0;
 filteredFlights=computed(()=>this.flights().filter(o=>this.stops()<0||o.slices.every(s=>s.stops<=this.stops())));
 shownFlights=computed(()=>this.filteredFlights().slice(0,this.limit()));
 currency=computed(()=>this.flight()?.currency||this.room()?.offer.currency||'EUR');
 coLines=computed(()=>{const f=this.flight(),r=this.room(),out:CoLine[]=[];
  if(f)out.push({icon:'plane',label:'Flight · '+f.airline,sub:f.cabin+' · '+f.passengers+' traveler(s)'+(f.slices.length>1?' · return':''),amount:f.total});
  if(r)out.push({icon:'bed',label:r.hotel.name,sub:this.nights+' night(s) · '+r.offer.room,amount:r.offer.total});
  const n=this.pois().length;if(n)out.push({icon:'pin',label:n+' activit'+(n>1?'ies':'y'),sub:this.pois().slice(0,3).map(p=>p.name).join(', ')+(n>3?'…':'')+' · pay on site',amount:null});return out;});
 total=computed(()=>(this.flight()?.total||0)+(this.room()?.offer.total||0));

 ngOnChanges(){const g=++this.gen;this.flight.set(null);this.room.set(null);this.pois.set([]);this.result.set(null);this.error.set('');this.step.set('flight');this.limit.set(10);this.hotelLimit.set(10);
  const u=this.session.user();this.people.set(Array.from({length:Math.max(1,this.travelers)},(_,i)=>({title:'mr',givenName:i===0&&u?u.displayName.split(' ')[0]:'',familyName:i===0&&u?u.displayName.split(' ').slice(1).join(' '):'',bornOn:'',gender:'m',email:i===0&&u?u.email:'',phone:''})));
  if(this.preset){this.flight.set(this.preset.flight);this.room.set(this.preset.room);this.pois.set(this.preset.pois);this.step.set('review');}
  void this.loadFlights(g);void this.loadHotels(g);void this.loadSights(g);}
 back(){const d=new Date(this.date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+this.nights);return d.toISOString().slice(0,10);}
 private async loadFlights(g:number){this.flightBusy.set(true);this.flightError.set('');this.flights.set([]);this.airport.set(null);
  try{const ap=await findAirport(this.api,this.place);
   if(g!==this.gen)return;
   if(!ap){this.flightError.set('No airport was found near '+this.place.name+'. Fly to a nearby city, then continue with the stay.');return;}
   this.airport.set(ap);
   if(ap.code===this.origin||(this.origin==='CMN'&&ap.code==='CAS')){this.flightError.set(this.place.name+' is your departure city: no flight needed.');return;}
   const offers=await this.api.send<FlightOffer[]>('POST','flights/search',{origin:this.origin,destination:ap.code,departDate:this.date,returnDate:this.back(),adults:this.travelers,cabin:'economy',directOnly:false});
   if(g===this.gen)this.flights.set(offers);
  }catch(e){if(g===this.gen)this.flightError.set(message(e));}finally{if(g===this.gen)this.flightBusy.set(false);}}
 private async loadHotels(g:number){this.hotelBusy.set(true);this.hotelError.set('');this.hotels.set([]);
  try{const r=await this.api.send<Hotel[]>('POST','hotels/search',{lat:this.place.lat,lon:this.place.lon,checkIn:this.date,checkOut:this.back(),adults:this.travelers,rooms:Math.max(1,Math.ceil(this.travelers/2)),radiusKm:8,currency:'EUR'});if(g===this.gen)this.hotels.set(r);}
  catch(e){if(g===this.gen)this.hotelError.set(message(e));}finally{if(g===this.gen)this.hotelBusy.set(false);}}
 private async loadSights(g:number){this.poiBusy.set(true);this.sights.set([]);
  try{const r=await this.api.get<Poi[]>(`world/pois?lat=${this.place.lat}&lon=${this.place.lon}&category=sights`);const latin=(t:string)=>/^[\p{Script=Latin}\d\s'’.,&()-]+$/u.test(t);if(g===this.gen)this.sights.set([...r].sort((a,b)=>(+!!b.wikipedia - +!!a.wikipedia)||(+latin(b.name) - +latin(a.name))||a.distanceKm-b.distanceKm).slice(0,30));}catch{}finally{if(g===this.gen)this.poiBusy.set(false);}}
 done(s:string){return s==='flight'?!!this.flight():s==='stay'?!!this.room():s==='activities'?this.pois().length>0:!!this.result();}
 move(n:number){const i=this.steps.findIndex(x=>x.v===this.step());this.step.set(this.steps[Math.max(0,Math.min(this.steps.length-1,i+n))].v);window.scrollTo({top:0,behavior:'smooth'});}
 pickRoom(h:Hotel,r:RoomOffer){this.room.set(this.room()?.offer.offerId===r.offerId?null:{hotel:h,offer:r});}
 picked(p:Poi){return this.pois().some(x=>x.id===p.id);}
 togglePoi(p:Poi){this.pois.update(l=>l.some(x=>x.id===p.id)?l.filter(x=>x.id!==p.id):[...l,p]);}
 async pay(payment:string){
  const f=this.flight(),h=this.room(),ppl=this.people(),lead=ppl[0];this.error.set('');
  const need=f?ppl:[lead];
  if(need.some(t=>!t.givenName.trim()||!t.familyName.trim())){this.error.set('Enter the first and last name of every traveler.');return;}
  if(f&&ppl.some(t=>!t.bornOn)){this.error.set('Enter the date of birth of every traveler (required by the airline).');return;}
  if(!/^\S+@\S+\.\S+$/.test(lead.email)){this.error.set('Enter a valid email for the lead traveler.');return;}
  if(f&&!/^\+\d{8,15}$/.test(lead.phone.replace(/\s/g,''))){this.error.set('Enter the phone number with the country code, e.g. +212600000000.');return;}
  this.busy.set(true);let ticket:FlightTicket|null=null,stay:Stay|null=null,problem='';
  try{
   if(f)ticket=await this.api.send<FlightTicket>('POST','flights/orders',{offerId:f.id,expectedTotal:f.total,passengers:ppl.map(t=>({...t,email:lead.email,phone:lead.phone.replace(/\s/g,'')}))});
  }catch(e){const m=message(e);if(/select another offer|no longer available|expired/i.test(m)){this.flights.update(l=>l.filter(o=>o.id!==f!.id));this.flight.set(null);this.error.set('The airline no longer sells this fare. Nothing was charged: choose another flight.');this.step.set('flight');}else this.error.set('Flight: '+m);this.busy.set(false);return;}
  try{
   if(h)stay=await this.api.send<Stay>('POST','hotels/orders',{hotelId:h.hotel.id,offerId:h.offer.offerId,expectedTotal:h.offer.total,checkIn:this.date,checkOut:this.back(),adults:this.travelers,rooms:Math.max(1,Math.ceil(this.travelers/2)),currency:h.offer.currency,guestFirstName:lead.givenName.trim(),guestLastName:lead.familyName.trim(),guestEmail:lead.email.trim(),payment});
  }catch(e){problem='Your flight is booked, but the hotel could not be confirmed: '+message(e)+' Choose another hotel in Hotels & stays.';}
  this.result.set({ticket,stay,problem});this.busy.set(false);window.scrollTo({top:0});}
 money(v:number,c:string){return new Intl.NumberFormat(LOC,{style:'currency',currency:c||'EUR'}).format(v);}
 time(s:string){return s.slice(11,16);}
 day(s:string){return new Date(s).toLocaleDateString(LOC,{weekday:'short',day:'numeric',month:'short'});}
 dur(s:string){const x=/^P?(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(s)||[];const h=Number(x[1]||0)*24+Number(x[2]||0);return h+'h'+(x[3]?String(x[3]).padStart(2,'0'):'');}
 stars(n:number){return '★'.repeat(Math.round(n));}
 print(){window.print();}
}

export function fold(t:string){return (t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();}
export function km(a:{lat:number|null;lon:number|null},b:{lat:number;lon:number}){if(a.lat==null||a.lon==null)return 9999;const r=Math.PI/180,dl=(a.lat-b.lat)*r,dn=(a.lon-b.lon)*r,x=Math.sin(dl/2)**2+Math.cos(b.lat*r)*Math.cos(a.lat*r)*Math.sin(dn/2)**2;return 12742*Math.asin(Math.sqrt(x));}

/** The airport (or metropolitan code) to fly to for a place: the city code when the name matches, else the nearest airport within 300 km. */
export async function findAirport(api:Api,place:TripPlace):Promise<Airport|null>{
 const r=await api.get<Airport[]>('flights/airports?q='+encodeURIComponent(place.name));
 const city=r.find(a=>a.kind==='city'&&fold(a.city||a.name)===fold(place.name));
 const near=r.filter(a=>a.kind!=='city'&&km(a,place)<300).sort((a,b)=>km(a,place)-km(b,place))[0];
 if(city||near)return city||near;
 const all=await api.get<Airport[]>('flights/airports?q='+encodeURIComponent(place.country));
 return all.filter(a=>a.kind!=='city'&&km(a,place)<300).sort((a,b)=>km(a,place)-km(b,place))[0]||null;}
