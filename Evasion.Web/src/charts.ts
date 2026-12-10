import {Component,Input} from '@angular/core';

export interface Point{label:string;value:number}

/** Vertical bar chart drawn with inline SVG (no external library). */
@Component({selector:'ev-bars',standalone:true,template:`
<figure class="chart" [attr.aria-label]="title">
<svg viewBox="0 0 360 170" role="img" preserveAspectRatio="xMidYMid meet">
@for(g of grid();track g){<line x1="34" x2="352" [attr.y1]="y(g)" [attr.y2]="y(g)" class="chart-grid"/><text x="28" [attr.y]="y(g)+3" text-anchor="end" class="chart-axis">{{short(g)}}</text>}
@for(p of data;track p.label;let i=$index){<rect [attr.x]="x(i)" [attr.y]="y(p.value)" [attr.width]="bw()" [attr.height]="150-y(p.value)" rx="3" class="chart-bar"><title>{{p.label}}: {{p.value}}</title></rect><text [attr.x]="x(i)+bw()/2" y="166" text-anchor="middle" class="chart-axis">{{p.label}}</text>}
</svg>
@if(!data.length||!max()){<figcaption>No activity to chart yet.</figcaption>}
</figure>`})
export class Bars{
 @Input() data:Point[]=[];@Input() title='Bar chart';
 max(){return Math.max(0,...this.data.map(p=>p.value));}
 top(){const m=this.max();if(m<4)return 4;const pow=Math.pow(10,Math.floor(Math.log10(m)));return Math.ceil(m/pow)*pow;}
 grid(){const t=this.top();return [0,t/2,t];}
 y(v:number){return 150-(v/this.top())*130;}
 slot(){return 318/Math.max(1,this.data.length);}
 bw(){return Math.min(34,this.slot()*.62);}
 x(i:number){return 38+i*this.slot()+(this.slot()-this.bw())/2;}
 short(n:number){return n>=1000?(n/1000).toFixed(n%1000?1:0)+'k':String(Math.round(n));}
}

/** Smooth area/line chart. */
@Component({selector:'ev-line',standalone:true,template:`
<figure class="chart" [attr.aria-label]="title">
<svg viewBox="0 0 360 170" role="img" preserveAspectRatio="xMidYMid meet">
@for(g of grid();track g){<line x1="34" x2="352" [attr.y1]="y(g)" [attr.y2]="y(g)" class="chart-grid"/><text x="28" [attr.y]="y(g)+3" text-anchor="end" class="chart-axis">{{short(g)}}</text>}
@if(data.length>1){<path [attr.d]="area()" class="chart-area"/><path [attr.d]="line()" class="chart-line"/>}
@for(p of data;track p.label;let i=$index){<circle [attr.cx]="x(i)" [attr.cy]="y(p.value)" r="3.5" class="chart-dot"><title>{{p.label}}: {{p.value}}</title></circle><text [attr.x]="x(i)" y="166" text-anchor="middle" class="chart-axis">{{p.label}}</text>}
</svg>
@if(!data.length||!max()){<figcaption>No activity to chart yet.</figcaption>}
</figure>`})
export class Line{
 @Input() data:Point[]=[];@Input() title='Line chart';
 max(){return Math.max(0,...this.data.map(p=>p.value));}
 top(){const m=this.max();if(m<4)return 4;const pow=Math.pow(10,Math.floor(Math.log10(m)));return Math.ceil(m/pow)*pow;}
 grid(){const t=this.top();return [0,t/2,t];}
 y(v:number){return 150-(v/this.top())*130;}
 x(i:number){return this.data.length<2?190:42+i*(302/(this.data.length-1));}
 line(){return this.data.map((p,i)=>(i?'L':'M')+this.x(i).toFixed(1)+' '+this.y(p.value).toFixed(1)).join(' ');}
 area(){return this.line()+' L'+this.x(this.data.length-1)+' 150 L'+this.x(0)+' 150 Z';}
 short(n:number){return n>=1000?(n/1000).toFixed(n%1000?1:0)+'k':String(Math.round(n));}
}

/** Review summary: average + distribution of 1–5 star ratings. */
@Component({selector:'ev-rating-summary',standalone:true,template:`
<section class="rating-summary" aria-label="Rating summary">
<div class="rating-score"><strong>{{average()}}</strong><div class="stars" aria-hidden="true">{{stars()}}</div><small>{{ratings.length}} review{{ratings.length===1?'':'s'}}</small></div>
<div class="rating-bars">@for(n of [5,4,3,2,1];track n){<div><span>{{n}} ★</span><div class="bar"><i [style.width.%]="share(n)"></i></div><b>{{share(n)}}%</b></div>}</div>
</section>`})
export class RatingSummary{
 @Input() ratings:number[]=[];
 average(){return this.ratings.length?(this.ratings.reduce((a,b)=>a+b,0)/this.ratings.length).toFixed(1):'—';}
 stars(){const r=Math.round(this.ratings.length?this.ratings.reduce((a,b)=>a+b,0)/this.ratings.length:0);return '★'.repeat(r)+'☆'.repeat(5-r);}
 share(n:number){return this.ratings.length?Math.round(this.ratings.filter(r=>r===n).length*100/this.ratings.length):0;}
}

export const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
/** Groups dated rows into the last `count` months ending this month. */
export function byMonth<T>(rows:T[],date:(r:T)=>string,value:(r:T)=>number,count=6):Point[]{
 // Window ends at the later of this month and the latest month with data (travel dates are often in the future), capped at 12 months ahead.
 const now=new Date();const out:Point[]=[];let end=new Date(now.getFullYear(),now.getMonth(),1);
 for(const r of rows){const m=/^(\d{4})-(\d{2})/.exec(date(r));if(!m)continue;const d=new Date(+m[1],+m[2]-1,1);if(d>end&&d<=new Date(now.getFullYear(),now.getMonth()+12,1))end=d;}
 for(let i=count-1;i>=0;i--){const d=new Date(end.getFullYear(),end.getMonth()-i,1);const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
  out.push({label:MONTHS[d.getMonth()],value:Math.round(rows.filter(r=>date(r).startsWith(key)).reduce((a,r)=>a+value(r),0))});}
 return out;
}
