// A single optional relay endpoint. TLS is supplied here or by the hosting reverse proxy.
const {WebSocketServer,WebSocket}=require('ws'),crypto=require('crypto');
function attachRelay(server,{ttl=2*60*60*1000,maxRooms=200}={}){
 const wss=new WebSocketServer({server,path:'/motion',maxPayload:4096}),rooms=new Map();const send=(ws,p)=>{if(ws?.readyState===WebSocket.OPEN&&ws.bufferedAmount<32768)ws.send(JSON.stringify(p));};
 wss.on('connection',ws=>{let room,role,token,packets=0,last=Date.now();const timer=setTimeout(()=>ws.close(1008,'Identify'),5000);
 ws.on('message',raw=>{const now=Date.now();if(now-last>1000){packets=0;last=now;}if(++packets>65){ws.close(1008,'Rate');return;}let p;try{p=JSON.parse(raw);}catch{return;}if(!room){if(!/^[A-Z2-9]{8}$/.test(p.room||'')||!['host','phone'].includes(p.role)||!/^[a-zA-Z0-9-]{20,80}$/.test(p.token||'')){ws.close(1008,'Invalid room');return;}role=p.role;token=p.token;
 if(role==='host'){let r=rooms.get(p.room);if(r&&(r.secret!==token||r.host?.readyState===WebSocket.OPEN)){ws.close(1008,'Room occupied');return;}if(!r){if(rooms.size>=maxRooms){ws.close(1013,'Busy');return;}r={code:p.room,secret:token,host:ws,phones:new Map(),created:now};rooms.set(p.room,r);}r.host=ws;room=r;}
 else{room=rooms.get(p.room);if(!room||room.host?.readyState!==WebSocket.OPEN){send(ws,{t:'error',message:'Room not found or TV offline'});ws.close();return;}if(!room.phones.has(token)&&room.phones.size>=4){ws.close(1008,'Full');return;}room.phones.get(token)?.close();room.phones.set(token,ws);send(room.host,{t:'joined',token});}clearTimeout(timer);send(ws,{t:'registered'});return;}
 if(p.t==='data'&&p.data&&typeof p.data==='object'){if(role==='host')send(room.phones.get(p.token),{t:'data',data:p.data});else send(room.host,{t:'data',token,data:p.data});}
 });ws.on('close',()=>{clearTimeout(timer);if(!room)return;if(role==='host'&&room.host===ws){room.host=null;for(const phone of room.phones.values())send(phone,{t:'error',message:'TV disconnected'});}else if(room.phones.get(token)===ws){room.phones.delete(token);send(room.host,{t:'left',token});}});
 });
 const timer=setInterval(()=>{for(const [code,r]of rooms)if(Date.now()-r.created>ttl){r.host?.close(1000,'Room expired');for(const ws of r.phones.values())ws.close(1000,'Room expired');rooms.delete(code);}},Math.min(ttl,30000));timer.unref();wss.on('close',()=>clearInterval(timer));return {wss,rooms};
}
module.exports={attachRelay};
