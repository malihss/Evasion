import {LOC} from './i18n';
import {Component,EventEmitter,Input,Output,inject,signal,computed} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute,Router,RouterLink} from '@angular/router';
import {Api,Icon,Session,message,ORIGIN,setOrigin,originText} from './core';

export interface Airport{code:string;name:string;city:string;countryCode:string;kind:string;lat:number|null;lon:number|null}
interface Segment{from:string;to:string;departingAt:string;arrivingAt:string;carrier:string;flightNumber:string;duration:string}
interface Slice{from:string;fromName:string;to:string;toName:string;departingAt:string;arrivingAt:string;duration:string;stops:number;segments:Segment[]}
export interface Offer{id:string;total:number;currency:string;airline:string;airlineCode:string;logo:string|null;expiresAt:string;slices:Slice[];passengers:number;cabin:string}
interface Traveler{title:string;givenName:string;familyName:string;bornOn:string;gender:string;email:string;phone:string}
export interface FlightTicket{id:string;bookingReference:string;airline:string;route:string;departureAt:string;returnAt:string;passengers:number;total:number;currency:string;status:string;refundAmount:number|null;liveMode:boolean;created:string}

export const hm=(iso:string)=>iso?iso.slice(11,16):'';
export const day=(iso:string)=>iso?new Date(iso.slice(0,10)+'T12:00:00').toLocaleDateString(LOC,{weekday:'short',day:'numeric',month:'short'}):'';
export const dur=(iso:string)=>{const m=/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(iso||'');if(!m)return '';const h=Number(m[1]||0)*24+Number(m[2]||0);return (h?h+'h ':'')+(m[3]?m[3]+'m':'');};

/** Airport / city picker with live suggestions from the flight provider. */

@Component({selector:'ev-airport',standalone:true,imports:[FormsModule,Icon],template:`
<label class="ap">{{label}}<div class="ap-box"><ev-icon [name]="icon"/><input [(ngModel)]="text" (ngModelChange)="typed($event)" (focus)="open.set(list().length>0)" (blur)="close()" [placeholder]="placeholder" autocomplete="off" role="combobox" [attr.aria-expanded]="open()">@if(code){<b>{{code}}</b>}</div>
@if(open()){<ul class="ap-list" role="listbox">@for(a of list();track a.code+a.kind){<li role="option" (mousedown)="choose(a)"><ev-icon [name]="a.kind==='city'?'map':'plane'"/><div><b>{{a.city||a.name}}</b><small>{{a.name}}{{a.countryCode?' · '+a.countryCode:''}}</small></div><em>{{a.code}}</em></li>}</ul>}</label>`})
export class AirportField{
 private api=inject(Api);@Input() label='';@Input() icon='plane';@Input() placeholder='City or airport';@Input() code='';@Input() text='';
 @Output() picked=new EventEmitter<Airport>();list=signal<Airport[]>([]);open=signal(false);private timer:any;private gen=0;
 typed(v:string){this.code='';clearTimeout(this.timer);if(v.trim().length<2){this.list.set([]);this.open.set(false);return;}
  this.timer=setTimeout(async()=>{const n=++this.gen;try{const r=await this.api.get<Airport[]>('flights/airports?q='+encodeURIComponent(v.trim()));if(n===this.gen){this.list.set(r);this.open.set(r.length>0);}}catch{this.list.set([]);}},280);}
 choose(a:Airport){this.code=a.code;this.text=(a.city||a.name)+' ('+a.code+')';this.open.set(false);this.picked.emit(a);}
 close(){setTimeout(()=>this.open.set(false),150);}
}

