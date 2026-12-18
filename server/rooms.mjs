// One in-memory session per room. No chat, accounts or persistent player records.
const origins=['https://dorm-world-dove873.pages.dev','https://dove873.github.io','https://dorm-world-dove873.dorm-world.workers.dev']
export default {
 async fetch(request,env){
  const {pathname}=new URL(request.url)
  if(pathname==='/health')return new Response('dorm-world-v1')
  if(!origins.includes(request.headers.get('Origin')))return new Response('Forbidden',{status:403})
  if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||!/^\/rooms\/[A-Z2-9]{8}$/.test(pathname))return new Response('Invalid room',{status:400})
  const id=env.ROOMS.idFromName(pathname)
  return env.ROOMS.get(id).fetch(request)
 }
}
export class Room {
 constructor(ctx){this.ctx=ctx;this.limits=new WeakMap()}
 peers(){return this.ctx.getWebSockets().filter(w=>w.readyState===1)}
 broadcast(msg,except){
  const data=JSON.stringify(msg)
  for(const peer of this.peers())if(peer!==except)try{peer.send(data)}catch{}
 }
 fetch(request){
  const query=new URL(request.url).searchParams
  const name=(query.get('name')||'').replace(/[^\p{L}\p{N}_-]/gu,'').slice(0,12)||'同学'
  const all=this.peers(),others=all.map(w=>w.deserializeAttachment())
  const pair=new WebSocketPair(),client=pair[0],ws=pair[1]
  const create=query.get('new')==='1'
  const error=all.length>=4?'房间已满':create&&all.length?'房间码已使用，请重新创建':!create&&!all.length?'房间不存在或已经关闭':''
  if(error){
   ws.accept();ws.close(4001,error)
  }else{
   const id=[1,2,3,4].find(i=>!others.some(p=>p.id===i))
   const player={id,name,state:null}
   this.ctx.acceptWebSocket(ws)
   ws.serializeAttachment(player)
   ws.send(JSON.stringify({type:'hello',id,others}))
   this.broadcast({type:'enter',player},ws)
  }
  return new Response(null,{status:101,webSocket:client})
 }
 webSocketMessage(ws,msg){
  const now=Date.now()
  let rate=this.limits.get(ws)
  if(!rate||now-rate.start>=1000){rate={start:now,count:0};this.limits.set(ws,rate)}
  if(++rate.count>25||typeof msg!=='string'||msg.length>200)return ws.close(4002,'请求过多或过大')
  let a
  try{a=JSON.parse(msg)}catch{return}
  if(!Array.isArray(a)||a.length!==8||!a.every(Number.isFinite))return
  const [floor,x,y,z,yaw,height,action,score]=a
  if(!Number.isInteger(floor)||floor<1||floor>9||Math.abs(x)>160||y< -5||y>40||Math.abs(z)>110||Math.abs(yaw)>7||height<.8||height>1.6||![0,1,2,3,4].includes(action)||!Number.isInteger(score)||score<0||score>99999)return
  const player=ws.deserializeAttachment()
  player.state=a;ws.serializeAttachment(player)
  this.broadcast({type:'move',id:player.id,state:a},ws)
 }
 webSocketClose(ws,code,reason){
  ws.close(1000,'bye')
  this.broadcast({type:'leave',id:ws.deserializeAttachment().id},ws)
 }
 webSocketError(ws){this.webSocketClose(ws)}
}
