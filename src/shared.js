// The server owns the shared simulation. Render between its samples.
const extraBall=limeBall()
S.add(extraBall);extraBall.visible=false
for(const item of kit.slice()){
 const m=item.bat?makeRacket():limeBall()
 m.position.copy(item.m.position);m.position.x=46-m.position.x
 m.rotation.copy(item.m.rotation);m.visible=false;S.add(m)
 kit.push({m,bat:item.bat,far:true})
}
function command(...a){
 if(!room.joined||room.ws?.readyState!==1)return
 sendPose()
 room.ws.send(JSON.stringify(a))
}
function playerLabel(id){
 return id===room.id?'你':room.peers.get(+id)?.name||'同学'+id
}
function nearbyMate(x,z,w,d){
 return [...room.peers.values()].some(m=>m.state?.[0]===1&&Math.abs(m.to.x-x)<w&&Math.abs(m.to.z-z)<d)
}
function syncDoors(){
 doors.forEach((door,i)=>{
  const open=!!room.world.doors[level*10+i]
  if(door.open===open)return
  door.open=open
  if(!open)door.obstacle.copy(door.frame)
 })
}
function syncCars(){
 room.world.cars.forEach((a,i)=>{
  const c=cars[i],riding=a.riders.includes(room.id)&&inside()===c
  if(riding&&a.phase==='opening'&&level!==a.at){setFloor(a.at,c);keys={};sendPose()}
  c.at=a.at;c.goal=a.goal
  const here=level===a.at
  c.phase=riding||here?a.phase:a.phase==='idle'?'idle':'coming'
  c.opening=here?a.open:0
  if(c.opening===1&&a.phase==='open')c.gate.makeEmpty()
  else c.gate.setFromCenterAndSize(new V(jamb,1.118,c.z),new V(.131,2.236,1.647))
  for(const {g,s} of c.panels){
   g.scale.z=Math.max(.001,1-c.opening);g.position.z=c.z+s*(.406+.406*c.opening)
  }
  const mark=(a.goal>a.at?'↑':a.goal<a.at?'↓':'')+Math.round(a.at)
  if(c.last!==mark){c.display.write(mark);c.inner.write(mark+' F');c.last=mark}
  c.call.material.color.set(a.phase==='idle'?0x9aabb4:here&&a.open?0x96ffd1:0xffc556)
  const lit=['closing','ride'].includes(a.phase)?a.goal:0
  if(c.lit!==lit){
   c.buttons.forEach((b,j)=>b.button.write(String(j+1),j+1===lit?'#bc6f25':'#77818e'));c.lit=lit
  }
 })
}
function receiveWorld({data,note,id,action}){
 const prev=room.world?.duel
 room.world=data
 if(!room.joined)return
 const duel=myDuel()
 if(!duel)roundMove=null
 else if(!prev||prev.round!==duel.round)beginRound(duel)
 if(night!==data.night)applyLights(data.night)
 const mate=room.peers.get(id)
 if(mate&&action){mate.motion=action;mate.until=performance.now()+360}
 if(note)say((id?playerLabel(id)+' · ':'')+note)
 syncDoors();syncCars()
 points=data.scores[room.id]||0
 const index=data.balls.findIndex(b=>b.owner===room.id)
 if(index<0||action==='retry'&&id===room.id)room.releasing=false
 if(!room.releasing){
  carried=balls[index]||null
  if(!carried)chargeStart=null
 }
 const t=data.courts.find(t=>room.id in t.teams)
 tennis.bat=t||null;tennis.ball=t?.server===room.id&&!t.q?t:null
}
function smoothBall(mesh,b,dt){
 const q=new V(...b.q)
 if(!mesh.visible||mesh.position.distanceToSquared(q)>5)mesh.position.copy(q)
 else mesh.position.lerp(q,1-Math.exp(-32*dt))
 mesh.visible=level===1
}
function sharedBasket(dt){
 const {balls:states,scores}=room.world
 if(onCourt()){
  $('total').textContent='篮球　'+Object.entries(scores).map(([id,n])=>playerLabel(+id)+' '+n).join(' · ')
  if(!carried&&!dunk)$('action').textContent='E 拾球或接传球 · 短按左键传球，长按蓄力'
 }
 if(onCourt())duelHud()
 states.forEach((b,i)=>{
  const {m,shadow}=balls[i]
  const mate=room.peers.get(b.owner)
  if(b.owner){
   m.visible=level===1&&mate?.state?.[0]===1
   if(m.visible){
    const state=mate.state
    if(state[6]===9||state[6]===10){
     trickBall(m.position,state[6]===9,state[7]>=.5?1:-1,state[7]*2%1)
    }else if([2,7,8].includes(state[6])){
     const side=state[6]===7?-1:1
     m.position.set(.34*side,1.24+.62*smoothRange(state[7],0,.58),-.42)
     m.position.lerp(new V(0,1.23,-.59),smoothRange(state[7],.7,1))
    }else if(state[6]===1){
     const {side,bounce}=remoteBounce(mate)
     m.position.set(side*.34,.12+.88*bounce,-.4)
    }else{
     const lift=Math.min(1,state[7]*6)
     m.position.set(.16,1.05+.61*lift,-.55)
    }
    m.position.applyQuaternion(mate.body.quaternion).add(mate.g.position)
   }
  }else{
   smoothBall(m,b,dt)
   m.rotation.x+=b.v[2]*dt*3;m.rotation.z-=b.v[0]*dt*3
  }
  shadow.visible=m.visible
  shadow.position.set(m.position.x,.015,m.position.z)
 })
}
function sharedTennisAim(){
 if(!onTennis())return
 const i=p.z<17?0:1,t=room.world.courts[i]
 if(tennis.bat&&(t!==tennis.bat||t.server||t.teams[room.id]!==Number(p.x>=23)))return
 const pickingBat=!tennis.bat
 if(kit.some(o=>o.bat===pickingBat&&p.distanceTo(o.m.position)<2.4))
  focus={label:pickingBat?'拿球拍加入本侧':'拿网球发球',act(){drag=false;command(pickingBat?'bat':'serve',i)}}
}
function sharedTennis(dt){
 const {courts}=room.world
 rival.visible=false
 for(const item of kit)item.m.visible=level===1
 courts.forEach((t,i)=>{
  const m=i?extraBall:rallyBall
  if(t.q)smoothBall(m,t,dt)
  else m.visible=false
 })
 const i=p.z<17?0:1,t=courts[i],team=t.teams[room.id],dir=team?-1:1
 bounceMark.visible=onTennis()&&!!t.q
 if(t.q)bounceMark.position.set(t.q[0],.033,t.q[2])
 tossArm.visible=serveBall.visible=!!tennis.ball
 if(tossArm.visible)servePose(-1,serveBall.position.clone().add(new V(0,-.079,0)))
 if(!onTennis())return
 $('courtUI').hidden=false;$('meter').hidden=true
 const names=s=>Object.keys(t.teams).filter(k=>t.teams[k]===s).map(k=>playerLabel(+k)).join('/')||(s?'远场':'近场')
 $('total').textContent='网球　'+names(0)+' '+t.score.join(' : ')+' '+names(1)
 const reach=t.q&&t.last!==team&&Math.abs(t.q[0]-p.x)<3.5&&Math.abs(t.q[2]-p.z)<2.1
 $('action').textContent=team===undefined?'两边底线均有球拍 · 按 E 加入该侧':
  (23-p.x)*dir<0?'回到自己的半场':!t.server?'靠近底线网球按 E 取得发球权':
  !Object.values(t.teams).includes(1-team)?'等同学到对面底线按 E 拿球拍':
  !t.q?t.server!==room.id?playerLabel(t.server)+' 发球 · 准备接球':'站在界内面向球网 · 左键发球':
  reach?'左键挥拍！':t.last===team?'等待对方回击':'跟随来球 · 面向球网左键回击'
}
function remoteBounce(m){
 const phase=(2*m.state[7]+Math.min(.1,(performance.now()-m.sampleTime)/1000)*1.7)%1
 return {side:m.state[7]>=.5?1:-1,bounce:1-(2*phase-1)**2}
}
function animateMate(m,t,moving){
 const {state,limbs,racket,lime}=m
 const court=room.world.courts.find(c=>m.id in c.teams)
 racket.visible=!!court;lime.visible=court?.server===m.id&&!court.q
 const k=Math.max(0,(m.until-performance.now())/360)||0
 const swing=m.motion==='hit'?Math.sin(Math.PI*k):0
 limbs.forEach((arm,i)=>{
  arm.rotation.z=0
  arm.rotation.x=moving?Math.sin(t*12)*.56*[1,-1,-1,1][i]:0
  const side=i<2?-1:1
  if(state[6]===9||state[6]===10){
   const t=state[7]*2%1,from=state[7]>=.5?1:-1
   if(i%2){
    arm.rotation.x=.48+.76*(side===from?1-t:t)
    arm.rotation.z=side*.29
   }else if(state[6]===10){
    arm.rotation.x=side*from*.51*Math.sin(Math.PI*t)
    arm.rotation.z=side*.26*Math.sin(Math.PI*t)
   }
   return
  }
  if(i%2){
   if([2,7,8].includes(state[6])){
    const active=state[6]===2||state[6]===(side===1?8:7)
    arm.rotation.x=active?1.35+.98*Math.sin(Math.PI*state[7])+.39*state[7]:-.33
    arm.rotation.z=active?-side*.23:side*.42
   }
   else if(k&&m.motion==='shot')arm.rotation.x=1.5+k
   else if(state[6]===1){
    const {side,bounce}=remoteBounce(m)
    if((i===1?-1:1)===side)arm.rotation.x=.48+.91*bounce
   }else if(state[6]===5)arm.rotation.x=1.25+Math.min(1,state[7]*6)
   else if(court){arm.rotation.x=i===3?1.02+1.12*swing:lime.visible?1.2:.32;arm.rotation.z=i===3?.25-1.4*swing:0}
  }
 })
}