@Component({standalone:true,imports:[FormsModule,RouterLink,Icon,AirportField],template:`
<section class="booking-banner flights-banner"><div><p class="overline gold">Real airlines · live fares</p><h1>Find your flight</h1><p>Search flights from over 300 airlines and book your ticket in a few steps.</p>
@if(status();as s){@if(s.mode==='test'){<span class="sandbox-tag">Test mode · tickets are not real and nothing is charged</span>}@if(s.mode==='real-fares'){<span class="sandbox-tag real">Real airlines &amp; real fares · booking is a demonstration, no ticket is issued</span>}}</div></section>
<main class="wrap">
@if(status();as s){@if(!s.enabled){
 <div class="empty-state"><ev-icon name="plane"/><h3>Flight booking is not connected yet</h3><p>{{s.reason}} Ask the site administrator to add a Duffel access token. Meanwhile you can still book our curated journeys.</p><a class="btn gold-btn" routerLink="/market">Book a curated journey</a></div>
}@else{
<ol class="flow-steps"><li [class.on]="step()==='search'||step()==='results'" [class.done]="step()==='travelers'||step()==='done'"><span>1</span>Search</li><li [class.on]="step()==='results'" [class.done]="step()==='travelers'||step()==='done'"><span>2</span>Choose a fare</li><li [class.on]="step()==='travelers'" [class.done]="step()==='done'"><span>3</span>Travelers &amp; pay</li><li [class.on]="step()==='done'"><span>4</span>Ticket</li></ol>

@if(step()!=='travelers'&&step()!=='done'){
<form class="panel flight-search" (ngSubmit)="search()">
 <div class="trip-type"><label><input type="radio" name="tt" [value]="true" [(ngModel)]="roundTrip">Round trip</label><label><input type="radio" name="tt" [value]="false" [(ngModel)]="roundTrip">One way</label><label class="direct"><input type="checkbox" name="direct" [(ngModel)]="direct">Direct flights only</label></div>
 <div class="fs-grid">
  <ev-airport label="From" icon="plane" [code]="from.code" [text]="from.text" (picked)="pickFrom($event)"/>
  <ev-airport label="To" icon="pin" [code]="to.code" [text]="to.text" (picked)="to={code:$event.code,text:($event.city||$event.name)+' ('+$event.code+')'}"/>
  <label>Departure<input type="date" name="dep" [(ngModel)]="depart" [min]="today" required></label>
  @if(roundTrip){<label>Return<input type="date" name="ret" [(ngModel)]="ret" [min]="depart||today"></label>}
  <label>Travelers<select name="adults" [(ngModel)]="adults">@for(n of [1,2,3,4,5,6,7,8,9];track n){<option [ngValue]="n">{{n}} adult{{n>1?'s':''}}</option>}</select></label>
  <label>Cabin<select name="cabin" [(ngModel)]="cabin"><option value="economy">Economy</option><option value="premium_economy">Premium economy</option><option value="business">Business</option><option value="first">First</option></select></label>
 </div>
 <button class="gold-btn" [disabled]="busy()"><ev-icon name="search"/>{{busy()?'Searching airlines…':'Search flights'}}</button>
 @if(error()){<p role="alert">{{error()}}</p>}
</form>}

@if(step()==='results'){
 <div class="section-head compact"><div><h2>{{filtered().length}} flight{{filtered().length===1?'':'s'}} found</h2><p class="muted">Prices are for all {{adults}} traveler{{adults>1?'s':''}}, taxes included. Fares are held for a short time only.</p></div>
 <label class="sort">Sort by<select [ngModel]="sort" (ngModelChange)="sortBy=$event"><option value="price">Lowest price</option><option value="duration">Shortest trip</option><option value="depart">Earliest departure</option></select></label></div>
 <div class="fare-filters">
  <div class="chips"><span class="muted">Stops</span>@for(x of stopOptions;track x.v){<button type="button" class="chip" [class.on]="stops()===x.v" (click)="stops.set(x.v);limit.set(20)">{{x.l}}</button>}</div>
  <div class="chips"><span class="muted">Airlines</span><button type="button" class="chip" [class.on]="!airline()" (click)="airline.set('');limit.set(20)">All</button>@for(a of airlines();track a.name){<button type="button" class="chip" [class.on]="airline()===a.name" (click)="airline.set(a.name);limit.set(20)">{{a.name}} <small>{{money(a.min,a.currency)}}</small></button>}</div>
 </div>
 @for(o of sorted();track o.id){<article class="fare">
  <div class="fare-airline">@if(o.logo){<img [src]="o.logo" alt="">}@else{<span class="avatar">{{o.airline.slice(0,1)}}</span>}<b>{{o.airline}}</b></div>
  <div class="fare-slices">@for(s of o.slices;track $index){<div class="fslice"><div><strong>{{hm(s.departingAt)}}</strong><small>{{s.from}} · {{day(s.departingAt)}}</small></div><div class="fline"><small>{{dur(s.duration)}}</small><i></i><small>{{s.stops===0?'Direct':s.stops+' stop'+(s.stops>1?'s':'')}}</small></div><div><strong>{{hm(s.arrivingAt)}}</strong><small>{{s.to}} · {{day(s.arrivingAt)}}</small></div></div>}</div>
  <div class="fare-price"><strong>{{money(o.total,o.currency)}}</strong><small>total</small><button class="gold-btn" (click)="pick(o)">Select</button></div>
 </article>}@empty{<div class="empty-state"><ev-icon name="plane"/><h3>No flight found</h3><p>Try other dates, a nearby airport, or allow connections.</p></div>}
 @if(filtered().length>limit()){<div class="more-row"><button type="button" class="btn outline" (click)="limit.set(limit()+20)">Show more flights ({{filtered().length-limit()}} left)</button></div>}
}

@if(step()==='travelers'){@if(chosen();as o){
<div class="booking-grid">
 <form class="stack" (ngSubmit)="book()">
  <button type="button" class="outline back" (click)="step.set('results')">← Change flight</button>
  @if(!session.user()){<div class="booking-alert">Please <a routerLink="/sign-in" [queryParams]="{next:'/flights'}">sign in</a> to book. Your search will be kept.</div>}
  @for(t of travelers;track $index){<section class="panel"><h3>Traveler {{$index+1}}</h3><p class="muted">Enter names exactly as they appear on the passport.</p>
   <div class="formgrid"><label>Title<select [name]="'ti'+$index" [(ngModel)]="t.title"><option value="mr">Mr</option><option value="ms">Ms</option><option value="mrs">Mrs</option><option value="miss">Miss</option><option value="dr">Dr</option></select></label>
   <label>First name<input [name]="'gn'+$index" [(ngModel)]="t.givenName" required autocomplete="given-name"></label><label>Last name<input [name]="'fn'+$index" [(ngModel)]="t.familyName" required autocomplete="family-name"></label></div>
   <div class="formgrid"><label>Date of birth<input type="date" [name]="'bo'+$index" [(ngModel)]="t.bornOn" required></label><label>Gender (as on passport)<select [name]="'ge'+$index" [(ngModel)]="t.gender"><option value="f">Female</option><option value="m">Male</option></select></label>
   <label>Email<input type="email" [name]="'em'+$index" [(ngModel)]="t.email" required autocomplete="email"></label><label>Phone<input [name]="'ph'+$index" [(ngModel)]="t.phone" placeholder="+212600000000" required autocomplete="tel"></label></div></section>}
  @if(error()){<p role="alert" class="booking-alert">{{error()}}</p>}
  <button class="gold-btn big" [disabled]="busy()||!session.user()">{{busy()?'Booking with the airline…':'Confirm and book · '+money(o.total,o.currency)}}</button>
  @if(status()?.mode==='real-fares'){<p class="muted">This fare is the airline's real current price. Confirming records a demonstration booking: no ticket is issued and nothing is charged.</p>}
  @if(status()?.mode==='test'){<p class="muted">Test mode: the booking is made with the airline's test system and paid from the test balance. No card is needed.</p>}
 </form>
 <aside class="panel booking-summary"><p class="overline">Your flight</p><h3>{{o.airline}}</h3>
  @for(s of o.slices;track $index){<div class="summary-line"><div><strong>{{s.fromName||s.from}} → {{s.toName||s.to}}</strong><span>{{day(s.departingAt)}} · {{hm(s.departingAt)}}–{{hm(s.arrivingAt)}} · {{s.stops===0?'Direct':s.stops+' stop(s)'}}</span>@for(g of s.segments;track $index){<span>{{g.flightNumber}} · {{g.carrier}}</span>}</div></div>}
  <div class="total"><span>Total · {{o.passengers}} traveler(s)</span><strong>{{money(o.total,o.currency)}}</strong></div></aside>
</div>}}

@if(step()==='done'){@if(ticket();as t){
 <div class="ticket"><span class="ticket-ok"><ev-icon name="check"/></span><p class="overline">Booking confirmed</p><h2>Your ticket is booked</h2>
  <p>Booking reference</p><div class="pnr">{{t.bookingReference||'—'}}</div>
  <p class="muted">{{t.airline}} · {{t.route}} · {{t.passengers}} traveler(s) · {{money(t.total,t.currency)}}</p>
  <div class="actions"><a class="btn gold-btn" routerLink="/bookings">See my bookings</a><a class="btn outline" routerLink="/plan">Plan my days</a></div></div>
}}
}}@else{<div class="skeleton"></div>}
</main>`})
export class FlightsPage{
 private api=inject(Api);private route=inject(ActivatedRoute);private router=inject(Router);session=inject(Session);
 hm=hm;day=day;dur=dur;today=new Date().toISOString().slice(0,10);
 status=signal<{enabled:boolean;mode:string;reason:string|null}|null>(null);step=signal<'search'|'results'|'travelers'|'done'>('search');
 busy=signal(false);error=signal('');offers=signal<Offer[]>([]);chosen=signal<Offer|null>(null);ticket=signal<FlightTicket|null>(null);
 from={code:ORIGIN().code,text:originText(ORIGIN())};to={code:'',text:''};roundTrip=true;direct=false;adults=1;cabin='economy';sort='price';
 depart=this.plus(30);ret=this.plus(37);travelers:Traveler[]=[];
 stops=signal(-1);airline=signal('');limit=signal(20);
 stopOptions=[{v:-1,l:'Any'},{v:0,l:'Direct'},{v:1,l:'Up to 1 stop'}];
 filtered=computed(()=>this.offers().filter(o=>(this.stops()<0||o.slices.every(s=>s.stops<=this.stops()))&&(!this.airline()||o.airline===this.airline())));
 sorted=computed(()=>this.filtered().slice(0,this.limit()));
 airlines=computed(()=>{const m=new Map<string,{name:string;min:number;currency:string}>();for(const o of this.offers()){const x=m.get(o.airline);if(!x||o.total<x.min)m.set(o.airline,{name:o.airline,min:o.total,currency:o.currency});}return [...m.values()].sort((a,b)=>a.min-b.min);});
 constructor(){void this.init();}
 private plus(d:number){return new Date(Date.now()+d*864e5).toISOString().slice(0,10);}
 private async init(){
  try{this.status.set(await this.api.get('flights/status'));}catch(e){this.status.set({enabled:false,mode:'off',reason:message(e)});return;}
  const saved=sessionStorage.getItem('ev-flight');if(saved){try{const s=JSON.parse(saved);Object.assign(this,s.form);this.offers.set(s.offers||[]);if(s.chosen){this.chosen.set(s.chosen);this.travelers=s.travelers;this.step.set('travelers');}else if(s.offers?.length)this.step.set('results');}catch{}sessionStorage.removeItem('ev-flight');}
  const q=this.route.snapshot.queryParamMap;const dest=q.get('to');
  if(dest&&this.status()?.enabled){this.to={code:'',text:dest};try{const r=await this.api.get<Airport[]>('flights/airports?q='+encodeURIComponent(dest));const lat=Number(q.get('lat')),lon=Number(q.get('lon'));
   // A metropolitan code (e.g. PAR = all Paris airports) when the city matches, else the nearest airport within 400 km.
   const fold=(t:string)=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   const city=r.find(a=>a.kind==='city'&&fold(a.city||a.name)===fold(dest));
   const near=r.filter(a=>a.kind!=='city'&&dist(a,lat,lon)<400).sort((a,b)=>dist(a,lat,lon)-dist(b,lat,lon))[0];
   const best=city||near;
   if(best)this.to={code:best.code,text:(best.city||best.name)+' ('+best.code+')'};}catch{}}}
 /** Typed text without picking a suggestion: use the provider's first match. */
 private async resolve(f:{code:string;text:string}){if(f.code||!f.text.trim())return f;try{const r=await this.api.get<Airport[]>('flights/airports?q='+encodeURIComponent(f.text.replace(/\(.*\)/,'').trim()));if(r[0])return {code:r[0].code,text:(r[0].city||r[0].name)+' ('+r[0].code+')'};}catch{}return f;}
 money(v:number,c:string){return new Intl.NumberFormat(LOC,{style:'currency',currency:c||'EUR'}).format(v);}
 pickFrom(a:Airport){const city=a.city||a.name;this.from={code:a.code,text:city+' ('+a.code+')'};setOrigin({code:a.code,city});}
 async search(){this.error.set('');this.from=await this.resolve(this.from);this.to=await this.resolve(this.to);if(!this.from.code||!this.to.code){this.error.set('Choose the departure and arrival airports from the suggestions.');return;}
  this.busy.set(true);try{const r=await this.api.send<Offer[]>('POST','flights/search',{origin:this.from.code,destination:this.to.code,departDate:this.depart,returnDate:this.roundTrip&&this.ret?this.ret:null,adults:this.adults,cabin:this.cabin,directOnly:this.direct});
   this.offers.set(r);this.stops.set(-1);this.airline.set('');this.limit.set(20);this.applySort();this.step.set('results');}catch(e){this.error.set(message(e));}finally{this.busy.set(false);}}
 applySort(){const m=(s:string)=>{const x=/^P?(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(s)||[];return Number(x[1]||0)*1440+Number(x[2]||0)*60+Number(x[3]||0);};
  const total=(o:Offer)=>o.slices.reduce((a,s)=>a+m(s.duration),0);
  this.offers.update(l=>[...l].sort((a,b)=>this.sort==='duration'?total(a)-total(b):this.sort==='depart'?a.slices[0].departingAt.localeCompare(b.slices[0].departingAt):a.total-b.total));}
 set sortBy(v:string){this.sort=v;this.applySort();}
 pick(o:Offer){this.chosen.set(o);const u=this.session.user();
  this.travelers=Array.from({length:o.passengers},(_,i)=>({title:'mr',givenName:i===0&&u?u.displayName.split(' ')[0]:'',familyName:i===0&&u?u.displayName.split(' ').slice(1).join(' '):'',bornOn:'',gender:'m',email:i===0&&u?u.email:'',phone:''}));
  this.step.set('travelers');this.error.set('');
  if(!this.session.user())sessionStorage.setItem('ev-flight',JSON.stringify({form:{from:this.from,to:this.to,roundTrip:this.roundTrip,direct:this.direct,adults:this.adults,cabin:this.cabin,depart:this.depart,ret:this.ret},offers:this.offers(),chosen:o,travelers:this.travelers}));
  window.scrollTo({top:0});}
 async book(){const o=this.chosen();if(!o)return;this.error.set('');this.busy.set(true);
  try{this.ticket.set(await this.api.send<FlightTicket>('POST','flights/orders',{offerId:o.id,expectedTotal:o.total,passengers:this.travelers}));this.step.set('done');window.scrollTo({top:0});}
  catch(e){this.error.set(message(e));}finally{this.busy.set(false);}}
}
function dist(a:Airport,lat:number,lon:number){if(a.lat==null||a.lon==null||!isFinite(lat)||!isFinite(lon))return 9999;const r=Math.PI/180,dl=(a.lat-lat)*r,dn=(a.lon-lon)*r,x=Math.sin(dl/2)**2+Math.cos(lat*r)*Math.cos(a.lat*r)*Math.sin(dn/2)**2;return 12742*Math.asin(Math.sqrt(x));}
