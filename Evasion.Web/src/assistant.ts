import {LOC} from './i18n';
import {Component,computed,inject,signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {Api,Icon,Session,message,ORIGIN,setOrigin,originText} from './core';
import {AirportField,type Airport} from './flights';
import {PlanMap,DAY_COLORS,type MapDay} from './plan-map';
import {DestPicker,WorldTrip,findAirport,km,fold,type Hotel,type RoomOffer,type TripPlace} from './world-trip';
import {SignInGate} from './travel-tabs';
import type {Offer as FlightOffer} from './flights';
import type {Poi} from './poi-map';

const plus=(d:number)=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const addDays=(date:string,n:number)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const hours=(iso:string)=>{const x=/^P?(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(iso)||[];return Number(x[1]||0)*24+Number(x[2]||0)+Number(x[3]||0)/60;};
type Style='value'|'comfort'|'luxury';
interface Day{n:number;date:string;title:string;items:{time:string;text:string;poi?:Poi}[]}
interface Plan{flight:FlightOffer|null;room:{hotel:Hotel;offer:RoomOffer}|null;hotels:{hotel:Hotel;offer:RoomOffer}[];days:Day[];pois:Poi[];total:number;currency:string;notes:string[];airport:string}

/**
 * AI trip assistant: compares real flights (Duffel), hotels (Nuitée) and places (OpenStreetMap) for any destination,
 * then proposes the best combination for the traveler's budget and style, with a day-by-day plan.
 */
@Component({standalone:true,imports:[FormsModule,RouterLink,Icon,DestPicker,WorldTrip,AirportField,PlanMap],template:`
<main class="wrap ai-page">
 @if(!plan()&&!busy()){
 <section class="page-hero ai-hero"><div>
  <p class="overline gold">✦ AI trip assistant</p>
  <h1>Tell us your dream trip.<br>We build it for you.</h1>
  <p>The assistant compares real flights, hotels and places to visit, then proposes the best trip for your budget, with a day-by-day plan and a map.</p>
 </div>
 <ol class="hero-steps"><li><b>1</b>Where, when and your budget</li><li><b>2</b>We compare hundreds of options</li><li><b>3</b>Review your plan and book</li></ol>
 </section>}

 @if(plan()&&!editing()&&!busy()){
 <section class="ai-tripbar" id="ai-form">
  <div><ev-icon name="pin"/><span><small>Destination</small><b>{{place()?.name}}</b></span></div>
  <div><ev-icon name="plane"/><span><small>From</small><b>{{origin().city}}</b></span></div>
  <div><ev-icon name="calendar"/><span><small>Dates</small><b>{{day(date)}} → {{day(back())}}</b></span></div>
  <div><ev-icon name="users"/><span><small>Travelers</small><b>{{travelers}}</b></span></div>
  <div><ev-icon name="wallet"/><span><small>Budget</small><b>{{money(budget,'EUR')}}</b></span></div>
  <button class="outline sm" (click)="editing.set(true)">Edit</button>
 </section>}
 @else if(!busy()){
 <section class="panel ai-form" id="ai-form">
  <div class="ai-grid">
   <label class="span2">Where do you want to go?<ev-dest-picker [value]="place()" (chosen)="place.set($event)"/></label>
   <ev-airport class="span2" label="Flying from" icon="plane" [code]="origin().code" [text]="originText(origin())" (picked)="pickOrigin($event)"/>
   <label>Departure<input [(ngModel)]="date" type="date" [min]="today"></label>
   <label>Nights<input [(ngModel)]="nights" type="number" min="1" max="21"></label>
   <label>Travelers<select [(ngModel)]="travelers">@for(n of [1,2,3,4,5,6];track n){<option [ngValue]="n">{{n}} {{n>1?'travelers':'traveler'}}</option>}</select></label>
   <label>Total budget (€)<input [(ngModel)]="budget" type="number" min="100" step="100"></label>
  </div>
  <div class="ai-choices">
   <div><span class="lbl">Travel style</span><div class="chips">@for(s of styles;track s.v){<button type="button" class="chip" [class.on]="style===s.v" (click)="style=s.v">{{s.l}}<small>{{s.d}}</small></button>}</div></div>
   <div><span class="lbl">Interests</span><div class="chips">@for(i of interestList;track i.v){<button type="button" class="chip" [class.on]="interests.has(i.v)" (click)="toggle(i.v)">{{i.l}}</button>}</div></div>
  </div>
  <div class="ai-go">@if(plan()){<button class="outline" (click)="editing.set(false)">Cancel</button>}<button class="gold-btn big" (click)="build()">✦ {{plan()?'Rebuild my trip':'Build my trip'}}</button></div>
  @if(error()){<p role="alert" class="booking-alert">{{error()}}</p>}
  @if(!plan()){<div class="ai-examples"><span class="muted">Need inspiration?</span><div class="chips">@for(x of examples;track x.name){<button type="button" class="chip" (click)="place.set(x)">{{x.name}}</button>}</div></div>}
 </section>}

 @if(busy()){<section class="panel ai-working" aria-live="polite">
  <div class="ai-spinner"></div><div><h3>Building your trip to {{place()?.name}}…</h3><p class="muted">From {{origin().city}} · {{nights}} nights · {{travelers}} traveler(s)</p>
  <ul>@for(s of progress();track s.t){<li [class.done]="s.done">@if(s.done){<ev-icon name="check"/>}@else{<span class="dot"></span>}{{s.t}}</li>}</ul></div>
 </section>}

 @if(plan();as p){@if(!busy()){
 <section class="ai-result" id="ai-result">
  <div class="ai-banner" [style.backgroundImage]="photo()?'linear-gradient(90deg,#0e1f19f0 0%,#0e1f19b0 45%,#0e1f1930),url('+photo()+')':null">
   <div class="ai-banner-text"><p class="overline gold">✦ Your tailor-made trip</p><h2>{{nights}} nights in {{place()?.name}}</h2>
    <p>{{day(date)}} → {{day(back())}} · {{travelers}} traveler(s) · {{styleName()}}</p>
    <div class="ai-banner-tags">@if(p.flight){<span><ev-icon name="plane"/>{{p.flight.airline}}</span>}@if(p.room){<span><ev-icon name="bed"/>{{p.room.hotel.name}}</span>}<span><ev-icon name="pin"/>{{p.pois.length}} places</span></div></div>
   <div class="ai-banner-total"><small>Total for {{travelers}}</small><strong>{{money(p.total,p.currency)}}</strong>
    <div class="budget-bar"><span [style.width.%]="min(100,p.total/budget*100)" [class.over]="p.total>budget"></span></div>
    <small [class.warn]="p.total>budget">{{p.total<=budget?money(budget-p.total,p.currency)+' under your budget':money(p.total-budget,p.currency)+' over your budget'}}</small>
    <button class="gold-btn" (click)="book()" [disabled]="!p.flight&&!p.room">Book this trip</button></div>
  </div>
  @for(n of p.notes;track n){<p class="ai-note">{{n}}</p>}

  <div class="ai-layout">
   <div class="ai-main">
    <div class="ai-pair">
     <article class="ai-mini">
      <span class="ai-mini-ico"><ev-icon name="plane"/></span>
      @if(p.flight;as f){<div class="ai-mini-body"><small>Flight · {{f.airline}}</small>
       @for(s of f.slices;track $index){<p class="leg"><b>{{s.departingAt.slice(11,16)}}</b> {{s.from}} <i>→</i> <b>{{s.arrivingAt.slice(11,16)}}</b> {{s.to}} <em>{{s.stops?s.stops+' stop'+(s.stops>1?'s':''):'Direct'}} · {{dur(s.duration)}}</em></p>}
       <p class="why">{{flightWhy()}}</p></div><b class="price">{{money(f.total,f.currency)}}</b>}
      @else{<div class="ai-mini-body"><small>Flight</small><p class="muted">No flight needed or found to {{p.airport||place()?.name}}.</p></div>}
     </article>
     <article class="ai-mini">
      @if(p.room;as r){@if(r.hotel.photo){<img class="ai-mini-pic" [src]="r.hotel.photo" alt="">}@else{<span class="ai-mini-ico"><ev-icon name="bed"/></span>}
       <div class="ai-mini-body"><small>Stay · {{nights}} nights</small><b class="ai-mini-title">{{r.hotel.name}}</b>
        <p class="muted">@if(r.hotel.stars){{{stars(r.hotel.stars)}} · }@if(r.hotel.rating){{{r.hotel.rating}}/10 · }{{r.hotel.distanceKm.toFixed(1)}} km from centre</p>
        <p class="muted">{{r.offer.room}} · {{r.offer.refundable?'Free cancellation':'Non-refundable'}}</p>
        @if(p.hotels.length>1){<button class="link-btn" (click)="nextHotel()">Show another hotel</button>}</div><b class="price">{{money(r.offer.total,r.offer.currency)}}</b>}
      @else{<span class="ai-mini-ico"><ev-icon name="bed"/></span><div class="ai-mini-body"><small>Stay</small><p class="muted">No hotel with free rooms for these dates.</p></div>}
     </article>
    </div>

    <section class="ai-plan">
     <div class="ai-plan-head"><h3>Day by day</h3>
      <div class="day-tabs"><button type="button" [class.on]="dayView()===0" (click)="dayView.set(0)">Whole trip</button>@for(d of p.days;track d.n){<button type="button" [class.on]="dayView()===d.n" (click)="dayView.set(d.n)"><i [style.background]="color(d.n)"></i>Day {{d.n}}</button>}</div></div>
     @for(d of p.days;track d.n){@if(!dayView()||dayView()===d.n){
      <article class="ai-day" [style.--c]="color(d.n)">
       <header><span class="ai-day-n">Day {{d.n}}</span><div><small>{{day(d.date)}}</small><b>{{d.title}}</b></div></header>
       <ol>@for(i of d.items;track $index){<li [class.stop]="!!i.poi" [class.on]="i.poi&&focus()===i.poi.id" (click)="i.poi&&show(i.poi,d.n)">
        <time>{{i.time}}</time>
        @if(i.poi){<span class="ai-num" [style.background]="color(d.n)">{{num(i.poi)}}</span>}@else{<span class="ai-dot"><ev-icon [name]="icon(i.text)"/></span>}
        <div><b>{{i.text}}</b>@if(i.poi){<small>{{kind(i.poi)}}@if(i.poi.distanceKm){ · {{i.poi.distanceKm.toFixed(1)}} km from centre}</small>}</div>
        @if(i.poi){<ev-icon class="ai-go-map" name="map"/>}
       </li>}</ol>
      </article>}}
    </section>
   </div>

   <aside class="ai-side">
    <div class="ai-map-card">
     <ev-plan-map [center]="{lat:place()!.lat,lon:place()!.lon,name:place()!.name}" [hotel]="p.room?{lat:p.room.hotel.lat,lon:p.room.hotel.lon,name:p.room.hotel.name}:null" [days]="mapDays()" [day]="dayView()" [focus]="focus()" (picked)="focus.set($event)"/>
     <div class="ai-legend"><span><i class="home">🛏</i>Hotel</span>@for(d of p.days;track d.n){@if(mapDays()[$index]?.pois?.length){<span><i [style.background]="color(d.n)"></i>Day {{d.n}}</span>}}</div>
    </div>
    <div class="ai-price">
     <div><span>Flight</span><b>{{p.flight?money(p.flight.total,p.flight.currency):'—'}}</b></div>
     <div><span>Hotel · {{nights}} nights</span><b>{{p.room?money(p.room.offer.total,p.room.offer.currency):'—'}}</b></div>
     <div><span>Visits</span><b>Pay on site</b></div>
     <div class="tot"><span>Total</span><b>{{money(p.total,p.currency)}}</b></div>
     <button class="gold-btn wide" (click)="book()" [disabled]="!p.flight&&!p.room">Book this trip</button>
     <a class="btn outline wide" routerLink="/ask" [queryParams]="askParams()">Ask a professional to refine it</a>
    </div>
   </aside>
  </div>
 </section>}}

 @if(booking()&&plan();as p){<section id="ai-book" class="ai-book"><h2>Book your trip</h2>
  <ev-world-trip [place]="place()!" [origin]="origin().code" [date]="date" [nights]="nights" [travelers]="travelers" [preset]="{flight:p.flight,room:p.room,pois:p.pois}"/></section>}
</main>`})
export class AssistantPage{
 private api=inject(Api);private route=inject(ActivatedRoute);
 origin=ORIGIN;originText=originText;editing=signal(false);dayView=signal(0);focus=signal('');photo=signal<string|null>(null);
 pickOrigin(a:Airport){setOrigin({code:a.code,city:a.city||a.name});}
 color(n:number){return DAY_COLORS[(n-1)%DAY_COLORS.length];}
 mapDays=computed<MapDay[]>(()=>(this.plan()?.days||[]).map(d=>({n:d.n,pois:d.items.filter(i=>i.poi).map(i=>i.poi!)})));
 num(p:Poi){return (this.plan()?.pois.findIndex(x=>x.id===p.id)??-1)+1;}
 show(p:Poi,n:number){if(this.dayView()&&this.dayView()!==n)this.dayView.set(n);this.focus.set('');setTimeout(()=>this.focus.set(p.id));}
 kind(p:Poi){return p.type||({sights:'Sight',nature:'Nature',restaurants:'Restaurant',cafes:'Café'} as Record<string,string>)[p.category]||'';}
 icon(t:string){return /^(Land|Flight)/.test(t)?'plane':/^Check/.test(t)?'bed':'compass';}
 private async loadPhoto(p:TripPlace){this.photo.set(null);try{const a=await this.api.get<{name:string;country:string;image:string|null}[]>('world/atlas');const hit=a.find(x=>fold(x.name)===fold(p.name)&&(!p.country||fold(x.country)===fold(p.country)))||a.find(x=>fold(x.name)===fold(p.name));
  this.photo.set(hit?.image||(p.slug?'images/'+p.slug+'.jpg':null));}catch{}}
 today=plus(1);date=plus(30);nights=4;travelers=2;budget=2000;style:Style='value';interests=new Set<string>(['sights']);
 place=signal<TripPlace|null>(null);busy=signal(false);error=signal('');plan=signal<Plan|null>(null);booking=signal(false);
 progress=signal<{t:string;done:boolean}[]>([]);private hotelIndex=0;
 styles:{v:Style;l:string;d:string}[]=[{v:'value',l:'Best value',d:'Smart prices'},{v:'comfort',l:'Comfort',d:'Short trips, good hotels'},{v:'luxury',l:'Luxury',d:'The very best'}];
 interestList=[{v:'sights',l:'Culture & sights'},{v:'nature',l:'Nature'},{v:'restaurants',l:'Food'},{v:'cafes',l:'Cafés'}];
 examples:TripPlace[]=[{name:'Lisbon',country:'Portugal',lat:38.7223,lon:-9.1393},{name:'Istanbul',country:'Turkey',lat:41.0082,lon:28.9784},{name:'Rome',country:'Italy',lat:41.9028,lon:12.4964},{name:'Dubai',country:'United Arab Emirates',lat:25.2048,lon:55.2708},{name:'Tokyo',country:'Japan',lat:35.6762,lon:139.6503}];
 styleName=computed(()=>this.styles.find(s=>s.v===this.style)?.l||'');
 constructor(){const q=this.route.snapshot.queryParamMap,lat=Number(q.get('lat')),lon=Number(q.get('lon'));if(q.get('place')&&isFinite(lat)&&isFinite(lon))this.place.set({name:q.get('place')!,country:q.get('country')||'',lat,lon});}
 toggle(v:string){this.interests.has(v)?this.interests.delete(v):this.interests.add(v);if(!this.interests.size)this.interests.add('sights');}
 back(){return addDays(this.date,this.nights);}
 min(a:number,b:number){return Math.min(a,b);}
 private step(i:number){this.progress.update(l=>l.map((s,j)=>j===i?{...s,done:true}:s));}

 async build(){
  const p=this.place();this.error.set('');
  if(!p||(!p.lat&&!p.lon)){this.error.set('Choose a destination from the list.');return;}
  if(!this.date||this.date<this.today){this.error.set('Choose a departure date from tomorrow.');return;}
  if(this.nights<1||this.nights>21){this.error.set('Choose between 1 and 21 nights.');return;}
  if(!(this.budget>=100)){this.error.set('Enter a total budget of at least €100.');return;}
  this.busy.set(true);this.booking.set(false);this.editing.set(false);this.dayView.set(0);this.focus.set('');this.hotelIndex=0;void this.loadPhoto(p);
  this.progress.set([{t:'Finding the nearest airport',done:false},{t:'Comparing real flights',done:false},{t:'Checking hotels with free rooms',done:false},{t:'Picking places to visit',done:false},{t:'Balancing everything with your budget',done:false}]);
  window.scrollTo({top:0,behavior:'smooth'});
  const notes:string[]=[];
  try{
   const hotelsP=this.api.send<Hotel[]>('POST','hotels/search',{lat:p.lat,lon:p.lon,checkIn:this.date,checkOut:this.back(),adults:this.travelers,rooms:Math.max(1,Math.ceil(this.travelers/2)),radiusKm:8,currency:'EUR'}).then(r=>{this.step(2);return r;}).catch(()=>{this.step(2);notes.push('Hotels could not be checked right now.');return [] as Hotel[];});
   const cats=[...this.interests];
   const poisP=Promise.all(cats.map(c=>this.api.get<Poi[]>(`world/pois?lat=${p.lat}&lon=${p.lon}&category=${c}`).catch(()=>[] as Poi[]))).then(r=>{this.step(3);return r.flat();});
   let flights:FlightOffer[]=[];let code='';
   try{const ap=await findAirport(this.api,p);this.step(0);
    if(!ap)notes.push('No airport was found near '+p.name+': the proposal has no flight.');
    else if(ap.code===this.origin().code||(this.origin().code==='CMN'&&ap.code==='CAS'))notes.push(p.name+' is your departure city: no flight needed.');
    else{code=ap.code;const search=(cabin:string)=>this.api.send<FlightOffer[]>('POST','flights/search',{origin:this.origin().code,destination:ap.code,departDate:this.date,returnDate:this.back(),adults:this.travelers,cabin,directOnly:false});
     // Airlines sometimes answer slowly: one more try before giving up.
     try{flights=await search(this.style==='luxury'?'business':'economy');}catch{flights=await search(this.style==='luxury'?'business':'economy');}
     if(!flights.length&&this.style==='luxury'){notes.push('No business-class seats on these dates: economy fares shown.');flights=await this.api.send<FlightOffer[]>('POST','flights/search',{origin:this.origin().code,destination:ap.code,departDate:this.date,returnDate:this.back(),adults:this.travelers,cabin:'economy',directOnly:false});}}
   }catch(e){notes.push('Flights: '+message(e));}
   this.step(0);this.step(1);
   const [hotels,pois]=await Promise.all([hotelsP,poisP]);
   const plan=this.choose(flights,hotels,pois,notes);plan.airport=code;this.step(4);
   this.plan.set(plan);
   setTimeout(()=>document.getElementById('ai-result')?.scrollIntoView({behavior:'smooth',block:'start'}),50);
  }catch(e){this.error.set(message(e));}finally{this.busy.set(false);}
 }

 /** Picks the flight and hotel that best match the style within budget, then lays out the days. */
 private choose(flights:FlightOffer[],hotels:Hotel[],pois:Poi[],notes:string[]):Plan{
  const st=this.style;
  const fScore=(f:FlightOffer)=>{const h=f.slices.reduce((a,s)=>a+hours(s.duration),0),stops=f.slices.reduce((a,s)=>a+s.stops,0);
   return st==='value'?f.total+15*h+40*stops:st==='comfort'?f.total+40*h+150*stops:f.total*.3+80*h+300*stops;};
  const options=hotels.filter(h=>h.offers.length).map(h=>({hotel:h,offer:[...h.offers].sort((a,b)=>a.total-b.total)[0]}));
  const hScore=(o:{hotel:Hotel;offer:RoomOffer})=>{const r=o.hotel.rating??6.5,s=o.hotel.stars??3,d=o.hotel.distanceKm;
   return st==='value'?o.offer.total-r*25+d*8:st==='comfort'?o.offer.total*.6-r*70-s*40+d*15:-(s*120+r*60)+o.offer.total*.15+d*10;};
  const goodEnough=options.filter(o=>st==='value'?(o.hotel.rating??7)>=7:st==='comfort'?(o.hotel.rating??7.5)>=7.8:(o.hotel.stars??0)>=4||(o.hotel.rating??0)>=8.8);
  const pool=(goodEnough.length>=3?goodEnough:options);
  const sortedF=[...flights].sort((a,b)=>fScore(a)-fScore(b)).slice(0,25);
  const cheapestHotel=pool.length?Math.min(...pool.map(o=>o.offer.total)):0;
  let flight=sortedF.find(f=>f.total+cheapestHotel<=this.budget)||null;
  if(!flight&&sortedF.length){flight=[...flights].sort((a,b)=>a.total-b.total)[0];}
  const left=this.budget-(flight?.total||0);
  const ranked=[...pool].sort((a,b)=>hScore(a)-hScore(b));
  const fit=ranked.filter(o=>o.offer.total<=left);
  const hotelsInOrder=fit.length?[...fit,...ranked.filter(o=>!fit.includes(o))]:[...pool].sort((a,b)=>a.offer.total-b.offer.total);
  const room=hotelsInOrder[0]||null;
  const total=(flight?.total||0)+(room?.offer.total||0);
  if(total>this.budget)notes.push('Even the cheapest flight and hotel go over your budget for these dates. Try fewer nights, other dates or a higher budget.');
  const days=this.days(pois,room?.hotel||null,flight);
  return {flight,room,hotels:hotelsInOrder.slice(0,12),days,pois:days.flatMap(d=>d.items.filter(i=>i.poi).map(i=>i.poi!)),total,currency:flight?.currency||room?.offer.currency||'EUR',notes,airport:''};
 }

 private days(pois:Poi[],hotel:Hotel|null,flight:FlightOffer|null):Day[]{
  const center=hotel?{lat:hotel.lat,lon:hotel.lon}:this.place()!;
  const seen=new Set<string>();const uniq=pois.filter(p=>p.name&&!seen.has(p.name)&&seen.add(p.name));
  const rank=(p:Poi)=>(p.wikipedia?0:1)*10+(/^[\p{Script=Latin}\d\s'’.,&()-]+$/u.test(p.name)?0:5)+km(p,center)/3;
  const allVisits=uniq.filter(p=>p.category==='sights'||p.category==='nature').sort((a,b)=>rank(a)-rank(b));
  // Prefer famous places (with a Wikipedia article) when there are enough of them for every day.
  const famous=allVisits.filter(p=>p.wikipedia),need=2*Math.max(1,this.nights-1)+1;
  const visits=famous.length>=need?famous:[...famous,...allVisits.filter(p=>!p.wikipedia)];
  const food=uniq.filter(p=>p.category==='restaurants').sort((a,b)=>rank(a)-rank(b));
  const cafes=uniq.filter(p=>p.category==='cafes').sort((a,b)=>rank(a)-rank(b));
  const out:Day[]=[];const n=this.nights+1;let v=0,f=0,c=0;
  const arrive=flight?.slices[0]?.arrivingAt?.slice(11,16);const leave=flight?.slices[1]?.departingAt?.slice(11,16);
  for(let i=0;i<n;i++){const date=addDays(this.date,i);const items:Day['items']=[];
   if(i===0){if(flight)items.push({time:arrive||'—',text:'Land in '+(flight.slices[0].to)+' and transfer to your hotel'});if(hotel)items.push({time:'',text:'Check in at '+hotel.name});
    if(visits[v])items.push({time:'Evening',text:'First walk: '+visits[v].name,poi:visits[v++]});if(food[f])items.push({time:'Dinner',text:food[f].name,poi:food[f++]});
    out.push({n:i+1,date,title:'Arrival',items});continue;}
   if(i===n-1){if(cafes[c])items.push({time:'Morning',text:'Breakfast at '+cafes[c].name,poi:cafes[c++]});if(hotel)items.push({time:'',text:'Check out'});if(flight)items.push({time:leave||'—',text:'Flight back to '+this.origin().city});
    out.push({n:i+1,date,title:'Departure',items});continue;}
   if(cafes[c])items.push({time:'Morning',text:'Coffee at '+cafes[c].name,poi:cafes[c++]});
   if(visits[v])items.push({time:'Morning',text:visits[v].name,poi:visits[v++]});
   if(food[f])items.push({time:'Lunch',text:food[f].name,poi:food[f++]});
   if(visits[v])items.push({time:'Afternoon',text:visits[v].name,poi:visits[v++]});
   if(food[f]&&this.interests.has('restaurants'))items.push({time:'Dinner',text:food[f].name,poi:food[f++]});
   if(!items.length)items.push({time:'',text:'Free day to explore at your own pace'});
   out.push({n:i+1,date,title:items.find(x=>x.poi)?.poi?.name||'Exploring',items});}
  return out;}

 flightWhy(){const f=this.plan()?.flight;if(!f)return '';const stops=f.slices.reduce((a,s)=>a+s.stops,0);
  return this.style==='value'?'Best balance of price and travel time'+(stops?'':' — and it is direct')+'.':this.style==='comfort'?(stops?'Fewest connections and short travel time for a fair price.':'Direct flights both ways, for an easy trip.'):'The most comfortable option on these dates.';}
 hotelWhy(){const r=this.plan()?.room;if(!r)return '';const bits=[];if(r.hotel.rating&&r.hotel.rating>=8.5)bits.push('excellent guest reviews');else if(r.hotel.rating&&r.hotel.rating>=7.5)bits.push('very good reviews');if(r.hotel.distanceKm<2)bits.push('right in the centre');else if(r.hotel.distanceKm<4)bits.push('close to the centre');if(r.offer.refundable)bits.push('free cancellation');
  return bits.length?'Chosen for its '+bits.join(', ')+'.':'The best option for your budget.';}
 nextHotel(){const p=this.plan();if(!p||p.hotels.length<2)return;this.hotelIndex=(this.hotelIndex+1)%p.hotels.length;const room=p.hotels[this.hotelIndex];
  const total=(p.flight?.total||0)+room.offer.total;this.plan.set({...p,room,total,days:p.days.map(d=>({...d,items:d.items.map(i=>i.text.startsWith('Check in at ')?{...i,text:'Check in at '+room.hotel.name}:i)}))});this.booking.set(false);}
 book(){this.booking.set(true);setTimeout(()=>document.getElementById('ai-book')?.scrollIntoView({behavior:'smooth',block:'start'}),50);}
 edit(){this.editing.set(true);window.scrollTo({top:0,behavior:'smooth'});}
 askParams(){const p=this.place();return p?{place:p.name,country:p.country,lat:p.lat.toFixed(4),lon:p.lon.toFixed(4),date:this.date,nights:this.nights,travelers:this.travelers,budget:this.budget}:{};}
 money(v:number,c:string){return new Intl.NumberFormat(LOC,{style:'currency',currency:c||'EUR',maximumFractionDigits:0}).format(v);}
 dur(s:string){const h=hours(s);return Math.floor(h)+'h'+String(Math.round((h%1)*60)).padStart(2,'0');}
 day(s:string){return new Date(s+'T00:00:00Z').toLocaleDateString(LOC,{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});}
 stars(n:number){return '★'.repeat(Math.round(n));}
}

interface Partner{userId:string;name:string;role:string;biography:string;languages:string}
/** Ask a professional: send a tailor-made trip request to the Évasion Voyages agency or one of its guides. */
@Component({standalone:true,imports:[FormsModule,RouterLink,Icon,DestPicker,SignInGate],template:`
<main class="wrap ask-page">
 <section class="page-hero ask-hero"><div>
  <p class="overline gold">Ask a professional</p>
  <h1>Let our travel designers<br>plan it for you.</h1>
  <p>Tell us about your trip. The Évasion Voyages agency or one of our local guides prepares a personal proposal, free and without commitment.</p>
 </div>
 <ol class="hero-steps"><li><b>1</b>Describe your trip</li><li><b>2</b>A specialist answers within 48 h</li><li><b>3</b>Review and book in My requests</li></ol>
 </section>

 @if(sent();as who){<section class="panel ask-sent"><span class="ticket-ok"><ev-icon name="check"/></span><div><h2>Your request is on its way</h2><p>{{who}} will send you a proposal for {{place()?.name}}. You will find the answer in <b>My requests</b>, and you can book it from there.</p>
  <div class="actions"><a class="btn gold-btn" routerLink="/requests">Go to My requests</a><button class="outline" (click)="sent.set('')">Send another request</button></div></div></section>}
 @else{
 <div class="ask-layout">
 <section class="panel ask-form">
  <h2>1 · Who should plan your trip?</h2>
  @if(!partners().length){<div class="skeleton" style="min-height:120px"></div>}
  <div class="ask-partners">@for(p of partners();track p.userId){<button type="button" class="partner-pick" [class.on]="partnerId===p.userId" (click)="partnerId=p.userId">
   <span class="avatar">{{p.name.slice(0,1)}}</span><span><b>{{p.name}}</b><small>{{p.role==='Agency'?'Travel agency · designs the whole trip':'Local guide · tours & on-site advice'}}</small><small class="muted">{{p.languages}}</small></span>@if(partnerId===p.userId){<ev-icon name="check"/>}</button>}</div>

  <h2>2 · Your trip</h2>
  <div class="ai-grid">
   <label class="span2">Destination<ev-dest-picker [value]="place()" (chosen)="place.set($event)"/></label>
   <label>Departure<input [(ngModel)]="date" type="date" [min]="today"></label>
   <label>Nights<input [(ngModel)]="nights" type="number" min="1" max="60"></label>
   <label>Travelers<input [(ngModel)]="travelers" type="number" min="1" max="50"></label>
   <label>Total budget (€)<input [(ngModel)]="budget" type="number" min="100" step="100"></label>
  </div>

  <h2>3 · Your wishes</h2>
  <div class="chips">@for(w of wishes;track w){<button type="button" class="chip" [class.on]="picked.has(w)" (click)="pick(w)">{{w}}</button>}</div>
  <label>Anything else we should know?<textarea [(ngModel)]="text" rows="4" placeholder="Boutique hotel, a cooking class, a relaxed rhythm, a special occasion…"></textarea></label>
  @if(error()){<p role="alert" class="booking-alert">{{error()}}</p>}
  @if(signedIn()){<div class="ai-go"><span class="muted">Free · no payment now</span><button class="gold-btn big" [disabled]="busy()" (click)="send()">Send my request</button></div>}
  @else{<ev-signin-gate title="Sign in to send your request" text="It is free. Create an account or sign in and you will come back to this form."/>}
 </section>
 <aside class="panel ask-side"><p class="overline">Why ask a professional?</p>
  <ul class="ask-why"><li><ev-icon name="check"/>A real person who knows the destination</li><li><ev-icon name="check"/>Hotels, flights and activities that fit together</li><li><ev-icon name="check"/>Help before and during your trip</li><li><ev-icon name="check"/>You only pay if you book the proposal</li></ul>
  <p class="muted">Prefer to do it yourself? <a routerLink="/market">Use the trip builder</a> or let the <a routerLink="/assistant">AI assistant</a> propose a trip in seconds.</p>
 </aside>
 </div>}
</main>`})
export class AskProPage{
 private api=inject(Api);private route=inject(ActivatedRoute);private session=inject(Session);signedIn=()=>!!this.session.user();
 today=plus(1);date=plus(30);nights=5;travelers=2;budget=2500;text='';partnerId='';picked=new Set<string>();
 wishes=['Culture & history','Food & wine','Nature & hiking','Beach & relax','Romantic','Family friendly','Adventure','Luxury'];
 place=signal<TripPlace|null>(null);partners=signal<Partner[]>([]);busy=signal(false);error=signal('');sent=signal('');
 constructor(){const q=this.route.snapshot.queryParamMap,lat=Number(q.get('lat')),lon=Number(q.get('lon'));
  if(q.get('place')&&isFinite(lat)&&isFinite(lon))this.place.set({name:q.get('place')!,country:q.get('country')||'',lat,lon});
  for(const k of ['date','nights','travelers','budget'] as const){const v=q.get(k);if(v)(this as unknown as Record<string,unknown>)[k]=k==='date'?v:Number(v);}
  if(q.get('partner'))this.partnerId=q.get('partner')!;
  void this.api.get<Partner[]>('market/partners').then(p=>{const list=[...p].sort((a,b)=>(a.role==='Agency'?0:1)-(b.role==='Agency'?0:1));this.partners.set(list);if(!this.partnerId&&list[0])this.partnerId=list[0].userId;}).catch(e=>this.error.set(message(e)));}
 pick(w:string){this.picked.has(w)?this.picked.delete(w):this.picked.add(w);}
 async send(){const p=this.place();this.error.set('');
  if(!this.partnerId){this.error.set('Choose who should plan your trip.');return;}
  if(!p){this.error.set('Choose a destination.');return;}
  if(!this.date||this.date<this.today){this.error.set('Choose a departure date from tomorrow.');return;}
  if(!(this.budget>=100)){this.error.set('Enter a budget of at least €100.');return;}
  const wishes=[...this.picked].join(', ');const prefs=[wishes&&'Wishes: '+wishes,this.text.trim()].filter(Boolean).join('. ')||'No special wishes.';
  this.busy.set(true);
  try{await this.api.send('POST','market/journey-requests',{partnerId:this.partnerId,slug:p.slug||p.name+', '+p.country,date:this.date,travelers:this.travelers,nights:this.nights,budget:this.budget,preferences:'Budget in EUR. '+prefs});
   this.sent.set(this.partners().find(x=>x.userId===this.partnerId)?.name||'Our team');window.scrollTo({top:0,behavior:'smooth'});}
  catch(e){this.error.set(message(e));}finally{this.busy.set(false);}}
}
