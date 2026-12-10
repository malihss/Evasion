import {Component,Input,inject} from '@angular/core';
import {Router,RouterLink,RouterLinkActive} from '@angular/router';
import {Icon} from './core';
/** Tab bar shared by every "My travel" page so customers can move between them. */
@Component({selector:'ev-travel-tabs',standalone:true,imports:[RouterLink,RouterLinkActive,Icon],template:`
<nav class="travel-tabs" aria-label="My travel">
 <a routerLink="/client" routerLinkActive="on" [routerLinkActiveOptions]="x"><ev-icon name="user"/>Overview</a>
 <a routerLink="/client" [queryParams]="{tab:'trips'}" routerLinkActive="on" [routerLinkActiveOptions]="x"><ev-icon name="trips"/>My trips</a>
 <a routerLink="/bookings" routerLinkActive="on"><ev-icon name="tag"/>Bookings</a>
 <a routerLink="/requests" routerLinkActive="on"><ev-icon name="inbox"/>Requests</a>
 <a routerLink="/client" [queryParams]="{tab:'wishlist'}" routerLinkActive="on" [routerLinkActiveOptions]="x"><ev-icon name="heart"/>Wishlist</a>
 <a routerLink="/client" [queryParams]="{tab:'settings'}" routerLinkActive="on" [routerLinkActiveOptions]="x"><ev-icon name="gear"/>Settings</a>
</nav>`})
export class TravelTabs{x={paths:'exact',queryParams:'exact',matrixParams:'ignored',fragment:'ignored'} as const;}

/** "Plan & book myself": everything a traveler needs to organise a trip on their own. */
@Component({selector:'ev-book-tabs',standalone:true,imports:[RouterLink,RouterLinkActive,Icon],template:`
<nav class="travel-tabs" aria-label="Plan and book myself">
 <a routerLink="/explore" routerLinkActive="on"><ev-icon name="compass"/>Destinations</a>
 <a routerLink="/flights" routerLinkActive="on"><ev-icon name="plane"/>Flights</a>
 <a routerLink="/stays" routerLinkActive="on"><ev-icon name="bed"/>Hotels &amp; stays</a>
 <a routerLink="/market" routerLinkActive="on" [routerLinkActiveOptions]="x"><ev-icon name="trips"/>Trip builder</a>
 <a routerLink="/plan" routerLinkActive="on"><ev-icon name="calendar"/>Itinerary planner</a>
</nav>`})
export class BookTabs{x={paths:'exact',queryParams:'exact',matrixParams:'ignored',fragment:'ignored'} as const;}

/** "Ask a professional": a tailor-made request, the Évasion Voyages agency and its guides. */
@Component({selector:'ev-pro-tabs',standalone:true,imports:[RouterLink,RouterLinkActive,Icon],template:`
<nav class="travel-tabs" aria-label="Ask a professional">
 <a routerLink="/ask" routerLinkActive="on"><ev-icon name="chat"/>Tailor-made request</a>
 <a routerLink="/experts" [queryParams]="{role:'Agency'}" routerLinkActive="on" [routerLinkActiveOptions]="x"><ev-icon name="trips"/>Évasion Voyages</a>
 <a routerLink="/experts" [queryParams]="{role:'Guide'}" routerLinkActive="on" [routerLinkActiveOptions]="x"><ev-icon name="map"/>Our guides</a>
</nav>`})
export class ProTabs{x={paths:'exact',queryParams:'exact',matrixParams:'ignored',fragment:'ignored'} as const;}

/** Shown to visitors in place of a booking or publishing form: sign in (or create an account) and come back here. */
@Component({selector:'ev-signin-gate',standalone:true,imports:[RouterLink,Icon],template:`
<section class="panel signin-gate"><span class="gate-icon"><ev-icon name="user"/></span><div>
 <h3>{{title}}</h3><p>{{text}}</p>
 <div class="actions"><a class="btn gold-btn" routerLink="/sign-in" [queryParams]="{portal:'Client',mode:'register',next:here()}">Create a free account</a><a class="btn outline" routerLink="/sign-in" [queryParams]="{portal:'Client',next:here()}">I already have an account</a></div>
</div></section>`})
export class SignInGate{private router=inject(Router);
 @Input() title='Sign in to book';@Input() text='It takes one minute and it is free. You will come straight back to this page.';
 here(){return this.router.url;}}
