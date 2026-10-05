import {SwingGate} from './detector.mjs';
export const PLAYER_COLORS=['#d9f557','#ff8767','#70d9ee','#e8b0ff'];
export class MotionRoom{
 constructor({send,start,pause,shot,state,now=()=>performance.now(),id=()=>crypto.randomUUID(),capacity=2}){Object.assign(this,{send,start,pause,shot,state,now,id,capacity});this.players=new Map();this.started=false;this.createdAt=this.now();this.expired=false;}
 join(token){if(this.expired){this.send(token,{t:'error',message:'Room expired. Create a new room on the TV.'});return false;}let p=this.players.get(token);if(!p){if(this.started||this.players.size>=this.capacity){this.send(token,{t:'error',message:'Room full or match already started. Ask the TV to create a new room.'});return false;}p={token,slot:this.players.size};this.players.set(token,p);}p.epoch=this.id();p.gate=new SwingGate(p.epoch);p.connected=true;p.ready=false;p.lastSeen=this.now();p.synced=false;this.send(token,{t:'welcome',slot:p.slot,color:PLAYER_COLORS[p.slot],epoch:p.epoch});if(this.started)this.pause(true);this.publish();return true;}
 left(token){const p=this.players.get(token);if(p){p.connected=false;p.ready=false;p.synced=false;if(this.started)this.pause(true);this.publish();}}
 receive(token,d){const p=this.players.get(token);if(this.expired||!p||!d||typeof d.t!=='string'||d.epoch!==p.epoch)return;p.lastSeen=this.now();
  if(d.t==='ping'&&Number.isFinite(d.t0)){const t1=this.now();this.send(token,{t:'pong',t0:d.t0,t1,t2:this.now()});return;}
  if(d.t==='sync'&&Number.isFinite(d.rtt)&&d.rtt>=0&&d.rtt<2000){p.rtt=d.rtt;p.synced=true;return;}
  if(d.t==='ready'){p.ready=d.value===true&&d.calibrated===true&&p.synced;p.calibrated=d.calibrated===true;if(!p.ready&&this.started)this.pause(true);this.publish();return;}
  if(d.t==='suspend'){p.ready=false;if(this.started)this.pause(true);this.publish();return;}
  if(d.t==='start'){if([...this.players.values()].every(v=>v.connected&&v.ready)&&this.players.size){if(!this.started){this.start([...this.players.values()].map(v=>v.slot));this.started=true;}else this.pause(false);this.publish();}return;}
  if(d.t==='pause'){this.pause(true);for(const v of this.players.values())v.ready=false;this.publish();return;}
  if(d.t==='swing'){const accepted=p.gate.accept(d,this.now());if(!accepted||!p.ready||!this.started||this.state().paused)return;const queued=this.shot(p.slot,accepted);this.send(token,{t:'attempt',seq:d.seq,queued:!!queued});}
 }
 publish(){const players=[...this.players.values()].map(p=>({slot:p.slot,connected:p.connected,ready:p.ready,rtt:Math.round(p.rtt||0)}));for(const p of this.players.values())if(p.connected)this.send(p.token,{t:'status',players,started:this.started,...this.state()});}
 tick(){if(this.expired)return;if(this.now()-this.createdAt>=7200000){this.expired=true;this.pause(true);for(const p of this.players.values()){p.ready=false;this.send(p.token,{t:'error',message:'Room expired. Create a new room on the TV.'});}return;}for(const p of this.players.values())if(p.connected&&this.now()-p.lastSeen>3000)this.left(p.token);this.publish();}
}
// Adapter uses the same released-shot path as touch. It never rewinds or moves the ball.
export function motionShot(game,id,s){if(!game.isHuman(id)||game.paused)return false;const side=game.team(id)===0?-1:1,serving=game.mode==='ready',aim={x:serving?-game.serveX(game.team(id)):s.direction*3.7* -side,z:side*(serving?4.5:s.kind==='lob'?8.1:4.6+s.power*3)};
 const ok=game.commitGesture(id,s.kind,s.power,aim);if(game.mode==='rally'){const c=game.controls[id];c.buffer=Math.min(c.buffer,Math.max(.05,.16-s.age/1000));}return ok;
}
