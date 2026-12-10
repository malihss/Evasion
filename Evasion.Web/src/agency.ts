import {LOC} from './i18n';
import {Component,EventEmitter,Input,Output,computed,inject,signal} from '@angular/core';
import {CurrencyPipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {Api,Icon,message} from './core';
import {Offer} from './booking';
import {Partner} from './market';

const today=()=>new Date().toISOString().slice(0,10);
const csv=(name:string,head:string[],rows:(string|number)[][])=>{const q=(v:string|number)=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const url=URL.createObjectURL(new Blob([[head,...rows].map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};

export interface AgencyBooking{id:string;date:string;nights:number;travelers:number;status:string;total:number;payment:string;created:string;guideId:string|null;guide:string|null;client:string;email:string;lines:{title:string;subtotal:number;rooms:number;seats:string[]}[]}
const stage=(b:{status:string;date:string})=>b.status!=='Sandbox booked'?'Cancelled':b.date<today()?'Completed':'Upcoming';

/** Every booking of the agency: client, services, payment, guide assignment and cancellation. */
@Component({selector:'ev-agency-bookings',standalone:true,imports:[CurrencyPipe,FormsModule,Icon],template:`
<div class="ag-toolbar">
 <div class="seg">@for(t of tabs;track t){<button type="button" [class.on]="tab()===t" (click)="tab.set(t)">{{t}} <span>{{count(t)}}</span></button>}</div>
 <input class="ag-search" placeholder="Search client, reference, service…" [ngModel]="q()" (ngModelChange)="q.set($event)">
 <button class="outline" (click)="export()"><ev-icon name="tag"/>Export CSV</button>
</div>
@for(b of shown();track b.id){<section class="ag-booking" [class.cancelled]="stageOf(b)==='Cancelled'">
 <div class="ag-b-main">
  <div class="ag-b-head"><span class="pnr sm">{{b.id.slice(0,8).toUpperCase()}}</span><span class="status-pill" [attr.data-stage]="stageOf(b)">{{stageOf(b)}}</span><small>Booked {{b.created.slice(0,10)}}</small></div>
  <h3>{{b.client}} <small>{{b.email}}</small></h3>
  <p class="muted">{{b.date}} · {{b.nights}} night(s) · {{b.travelers}} traveler(s)@if(b.payment){ · paid with {{b.payment}}}</p>
  <ul class="ag-lines">@for(l of b.lines;track l.title){<li><span>{{l.title}}</span><b>{{l.subtotal|currency:'EUR':'symbol':'1.0-0'}}</b></li>}</ul>
 </div>
 <div class="ag-b-side">
  <strong class="ag-total">{{b.total|currency:'EUR':'symbol':'1.0-0'}}</strong>
  <label>Guide<select [ngModel]="b.guideId||''" (ngModelChange)="assign(b,$event)" [disabled]="busy()||stageOf(b)==='Cancelled'"><option value="">Not assigned</option>@for(g of guides;track g.userId){<option [value]="g.userId">{{g.name}}</option>}</select></label>
  @if(stageOf(b)==='Upcoming'){<button class="outline danger" [disabled]="busy()" (click)="cancel(b)">Cancel booking</button>}
 </div>
</section>}@empty{<div class="empty-state"><ev-icon name="tag"/><h3>No booking here</h3><p>Bookings made by clients on the site appear here in real time.</p></div>}
@if(notice()){<p role="status" class="muted">{{notice()}}</p>}`})
export class AgencyBookings{
 private api=inject(Api);@Input() guides:Partner[]=[];
 rows=signal<AgencyBooking[]>([]);tabs=['All','Upcoming','Completed','Cancelled'];tab=signal('Upcoming');q=signal('');busy=signal(false);notice=signal('');
 stageOf=stage;
 shown=computed(()=>{const t=this.tab(),q=this.q().trim().toLowerCase();return this.rows().filter(b=>(t==='All'||stage(b)===t)&&(!q||[b.client,b.email,b.id,...b.lines.map(l=>l.title)].join(' ').toLowerCase().includes(q)));});
 count(t:string){return t==='All'?this.rows().length:this.rows().filter(b=>stage(b)===t).length;}
 constructor(){void this.load();}
 async load(){try{this.rows.set(await this.api.get<AgencyBooking[]>('market/agency/reservations'));}catch(e){this.notice.set(message(e));}}
 async assign(b:AgencyBooking,id:string){this.busy.set(true);try{await this.api.send('PUT','market/agency/reservations/'+b.id+'/guide',{guideId:id||null});this.notice.set(id?'Guide assigned.':'Guide removed from the booking.');await this.load();}catch(e){this.notice.set(message(e));}finally{this.busy.set(false);}}
 async cancel(b:AgencyBooking){if(!confirm('Cancel the booking '+b.id.slice(0,8).toUpperCase()+' of '+b.client+'?'))return;this.busy.set(true);try{await this.api.send('POST','market/agency/reservations/'+b.id+'/cancel');this.notice.set('Booking cancelled.');await this.load();}catch(e){this.notice.set(message(e));}finally{this.busy.set(false);}}
 export(){csv('evasion-bookings.csv',['Reference','Client','Email','Travel date','Nights','Travelers','Status','Payment','Guide','Services','Total EUR'],this.shown().map(b=>[b.id,b.client,b.email,b.date,b.nights,b.travelers,stage(b),b.payment,b.guide||'',b.lines.map(l=>l.title).join(' + '),b.total]));}
}

interface Client{id:string;displayName:string;email:string;bookings:number;spent:number;last:string|null}
/** Client file of the agency. */
@Component({selector:'ev-agency-clients',standalone:true,imports:[CurrencyPipe,FormsModule,Icon],template:`
<div class="portal-metrics"><div><small>Clients</small><strong>{{rows().length}}</strong></div><div><small>Clients who booked</small><strong>{{buyers()}}</strong></div><div><small>Revenue · EUR</small><strong>{{spent()|currency:'EUR':'symbol':'1.0-0'}}</strong></div></div>
<div class="ag-toolbar"><input class="ag-search" placeholder="Search a client by name or email…" [ngModel]="q()" (ngModelChange)="q.set($event)"><button class="outline" (click)="export()"><ev-icon name="tag"/>Export CSV</button></div>
<div class="table-scroll"><table class="portal-table"><thead><tr><th>Client</th><th>Email</th><th>Bookings</th><th>Spent</th><th>Last booking</th><th></th></tr></thead><tbody>
@for(c of shown();track c.id){<tr><td><span class="avatar sm">{{c.displayName.slice(0,1)}}</span>{{c.displayName}}</td><td><a [href]="'mailto:'+c.email">{{c.email}}</a></td><td>{{c.bookings}}</td><td>{{c.spent|currency:'EUR':'symbol':'1.0-0'}}</td><td>{{c.last?c.last.slice(0,10):'—'}}</td><td class="row-actions">@if(!c.bookings){<button class="outline danger sm" (click)="remove.emit({id:c.id,email:c.email})">Delete</button>}</td></tr>}
@empty{<tr><td colspan="6">No client found.</td></tr>}</tbody></table></div>`})
export class AgencyClients{
 private api=inject(Api);@Output() remove=new EventEmitter<{id:string;email:string}>();
 rows=signal<Client[]>([]);q=signal('');
 shown=computed(()=>{const q=this.q().trim().toLowerCase();return this.rows().filter(c=>!q||(c.displayName+' '+c.email).toLowerCase().includes(q));});
 buyers=computed(()=>this.rows().filter(c=>c.bookings).length);spent=computed(()=>this.rows().reduce((t,c)=>t+c.spent,0));
 constructor(){void this.load();}
 async load(){try{this.rows.set(await this.api.get<Client[]>('market/agency/clients'));}catch{this.rows.set([]);}}
 export(){csv('evasion-clients.csv',['Name','Email','Bookings','Spent EUR','Last booking'],this.shown().map(c=>[c.displayName,c.email,c.bookings,c.spent,c.last?.slice(0,10)||'']));}
}

/** Guide team: members and applications to review. */
@Component({selector:'ev-agency-team',standalone:true,imports:[Icon],template:`
@if(pending().length){<h2 class="sub-h">Applications to review <span class="count">{{pending().length}}</span></h2>
@for(p of pending();track p.userId){<section class="panel team-card"><span class="avatar">{{p.name.slice(0,1)}}</span><div><h3>{{p.name}}</h3><p class="muted">{{p.languages}}</p><p>{{p.biography}}</p></div><div class="actions"><button class="gold-btn" (click)="approve.emit(p.userId)">Accept in the team</button><button class="outline" (click)="reject.emit(p.userId)">Decline</button></div></section>}}
<h2 class="sub-h">Guide team</h2>
<div class="team-grid">@for(p of team();track p.userId){<section class="panel team-card"><span class="avatar">{{p.name.slice(0,1)}}</span><div><h3>{{p.name}}</h3><p class="muted">{{p.languages}}</p><p>{{p.biography||'Évasion guide'}}</p><span class="status-pill">Active</span></div></section>}
@empty{<div class="empty-state"><ev-icon name="users"/><h3>No guide yet</h3><p>Guides apply from the home page (“Become an Évasion guide”). Their applications appear here.</p></div>}</div>`})
export class AgencyTeam{
 @Input() set partners(v:Partner[]){this.all.set(v.filter(p=>p.role==='Guide'));}
 @Output() approve=new EventEmitter<string>();@Output() reject=new EventEmitter<string>();
 all=signal<Partner[]>([]);pending=computed(()=>this.all().filter(p=>p.status==='Pending'));team=computed(()=>this.all().filter(p=>p.status==='Approved'));
}

/** Offer catalogue with inline editing. */
@Component({selector:'ev-agency-offers',standalone:true,imports:[CurrencyPipe,FormsModule],template:`
<div class="ag-toolbar"><div class="seg">@for(k of kinds;track k){<button type="button" [class.on]="kind()===k" (click)="kind.set(k)">{{k}} <span>{{count(k)}}</span></button>}</div><input class="ag-search" placeholder="Search an offer or destination…" [ngModel]="q()" (ngModelChange)="q.set($event)"></div>
<div class="table-scroll"><table class="portal-table offers-table"><thead><tr><th></th><th>Offer</th><th>Type</th><th>Price EUR</th><th>Places</th><th>Available</th><th></th></tr></thead><tbody>
@for(o of shown();track o.id){@if(edit()?.id===o.id){<tr class="editing"><td><img [src]="'images/'+o.slug+'.jpg'" alt=""></td>
 <td><input [(ngModel)]="draft.title"><textarea rows="2" [(ngModel)]="draft.description"></textarea></td><td>{{o.kind}}</td>
 <td><input type="number" min="1" [(ngModel)]="draft.price"></td><td><input type="number" min="1" [(ngModel)]="draft.capacity"></td>
 <td><input type="date" [(ngModel)]="draft.from"><input type="date" [(ngModel)]="draft.until"></td>
 <td class="row-actions"><button class="gold-btn sm" [disabled]="busy()" (click)="save(o)">Save</button><button class="outline sm" (click)="edit.set(null)">Cancel</button></td></tr>}
@else{<tr><td><img [src]="'images/'+o.slug+'.jpg'" alt=""></td><td><b>{{o.title}}</b><small>{{o.slug}}</small></td><td>{{o.kind}}</td><td>{{o.price|currency:'EUR':'symbol':'1.0-0'}}</td><td>{{o.capacity}}</td><td><small>{{o.from}} → {{o.until}}</small></td>
 <td class="row-actions">@if(canEdit(o)){<button class="outline sm" (click)="start(o)">Edit</button><button class="outline danger sm" [disabled]="busy()" (click)="remove(o)">Delete</button>}</td></tr>}}
@empty{<tr><td colspan="7">No offer matches.</td></tr>}</tbody></table></div>
@if(notice()){<p role="status" class="muted">{{notice()}}</p>}`})
export class AgencyOffers{
 private api=inject(Api);@Input() offers:Offer[]=[];@Input() me='';@Input() staff=false;@Output() changed=new EventEmitter<void>();
 kinds=['All','Package','Hotel','Flight','Experience','Guide'];kind=signal('All');q=signal('');busy=signal(false);notice=signal('');edit=signal<Offer|null>(null);
 draft={title:'',description:'',price:1,capacity:1,from:'',until:''};
 canEdit(o:Offer){return o.kind!=='Flight'&&(this.staff||(o as Offer&{ownerId?:string}).ownerId===this.me);}
 count(k:string){return k==='All'?this.offers.length:this.offers.filter(o=>o.kind===k).length;}
 shown(){const k=this.kind(),q=this.q().trim().toLowerCase();return this.offers.filter(o=>(k==='All'||o.kind===k)&&(!q||(o.title+' '+o.slug).toLowerCase().includes(q)));}
 start(o:Offer){this.draft={title:o.title,description:o.description||'',price:o.price,capacity:o.capacity,from:o.from,until:o.until};this.edit.set(o);}
 async save(o:Offer){if(!this.draft.title.trim()||!this.draft.description.trim()){this.notice.set('Enter a title and a description.');return;}this.busy.set(true);
  try{await this.api.send('PUT','market/listings/'+o.id,{...this.draft,slug:o.slug,kind:o.kind,price:Number(this.draft.price),capacity:Number(this.draft.capacity)});this.notice.set('Offer updated.');this.edit.set(null);this.changed.emit();}catch(e){this.notice.set(message(e));}finally{this.busy.set(false);}}
 async remove(o:Offer){if(!confirm('Delete the offer “'+o.title+'”?'))return;this.busy.set(true);try{await this.api.send('DELETE','market/listings/'+o.id);this.notice.set('Offer deleted.');this.changed.emit();}catch(e){this.notice.set(message(e));}finally{this.busy.set(false);}}
}

interface Mission{id:string;date:string;nights:number;travelers:number;status:string;client:string;lines:string[]}
/** Bookings the agency assigned to the signed-in guide. */
@Component({selector:'ev-guide-missions',standalone:true,imports:[Icon],template:`
<div class="portal-metrics"><div><small>Upcoming missions</small><strong>{{upcoming().length}}</strong></div><div><small>Travelers to welcome</small><strong>{{travelers()}}</strong></div><div><small>Completed</small><strong>{{done()}}</strong></div></div>
@for(m of upcoming();track m.id){<section class="ag-booking"><div class="ag-b-main"><div class="ag-b-head"><span class="pnr sm">{{m.id.slice(0,8).toUpperCase()}}</span><span class="status-pill" data-stage="Upcoming">Upcoming</span></div>
 <h3>{{m.client}}</h3><p class="muted">From {{m.date}} · {{m.nights}} night(s) · {{m.travelers}} traveler(s)</p><ul class="ag-lines">@for(l of m.lines;track l){<li><span>{{l}}</span></li>}</ul></div>
 <div class="ag-b-side"><div class="mission-date"><b>{{day(m.date)}}</b><small>{{month(m.date)}}</small></div></div></section>}
@empty{<div class="empty-state"><ev-icon name="calendar"/><h3>No mission yet</h3><p>When the agency assigns you to a client's journey, it appears here with the dates and the services booked.</p></div>}`})
export class GuideMissions{
 private api=inject(Api);rows=signal<Mission[]>([]);
 upcoming=computed(()=>this.rows().filter(m=>stage(m)==='Upcoming'));done=computed(()=>this.rows().filter(m=>stage(m)==='Completed').length);travelers=computed(()=>this.upcoming().reduce((t,m)=>t+m.travelers,0));
 day(d:string){return d.slice(8,10);}month(d:string){return new Date(d+'T12:00:00').toLocaleDateString(LOC,{month:'short',year:'numeric'});}
 constructor(){void this.api.get<Mission[]>('market/guide/missions').then(r=>this.rows.set(r)).catch(()=>this.rows.set([]));}
}
