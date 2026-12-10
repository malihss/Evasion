import {LOC} from './i18n';
import {Component,HostListener,computed,inject,signal} from '@angular/core';
import {FormBuilder,FormsModule,ReactiveFormsModule,Validators} from '@angular/forms';
import {ActivatedRoute,Router,RouterLink} from '@angular/router';
import {RatingSummary} from './charts';
import {Api,Icon,Session,message} from './core';
import {SignInGate} from './travel-tabs';
import {DestPicker,fold,type TripPlace} from './world-trip';

interface Post{id:string;kind:string;author:string;authorId:string;title:string;body:string;slug:string;place:string;country:string;image:string|null;lat:number|null;lon:number|null;date:string;budget:number}
interface Traveler{id:string;name:string;photo:string|null;memberSince:string;style:string|null;interests:string[];stories:number;companions:number;tripsJoined:number;posts:Post[]}
interface JoinRequest{id:string;name:string;title:string;host:boolean;accepted:boolean}

/** The Évasion blog: travel stories and companion requests, for any city in the world. */
@Component({standalone:true,imports:[ReactiveFormsModule,FormsModule,RouterLink,RatingSummary,SignInGate,Icon,DestPicker],template:`
<main class="wrap blog-page">
 <p class="overline">The Évasion blog</p><h1>Stories &amp; travel companions</h1>
 <div class="tabs">@for(k of kinds;track k){<button [class.outline]="tab()!==k" (click)="setTab(k)">{{k==='Story'?'Travel stories':k==='Companion'?'Find companions':k}}</button>}</div>

 @if(tab()==='Booking reviews'){
  <ev-rating-summary [ratings]="ratingValues()"/><div class="actions"><a class="btn" routerLink="/bookings">Write a review →</a><small class="muted">Reviews open after a completed stay.</small></div>
  @for(r of reviews();track r.id){<div class="row"><small>Verified booking · {{r.rating}} / 5</small><p>{{r.text}}</p></div>}@empty{<p>No completed bookings have been reviewed yet.</p>}
 }@else{
  @if(tab()==='Companion'){<p class="intro-line">Find a traveler to share the road with. Open a trip to read the plan and the traveler's profile, then request to join.</p>}
  <div class="blog-tools">
   <label class="blog-search"><ev-icon name="search"/><input [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Filter by city or country" aria-label="Filter by city or country"></label>
   @if(places().length){<div class="chips">@for(p of places();track p){<button type="button" class="chip" [class.on]="fold(q())===fold(p)" (click)="q.set(fold(q())===fold(p)?'':p)">{{p}}</button>}</div>}
   @if(s.user()){<button class="gold-btn" (click)="composing.set(true)"><ev-icon name="plus"/>{{tab()==='Story'?'Write a story':'Post a trip'}}</button>}
  </div>

  <div class="story-grid">@for(p of shown();track p.id;let first=$first){
   <article class="row story" tabindex="0" role="button" [class.featured]="first&&tab()==='Story'&&!q()" [class.buddy]="p.kind==='Companion'" (click)="openPost(p)" (keydown.enter)="openPost(p)">
    <img class="postpic" [src]="pic(p)" alt="" loading="lazy" (error)="noPic($event)">
    <div class="story-body">
     <small class="story-meta"><span>{{where(p)}}</span> · {{date(p.date)}}@if(p.budget){ · ≈ {{money(p.budget)}}}</small>
     <h3>{{p.title}}</h3><p>{{p.body}}</p>
     <div class="story-foot"><small class="byline"><span class="avatar sm">{{p.author.slice(0,1)}}</span>By {{p.author}}</small><b class="story-more">{{p.kind==='Companion'?'See the trip':'Read the story'}} →</b></div>
    </div>
   </article>}</div>
  @if(!shown().length){<p class="empty">@if(q()){Nothing for “{{q()}}” yet. }Be the first to share {{tab()==='Story'?'a travel story':'a companion request'}}.</p>}
  @if(!s.user()){<ev-signin-gate title="Share your story or find companions" text="Reading is open to everyone. Sign in to publish a story, join a trip or contact other travelers."/>}
 }

 @if(s.user()&&requests().length){<section class="panel blog-requests"><h2>My companion requests</h2>
  @for(r of requests();track r.id){<div class="req-row"><span class="avatar sm">{{r.name.slice(0,1)}}</span><div><b>{{r.title}}</b><small>{{r.host?r.name+' wants to join your trip':'Your request'}} · <i [class.ok]="r.accepted">{{r.accepted?'Accepted':'Pending'}}</i></small></div>
   @if(r.host&&!r.accepted){<button class="sm" (click)="act('requests/'+r.id+'/accept')">Accept traveler</button>}@if(r.accepted){<button class="outline sm" (click)="openChat(r.id)">Open chat</button>}</div>}
  @if(chat()){<div class="blog-chat"><h3>Private chat</h3>@for(m of messages();track $index){<p class="msg" [class.mine]="m.mine">{{m.body}}</p>}@empty{<p class="muted">No messages yet. Say hello!</p>}
   <div class="chat-send"><input [formControl]="body" placeholder="Write a message…" (keydown.enter)="send()"><button (click)="send()">Send</button></div></div>}
 </section>}
 <p role="status" class="blog-notice">{{notice()}}</p>

 <!-- Post detail -->
 @if(current();as p){<div class="sheet-back" (click)="closeAll()"></div>
 <section class="sheet" role="dialog" aria-modal="true" [attr.aria-label]="p.title">
  <button class="sheet-x" (click)="closeAll()" aria-label="Close"><ev-icon name="x"/></button>
  <div class="sheet-cover"><img [src]="pic(p)" alt="" (error)="noPic($event)"><div><small class="story-meta"><span>{{p.kind==='Companion'?'Travel companion':'Travel story'}}</span> · {{where(p)}}</small><h2>{{p.title}}</h2></div></div>
  <div class="sheet-body">
   <div class="sheet-main">
    @if(p.kind==='Companion'){<div class="trip-facts">
     <div><ev-icon name="pin"/><small>Destination</small><b>{{where(p)}}</b></div>
     <div><ev-icon name="calendar"/><small>Departure</small><b>{{date(p.date)}}</b></div>
     <div><ev-icon name="wallet"/><small>Budget</small><b>{{p.budget?'≈ '+money(p.budget):'To discuss'}}</b></div></div>}
    @else{<p class="muted">{{date(p.date)}}@if(p.budget){ · budget ≈ {{money(p.budget)}}}</p>}
    <h3>{{p.kind==='Companion'?'The plan':'The story'}}</h3>
    <p class="sheet-text">{{p.body}}</p>
    <div class="actions">
     @if(p.place){<a class="btn outline sm" routerLink="/place" [queryParams]="placeParams(p)" (click)="closeAll()">Discover {{p.place}}</a>}
     @if(s.user()&&p.authorId!==s.user()?.id){<button class="outline sm" (click)="report(p.id)">Report</button>}
    </div>
   </div>
   <aside class="sheet-side">
    <p class="overline">{{p.kind==='Companion'?'Your travel companion':'Written by'}}</p>
    @if(profile();as t){
     <div class="tp-head">@if(t.photo){<img class="avatar lg" [src]="t.photo" alt="">}@else{<span class="avatar lg">{{t.name.slice(0,1)}}</span>}<div><b>{{t.name}}</b><small>Member since {{month(t.memberSince)}}</small></div></div>
     <div class="tp-stats"><div><b>{{t.stories}}</b><small>stories</small></div><div><b>{{t.companions}}</b><small>trips posted</small></div><div><b>{{t.tripsJoined}}</b><small>trips joined</small></div></div>
     @if(t.style||t.interests.length){<div class="chips small">@if(t.style){<i class="chip on">{{t.style}}</i>}@for(i of t.interests;track i){<i class="chip">{{i}}</i>}</div>}
     <button class="outline sm wide" (click)="showProfile(t.id)">See the full profile</button>
    }@else{<div class="skeleton" style="min-height:150px"></div>}
    @if(p.kind==='Companion'){
     @if(!s.user()){<a class="btn gold-btn wide" routerLink="/sign-in" [queryParams]="{portal:'Client',next:'/community?tab=Companion&post='+p.id}">Sign in to join this trip</a>}
     @else if(p.authorId===s.user()?.id){<p class="muted">This is your trip. Requests appear below in My companion requests.</p>}
     @else if(requested(p)){<p class="ok-line"><ev-icon name="check"/>Request sent. You can chat once {{p.author}} accepts.</p>}
     @else{<button class="gold-btn wide" (click)="join(p)">Request to join</button>}}
    @if(s.user()&&p.authorId!==s.user()?.id){<button class="link-btn" (click)="block(p)">Block this traveler</button>}
   </aside>
  </div>
 </section>}

 <!-- Traveler profile -->
 @if(person();as t){<div class="sheet-back" (click)="closeAll()"></div>
 <section class="sheet narrow" role="dialog" aria-modal="true" [attr.aria-label]="t.name">
  <button class="sheet-x" (click)="closeAll()" aria-label="Close"><ev-icon name="x"/></button>
  <div class="tp-hero">@if(t.photo){<img class="avatar xl" [src]="t.photo" alt="">}@else{<span class="avatar xl">{{t.name.slice(0,1)}}</span>}
   <div><p class="overline">Traveler</p><h2>{{t.name}}</h2><small class="muted">Member since {{month(t.memberSince)}}</small></div></div>
  <div class="tp-stats big"><div><b>{{t.stories}}</b><small>stories</small></div><div><b>{{t.companions}}</b><small>trips posted</small></div><div><b>{{t.tripsJoined}}</b><small>trips joined</small></div></div>
  @if(t.style||t.interests.length){<div class="chips small">@if(t.style){<i class="chip on">{{t.style}}</i>}@for(i of t.interests;track i){<i class="chip">{{i}}</i>}</div>}
  <h3>Posts by {{t.name}}</h3>
  <div class="tp-posts">@for(x of t.posts;track x.id){<button type="button" class="tp-post" (click)="openPost(x)"><img [src]="pic(x)" alt="" (error)="noPic($event)"><span><small>{{x.kind==='Companion'?'Companion':'Story'}} · {{where(x)}}</small><b>{{x.title}}</b></span></button>}@empty{<p class="muted">No public posts yet.</p>}</div>
 </section>}

 <!-- Compose -->
 @if(composing()){<div class="sheet-back" (click)="composing.set(false)"></div>
 <section class="sheet narrow" role="dialog" aria-modal="true" aria-label="Publish">
  <button class="sheet-x" (click)="composing.set(false)" aria-label="Close"><ev-icon name="x"/></button>
  <p class="overline">{{tab()==='Companion'?'Find a travel companion':'Share your trip'}}</p><h2>{{tab()==='Companion'?'Post a trip':'Write a story'}}</h2>
  <form class="stack" [formGroup]="form" (ngSubmit)="publish()">
   <label>Title<input formControlName="title" [placeholder]="tab()==='Companion'?'Two weeks in Japan in April':'Sunrise over the blue city'"></label>
   <label>Destination · any city in the world<ev-dest-picker [value]="where_()" (chosen)="where_.set($event)"/></label>
   <div class="formgrid"><label>{{tab()==='Companion'?'Departure date':'Travel date'}}<input type="date" formControlName="date"></label><label>Budget (EUR)<input type="number" min="0" formControlName="budget"></label></div>
   <label>{{tab()==='Companion'?'Your plan and the companion you are looking for':'Your story'}}<textarea formControlName="body" rows="6"></textarea></label>
   <small class="muted">Your display name and these details will be public. Keep contact details private: use the chat once a request is accepted.</small>
   @if(formError()){<p class="booking-alert" role="alert">{{formError()}}</p>}
   <button class="gold-btn" [disabled]="busy()">Publish</button>
  </form>
 </section>}
</main>`})
export class Community{
 private api=inject(Api);s=inject(Session);private fb=inject(FormBuilder);private route=inject(ActivatedRoute);private router=inject(Router);
 kinds=['Story','Companion','Booking reviews'];fold=fold;
 posts=signal<Post[]>([]);reviews=signal<{id:string;rating:number;text:string}[]>([]);requests=signal<JoinRequest[]>([]);
 tab=signal(this.kinds.includes(this.route.snapshot.queryParamMap.get('tab')||'')?this.route.snapshot.queryParamMap.get('tab')!:'Story');
 q=signal('');current=signal<Post|null>(null);profile=signal<Traveler|null>(null);person=signal<Traveler|null>(null);
 composing=signal(false);where_=signal<TripPlace|null>(null);busy=signal(false);formError=signal('');
 chat=signal('');messages=signal<{body:string;mine:boolean}[]>([]);notice=signal('');body=this.fb.nonNullable.control('');
 sent=signal<Set<string>>(new Set());
 form=this.fb.nonNullable.group({title:['',Validators.required],date:['',Validators.required],budget:[0,Validators.min(0)],body:['',Validators.required]});
 ofTab=computed(()=>this.posts().filter(p=>p.kind===this.tab()));
 shown=computed(()=>{const t=fold(this.q());return this.ofTab().filter(p=>!t||fold(this.where(p)+' '+p.title).includes(t));});
 places=computed(()=>[...new Set(this.ofTab().map(p=>p.place||p.slug).filter(Boolean))].slice(0,12));
 ratingValues(){return this.reviews().map(r=>r.rating);}

