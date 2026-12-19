// Shared by the browser's solo game and the room server.
class Football{
 static field={x:84,z:9,end:24,width:14,half:2.5}
 // Keep the simulation in pitch coordinates, rotate at the world boundary.
 static center={x:108,z:-4}
 static world(x,z){
  return [this.center.x+z-this.field.z,this.center.z-x+this.field.x]
 }
 static local(a){
  if(!a)return
  return [a[0],this.field.x+this.center.z-a[3],a[2],this.field.z+a[1]-this.center.x,a[4]-Math.PI/2]
 }
 static inside(a){return this.insideLocal(this.local(a))}
 static insideLocal(a,margin=2){
  const {x,z,end,width}=Football.field
  return a?.[0]===1&&Math.abs(a[1]-x)<=end+margin&&Math.abs(a[3]-z)<=width+margin
 }
 constructor(players,notify){
  this.players=players;this.notify=notify
  this.state={teams:{},score:[0,0],bot:null,winner:0}
  this.reset()
 }
 reset(){
  const f=this.state,{x,z}=Football.field
  f.q=[x,.12,z];f.v=[0,0,0];f.owner=0;f.lock=0;f.cool={};f.kick=0
  this.time=0;this.delay=0;this.last=0
 }
 get active(){return !!Object.keys(this.state.teams).length&&!this.state.winner}
 player(id){return id===6?this.state.bot:Football.local(this.players.get(id))}
 leave(id){
  const f=this.state
  if(!f.teams[id])return
  delete f.teams[id]
  if(f.owner===id)f.owner=0
  if(f.bot||!Object.keys(f.teams).length){
   f.bot=null;f.teams={};f.score=[0,0];f.winner=0;this.reset()
  }
  this.notify()
 }
 take(id){
  const f=this.state
  f.owner=id;f.v=[0,0,0];this.delay=.46;this.last=id
  this.carry()
 }
 carry(){
  const f=this.state,a=this.player(f.owner)
  const ahead=1.16+.1*Math.sin(this.time*10)
  const {x,z,end,width}=Football.field
  f.q=[Math.max(x-end+.14,Math.min(x+end-.14,a[1]-Math.sin(a[4])*ahead)),.12,
   Math.max(z-width+.14,Math.min(z+width-.14,a[3]-Math.cos(a[4])*ahead))]
 }
 action(id,op,power=0){
  const f=this.state,a=this.player(id),{x,z}=Football.field
  if(op==='exit')return this.leave(id)
  if(!Football.insideLocal(a)||f.lock||!Number.isFinite(power))return
  if(op==='cpu'||op==='join'){
   if(f.bot||f.winner||op==='cpu'&&Object.keys(f.teams).some(n=>Number(n)!==id))return
   if(op==='cpu'){
    this.reset();f.score=[0,0];f.teams={[id]:1,6:-1}
    f.bot=[1,Math.min(x+21,a[1]+6),0,z,-Math.PI/2,1.52,0,0]
    this.take(id)
   }else if(!f.teams[id]){
    const balance=Object.values(f.teams).reduce((s,t)=>s+t,0)
    f.teams[id]=balance>0?-1:1
   }
   return this.notify()
  }
  if(!f.teams[id]||f.winner||f.cool[id]>0||a[2]>.45)return
  if(f.owner===id&&op==='kick'){
   const q=Math.min(1,Math.max(0,power)),speed=7+q*19
   this.carry()
   let dx=-Math.sin(a[4]),dz=-Math.cos(a[4])
   const goal=x+Football.field.end*f.teams[id],d=Math.hypot(goal-f.q[0],z-f.q[2])
   // A narrow aim assist pulls near misses towards the inside of the posts.
   if(d>.1&&dx*(goal-f.q[0])+dz*(z-f.q[2])>d*.983&&q>.3){
    const angle=Math.atan2(dz*.46+(z-f.q[2])/d*.54,dx*.46+(goal-f.q[0])/d*.54)
    dx=Math.cos(angle);dz=Math.sin(angle)
   }
   f.v=[dx*speed,.3+4.45*q,dz*speed];f.owner=0;this.last=id;this.delay=.35
  }else if(f.owner&&f.teams[id]!==f.teams[f.owner]&&op==='tackle'){
   const dx=f.q[0]-a[1],dz=f.q[2]-a[3],dist=Math.hypot(dx,dz)
   if(this.delay<=0&&dist<1.68&&-Math.sin(a[4])*dx-Math.cos(a[4])*dz>dist*.18)this.take(id)
  }else return
  f.cool[id]=.72;f.kick=id;this.notify()
 }
 ai(dt){
  const f=this.state,b=f.bot,{x,z,end}=Football.field
  const own=f.owner===6
  let tx=own?x-end:f.q[0],tz=own?z+2.2*Math.sin(this.time*1.75):f.q[2]
  const dx=tx-b[1],dz=tz-b[3],dist=Math.hypot(dx,dz)
  const step=Math.min(1,dt*(own?3.42:4.05)/Math.max(.001,dist))
  b[4]=Math.atan2(-dx,-dz)
  b[1]+=dx*step;b[3]+=dz*step
  if(own&&dist<13){
   b[4]=Math.atan2(b[1]-tx,b[3]-z+(Math.random()-.5)*6)
   this.action(6,'kick',.75)
  }else if(!own&&f.owner&&dist<1.28&&!this.delay)this.action(6,'tackle')
 }
 tick(dt){
  if(!this.active)return
  const f=this.state,{x,z,end,width,half}=Football.field
  if(f.lock){
   f.lock=Math.max(0,f.lock-dt)
   if(!f.lock){
    this.reset()
    if(f.bot){f.bot[1]=x+5;f.bot[3]=z}
    this.notify()
   }
   return
  }
  this.time+=dt;this.delay=Math.max(0,this.delay-dt)
  for(const k in f.cool)f.cool[k]=Math.max(0,f.cool[k]-dt)
  if(f.bot)this.ai(dt)
  if(f.owner)this.carry()
  const q=f.q,v=f.v,n=Math.max(1,Math.ceil(dt*100)),h=dt/n
  for(let i=0;i<n;i++){
   if(!f.owner){
    q[0]+=v[0]*h;q[2]+=v[2]*h;q[1]+=v[1]*h;v[1]-=9.81*h
    if(q[1]<.12){
     q[1]=.12;v[1]=Math.abs(v[1])>.65?-v[1]*.48:0
     const drag=Math.exp(-1.27*h)
     v[0]*=drag;v[2]*=drag
    }
   }
   if(Math.abs(q[0]-x)>=end){
    const side=q[0]>x?1:-1
    if(Math.abs(q[2]-z)<half-.1&&q[1]<1.91){
     const team=side===1?0:1
     q[0]=x+side*(end+.5);f.owner=0;f.lock=1.65;f.v=[0,0,0]
     if(++f.score[team]>=3)f.winner=team+1
     this.notify();return
    }
    q[0]=x+side*(end-.01);v[0]*=-.62;f.owner=0
   }
   if(Math.abs(q[2]-z)>width){
    q[2]=z+Math.sign(q[2]-z)*(width-.01);v[2]*=-.68;f.owner=0
   }
   if(!f.owner&&q[1]<1.1){
    for(const key in f.teams){
     const id=Number(key),a=this.player(id)
     if(!a||this.delay&&id===this.last||a[2]>.44)continue
     if(Math.hypot(a[1]-q[0],a[3]-q[2])<(Math.hypot(v[0],v[2])>8?.6:1.1)){
      this.take(id);this.notify();return
     }
    }
   }
  }
 }
}
if(typeof module!=='undefined')module.exports=Football