let roundMove=null
function myDuel(){
 const d=room.world?.duel
 return d?.ids.includes(room.id)?d:null
}
function duelBusy(){return !!roundMove||myDuel()?.lock>0}
function opponent(){
 let target=0,best=Infinity
 for(const [id,m] of room.peers){
  if(m.state?.[0]!==1||m.state[6]===4)continue
  const same=hoops.some((h,n)=>n%2===0&&[p,m.to].every(q=>Math.abs(q.x-h.x)<=8&&Math.abs(q.z-h.z-12.425)<=15))
  if(!same)continue
  const delta=m.to.clone().add(new V(0,1,0)).sub(C.position)
  const depth=delta.dot(ray.ray.direction)
  const miss=delta.addScaledVector(ray.ray.direction,-depth).length()
  if(depth>0&&miss<.87+depth*.034&&depth<best){target=id;best=depth}
 }
 return target
}
function duelKey(code){
 const inv=room.world.invite
 if(code==='KeyN'&&myDuel()){command('quit',0);return true}
 if(inv?.ids[1]===room.id&&['KeyY','KeyN'].includes(code)){
  command(code==='KeyY'?'accept':'decline',inv.ids[0]);return true
 }
 if(code==='KeyG'&&!inv&&!room.world.duel){
  const id=opponent()
  if(id)command('invite',id)
  else say('请对准同一片篮球场内的同学')
  return true
 }
 return false
}
function beginRound(d){
 const h=hoops[d.hoop],attack=d.attack===room.id
 const face=(attack?h.s:-h.s)>0?Math.PI:0
 roundMove={start:performance.now(),from:p.clone(),to:new V(h.x,0,h.z-h.s*(attack?6.81:4.7)),
  yaw,pitch,turn:Math.atan2(Math.sin(face-yaw),Math.cos(face-yaw)),attack}
 stopTrick();dunk=null;follow=0;chargeStart=null;room.releasing=false
 momentum.set(0,0,0);takeoff.set(0,0,0);keys={};vy=0;ground=true
}
function moveRound(){
 const m=roundMove
 if(!m)return
 const t=smoothRange(performance.now()-m.start,100,1000)
 p.lerpVectors(m.from,m.to,t)
 p.x+=(m.attack?1:-1)*.65*Math.sin(Math.PI*t)
 yaw=m.yaw+m.turn*t;pitch=m.pitch+((m.attack?.17:-.08)-m.pitch)*t
 if(t===1)roundMove=null
}
function duelHud(){
 const d=myDuel(),inv=room.world.invite
 if(d){
  $('total').textContent='半场单挑　'+d.ids.map(id=>playerLabel(id)+' '+d.score[id]).join(' : ')
  const role=duelBusy()?(d.attack===room.id?'你发球 · 弧顶就位':'你防守 · 弧内就位'):
   carried?'进攻 · 对准比赛篮筐投篮':room.world.balls[d.ball].owner?'空格跳起封盖 · E 接球':'E 抢篮板'
  $('action').textContent=role+'　·　N 结束对战'
 }else if(inv?.ids.includes(room.id)){
  $('action').textContent=inv.ids[0]===room.id?'等待对方接受单挑…':playerLabel(inv.ids[0])+' 邀你单挑 · Y 接受 / N 拒绝'
 }else if(!room.world.duel&&!inv&&opponent()){
  $('action').textContent='G 邀请 '+playerLabel(opponent())+' 单挑'
 }
}
