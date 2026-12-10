import {Component,inject,signal} from '@angular/core';
import {ReactiveFormsModule,FormBuilder,Validators} from '@angular/forms';
import {ActivatedRoute,Router,RouterLink} from '@angular/router';
import {Api,Session,Traveler,Destination,Trip,Icon,Logo,isPro,message,Heart,Wishlist} from './core';

import {computed} from '@angular/core';

const PORTALS:{role:string;icon:string;title:string;text:string;photo:string;points:string[]}[]=[
 {role:'Client',icon:'user',title:'Traveler',text:'Discover destinations, book flights and journeys, and plan every day of your trip.',photo:'santorini',points:['Flights anywhere in the world','Curated journeys & AI Planner','Trips, bookings and wishlist']},
 {role:'Agency',icon:'trips',title:'Évasion agency',text:'The agency team runs Évasion: offers, bookings, clients, guides and tailor-made requests.',photo:'suite',points:['Offers, prices and departures','Bookings, payments and clients','Guide team and assignments']},
 {role:'Guide',icon:'map',title:'Évasion guides',text:'Guides of the Évasion team: your missions, your tours and your availability.',photo:'banff',points:['Missions assigned by the agency','Tours and availability','Client requests']}];
/** Agency staff accounts (manager or agent) sign in to the Agency portal. */
const portalOf=(role:string)=>role==='Admin'?'Agency':role;

