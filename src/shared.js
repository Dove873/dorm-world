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
 if(room.local){
  sendPose();room.local.action(1,a)
  if(!room.local.data.duel)endPractice()
  return
 }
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
 if(!room.joined&&!room.local)return
 const bot=data.duel?.bot
 if(bot){
  if(!room.peers.has(5))addMate({id:5,name:'阿橙',state:bot})
  else setMate(5,bot)
 }else if(room.peers.has(5))removeMate(5)
 const duel=myDuel()
 if(!duel)roundMove=null
 else if(!prev||prev.round!==duel.round)beginRound(duel)
 if(!room.local&&night!==data.night)applyLights(data.night)
 const mate=room.peers.get(id)
 if(mate&&action){mate.motion=action;mate.until=performance.now()+360}
 if(note)say((id?playerLabel(id)+' · ':'')+note)
 if(!room.local){syncDoors();syncCars()}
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
    if(mate.rig.visible){m.position.copy(mate.joints[0])}
    else if(state[6]===9||state[6]===10){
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
  if(state[6]===11){
   const phase=state[7]*Math.PI*2
   arm.rotation.x=i%2?Math.PI+.36*Math.sin(phase):.29*Math.sin(phase)
   arm.rotation.z=side*(i%2?-.6+.56*Math.cos(phase):.18+.16*Math.sin(phase))
   return
  }
  const d=room.world.duel
  if(i%2&&d?.ids.includes(m.id)&&state[2]>.1&&!state[6]){
   arm.rotation.x=2.74;arm.rotation.z=-side*.18;return
  }
  if(i%2&&d?.ids.includes(m.id)&&!d.ft&&!d.lock&&!d.winner&&room.world.balls[d.ball].owner!==m.id&&!state[6]){
   const swipe=i===3&&m.motion==='steal'?Math.sin(Math.PI*k):0
   arm.rotation.x=1.19+.12*Math.sin(t*4)*side+.54*swipe
   arm.rotation.z=side*(.68-.99*swipe)
   return
  }
  if(state[6]===9||state[6]===10){
   const t=state[7]*2%1,from=state[7]>=.5?1:-1
   if(i%2){
    arm.rotation.x=.51+.83*(1-smoothRange(side===from?t:1-t,.09,.65))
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
   else if(k&&m.motion==='shot'){arm.rotation.x=(i===3?2.66:1.82)*smoothRange(k,0,.48);arm.rotation.z=side*.16}
   else if(state[6]===1){
    const {side,bounce}=remoteBounce(m)
    if((i===1?-1:1)===side)arm.rotation.x=.48+.91*bounce
   }else if(state[6]===5){const lift=smoothRange(state[7],0,.22);arm.rotation.x=1.21+lift*(i===3?1.11:.96);arm.rotation.z=(i===3?-.11:.43)*lift}
   else if(court){arm.rotation.x=i===3?1.02+1.12*swing:lime.visible?1.2:.32;arm.rotation.z=i===3?.25-1.4*swing:0}
  }
 })
}

