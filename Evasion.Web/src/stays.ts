import {LOC} from './i18n';
import {Component,ElementRef,OnDestroy,ViewChild,inject,signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute,Router,RouterLink} from '@angular/router';
import * as L from 'leaflet';
import {Api,Icon,Session,message} from './core';
import {Checkout} from './payment';
import {SignInGate} from './travel-tabs';
import {WorldPlace} from './world';

interface RoomOffer{offerId:string;room:string;board:string;refundable:boolean;freeCancellationUntil:string|null;total:number;currency:string;perNight:number}
interface Hotel{id:string;name:string;address:string;city:string;lat:number;lon:number;distanceKm:number;stars:number|null;rating:number|null;reviews:number|null;photo:string|null;offers:RoomOffer[]}
interface Stay{id:string;reference:string;hotelName:string;address:string;room:string;board:string;refundable:boolean;checkIn:string;checkOut:string;adults:number;rooms:number;guestName:string;total:number;currency:string;payment:string;status:string;demo:boolean}
const iso=(d:Date)=>d.toISOString().slice(0,10);const plus=(n:number)=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d);};

/** Real hotels with real nightly rates around any place; booking is a demonstration. */
@Component({standalone:true,imports:[FormsModule,RouterLink,Icon,Checkout,SignInGate],template:`
<main class="wrap stays">

 <div class="section-head"><div><p class="overline">Plan &amp; book</p><h1>Hotels &amp; stays</h1><p class="muted">Real hotels with their current rates for your dates, on the map.</p></div>
  @if(status();as s){@if(s.mode==='real-rates'){<span class="sandbox-tag real">Real hotels &amp; real rates · booking is a demonstration</span>}@if(s.mode==='sandbox'){<span class="sandbox-tag">Real hotels · test rates (sandbox key)</span>}}</div>

 @if(status()?.mode==='off'){<div class="empty-state"><ev-icon name="bed"/><h3>Hotel rates are not connected yet</h3><p>The agency needs to add its hotel provider key (Nuitée). Meanwhile, real hotels are shown on each destination's live map.</p><a class="btn outline" routerLink="/explore">Browse destinations</a></div>}
 @else{
 <form class="stay-search panel" (ngSubmit)="search()">
  <label class="ss-where">Destination<div class="ss-ac"><input name="place" [(ngModel)]="term" (ngModelChange)="suggest()" placeholder="City, island, neighbourhood…" autocomplete="off">
   @if(suggestions().length){<ul class="ap-list">@for(p of suggestions();track p.id){<li><button type="button" (click)="choose(p)"><ev-icon name="pin"/><span><b>{{p.name}}</b><small>{{p.label}}</small></span></button></li>}</ul>}</div></label>
  <label>Check-in<input type="date" name="in" [(ngModel)]="checkIn" [min]="today"></label>
  <label>Check-out<input type="date" name="out" [(ngModel)]="checkOut" [min]="checkIn"></label>
  <label>Guests<select name="adults" [(ngModel)]="adults">@for(n of [1,2,3,4,5,6,7,8];track n){<option [ngValue]="n">{{n}} adult{{n>1?'s':''}}</option>}</select></label>
  <label>Rooms<select name="rooms" [(ngModel)]="rooms">@for(n of [1,2,3,4];track n){<option [ngValue]="n">{{n}}</option>}</select></label>
  <button class="gold-btn" [disabled]="busy()"><ev-icon name="search"/>Search hotels</button>
 </form>
 @if(error()){<p role="alert" class="booking-alert">{{error()}}</p>}

 @if(booked();as b){<section class="panel print-receipt" role="status"><div class="rc-head"><span class="ticket-ok"><ev-icon name="check"/></span><div><p class="overline">Stay confirmed</p><h2>{{b.hotelName}}</h2><p class="muted">{{b.address}}</p></div></div>
  <div class="rc-grid"><div><small>Reference</small><b class="pnr sm">{{b.reference}}</b></div><div><small>Dates</small><b>{{b.checkIn}} → {{b.checkOut}}</b></div><div><small>Room</small><b>{{b.room}} · {{b.board}}</b></div><div><small>Paid with</small><b>{{b.payment||'—'}}</b></div></div>
  <p class="rc-total">Total <b>{{money(b.total,b.currency)}}</b> · {{b.refundable?'Free cancellation':'Non-refundable'}}</p>
  @if(b.demo){<p class="muted rc-demo">Demonstration booking{{status()?.mode==='real-rates'?' at the hotel’s real rate':' with the provider’s test rate'}}: no reservation was sent to the hotel and nothing was charged.</p>}
  <div class="actions no-print"><a class="btn gold-btn" routerLink="/bookings">My bookings</a><button class="outline" (click)="booked.set(null)">Search again</button></div></section>}

 @else if(picked();as p){<section class="stay-book">
  <button class="outline sm" (click)="picked.set(null)">← Back to results</button>
  <div class="panel stay-sum">@if(p.h.photo){<img [src]="p.h.photo" alt="">}<div><h2>{{p.h.name}}</h2><p class="muted">{{p.h.address}}</p><p><b>{{p.o.room}}</b> · {{p.o.board}} · {{p.o.refundable?'Free cancellation'+(p.o.freeCancellationUntil?' until '+p.o.freeCancellationUntil.slice(0,10):''):'Non-refundable'}}</p><p>{{checkIn}} → {{checkOut}} · {{nights()}} night{{nights()>1?'s':''}} · {{adults}} adult{{adults>1?'s':''}} · {{rooms}} room{{rooms>1?'s':''}}</p></div></div>
  <div class="panel"><h3>Lead guest</h3><div class="formgrid"><label>First name<input [(ngModel)]="first" name="first" autocomplete="given-name"></label><label>Last name<input [(ngModel)]="last" name="last" autocomplete="family-name"></label><label>Email<input type="email" [(ngModel)]="email" name="email" autocomplete="email"></label></div></div>
  @if(signedIn()){<ev-checkout [lines]="[{icon:'bed',label:p.h.name,sub:p.o.room+' · '+nights()+' night(s) · '+p.o.board,amount:p.o.total}]" [total]="p.o.total" [currency]="p.o.currency" [busy]="busy()" (paid)="book($event)"/>}
  @else{<ev-signin-gate title="Sign in to book this room" text="Create a free account or sign in: you will come straight back to your search."/>}
 </section>}

 @else if(hotels().length||busy()){<div class="stay-results">
  <div class="stay-list">@if(busy()){<div class="skeleton" style="height:420px"></div>}
   @for(h of hotels();track h.id){<article class="stay-card" [class.on]="focusId()===h.id" (mouseenter)="focus(h,false)">
    <div class="stay-photo">@if(h.photo&&!broken[h.id]){<img [src]="h.photo" alt="" loading="lazy" (error)="broken[h.id]=true">}@else{<ev-icon name="bed"/>}</div>
    <div class="stay-body"><div class="stay-top"><div><h3>{{h.name}}</h3><small>@if(h.stars){<span class="stars">{{'★'.repeat(h.stars)}}</span> · }{{h.distanceKm.toFixed(1)}} km from centre</small></div>@if(h.rating){<span class="rating"><b>{{h.rating.toFixed(1)}}</b><small>{{h.reviews||0}} reviews</small></span>}</div>
     <p class="muted addr">{{h.address}}</p>
     @for(o of h.offers.slice(0,3);track o.offerId){<div class="stay-offer"><div><b>{{o.room}}</b><small>{{o.board}} · @if(o.refundable){<span class="ok">Free cancellation</span>}@else{Non-refundable}</small></div><div class="stay-price"><b>{{money(o.total,o.currency)}}</b><small>{{money(o.perNight,o.currency)}} / night</small></div><button class="gold-btn sm" (click)="pick(h,o)">Book</button></div>}</div></article>}
   @if(!busy()&&searched()&&!hotels().length){<div class="empty-state"><ev-icon name="bed"/><h3>No availability</h3><p>No hotel has rooms for these dates here. Try other dates or a nearby place.</p></div>}
  </div>
  <div class="stay-map" #map></div>
 </div>}
 @else if(searched()){<div class="empty-state"><ev-icon name="bed"/><h3>No availability</h3><p>No hotel has rooms for these dates here. Try other dates or a nearby place.</p></div>}
 }
</main>`})
export class StaysPage implements OnDestroy{
 private api=inject(Api);private route=inject(ActivatedRoute);private router=inject(Router);private session=inject(Session);signedIn=()=>!!this.session.user();
 @ViewChild('map') set mapEl(e:ElementRef<HTMLDivElement>|undefined){if(e&&!this.map)this.initMap(e.nativeElement);else if(!e&&this.map){this.map.remove();this.map=undefined;}}
 today=plus(0);status=signal<{mode:string}|null>(null);term='';place:{name:string;lat:number;lon:number}|null=null;
 checkIn=plus(30);checkOut=plus(33);adults=2;rooms=1;first='';last='';email='';
 suggestions=signal<WorldPlace[]>([]);hotels=signal<Hotel[]>([]);busy=signal(false);error=signal('');searched=signal(false);focusId=signal('');
 picked=signal<{h:Hotel;o:RoomOffer}|null>(null);booked=signal<Stay|null>(null);
 broken:Record<string,boolean>={};
 nights(){return Math.max(1,Math.round((Date.parse(this.checkOut)-Date.parse(this.checkIn))/864e5));}
 private timer:any;private map?:L.Map;private layer=L.layerGroup();private markers=new Map<string,L.Marker>();
 constructor(){
  void this.api.get<{mode:string}>('hotels/status').then(s=>this.status.set(s)).catch(()=>this.status.set({mode:'off'}));
  const q=this.route.snapshot.queryParamMap;const lat=Number(q.get('lat')),lon=Number(q.get('lon'));
  if(q.get('in'))this.checkIn=q.get('in')!;if(q.get('out'))this.checkOut=q.get('out')!;
  if(q.get('name')&&isFinite(lat)&&isFinite(lon)&&q.get('lat')){this.term=q.get('name')!;this.place={name:this.term,lat,lon};setTimeout(()=>void this.search(),0);}
  const u=this.session.user();if(u){const [f,...l]=u.displayName.split(' ');this.first=f||'';this.last=l.join(' ');this.email=(u as {email?:string}).email||'';}
 }
 ngOnDestroy(){this.map?.remove();}
 money(v:number,c:string){return new Intl.NumberFormat(LOC,{style:'currency',currency:c||'EUR',maximumFractionDigits:0}).format(v);}
 suggest(){this.place=null;clearTimeout(this.timer);const t=this.term.trim();if(t.length<2){this.suggestions.set([]);return;}
  this.timer=setTimeout(async()=>{try{this.suggestions.set((await this.api.get<WorldPlace[]>('world/search?q='+encodeURIComponent(t))).slice(0,6));}catch{this.suggestions.set([]);}},350);}
 choose(p:WorldPlace){this.place={name:p.name,lat:p.lat,lon:p.lon};this.term=p.name;this.suggestions.set([]);}
 async search(){
  this.error.set('');this.booked.set(null);this.picked.set(null);
  if(!this.place){const t=this.term.trim();if(!t){this.error.set('Choose a destination.');return;}
   try{const r=await this.api.get<WorldPlace[]>('world/search?q='+encodeURIComponent(t));if(!r.length){this.error.set('We could not find “'+t+'”.');return;}this.choose(r[0]);}catch(e){this.error.set(message(e));return;}}
  if(!this.checkIn||!this.checkOut||this.checkOut<=this.checkIn){this.error.set('The check-out date must be after check-in.');return;}
  this.busy.set(true);this.searched.set(true);this.hotels.set([]);
  void this.router.navigate([],{queryParams:{name:this.place!.name,lat:this.place!.lat,lon:this.place!.lon,in:this.checkIn,out:this.checkOut},replaceUrl:true});
  try{this.hotels.set(await this.api.send<Hotel[]>('POST','hotels/search',{lat:this.place!.lat,lon:this.place!.lon,checkIn:this.checkIn,checkOut:this.checkOut,adults:this.adults,rooms:this.rooms,radiusKm:6,currency:'EUR'}));this.draw();}
  catch(e){this.error.set(message(e));}finally{this.busy.set(false);}
 }
 pick(h:Hotel,o:RoomOffer){this.picked.set({h,o});window.scrollTo({top:0});}
 async book(payment:string){const p=this.picked();if(!p)return;
  if(!this.first.trim()||!this.last.trim()||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(this.email)){this.error.set('Enter the lead guest’s name and a valid email.');return;}
  this.busy.set(true);this.error.set('');
  try{this.booked.set(await this.api.send<Stay>('POST','hotels/orders',{hotelId:p.h.id,offerId:p.o.offerId,expectedTotal:p.o.total,checkIn:this.checkIn,checkOut:this.checkOut,adults:this.adults,rooms:this.rooms,currency:p.o.currency,guestFirstName:this.first.trim(),guestLastName:this.last.trim(),guestEmail:this.email.trim(),payment}));this.picked.set(null);window.scrollTo({top:0});}
  catch(e){this.error.set(message(e));}finally{this.busy.set(false);}
 }
 focus(h:Hotel,pan=true){this.focusId.set(h.id);const m=this.markers.get(h.id);if(m){m.setZIndexOffset(1000);if(pan)this.map?.panTo(m.getLatLng());}}
 private initMap(el:HTMLElement){this.map=L.map(el,{scrollWheelZoom:false}).setView([this.place?.lat||0,this.place?.lon||0],13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(this.map);
  this.layer.addTo(this.map);setTimeout(()=>{this.map?.invalidateSize();this.draw();},60);}
 private draw(){if(!this.map)return;this.layer.clearLayers();this.markers.clear();const pts:L.LatLngTuple[]=[];
  for(const h of this.hotels()){const o=h.offers[0];pts.push([h.lat,h.lon]);
   const m=L.marker([h.lat,h.lon],{icon:L.divIcon({className:'price-pin',html:'<span>'+this.money(o.total,o.currency)+'</span>',iconSize:[70,28],iconAnchor:[35,14]}),title:h.name})
    .bindPopup('<div class="tm-pop"><b>'+h.name.replace(/[<>&]/g,'')+'</b><span>'+this.money(o.total,o.currency)+' total</span></div>');
   m.on('click',()=>{this.focusId.set(h.id);document.querySelector('.stay-card.on')?.scrollIntoView({behavior:'smooth',block:'center'});});m.addTo(this.layer);this.markers.set(h.id,m);}
  if(pts.length)this.map.fitBounds(L.latLngBounds(pts),{padding:[30,30],maxZoom:15});else if(this.place)this.map.setView([this.place.lat,this.place.lon],13);}
}
