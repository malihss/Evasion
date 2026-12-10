import {AfterViewInit,Component,ElementRef,EventEmitter,Input,OnChanges,OnDestroy,Output,ViewChild} from '@angular/core';
import * as L from 'leaflet';
import type {Poi} from './poi-map';

export interface MapDay{n:number;pois:Poi[]}
/** One colour per day of the trip. */
export const DAY_COLORS=['#b8862f','#2f6f5e','#9c3f5a','#3b5f9e','#a24f2a','#5d4a8a','#2b7a8c','#7a5c2e'];

/** Map of an AI trip: the hotel, then each day's stops numbered and linked in visiting order. */
@Component({selector:'ev-plan-map',standalone:true,template:`<div class="plan-map" #map></div>`})
export class PlanMap implements AfterViewInit,OnChanges,OnDestroy{
 @Input({required:true}) center!:{lat:number;lon:number;name:string};
 @Input() hotel:{lat:number;lon:number;name:string}|null=null;
 @Input() days:MapDay[]=[];
 /** 0 = whole trip, else the day number to show. */
 @Input() day=0;
 @Input() focus='';
 @Output() picked=new EventEmitter<string>();
 @ViewChild('map') el!:ElementRef<HTMLDivElement>;
 private map?:L.Map;private layer=L.layerGroup();private markers=new Map<string,L.Marker>();

 ngAfterViewInit(){
  this.map=L.map(this.el.nativeElement,{scrollWheelZoom:false,zoomControl:true}).setView([this.center.lat,this.center.lon],13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(this.map);
  this.layer.addTo(this.map);setTimeout(()=>{this.map?.invalidateSize();this.draw();},60);
 }
 ngOnChanges(){if(!this.map)return;this.draw();if(this.focus){const m=this.markers.get(this.focus);if(m){this.map.setView(m.getLatLng(),16,{animate:true});m.openPopup();}}}
 ngOnDestroy(){this.map?.remove();}

 private draw(){
  if(!this.map)return;this.layer.clearLayers();this.markers.clear();
  const pts:L.LatLngTuple[]=[];const home=this.hotel??this.center;
  L.marker([home.lat,home.lon],{icon:L.divIcon({className:'pm-pin',html:'<span class="home">'+(this.hotel?'🛏':'★')+'</span>',iconSize:[34,34],iconAnchor:[17,17]}),zIndexOffset:1000})
   .bindPopup('<b>'+esc(home.name)+'</b>'+(this.hotel?'<br><small>Your hotel</small>':'')).addTo(this.layer);
  pts.push([home.lat,home.lon]);
  let n=0;
  for(const d of this.days){const c=DAY_COLORS[(d.n-1)%DAY_COLORS.length];const on=!this.day||this.day===d.n;const line:L.LatLngTuple[]=[[home.lat,home.lon]];
   for(const p of d.pois){n++;if(!on)continue;line.push([p.lat,p.lon]);pts.push([p.lat,p.lon]);
    const m=L.marker([p.lat,p.lon],{icon:L.divIcon({className:'pm-pin',html:`<span style="background:${c}">${n}</span>`,iconSize:[28,28],iconAnchor:[14,14],popupAnchor:[0,-12]}),title:p.name})
     .bindPopup(`<div class="tm-pop"><small style="color:${c}">Day ${d.n} · ${esc(p.type||p.category)}</small><b>${esc(p.name)}</b>${p.address?'<span>'+esc(p.address)+'</span>':''}<p><a href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}" target="_blank" rel="noopener">Directions ↗</a></p></div>`);
    const id=p.id;m.on('click',()=>this.picked.emit(id));m.addTo(this.layer);this.markers.set(p.id,m);}
   if(on&&line.length>1)L.polyline(line,{color:c,weight:3,opacity:.75,dashArray:'6 8'}).addTo(this.layer);}
  if(pts.length>1)this.map.fitBounds(L.latLngBounds(pts),{padding:[40,40],maxZoom:15});else this.map.setView(pts[0],14);
 }
}
const esc=(t:string)=>(t||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
