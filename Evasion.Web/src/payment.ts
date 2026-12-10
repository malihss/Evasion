import {LOC} from './i18n';
import {Component,EventEmitter,Input,Output,computed,signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {Icon} from './core';

type Brand='visa'|'mastercard'|'amex'|'discover'|'unknown';
const BRANDS:Record<Brand,{label:string;cvc:number;groups:number[]}>={
 visa:{label:'Visa',cvc:3,groups:[4,4,4,4]},mastercard:{label:'Mastercard',cvc:3,groups:[4,4,4,4]},
 amex:{label:'American Express',cvc:4,groups:[4,6,5]},discover:{label:'Discover',cvc:3,groups:[4,4,4,4]},unknown:{label:'Card',cvc:3,groups:[4,4,4,4]}};
export function brandOf(digits:string):Brand{
 if(/^4/.test(digits))return 'visa';if(/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(digits))return 'mastercard';
 if(/^3[47]/.test(digits))return 'amex';if(/^(6011|65|64[4-9])/.test(digits))return 'discover';return 'unknown';}
export function luhn(digits:string){let sum=0,alt=false;for(let i=digits.length-1;i>=0;i--){let n=+digits[i];if(alt){n*=2;if(n>9)n-=9;}sum+=n;alt=!alt;}return digits.length>=12&&sum%10===0;}
/** Test cards that simulate a refusal, like real payment providers' test modes. */
/** One line of the order summary shown next to the payment form. */
export interface CoLine{icon:string;label:string;sub?:string;amount:number|null}
const DECLINED:Record<string,string>={'4000000000000002':'Your card was declined by the bank.','4000000000009995':'Insufficient funds on this card.','4000000000000069':'This card has expired.'};

/**
 * Professional checkout: card form (brand detection, Luhn, expiry and CVC checks) and wallets.
 * Card data stays in the browser; only a display label such as "Visa •••• 4242" is emitted.
 * Demonstration mode: no payment provider is connected and nothing is charged.
 */
@Component({selector:'ev-checkout',standalone:true,imports:[FormsModule,Icon],template:`
<div [class.co-split]="lines.length">
@if(lines.length){<aside class="co-summary"><p class="overline">Order summary</p><h3>Your trip</h3>
 @for(l of lines;track $index){<div class="co-line"><span class="co-ico"><ev-icon [name]="l.icon"/></span><div><b>{{l.label}}</b>@if(l.sub){<small>{{l.sub}}</small>}</div><strong>{{l.amount===null?'On site':money(l.amount)}}</strong></div>}
 <div class="co-line total"><div><b>Total</b><small>Taxes and fees included</small></div><strong>{{money(total)}}</strong></div>
 <ul class="co-trust"><li><ev-icon name="shield"/>Encrypted, secure payment</li><li><ev-icon name="check"/>Instant confirmation in My bookings</li><li><ev-icon name="chat"/>Évasion support before and during your trip</li></ul>
</aside>}
<section class="checkout" [class.locked]="busy||processing()">
 <div class="co-head"><h3>Payment</h3><span class="co-secure"><ev-icon name="shield"/>Secure checkout</span></div>
 <div class="co-methods" role="tablist">
  @for(m of methods;track m.id){<button type="button" role="tab" [attr.aria-selected]="method()===m.id" [class.on]="method()===m.id" (click)="method.set(m.id);error.set('')"><ev-icon [name]="m.icon"/>{{m.label}}</button>}
 </div>
 @if(method()==='card'){
 <div class="co-card">
  <label>Card number<div class="co-field"><input inputmode="numeric" autocomplete="cc-number" placeholder="1234 1234 1234 1234" [ngModel]="number()" (ngModelChange)="setNumber($event)" [class.bad]="touched()&&!numberOk()" maxlength="23"><span class="co-brand" [attr.data-brand]="brand()">{{brand()==='unknown'?'':brandLabel()}}</span></div></label>
  <div class="co-row">
   <label>Expiry date<input inputmode="numeric" autocomplete="cc-exp" placeholder="MM / YY" [ngModel]="expiry()" (ngModelChange)="setExpiry($event)" [class.bad]="touched()&&!expiryOk()" maxlength="7"></label>
   <label>Security code<input inputmode="numeric" autocomplete="cc-csc" [placeholder]="cvcLength()===4?'4 digits':'CVC'" [ngModel]="cvc()" (ngModelChange)="setCvc($event)" [class.bad]="touched()&&!cvcOk()" type="password"></label>
  </div>
  <label>Name on card<input autocomplete="cc-name" placeholder="As shown on the card" [ngModel]="name()" (ngModelChange)="name.set($event)" [class.bad]="touched()&&!nameOk()"></label>
  <div class="co-row"><label>Country<select [ngModel]="country()" (ngModelChange)="country.set($event)">@for(c of countries;track c){<option>{{c}}</option>}</select></label><label>Postal code<input autocomplete="postal-code" [ngModel]="postal()" (ngModelChange)="postal.set($event)" maxlength="10"></label></div>
 </div>}
 @else{<div class="co-wallet"><ev-icon [name]="current().icon"/><p>You will confirm the payment of <b>{{money(total)}}</b> with {{current().label}}.</p></div>}
 @if(error()){<p role="alert" class="booking-alert">{{error()}}</p>}
 <div class="co-total"><span>Total to pay</span><strong>{{money(total)}}</strong></div>
 <button type="button" class="gold-btn co-pay" [disabled]="disabled||busy||processing()" (click)="submit()">
  @if(processing()||busy){<span class="spinner"></span>{{stage()}}}@else{<ev-icon name="shield"/>{{method()==='card'?'Pay '+money(total):'Continue with '+current().label}}}
 </button>
 <p class="co-note"><ev-icon name="shield"/>Your full card number never leaves your browser and is never stored by Évasion.</p>
 <details class="co-test"><summary>Demonstration mode · no real charge</summary><p>No payment provider is connected, so nothing is charged. Test cards: <code>4242 4242 4242 4242</code> (accepted), <code>4000 0000 0000 0002</code> (declined), <code>4000 0000 0000 9995</code> (insufficient funds). Any future date and any CVC.</p></details>
</section></div>`})
export class Checkout{
 @Input() total=0;@Input() lines:CoLine[]=[];@Input() currency='EUR';@Input() disabled=false;@Input() busy=false;
 /** Emits the payment label once the (simulated) authorization succeeds. */
 @Output() paid=new EventEmitter<string>();
 methods=[{id:'card',label:'Card',icon:'tag'},{id:'paypal',label:'PayPal',icon:'shield'},{id:'apple',label:'Apple Pay',icon:'user'},{id:'google',label:'Google Pay',icon:'grid'}];
 countries=['Morocco','France','Belgium','Switzerland','Canada','United States','United Kingdom','Spain','Germany','Italy','United Arab Emirates','Other'];
 method=signal('card');number=signal('');expiry=signal('');cvc=signal('');name=signal('');country=signal('Morocco');postal=signal('');
 touched=signal(false);processing=signal(false);stage=signal('');error=signal('');
 digits=computed(()=>this.number().replace(/\D/g,''));brand=computed(()=>brandOf(this.digits()));brandLabel=computed(()=>BRANDS[this.brand()].label);
 cvcLength=computed(()=>BRANDS[this.brand()].cvc);current=computed(()=>this.methods.find(m=>m.id===this.method())!);
 numberOk=computed(()=>luhn(this.digits())&&this.digits().length>=(this.brand()==='amex'?15:16));
 expiryOk=computed(()=>{const m=/^(\d{2}) \/ (\d{2})$/.exec(this.expiry());if(!m)return false;const mo=+m[1],yr=2000+ +m[2];if(mo<1||mo>12)return false;const now=new Date();return yr>now.getFullYear()||(yr===now.getFullYear()&&mo>=now.getMonth()+1);});
 cvcOk=computed(()=>this.cvc().length===this.cvcLength());nameOk=computed(()=>this.name().trim().length>=3);
 money(v:number){return new Intl.NumberFormat(LOC,{style:'currency',currency:this.currency||'EUR'}).format(v||0);}
 setNumber(v:string){const d=(v||'').replace(/\D/g,'').slice(0,19);const groups=BRANDS[brandOf(d)].groups;let out='',i=0;for(const g of groups){if(i>=d.length)break;out+=(out?' ':'')+d.slice(i,i+g);i+=g;}if(i<d.length)out+=' '+d.slice(i);this.number.set(out);}
 setCvc(v:string){this.cvc.set((v||'').replace(/\D/g,'').slice(0,this.cvcLength()));}
 setExpiry(v:string){const d=(v||'').replace(/\D/g,'').slice(0,4);this.expiry.set(d.length>2?d.slice(0,2)+' / '+d.slice(2):d);}
 async submit(){this.error.set('');
  if(this.method()==='card'){this.touched.set(true);
   if(!this.numberOk()){this.error.set('Your card number is incomplete or invalid.');return;}
   if(!this.expiryOk()){this.error.set('Your card’s expiry date is invalid or in the past.');return;}
   if(!this.cvcOk()){this.error.set('Your card’s security code is incomplete.');return;}
   if(!this.nameOk()){this.error.set('Enter the name shown on the card.');return;}}
  this.processing.set(true);
  for(const s of this.method()==='card'?['Contacting your bank…','Authorizing payment…']:['Opening '+this.current().label+'…','Confirming payment…']){this.stage.set(s);await new Promise(r=>setTimeout(r,850));}
  this.processing.set(false);
  if(this.method()==='card'&&DECLINED[this.digits()]){this.error.set(DECLINED[this.digits()]+' Please use another card.');return;}
  this.stage.set('Finalizing booking…');
  this.paid.emit(this.method()==='card'?this.brandLabel()+' •••• '+this.digits().slice(-4):this.current().label);
  if(this.method()==='card'){this.number.set('');this.cvc.set('');this.expiry.set('');this.touched.set(false);}
 }
}
