import {Icon} from './core';
import {Component,EventEmitter,Input,Output,signal} from '@angular/core';
import {CurrencyPipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {Bars,Line,byMonth,MONTHS} from './charts';
import type {Offer} from './booking';

export interface Row{id:string;title:string;date:string;status:string;subtotal:number;travelers:number}
export interface PartnerInfo{userId:string;role:string;status:string;name:string;languages:string;biography:string}
export interface AdminData{users:number;bookings:number;reviews:number;partners:PartnerInfo[];reports:{id:string;reason:string}[];userList:{id:string;displayName:string;email:string}[]}

const iso=(d:Date)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
export const todayIso=()=>iso(new Date());
export const isBooked=(r:Row)=>r.status==='Sandbox booked';
/** Human status shown in the portals; derived from the stored status and the trip date. */
export function stage(r:Row,today=todayIso()){return r.status==='Sandbox cancelled'?'Cancelled':r.date<today?'Completed':'Upcoming';}
const fmt=(iso:string)=>{const [y,m,d]=iso.split('-').map(Number);return d+' '+MONTHS[m-1]+' '+y;};

/** Spreadsheet programs run text that starts with = + - @ as a formula: neutralise it. */
function csvCell(v:unknown){let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
export function downloadCsv(name:string,header:string[],rows:unknown[][]){
 const text=[header,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

/** Agency and guide dashboard: key figures, revenue and booking charts, upcoming departures. */
@Component({selector:'ev-partner-dashboard',standalone:true,imports:[Bars,Line,CurrencyPipe,Icon],template:`
<div class="stat-grid">
<div class="stat"><span class="stat-ico"><ev-icon name="trips"/></span><small>Total bookings</small><strong>{{reservations()}}</strong><span>{{booked().length}} reserved item(s)</span></div>
<div class="stat"><span class="stat-ico"><ev-icon name="tag"/></span><small>{{role==='Guide'?'Earnings':'Revenue'}} · EUR</small><strong>{{revenue|currency:'EUR':'symbol':'1.0-0'}}</strong><span>Sandbox booked value</span></div>
<div class="stat"><span class="stat-ico"><ev-icon name="map"/></span><small>{{role==='Guide'?'Active tours':'Active packages'}}</small><strong>{{active()}}</strong><span>{{offers.length}} in catalog</span></div>
<div class="stat"><span class="stat-ico"><ev-icon name="users"/></span><small>Travelers</small><strong>{{travelers()}}</strong><span>Across upcoming and past trips</span></div>
</div>
<div class="dash-grid">
<section class="panel"><h3>{{role==='Guide'?'Earnings':'Revenue'}} overview</h3><ev-line [data]="monthlyRevenue()" title="Revenue by month in EUR"/></section>
<section class="panel"><h3>Bookings overview</h3><ev-bars [data]="monthlyBookings()" title="Bookings by month"/></section>
<section class="panel"><div class="section-head compact"><h3>Upcoming {{role==='Guide'?'tours':'departures'}}</h3><button class="outline" (click)="open.emit('calendar')">Calendar →</button></div>
@for(r of upcoming();track $index){<div class="summary-line"><div><strong>{{r.title}}</strong><span>{{label(r.date)}} · {{r.travelers}} traveler(s)</span></div><b>{{r.subtotal|currency:'EUR':'symbol':'1.0-0'}}</b></div>}@empty{<p class="muted">No upcoming reservations yet.</p>}</section>
</div>`})
export class PartnerDashboard{
 @Input() role='Agency';@Input() rows:Row[]=[];@Input() offers:Offer[]=[];@Input() revenue=0;@Output() open=new EventEmitter<string>();
 today=todayIso();label=fmt;
 booked(){return this.rows.filter(isBooked);}
 reservations(){return new Set(this.booked().map(r=>r.id)).size;}
 active(){return this.offers.filter(o=>o.until>=this.today).length;}
 travelers(){return this.booked().reduce((a,r)=>a+r.travelers,0);}
 monthlyRevenue(){return byMonth(this.booked(),r=>r.date,r=>r.subtotal);}
 monthlyBookings(){return byMonth(this.booked(),r=>r.date,()=>1);}
 upcoming(){return this.booked().filter(r=>r.date>=this.today).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5);}
}

/** Month calendar: green days fall in a published availability window, gold days have bookings. */
@Component({selector:'ev-availability',standalone:true,template:`
<section class="panel">
<div class="section-head compact"><div><p class="overline">Availability calendar</p><h2>{{monthName()}} {{year()}}</h2></div>
<div class="actions"><button class="outline" aria-label="Previous month" (click)="shift(-1)">←</button><button class="outline" (click)="shift(0)">Today</button><button class="outline" aria-label="Next month" (click)="shift(1)">→</button></div></div>
<div class="cal" role="grid" [attr.aria-label]="monthName()+' '+year()">
@for(d of weekdays;track d){<b class="cal-head" role="columnheader">{{d}}</b>}
@for(c of cells();track $index){@if(c){<button class="cal-day" role="gridcell" [class.avail]="c.offers>0" [class.booked]="c.trips>0" [class.today]="c.iso===today" [class.picked]="picked()===c.iso" [attr.aria-label]="c.iso+': '+c.offers+' offer(s) available, '+c.trips+' booking(s)'" (click)="picked.set(c.iso)">{{c.day}}@if(c.trips){<i>{{c.trips}}</i>}</button>}@else{<span class="cal-day blank"></span>}}
</div>
<p class="seat-legend"><span class="key avail"></span> Available <span class="key booked"></span> Booked</p>
@if(picked();as p){<div class="proposal"><b>{{label(p)}}</b>
@for(o of offersOn(p);track o.id){<div class="summary-line"><span>{{o.title}}</span><b>EUR {{o.price}} · {{o.capacity}} places</b></div>}@empty{<p class="muted">No offer is published for this day.</p>}
@for(r of tripsOn(p);track $index){<div class="summary-line"><span>Booked · {{r.title}}</span><b>{{r.travelers}} traveler(s)</b></div>}</div>}
</section>`})
export class Availability{
 @Input() offers:Offer[]=[];@Input() rows:Row[]=[];
 weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];today=todayIso();label=fmt;
 cursor=signal(new Date(new Date().getFullYear(),new Date().getMonth(),1));picked=signal('');
 year(){return this.cursor().getFullYear();}monthName(){return MONTHS[this.cursor().getMonth()];}
 shift(n:number){const c=this.cursor();this.cursor.set(n===0?new Date(new Date().getFullYear(),new Date().getMonth(),1):new Date(c.getFullYear(),c.getMonth()+n,1));}
 offersOn(day:string){return this.offers.filter(o=>o.from<=day&&day<=o.until);}
 tripsOn(day:string){return this.rows.filter(r=>isBooked(r)&&r.date===day);}
 cells(){const c=this.cursor(),first=(c.getDay()+6)%7,days=new Date(c.getFullYear(),c.getMonth()+1,0).getDate();const out:({day:number;iso:string;offers:number;trips:number}|null)[]=Array(first).fill(null);
  for(let d=1;d<=days;d++){const i=iso(new Date(c.getFullYear(),c.getMonth(),d));out.push({day:d,iso:i,offers:this.offersOn(i).length,trips:this.tripsOn(i).length});}return out;}
}

/** Administrator overview with revenue and user-mix charts. */
@Component({selector:'ev-admin-overview',standalone:true,imports:[Bars,Line,CurrencyPipe,Icon],template:`
<div class="stat-grid">
<div class="stat"><span class="stat-ico"><ev-icon name="users"/></span><small>Accounts</small><strong>{{a.users}}</strong><span>{{pending()}} guide application(s) pending</span></div>
<div class="stat"><span class="stat-ico"><ev-icon name="trips"/></span><small>Bookings</small><strong>{{a.bookings}}</strong><span>{{upcoming()}} upcoming</span></div>
<div class="stat"><span class="stat-ico"><ev-icon name="tag"/></span><small>Booked value · EUR</small><strong>{{revenue()|currency:'EUR':'symbol':'1.0-0'}}</strong><span>Confirmed bookings</span></div>
<div class="stat"><span class="stat-ico"><ev-icon name="star"/></span><small>Reviews · open reports</small><strong>{{a.reviews}} · {{a.reports.length}}</strong><span>Community moderation</span></div>
</div>
<div class="dash-grid">
<section class="panel"><h3>Revenue overview</h3><ev-line [data]="monthly()" title="Booked value by travel month in EUR"/></section>
<section class="panel"><h3>Accounts by type</h3><ev-bars [data]="roles()" title="Users by role"/></section>
<section class="panel"><div class="section-head compact"><h3>Needs attention</h3></div>
<div class="summary-line"><span>Guide applications to review</span><button class="outline" (click)="open.emit('team')">{{pending()}} →</button></div>
<div class="summary-line"><span>Reported posts to review</span><button class="outline" (click)="open.emit('reports')">{{a.reports.length}} →</button></div>
<div class="summary-line"><span>Bookings to manage</span><button class="outline" (click)="open.emit('bookings')">{{a.bookings}} →</button></div></section>
</div>`})
export class AdminOverview{
 @Input({required:true}) a!:AdminData;@Input() rows:Row[]=[];@Output() open=new EventEmitter<string>();
 today=todayIso();
 pending(){return this.a.partners.filter(p=>p.status==='Pending').length;}
 upcoming(){return new Set(this.rows.filter(r=>stage(r,this.today)==='Upcoming').map(r=>r.id)).size;}
 revenue(){return this.rows.filter(isBooked).reduce((s,r)=>s+r.subtotal,0);}
 monthly(){return byMonth(this.rows.filter(isBooked),r=>r.date,r=>r.subtotal);}
 roles(){const c=(role:string)=>this.a.partners.filter(p=>p.role===role).length;const partners=this.a.partners.length;return [{label:'Client',value:Math.max(0,this.a.users-partners)},{label:'Guide',value:c('Guide')},{label:'Agency',value:c('Agency')},{label:'Admin',value:c('Admin')}];}
}

/** User management: search, role filter, CSV export, partner approval. */
@Component({selector:'ev-admin-users',standalone:true,imports:[FormsModule],template:`
<div class="toolbar"><label class="grow">Search users<input type="search" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Name or email"></label>
<label>Role<select [ngModel]="role()" (ngModelChange)="role.set($event)"><option value="">All roles</option><option>Client</option><option>Guide</option><option>Agency</option><option>Admin</option></select></label>
<button (click)="export()">Export CSV ↓</button></div>
<div class="table-scroll"><table class="portal-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>
@for(u of filtered();track u.id){<tr><td><span class="avatar sm">{{u.displayName.slice(0,1)}}</span> {{u.displayName}}</td><td>{{u.email}}</td><td>{{roleOf(u.id)}}</td><td><span class="status-pill" [class.warn]="statusOf(u.id)==='Pending'">{{statusOf(u.id)}}</span></td>
<td class="row-actions">@if(statusOf(u.id)==='Pending'){<button class="outline" (click)="approve.emit(u.id)">Approve</button><button class="outline" (click)="reject.emit(u.id)">Reject</button>}@if(roleOf(u.id)!=='Admin'&&u.id!==me){<button class="outline danger" (click)="remove.emit(u)">Delete</button>}@if(roleOf(u.id)==='Admin'){<span class="muted">—</span>}</td></tr>}@empty{<tr><td colspan="5">No user matches this search.</td></tr>}</tbody></table></div>
<p class="muted">{{filtered().length}} of {{a.userList.length}} user(s)</p>`})
export class AdminUsers{
 @Input({required:true}) a!:AdminData;@Input() me='';@Output() approve=new EventEmitter<string>();@Output() reject=new EventEmitter<string>();@Output() remove=new EventEmitter<{id:string;email:string}>();q=signal('');role=signal('');
 partner(id:string){return this.a.partners.find(p=>p.userId===id);}
 roleOf(id:string){return this.partner(id)?.role||'Client';}statusOf(id:string){return this.partner(id)?.status||'Active';}
 filtered(){const q=this.q().trim().toLowerCase(),r=this.role();return this.a.userList.filter(u=>(!q||u.displayName.toLowerCase().includes(q)||u.email.toLowerCase().includes(q))&&(!r||this.roleOf(u.id)===r));}
 export(){downloadCsv('evasion-users.csv',['Name','Email','Role','Status'],this.filtered().map(u=>[u.displayName,u.email,this.roleOf(u.id),this.statusOf(u.id)]));}
}

/** Booking management with status tabs. */
@Component({selector:'ev-admin-bookings',standalone:true,imports:[CurrencyPipe],template:`
<div class="tabs seg">@for(t of tabs;track t){<button [class.outline]="tab()!==t" (click)="tab.set(t)">{{t}} <b>{{count(t)}}</b></button>}<button class="outline push" (click)="export()">Export CSV ↓</button></div>
<div class="table-scroll"><table class="portal-table"><thead><tr><th>Reference</th><th>Service</th><th>Date</th><th>Travelers</th><th>Status</th><th>Amount</th></tr></thead><tbody>
@for(r of shown();track $index){<tr><td>#{{r.id.slice(0,8)}}</td><td>{{r.title}}</td><td>{{r.date}}</td><td>{{r.travelers}}</td><td><span class="status-pill" [class.warn]="stage(r)==='Cancelled'">{{stage(r)}}</span></td><td>{{r.subtotal|currency:'EUR':'symbol':'1.0-0'}}</td></tr>}@empty{<tr><td colspan="6">No booking in this view.</td></tr>}</tbody></table></div>`})
export class AdminBookings{
 @Input() rows:Row[]=[];tabs=['All','Upcoming','Completed','Cancelled'];tab=signal('All');today=todayIso();
 stage=(r:Row)=>stage(r,this.today);
 shown(){const t=this.tab();return t==='All'?this.rows:this.rows.filter(r=>this.stage(r)===t);}
 count(t:string){return t==='All'?this.rows.length:this.rows.filter(r=>this.stage(r)===t).length;}
 export(){downloadCsv('evasion-bookings.csv',['Reference','Service','Date','Travelers','Status','Amount EUR'],this.shown().map(r=>[r.id,r.title,r.date,r.travelers,this.stage(r),r.subtotal]));}
}
