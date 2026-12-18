const hoops=[]
for(const x of [20.5,37.5])for(const z of [-11,-43])for(const s of [-1,1])
 hoops.push({x,z:z+12.425*s,s,home:[x,.12,z+s*7.5]})
function advance(q,v,h){
 for(let i=0;i<3;i++)q[i]+=v[i]*h
 q[1]-=4.905*h*h;v[1]-=9.81*h
}
function simulateBasket(b,h){
  const {q,v}=b,before=q[1]
  advance(q,v,h)
  if(q[1]<.12){
   q[1]=.12;v[1]=Math.abs(v[1])*.63
   if(v[1]<.42)v[1]=0
   v[0]*=.8;v[2]*=.8;b.live=false
   if(Math.hypot(...v)<.1)v.fill(0)
  }
  if(q[0]<12.16||q[0]>45.84||q[2]<-58.84||q[2]>4.84){return -1}
  if(q[1]<2.52||q[1]>4.2)return
  for(const hoop of hoops){
   const dx=q[0]-hoop.x,dz=q[2]-hoop.z,r=Math.hypot(dx,dz)
   if(r>1.3)continue
   const board=dz-hoop.s*.375
   if(Math.abs(dx)<1.03&&q[1]>=2.50&&q[1]<=3.82&&Math.abs(board)<.16&&board*v[2]<0){
    q[2]+=Math.sign(board)*.16-board;v[2]*=-.7
   }
   if(b.live&&before>2.75&&q[1]<=2.75&&r<.105){
    const u=Math.abs(b.from[0]-hoop.x),add=u>6.6||Math.hypot(u,b.from[2]-hoop.z)>6.75?3:2
    b.live=false;return add
   }
   const dy=q[1]-2.75,len=Math.hypot(r-.23,dy)
   if(r>.001&&len<.144&&len>0){
    const n=[dx*(1-.23/r)/len,dy/len,dz*(1-.23/r)/len]
    const dot=n.reduce((sum,a,j)=>sum+a*v[j],0)
    n.forEach((a,j)=>{v[j]-=1.63*Math.min(0,dot)*a;q[j]+=(.144-len)*a})
   }
  }
 }

if(typeof module!=="undefined")module.exports={hoops,advance,simulateBasket}
