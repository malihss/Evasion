import {LOC} from './i18n';
import {AfterViewInit,Component,ElementRef,Input,OnDestroy,ViewChild,computed,inject,signal} from '@angular/core';
import * as L from 'leaflet';
import {Api,Icon} from './core';

export interface MapActivity{id:string;title:string;type:string;estimatedCost:number;startTime:string|null;endTime?:string|null;notes:string|null;bookingUrl?:string|null;placeId?:string|null;assignedToUserId?:string|null;latitude?:number|null;longitude?:number|null}
export interface MapDay{id:string;dayNumber:number;date:string;title?:string|null;activities:MapActivity[]}
export interface MapTrip{name:string;destinationName:string;currency:string;destinationLatitude:number;destinationLongitude:number;days:MapDay[]}

/** One colour per day, readable on the map and distinct from each other. */
export const DAY_COLORS=['#b8862f','#2f6f5e','#9c3f5a','#3b5f9e','#7a5c2e','#5b3f8c','#2d7c8c','#a24f2a','#4f7a2f','#6b6b6b'];
const km=(a:[number,number],b:[number,number])=>{const r=Math.PI/180,dl=(b[0]-a[0])*r,dn=(b[1]-a[1])*r,x=Math.sin(dl/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dn/2)**2;return 12742*Math.asin(Math.sqrt(x));};

interface Stop{a:MapActivity;day:MapDay;order:number;pos:[number,number]|null}

/**
 * Interactive trip map: every activity as a numbered stop, linked in visiting order, one colour per day.
 * Activities without coordinates are located near the destination (OpenStreetMap) and, when the
 * traveler may edit the trip, their position is saved so the map is instant next time.
 */
@Component({selector:'ev-trip-map',standalone:true,imports:[Icon],template:`
<div class="tm">
 <div class="tm-bar">
  <div class="tm-days"><button type="button" [class.on]="day()===0" (click)="show(0)">All days</button>@for(d of trip.days;track d.id){<button type="button" [class.on]="day()===d.dayNumber" (click)="show(d.dayNumber)"><i [style.background]="color(d.dayNumber)"></i>Day {{d.dayNumber}}</button>}</div>
  @if(locating()){<span class="tm-status"><span class="spinner dark"></span>Placing {{locating()}} activit{{locating()>1?'ies':'y'}} on the map…</span>}
 </div>
 <div class="tm-body">
  <div class="tm-map" #map></div>
  <aside class="tm-list">
   @for(d of visibleDays();track d.id){<section>
    <header><i [style.background]="color(d.dayNumber)"></i><div><b>Day {{d.dayNumber}}@if(d.title){ · {{d.title}}}</b><small>{{date(d.date)}} · {{d.activities.length}} stop{{d.activities.length===1?'':'s'}}@if(dayKm(d)>0){ · {{dayKm(d).toFixed(1)}} km}</small></div></header>
    <ol>@for(s of stopsOf(d);track s.a.id){<li [class.off]="!s.pos" (click)="focus(s)"><span class="tm-n" [style.background]="s.pos?color(d.dayNumber):'#c9c2b0'">{{s.order}}</span><div><b>{{s.a.title}}</b><small>@if(s.a.startTime){ {{s.a.startTime.slice(0,5)}} · }{{s.a.type}}@if(!s.pos){ · not found on the map}</small>@if(legKm(s)!==null){<em>{{legKm(s)!.toFixed(1)}} km · ~{{walk(legKm(s)!)}}</em>}</div></li>}
    @empty{<li class="off"><div><small>No activity planned this day.</small></div></li>}</ol>
    @if(routeUrl(d);as u){<a class="tm-route" [href]="u" target="_blank" rel="noopener"><ev-icon name="map"/>Open this day's route with directions ↗</a>}
   </section>}
  </aside>
 </div>
</div>`})
export class TripMap implements AfterViewInit,OnDestroy{
 private api=inject(Api);
 @Input({required:true}) trip!:MapTrip;@Input() path='';@Input() editable=false;
 @ViewChild('map') el!:ElementRef<HTMLDivElement>;
 day=signal(0);locating=signal(0);private found=signal<Record<string,[number,number]|null>>({});
 private map?:L.Map;private layer=L.layerGroup();private markers=new Map<string,L.Marker>();
 visibleDays=computed(()=>this.day()?this.trip.days.filter(d=>d.dayNumber===this.day()):this.trip.days);

 color(n:number){return DAY_COLORS[(n-1)%DAY_COLORS.length];}
 date(d:string){return new Date(d+'T12:00:00').toLocaleDateString(LOC,{weekday:'long',day:'numeric',month:'long'});}
 walk(k:number){const m=Math.round(k/4.5*60);return m<60?m+' min walk':k<15?Math.floor(m/60)+' h '+(m%60)+' min walk':Math.round(k/40*60)+' min by car';}
 pos(a:MapActivity):[number,number]|null{if(a.latitude!=null&&a.longitude!=null)return [a.latitude,a.longitude];return this.found()[a.id]??null;}
 stopsOf(d:MapDay):Stop[]{return d.activities.map((a,i)=>({a,day:d,order:i+1,pos:this.pos(a)}));}
 legKm(s:Stop){if(!s.pos)return null;const prev=this.stopsOf(s.day).slice(0,s.order-1).reverse().find(x=>x.pos);return prev?km(prev.pos!,s.pos):null;}
 dayKm(d:MapDay){return this.stopsOf(d).reduce((t,s)=>t+(this.legKm(s)||0),0);}
 routeUrl(d:MapDay){const p=this.stopsOf(d).filter(s=>s.pos).map(s=>s.pos!.map(v=>v.toFixed(5)).join(','));if(p.length<2)return null;
  return 'https://www.google.com/maps/dir/?api=1&travelmode=walking&origin='+p[0]+'&destination='+p[p.length-1]+(p.length>2?'&waypoints='+encodeURIComponent(p.slice(1,-1).join('|')):'');}

