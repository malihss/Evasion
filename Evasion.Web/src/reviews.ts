import {Component,Input,OnChanges,inject,signal} from '@angular/core';
import {Api} from './core';

interface Summary{count:number;average:number;stars:{n:number;count:number}[];items:{id:string;rating:number;text:string;author:string;date:string}[]}

/** Verified reviews (from completed bookings) for a destination or a guide/agency. */
@Component({selector:'ev-reviews',standalone:true,template:`
@if(s();as x){<section class="rv" [class.compact]="compact">
 <div class="rv-head"><div class="rv-score"><strong>{{x.count?x.average.toFixed(1):'—'}}</strong><span class="rv-stars" [attr.aria-label]="x.average+' / 5'">@for(i of [1,2,3,4,5];track i){<i [class.on]="i<=round(x.average)">★</i>}</span><small>{{x.count}} {{x.count===1?'review':'reviews'}}</small></div>
  @if(!compact){<div class="rv-bars">@for(b of x.stars;track b.n){<div><span>{{b.n}} ★</span><div class="rv-bar"><i [style.width.%]="x.count?b.count*100/x.count:0"></i></div><small>{{b.count}}</small></div>}</div>}</div>
 @if(x.items.length){<div class="rv-list">@for(r of x.items;track r.id){<article><div class="rv-who"><span class="avatar sm">{{r.author.slice(0,1)}}</span><b>{{r.author}}</b><span class="rv-stars sm">@for(i of [1,2,3,4,5];track i){<i [class.on]="i<=r.rating">★</i>}</span></div><p>{{r.text}}</p><small>Verified booking · {{r.date}}</small></article>}</div>}
 @else{<p class="muted rv-empty">No reviews yet. Travelers can leave a review in My bookings after a completed trip.</p>}
</section>}`})
export class Reviews implements OnChanges{
 private api=inject(Api);@Input() slug?:string;@Input() owner?:string;@Input() compact=false;s=signal<Summary|null>(null);
 round=Math.round;
 async ngOnChanges(){const q=new URLSearchParams();if(this.slug)q.set('slug',this.slug);if(this.owner)q.set('owner',this.owner);
  try{this.s.set(await this.api.get<Summary>('community/reviews/summary?'+q));}catch{this.s.set(null);}}
}
