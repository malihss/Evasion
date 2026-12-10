import {Component,inject,signal} from '@angular/core';
import {FormBuilder,ReactiveFormsModule,Validators} from '@angular/forms';
import {ActivatedRoute,Router,RouterLink} from '@angular/router';
import {DomSanitizer} from '@angular/platform-browser';
import {HttpClient} from '@angular/common/http';
import {firstValueFrom} from 'rxjs';
import {Api,Destination,Trip,message} from './core';

import {TripMap} from './trip-map';

@Component({standalone:true,imports:[ReactiveFormsModule],template:`
<main class="wrap narrow"><p class="overline">Trip atelier</p><h1>Plan your journey</h1>
<form class="panel stack" [formGroup]="form" (ngSubmit)="create()"><label>Trip name<input formControlName="name" placeholder="A weekend in the medina"></label><label>Destination<select formControlName="destinationId"><option value="">Choose a destination</option>@for(d of destinations();track d.id){<option [value]="d.id">{{d.name}}, {{d.country}}</option>}</select></label>
<div class="formgrid"><label>Arrival<input type="date" formControlName="startDate"></label><label>Departure<input type="date" formControlName="endDate" [min]="form.controls.startDate.value"></label></div>
<div class="formgrid"><label>Travelers<input type="number" formControlName="travelers" min="1" max="50"></label><label>Total budget (EUR)<input type="number" formControlName="budgetMax" min="0"></label><label>Travel style<select formControlName="style">@for(s of styles;track s){<option>{{s}}</option>}</select></label></div>
<label>Interests<input formControlName="interests" placeholder="Cuisine, gardens, photography"></label>@if(error()){<p role="alert">{{error()}}</p>}<button [disabled]="busy()">Create itinerary →</button></form></main>`})
export class Plan {
 private api=inject(Api);private r=inject(Router);private route=inject(ActivatedRoute);
 styles=['Relaxed','Cultural','Adventure','Romantic','Foodie','Nature'];destinations=signal<Destination[]>([]);error=signal('');busy=signal(false);
 form=inject(FormBuilder).nonNullable.group({name:['',[Validators.minLength(2),Validators.required]],destinationId:[this.route.snapshot.queryParamMap.get('destination')||'',Validators.required],startDate:['',Validators.required],endDate:['',Validators.required],travelers:[2,[Validators.min(1),Validators.max(50)]],budgetMax:[1500,Validators.min(0)],style:'Relaxed',interests:''});
 constructor(){this.api.get<Destination[]>('destinations').then(x=>this.destinations.set(x)).catch(e=>this.error.set(message(e)));}
 async create(){const f=this.form.getRawValue();if(this.form.invalid||f.endDate<f.startDate){this.error.set('Choose a destination, a name and valid travel dates.');return;}this.busy.set(true);try{const t=await this.api.send<Trip>('POST','trips',{...f,interests:f.interests.split(',').map(s=>s.trim()).filter(Boolean)});await this.r.navigate(['/trip',t.id]);}catch(e){this.error.set(message(e));}finally{this.busy.set(false);}}
}
interface Activity{id:string;title:string;type:string;estimatedCost:number;startTime:string|null;endTime?:string|null;notes:string|null;bookingUrl?:string|null;placeId?:string|null;assignedToUserId?:string|null;latitude?:number|null;longitude?:number|null}
interface Day{id:string;dayNumber:number;date:string;title?:string|null;activities:Activity[]}
interface Itinerary extends Trip{days:Day[];destinationLatitude:number;destinationLongitude:number;myRole:string;destinationSlug:string}
interface Budget{itineraryEstimate:number;plannedTotal:number;items:{id:string;description:string;plannedAmount:number}[]}
@Component({standalone:true,imports:[ReactiveFormsModule,RouterLink,TripMap],template:`
<main class="wrap"><a routerLink="/workspace">← My journeys</a>@if(t();as trip){<p class="overline">{{trip.destinationName}} · {{trip.travelers}} travelers</p><h1>{{trip.name}}</h1><p>{{trip.startDate}} — {{trip.endDate}}</p>
<div class="actions trip-actions"><button class="outline" (click)="view.set('Travel together')">Share trip ↗</button><button class="outline" [disabled]="busy()" (click)="exportPdf()">Export PDF ↓</button></div>
<div class="tabs" aria-label="Trip views">@for(v of views;track v){<button [class.outline]="view()!==v" (click)="view.set(v)">{{v}}</button>}</div>
@if(view()==='Timeline'||view()==='Calendar'){<div [class.calendar]="view()==='Calendar'">@for(d of trip.days;track d.id){<section class="row"><small>Day {{d.dayNumber}} · {{d.date}}</small>@for(a of d.activities;track a.id;let i=$index){<div class="activity" [draggable]="editable" (dragstart)="drag={day:d.id,from:i}" (dragover)="$event.preventDefault()" (drop)="drop(d,i)"><div><h4>{{a.title}}</h4><small>{{a.startTime?.slice(0,5)}} {{a.type}} · {{trip.currency}} {{a.estimatedCost}}</small></div>
@if(editable){<div class="actions"><button class="outline" [disabled]="i===0||busy()" aria-label="Move earlier" (click)="move(d,i,i-1)">↑</button><button class="outline" [disabled]="i===d.activities.length-1||busy()" aria-label="Move later" (click)="move(d,i,i+1)">↓</button><button class="outline" (click)="edit(d,a)">Edit</button><button class="outline" [disabled]="busy()" (click)="remove(a)">Remove</button></div>}</div>}@empty{<p>No activities planned.</p>}
@if(editable){<button class="outline" (click)="edit(d)">Add activity</button>}
@if(dayId()===d.id){<form class="formgrid" [formGroup]="activity" (ngSubmit)="saveActivity()"><label>Activity name<input formControlName="title"></label><label>Category<select formControlName="type">@for(k of types;track k){<option>{{k}}</option>}</select></label><label>Time<input type="time" formControlName="startTime"></label><label>Estimated cost<input type="number" min="0" formControlName="estimatedCost"></label><button [disabled]="busy()">Save activity</button><button type="button" class="outline" (click)="dayId.set('')">Close</button></form>}</section>}</div>}
@if(view()==='Map'){<ev-trip-map [trip]="trip" [path]="path" [editable]="editable"/>}
@if(view()==='Budget'){<section class="panel"><h2>Trip budget</h2><p>Budget limit <b>{{trip.currency}} {{trip.budgetMax}}</b> · Itinerary estimate <b>{{budget()?.itineraryEstimate}}</b> · Planned expenses <b>{{budget()?.plannedTotal}}</b></p>@for(b of budget()?.items;track b.id){<div>{{b.description}} · {{trip.currency}} {{b.plannedAmount}}</div>}
@if(editable){<form class="formgrid" [formGroup]="expense" (ngSubmit)="addExpense()"><label>Expense description<input formControlName="description"></label><label>Amount<input type="number" min="0" formControlName="plannedAmount"></label><button [disabled]="busy()">Add expense</button></form>}</section>}
@if(view()==='Travel together'){<section class="panel"><h2>Invite a traveler</h2>@if(trip.myRole==='Owner'){<form class="formgrid" [formGroup]="invite" (ngSubmit)="inviteMember()"><label>Traveler email<input type="email" formControlName="email"></label><label>Permission<select formControlName="role"><option>Editor</option><option>Viewer</option></select></label><button [disabled]="busy()">Create invitation</button></form>@if(link()){<label>Share this private invitation with the recipient<input readonly [value]="link()"></label>}}@else{<p>The trip owner manages invitations.</p>}</section>}
}@if(error()){<p role="alert">{{error()}}</p>}</main>`})
export class ItineraryPage{
 private route=inject(ActivatedRoute);private api=inject(Api);private http=inject(HttpClient);private fb=inject(FormBuilder);private san=inject(DomSanitizer);
 path='trips/'+this.route.snapshot.paramMap.get('id'); t=signal<Itinerary|null>(null);budget=signal<Budget|null>(null);error=signal('');busy=signal(false);map=this.san.bypassSecurityTrustResourceUrl('about:blank');
 views=['Timeline','Map','Calendar','Budget','Travel together'];types=['Attraction','Restaurant','Cafe','Accommodation','Transportation','Other'];view=signal('Timeline');dayId=signal('');editId='';drag:{day:string;from:number}|null=null;link=signal('');
 activity=this.fb.nonNullable.group({title:['',Validators.required],type:'Attraction',estimatedCost:[0,Validators.min(0)],startTime:''});expense=this.fb.nonNullable.group({description:['',Validators.required],plannedAmount:[0,Validators.min(0)]});invite=this.fb.nonNullable.group({email:['',[Validators.required,Validators.email]],role:'Editor'});
 async exportPdf(){if(this.busy())return;this.busy.set(true);this.error.set('');try{const blob=await firstValueFrom(this.http.get('/api/'+this.path+'/export',{responseType:'blob'}));const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=(this.t()?.name||'itinerary').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-')+'.pdf';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){this.error.set(message(e));}finally{this.busy.set(false);}}
 get editable(){return !!this.t()&&this.t()!.myRole!=='Viewer';}
 constructor(){void this.load().catch(e=>this.error.set(message(e)));}
 async load(){const [t,b]=await Promise.all([this.api.get<Itinerary>(this.path),this.api.get<Budget>(this.path+'/budget')]);this.t.set(t);this.budget.set(b);const x=Number(t.destinationLongitude),y=Number(t.destinationLatitude);this.map=this.san.bypassSecurityTrustResourceUrl('https://www.openstreetmap.org/export/embed.html?bbox='+[x-.06,y-.04,x+.06,y+.04].join(',')+'&marker='+y+','+x);}
 async change(fn:()=>Promise<unknown>){if(this.busy())return;this.busy.set(true);this.error.set('');try{await fn();await this.load();}catch(e){this.error.set(message(e));}finally{this.busy.set(false);}}
 edit(d:Day,a?:Activity){this.dayId.set(d.id);this.editId=a?.id||'';this.activity.reset({title:a?.title||'',type:a?.type||'Attraction',estimatedCost:a?.estimatedCost||0,startTime:a?.startTime?.slice(0,5)||''});}
 saveActivity(){if(this.activity.invalid){this.error.set('Enter an activity name and a positive or zero cost.');return;}const f=this.activity.getRawValue();const prev=this.t()?.days.flatMap(d=>d.activities).find(a=>a.id===this.editId);const keep=prev?{endTime:prev.endTime??null,notes:prev.notes,bookingUrl:prev.bookingUrl??null,placeId:prev.placeId??null,assignedToUserId:prev.assignedToUserId??null,latitude:prev.title===f.title?prev.latitude??null:null,longitude:prev.title===f.title?prev.longitude??null:null}:{};
  void this.change(async()=>{await this.api.send(this.editId?'PUT':'POST',this.path+(this.editId?'/activities/'+this.editId:'/days/'+this.dayId()+'/activities'),{...keep,...f,startTime:f.startTime?f.startTime+':00':null});this.dayId.set('');});}
 remove(a:Activity){void this.change(()=>this.api.send('DELETE',this.path+'/activities/'+a.id));}
 move(d:Day,from:number,to:number){if(to<0||to>=d.activities.length||from===to)return;const ids=d.activities.map(a=>a.id);ids.splice(to,0,ids.splice(from,1)[0]);void this.change(()=>this.api.send('PUT',this.path+'/days/'+d.id+'/order',{activityIds:ids}));}
 drop(d:Day,i:number){if(this.drag?.day===d.id)this.move(d,this.drag.from,i);this.drag=null;}
 addExpense(){if(this.expense.invalid){this.error.set('Enter a description and amount.');return;}void this.change(async()=>{await this.api.send('POST',this.path+'/budget/items',{...this.expense.getRawValue(),category:'Miscellaneous',currency:this.t()?.currency});this.expense.reset();});}
 inviteMember(){if(this.invite.invalid){this.error.set('Enter a valid recipient email.');return;}void this.change(async()=>{const r=await this.api.send<{token:string}>('POST',this.path+'/invitations',this.invite.getRawValue());this.link.set(location.origin+'/invite/'+r.token);});}
}
@Component({standalone:true,template:'<main class="wrap"><h1>Trip invitation</h1><button [disabled]="busy()" (click)="accept()">Accept invitation</button><p role="status">{{notice()}}</p></main>'})
export class InvitePage{private api=inject(Api);private route=inject(ActivatedRoute);private r=inject(Router);busy=signal(false);notice=signal('');async accept(){this.busy.set(true);try{const id=await this.api.send<string>('POST','invitations/'+this.route.snapshot.paramMap.get('token')+'/accept');await this.r.navigate(['/trip',id]);}catch(e){this.notice.set(message(e));}finally{this.busy.set(false);}}}
