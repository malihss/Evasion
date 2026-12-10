import {Component,inject,signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {Api,Icon,message} from './core';

/** Forgotten password: ask for a reset link, then choose a new password from the e-mailed link. */
@Component({standalone:true,imports:[FormsModule,RouterLink,Icon],template:`
<main class="auth reset-page"><div class="auth-photo" style="background-image:linear-gradient(0deg,#0e130fe6,#0e130f40),url(/images/santorini.jpg)"></div>
 <section>
  <a class="back-link" routerLink="/sign-in" [queryParams]="{portal:'Client'}"><ev-icon name="arrow" class="flip"/> Back to sign in</a>
  @if(!token){
   @if(!sent()){<p class="overline">Account recovery</p><h1>Forgot your password?</h1><p class="muted">Enter the e-mail of your account. We will send you a link to choose a new password.</p>
    <form class="stack" (ngSubmit)="ask()"><label>Email<input type="email" name="email" [(ngModel)]="email" autocomplete="email" required></label>
    @if(error()){<p role="alert" class="booking-alert">{{error()}}</p>}<button class="gold-btn" [disabled]="busy()">Send the link <ev-icon name="arrow"/></button></form>}
   @else{<p class="overline">Check your inbox</p><h1>Link sent</h1><p class="muted">If an account exists for <b>{{email}}</b>, you will receive an e-mail in a few minutes. The link is valid for 30 minutes.</p><a class="btn outline" routerLink="/sign-in" [queryParams]="{portal:'Client'}">Back to sign in</a>}
  }@else{
   @if(!done()){<p class="overline">Account recovery</p><h1>Choose a new password</h1>
    <form class="stack" (ngSubmit)="reset()"><label>New password<input type="password" name="pw" [(ngModel)]="password" autocomplete="new-password" required></label><small class="muted">At least 8 characters, with an uppercase letter, a lowercase letter and a number.</small>
    @if(error()){<p role="alert" class="booking-alert">{{error()}}</p>}<button class="gold-btn" [disabled]="busy()">Save my new password</button></form>}
   @else{<p class="overline">All set</p><h1>Password changed</h1><p class="muted">You can now sign in with your new password.</p><a class="btn gold-btn" routerLink="/sign-in" [queryParams]="{portal:'Client'}">Sign in</a>}
  }
 </section></main>`})
export class ResetPage{
 private api=inject(Api);token=inject(ActivatedRoute).snapshot.queryParamMap.get('token');
 email='';password='';busy=signal(false);sent=signal(false);done=signal(false);error=signal('');
 async ask(){if(!/^\S+@\S+\.\S+$/.test(this.email)){this.error.set('Enter a valid email address.');return;}this.busy.set(true);this.error.set('');
  try{await this.api.send('POST','auth/forgot',{email:this.email});this.sent.set(true);}catch(e){this.error.set(message(e));}finally{this.busy.set(false);}}
 async reset(){if(!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(this.password)){this.error.set('Your password needs 8+ characters with an uppercase letter, a lowercase letter and a number.');return;}
  this.busy.set(true);this.error.set('');try{await this.api.send('POST','auth/reset',{token:this.token,password:this.password});this.done.set(true);}catch(e){this.error.set(message(e));}finally{this.busy.set(false);}}
}
