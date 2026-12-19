function courtWorld(physics){
const {hoops,advance,simulateBasket}=physics
const fresh=i=>({q:[...hoops[i].home],v:[0,0,0],owner:0})
const court=z=>({z,score:[0,0],teams:{},server:0,q:null})
const car=(z,at)=>({z,at,goal:at,phase:'idle',open:0,riders:[]})
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
const inside=(c,x,z)=>x>=-20.08&&x< -17.995&&Math.abs(z-c.z)<1.044
const threshold=(c,x,z)=>Math.abs(x+17.83)<.26&&Math.abs(z-c.z)<.97
const inBB=(x,z)=>x>=11.85&&x<=46&&z>=-59&&z<=5.1
const side=x=>x<23?0:1
function courtAt(a){
 if(!a||a[0]!==1||a[6]===12)return -1
 return hoops.findIndex((h,i)=>i%2===0&&Math.abs(a[1]-h.x)<=8&&Math.abs(a[3]-h.z-12.425)<=15)
}
const Pitch=physics.Football||Football
return class World{
 constructor(emit){
  this.emit=emit
  this.players=new Map()
  this.football=new Pitch(this.players,()=>this.emit())
  this.data={football:this.football.state,invite:null,duel:null,night:false,doors:{},cars:[car(.604,1),car(-2.64,5)],balls:hoops.map((_,i)=>fresh(i)),courts:[court(11.25),court(22.75)],scores:{}}
 }
 join(id){this.data.scores[id]=0}
 cancel(id){
  const d=this.data.duel
  if(this.data.invite?.ids.includes(id))this.data.invite=null
  if(d?.ids.includes(id)){
   this.data.balls[d.ball]=fresh(d.ball)
   if(d.bot){this.players.delete(5);delete this.data.scores[5]}
   this.data.duel=null
  }
 }
 restart(id){
  const d=this.data.duel
  this.pressure=0;this.pushId=0;this.aiTime=0;this.reach={};this.jumpTime=0
  if(d.bot){
   const h=hoops[d.hoop],off=id===5
   d.bot.splice(0,8,1,h.x,0,h.z-h.s*(d.ft?(off?4.225:8):(off?6.81:4.7)),(off?h.s:-h.s)>0?Math.PI:0,1.52,off?1:0,0)
  }
  d.round++;d.attack=id;d.lock=1.05;delete d.push
  this.data.balls[d.ball]={owner:id,q:[...hoops[d.ball].home],v:[0,0,0]}
 }
 challenge(id,op,i){
  const data=this.data,inv=data.invite,d=data.duel
  const court=id===5?inv?.court:courtAt(this.players.get(id))
  if(op==='quit'&&d?.ids.includes(id)){this.cancel(id);return this.emit('单挑结束')}
  if(d||court<0)return
  if(op==='invite'&&!inv&&i!==id&&courtAt(this.players.get(i))===court){
   data.invite={ids:[id,i],court,left:15}
   return this.emit()
  }
  if(op==='bot'&&!inv){
   data.invite={ids:[id,5],court,left:1}
   return this.challenge(5,'accept',id)
  }
  if(!inv||inv.ids[1]!==id||inv.ids[0]!==i||court!==inv.court)return
  if(op==='decline'){data.invite=null;return this.emit('已拒绝邀请')}
  if(op!=='accept')return
  data.invite=null
  const player=this.players.get(i)
  const hoop=court+Number(player[3]>hoops[court].z+12.425)
  const ball=[hoop,hoop^1].find(n=>!data.balls[n].owner||inv.ids.includes(data.balls[n].owner))
  if(ball===undefined)return this.emit('场内篮球都在使用中')
  for(const pid of inv.ids)this.release(pid)
  data.duel={ids:inv.ids,ball,hoop,court,round:0,limit:11,ft:0,fouls:{[id]:0,[i]:0},score:{[id]:0,[i]:0}}
  if(id===5){
   this.join(5);data.duel.bot=[];this.players.set(5,data.duel.bot)
  }
  this.restart(i);this.emit('半场单挑开始')
 }
 finish(id){
  const d=this.data.duel
  d.winner=id;d.lock=0;d.ft=0
  this.data.balls[d.ball]=fresh(d.ball)
  this.emit('赢得单挑！',id)
 }
 foul(id){
  const d=this.data.duel
  const victim=d.ids.find(n=>n!==id)
  d.fouls[id]++;d.ft=2
  this.restart(victim);this.emit('打手犯规 · 对方罚两球',id)
 }
 penalty(made){
  const d=this.data.duel,id=d.attack
  if(made){d.score[id]++;this.data.scores[id]++}
  d.ft--
  if(!d.ft&&d.score[id]>=d.limit)return this.finish(id)
  this.restart(d.ft?id:d.ids.find(n=>n!==id))
  this.emit(made?'罚球命中 +1':'罚球未中',id)
 }
 defend(id,block){
  const d=this.data.duel
  if(!d||d.winner||d.ft||d.lock||!d.ids.includes(id)||this.reach[id]>0)return
  const b=this.data.balls[d.ball],a=this.players.get(id),v=this.players.get(b.owner)
  if(b.owner===id||!v)return
  const dx=v[1]-a[1],dz=v[3]-a[3],gap=Math.hypot(dx,dz)
  if(gap>1.57||-Math.sin(a[4])*dx-Math.cos(a[4])*dz<gap*.25)return
  this.reach[id]=.86
  if(block){
   if(gap<.85&&[2,5,7,8].includes(v[6]))this.foul(id)
   return
  }
  const phase=v[7]*2%1
  const loose=v[6]===1&&(phase<.27||phase>.73)
  if(loose&&gap<1.39){
   b.owner=id;d.attack=id;this.aiTime=0
   this.emit('抢断成功！',id,'steal')
  }else if(gap<1.12&&![9,10].includes(v[6]))this.foul(id)
  else this.emit('抢断落空',id,'steal')
 }
 checkPressure(dt){
  const d=this.data.duel,owner=this.data.balls[d.ball].owner
  const id=d.ids.find(n=>n!==owner),a=this.players.get(id),v=this.players.get(owner)
  // Only count sustained inward input from a grounded defender in contact.
  if(this.pushId!==id||d.ft||!v||!a||!a[8]||a[2]>.08||v[2]>.15||
     v[6]===9||v[6]===4||Math.hypot(a[1]-v[1],a[3]-v[3])>.91)this.pressure=0
  else if((this.pressure+=dt)>=.4){
   const gap=Math.hypot(v[1]-a[1],v[3]-a[3])
   const force=a[8]===1?.76:.22
   const dx=force*(gap>.01?(v[1]-a[1])/gap:-Math.sin(a[4]))
   const dz=force*(gap>.01?(v[3]-a[3])/gap:-Math.cos(a[4]))
   d.fouls[id]++
   this.beforePush=owner===5?v.slice():null
   this.restart(owner)
   d.push={dx,dz,kind:a[8]===1?'推人':'阻挡'}
   d.lock=1.45
   if(owner===5){
    this.botReset=d.bot.slice()
    d.bot.splice(0,8,...this.beforePush)
   }
   this.emit(d.push.kind+'犯规 · 进攻方重新开球',id)
  }
  this.pushId=id
 }
 botStep(dt){
  const d=this.data.duel,a=d.bot,v=this.players.get(d.ids[0]),b=this.data.balls[d.ball],h=hoops[d.hoop]
  if(!v||v[6]===4)return
  const own=b.owner===5,defend=b.owner>0&&!own
  this.aiTime+=dt
  const t=this.aiTime
  let x,z
  if(own){
   x=h.x+1.65*Math.sin(t*2.1);z=h.z-h.s*Math.max(3.45,6.81-1.65*t)
  }else if(defend){
   // Shuffle across the lane or drop towards the rim. Never chase a retreating handler forward.
   x=v[1]+(h.x-v[1])*.12
   z=a[3]+h.s*Math.max(0,Math.min((h.z-a[3])*h.s,(v[3]-a[3])*h.s+1.04))
  }else{[x,,z]=b.q}
  const gap=Math.hypot(v[1]-a[1],v[3]-a[3])
  let dx=x-a[1],dz=z-a[3]
  if(defend&&gap>.001){
   const nx=(v[1]-a[1])/gap,nz=(v[3]-a[3])/gap
   const inward=Math.max(0,dx*nx+dz*nz)
   dx-=inward*nx;dz-=inward*nz
   if(dz*h.s<0){dz=0;if(dx*nx>0)dx=0}
  }
  const speed=defend?(v[6]===9&&gap<1.65?1.75:3.76):gap<1.25?1.95:3.9
  const step=Math.min(1,dt*speed/Math.max(.001,Math.hypot(dx,dz)))
  if(!d.ft){a[1]+=dx*step;a[3]+=dz*step}
  a[4]=Math.atan2(a[1]-(own?h.x:v[1]),a[3]-(own?h.z:v[3]))
  const shooting=own&&t>(d.ft?.7:1.5)
  a[6]=own?(shooting?5:1):0;a[7]=shooting?.68:(t*1.75%1)*.5+.5
  this.jumpTime=Math.max(0,this.jumpTime-dt)
  a[2]=.82*Math.sin(Math.PI*this.jumpTime/.64)
  if(d.ft&&!own)return
  if(defend&&gap<1.46){
   if(gap>.88&&v[6]===5&&v[7]>.46&&!this.jumpTime){
    this.jumpTime=.64;this.defend(5,true)
   }else if(v[6]===1&&(gap>1.13||v[7]*2%1<.22)&&Math.random()<dt*.38)this.defend(5,false)
  }
  if(!b.owner&&b.q[1]<1.65&&Math.hypot(x-a[1],z-a[3])<1.1){
   this.action(5,['take',d.ball]);if(b.owner===5)this.aiTime=0
  }
  if(own&&t>(d.ft?1.45:2.22)){
   const y=1.74,apex=3.9,time=Math.sqrt((apex-y)/4.905)+Math.sqrt((apex-2.75)/4.905)
   const miss=(Math.random()-.5)*(d.ft?.24:gap<1.3?.65:.34)
   this.action(5,['shot',d.ball,a[1],y,a[3],(h.x+miss-a[1])/time,Math.sqrt(19.62*(apex-y)),(h.z-a[3])/time])
   this.aiTime=0
  }
 }
 leave(id){
  this.football.leave(id)
  this.cancel(id)
  this.players.delete(id)
  delete this.data.scores[id]
  for(const c of this.data.cars)c.riders=c.riders.filter(n=>n!==id)
  this.release(id)
 }
 release(id){
  const {balls,courts}=this.data
  balls.forEach((b,i)=>{if(b.owner===id||b.shooter===id)balls[i]=fresh(i)})
  for(const t of courts)if(id in t.teams){
   delete t.teams[id]
   if(t.server===id||new Set(Object.values(t.teams)).size<2){
    t.server=0;t.q=null;t.v=null;t.ready={}
   }
  }
 }
 canFly(id){
  const d=this.data
  return !d.duel?.ids.includes(id)&&!d.football.teams[id]&&!d.courts.some(c=>id in c.teams)&&!d.balls.some(b=>b.owner===id)
 }
 pose(id,a){
  this.players.set(id,a)
  if(!Pitch.inside(a))this.football.leave(id)
  const session=this.data.duel||this.data.invite
  if(session?.ids.includes(id)&&courtAt(a)!==session.court){
   this.cancel(id);this.emit('离开球场，单挑已取消')
  }
  const [f,x,,z]=a
  for(const c of this.data.cars)if(c.riders.includes(id)&&!inside(c,x,z))c.riders=c.riders.filter(n=>n!==id)
  if(f!==1||(!inBB(x,z)&&this.data.balls.some(b=>b.owner===id))||
    this.data.courts.some(t=>id in t.teams&&(x<=12||x>=34||Math.abs(z-t.z)>=5.75))){
   if(this.data.balls.some(b=>b.owner===id)||this.data.courts.some(t=>id in t.teams)){
    this.release(id);this.emit()
   }
  }
 }
 action(id,[op,i,...args]){
  const a=this.players.get(id)
  if(!a||a[6]===12||!Number.isInteger(i)||!args.every(Number.isFinite))return
  const [floor,x,y,z,yaw]=a,pos=[x,y,z]
  const {doors,cars,balls,courts}=this.data
  if(op==='light'){this.data.night=i===1;return this.emit()}
  if(op==='door'&&floor>1&&i>=0&&i<4){
   const [dx,dz]=[[0,3.12],[-.8,-4.2],[.8,-4.2],[0,-5.2]][i]
   if(Math.hypot(x-dx,z-dz)>3)return
   const key=floor*10+i
   if(args[0]===0&&[...this.players.values()].some(([f,u,,w])=>f===floor&&Math.abs(u-dx)<.81&&Math.abs(w-dz)<.32))return this.emit('门口有人，请让开')
   doors[key]=args[0]===1
   return this.emit()
  }
  if((op==='call'||op==='ride')&&cars[i]){
   const c=cars[i],goal=op==='call'?floor:args[0]
   if(Math.hypot(x+17.83,z-c.z)>3.6||!Number.isInteger(goal)||goal<1||goal>9)return
   if(!['idle','open'].includes(c.phase))return this.emit('电梯运行中，请稍候')
   const near=[...this.players].filter(([,p])=>p[0]===c.at)
   const riders=near.filter(([,p])=>inside(c,p[1],p[3])).map(([n])=>n)
   if(op==='ride'&&(!riders.includes(id)||c.phase!=='open'))return
   if(c.phase==='open'&&goal!==c.at){
    if(op==='call'&&riders.length)return this.emit('电梯使用中，请稍后呼叫')
    if(near.some(([,p])=>threshold(c,p[1],p[3])))return this.emit('请离开电梯门口')
   }
   c.goal=goal;c.riders=riders;c.hold=6
   c.phase=goal===c.at?'opening':c.open?'closing':'coming'
   return this.emit()
  }
  if(floor!==1)return
  if(op==='football')return this.football.action(id,['join','cpu','exit','kick','tackle'][i],args[0])
  if(op==='swipe'||op==='block')return this.defend(id,op==='block')
  if(['bot','invite','accept','decline','quit'].includes(op))return this.challenge(id,op,i)
  const duel=this.data.duel
  if(duel&&['take','shot','dunk'].includes(op)){
   if(duel.ids.includes(id)){
    if(duel.winner||duel.ft&&(id!==duel.attack||op!=='shot'||Math.hypot(x-hoops[duel.hoop].x,z-hoops[duel.hoop].z+hoops[duel.hoop].s*4.225)>.4)||i!==duel.ball||duel.lock>0||op==='dunk'&&args[0]!==duel.hoop)return
   }else if(i===duel.ball)return
  }
  const b=balls[i]
  if(b&&inBB(x,z)){
   if(op==='take'&&!b.owner&&!balls.some(o=>o.owner===id)&&dist(pos,b.q)<2.65&&
      (Math.hypot(...b.v)<2.3||b.shooter!==id&&b.q[1]<y+2.1&&dist([x,y+1,z],b.q)<1.55)){
    if(duel&&i===duel.ball){duel.attack=id;this.aiTime=0}
    balls[i]={q:pos,v:[0,0,0],owner:id}
    return this.emit()
   }
   if(op==='shot'&&b.owner===id&&args.length===6){
    const q=args.slice(0,3),v=args.slice(3)
    if(dist(q,[x,y+1.4,z])>.99||Math.hypot(...v)>15.01)return this.emit('请重新出手',id,'retry')
    balls[i]={q,v,owner:0,shooter:id,from:pos,live:true}
    return this.emit('',id,'shot')
   }
   if(op==='dunk'&&b.owner===id){
    const h=hoops[args[0]]
    if(!h||y<.5||Math.hypot(h.x-x,h.z-z)>1.4)return this.emit('请靠近篮筐',id,'retry')
    balls[i]={q:[h.x,2.93,h.z],v:[0,-4.8,0],owner:0,shooter:id,from:pos,live:true}
    return this.emit('',id,'dunk')
   }
  }
  const t=courts[i]
  if(!t||Math.abs(z-t.z)>5.75||x<12||x>34)return
  const s=side(x),dir=s?-1:1
  if(op==='bat'&&!courts.some(o=>id in o.teams)&&Math.abs(Math.abs(x-23)-8.15)<2.5&&Math.abs(Math.abs(z-t.z)-2.3)<2.55){
   t.teams[id]=s
   return this.emit()
  }
  if(t.teams[id]!==s)return
  if(op==='serve'&&!t.server&&Math.abs(Math.abs(x-23)-7.55)<2.5&&Math.abs(Math.abs(z-t.z)-2.05)<2.6){
   t.server=id
   return this.emit()
  }
  if(op!=='hit'||-Math.sin(yaw)*dir<.45)return
  if(!t.q){
   if(t.server!==id||Math.abs(z-t.z)>4.26||Math.abs(x-23)<1.5||!Object.values(t.teams).includes(1-s))return
   t.q=[x+.55*dir,y+1.42,z]
   this.strike(t,s,yaw)
  }else if(t.last!==s){
   t.ready[id]=.32
   this.returnBall(t)
  }
  this.emit('',id,'hit')
 }
 strike(t,s,yaw){
  const [x,y,z]=t.q,dx=(s?15:31)-x,time=Math.max(1.12,Math.abs(dx)/10.5)
  t.v=[dx/time,(.09-y)/time+4.905*time,-Math.cos(yaw)/Math.max(.35,Math.abs(Math.sin(yaw)))*Math.abs(dx)*.68/time]
  t.last=s;t.bounced=false;t.ready={}
 }
 returnBall(t){
  const [x,y,z]=t.q
  if(side(x)===t.last)return
  for(const key of Object.keys(t.ready)){
   const [f,u,h,w,yaw]=this.players.get(+key)||[]
   if(f===1&&side(u)===side(x)&&t.teams[key]===side(x)&&Math.abs(u-x)<2.55&&Math.abs(w-z)<1.95&&y<h+2.6){
    this.strike(t,side(x),yaw);return
   }
  }
 }
 tennis(t,h){
  for(const key in t.ready)if((t.ready[key]-=h)<=0)delete t.ready[key]
  const prev=side(t.q[0])
  advance(t.q,t.v,h)
  const [x,y,z]=t.q,dz=Math.abs(z-t.z)
  let reason=''
  if(prev!==side(x)&&(y<1.11||dz>4.69))reason='未过网'
  else if(y<=.09){
   if(t.bounced)reason='二次落地'
   else if(side(x)===t.last||dz>4.26||Math.abs(x-23)>9.18)reason='出界'
   else{t.bounced=true;t.q[1]=.09;t.v=t.v.map((v,i)=>v*(i===1?-.77:.77))}
  }else if(dz>5.53||x<12.2||x>33.8)reason=t.bounced?'未接回':'出界'
  if(!reason)return this.returnBall(t)
  const winner=t.bounced?t.last:1-t.last
  t.score[winner]++;t.q=t.v=null;t.ready={}
  t.server=Number(Object.keys(t.teams).find(k=>t.teams[k]===winner))||0
  this.emit(reason+' · '+(winner?'远场':'近场')+'得分 '+t.score.join(' : '))
 }
 basket(b,i,h){
  const add=simulateBasket(b,h)
  const d=this.data.duel
  if(d&&i===d.ball){
   const next=d.ids.find(id=>id!==b.shooter)
   if(d.ft){
    if(add||!b.live)return this.penalty(add>0&&Math.abs(b.q[2]-hoops[d.hoop].z)<.3)
    return
   }
   const guard=this.players.get(next)
   if(!add&&b.live&&guard&&guard[2]>.14&&Math.hypot(b.q[0]-guard[1],b.q[2]-guard[3])<.72&&
      b.q[1]>guard[2]+.7&&b.q[1]<guard[2]+2.1){
    b.live=false;b.v=[-b.v[0]*.4,-2,-b.v[2]*.4]
    this.emit('封盖！',next)
   }
   if(add===-1||courtAt([1,...b.q])!==d.court){
    this.restart(next);return this.emit('出界 · 交换球权')
   }
   if(add>0){
    const h=hoops[d.hoop]
    if(Math.hypot(b.q[0]-h.x,b.q[2]-h.z)>.3){this.restart(next);return this.emit('非比赛篮筐 · 交换球权')}
    d.score[b.shooter]+=add
    if(d.score[b.shooter]>=d.limit){
     this.data.scores[b.shooter]+=add;return this.finish(b.shooter)
    }
    this.restart(next)
   }
  }
  if(add===-1)this.data.balls[i]=fresh(i)
  else if(add>0){
   this.data.scores[b.shooter]+=add
   this.emit('进球！ +'+add,b.shooter)
  }
 }
 lift(c,h){
  const near=[...this.players].filter(([,p])=>p[0]===c.at)
  const blocked=near.some(([,p])=>threshold(c,p[1],p[3]))
  if(c.phase==='open'){
   if(blocked||near.some(([,p])=>inside(c,p[1],p[3])))c.hold=5
   else if((c.hold-=h)<=0){c.phase='closing';c.goal=c.at;c.riders=[]}
  }else if(c.phase==='closing'){
   if(blocked){c.phase='opening';c.goal=c.at;c.riders=[];return}
   c.open=Math.max(0,c.open-h*1.37)
   if(!c.open)c.phase=c.goal===c.at?'idle':'ride'
  }else if(c.phase==='opening'){
   c.open=Math.min(1,c.open+h*1.37)
   if(c.open===1){c.phase='open';c.hold=6;c.riders=[]}
  }else if(c.phase!=='idle'){
   const d=c.goal-c.at
   c.at+=Math.sign(d)*Math.min(Math.abs(d),h*1.29)
   if(c.at===c.goal)c.phase='opening'
  }
 }
 active(){
  if(this.football.active)return true
  if(this.data.duel&&!this.data.duel.winner)return true
  if(this.data.invite||this.data.duel?.lock>0)return true
  return this.data.balls.some(b=>b.v.some(Boolean))||this.data.courts.some(t=>t.q)||this.data.cars.some(c=>c.phase!=='idle')
 }
 tick(dt){
  this.football.tick(dt)
  const {invite,duel}=this.data
  const locked=duel?.lock>0
  if(duel&&!duel.winner&&!locked){
   for(const id of duel.ids)this.reach[id]=Math.max(0,(this.reach[id]||0)-dt)
   this.checkPressure(dt)
   if(duel.bot&&!duel.lock)this.botStep(dt)
  }
  if(invite&&(invite.left-=dt)<=0){this.data.invite=null;this.emit('邀请已过期')}
  if(locked&&duel.push&&duel.attack===5){
   const t=Math.min(1,(1.45-duel.lock+dt)/.32),u=Math.min(1,Math.max(0,(1.05-duel.lock+dt)/.95))
   const blend=u*u*(3-2*u)
   for(const i of [1,3]){
    const start=this.beforePush[i]+(i===1?duel.push.dx:duel.push.dz)*t*(2-t)
    duel.bot[i]=start+(this.botReset[i]-start)*blend
   }
   if(u===1)duel.bot.splice(0,8,...this.botReset)
  }
  if(locked&&(duel.lock=Math.max(0,duel.lock-dt))===0)this.emit()
  const {cars,courts,balls}=this.data
  for(const c of cars)if(c.phase!=='idle')this.lift(c,dt)
  const steps=Math.ceil(dt*240)
  for(let j=0;j<steps;j++){
   for(const t of courts)if(t.q)this.tennis(t,dt/steps)
   balls.forEach((b,i)=>{if(b.v.some(Boolean))this.basket(b,i,dt/steps)})
  }
 }
}

}
if(typeof module!=="undefined")module.exports=courtWorld
