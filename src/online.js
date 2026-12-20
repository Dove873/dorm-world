function roomPanel(open){
 $('choices').hidden=open
 $('lobby').hidden=!open
 $('roomStatus').textContent=''
 $('intro').textContent=open?'邀请同学一起探索校园，最多 4 人。篮球、足球、网球、门和电梯实时同步。':instructions
}
function roomCount(){
 const text=room.code+'　·　'+(1+room.peers.size-Number(room.peers.has(5)))+'/4 人'
 $('roomHud').textContent='联机　'+text+'　 Esc 邀请'
 $('roomStatus').textContent='房间 '+text
}
function removeMate(id){
 const m=room.peers.get(id)
 if(!m)return
 S.remove(m.g)
 m.g.traverse(o=>{if(o.material){o.material.map?.dispose();o.material.dispose();if(o.geometry!==geo)o.geometry.dispose()}})
 room.peers.delete(id)
}
function leaveRoom(){
 casts.slice().forEach(clearCast)
 const ws=room.ws
 if(room.joined){
  roundMove=null;stopTrick();applyLights(room.previousNight);room.releasing=false;extraBall.visible=false;dunk=null;chargeStart=null
  balls.forEach(putBack);leaveTennis();points=0;follow=0
  cars.forEach(c=>{c.phase='idle';c.at=Math.round(c.at);c.opening=0})
  room.joined=false;setFloor(level)
 }
 room.world=null;room.ws=null;room.id=0;room.joined=false
 ws?.close()
 for(const id of room.peers.keys())removeMate(id)
 $('roomHud').hidden=$('invite').hidden=$('roomReady').hidden=true
 $('roomForm').hidden=false
 $('makeRoom').disabled=$('joinRoom').disabled=false
 $('multi').hidden=started
 $('home').textContent='返回主菜单'
}
function addMate({id,name,state}){
 if(room.peers.has(id))removeMate(id)
 const g=new T.Group(),body=new T.Group(),limbs=[]
 S.add(g);g.add(body)
 const shirt=[0,0x297cba,0xe46e39,0x23a877,0xb071e0,0xff9845,0xf05b35][id]
 const box=(x,y,z,w,h,d,color)=>mesh(body,x,y,z,w,h,d,color)
 box(0,.942,0,.385,.55,.24,shirt)
 box(0,1.436,0,.385,.398,.365,skinTone)
 box(0,1.632,0,.398,.102,.38,0x342941)
 box(0,1.525,.16,.397,.18,.09,0x342941)
 for(let side of [-1,1]){
  box(side*.085,1.448,-.185,.038,.038,.012,ink)
  for(let arm of [false,true]){
   const part=new T.Group();body.add(part);limbs.push(part)
   part.position.set(side*(arm?.267:.105),arm?1.19:.68,0)
   mesh(part,0,-.21,0,.139,.427,.173,arm?shirt:0x283759)
   mesh(part,0,arm?-.487:-.515,0,.14,arm?.15:.24,.175,arm?skinTone:0x394975)
   if(!arm)mesh(part,0,-.622,-.04,.155,.11,.246,ivory)
  }
 }
 const tag=sign(name,0,1.92,0,1.1,.22,0,'#173449','#bbffeb',g)
 const racket=makeRacket(),lime=limeBall()
 racket.rotation.x=-2.32;racket.position.y=-.51;limbs[3].add(racket)
 lime.position.y=-.61;limbs[1].add(lime);lime.visible=racket.visible=false
 const rig=new T.Group();g.add(rig);rig.visible=false
 const joints=Array.from({length:9},()=>new V())
 const links=[]
 for(const side of [-1,1]){
  for(const [w,c] of [[.127,shirt],[.093,skinTone],[.077,skinTone],[.054,0xffcc99]])links.push(mesh(rig,0,0,0,w,1,w,c))
 }
 const mate={rig,joints,links,id,racket,lime,g,body,limbs,tag,state:null,to:new V(),name,action:-1}
 g.visible=false
 if(id===6)return mate
 room.peers.set(id,mate)
 if(state)setMate(id,state)
}
function setMate(id,state){
 const m=room.peers.get(id)
 if(!m)return
 m.to.set(state[1],state[2],state[3])
 if(!m.state||m.state[0]!==state[0]||m.g.position.distanceTo(m.to)>3)m.g.position.copy(m.to)
 m.state=state; m.sampleTime=performance.now()
 const suffix=['',' · 运球',' · 挂筐',' · 网球',' · 暂停',' · 蓄力',' · 出手',' · 左手飞扣',' · 右手飞扣',' · 转身',' · 胯下',' · 游泳',' · 飞行',' · 上篮'][state[6]]
 if(m.suffix!==suffix){m.tag.write(m.name+suffix);m.suffix=suffix}
}
function sendPose(){
 if(!room.local&&(!room.joined||room.ws?.readyState!==1||room.ws.bufferedAmount>4096))return
 // Keep the avatar facing the rim while the local camera moves independently.
 const heading=freeHang()?(dunk.h.s===1?Math.PI:0):yaw+spinAngle()
 const action=flying?12:!running?4:swimmer.active?11:dunk?(dunk.hand?(dunk.hand===1?8:7):2):layup?13:trick?(trick.spin?9:10):carried?chargeStart!==null?5:1:tennis.bat?3:follow?6:0
 const phase=swimmer.active?swimmer.phase:dunk?Math.min(1,dunk.time/dunk.duration):trick?(trick.u*.998+(trick.from>0?1:0))/2:
  layup?(layup.u*.998+(layup.side>0?1:0))/2:action===1?(Math.min(.998,dribble)+(dribbleSide>0?1:0))/2:power()
 const pose=[level,p.x,p.y,p.z,heading%(Math.PI*2),playerHeight,action,phase].map(n=>Math.round(n*1000)/1000)
 if(running&&pushing&&myDuel()&&!carried)pose.push(pushing)
 if(room.joined&&running&&onCourt()&&arms.visible&&armSamples.every(Boolean)&&armSamples.length===2){
  if(pose.length===8)pose.push(0)
  const unturn=new T.Quaternion().setFromAxisAngle(new V(0,1,0),-heading)
  // Rotate camera-local joints with the avatar even when the view skips the pivot.
  const armRotation=trick?.spin?new T.Quaternion().setFromEuler(new T.Euler(pitch,heading,0,'YXZ')):C.quaternion
  for(const q of [palmBall.visible?palmBall.position:new V(),...armSamples.flat()]){
   const local=q.clone().applyQuaternion(armRotation).add(C.position).sub(p).applyQuaternion(unturn)
   pose.push(...local.toArray().map(n=>Math.round(n*1000)))
  }
 }
 const str=JSON.stringify(pose)
 if(room.local)return room.local.pose(1,JSON.parse(str))
 if(str!==room.last){room.ws.send(str);room.last=str}
}
function onlineFrame(dt,t){
 if(!room.joined&&!room.local)return
 if(t>=room.next){room.next=t+(arms.visible&&onCourt()?.05:.085);sendPose()}
 for(const m of room.peers.values()){
  const {g,body,tag,state,to}=m
  g.visible=!!state&&state[0]===level
  if(!g.visible)continue
  const moving=g.position.distanceToSquared(to)>.002
  g.position.lerp(to,1-Math.exp(-16*dt))
  const turn=state[4]-body.rotation.y
  body.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(state[6]===9?1-Math.exp(-26*dt):1);body.scale.y=state[5]/1.52
  tag.visible=chargeStart===null&&!follow
  tag.position.y=1.92*body.scale.y;tag.quaternion.copy(C.quaternion)
  const swimming=state[6]===11
  body.rotation.order='YXZ'
  body.rotation.x=swimming?-1.21:0
  body.position.y=swimming?.92:0
  if(swimming)tag.position.y=Math.max(1.98,.48-g.position.y)
  animateMate(m,t,moving)
  const active=state.length===36
  m.limbs[1].visible=m.limbs[3].visible=!active
  if(active){
   const k=m.rig.visible?1-Math.exp(-35*dt):1
   m.rig.rotation.y=body.rotation.y
   m.joints.forEach((v,i)=>v.lerp(new V().fromArray(state,9+i*3).multiplyScalar(.001),k))
   for(let i=0;i<2;i++){
    let start=new V((2*i-1)*.245,1.19*body.scale.y,0)
    for(let j=0;j<4;j++){
     const end=m.joints[1+i*4+j]
     bone(m.links[i*4+j],start,end);start=end
    }
   }
  }
  m.rig.visible=active
  if(!active&&m.throwUntil>performance.now())m.limbs[3].rotation.x=1.6*Math.sin(Math.PI*(m.throwUntil-performance.now())/410)
  if(room.world?.football)kickPose(m,room.world.football)
 }
}
function connectRoom(create){
 const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
 const code=create?Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>chars[n%32]).join(''):$('roomCode').value.trim().toUpperCase()
 if(!/^[A-Z2-9]{8}$/.test(code)){$('roomStatus').textContent='请输入 8 位房间码';return}
 const name=$('roomName').value.trim()||'同学'
 leaveRoom()
 room.last='';room.next=0;room.code=code
 $('makeRoom').disabled=$('joinRoom').disabled=true
 $('roomStatus').textContent='正在连接房间…'
 const ws=new WebSocket('wss://dorm-world-dove873.pages.dev/rooms/'+code+'?v=2&new='+(create?1:0)+'&name='+encodeURIComponent(name))
 room.ws=ws
 const timer=setTimeout(()=>{if(ws===room.ws&&!room.id)ws.close()},15000)
 ws.onmessage=e=>{
  if(ws!==room.ws)return
  const msg=JSON.parse(e.data)
  if(msg.type==='gem')return receiveGem(msg)
  if(msg.type==='world')return receiveWorld(msg)
  if(msg.type==='hello'){
   room.world=msg.data
   clearTimeout(timer);room.id=msg.id
   $('roomCode').value=code
   $('roomForm').hidden=true;$('roomReady').hidden=false
   msg.others.forEach(addMate)
  }else if(msg.type==='move'){setMate(msg.id,msg.state);return}
  else if(msg.type==='enter')addMate(msg.player)
  else if(msg.type==='leave')removeMate(msg.id)
  roomCount()
 }
 ws.onclose=e=>{
  clearTimeout(timer)
  if(ws!==room.ws)return
  const playing=room.joined
  leaveRoom()
  if(playing){say('联机已断开，已切换为单人探索');$('roomHud').hidden=false;$('roomHud').textContent='已断线 · 返回主菜单重新加入'}
  else $('roomStatus').textContent=e.reason||'连接失败，请检查网络后重试'
 }
}
async function copyRoom(){
 const url=new URL(location.protocol==='file:'?'https://dorm-world-dove873.pages.dev/':location.href)
 url.hash='room='+room.code
 try{await navigator.clipboard.writeText(url.href);$('roomStatus').textContent='已复制邀请链接 · '+room.code;$('invite').textContent='已复制 · '+room.code}
 catch{prompt('复制邀请链接',url.href)}
}
$('copyRoom').onclick=$('invite').onclick=copyRoom
$('multi').onclick=()=>roomPanel(true)
$('makeRoom').onclick=()=>connectRoom(true)
$('joinRoom').onclick=()=>connectRoom(false)
$('backRoom').onclick=()=>{leaveRoom();roomPanel(false)}
$('enterRoom').onclick=()=>{
 if(!room.id)return
 roomPanel(false);launch(true)
 room.previousNight=night;room.joined=true
 $('roomHud').hidden=false;$('home').textContent='离开房间'
 setFloor(1);p.set(-16+(room.id%2?.81:-.81),0,room.id>2?-2.35:-.48)
 yaw=0;pitch=0;receiveWorld({data:room.world});sendPose();roomCount()
 say('已进入 T3 大厅 · 按 Esc 可复制邀请链接')
}
$('home').onclick=()=>{leaveRoom();front()}
if(/^#room=[A-Z2-9]{8}$/.test(location.hash)){
 $('roomCode').value=location.hash.slice(6);roomPanel(true)
}
window.addEventListener('pagehide',leaveRoom)