let roundMove=null
function myDuel(){
 const d=room.world?.duel
 return d?.ids.includes(room.id)?d:null
}
function duelBusy(){return !!roundMove||myDuel()?.lock>0||!!myDuel()?.winner}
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
function trySwipe(){
 const d=myDuel()
 if(!d||d.ft||carried||duelBusy())return false
 if(room.world.balls[d.ball].owner&&performance.now()>swipeAt+860){
  swipeAt=performance.now();command('swipe',0)
 }
 return true
}
function duelKey(code){
 const inv=room.world.invite
 if(myDuel()&&!duelBusy()&&!myDuel().ft&&!carried){
  if(code==='Space'&&ground)command('block',0)
 }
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
 pushing=0;swipeAt=-1000;spinReady=0
 roundMove={push:d.push,start:performance.now(),from:p.clone(),to:new V(h.x,0,h.z-h.s*(d.ft?(attack?4.225:8):attack?6.81:4.7)),
  yaw,pitch,turn:Math.atan2(Math.sin(face-yaw),Math.cos(face-yaw)),attack}
 stopTrick();layup=flying=null;dunk=null;follow=0;chargeStart=null;room.releasing=false
 momentum.set(0,0,0);takeoff.set(0,0,0);keys={};vy=0;ground=true
}
function moveRound(){
 const m=roundMove
 if(!m)return
 const elapsed=performance.now()-m.start
 const t=smoothRange(elapsed-(m.push?400:0),100,1000)
 p.lerpVectors(m.from,m.to,t)
 if(m.push&&m.attack){
  const u=Math.min(1,elapsed/320),amount=u*(2-u)*(1-t)
  // Keep the recoil inside the court so an edge foul cannot end the match.
  const h=hoops[myDuel().court],center=h.z+12.425
  p.x=T.MathUtils.clamp(p.x+m.push.dx*amount,h.x-7.98,h.x+7.98)
  p.z=T.MathUtils.clamp(p.z+m.push.dz*amount,center-14.98,center+14.98)
 }
 p.x+=(m.attack?1:-1)*.65*Math.sin(Math.PI*t)
 yaw=m.yaw+m.turn*t;pitch=m.pitch+((m.attack?(myDuel()?.ft?.3:.17):-.08)-m.pitch)*t
 if(t===1)roundMove=null
}
function duelHud(){
 const d=myDuel(),inv=room.world.invite
 if(d){
  $('total').textContent='半场单挑　'+d.ids.map(id=>playerLabel(id)+' '+d.score[id]).join(' : ')
  $('total').textContent+='　先到 '+d.limit+' 分'
  if(d.winner){
   $('action').textContent=playerLabel(d.winner)+' 获胜 · N 退出';return
  }
  if(d.ft){
   $('action').textContent='打手犯规 · 第 '+(3-d.ft)+' / 2 罚 · '+(d.attack===room.id?(carried?'左键蓄力，绿区松开':'罚球中'):playerLabel(d.attack)+' 罚球')+' · N 结束'
   return
  }
  const role=duelBusy()&&d.push?d.push.kind+'犯规 · 进攻方重新开球':duelBusy()?(d.attack===room.id?'你发球 · 弧顶就位':'你防守 · 弧内就位'):
   layup?(layup.bank?'打板上篮':'挑篮'):carried?(finishHint(nearRim())||(contactSpeed()<1?'贴防':'进攻')+' · WA → D / WD → A 转身'):room.world.balls[d.ball].owner?(performance.now()-swipeAt<860?'收手中 · 保持防守距离':pushing?'停止前顶！小心推人犯规':'左键抢断 · 空格封盖 · 横移跟防'):'E 抢篮板'
  $('action').textContent=role+' · 犯规 '+d.ids.map(id=>d.fouls[id]).join(' : ')+' · N 结束'
 }else if(inv?.ids.includes(room.id)){
  $('action').textContent=inv.ids[0]===room.id?'等待对方接受单挑…':playerLabel(inv.ids[0])+' 邀你单挑 · Y 接受 / N 拒绝'
 }else if(!room.world.duel&&!inv&&opponent()){
  $('action').textContent='G 邀请 '+playerLabel(opponent())+' 单挑'
 }else if(!room.world.duel&&!inv)$('total').textContent+=' · H 人机单挑'
}

let swipeAt=-1000
function guardPose(){
 const d=myDuel()
 if(!d||d.ft||d.winner||carried||dunk||follow||duelBusy())return
 const t=performance.now()-swipeAt
 const swipe=smoothRange(t,0,135)*(1-smoothRange(t,145,395))
 const raise=smoothRange(p.y,0,.72)
 const lean=(Number(!!keys.KeyD)-Number(!!keys.KeyA))*.037
 const rhythm=Math.sin(performance.now()*.004)*.012
 hand.visible=false;arms.visible=true
 wrists.forEach((pose,i)=>{
  const side=i*2-1,reach=i?swipe:0
  const wrist=new V(side*(.385-.185*raise)+lean-.34*reach,
   -.125+.409*raise+.098*reach+side*rhythm,-.52-.12*raise-.254*reach)
  const tip=wrist.clone().add(new V(-side*.023-.044*reach,.069-.086*reach,-.042-.053*reach))
  const elbow=new V(side*(.34-.055*raise)+lean-.13*reach,-.305+.295*raise+.152*reach,-.24-.14*raise-.21*reach)
  pose(wrist,tip,.35,reach*.73,{shoulder:new V(side*.22,-.285,.04),elbow,spread:.031})
 })
}
let pushing=0,spinReady=0
function guardMotion(input){
 pushing=0
 const d=myDuel()
 if(!d||carried||!ground||!room.world.balls[d.ball].owner)return
 const rival=room.peers.get(d.ids.find(id=>id!==room.id))
 if(!rival)return
 const normal=rival.to.clone().sub(p);normal.y=0
 const gap=normal.length()
 normal.normalize()
 const inward=input.dot(normal)
 const lateral=new V(normal.z,0,-normal.x)
 input.addScaledVector(lateral,-.08*input.dot(lateral))
 if(gap<.89&&inward>0){
  if(inward>.52&&keys.KeyW&&!keys.KeyS)pushing=inward>.82?1:2
  input.addScaledVector(normal,-inward)
  coastTime=0
 }
}
function contactSpeed(){
 const d=myDuel()
 if(!d||d.ft||d.winner)return 1
 const rival=room.peers.get(d.ids.find(id=>id!==room.id))
 if(!rival)return 1
 const gap=Math.hypot(p.x-rival.to.x,p.z-rival.to.z)
 return .46+.54*smoothRange(gap,.65,1.55)
}
function startPractice(){
 const Match=courtWorld({hoops:hoops.map(h=>({...h,home:[...h.home]})),advance,simulateBasket})
 room.id=1
 room.local=new Match((note,id,action)=>{if(note)say((id?playerLabel(id)+' · ':'')+note)})
 room.local.join(1);room.local.data.scores[1]=points
 command('bot',0)
 if(room.local)practiceTick(0)
}
function practiceTick(dt){
 sendPose()
 room.local.tick(dt)
 if(!room.local.data.duel)return endPractice()
 receiveWorld({data:structuredClone(room.local.data)})
}
function endPractice(){
 removeMate(5);roundMove=null;room.local=null;room.world=null;room.id=0
 room.releasing=false;dunk=null;stopTrick();balls.forEach(putBack)
}