@Component({standalone:true,imports:[ReactiveFormsModule,RouterLink,Icon,Logo],template:`
@if(!portal()){
<main class="portal-choice">
 <div class="pc-head"><ev-logo class="pc-logo"/><p class="overline">Welcome to Évasion</p><h1>Choose your space</h1><p class="muted">Travelers, the agency team and our guides each have their own space. <a routerLink="/explore">Or just browse destinations without an account →</a></p>@if(expired){<p class="booking-alert">Your session has expired. Please sign in again.</p>}</div>
 <div class="pc-grid">@for(p of portals;track p.role){<a class="pc-card" routerLink="/sign-in" [queryParams]="{portal:p.role}" [style.backgroundImage]="'linear-gradient(0deg,#0e130ff2 35%,#0e130f59),url(/images/'+p.photo+'.jpg)'">
  <span class="pc-icon"><ev-icon [name]="p.icon"/></span><small>{{p.role}} portal</small><h2>{{p.title}}</h2><p>{{p.text}}</p><ul>@for(x of p.points;track x){<li><ev-icon name="check"/>{{x}}</li>}</ul><span class="btn gold-btn">Enter <ev-icon name="arrow"/></span></a>}</div>
</main>}
@else{@if(info();as p){
<main class="auth">
 <div class="auth-photo" [style.backgroundImage]="'linear-gradient(0deg,#0e130fe6,#0e130f40),url(/images/'+p.photo+'.jpg)'"><div class="auth-photo-text"><span class="pc-icon"><ev-icon [name]="p.icon"/></span><small>{{p.role}} portal</small><h2>{{p.title}}</h2><p>{{p.text}}</p></div></div>
 <section>
  <a class="back-link" routerLink="/sign-in" [queryParams]="{}"><ev-icon name="arrow" class="flip"/> Choose another portal</a>
  <p class="overline">Évasion · {{p.title}}</p>
  <h1>{{mode()==='login'?'Welcome back':mode()==='register'?'Create your account':'Join our guide team'}}</h1>
  @if(mode()==='apply'){<p class="muted">Apply to guide for Évasion. The agency reviews every application before your space opens.</p>}
  @if(expired){<p class="booking-alert">Your session has expired. Please sign in again.</p>}
  <form [formGroup]="form" (ngSubmit)="submit()">
   @if(mode()!=='login'){<label>Your full name<input formControlName="displayName" autocomplete="name"></label>}
   <label>Email<input type="email" formControlName="email" autocomplete="email"></label>
   <label>Password<input type="password" formControlName="password" [attr.autocomplete]="mode()==='login'?'current-password':'new-password'"></label>
   @if(mode()==='login'){<a class="forgot-link" routerLink="/reset-password">Forgot your password?</a>}
   @if(mode()!=='login'){<small class="hint">At least 8 characters, with an uppercase letter, a lowercase letter and a number.</small>}
   @if(mode()==='apply'){
    <label>Professional name<input formControlName="proName"></label>
    <label>Languages spoken<input formControlName="languages" placeholder="French, English, Arabic"></label>
    <label>Presentation<textarea rows="4" formControlName="biography" placeholder="Your experience, specialities and destinations"></textarea></label>}
   @if(error()){<div role="alert" class="booking-alert">{{error()}}@if(other();as o){<button type="button" class="gold-btn switch-portal" (click)="goTo(o)" [disabled]="busy()">Continue to the {{o==='Client'?'Traveler':o}} space <ev-icon name="arrow"/></button>}</div>}
   <button class="gold-btn" [disabled]="busy()">{{busy()?'Please wait…':mode()==='login'?'Sign in':mode()==='register'?'Create my account':'Send my application'}} <ev-icon name="arrow"/></button>
  </form>
  @if(p.role!=='Agency'){<p class="switch">@if(mode()==='login'){New to Évasion? <a routerLink="/sign-in" [queryParams]="{portal:p.role,mode:p.role==='Client'?'register':'apply'}">{{p.role==='Client'?'Create an account':'Apply to become a guide'}}</a>}@else{Already have an account? <a routerLink="/sign-in" [queryParams]="{portal:p.role}">Sign in</a>}</p>}
  @if(p.role==='Client'){<a class="browse-free" routerLink="/explore"><ev-icon name="compass"/><span><b>Just looking?</b> Browse destinations, flights and hotels without an account</span><ev-icon name="arrow"/></a>}
  @else{<p class="switch muted">Agency team accounts are created by the agency manager.</p>}
 </section>
</main>}}`})
export class Access {
 private route=inject(ActivatedRoute);private router=inject(Router);private api=inject(Api);private session=inject(Session);
 portals=PORTALS;portal=signal('');other=signal('');mode=signal<'login'|'register'|'apply'>('login');busy=signal(false);error=signal('');expired=false;
 info=computed(()=>PORTALS.find(p=>p.role===this.portal())||null);
 form=inject(FormBuilder).nonNullable.group({displayName:'',email:['',[Validators.required,Validators.email]],password:['',Validators.required],proName:'',languages:'',biography:''});
 constructor(){this.route.queryParamMap.subscribe(q=>{const p=portalOf(q.get('portal')||'');this.portal.set(PORTALS.some(x=>x.role===p)?p:'');
  const m=q.get('mode');this.mode.set(this.route.snapshot.data['register']&&!p?'register':m==='register'&&p==='Client'?'register':m==='apply'&&p==='Guide'?'apply':'login');
  if(this.route.snapshot.data['register']&&!p)this.portal.set('Client');this.expired=q.get('expired')==='1';if(!this.switching){this.error.set('');this.other.set('');}});}
 private switching=false;
 /** Same credentials, right portal: switch and sign in again without retyping. */
 async goTo(role:string){this.switching=true;await this.router.navigate(['/sign-in'],{queryParams:{portal:role}});this.switching=false;this.mode.set('login');await this.submit();}
 private check(){const f=this.form.getRawValue(),m=this.mode();
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email))return 'Enter a valid email address.';
  if(!f.password)return 'Enter your password.';
  if(m!=='login'){if(f.displayName.trim().length<2)return 'Enter your full name.';if(!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(f.password))return 'Your password needs 8+ characters with an uppercase letter, a lowercase letter and a number.';}
  if(m==='apply'){if(f.proName.trim().length<2)return 'Enter your professional name.';if(!f.languages.trim())return 'List the languages you speak.';if(f.biography.trim().length<20)return 'Write a short presentation (20 characters minimum).';}
  return '';}
 async submit(){this.error.set('');this.other.set('');const problem=this.check();if(problem){this.error.set(problem);return;}
  const f=this.form.getRawValue(),m=this.mode(),portal=this.portal();this.busy.set(true);
  try{
   const response=await this.api.send<{token:string;user:Traveler}>('POST','auth/'+(m==='login'?'login':'register'),m==='login'?{email:f.email,password:f.password}:{displayName:f.displayName.trim(),email:f.email,password:f.password});
   this.session.accept(response);
   if(m==='apply')await this.api.send('POST','market/apply',{role:portal,name:f.proName.trim(),biography:f.biography.trim(),languages:f.languages.trim()});
   await this.session.loadAccount();
   const role=isPro(this.session.account())?portalOf(this.session.account().role):'Client';
   if(role!==portal){await this.session.logout().catch(()=>this.session.clear());
    this.other.set(role);this.error.set(role==='Client'?'This is a traveler account. Please use the Traveler space.':'This account belongs to the '+role+' space, not the '+(portal==='Client'?'Traveler':portal)+' space.');return;}
   const next=this.route.snapshot.queryParamMap.get('next');const home=this.session.home();
   await this.router.navigateByUrl(portal==='Client'&&next?.startsWith('/')&&!next.startsWith('//')?next:home);
  }catch(e){if(m==='apply'&&this.session.user())await this.router.navigateByUrl('/partners');else this.error.set(message(e));}
  finally{this.busy.set(false);}}
}
@Component({standalone:true,imports:[RouterLink,ReactiveFormsModule,Icon,Heart],template:`
<main class="wrap client-page">
@if(error()){<p role="alert">{{error()}} <button (click)="load()">Retry</button></p>}@else if(!ready()){<div class="skeleton"></div>}@else{
@switch(tab()){
@case('trips'){
<div class="section-head"><div><p class="overline">My travel</p><h1>My trips</h1><p class="muted">Your itineraries, day by day. Open one to edit activities, budget and companions.</p></div><a class="btn gold-btn" routerLink="/plan">New itinerary <ev-icon name="arrow"/></a></div>
@for(t of trips();track t.id){<a class="row triplink" [routerLink]="['/trip',t.id]"><div><small>{{t.destinationName}} · {{t.startDate}} — {{t.endDate}}</small><h3>{{t.name}}</h3></div><span>Open itinerary →</span></a>}
@empty{<div class="empty-state"><ev-icon name="trips"/><h3>No trip yet</h3><p>Create an itinerary to organise your days, activities and budget.</p><a class="btn gold-btn" routerLink="/plan">Plan my first trip</a></div>}}
@case('wishlist'){
<section class="profile-hero"><span class="avatar xl">@if(photo()){<img [src]="photo()" alt="">}@else{ {{(session.user()?.displayName||'?').slice(0,1)}} }</span>
 <div class="ph-id"><p class="overline">Traveler profile</p><h1>{{session.user()?.displayName}}</h1>@if(profileForm.value.preferredStyle){<span class="ph-badge">{{profileForm.value.preferredStyle}} traveler</span>}</div>
 <div class="ph-stats"><a routerLink="/client" [queryParams]="{tab:'trips'}"><strong>{{trips().length}}</strong><span>Trips</span></a><a routerLink="/bookings"><strong>{{bookingCount()}}</strong><span>Bookings</span></a><a><strong>{{savedNow().length+w.places().length}}</strong><span>Saved</span></a></div>
 <a class="btn outline sm" routerLink="/client" [queryParams]="{tab:'settings'}"><ev-icon name="user"/>Edit profile</a></section>
<div class="section-head"><div><p class="overline">My travel</p><h2>My wishlist</h2><p class="muted">Destinations you saved. Book one when you are ready.</p></div><a class="view-all" routerLink="/explore">Find more <ev-icon name="arrow"/></a></div>
<div class="wish-grid">@for(d of savedNow();track d.id){<article class="wish"><a [routerLink]="['/destination',d.slug]" class="wish-photo"><img [src]="'images/'+d.slug+'.jpg'" alt="" loading="lazy"><span class="wish-style">{{d.style}}</span></a>
 <ev-heart class="wish-heart-pos" [dest]="d.id"/>
 <div class="wish-body"><small>{{d.country}}</small><h3>{{d.name}}</h3><p>≈ {{d.dailyCostEstimate}} {{d.currency}} <span>per day on site</span></p>
 <div class="wish-actions"><a class="btn gold-btn sm" routerLink="/market" [queryParams]="{slug:d.slug}">Book this trip</a><a class="btn outline sm" [routerLink]="['/destination',d.slug]">Details</a></div></div></article>}@for(p of w.places();track p.name+p.country){<article class="wish"><a routerLink="/place" [queryParams]="{name:p.name,country:p.country,kind:p.kind,lat:p.lat,lon:p.lon}" class="wish-photo">@if(p.image){<img [src]="p.image" alt="" loading="lazy">}@else{<span class="wish-noimg"><ev-icon name="compass"/></span>}<span class="wish-style">{{p.kind}}</span></a>
 <ev-heart class="wish-heart-pos" [place]="p"/>
 <div class="wish-body"><small>{{p.country}}</small><h3>{{p.name}}</h3><p><span>Saved from the world atlas</span></p>
 <div class="wish-actions"><a class="btn gold-btn sm" routerLink="/market" [queryParams]="{place:p.name,country:p.country,lat:p.lat,lon:p.lon}">Build this trip</a><a class="btn outline sm" routerLink="/place" [queryParams]="{name:p.name,country:p.country,kind:p.kind,lat:p.lat,lon:p.lon}">Details</a></div></div></article>}@if(!savedNow().length&&!w.places().length){<div class="empty-state"><ev-icon name="heart"/><h3>Your wishlist is empty</h3><p>Open a destination and choose “Save to wishlist”.</p><a class="btn gold-btn" routerLink="/explore">Browse destinations</a></div>}</div>}
@case('settings'){
<div class="section-head"><div><p class="overline">My travel</p><h1>Settings</h1><p class="muted">Your profile and travel preferences. The assistant uses them to suggest trips.</p></div></div>
<section class="profile-card" aria-label="Profile"><span class="avatar xl">@if(photo()){<img [src]="photo()" alt="">}@else{ {{(session.user()?.displayName||'?').slice(0,1)}} }</span>
<div class="profile-id"><h2>{{session.user()?.displayName}}</h2><small>{{session.user()?.email}}</small></div></section>
<section class="panel settings"><form class="stack" [formGroup]="profileForm" (ngSubmit)="saveProfile()"><div class="formgrid"><label>Display name<input formControlName="displayName" autocomplete="name"></label><label>Preferred travel style<select formControlName="preferredStyle"><option value="">No preference</option>@for(x of styles;track x){<option>{{x}}</option>}</select></label><label>Daily budget (EUR)<input type="number" min="0" formControlName="defaultDailyBudget"></label></div>
<label>Interests<input formControlName="interests" placeholder="Cuisine, gardens, photography"></label>
<label>Profile photo (JPG, PNG or WebP, 2 MB max)<input type="file" accept="image/jpeg,image/png,image/webp" (change)="upload($event)"></label>
<button class="gold-btn" [disabled]="saving()">Save profile</button>@if(profileNotice()){<p role="status">{{profileNotice()}}</p>}</form></section>}
@default{
<section class="welcome"><span class="avatar xl">@if(photo()){<img [src]="photo()" alt="">}@else{ {{(session.user()?.displayName||'?').slice(0,1)}} }</span><div><p class="overline">My space</p><h1>{{trips().length||bookingCount()||saved().length?'Welcome back':'Welcome'}}, {{(session.user()?.displayName||'').split(' ')[0]}}</h1><p class="muted">Everything about your travels in one place. Follow the steps below, or jump to a section.</p></div></section>
<section class="journey-steps" aria-label="Your journey in four steps">
@for(st of steps();track st.n){<a class="jstep" [class.done]="st.done" [class.next]="st.n===nextStep()" [routerLink]="st.link"><span class="jnum">@if(st.done){<ev-icon name="check"/>}@else{ {{st.n}} }</span><div><b>{{st.title}}</b><small>{{st.text}}</small></div>@if(st.n===nextStep()){<em>Next step</em>}</a>}
</section>
<div class="stat-grid mine">
<a class="stat" routerLink="/client" [queryParams]="{tab:'trips'}"><strong>{{trips().length}}</strong><span>Trips planned</span></a>
<a class="stat" routerLink="/bookings"><strong>{{bookingCount()}}</strong><span>Bookings</span></a>
<a class="stat" routerLink="/client" [queryParams]="{tab:'wishlist'}"><strong>{{savedNow().length+w.places().length}}</strong><span>Saved destinations</span></a>
<a class="stat" routerLink="/requests"><strong><ev-icon name="inbox"/></strong><span>Requests to professionals</span></a>
</div>
<div class="section-head"><h2>What would you like to do?</h2></div>
<div class="client-actions"><a routerLink="/market"><span><ev-icon name="plane"/></span><div><h3>Book a journey</h3><small>Flights, seats, hotels and activities</small></div><ev-icon name="arrow"/></a><a routerLink="/assistant"><span><ev-icon name="spark"/></span><div><h3>Let the AI Planner propose a trip</h3><small>Based on your budget and style</small></div><ev-icon name="arrow"/></a><a routerLink="/ask"><span><ev-icon name="chat"/></span><div><h3>Ask a professional</h3><small>A guide or agency prepares a proposal</small></div><ev-icon name="arrow"/></a><a routerLink="/plan"><span><ev-icon name="calendar"/></span><div><h3>Plan my days</h3><small>Itinerary, map and budget</small></div><ev-icon name="arrow"/></a></div>
@if(trips().length){<div class="section-head"><h2>Latest trips</h2><a class="view-all" routerLink="/client" [queryParams]="{tab:'trips'}">All trips <ev-icon name="arrow"/></a></div>
@for(t of trips().slice(0,3);track t.id){<a class="row triplink" [routerLink]="['/trip',t.id]"><div><small>{{t.destinationName}} · {{t.startDate}} — {{t.endDate}}</small><h3>{{t.name}}</h3></div><span>Open itinerary →</span></a>}}
}}}</main>`})
export class Workspace {
 session=inject(Session);private api=inject(Api);trips=signal<Trip[]>([]);saved=signal<Destination[]>([]);ready=signal(false);error=signal('');
 bookingCount=signal(0);photo=signal('');saving=signal(false);profileNotice=signal('');styles=['Relaxed','Cultural','Adventure','Romantic','Foodie','Nature'];
 profileForm=inject(FormBuilder).nonNullable.group({displayName:['',[Validators.required,Validators.minLength(2),Validators.maxLength(60)]],preferredStyle:'',defaultDailyBudget:[0,Validators.min(0)],homeCurrency:'EUR',interests:''});
 private route=inject(ActivatedRoute);tab=signal('overview');
 steps=computed(()=>{const t=this.trips().length,b=this.bookingCount(),w=this.saved().length;return [
  {n:1,title:'Choose a destination',text:'Browse the atlas and save favourites',link:'/explore',done:w>0||b>0||t>0},
  {n:2,title:'Book your journey',text:'Flights, seats, hotel and activities',link:'/market',done:b>0},
  {n:3,title:'Plan your days',text:'Build a day-by-day itinerary',link:'/plan',done:t>0},
  {n:4,title:'Travel & share',text:'Review your stay, meet companions',link:'/community',done:false}];});
 nextStep=computed(()=>this.steps().find(s=>!s.done)?.n??4);
 constructor(){this.route.queryParamMap.subscribe(q=>this.tab.set(q.get('tab')||'overview'));void this.load();}
 async load(){this.error.set('');try{const [t,s]=await Promise.all([this.api.get<Trip[]>('trips'),this.api.get<Destination[]>('destinations/saved')]);this.trips.set(t);this.saved.set(s);this.ready.set(true);void this.loadExtras();}catch(e){this.error.set(message(e));}}
 private async loadExtras(){try{const [b,p]=await Promise.all([this.api.get<unknown[]>('market/bookings'),this.api.get<{user:{photoUrl:string|null};preferredStyle:string|null;defaultDailyBudget:number|null;homeCurrency:string;interests:string[]}>('profile')]);this.bookingCount.set(b.length);this.photo.set(p.user.photoUrl||'');
  this.profileForm.patchValue({displayName:this.session.user()?.displayName||'',preferredStyle:p.preferredStyle||'',defaultDailyBudget:p.defaultDailyBudget??0,homeCurrency:p.homeCurrency||'EUR',interests:(p.interests||[]).join(', ')});}catch{/* optional profile details */}}
 w=inject(Wishlist);
 /** Saved curated destinations, kept in step with heart clicks on this page. */
 savedNow(){const ids=this.w.ids();return this.saved().filter(d=>ids.has(d.id));}
 async unsave(d:Destination){try{await this.api.send('DELETE','destinations/'+d.id+'/save');this.saved.update(l=>l.filter(x=>x.id!==d.id));}catch(e){this.profileNotice.set(message(e));}}
 async saveProfile(){if(this.profileForm.invalid){this.profileNotice.set('Enter a name of 2 to 60 characters and a budget of 0 or more.');return;}const f=this.profileForm.getRawValue();this.saving.set(true);this.profileNotice.set('');
  try{await this.api.send('PUT','profile',{displayName:f.displayName,preferredStyle:f.preferredStyle||null,defaultDailyBudget:f.defaultDailyBudget,homeCurrency:f.homeCurrency||'EUR',interests:f.interests.split(',').map(x=>x.trim()).filter(Boolean)});this.session.user.update(u=>u&&{...u,displayName:f.displayName});this.profileNotice.set('Profile saved.');}catch(e){this.profileNotice.set(message(e));}finally{this.saving.set(false);}}
 async upload(event:Event){const input=event.target as HTMLInputElement,file=input.files?.[0];if(!file)return;if(file.size>2*1024*1024){this.profileNotice.set('The image must be 2 MB or smaller.');input.value='';return;}
  const body=new FormData();body.append('file',file);try{const p=await this.api.send<{user:{photoUrl:string|null}}>('POST','profile/photo',body);this.photo.set(p.user.photoUrl||'');this.profileNotice.set('Photo updated.');}catch(e){this.profileNotice.set(message(e));}finally{input.value='';}}
}
