import physics from '../src/ballistics.js'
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
 if(!a||a[0]!==1)return -1
 return hoops.findIndex((h,i)=>i%2===0&&Math.abs(a[1]-h.x)<=8&&Math.abs(a[3]-h.z-12.425)<=15)
}
export class World{
 constructor(emit){
  this.emit=emit
  this.players=new Map()
  this.data={invite:null,duel:null,night:false,doors:{},cars:[car(.604,1),car(-2.64,5)],balls:hoops.map((_,i)=>fresh(i)),courts:[court(11.25),court(22.75)],scores:{}}
 }
 join(id){this.data.scores[id]=0}
 cancel(id){
  const d=this.data.duel
  if(this.data.invite?.ids.includes(id))this.data.invite=null
  if(d?.ids.includes(id)){
   this.data.balls[d.ball]=fresh(d.ball)
   this.data.duel=null
  }
 }
 restart(id){
  const d=this.data.duel
  d.round++;d.attack=id;d.lock=1.05
  this.data.balls[d.ball]={owner:id,q:[...hoops[d.ball].home],v:[0,0,0]}
 }
 challenge(id,op,i){
  const data=this.data,inv=data.invite,d=data.duel
  const court=courtAt(this.players.get(id))
  if(op==='quit'&&d?.ids.includes(id)){this.cancel(id);return this.emit('单挑结束')}
  if(d||court<0)return
  if(op==='invite'&&!inv&&i!==id&&courtAt(this.players.get(i))===court){
   data.invite={ids:[id,i],court,left:15}
   return this.emit()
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
  data.duel={ids:inv.ids,ball,hoop,court,round:0,score:{[id]:0,[i]:0}}
  this.restart(i);this.emit('半场单挑开始')
 }
 leave(id){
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
 pose(id,a){
  this.players.set(id,a)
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
  if(!a||!Number.isInteger(i)||!args.every(Number.isFinite))return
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
  if(['invite','accept','decline','quit'].includes(op))return this.challenge(id,op,i)
  const duel=this.data.duel
  if(duel&&['take','shot','dunk'].includes(op)){
   if(duel.ids.includes(id)){
    if(i!==duel.ball||duel.lock>0||op==='dunk'&&args[0]!==duel.hoop)return
   }else if(i===duel.ball)return
  }
  const b=balls[i]
  if(b&&inBB(x,z)){
   if(op==='take'&&!b.owner&&!balls.some(o=>o.owner===id)&&dist(pos,b.q)<2.65&&
      (Math.hypot(...b.v)<2.3||b.shooter!==id&&b.q[1]<y+2.1&&dist([x,y+1,z],b.q)<1.55)){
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
    d.score[b.shooter]+=add;this.restart(next)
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
  if(this.data.invite||this.data.duel?.lock>0)return true
  return this.data.balls.some(b=>b.v.some(Boolean))||this.data.courts.some(t=>t.q)||this.data.cars.some(c=>c.phase!=='idle')
 }
 tick(dt){
  const {invite,duel}=this.data
  if(invite&&(invite.left-=dt)<=0){this.data.invite=null;this.emit('邀请已过期')}
  if(duel?.lock>0&&(duel.lock=Math.max(0,duel.lock-dt))===0)this.emit()
  const {cars,courts,balls}=this.data
  for(const c of cars)if(c.phase!=='idle')this.lift(c,dt)
  const steps=Math.ceil(dt*240)
  for(let j=0;j<steps;j++){
   for(const t of courts)if(t.q)this.tennis(t,dt/steps)
   balls.forEach((b,i)=>{if(b.v.some(Boolean))this.basket(b,i,dt/steps)})
  }
 }
}