 ngAfterViewInit(){
  this.map=L.map(this.el.nativeElement,{zoomControl:true,scrollWheelZoom:false}).setView([this.trip.destinationLatitude,this.trip.destinationLongitude],13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(this.map);
  this.layer.addTo(this.map);this.draw(true);setTimeout(()=>this.map?.invalidateSize(),50);void this.locateMissing();
 }
 ngOnDestroy(){this.map?.remove();}
 show(n:number){this.day.set(n);this.draw(true);}
 focus(s:Stop){if(!s.pos||!this.map)return;this.map.setView(s.pos,16,{animate:true});this.markers.get(s.a.id)?.openPopup();}

 private draw(fit=false){
  if(!this.map)return;this.layer.clearLayers();this.markers.clear();const all:L.LatLngExpression[]=[];
  for(const d of this.visibleDays()){const c=this.color(d.dayNumber);const line:L.LatLngExpression[]=[];
   for(const s of this.stopsOf(d)){if(!s.pos)continue;line.push(s.pos);all.push(s.pos);
    const icon=L.divIcon({className:'tm-pin',html:`<span style="background:${c}">${s.order}</span>`,iconSize:[30,30],iconAnchor:[15,15],popupAnchor:[0,-14]});
    const m=L.marker(s.pos,{icon,title:s.a.title}).bindPopup(this.popup(s,d));m.addTo(this.layer);this.markers.set(s.a.id,m);}
   if(line.length>1)L.polyline(line,{color:c,weight:4,opacity:.85,dashArray:'2 9',lineCap:'round'}).addTo(this.layer);}
  if(!all.length){L.marker([this.trip.destinationLatitude,this.trip.destinationLongitude],{icon:L.divIcon({className:'tm-pin',html:'<span class="dest">★</span>',iconSize:[30,30],iconAnchor:[15,15]})}).bindPopup('<b>'+this.esc(this.trip.destinationName)+'</b>').addTo(this.layer);
   if(fit)this.map.setView([this.trip.destinationLatitude,this.trip.destinationLongitude],13);}
  else if(fit)this.map.fitBounds(L.latLngBounds(all as L.LatLngTuple[]),{padding:[40,40],maxZoom:15});
 }
 private popup(s:Stop,d:MapDay){const a=s.a;return `<div class="tm-pop"><small style="color:${this.color(d.dayNumber)}">Day ${d.dayNumber} · Stop ${s.order}</small><b>${this.esc(a.title)}</b><span>${a.startTime?a.startTime.slice(0,5)+' · ':''}${this.esc(a.type)}${a.estimatedCost?' · '+this.trip.currency+' '+a.estimatedCost:''}</span>${a.notes?'<p>'+this.esc(a.notes)+'</p>':''}</div>`;}
 private esc(t:string){return t.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}

 private async locateMissing(){
  const missing=this.trip.days.flatMap(d=>d.activities).filter(a=>a.latitude==null&&!(a.id in this.found()));
  if(!missing.length)return;this.locating.set(missing.length);
  for(const a of missing){
   let p:[number,number]|null=null;
   try{const r=await this.api.get<{name:string;lat:number;lon:number}>('world/locate?q='+encodeURIComponent(a.title+', '+this.trip.destinationName)+'&lat='+this.trip.destinationLatitude+'&lon='+this.trip.destinationLongitude);p=[r.lat,r.lon];}
   catch{try{const r=await this.api.get<{name:string;lat:number;lon:number}>('world/locate?q='+encodeURIComponent(a.title)+'&lat='+this.trip.destinationLatitude+'&lon='+this.trip.destinationLongitude);p=[r.lat,r.lon];}catch{p=null;}}
   this.found.update(f=>({...f,[a.id]:p}));this.locating.update(n=>n-1);this.draw(true);
   if(p&&this.editable&&this.path)void this.save(a,p);
  }
 }
 /** Remember the position on the activity, keeping every other field unchanged. */
 private async save(a:MapActivity,p:[number,number]){
  try{await this.api.send('PUT',this.path+'/activities/'+a.id,{title:a.title,type:a.type,startTime:a.startTime,endTime:a.endTime??null,estimatedCost:a.estimatedCost,notes:a.notes,bookingUrl:a.bookingUrl??null,placeId:a.placeId??null,assignedToUserId:a.assignedToUserId??null,latitude:+p[0].toFixed(6),longitude:+p[1].toFixed(6)});
   a.latitude=p[0];a.longitude=p[1];}catch{/* the position is still shown for this visit */}
 }
}
