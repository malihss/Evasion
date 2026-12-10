import { inject, Injectable, Input, Component, signal, effect, forwardRef } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Router, RouterLink, CanActivateFn } from '@angular/router';
import { CurrencyPipe } from '@angular/common';
import { catchError, firstValueFrom, throwError } from 'rxjs';

export interface Destination {
 id:string; slug:string; name:string; country:string; region:string; summary:string; dailyCostEstimate:number;
 currency:string; style:string; bestSeasons:string[]; isSaved:boolean; latitude:number; longitude:number;
}
export interface Detail extends Destination {
 description:string; highlights:string[]; tips:string[]; places:{id:string;name:string;type:string;description:string;estimatedCost:number}[];
}
export interface Traveler {id:string;displayName:string;email:string}
export interface Trip {id:string;name:string;destinationName:string;startDate:string;endDate:string;travelers:number;currency:string;budgetMax:number}
export function message(e:unknown) {
 if(e instanceof HttpErrorResponse) return Object.values(e.error?.errors??{}).flat().join(' ') || e.error?.detail || (e.status===0?'The service is unreachable. Please try again.':'Your request could not be completed.');
 return 'Please try again.';
}
@Injectable({providedIn:'root'})
export class Session {
 private http=inject(HttpClient);
 user=signal<Traveler|null>(null);
 account=signal<{role:string;status:string}>({role:'Client',status:'Active'});
 /** Landing page of the signed-in account's own portal. */
 home(){const a=this.account();return isPro(a)?(a.status==='Approved'?(isStaff(a)?'/agency':'/guide'):'/partners'):'/client';}
 async loadAccount(){this.account.set(await firstValueFrom(this.http.get<{role:string;status:string}>('/api/market/account')));}
 token=''; 
 accept(r:{token:string;user:Traveler}){this.token=r.token;this.user.set(r.user);}
 clear(){this.token='';this.user.set(null);this.account.set({role:'Client',status:'Active'});}
 async restore(){try{this.accept(await firstValueFrom(this.http.post<{token:string;user:Traveler}>('/api/auth/refresh',{})));await this.loadAccount();}catch{this.clear();}}
 async logout(){await firstValueFrom(this.http.post('/api/auth/logout',{}));this.clear();}
}
/** Agency team: the manager (Admin) and agents (Agency) run the site together. */
export const isStaff=(a:{role:string}|null|undefined)=>!!a&&(a.role==='Admin'||a.role==='Agency');
export const isPro=(a:{role:string})=>['Admin','Agency','Guide'].includes(a.role);
export const authInterceptor:HttpInterceptorFn=(request,next)=>{
 const session=inject(Session);const router=inject(Router);
 if(!request.url.startsWith('/api/'))return next(request);
 if(session.token)request=request.clone({setHeaders:{Authorization:'Bearer '+session.token}});
 return next(request).pipe(catchError(error=>{if(error.status===401 && !request.url.startsWith('/api/auth/')){const was=session.user()!==null;session.clear();if(was)void router.navigate(['/sign-in'],{queryParams:{expired:1}});}return throwError(()=>error);}));
};
export const portalGuard:CanActivateFn=(route,state)=>{const session=inject(Session),router=inject(Router);if(!session.user())return router.createUrlTree(['/sign-in'],{queryParams:{next:state.url,portal:route.data['requiredRole']}});const a=session.account(),need=route.data['requiredRole'];return (need==='Agency'?isStaff(a):a.role===need)&&a.status==='Approved'||router.parseUrl(session.home());};
/** Traveler pages: visitors must sign in through the Client portal; professionals stay in their own portal. */
export const clientArea:CanActivateFn=(_,state)=>{const s=inject(Session),r=inject(Router);if(!s.user())return r.createUrlTree(['/sign-in'],{queryParams:{portal:'Client',next:state.url}});return isPro(s.account())?r.parseUrl(s.home()):true;};
/** Browsing pages are public (visitors can look around); professionals are sent to their portal. Sign-in is asked only to book or save. */
export const browse:CanActivateFn=()=>{const s=inject(Session);return s.user()&&isPro(s.account())?inject(Router).parseUrl(s.home()):true;};
/** The home page is public, but professionals are sent to their portal. */
export const homeGate:CanActivateFn=()=>{const s=inject(Session);return s.user()&&isPro(s.account())?inject(Router).parseUrl(s.home()):true;};
/** Sign-in pages are only for visitors. */
export const guestOnly:CanActivateFn=()=>{const s=inject(Session);return s.user()?inject(Router).parseUrl(s.home()):true;};
export const signedIn:CanActivateFn=(_,state)=>inject(Session).user()!==null || inject(Router).createUrlTree(['/sign-in'],{queryParams:{next:state.url}});
@Injectable({providedIn:'root'})
export class Api {
 private http=inject(HttpClient);
 get<T>(path:string){return firstValueFrom(this.http.get<T>('/api/'+path));}
 send<T>(method:string,path:string,body?:unknown){return firstValueFrom(this.http.request<T>(method,'/api/'+path,{body}));}
}
@Component({selector:'ev-card',standalone:true,imports:[RouterLink,CurrencyPipe,forwardRef(()=>Heart)],template:`
<a class="card" [routerLink]="['/destination',d.slug]"><ev-heart [dest]="d.id"/><div class="cardphoto"><img [src]="'images/'+d.slug+'.jpg'" alt="" loading="lazy"><span>{{d.style}}</span></div>
<small>{{d.country}} · {{d.region}}</small><h3>{{d.name}} <i>↗</i></h3><p>{{d.summary}}</p>@if(d.dailyCostEstimate){<b class="from">≈ {{d.dailyCostEstimate|currency:'EUR':'symbol':'1.0-0'}} <small>per day on site</small></b>}</a>`})
export class Card {@Input({required:true}) d!:Destination;@Input() from=0;}
export interface Listing{id:string;slug:string;kind:string;title:string;description:string;price:number;capacity:number;from:string;until:string}
/** Cheapest published round-trip fare per destination, used for "From $X" labels. */
export function fromPrices(listings:Listing[]){const m:Record<string,number>={};for(const l of listings)if(l.kind==='Flight'&&(!m[l.slug]||l.price<m[l.slug]))m[l.slug]=l.price;return m;}
/** Small line-icon set used by the app shell and home page. */
const c=(x:number,y:number,r:number)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`;
export const ICONS:Record<string,string>={
 home:'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
 compass:c(12,12,9)+'M15.5 8.5l-2 5-5 2 2-5z',
 trips:'M3.5 7.5h17v12h-17zM9 7.5V4.5h6v3M3.5 12.5h17',
 spark:'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
 map:'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
 heart:'M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z',
 chat:'M4 5h16v11H9.5L4 20z',
 user:c(12,8,4)+'M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6',
 grid:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
 tag:'M3 12V3h9l9 9-9 9z'+c(7.5,7.5,1.2),
 plane:'M10.5 13.5 3 11l1.5-1.5 8 .5 4.5-4.5a2 2 0 0 1 3 3L15.5 13l.5 8-1.5 1.5-2.5-7.5-3.5 3.5.5 2.5-1.5 1-1.5-3-3-1.5 1-1.5 2.5.5z',
 bed:'M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6M7 12.5'+c(7,11.5,1.6),
 bell:'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
 search:c(11,11,7)+'M20 20l-4-4',
 users:c(9,8,3.5)+'M2.5 20c1-3.5 3.6-5.5 6.5-5.5s5.5 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .8 3.2 2.5 3.7 5.2',
 inbox:'M4 4h16v16H4zM4 13h5l1.5 3h3L15 13h5',
 crown:'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
 calendar:'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5',
 logout:'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10',
 login:'M14 4h5v16h-5M9 8l4 4-4 4M3 12h10',
 menu:'M4 7h16M4 12h16M4 17h16',
 pin:'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z'+c(12,10,2.3),
 star:'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z',
 mountain:'M2 20 9 8l4 6 3-4 6 10z',
 landmark:'M3 21h18M5 21V10M19 21V10M9.5 21V10M14.5 21V10M2.5 10 12 4l9.5 6z',
 shield:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
 arrow:'M5 12h14M13 6l6 6-6 6',
 chev:'M9 6l6 6-6 6',
 check:'M5 12.5l4.5 4.5L19 7',
 plus:'M12 5v14M5 12h14',
 x:'M6 6l12 12M18 6L6 18',
 wallet:'M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3M4 7.5V17a2 2 0 0 0 2 2h14V9H6.5A2.5 2.5 0 0 1 4 7.5zM16 14h.01',
 layers:'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
 gear:c(12,12,3)+'M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1',
};
@Component({selector:'ev-icon',standalone:true,template:`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="d"/></svg>`,styles:[':host{display:inline-flex;line-height:0}']})
export class Icon {@Input() set name(n:string){this.d=ICONS[n]||'';} d='';}
/** ÉVASION compass-rose mark. */
@Component({selector:'ev-logo',standalone:true,template:`<svg viewBox="0 0 64 64" width="1em" height="1em" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".55"/><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-width=".6" opacity=".35"/><path fill="currentColor" d="M32 2l4.2 25.8L62 32l-25.8 4.2L32 62l-4.2-25.8L2 32l25.8-4.2z"/><path fill="currentColor" opacity=".55" d="M32 32 45 19l-9.5 13zM32 32 19 45l9.5-13zM32 32 45 45 32 35.5zM32 32 19 19l13 9.5z"/><circle cx="32" cy="32" r="2.6" fill="#1b231d"/></svg>`,styles:[':host{display:inline-flex;line-height:0}']})
export class Logo {}


/** A place anywhere in the world saved to the wishlist. */
export interface SavedPlace{name:string;country:string;kind:string;lat:number;lon:number;image:string|null;created?:string}
const key=(p:{name:string;country:string})=>p.name+'|'+(p.country||'');

/** Wishlist state shared by every heart button: curated destinations (by id) and world places. */
@Injectable({providedIn:'root'})
export class Wishlist{
 private api=inject(Api);private s=inject(Session);private router=inject(Router);
 ids=signal<Set<string>>(new Set());places=signal<SavedPlace[]>([]);notice=signal('');
 constructor(){effect(()=>{if(this.s.user())void this.load();else{this.ids.set(new Set());this.places.set([]);}});}
 async load(){try{const [d,p]=await Promise.all([this.api.get<Destination[]>('destinations/saved'),this.api.get<SavedPlace[]>('world/saved')]);this.ids.set(new Set(d.map(x=>x.id)));this.places.set(p);}catch{/* signed out or offline */}}
 hasDest(id:string){return this.ids().has(id);}
 hasPlace(p:{name:string;country:string}){const k=key(p);return this.places().some(x=>key(x)===k);}
 private async guard(){if(this.s.user())return true;await this.router.navigate(['/sign-in'],{queryParams:{portal:'Client',next:this.router.url}});return false;}
 async toggleDest(id:string){if(!await this.guard())return;const on=this.hasDest(id);
  this.ids.update(s=>{const n=new Set(s);on?n.delete(id):n.add(id);return n;});
  try{await this.api.send(on?'DELETE':'PUT','destinations/'+id+'/save');}catch(e){this.ids.update(s=>{const n=new Set(s);on?n.add(id):n.delete(id);return n;});this.notice.set(message(e));}}
 async togglePlace(p:SavedPlace){if(!await this.guard())return;const on=this.hasPlace(p),k=key(p),before=this.places();
  this.places.set(on?before.filter(x=>key(x)!==k):[{...p},...before]);
  try{if(on)await this.api.send('DELETE','world/saved?'+new URLSearchParams({name:p.name,country:p.country||''}));else await this.api.send('PUT','world/saved',p);}
  catch(e){this.places.set(before);this.notice.set(message(e));}}
}

/** Heart button: add to / remove from the wishlist. Works inside links (does not open them). */
@Component({selector:'ev-heart',standalone:true,imports:[Icon],template:`
<button type="button" class="heart-btn" [class.on]="on()" [class.label]="label" (click)="toggle($event)" [attr.aria-pressed]="on()" [attr.aria-label]="on()?'Remove from wishlist':'Save to wishlist'" [title]="on()?'Remove from wishlist':'Save to wishlist'"><ev-icon name="heart"/>@if(label){<span>{{on()?'Saved':'Save to wishlist'}}</span>}</button>`})
export class Heart{
 w=inject(Wishlist);@Input() dest?:string;@Input() place?:SavedPlace;@Input() label=false;
 on(){return this.dest?this.w.hasDest(this.dest):this.place?this.w.hasPlace(this.place):false;}
 toggle(e:Event){e.preventDefault();e.stopPropagation();if(this.dest)void this.w.toggleDest(this.dest);else if(this.place)void this.w.togglePlace(this.place);}
}

/** The traveler's departure airport, remembered on this device (Casablanca until they choose another). */
export interface Origin{code:string;city:string}
const loadOrigin=():Origin=>{try{const o=JSON.parse(localStorage.getItem('ev-origin')||'null');if(o&&/^[A-Z]{3}$/.test(o.code))return {code:o.code,city:String(o.city||o.code)};}catch{}return {code:'CMN',city:'Casablanca'};};
export const ORIGIN=signal<Origin>(loadOrigin());
export function setOrigin(o:Origin){ORIGIN.set(o);try{localStorage.setItem('ev-origin',JSON.stringify(o));}catch{}}
export const originText=(o:Origin)=>o.city+' ('+o.code+')';
