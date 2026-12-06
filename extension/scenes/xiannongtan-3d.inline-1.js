(()=>{'use strict';
const data=[{name:'先农坛',subtitle:'太岁殿与拜殿 · 农耕文化',z:0,icon:'🌾',info:'先农坛位于北京中轴线西侧，与天坛相对，是明清皇家祭祀先农、举行亲耕礼的重要场所。太岁殿是坛内重要建筑，体现传统礼制建筑的庄重秩序。亲耕礼表达了对农业生产的重视。本场景为艺术化建筑示意，并非精确测绘复原。',question:'先农坛的亲耕礼体现了对什么的重视？',options:['农业生产','海上贸易','天文观测'],answer:0}];
let visited=new Set();try{visited=new Set(JSON.parse(localStorage.getItem('zhouji-xiannong-cityTower-progress')||'[]'))}catch(e){};
const canvas=document.getElementById('world'),ctx=canvas.getContext('2d');let W=0,H=0,dpr=1;function resize(){dpr=Math.min(devicePixelRatio||1,1.5);W=innerWidth;H=innerHeight;canvas.width=Math.floor(W*dpr);canvas.height=Math.floor(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}resize();addEventListener('resize',resize);
let pos={x:0,z:-65},yaw=Math.PI,tilt=.04,zoom=.68,keys={},jx=0,jy=0,modalOpen=false,near=0,active=0;const mapItems=document.getElementById('mapItems');function updateMap(){mapItems.innerHTML='';data.forEach((d,i)=>{let b=document.createElement('button');b.textContent=d.name;b.className=(active===i?'active ':'')+(visited.has(i)?'visited':'');b.onclick=()=>{pos.x=0;pos.z=d.z-65;yaw=Math.PI;tilt=.04;zoom=.68;active=i;updateMap()};mapItems.appendChild(b)});document.getElementById('progress').textContent='已探索 '+visited.size+' / 1 · 当前：'+data[active].name}
function project(x,y,z){let dx=x-pos.x,dz=z-pos.z;let xx=dx*Math.cos(yaw)+dz*Math.sin(yaw),depth=dx*Math.sin(yaw)-dz*Math.cos(yaw);if(depth<1)return null;let f=Math.min(W*1.35,H*1.1)*zoom,s=f/depth;return {x:W/2+xx*s,y:H*.48-Math.tan(tilt)*f+(7.2-y)*s,s,depth}}
function poly(points,color,stroke){const dep=p=>(p[0]-pos.x)*Math.sin(yaw)-(p[2]-pos.z)*Math.cos(yaw);let clipped=[];for(let i=0;i<points.length;i++){let a=points[i],b=points[(i+1)%points.length],da=dep(a),db=dep(b);if(da>=1.01)clipped.push(a);if((da>=1.01)!==(db>=1.01)){let t=(1.01-da)/(db-da);clipped.push(a.map((v,j)=>v+(b[j]-v)*t));}}if(clipped.length<3)return;let p=clipped.map(a=>project(...a));if(p.some(v=>!v))return;ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.closePath();ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke()}}
let shapes=[];
function queueFace(pts,c,stroke){
 const depth=pts.reduce((a,p)=>a+(p[0]-pos.x)*Math.sin(yaw)-(p[2]-pos.z)*Math.cos(yaw),0)/pts.length;
 shapes.push({depth,draw:()=>poly(pts,c,stroke)});
}
function wallPanels(pts,c,stroke){
 const a=pts[0],b=pts[1],d=pts[3],e=pts[2];
 const len=Math.hypot(b[0]-a[0],b[2]-a[2]);
 const n=Math.max(1,Math.ceil(len/.55));
 const mix=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);
 for(let i=0;i<n;i++){let t=i/n,u=(i+1)/n;queueFace([mix(a,b,t),mix(a,b,u),mix(d,e,u),mix(d,e,t)],c,n===1?stroke:null);}
}
function cube(x,y,z,w,h,d,front='#b34d3e',side='#82382f',top='#d6b27b'){
 let a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2;
 const faces=[{visible:pos.z<c,pts:[[a,y,c],[b,y,c],[b,y+h,c],[a,y+h,c]],col:front},{visible:pos.z>e,pts:[[a,y,e],[b,y,e],[b,y+h,e],[a,y+h,e]],col:front},{visible:pos.x<a,pts:[[a,y,c],[a,y,e],[a,y+h,e],[a,y+h,c]],col:side},{visible:pos.x>b,pts:[[b,y,c],[b,y,e],[b,y+h,e],[b,y+h,c]],col:side}];
 for(const f of faces)if(f.visible)wallPanels(f.pts,f.col,'#4b332b33');
 if(7.2>y+h)queueFace([[a,y+h,c],[b,y+h,c],[b,y+h,e],[a,y+h,e]],top,'#4b332b33');
 else if(7.2<y)queueFace([[a,y,c],[b,y,c],[b,y,e],[a,y,e]],side,'#4b332b33');
}

function roof(x,y,z,w,d){cube(x,y,z,w+3,1.5,d+4,'#47565a','#344349','#657577');cube(x,y+1.5,z,w-1,.65,d-1,'#d1a253','#b17b32','#e7c47d')}
function label(d,y){let p=project(0,y,d.z);if(p&&p.depth>0&&p.depth<150)shapes.push({depth:p.depth-.1,draw:()=>{let fs=Math.max(12,Math.min(20,400/p.depth));ctx.font='bold '+fs+'px system-ui';ctx.textAlign='center';let tw=ctx.measureText(d.name).width;ctx.fillStyle='#fff5e8e8';ctx.fillRect(p.x-tw/2-10,p.y-fs-9,tw+20,fs+15);ctx.fillStyle='#73392e';ctx.fillText(d.name,p.x,p.y-5);ctx.textAlign='left'}})}
function pillarRow(z,y,width,count,depth=6){for(let j=0;j<count;j++){let x=-width/2+j*width/(count-1);for(let dz of [-depth,depth]){cube(x,y,z+dz,.85,4,.85,'#ad4435','#812e29','#d3684d');cube(x,y+3.85,z+dz,1.6,.55,1.6,'#41766f','#2f5754','#d2a658')}}}
function eaves(z,y,w,d){cube(0,y,z,w+4,.65,d+4,'#375e60','#29474c','#567879');cube(0,y+.65,z,w+1,.42,d+1,'#d5a24a','#a87b35','#efc776');for(let x=-w/2;x<=w/2;x+=2.5)for(let dz of [-d/2,d/2])cube(x,y-.4,z+dz,1.1,.65,1.2,'#38776d','#28564e','#cda453')}
function gateArch(z,frontZ,wide=6){cube(0,.15,frontZ,wide,4.2,.5,'#282b2b','#282b2b','#282b2b');cube(0,4.1,frontZ,wide-.9,.9,.5,'#282b2b','#282b2b','#282b2b');cube(0,4.9,frontZ,wide-2,.65,.5,'#282b2b','#282b2b','#282b2b');cube(0,5.5,frontZ,wide-3.5,.55,.5,'#282b2b','#282b2b','#282b2b')}
function face3(pts,c,stroke){if(pts.length===4&&Math.abs(pts[0][1]-pts[1][1])<1e-7&&Math.abs(pts[2][1]-pts[3][1])<1e-7&&Math.abs(pts[0][0]-pts[3][0])+Math.abs(pts[0][2]-pts[3][2])<1e-7&&Math.abs(pts[1][0]-pts[2][0])+Math.abs(pts[1][2]-pts[2][2])<1e-7){wallPanels(pts,c,stroke);}else queueFace(pts,c,stroke);}
function middleSkirt(z,y,w,d){
 const a=w/2,b=d/2, n=32,m=7;
 function pt(t,u,side){let A=a-3.9*t,B=b-4.8*t,Y=y+1.55*(.45*t+.55*t*t)+.72*Math.pow(Math.abs(u),8)*(1-t)**2;return side===0?[u*A,Y,z+B]:side===1?[A,Y,z-u*B]:side===2?[-u*A,Y,z-B]:[-A,Y,z+u*B]}
 for(let side=0;side<4;side++)for(let j=0;j<n;j++){let u=-1+2*j/n,v=u+2/n;for(let k=0;k<m;k++){let t=k/m,q=(k+1)/m;face3([pt(t,u,side),pt(t,v,side),pt(q,v,side),pt(q,u,side)],j%2?'#62685e':'#85867a','#40483e');}let A=pt(0,u,side),B=pt(0,v,side),C=[A[0],A[1]-.65,A[2]],D=[B[0],B[1]-.65,B[2]];face3([A,B,D,C],'#41695b','#50534a');face3([C,D,[B[0]*.84,y-.65,z+(B[2]-z)*.84],[A[0]*.84,y-.65,z+(A[2]-z)*.84]],'#514b40','#625b4c');}
 for(let sx of [-1,1])for(let sz of [-1,1]){let x=sx*a,zz=z+sz*b;face3([[x-sx*.75,y+.5,zz],[x,y+.72,zz],[x+sx*.48,y+1.15,zz+sz*.25],[x+sx*.22,y+.57,zz]],'#62685b','#354139');}
}

function upperHipGable(z,y,w,d){
 const A=w/2,B=d/2,R=A*.76,peak=w*.145,N=64,M=12;
 function point(u,t,sign){return [u*(A+(R-A)*t),y+peak*(.38*t+.62*t*t)+.85*Math.pow(Math.abs(u),10)*(1-t)**2,z+sign*B*(1-t)];}
 function strip(p,q,lo,hi,c){queueFace([[p[0],p[1]-lo,p[2]],[q[0],q[1]-lo,q[2]],[q[0],q[1]-hi,q[2]],[p[0],p[1]-hi,p[2]]],c,'#263d35');}
 function edge(p,q){strip(p,q,0,.22,'#487b50');strip(p,q,.22,.48,'#305e43');strip(p,q,.48,.58,'#c9a15b');strip(p,q,.58,.87,'#394f4b');}
 function tile(j,k,n){return k<2||j<2||j>=n-2?(j%2?'#46764d':'#638a59'):(j%2?'#343c3b':'#4c5350');}
 for(let sign of [-1,1])for(let j=0;j<N;j++){
 let u=-1+2*j/N,v=u+2/N;
 for(let k=0;k<M;k++){let t=k/M,q=(k+1)/M;queueFace([point(u,t,sign),point(v,t,sign),point(v,q,sign),point(u,q,sign)],tile(j,k,N),'#293b3633');}
 let p=point(u,0,sign),q=point(v,0,sign);edge(p,q);
 let x=(p[0]+q[0])/2,yy=(p[1]+q[1])/2;cube(x,yy-.27,z+sign*(B+.06),.34,.24,.19,'#648b58','#365b40','#83a66c');
 }
 for(let side of [-1,1]){
 function end(u,t){return [side*(A+(R-A)*t),y+peak*(.38*t+.62*t*t)+.85*Math.pow(Math.abs(u),10)*(1-t)**2,z+u*B*(1-t)];}
 for(let j=0;j<28;j++){let u=-1+j/14,v=u+1/14;for(let k=0;k<6;k++){let t=k/12,q=(k+1)/12;queueFace([end(u,t),end(v,t),end(v,q),end(u,q)],tile(j,k,28),'#293b3633');}edge(end(u,0),end(v,0));}
 let p=end(-1,.5),q=end(1,.5);queueFace([p,q,[side*R,y+peak,z]],'#41665a','#28493e');
 for(let sign of [-1,1])for(let k=0;k<12;k++){let p=point(side,k/12,sign),q=point(side,(k+1)/12,sign);queueFace([p,q,[q[0],q[1]+.23,q[2]],[p[0],p[1]+.23,p[2]]],'#527f4c','#2e503a');}
 }
 cube(0,y+peak-.08,z,2*R+.5,.48,.65,'#426d49','#284d36','#71916b');
 for(let side of [-1,1]){let x=side*R;cube(x,y+peak,z,.75,.75,.65,'#426e4b');queueFace([[x-side*.5,y+peak+.3,z],[x+side*.65,y+peak+.3,z],[x+side*.85,y+peak+1.35,z],[x,y+peak+.95,z]],'#5c8954','#234b40');}
}
function hallX(z,w,d,h,bays=7){
 cube(0,0,z,w+5,.65,d+5,'#a6a29a','#8b8980','#d4cfc3');
 cube(0,.65,z,w+3,.55,d+3,'#b9b3a5','#999589','#ddd7c9');
 for(let side of [-1,1])for(let k=0;k<5;k++)cube(0,k*.23,z+side*(d/2+3.1-k*.48),9,.23,.65,'#bcb7aa','#a39d91','#ded8cb');
 cube(0,1.2,z,w-2,h,d-2,'#a74736','#82352d','#c36b50');
 let span=(w-2)/bays;
 for(let side of [-1,1]){let zz=z+side*(d/2-.70);for(let j=0;j<=bays;j++){let x=-w/2+1+j*span;cube(x,1.2,z+side*d/2,.85,h,.85,'#b34d3b','#84382c','#d37858');cube(x,1.2,z+side*d/2,1.2,.35,1.2,'#aaa69b','#8f8c82','#d3cfc1');cube(x,h+.85,z+side*d/2,1.1,.35,1.1,'#c49c54','#8f713b','#e5c17b');if(j<bays){let xx=x+span/2;cube(xx,1.65,zz,span-.85,h-1.1,.24,'#79382e','#683128','#b56a48');for(let k=-3;k<=3;k++)cube(xx+k*(span-1.1)/7,3.2,zz+side*.22,.09,h-2.6,.09,'#c39859','#a47743','#e4c17c');for(let k=0;k<5;k++)cube(xx,3.2+k*(h-2.8)/5,zz+side*.27,span-1.0,.09,.09,'#c39859','#a47743','#e4c17c');cube(xx,1.9,zz+side*.2,span-1.1,.13,.12,'#c39859');}}}
 for(let side of [-1,1])for(let j=0;j<4;j++){let zz=z-d/2+1+j*(d-2)/3;cube(side*w/2,1.2,zz,.75,h,.75,'#b34d3b','#84382c','#d37858');cube(side*w/2,1.2,zz,1.05,.35,1.05,'#aaa69b','#8f8c82','#d3cfc1');}
 cube(0,h+1.2,z,w+1,.48,d+1,'#2e655d','#254c47','#56877a');cube(0,h+1.68,z,w+2,.22,d+2,'#d0a45b','#a77c3c','#e9c67b');
 for(let side of [-1,1])for(let x=-w/2+1;x<w/2;x+=1.55){cube(x,h+.65,z+side*d/2,.65,.35,1.1,'#c9a052','#9f753a','#e5c37c');cube(x,h+1,z+side*d/2,1.15,.32,1.5,'#35766b','#28554d','#caa15b');cube(x,h+1.32,z+side*d/2,.85,.28,1.9,'#d0aa5c','#9f753a','#e5c37c');cube(x,h+1.6,z+side*d/2,1.35,.23,2.1,'#315c68','#254b55','#d6ad65');}
 for(let side of [-1,1])for(let zz=z-d/2+1;zz<z+d/2;zz+=1.55){cube(side*w/2,h+.9,zz,1.5,.35,.85,'#c9a052','#9f753a','#e5c37c');cube(side*w/2,h+1.3,zz,1.9,.35,1.15,'#35766b','#28554d','#caa15b');}
 upperHipGable(z,h+2.65,w+5,d+5);
}
function xiannong(z){hallX(z+15,36,17,7);hallX(z-10,27,12,5.5,5);for(let side of [-1,1]){cube(side*25,0,z+4,1,3.2,45,'#a44938','#84382d','#b66a4c');cube(side*25,3.2,z+4,1.6,.45,45.5,'#626960','#424c45','#8a9081');}}
function tree(x,z){cube(x,0,z,1.4,5,1.4,'#765541','#614434','#82644c');cube(x,4,z,7,7,7,'#608369','#45684d','#85a47b')}
function render(){let f=Math.min(W*1.35,H*1.1)*zoom,horizon=H*.48-Math.tan(tilt)*f;let sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#9ec6d6');sky.addColorStop(1,'#e5e5d9');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);let hy=Math.max(0,Math.min(H,horizon));if(hy<H){let g=ctx.createLinearGradient(0,hy,0,H);g.addColorStop(0,'#c9c3b5');g.addColorStop(1,'#b6ad9c');ctx.fillStyle=g;ctx.fillRect(0,hy,W,H-hy);}shapes=[];cube(0,-.25,0,23,.3,160,'#bcae8e','#bcae8e','#cfc09f');for(let z=60;z>-65;z-=23){tree(-31,z);tree(31,z)}data.forEach(d=>{xiannong(d.z)});shapes.sort((a,b)=>b.depth-a.depth);shapes.forEach(s=>{s.draw()});ctx.strokeStyle='#fff9';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(W/2-7,H*.48);ctx.lineTo(W/2+7,H*.48);ctx.moveTo(W/2,H*.48-7);ctx.lineTo(W/2,H*.48+7);ctx.stroke();let nearest=1e9,idx=0;data.forEach((d,i)=>{let dist=Math.hypot(pos.x,pos.z-d.z);if(dist<nearest){nearest=dist;idx=i}});near=idx;if(active!==idx){active=idx;updateMap()}document.getElementById('hint').style.display=nearest<46?'block':'none'}
let last=performance.now();function frame(t){let dt=Math.min(.04,(t-last)/1000);last=t;if(!modalOpen){let f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-jy;let s=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+jx;pos.x+=(Math.sin(yaw)*f+Math.cos(yaw)*s)*dt*20;pos.z+=(-Math.cos(yaw)*f+Math.sin(yaw)*s)*dt*20;pos.x=Math.max(-65,Math.min(65,pos.x));pos.z=Math.max(-78,Math.min(65,pos.z))}render();requestAnimationFrame(frame)}requestAnimationFrame(frame);
const joy=document.getElementById('joystick'),stick=document.getElementById('stick');function joyMove(e){let r=joy.getBoundingClientRect(),x=e.clientX-r.left-60,y=e.clientY-r.top-60,l=Math.max(1,Math.hypot(x,y)),k=Math.min(1,39/l);jx=x*k/39;jy=y*k/39;stick.style.transform=`translate(${jx*39}px,${jy*39}px)`}joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);joyMove(e)};joy.onpointermove=e=>{if(e.buttons)joyMove(e)};function joyEnd(){jx=jy=0;stick.style.transform=''}joy.onpointerup=joyEnd;joy.onpointercancel=joyEnd;
let dragging=false,oldX=0,oldY=0;const touches=new Map();let pinchDist=0;
canvas.onpointerdown=e=>{e.preventDefault();touches.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);if(touches.size===1){dragging=true;oldX=e.clientX;oldY=e.clientY}else{dragging=false;const a=[...touches.values()];pinchDist=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)}};
canvas.onpointermove=e=>{if(!touches.has(e.pointerId))return;e.preventDefault();touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size>=2){const a=[...touches.values()];const d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(pinchDist>0)zoom=Math.max(.55,Math.min(1.65,zoom*d/pinchDist));pinchDist=d;return}if(dragging){yaw+=(e.clientX-oldX)*.006;tilt=Math.max(-.95,Math.min(.85,tilt+(e.clientY-oldY)*.0045));oldX=e.clientX;oldY=e.clientY}};
function endCameraPointer(e){touches.delete(e.pointerId);dragging=false;pinchDist=0;if(touches.size===1){const p=[...touches.values()][0];oldX=p.x;oldY=p.y;dragging=true}}
canvas.onpointerup=endCameraPointer;canvas.onpointercancel=endCameraPointer;
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.55,Math.min(1.65,zoom*Math.exp(-e.deltaY*.001)))},{passive:false});
document.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false});document.addEventListener('gesturechange',e=>e.preventDefault(),{passive:false});document.addEventListener('gestureend',e=>e.preventDefault(),{passive:false});
document.addEventListener('touchmove',e=>{if(e.touches.length>1)e.preventDefault()},{passive:false});
addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyE')openInfo()});addEventListener('keyup',e=>keys[e.code]=false);
const wrap=document.getElementById('modalWrap'),modal=document.getElementById('modal');function close(){modalOpen=false;wrap.style.display='none';if('speechSynthesis'in window)speechSynthesis.cancel()}function openInfo(){let d=data[near];modalOpen=true;wrap.style.display='flex';modal.innerHTML=`<h2>${d.name}</h2><small>${d.subtitle}</small><div class="art">${d.icon}</div><p>${d.info}</p><button id="speak">🔊 语音讲解</button><button id="quiz">开始文化挑战</button><button class="secondary" id="close">返回探索</button><div id="status"></div>`;document.getElementById('close').onclick=close;document.getElementById('speak').onclick=()=>{if('speechSynthesis'in window){speechSynthesis.cancel();let u=new SpeechSynthesisUtterance(d.info);u.lang='zh-CN';u.rate=.9;speechSynthesis.speak(u)}else document.getElementById('status').textContent='当前浏览器不支持语音，请阅读上方讲解'};document.getElementById('quiz').onclick=()=>{modal.innerHTML=`<h2>${d.name} · 文化挑战</h2><p>${d.question}</p><div id="choices"></div><p id="status"></p><button class="secondary" id="close">返回探索</button>`;document.getElementById('close').onclick=close;d.options.forEach((o,j)=>{let b=document.createElement('button');b.className='choice';b.textContent=(j+1)+' · '+o;b.onclick=()=>{if(j===d.answer){visited.add(near);try{localStorage.setItem('zhouji-xiannong-cityTower-progress',JSON.stringify([...visited]))}catch(e){};document.getElementById('status').textContent='答对了！已获得「'+d.name+'」文化印记 🎉';updateMap();if(visited.size===1)document.getElementById('status').textContent+=' 恭喜完成先农坛探索！'}else document.getElementById('status').textContent='再试一次，仔细回想建筑讲解。'};document.getElementById('choices').appendChild(b)})}};
document.getElementById('lookDown').onclick=()=>{tilt=Math.min(.75,tilt+.16)};document.getElementById('lookReset').onclick=()=>{tilt=.25;zoom=1};document.getElementById('wide').onclick=()=>{zoom=zoom===1?.72:1;document.getElementById('wide').textContent=zoom===1?'广角视野':'恢复视野'};document.getElementById('interact').onclick=openInfo;wrap.addEventListener('click',e=>{if(e.target===wrap)close()});updateMap();
})();