 constructor(){void this.load().then(()=>{const id=this.route.snapshot.queryParamMap.get('post');const p=id&&this.posts().find(x=>x.id===id);if(p)this.openPost(p);});}
 @HostListener('document:keydown.escape') esc(){this.closeAll();}
 async load(){try{const [p,r]=await Promise.all([this.api.get<Post[]>('community/posts'),this.api.get<{id:string;rating:number;text:string}[]>('community/reviews')]);this.posts.set(p);this.reviews.set(r);if(this.s.user())this.requests.set(await this.api.get('community/requests'));}catch(e){this.notice.set(message(e));}}
 setTab(k:string){this.tab.set(k);this.q.set('');void this.router.navigate([],{queryParams:{tab:k},replaceUrl:true});}

 where(p:Post){const n=p.place||p.slug;return n?(p.country?n+', '+p.country:n):'';}
 pic(p:Post){return p.image||(p.slug?'images/'+p.slug+'.jpg':'images/santorini.jpg');}
 noPic(e:Event){const i=e.target as HTMLImageElement;if(!i.src.endsWith('images/santorini.jpg'))i.src='images/santorini.jpg';}
 date(d:string){return new Date(d+'T00:00:00Z').toLocaleDateString(LOC,{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});}
 month(d:string){return new Date(d).toLocaleDateString(LOC,{month:'long',year:'numeric'});}
 money(v:number){return new Intl.NumberFormat(LOC,{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(v);}
 placeParams(p:Post){return p.lat!=null&&p.lon!=null?{name:p.place,country:p.country,kind:'City',lat:p.lat,lon:p.lon}:{name:p.place,country:p.country};}
 requested(p:Post){return this.sent().has(p.id)||this.requests().some(r=>!r.host&&r.title===p.title);}

 openPost(p:Post){this.person.set(null);this.current.set(p);this.profile.set(null);document.body.classList.add('no-scroll');
  void this.api.get<Traveler>('community/travelers/'+p.authorId).then(t=>{if(this.current()?.id===p.id)this.profile.set(t);}).catch(()=>undefined);}
 async showProfile(id:string){const t=this.profile()?.id===id?this.profile():await this.api.get<Traveler>('community/travelers/'+id).catch(()=>null);if(!t)return;this.current.set(null);this.person.set(t);document.body.classList.add('no-scroll');}
 closeAll(){this.current.set(null);this.person.set(null);this.composing.set(false);document.body.classList.remove('no-scroll');}

 async act(path:string,data?:unknown){try{await this.api.send('POST','community/'+path,data);await this.load();return true;}catch(e){this.notice.set(message(e));return false;}}
 async join(p:Post){if(await this.act('posts/'+p.id+'/join')){this.sent.update(s=>new Set(s).add(p.id));this.notice.set('Request sent to '+p.author+'.');}}
 async block(p:Post){if(!window.confirm('Block '+p.author+'? You will no longer see each other’s posts.'))return;if(await this.act('block/'+p.authorId)){this.closeAll();this.notice.set(p.author+' is blocked.');}}
 report(id:string){const reason=window.prompt('What should the moderation team review?');if(reason?.trim())void this.act('posts/'+id+'/report',{text:reason}).then(ok=>{if(ok)this.notice.set('Thank you. The moderation team will review this post.');});}
 async publish(){const w=this.where_();this.formError.set('');
  if(this.form.invalid||!w){this.formError.set('Complete the title, destination, date and text.');return;}
  this.busy.set(true);
  try{const img=await this.api.get<{name:string;country:string;image:string|null}[]>('world/atlas').then(a=>a.find(x=>fold(x.name)===fold(w.name))?.image??null).catch(()=>null);
   await this.api.send('POST','community/posts',{...this.form.getRawValue(),kind:this.tab(),slug:w.slug||null,place:w.name,country:w.country,image:img,lat:w.lat||null,lon:w.lon||null});
   this.form.reset();this.where_.set(null);this.composing.set(false);document.body.classList.remove('no-scroll');this.notice.set('Published.');await this.load();}
  catch(e){this.formError.set(message(e));}finally{this.busy.set(false);}}
 async openChat(id:string){try{this.messages.set(await this.api.get('community/requests/'+id+'/messages'));this.chat.set(id);}catch(e){this.notice.set(message(e));}}
 async send(){if(this.body.value.trim()&&await this.act('requests/'+this.chat()+'/messages',{text:this.body.value})){this.body.reset();await this.openChat(this.chat());}}
}
