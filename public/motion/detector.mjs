export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const finite=n=>typeof n==='number'&&Number.isFinite(n),vec=o=>o&&['x','y','z'].every(k=>finite(o[k])),wrap=n=>((n+180)%360+360)%360-180;
export class SwingDetector{
 constructor(){this.hand='right';this.sensitivity=1;this.recovery=450;this.reference=12;this.neutral=null;this.reset();}
 reset(){this.state='rest';this.last=0;this.energy=0;this.noise=.25;this.peak=0;this.quiet=0;this.gravity=null;this.count=0;}
 calibrate(o){this.neutral=o?{...o}:null;this.reset();}
 sample(s){if(!finite(s.t))return null;const dt=this.last?clamp((s.t-this.last)/1000,.004,.08):.016;this.last=s.t;let a;
  if(vec(s.acceleration))a=s.acceleration;else if(vec(s.gravity)){this.gravity??={...s.gravity};const f=1-Math.exp(-dt/.65);a={};for(const k of ['x','y','z']){this.gravity[k]+=(s.gravity[k]-this.gravity[k])*f;a[k]=s.gravity[k]-this.gravity[k];}}else a={x:0,y:0,z:0};
  const r=s.rotation,hasR=r&&['alpha','beta','gamma'].some(k=>finite(r[k]));if(!vec(s.acceleration)&&!vec(s.gravity)&&!hasR)return null;
  this.count++;const angle=(finite(s.angle)?s.angle:0)*Math.PI/180,c=Math.cos(angle),sn=Math.sin(angle),x=a.x*c+a.y*sn,y=-a.x*sn+a.y*c,angular=hasR?Math.hypot(...['alpha','beta','gamma'].map(k=>finite(r[k])?r[k]:0)):0,raw=Math.hypot(x,y,a.z)+angular*.035,previous=this.energy;
  this.energy+=(raw-this.energy)*(1-Math.exp(-dt/.022));const threshold=Math.max(3.4,this.noise*4+.8)/clamp(this.sensitivity,.5,2),o=s.orientation;
  const yaw=o&&this.neutral&&finite(o.alpha)&&finite(this.neutral.alpha)?wrap(o.alpha-this.neutral.alpha):0,pitch=o&&this.neutral?(finite(o.beta)&&finite(this.neutral.beta)?wrap(o.beta-this.neutral.beta)*c:0)-(finite(o.gamma)&&finite(this.neutral.gamma)?wrap(o.gamma-this.neutral.gamma)*sn:0):0;
  if(this.state==='recovery'){if(this.energy<threshold*.4)this.quiet+=dt*1000;else this.quiet=0;if(s.t-this.struck>=this.recovery&&this.quiet>=120&&(!o||!this.neutral||Math.abs(yaw)<30))this.state='rest';return null;}
  if(this.state==='rest'){if(this.energy<threshold*.5)this.noise+=(this.energy-this.noise)*.015;if(this.energy>threshold*.55){this.state='preparation';this.began=s.t;this.peak=this.energy;this.samples=1;}return null;}
  this.peak=Math.max(this.peak,this.energy);this.samples++;
  if(this.state==='preparation'){if(this.energy<threshold*.4){this.state='rest';return null;}if(this.energy>=threshold&&this.samples>=2){this.state='swing';this.crossed=s.t;}else if(s.t-this.began>600)this.state='rest';return null;}
  if(this.state==='swing'&&((this.energy<previous&&this.peak>threshold*1.15)||s.t-this.crossed>=65)){
   const hand=this.hand==='left'?-1:1,lob=y>1.2&&pitch>14,result={at:s.t,power:clamp(.32+.42*Math.pow(this.peak/this.reference,.75),.32,.96),direction:clamp((yaw/50+x/Math.max(8,raw)*.2)*hand,-1,1),kind:lob?'lob':'drive',stroke:lob?'lob':Math.abs(x)>1?(x*hand>0?'forehand':'backhand'):'normal',peak:this.peak,delay:s.t-this.crossed};
   this.state='recovery';this.struck=s.t;this.quiet=0;return result;
  }return null;
 }
}
export class SwingGate{
 constructor(epoch){this.epoch=epoch;this.sequence=0;this.lastAt=-Infinity;}
 accept(p,now){if(!p||p.epoch!==this.epoch||!Number.isSafeInteger(p.seq)||p.seq<=this.sequence||typeof p.id!=='string'||p.id!==p.epoch+':'+p.seq||!finite(p.at)||!finite(p.power)||p.power<0||p.power>1||!finite(p.direction)||Math.abs(p.direction)>1||!['drive','lob'].includes(p.kind))return false;
  this.sequence=p.seq;const age=now-p.at;if(age< -80||age>250||now-this.lastAt<260)return false;this.lastAt=now;return {age:clamp(age,0,100),power:p.power,direction:p.direction,kind:p.kind};
 }
}
export function estimateClock(t0,t1,t2,t3){const rtt=(t3-t0)-(t2-t1);if(![t0,t1,t2,t3].every(finite)||rtt<0||rtt>2000)return null;return {rtt,offset:((t1-t0)+(t2-t3))/2};}
