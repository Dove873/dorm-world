// One in-memory session per room. No chat, accounts or persistent player records.
const origins=['https://basketball-preview.dorm-world-dove873.pages.dev','https://dorm-world-dove873.pages.dev','https://dove873.github.io','https://dorm-world-dove873.dorm-world.workers.dev']
export default {
 async fetch(request,env){
  const {pathname}=new URL(request.url)
  if(pathname==='/health')return new Response('dorm-world-v2')
  if(!origins.includes(request.headers.get('Origin')))return new Response('Forbidden',{status:403})
  if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||!/^\/rooms\/[A-Z2-9]{8}$/.test(pathname))return new Response('Invalid room',{status:400})
  const id=env.ROOMS.idFromName(pathname)
  return env.ROOMS.get(id).fetch(request)
 }
}
import {World} from './world.mjs'
export class Room {
 constructor(){
  this.clients=new Map()
  this.limits=new WeakMap()
  this.world=new World((note,id,action)=>this.publish(note,id,action))
 }
 broadcast(msg,except){
  const s=JSON.stringify(msg)
  for(const ws of this.clients.keys())if(ws!==except)try{ws.send(s)}catch{}
 }
 publish(note,id,action){
  const data=this.world.data
  this.broadcast({type:'world',data,note,id,action})
  this.schedule()
 }
 schedule(){
  if(this.timer||!this.clients.size||!this.world.active())return
  const start=Date.now()
  this.timer=setTimeout(()=>{
   this.timer=null
   const d=this.world.data
   const moving=this.world.football.active||d.duel?.bot&&!d.duel.winner||d.balls.some(b=>b.v.some(Boolean))||d.courts.some(t=>t.q)
   const phases=d.cars.map(c=>c.phase)
   this.world.tick(Math.min(.2,(Date.now()-start)/1000))
   if(moving||d.cars.some((c,i)=>c.phase!==phases[i]||!['idle','open'].includes(c.phase)))this.publish()
   else this.schedule()
  },50)
 }
 fetch(request){
  const query=new URL(request.url).searchParams
  const name=(query.get('name')||'').replace(/[^\p{L}\p{N}_-]/gu,'').slice(0,12)||'同学'
  const others=[...this.clients.values()]
  const pair=new WebSocketPair(),client=pair[0],ws=pair[1]
  const create=query.get('new')==='1'
  const error=query.get('v')!=='2'?'请刷新页面更新联机版':others.length>=4?'房间已满':create&&others.length?'房间码已使用，请重新创建':!create&&!others.length?'房间不存在或已经关闭':''
  ws.accept()
  if(error)ws.close(4001,error)
  else{
   const id=[1,2,3,4].find(i=>!others.some(p=>p.id===i))
   const player={id,name,state:null}
   this.clients.set(ws,player);this.world.join(id)
   ws.addEventListener('message',e=>this.message(ws,e.data))
   const close=()=>{
    if(!this.clients.delete(ws))return
    try{ws.close(1000,'bye')}catch{}
    this.world.leave(id)
    if(!this.clients.size){
     clearTimeout(this.timer);this.timer=null
     this.world=new World((...args)=>this.publish(...args))
    }else{this.broadcast({type:'leave',id});this.publish()}
   }
   ws.addEventListener('close',close);ws.addEventListener('error',close)
   ws.send(JSON.stringify({type:'hello',id,others,data:this.world.data}))
   this.broadcast({type:'enter',player},ws)
   this.publish()
  }
  return new Response(null,{status:101,webSocket:client})
 }
 message(ws,msg){
  const player=this.clients.get(ws)
  if(!player)return
  const now=Date.now()
  let rate=this.limits.get(ws)
  if(!rate||now-rate.start>=1000){rate={start:now,count:0,nextGem:rate?.nextGem};this.limits.set(ws,rate)}
  if(++rate.count>45||typeof msg!=='string'||msg.length>320)return ws.close(4002,'请求过多或过大')
  let a
  try{a=JSON.parse(msg)}catch{return}
  if(!Array.isArray(a))return
  if(a[0]==='gem'){
   // One bounded projectile per throw. Never echo sound to its owner.
   const [,seed,color,f,x,y,z,vx,vy,vz,tx,ty,tz,duration]=a,p=player.state
   if(!p||a.length!==14||!a.slice(1).every(Number.isFinite)||!Number.isInteger(seed)||seed<0||seed>2147483647||
      !Number.isInteger(color)||color<0||color>3||f!==p[0]||Math.hypot(x-p[1],y-p[2]-1,z-p[3])>2||
      Math.hypot(vx,vy,vz)>8.01||duration<=0||duration>4||Math.hypot(tx-x,tz-z)>6*duration+.2||
      ty<-.2||ty>y+4||now<(rate.nextGem||0))return
   rate.nextGem=now+650
   return this.broadcast({type:'gem',id:player.id,a},ws)
  }
  if(typeof a[0]==='string')return this.world.action(player.id,a)
  // Optional millimetre offsets: ball, then elbow/wrist/palm/finger per hand.
  const rig=a.length===36?a.splice(9):null
  if(rig&&(!rig.every(n=>Number.isInteger(n)&&Math.abs(n)<=3500)||![0,1,2].includes(a[8])))return
  if(rig&&!a[8])a.pop()
  if((a.length!==8&&(a.length!==9||![1,2].includes(a[8])))||!a.every(Number.isFinite))return
  const [floor,x,y,z,yaw,height,action,power]=a
  if(!Number.isInteger(floor)||floor<1||floor>9||Math.abs(x)>160||y< -5||y>40||Math.abs(z)>110||Math.abs(yaw)>7||height<.8||height>1.6||!Number.isInteger(action)||action<0||action>13||power<0||power>1)return
  if(action===12&&(floor!==1||!this.world.canFly(player.id)))return
  player.state=rig?[...a.slice(0,8),a[8]||0,...rig]:a
  this.world.pose(player.id,a)
  this.broadcast({type:'move',id:player.id,state:player.state},ws)
 }
}
