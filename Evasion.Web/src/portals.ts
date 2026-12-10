import {Component,inject} from '@angular/core';
import {RouterLink} from '@angular/router';
import {Session} from './core';
@Component({standalone:true,imports:[RouterLink],template:`
<section class="portal-intro"><div class="wrap"><p class="overline gold">Évasion membership</p><h1>Find your workspace.</h1><p>One travel ecosystem. Dedicated tools for every role.</p></div></section>
<main class="wrap portal-cards">
@for(p of portals;track p.role){<article class="panel portal-card"><span class="portal-symbol">{{p.icon}}</span><p class="overline">{{p.role}} portal</p><h2>{{p.title}}</h2><p>{{p.description}}</p><ul>@for(feature of p.features;track feature){<li>{{feature}}</li>}</ul>
@if(session.user()&&session.account().role===p.role&&(session.account().status==='Approved'||p.role==='Client')){<a class="btn" [routerLink]="p.path">Open workspace →</a>}@else if(!session.user()){<a class="btn" routerLink="/sign-in" [queryParams]="{portal:p.role,next:p.path}">Sign in as {{p.role.toLowerCase()}} →</a>}@else{<small>Switch accounts to access this workspace.</small>}
@if(p.role==='Guide'||p.role==='Agency'){<a routerLink="/partners">Apply as {{p.role.toLowerCase()}} →</a>}</article>}
</main>`})
export class Portals {
 session=inject(Session);
 portals=[
  {role:'Client',path:'/client',icon:'✈',title:'Travel the world',description:'Create a personalized journey or let our concierge help.',features:['Book flights, seats and hotels','Trips, activities and companions','Smart itinerary assistant']},
  {role:'Guide',path:'/guide',icon:'⌖',title:'Show your city',description:'A workspace built for local travel experts.',features:['Your tours and prices','Client planning requests','Bookings and earnings']},
  {role:'Agency',path:'/agency',icon:'▤',title:'Curate escapes',description:'Manage travel packages and bookings for your clients.',features:['Publish packages and offers','Prepare custom proposals','Agency bookings and revenue']},
  {role:'Admin',path:'/admin',icon:'⚙',title:'Manage Évasion',description:'Oversee the travel platform and verification.',features:['User and partner management','Reservation overview','Reports and moderation']}
 ];
}
