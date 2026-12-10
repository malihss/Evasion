import {AfterViewInit,Component,ElementRef,Input,OnDestroy,ViewChild,computed,inject,signal} from '@angular/core';
import * as L from 'leaflet';
import {Api,Icon,message} from './core';

export interface Poi{id:string;name:string;category:string;type:string;lat:number;lon:number;distanceKm:number;address:string|null;website:string|null;phone:string|null;stars:number|null;cuisine:string|null;openingHours:string|null;wikipedia:string|null}
const CATS=[{id:'hotels',label:'Hotels',icon:'bed',color:'#3b5f9e'},{id:'restaurants',label:'Restaurants',icon:'star',color:'#a24f2a'},{id:'cafes',label:'Cafés & bars',icon:'chat',color:'#7a5c2e'},{id:'sights',label:'Sights',icon:'landmark',color:'#9c3f5a'},{id:'nature',label:'Nature',icon:'mountain',color:'#2f6f5e'}];

/**
 * Real places around a destination (OpenStreetMap): hotels, restaurants, cafés, sights and nature,
 * on an interactive map with a searchable list. Data is live, with name, address, stars, website and phone when known.
 */
@Component({selector:'ev-poi-map',standalone:true,imports:[Icon],template:`
<section class="pm">
 <div class="tm-bar"><div class="tm-days">@for(c of cats;track c.id){<button type="button" [class.on]="cat()===c.id" (click)="pick(c.id)"><i [style.background]="c.color"></i>{{c.label}}@if(counts()[c.id]!==undefined){ <span class="pm-count">{{counts()[c.id]}}</span>}</button>}</div>
  @if(busy()){<span class="tm-status"><span class="spinner dark"></span>Loading real places…</span>}</div>
 <div class="tm-body">
  <div class="tm-map" #map></div>
  <aside class="tm-list pm-list">
   <input class="pm-search" placeholder="Filter by name…" [value]="q()" (input)="q.set($any($event.target).value)">
   @if(error()){<p class="booking-alert" role="alert">{{error()}} <button class="outline sm" (click)="pick(cat(),true)">Retry</button></p>}
   <ol>@for(p of shown();track p.id){<li [class.on]="sel()===p.id" (click)="focus(p)">
    <span class="tm-n" [style.background]="color()">{{$index+1}}</span>
    <div><b>{{p.name}}</b><small>{{p.type}}@if(p.stars){ · {{stars(p.stars)}}}@if(p.cuisine){ · {{p.cuisine}}} · {{km(p.distanceKm)}}</small>
     @if(sel()===p.id){<div class="pm-more">@if(p.address){<span><ev-icon name="pin"/>{{p.address}}</span>}@if(p.openingHours){<span><ev-icon name="calendar"/>{{p.openingHours}}</span>}@if(p.phone){<a [href]="'tel:'+p.phone"><ev-icon name="chat"/>{{p.phone}}</a>}@if(p.website){<a [href]="p.website" target="_blank" rel="noopener"><ev-icon name="arrow"/>Official website</a>}
      <a [href]="'https://www.google.com/maps/dir/?api=1&destination='+p.lat+','+p.lon" target="_blank" rel="noopener"><ev-icon name="map"/>Directions</a></div>}</div></li>}
   @empty{@if(!busy()&&!error()){<li class="off"><div><small>No {{label().toLowerCase()}} found here.</small></div></li>}}</ol>
   <p class="pm-src">Live data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</p>
  </aside>
 </div>
</section>`})
export class PoiMap implements AfterViewInit,OnDestroy{
 private api=inject(Api);
 @Input({required:true}) lat!:number;@Input({required:true}) lon!:number;@Input() name='';@Input() initial='sights';
 @ViewChild('map') el!:ElementRef<HTMLDivElement>;
 cats=CATS;cat=signal('sights');q=signal('');busy=signal(false);error=signal('');sel=signal('');
 private data=signal<Record<string,Poi[]>>({});counts=computed(()=>Object.fromEntries(Object.entries(this.data()).map(([k,v])=>[k,v.length])) as Record<string,number>);
 shown=computed(()=>{const q=this.q().trim().toLowerCase();return (this.data()[this.cat()]||[]).filter(p=>!q||p.name.toLowerCase().includes(q)||p.type.toLowerCase().includes(q));});
 color=computed(()=>CATS.find(c=>c.id===this.cat())!.color);label=computed(()=>CATS.find(c=>c.id===this.cat())!.label);
 private map?:L.Map;private layer=L.layerGroup();private markers=new Map<string,L.Marker>();
 km(d:number){return d<1?Math.round(d*1000)+' m':d.toFixed(1)+' km';}
 stars(n:number){return '★'.repeat(n);}

 ngAfterViewInit(){
  this.map=L.map(this.el.nativeElement,{scrollWheelZoom:false}).setView([this.lat,this.lon],14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(this.map);
  this.layer.addTo(this.map);
  L.marker([this.lat,this.lon],{icon:L.divIcon({className:'tm-pin',html:'<span class="dest">★</span>',iconSize:[30,30],iconAnchor:[15,15]}),zIndexOffset:1000}).bindPopup('<b>'+this.esc(this.name)+'</b>').addTo(this.map);
  setTimeout(()=>this.map?.invalidateSize(),60);void this.pick(this.initial);
 }
 ngOnDestroy(){this.map?.remove();}

 async pick(id:string,force=false){
  this.cat.set(id);this.sel.set('');this.error.set('');
  if(!this.data()[id]||force){this.busy.set(true);
   try{const list=await this.api.get<Poi[]>('world/pois?category='+id+'&lat='+this.lat+'&lon='+this.lon);this.data.update(d=>({...d,[id]:list}));}
   catch(e){this.error.set(message(e));}finally{this.busy.set(false);}}
  if(this.cat()===id)this.draw();
 }
 focus(p:Poi){this.sel.set(p.id);this.map?.setView([p.lat,p.lon],17,{animate:true});this.markers.get(p.id)?.openPopup();}

 private draw(){
  if(!this.map)return;this.layer.clearLayers();this.markers.clear();const c=this.color();const pts:L.LatLngTuple[]=[[this.lat,this.lon]];
  (this.data()[this.cat()]||[]).forEach((p,i)=>{pts.push([p.lat,p.lon]);
   const m=L.marker([p.lat,p.lon],{icon:L.divIcon({className:'tm-pin small',html:`<span style="background:${c}">${i+1}</span>`,iconSize:[24,24],iconAnchor:[12,12],popupAnchor:[0,-10]}),title:p.name})
    .bindPopup(`<div class="tm-pop"><small style="color:${c}">${this.esc(p.type)}${p.stars?' · '+'★'.repeat(p.stars):''}</small><b>${this.esc(p.name)}</b>${p.address?'<span>'+this.esc(p.address)+'</span>':''}${p.website?'<p><a href="'+this.esc(p.website)+'" target="_blank" rel="noopener">Website ↗</a></p>':''}</div>`);
   m.on('click',()=>this.sel.set(p.id));m.addTo(this.layer);this.markers.set(p.id,m);});
  if(pts.length>1)this.map.fitBounds(L.latLngBounds(pts),{padding:[30,30],maxZoom:16});
 }
 private esc(t:string){return (t||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
}