// The same football simulation runs locally or on the room worker.
const soloPitch=new Football(new Map(),()=>{})
const footballBot=addMate({id:6,name:'阿锋'})
const matchBall=new T.Group()
S.add(matchBall)
const whiteBall=new T.Mesh(new T.SphereGeometry(.12,32,20),new T.MeshBasicMaterial({color:0xfffcf1}))
matchBall.add(whiteBall)
{
 const verts=new T.IcosahedronGeometry(1,0).attributes.position
 const seen=new Set(),panel=new T.CircleGeometry(.047,5),black=new T.MeshBasicMaterial({color:0x14233a})
 for(let i=0;i<verts.count;i++){
  const dir=new V().fromBufferAttribute(verts,i).normalize(),key=dir.toArray().join()
  if(seen.has(key))continue
  seen.add(key)
  const patch=new T.Mesh(panel,black)
  patch.position.copy(dir).multiplyScalar(.1205)
  patch.quaternion.setFromUnitVectors(new V(0,0,1),dir)
  matchBall.add(patch)
 }
}
const boot=new T.Group();C.add(boot)
mesh(boot,0,.12,0,.113,.32,.124,0x21386d)
mesh(boot,0,-.01,-.058,.137,.099,.246,0xf5763e)
mesh(boot,0,-.061,-.058,.14,.018,.25,ivory)
let kickStart=null,bootTime=0
const pitchState=()=>room.joined?room.world?.football:soloPitch.state
function pitchId(){return room.joined?room.id:1}
function onPitch(){return !flying&&Football.inside([level,p.x,p.y,p.z])}
function pitchAction(i,power=0){
 if(room.joined)return command('football',i,power)
 soloPitch.players.set(1,[level,p.x,p.y,p.z,yaw])
 soloPitch.action(1,['join','cpu','exit','kick','tackle'][i],power)
}
function pitchKey(code){
 if(!onPitch()||!['KeyE','KeyH','KeyN'].includes(code))return false
 const f=pitchState()
 if(code==='KeyN'){kickStart=null;pitchAction(2)}
 else if(f?.winner)say('先按 N 结束本局')
 else if(!f)say('请刷新联机页面')
 else if(f.bot)say('人机对战进行中')
 else if(code==='KeyH'&&Object.keys(f?.teams||{}).some(id=>+id!==pitchId()))say('同学正在踢球，按 E 加入比赛')
 else if(f.lock)say('请等中圈重新开球')
 else pitchAction(code==='KeyH'?1:0)
 return true
}
function pitchDown(){
 const f=pitchState(),id=pitchId()
 if(!onPitch()||!f?.teams[id])return false
 if(!f.lock&&!f.winner&&!(f.cool[id]>0)){
  if(f.owner===id)kickStart=performance.now()
  else if(f.owner&&f.teams[id]!==f.teams[f.owner]){pitchAction(4);bootTime=.37}
 }
 return true
}
function pitchPower(){return Math.min(1,(performance.now()-kickStart)/940)}
function pitchUp(){
 if(kickStart===null)return false
 const power=pitchPower();kickStart=null
 if(running&&onPitch()&&pitchState()?.owner===pitchId()){
  pitchAction(3,power);bootTime=.37
 }
 return true
}
function kickPose(m,f){
 if(f.kick===m.id&&f.cool[m.id]>.35)m.limbs[2].rotation.x=1.42*Math.sin((.72-f.cool[m.id])*Math.PI/.37)
}
function footballFrame(dt,t){
 const here=onPitch(),id=pitchId()
 if(!room.joined){
  if(!here){if(soloPitch.state.teams[1])soloPitch.leave(1)}
  else{
   soloPitch.players.set(1,[level,p.x,p.y,p.z,yaw])
   soloPitch.tick(dt)
  }
 }
 const f=pitchState(),b=footballBot
 matchBall.visible=!!f&&level===1
 b.g.visible=!!f?.bot&&level===1
 bootTime=Math.max(0,bootTime-dt);boot.visible=false
 if(!f)return
 if(b.g.visible){
  const a=f.bot
  const [bx,bz]=Football.world(a[1],a[3]);b.to.set(bx,0,bz)
  const moving=b.g.position.distanceToSquared(b.to)>.002
  b.g.position.lerp(b.to,b.g.position.distanceTo(b.to)>4?1:1-Math.exp(-20*dt))
  b.tag.quaternion.copy(C.quaternion);b.body.rotation.y=a[4]+Math.PI/2
  b.limbs.forEach((limb,i)=>limb.rotation.x=moving&&!f.lock?.62*Math.sin(t*11)*[1,-1,-1,1][i]:0)
  kickPose(b,f)
 }
 const [fx,fz]=Football.world(f.q[0],f.q[2])
 if(matchBall.visible){
  const q=new V(fx,f.q[1],fz)
  if(f.owner===id&&here&&!f.lock){
   const reach=1.16+.1*Math.sin(t*10)
   q.set(p.x-Math.sin(yaw)*reach,.12,p.z-Math.cos(yaw)*reach)
   q.x=T.MathUtils.clamp(q.x,Football.center.x-13.86,Football.center.x+13.86)
   q.z=T.MathUtils.clamp(q.z,Football.center.z-pitchEnd+.14,Football.center.z+pitchEnd-.14)
  }
  const dist=matchBall.position.distanceTo(q)
  const old=matchBall.position.clone()
  matchBall.position.lerp(q,dist>4||f.owner===id?1:1-Math.exp(-30*dt))
  matchBall.rotation.z-=(matchBall.position.x-old.x)/.12
  matchBall.rotation.x+=(matchBall.position.z-old.z)/.12
 }
 if(!here||f.owner!==id||f.lock)kickStart=null
 if(!here)return
 const team=f.teams[id]
 $('courtUI').hidden=false;$('meter').hidden=kickStart===null
 $('total').textContent='足球　蓝 '+f.score[0]+' : '+f.score[1]+' 橙　先到 3 球'
 if(!team){
  $('action').textContent=f.bot?'人机赛进行中 · 观战':'E 加入自由赛 · H 挑战阿锋'
  return
 }
 hand.visible=false
 if(bootTime){
  const u=1-bootTime/.37,k=Math.sin(Math.PI*u)
  boot.visible=true;boot.position.set(.23-.135*k,-.76+.35*k,-.44-.52*k)
  boot.rotation.x=1.21*k;boot.rotation.z=-.22*k
 }
 if(kickStart!==null){$('sweet').hidden=true;$('power').style.width=pitchPower()*100+'%';$('power').style.background='#7deac7'}
 const dx=fx-p.x,dz=fz-p.z
 const target=f.owner===id?[Football.center.x-p.x,Football.center.z-team*pitchEnd-p.z]:[dx,dz]
 const angle=Math.atan2(-target[0],-target[1])-yaw
 const arrow=['↑','↖','←','↙','↓','↘','→','↗'][((Math.round(angle*4/Math.PI)%8)+8)%8]
 const hint=f.owner===id?'攻'+(team>0?'橙':'蓝')+'门 '+arrow+' · 左键短传 / 蓄力射门':
  '足球 '+arrow+' '+Math.round(Math.hypot(dx,dz))+' 米 · '+(!f.owner?'靠近带球':f.teams[f.owner]===team?'接应队友':f.cool[id]>0?'收脚中':'靠近左键抢断')
 $('action').textContent=(f.winner?(f.winner===1?'蓝':'橙')+'方获胜':f.lock?'进球！即将中圈开球':hint)+' · N 退出'
}
