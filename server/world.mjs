const hoops=[]
for(const x of [20.5,37.5])for(const z of [-11,-43])for(const s of [-1,1])
 hoops.push({x,z:z+12.425*s,s,home:[x,.12,z+s*7.5]})
const fresh=i=>({q:[...hoops[i].home],v:[0,0,0],owner:0})
const court=z=>({z,score:[0,0],teams:{},server:0,q:null})
const car=(z,at)=>({z,at,goal:at,phase:'idle',open:0,riders:[]})
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
const inside=(c,x,z)=>x>=-20.08&&x< -17.995&&Math.abs(z-c.z)<1.044
const threshold=(c,x,z)=>Math.abs(x+17.83)<.26&&Math.abs(z-c.z)<.97
const inBB=(x,z)=>x>=11.85&&x<=46&&z>=-59&&z<=5.1
const side=x=>x<23?0:1
function advance(q,v,h){
 for(let i=0;i<3;i++)q[i]+=v[i]*h
 q[1]-=4.905*h*h;v[1]-=9.81*h
}
export class World{
 constructor(emit){
  this.emit=emit
  this.players=new Map()
  this.data={night:false,doors:{},cars:[car(.604,1),car(-2.64,5)],balls:hoops.map((_,i)=>fresh(i)),courts:[court(11.25),court(22.75)],scores:{}}
 }
 join(id){this.data.scores[id]=0}
 leave(id){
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
  const {q,v}=b,before=q[1]
  advance(q,v,h)
  if(q[1]<.12){
   q[1]=.12;v[1]=Math.abs(v[1])*.63
   if(v[1]<.42)v[1]=0
   v[0]*=.8;v[2]*=.8;b.live=false
   if(Math.hypot(...v)<.1)v.fill(0)
  }
  if(q[0]<12.16||q[0]>45.84||q[2]<-58.84||q[2]>4.84){this.data.balls[i]=fresh(i);return}
  if(q[1]<2.52||q[1]>4.2)return
  for(const hoop of hoops){
   const dx=q[0]-hoop.x,dz=q[2]-hoop.z,r=Math.hypot(dx,dz)
   if(r>1.3)continue
   const board=dz-hoop.s*.375
   if(Math.abs(dx)<1.02&&Math.abs(board)<.16&&board*v[2]<0){
    q[2]+=Math.sign(board)*.16-board;v[2]*=-.7
   }
   if(b.live&&before>2.75&&q[1]<=2.75&&r<.11){
    const u=Math.abs(b.from[0]-hoop.x),add=u>6.6||Math.hypot(u,b.from[2]-hoop.z)>6.75?3:2
    this.data.scores[b.shooter]+=add;b.live=false
    this.emit('进球！ +'+add,b.shooter)
   }
   const dy=q[1]-2.75,len=Math.hypot(r-.23,dy)
   if(r>.001&&len<.144&&len>0){
    const n=[dx*(1-.23/r)/len,dy/len,dz*(1-.23/r)/len]
    const dot=n.reduce((sum,a,j)=>sum+a*v[j],0)
    n.forEach((a,j)=>{v[j]-=1.63*Math.min(0,dot)*a;q[j]+=(.144-len)*a})
   }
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
  return this.data.balls.some(b=>b.v.some(Boolean))||this.data.courts.some(t=>t.q)||this.data.cars.some(c=>c.phase!=='idle')
 }
 tick(dt){
  const {cars,courts,balls}=this.data
  for(const c of cars)if(c.phase!=='idle')this.lift(c,dt)
  const steps=Math.ceil(dt*240)
  for(let j=0;j<steps;j++){
   for(const t of courts)if(t.q)this.tennis(t,dt/steps)
   balls.forEach((b,i)=>{if(b.v.some(Boolean))this.basket(b,i,dt/steps)})
  }
 }
}
