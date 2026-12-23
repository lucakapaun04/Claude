// Drawing library: ink shapes, IK rig, two original characters, effects, stage.
const W=1920,H=1080; const cv=document.getElementById('c'); cv.width=W; cv.height=H; let g=cv.getContext('2d');
const R=(s)=>{const x=Math.sin(s*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), D=Math.PI/180;
const E={lin:t=>t,in:t=>t*t*t,out:t=>1-(1-t)**3,io:t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2,hold:t=>0,snap:t=>1-(1-t)**5,back:t=>1+2.7*(t-1)**3+1.7*(t-1)**2};
const seg=(f,a,b,e='lin')=>E[e](clamp((f-a)/(b-a)));
let MODE='n'; // n | w (black on white) | k (white on black)
let BOIL=0;
const ACC='#ff5a1f';
const C=(c,role)=>MODE==='n'?c:(role==='acc'?ACC:role==='bg'?(MODE==='w'?'#f6f1e6':'#0b0a10'):role==='hi'?(MODE==='w'?'#f6f1e6':'#0b0a10'):(MODE==='w'?'#0b0a10':'#f6f1e6'));
const INK=()=>MODE==='n'?'#14111c':(MODE==='w'?'#0b0a10':'#f6f1e6');
function jig(p,i,a=.9){return [p[0]+(R(i*3.1+BOIL*17.3)-.5)*2*a,p[1]+(R(i*5.7+BOIL*11.9)-.5)*2*a]}
function trace(pts,smooth=true,close=true){g.beginPath();const n=pts.length;
  if(!smooth){pts.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));if(close)g.closePath();return}
  if(close){let a=pts[n-1],b=pts[0];g.moveTo((a[0]+b[0])/2,(a[1]+b[1])/2);for(let i=0;i<n;i++){const p=pts[i],q=pts[(i+1)%n];g.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2)}g.closePath()}
  else{g.moveTo(...pts[0]);for(let i=1;i<n-1;i++){const p=pts[i],q=pts[i+1];g.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2)}g.lineTo(...pts[n-1])}}
function shape(pts,fill,o={}){const {lw=3.4,smooth=true,shade=null,role,b=.9}=o;const q=pts.map((p,i)=>jig(p,i+(o.s||0),b));
  g.lineJoin='round';
  if(lw){g.save();g.translate(lw*.3,lw*.45);trace(q,smooth);g.strokeStyle=INK();g.lineWidth=lw;g.stroke();g.restore();trace(q,smooth);g.strokeStyle=INK();g.lineWidth=lw;g.stroke()}
  trace(q,smooth);g.fillStyle=C(fill,role);g.fill();
  if(shade&&MODE==='n'){g.save();trace(q,smooth);g.clip();shade.forEach(([poly,c])=>{trace(poly,smooth);g.fillStyle=c;g.fill()});g.restore()}}
function line(pts,w=3,c,o={}){const q=pts.map((p,i)=>jig(p,i+50,.7));g.lineCap='round';g.lineJoin='round';trace(q,o.smooth!==false,false);g.strokeStyle=c?C(c,o.role):INK();g.lineWidth=w;g.stroke()}
// tapered brush stroke
function brush(pts,w,c,role){const n=pts.length,a=[],b=[];for(let i=0;i<n;i++){const p=pts[i],q=pts[Math.min(n-1,i+1)],r=pts[Math.max(0,i-1)];let dx=q[0]-r[0],dy=q[1]-r[1],l=Math.hypot(dx,dy)||1;const k=typeof w==='function'?w(i/(n-1)):w*Math.sin(Math.PI*clamp(i/(n-1),.02,.98));a.push([p[0]-dy/l*k,p[1]+dx/l*k]);b.unshift([p[0]+dy/l*k,p[1]-dx/l*k])}
  trace([...a,...b],true);g.fillStyle=C(c,role);g.fill()}
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
function ik(a,t,l1,l2,bend){let dx=t[0]-a[0],dy=t[1]-a[1],d=Math.hypot(dx,dy)||.001;const m=(l1+l2)*.998;if(d>m){dx*=m/d;dy*=m/d;d=m}const e=[a[0]+dx,a[1]+dy];
  const ca=clamp((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1),an=Math.atan2(dy,dx)+Math.acos(ca)*bend;return [[a[0]+Math.cos(an)*l1,a[1]+Math.sin(an)*l1],e]}
function limb(p0,p1,p2,w,col,sh,o={}){const nm=(a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;return[-dy/l,dx/l]};const n1=nm(p0,p1),n2=nm(p1,p2);let nk=[n1[0]+n2[0],n1[1]+n2[1]];const l=Math.hypot(...nk)||1;nk=[nk[0]/l,nk[1]/l];
  const m1=[lerp(p0[0],p1[0],.45),lerp(p0[1],p1[1],.45)],m2=[lerp(p1[0],p2[0],.4),lerp(p1[1],p2[1],.4)];
  const S=(p,n,k)=>[p[0]+n[0]*k,p[1]+n[1]*k];const wm=(w[0]+w[1])*.54,wn=(w[1]+w[2])*.58;
  const A=[S(p0,n1,w[0]),S(m1,n1,wm),S(p1,nk,w[1]),S(m2,n2,wn),S(p2,n2,w[2])],B=[S(p0,n1,-w[0]),S(m1,n1,-wm),S(p1,nk,-w[1]),S(m2,n2,-wn),S(p2,n2,-w[2])];
  const dbl=a=>[a[0],a[0],...a.slice(1,-1),a[4],a[4]];
  shape([...dbl(A),...dbl(B).reverse()],col,{lw:o.lw,shade:[[[...A,...[p2,p1,p0]],sh]],b:.6,role:o.role})}
// ---------- characters ----------
const CH={
 juno:{U:345,torso:.27,neck:.115,head:.098,th:.235,sh:.235,ua:.15,fa:.15},
 orrin:{U:455,torso:.31,neck:.085,head:.066,th:.24,sh:.24,ua:.175,fa:.17}};
function skel(ch,p){const c=CH[ch],U=c.U;const hip=[0,-p.hy*U],ln=p.ln*D;const sho=[hip[0]+Math.sin(ln)*c.torso*U,hip[1]-Math.cos(ln)*c.torso*U];
  const ha=(p.ln*.45+p.hd)*D;const head=[sho[0]+Math.sin(ha)*c.neck*U+.012*U,sho[1]-Math.cos(ha)*c.neck*U];
  const spread=ch==='orrin'?.075:.045;const sF=[sho[0]-spread*.5*U,sho[1]+.035*U],sB=[sho[0]+spread*U,sho[1]+.03*U];
  const[kF,aF]=ik([hip[0]-.02*U,hip[1]],[p.fF[0]*U,p.fF[1]*U-.03*U],c.th*U,c.sh*U,-1),[kB,aB]=ik([hip[0]+.02*U,hip[1]],[p.fB[0]*U,p.fB[1]*U-.03*U],c.th*U,c.sh*U,-1);
  const[eF,hF]=ik(sF,add(sF,[p.hF[0]*U,p.hF[1]*U]),c.ua*U,c.fa*U,1),[eB,hB]=ik(sB,add(sB,[p.hB[0]*U,p.hB[1]*U]),c.ua*U,c.fa*U,1);
  return{hip,sho,head,sF,sB,kF,aF,kB,aB,eF,hF,eB,hB,U,ha}}
const toW=(p,q)=>{const r=(p.rot||0)*D,c=Math.cos(r),s=Math.sin(r),cy=-p.hy*CH[p.ch].U;const x=q[0],y=q[1]-cy;return[p.x+p.dir*(x*c-y*s),p.y+cy+x*s+y*c]};
function boot(k,a,U,col,dir=1){const dx=a[0]-k[0],dy=a[1]-k[1];let an=Math.atan2(dy,dx)-Math.PI/2;an=clamp(an,-1.3,1.3);const flat=a[1]>-.05*U;if(flat)an=an*.12;const c=Math.cos(an),s=Math.sin(an),T=(x,y)=>[a[0]+(x*c-y*s)*U,a[1]+(x*s+y*c)*U];
  shape([T(-.032,-.05),T(-.04,.01),T(-.036,.03),T(.0,.03),T(.075,.03),T(.09,.018),T(.07,-.004),T(.034,-.016),T(.032,-.05)],col,{lw:3})}
function hand(h,e,U,col,o={}){const an=Math.atan2(h[1]-e[1],h[0]-e[0]),c=Math.cos(an),s=Math.sin(an),z=(o.z||1)*U,T=(x,y)=>[h[0]+(x*c-y*s)*z,h[1]+(x*s+y*c)*z];
  if(o.open){for(const[i,a]of[[0,-.5],[1,-.18],[2,.12],[3,.42]]){const q=[Math.cos(a)*.062,Math.sin(a)*.062];line([T(.01,(i-1.5)*.009),T(...q)],.022*z+3);line([T(.01,(i-1.5)*.009),T(...q)],.022*z-1,col)}
    shape([T(-.015,-.02),T(.02,-.026),T(.032,0),T(.02,.026),T(-.015,.02)],col,{lw:2.4})}
  else{shape([T(-.018,-.022),T(.018,-.03),T(.045,-.022),T(.048,.012),T(.03,.03),T(-.01,.024)],col,{lw:3});line([T(.022,-.012),T(.044,-.01)],2);line([T(.022,.004),T(.045,.006)],2)}}
function figure(p,o={}){const s=skel(p.ch,p),U=s.U;g.save();g.translate(p.x,p.y);g.scale(p.dir,1);g.translate(0,s.hip[1]);g.rotate((p.rot||0)*D);g.translate(0,-s.hip[1]);
  (p.ch==='juno'?drawJuno:drawOrrin)(p,s,U,o);g.restore()}
// cloth lag vector in local space
const lag=(p)=>[clamp(-(p.vx||0)*p.dir*1.7,-150,150),clamp(-(p.vy||0)*1.5,-130,90)];
function drawJuno(p,s,U,o){const Y='#f2b61f',Ys='#c07a1c',Yd='#a8641b',SK='#f0c3a0',SKs='#c98d78',HR='#4b2f63',HRs='#2f1d45',PT='#50689c',PTs='#364a78',BT='#d9503a';
  const L=lag(p),w=Math.sin(BOIL*.9)*5;const T=(o,x,y,a)=>{const c=Math.cos(a),q=Math.sin(a);return[o[0]+(x*c-y*q)*U,o[1]+(x*q+y*c)*U]};const la=p.ln*D;
  // back arm
  limb(s.sB,s.eB,s.hB,[.04*U,.038*U,.042*U],Yd,'#7e4917');hand(s.hB,s.eB,U,SKs,{open:p.open,z:1.05});
  limb([s.hip[0]+.02*U,s.hip[1]],s.kB,s.aB,[.05*U,.036*U,.03*U],PTs,'#26355a');boot(s.kB,s.aB,U,'#9c3529');
  limb([s.hip[0]-.02*U,s.hip[1]],s.kF,s.aF,[.052*U,.038*U,.032*U],PT,PTs);boot(s.kF,s.aF,U,BT);
  // hood hanging behind
  if(!p.hood)shape([T(s.sho,-.02,-.05,la),T(s.sho,-.1,-.06,la),add(T(s.sho,-.15,.02,la),[L[0]*.2,L[1]*.2]),add(T(s.sho,-.12,.1,la),[L[0]*.3,L[1]*.2]),T(s.sho,-.04,.07,la)],Ys,{});
  // raincoat body
  const hem=(x,k)=>add([s.hip[0]+x*U,s.hip[1]+.15*U],[L[0]*k+w*k,L[1]*k*.7]);
  const kx=(s.kF[0]+s.kB[0])/2/U*.35;
  const body=[T(s.sho,.055,-.02,la),T(s.sho,.085,.05,la),T(s.sho,.085,.15,la),[s.hip[0]+.1*U,s.hip[1]],hem(.15+kx,.25),hem(.14+kx,.25),hem(.03+kx,.45),hem(-.12+kx*.5,.8),hem(-.15+kx*.5,.9),[s.hip[0]-.095*U,s.hip[1]],T(s.sho,-.085,.14,la),T(s.sho,-.085,.04,la),T(s.sho,-.05,-.025,la)];
  shape(body,Y,{lw:3.8,shade:[[[T(s.sho,-.02,-.05,la),T(s.sho,.0,.12,la),[s.hip[0]+.01*U,s.hip[1]],hem(.0,.5),hem(-.3,1),[s.hip[0]-.3*U,s.hip[1]],T(s.sho,-.3,0,la)],Ys]]});
  line([T(s.sho,.045,.0,la),T(s.sho,.05,.13,la),[s.hip[0]+.065*U,s.hip[1]],hem(.08+kx,.35)],2.4);
  if(MODE==='n')for(const k of[.05,.12,.19]){const b=T(s.sho,.068,k,la);g.beginPath();g.arc(...b,.009*U,0,7);g.fillStyle='#fff0b8';g.fill();g.lineWidth=1.6;g.strokeStyle=INK();g.stroke()}
  // head
  headJuno(s.head,U*CH.juno.head,s.ha*.8,p,L,Y,Ys);
  // front arm
  limb(s.sF,s.eF,s.hF,[.045*U,.042*U,.047*U],Y,Ys,{lw:3.6});hand(s.hF,s.eF,U,SK,{open:p.open,z:1.1})}
function headJuno(c,r,a,p,L,Y,Ys){const HR='#4b2f63',HRs='#2f1d45',SK='#f0c3a0',SKs='#c98d78';const T=(x,y)=>{const k=Math.cos(a),q=Math.sin(a);return[c[0]+(x*k-y*q)*r,c[1]+(x*q+y*k)*r]};const TL=(x,y,k)=>add(T(x,y),[L[0]*k,L[1]*k]);
  if(!p.hood){ // braid
    const b=[T(-.75,.2),TL(-1.2,.75,.12),TL(-1.35,1.35,.3),TL(-1.3,1.95,.5)];for(let i=1;i<4;i++){const q=b[i],pr=b[i-1],m=[(q[0]+pr[0])/2,(q[1]+pr[1])/2],z=r*(.36-.05*i);shape([[m[0]-z,m[1]-z*.6],[m[0]+z*.2,m[1]-z*1.2],[m[0]+z,m[1]],[m[0]+z*.3,m[1]+z*1.3],[m[0]-z,m[1]+z*.7]],i%2?HR:'#5d3c78',{lw:2.6})}
    const e=TL(-1.3,2.1,.55);shape([[e[0]-r*.12,e[1]-r*.3],[e[0]+r*.2,e[1]-r*.2],TL(-1.2,2.7,.7),[e[0]-r*.2,e[1]]],'#3fd0c9',{lw:2.4});
    shape([T(-.2,-1.12),T(-.85,-.85),T(-1.12,-.1),T(-.95,.6),T(-.4,.8),T(.2,.2),T(.6,-.9)],HRs,{lw:3.4})}
  else shape([T(.35,-1.35),T(-.5,-1.4),T(-1.3,-.7),T(-1.35,.3),T(-1.0,1.05),T(-.1,1.15),T(.55,.95),T(.9,-.2),T(.85,-.95)],Y,{lw:3.6,shade:[[[T(-.4,-1.6),T(-.55,.0),T(-.2,1.3),T(-2,1.3),T(-2,-1.6)],Ys]]});
  shape([T(-.45,-.7),T(.4,-.85),T(.82,-.35),T(.88,.05),T(.98,.24),T(.84,.38),T(.72,.75),T(.35,.95),T(-.2,.7),T(-.5,.2)],SK,{lw:3,shade:[[[T(-.6,-.8),T(.0,-.2),T(.0,.5),T(.45,.75),T(.4,1.2),T(-.8,1)],SKs]]});
  if(MODE!=='n'){shape([T(.42,-.12),T(.72,-.16),T(.7,.1),T(.45,.1)],'#fff',{lw:0,role:'hi'})}
  else{ const ec=p.glow?'#7ff5ee':'#fff';shape([T(.4,-.14),T(.7,-.2),T(.74,.12),T(.46,.16)],ec,{lw:0,b:.2});if(!p.glow){shape([T(.54,-.16),T(.7,-.18),T(.71,.1),T(.56,.12)],'#b3561a',{lw:0,b:.2})}
    line([T(.34,-.14),T(.56,-.26),T(.78,-.2)],3.4);line([T(.36,-.42),T(.76,-.38)],2.6);line([T(.62,.56),T(.8,.54)],2.2)}
  // bangs
  shape([T(-.3,-1.1),T(.35,-1.15),T(.85,-.75),T(.92,-.2),T(.72,-.5),T(.58,-.1),T(.4,-.52),T(.18,.02),T(.05,-.42),T(-.1,.55),T(-.45,.75),T(-.7,-.2)],HR,{lw:3,shade:[[[T(-.8,-.6),T(.1,-.5),T(-.0,1),T(-1,1)],HRs]]});
  if(p.hood){line([T(.35,-1.35),T(.8,-.95),T(.88,-.2),T(.55,.95)],r*.2,'#ffd45c')}}
function drawOrrin(p,s,U,o){const CT='#7c2430',CTs='#4d1524',CTd='#3b101d',SK='#8a5740',SKs='#5c3530',BR='#c9c4bd',BRs='#8b8794',PT='#3a3a48',PTs='#24242f',MT='#c98236',MTs='#7e4722';
  const L=lag(p),w=Math.sin(BOIL*.8)*7;const la=p.ln*D,T=(o,x,y,a=la)=>{const c=Math.cos(a),q=Math.sin(a);return[o[0]+(x*c-y*q)*U,o[1]+(x*q+y*c)*U]};
  const tail=(x,y,k)=>add([s.hip[0]+x*U,Math.min(s.hip[1]+y*U,-.03*U-(p.y<-5?-999:0))],[L[0]*k+w*k,L[1]*k]);
  // coat tails behind
  shape([[s.hip[0]+.09*U,s.hip[1]-.06*U],tail(.1,.15,.4),tail(.06,.3,.9),tail(-.05,.33,1.1),tail(-.2,.32,1.25),tail(-.24,.27,1.2),tail(-.15,.1,.5),[s.hip[0]-.12*U,s.hip[1]-.06*U]],CTd,{lw:3.6});
  limb(s.sB,s.eB,s.hB,[.055*U,.047*U,.042*U],CTs,CTd,{lw:3.6});gaunt(s.eB,s.hB,U,p,MT,MTs);
  limb([s.hip[0]+.03*U,s.hip[1]],s.kB,s.aB,[.062*U,.046*U,.04*U],PTs,'#17171f');boot(s.kB,s.aB,U*1.12,'#1f1a22');
  limb([s.hip[0]-.03*U,s.hip[1]],s.kF,s.aF,[.064*U,.048*U,.042*U],PT,PTs);boot(s.kF,s.aF,U*1.12,'#2b2430');
  // front panel
  shape([[s.hip[0]-.0*U,s.hip[1]-.07*U],tail(-.02,.1,.4),tail(-.06,.25,.9),tail(-.14,.3,1.05),tail(-.22,.24,1.1),tail(-.17,.08,.45),[s.hip[0]-.12*U,s.hip[1]-.08*U]],CT,{lw:3.6,shade:[[[tail(-.12,-.1,.2),tail(-.13,.2,.8),tail(-.13,.5,1.1),tail(-.5,.5,1.1),tail(-.4,-.1,.2)],CTs]]});
  shape([T(s.sho,.1,-.035),T(s.sho,.15,.03),T(s.sho,.14,.13),T(s.sho,.105,.24),[s.hip[0]+.09*U,s.hip[1]+.03*U],[s.hip[0]-.1*U,s.hip[1]+.03*U],T(s.sho,-.12,.22),T(s.sho,-.155,.1),T(s.sho,-.15,.0),T(s.sho,-.08,-.05)],CT,{lw:4,shade:[[[T(s.sho,.02,-.1),T(s.sho,-.0,.1),T(s.sho,-.03,.4),T(s.sho,-.4,.4),T(s.sho,-.4,-.1)],CTs]]});
  // shirt gap, belt
  shape([T(s.sho,.07,-.02),T(s.sho,.125,.05),T(s.sho,.12,.15),T(s.sho,.09,.25),T(s.sho,.06,.2),T(s.sho,.065,.08)],'#d8c7a5',{lw:2.4,role:'hi'});
  line([[s.hip[0]-.1*U,s.hip[1]-.035*U],[s.hip[0],s.hip[1]-.025*U],[s.hip[0]+.095*U,s.hip[1]-.04*U]],.03*U,'#1f1a22');if(MODE==='n')shape([[s.hip[0]+.04*U,s.hip[1]-.055*U],[s.hip[0]+.08*U,s.hip[1]-.055*U],[s.hip[0]+.08*U,s.hip[1]-.015*U],[s.hip[0]+.04*U,s.hip[1]-.015*U]],MT,{lw:2,smooth:false});
  // fur-less big collar
  shape([T(s.sho,.05,.03),T(s.sho,.09,-.05),T(s.sho,.03,-.1),T(s.sho,-.1,-.1),T(s.sho,-.15,-.03),T(s.sho,-.06,.03)],'#b3434a',{lw:3.4});
  headOrrin(s.head,U*CH.orrin.head,s.ha*.8,p,L);
  // shoulder + front arm
  limb(s.sF,s.eF,s.hF,[.064*U,.053*U,.046*U],CT,CTs,{lw:4});gaunt(s.eF,s.hF,U,p,MT,MTs,1)}
function gaunt(e,h,U,p,M,Ms,front){const m=[lerp(e[0],h[0],.3),lerp(e[1],h[1],.3)];limb(m,[(m[0]+h[0])/2,(m[1]+h[1])/2],h,[.058*U,.056*U,.046*U],front?M:Ms,Ms,{lw:3.4});const dx=h[0]-e[0],dy=h[1]-e[1],l=Math.hypot(dx,dy)||1,n=[-dy/l,dx/l];
  for(const k of[.45,.68]){const q=[lerp(e[0],h[0],k),lerp(e[1],h[1],k)];line([[q[0]-n[0]*.045*U,q[1]-n[1]*.045*U],[q[0]+n[0]*.045*U,q[1]+n[1]*.045*U]],3+(p.heat||0)*3,p.heat?'#ffd23d':null,{role:'acc'})}
  hand(h,e,U,front?'#e09a45':M,{z:1.35})}
function headOrrin(c,r,a,p,L){const SK='#8a5740',SKs='#5c3530',BR='#cfcac2',BRs='#8b8794';const T=(x,y)=>{const k=Math.cos(a),q=Math.sin(a);return[c[0]+(x*k-y*q)*r,c[1]+(x*q+y*k)*r]};const TL=(x,y,k)=>add(T(x,y),[L[0]*k,L[1]*k]);
  shape([T(-.1,-1.1),T(.6,-1.0),T(.92,-.5),T(.95,-.1),T(1.2,.22),T(.95,.36),T(.8,.8),T(-.1,.95),T(-.8,.6),T(-1.0,-.1),T(-.8,-.8)],SK,{lw:3.2,shade:[[[T(-.3,-1.3),T(-.05,-.3),T(.1,.4),T(.4,1.2),T(-1.5,1.2),T(-1.5,-1.3)],SKs]]});
  shape([T(-.42,-.12),T(-.12,-.16),T(-.1,.24),T(-.36,.3)],SK,{lw:2.2,b:.3});
  // shaved head with knot of grey hair
  shape([T(-.35,-1.05),T(-.95,-1.35),TL(-1.5,-1.1,.08),TL(-1.35,-.6,.1),T(-.9,-.55)],BR,{lw:3});line([T(-.1,-1.02),T(-.45,-.62),T(-.62,-.1)],2.4);
  // beard
  shape([T(.95,.36),T(.62,.3),T(.2,.35),T(-.15,.1),T(-.3,.6),T(.0,1.3),TL(.35,2.0,.12),TL(.55,2.5,.2),TL(.8,2.0,.12),T(1.05,1.2),T(1.12,.6)],BR,{lw:3.2,role:'hi',shade:[[[T(-.6,0),T(.2,.6),T(.35,1.4),TL(.5,2.8,.2),T(-1,2.8)],BRs]]});
  const kb=TL(.58,1.85,.12);line([[kb[0]-r*.28,kb[1]],[kb[0]+r*.28,kb[1]-r*.04]],r*.17,'#c98236');
  if(MODE==='n'){shape([T(.5,-.22),T(.86,-.26),T(.84,-.02),T(.54,.0)],p.heat?'#ffb02e':'#efe6d2',{lw:0,b:.2});if(!p.heat){g.beginPath();g.arc(...T(.72,-.12),r*.1,0,7);g.fillStyle='#14111c';g.fill()}}
  line([T(.4,-.44),T(.7,-.3),T(.98,-.36)],r*.2,'#dcd7cf',{role:'hi'});line([T(.42,-.26),T(.7,-.2),T(.95,-.26)],3)}
// ---------- pose data ----------
const PO={
 stand:{hy:.475,ln:3,hd:0,fF:[-.08,0],fB:[.09,0],hF:[.02,.31],hB:[.03,.3]},
 wide:{hy:.455,ln:4,hd:2,fF:[-.16,0],fB:[.15,0],hF:[-.06,.3],hB:[.1,.28]},
 guard:{hy:.41,ln:14,hd:-4,fF:[-.2,0],fB:[.2,0],hF:[.17,.05],hB:[.2,-.03]},
 wind:{hy:.36,ln:-10,hd:14,fF:[-.24,0],fB:[.23,0],hF:[-.27,.04],hB:[.22,-.02]},
 punch:{hy:.35,ln:33,hd:-14,fF:[-.35,0],fB:[.28,0],hF:[.35,-.02],hB:[-.12,.12]},
 punchB:{hy:.37,ln:24,hd:-10,fF:[-.28,0],fB:[.27,0],hF:[-.16,.12],hB:[.35,-.05]},
 upper:{hy:.44,ln:-8,hd:-16,fF:[-.24,0],fB:[.2,0],hF:[.17,-.3],hB:[-.1,.16]},
 dash:{hy:.36,ln:48,hd:-26,fF:[-.42,-.08],fB:[.24,-.1],hF:[-.27,.04],hB:[-.2,.13]},
 runA:{hy:.42,ln:32,hd:-16,fF:[-.36,-.12],fB:[.25,-.06],hF:[.16,.1],hB:[-.2,.1]},
 runB:{hy:.42,ln:32,hd:-16,fF:[.25,-.06],fB:[-.36,-.12],hF:[-.2,.1],hB:[.16,.1]},
 lean:{hy:.38,ln:-34,hd:22,fF:[-.2,0],fB:[.24,0],hF:[.0,.27],hB:[.14,.22]},
 duck:{hy:.24,ln:38,hd:-16,fF:[-.25,0],fB:[.2,0],hF:[-.15,.2],hB:[.2,.16]},
 kick:{hy:.45,ln:-38,hd:26,fF:[.46,-.56],fB:[-.05,0],hF:[-.2,.12],hB:[.06,.2]},
 chamber:{hy:.42,ln:-6,hd:8,fF:[.2,-.38],fB:[-.05,0],hF:[-.1,.18],hB:[.18,.02]},
 hit:{hy:.4,ln:-36,hd:-20,fF:[-.12,-.02],fB:[.26,-.02],hF:[.27,.1],hB:[.29,-.04]},
 slide:{hy:.29,ln:38,hd:-24,fF:[-.38,0],fB:[.27,0],hF:[.12,.3],hB:[.26,.06]},
 cast:{hy:.4,ln:14,hd:-6,fF:[-.24,0],fB:[.22,0],hF:[.31,.0],hB:[.31,-.05],open:1},
 castW:{hy:.38,ln:-10,hd:8,fF:[-.24,0],fB:[.22,0],hF:[-.24,.05],hB:[-.15,.0],open:1},
 shield:{hy:.33,ln:4,hd:-22,fF:[-.25,0],fB:[.22,0],hF:[.16,-.25],hB:[.2,-.23],open:1},
 raise:{hy:.46,ln:-4,hd:-18,fF:[-.12,0],fB:[.12,0],hF:[-.14,-.27],hB:[.2,-.24],open:1},
 leap:{hy:.45,ln:18,hd:-10,fF:[-.24,-.16],fB:[.18,-.24],hF:[-.13,-.3],hB:[.2,.05]},
 slam:{hy:.45,ln:52,hd:-30,fF:[-.32,-.3],fB:[.06,-.14],hF:[.24,.24],hB:[-.2,.02]},
 kneel:{hy:.24,ln:26,hd:18,fF:[-.3,0],fB:[.16,0],hF:[.1,.27],hB:[.16,.2]},
 sit:{hy:.23,ln:14,hd:14,fF:[-.28,0],fB:[.2,0],hF:[.08,.26],hB:[.2,.17]},
 fly:{hy:.45,ln:-20,hd:-26,fF:[.24,-.3],fB:[.34,-.2],hF:[.28,-.04],hB:[.26,.04]}};
const mix=(a,b,t)=>{const o={};for(const k of['hy','ln','hd'])o[k]=lerp(a[k],b[k],t);for(const k of['fF','fB','hF','hB'])o[k]=[lerp(a[k][0],b[k][0],t),lerp(a[k][1],b[k][1],t)];o.open=t>.5?b.open:a.open;return o};
// track: [frame, pose, x, y, ease-into-this-key]
function track(keys,f){let i=0;while(i<keys.length-1&&f>=keys[i+1][0])i++;const a=keys[i],b=keys[Math.min(i+1,keys.length-1)];const t=a===b?0:E[b[4]||'io'](clamp((f-a[0])/(b[0]-a[0])));return{...mix(PO[a[1]],PO[b[1]],t),x:lerp(a[2],b[2],t),y:lerp(a[3],b[3],t)}}
function act(ch,dir,keys,f,ex={}){const p={...track(keys,f),ch,dir,...ex},q=track(keys,f-3);p.vx=p.x-q.x;p.vy=p.y-q.y;return p}
const joint=(p,n)=>toW(p,skel(p.ch,p)[n]);
// smear ribbon following a joint across the last n frames
function smear(ch,dir,keys,f,n,name,w,c,min=70){const pts=[];for(let i=n;i>=0;i-=.5)pts.push(joint({...track(keys,f-i),ch,dir},name));const a=pts[0],b=pts[pts.length-1];let L=0;for(let i=1;i<pts.length;i++)L+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);if(L<min)return;brush(pts,t=>w*(.06+t*.94),c,'acc');for(let k=0;k<3;k++){const o=(R(k+BOIL)-.5)*w*1.8;line(pts.slice(k*1).map(q=>[q[0],q[1]+o]),2.2)}}
// ---------- stage ----------
let cam={x:0,y:-230,z:1,r:0};
function camOn(c){cam={r:0,...c};g.save();g.translate(W/2,H/2);g.rotate(cam.r*D);g.scale(cam.z,cam.z);g.translate(-cam.x,-cam.y)}
const camOff=()=>g.restore();
const HZ=-250;const pt=(X,z,up=0)=>{const s=1/(1+z);return[cam.x+(X-cam.x)*s,HZ+(-HZ-up)*s]};
const SK={night:['#101a33','#1b2c4d','#2c4565','#223553','#16263f'],dawn:['#4b5d8f','#c98c96','#f3bd8f','#8b7fa6','#3d5a80']};
function cloud(x,y,s,c,seed){const p=[];const n=9;for(let i=0;i<=n;i++){const a=Math.PI+Math.PI*i/n;p.push([x+Math.cos(a)*s*(1+.15*R(seed+i)),y+Math.sin(a)*s*(.3+.2*R(seed*2+i))])}p.push([x+s*1.2,y+s*.06],[x-s*1.2,y+s*.06]);trace(p);g.fillStyle=c;g.fill()}
function stage(t,o={}){if(MODE!=='n'){g.fillStyle=C('','bg');g.save();g.setTransform(1,0,0,1,0,0);g.fillRect(0,0,W,H);g.restore();return}
  const P=SK[o.sky||'night'];const x0=cam.x-2600,ww=5200;
  g.fillStyle=P[0];g.fillRect(x0,-2600,ww,2600+HZ+4);g.fillStyle=P[1];g.fillRect(x0,HZ-520,ww,524);
  const par=.93;const bx=cam.x*par;
  for(let i=0;i<9;i++)cloud(bx+(i-4)*420+R(i)*200+t*.15,HZ-330-R(i+4)*330,260+R(i+9)*170,i%2?P[3]:P[1],i);
  g.fillStyle=P[2];g.fillRect(x0,HZ-70,ww,74);for(let i=0;i<7;i++)cloud(bx+(i-3)*480+R(i+30)*150,HZ-20,300,P[3],i+40);
  // lighthouse
  const lx=bx+(o.lx??560),ly=HZ+8,a=(t*.018)%(Math.PI*2);
  if(!o.noBeam){const d=Math.cos(a),bw=Math.abs(d),len=300+2300*bw;for(const s of[1,-1]){const e=lx+s*Math.sign(d)*len,gr=g.createLinearGradient(lx,0,e,0);gr.addColorStop(0,`rgba(255,232,170,${.12+.2*bw})`);gr.addColorStop(1,'rgba(255,232,170,0)');g.fillStyle=gr;g.beginPath();g.moveTo(lx,ly-292);g.lineTo(e,ly-292-60-130*bw);g.lineTo(e,ly-292+40+90*bw);g.fill()}}
  shape([[lx-120,ly+10],[lx-70,ly-34],[lx+60,ly-40],[lx+140,ly+10]],'#141d30',{lw:0});
  shape([[lx-34,ly-30],[lx-22,ly-262],[lx+22,ly-262],[lx+34,ly-30]],'#c9c6cf',{lw:3,smooth:false,shade:[[[[lx-40,ly],[lx-24,ly-270],[lx-2,ly-270],[lx-2,ly]],'#7e86a3'],[[[lx-40,ly-190],[lx+40,ly-190],[lx+40,ly-140],[lx-40,ly-140]],'#a33f45'],[[[lx-40,ly-90],[lx+40,ly-90],[lx+40,ly-50],[lx-40,ly-50]],'#a33f45']]});
  shape([[lx-18,ly-262],[lx-18,ly-310],[lx+18,ly-310],[lx+18,ly-262]],'#ffe9a8',{lw:3,smooth:false});shape([[lx-26,ly-308],[lx,ly-340],[lx+26,ly-308]],'#1c2438',{lw:2,smooth:false});
  // sea
  g.fillStyle=P[4];g.fillRect(x0,HZ,ww,2000);for(let i=0;i<46;i++){const z=.35+R(i)*5,q=pt(cam.x*(1-.0)+((R(i+7)*5200+t*2)%5200-2600)*(1+z)*.5,z,-40);const l=(60+R(i+3)*120)/(1+z)*1.6;g.fillStyle=o.sky==='dawn'?'rgba(255,214,170,.5)':'rgba(120,160,190,.28)';g.fillRect(q[0]-l,q[1],l*2,2.4)}
  if(o.behind)o.behind();
  // deck
  const z1=.42,zf=-.62;const X0=Math.floor((cam.x-2600)/130)*130;const dk=o.sky==='dawn'?['#8a6a63','#735550','#a98275']:['#3b3f55','#30344a','#4d536d'];
  trace([pt(cam.x-3500,z1),pt(cam.x+3500,z1),pt(cam.x+3500,zf),pt(cam.x-3500,zf)],false);g.fillStyle=dk[0];g.fill();
  for(let i=0;i<42;i++){const X=X0+i*130;const s=((X/130)%3+3)%3;if(s){trace([pt(X,z1),pt(X+130,z1),pt(X+130,zf),pt(X,zf)],false);g.fillStyle=s==1?dk[1]:dk[2];g.globalAlpha=.55;g.fill();g.globalAlpha=1}g.beginPath();g.moveTo(...pt(X,z1));g.lineTo(...pt(X,zf));g.strokeStyle='#14111c';g.lineWidth=2.2;g.stroke()}
  g.beginPath();g.moveTo(...pt(cam.x-3500,z1));g.lineTo(...pt(cam.x+3500,z1));g.lineWidth=4;g.stroke();
  // wet reflections
  if(o.sky!=='dawn')for(let i=0;i<22;i++){const X=X0+R(i+60)*5400,z=-.3+R(i+90)*.6,q=pt(X,z);g.fillStyle='rgba(150,185,215,.20)';g.beginPath();g.ellipse(q[0],q[1],70+R(i)*90,5+R(i+2)*6,0,0,7);g.fill()}
  // posts + rope
  const PX=Math.floor((cam.x-2400)/520)*520;let pv=null;for(let i=0;i<11;i++){const X=PX+i*520,b=pt(X,z1-.03),tp=pt(X,z1-.03,150);if(o.broken&&Math.abs(X-o.broken)<300){pv=null;continue}if(pv){line([pv,[(pv[0]+tp[0])/2,tp[1]+40],[tp[0],tp[1]+12]],5,'#8f7a5c')}shape([[b[0]-15,b[1]],[tp[0]-15,tp[1]],[tp[0]+15,tp[1]],[b[0]+15,b[1]]],'#4a3b3c',{lw:3,smooth:false,shade:[[[[b[0]-16,b[1]],[tp[0]-16,tp[1]],[tp[0]-2,tp[1]],[b[0]-2,b[1]]],'#2f2529']]});pv=[tp[0],tp[1]+12]}}
function shadow(p){if(MODE!=='n')return;const h=clamp(1+p.y/600,.2,1);g.fillStyle='rgba(10,10,22,.45)';g.beginPath();g.ellipse(p.x,6,CH[p.ch].U*.3*h,13*h,0,0,7);g.fill()}
// ---------- effects ----------
function rain(t,o={}){const{v=46,len=60,a=.5,n=230,bead=0,sl=.12,c='#bcd6ea'}=o;g.lineCap='round';for(let i=0;i<n;i++){const d=.5+R(i)*1;let y=((R(i+500)*1300+t*v*d)%1300+1300)%1300-110,x=((R(i+900)*2200-(o.sx||0)*d-t*v*d*sl)%2200+2200)%2200-140;if(bead){const r=(3+8*R(i+77)*d)*bead;g.fillStyle=C(c,'acc');g.globalAlpha=Math.min(1,a*1.7);g.beginPath();g.ellipse(x,y,r*.85,r*1.15,0,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(x-r*.25,y-r*.35,r*.28,0,7);g.fill()}if(len>4){g.globalAlpha=a*d;g.strokeStyle=C(c);g.lineWidth=1.6*d;g.beginPath();g.moveTo(x,y);g.lineTo(x+len*sl*d,y-len*d);g.stroke()}}g.globalAlpha=1}
function flame(x,y,s,ax,ay,t){const l=Math.hypot(ax,ay)||1;ax/=l;ay/=l;const N=[-ay,ax];const lay=[['#d8341c',1.15,1],['#ff7a1f',.85,.8],['#ffd23d',.52,.55]];for(const[c,w,h]of lay){const p=[];const k=7;for(let i=0;i<=k*2;i++){const u=i/(k*2),a=Math.PI*(u*2-1)*.5;const tip=i%2;const r=tip?(1.5+1.5*R(i*3+BOIL*7+w*10))*Math.cos(a)*h+.3:.55*w;const px=Math.sin(a)*w*(tip?.8:1);p.push([x+(N[0]*px+ax*r)*s,y+(N[1]*px+ay*r)*s])}p.push([x+(N[0]*.6*w-ax*.6*w)*s,y+(N[1]*.6*w-ay*.6*w)*s],[x-ax*.85*w*s,y-ay*.85*w*s],[x+(-N[0]*.6*w-ax*.6*w)*s,y+(-N[1]*.6*w-ay*.6*w)*s]);trace(p);g.fillStyle=C(c,'acc');g.fill()}}
function puff(x,y,age,life,s,seed,col='#cfd6e2',sh='#8f9bb5',n=9,flat=.6){const u=age/life;if(u<0||u>=1||MODE!=='n')return;const e=E.out(u);const B=[];for(let i=0;i<n;i++){const a=R(seed+i)*6.28,d=(.35+R(seed+i+20)*.85)*s*e;B.push([x+Math.cos(a)*d*1.5,y-Math.abs(Math.sin(a))*d*flat*1.4-e*s*.15,s*(.28+.3*R(seed+i+40))*(u<.35?.5+u*1.5:1.03*(1-(u-.35)/.65))])}for(let i=B.length-1;i>=0;i--)if(B[i][2]<s*.07)B.splice(i,1);
  g.fillStyle=INK();for(const b of B){g.beginPath();g.arc(b[0],b[1],Math.max(0,b[2]+3),0,7);g.fill()}g.fillStyle=C(sh,'hi');for(const b of B){g.beginPath();g.arc(b[0],b[1],Math.max(0,b[2]),0,7);g.fill()}if(MODE==='n'){g.fillStyle=col;for(const b of B){g.beginPath();g.arc(b[0]+b[2]*.13,b[1]-b[2]*.18,Math.max(0,b[2]*.8),0,7);g.fill()}}}
function debris(x,y,age,n,pow,seed,c='#6b5a5c'){if(age<0)return;for(let i=0;i<n;i++){const a=-Math.PI*(.12+.76*R(seed+i)),v=pow*(.4+R(seed+i+9)),px=x+Math.cos(a)*v*age,py=y+Math.sin(a)*v*age+1.05*age*age;if(py>60)continue;const r=age*.3*(R(seed+i+3)-.5)*3+i,l=16+42*R(seed+i+5),h=6+9*R(seed+i+6),k=Math.cos(r),q=Math.sin(r);shape([[-l,-h],[l*.8,-h],[l,h*.4],[-l*.7,h]].map(([u,w])=>[px+u*k-w*q,py+u*q+w*k]),i%2?c:'#4a3b3c',{lw:2.6,smooth:false})}}
function splash(x,y,age,n,pow,seed,c='#7fe3e6'){if(age<0||age>26)return;for(let i=0;i<n;i++){const a=R(seed+i)*6.28,v=pow*(.3+R(seed+i+9)),px=x+Math.cos(a)*v*E.out(age/26)*26,py=y+Math.sin(a)*v*E.out(age/26)*20+.35*age*age,r=(4+12*R(seed+i+4))*(1-age/26);const dx=Math.cos(a)*r*2.2,dy=Math.sin(a)*r*1.6;brush([[px-dx,py-dy],[px,py],[px+dx,py+dy]],r*.6,c,'acc')}}
function ring(x,y,r,w,c,sq=.3,rot=0){if(r<=0||w<=0)return;g.save();g.translate(x,y);g.rotate(rot*D);g.beginPath();g.ellipse(0,0,r,r*sq,0,0,7);g.strokeStyle=C(c,'acc');g.lineWidth=w;g.stroke();g.restore()}
function water(pts,w,t){brush(pts,u=>w*1.18*Math.sin(Math.PI*clamp(u*.85+.12)),'#14111c');brush(pts,u=>w*Math.sin(Math.PI*clamp(u*.85+.12)),'#1f9fb5','acc');brush(pts.map((p,i)=>[p[0],p[1]-w*.25]),u=>w*.5*Math.sin(Math.PI*clamp(u*.85+.12)),'#6fe6e2','acc');brush(pts.map((p,i)=>[p[0]+Math.sin(i+t)*3,p[1]-w*.48]),u=>w*.13*Math.sin(Math.PI*u),'#f2ffff','hi')}
function needle(x,y,a,l,w){const c=Math.cos(a),s=Math.sin(a);trace([[x+c*l,y+s*l],[x-s*w,y+c*w],[x-c*l*1.4,y-s*l*1.4],[x+s*w,y-c*w]],false);g.fillStyle=C('#8af0ea','acc');g.fill();g.lineWidth=2.4;g.strokeStyle=INK();g.stroke();line([[x-c*l*.5,y-s*l*.5],[x+c*l*.6,y+s*l*.6]],2,'#fff',{role:'hi'})}
function radial(cx,cy,r0,n,c,seed,wd=.02,role){g.fillStyle=C(c,role);for(let i=0;i<n;i++){const a=(i+R(seed+i))/n*6.283,w=wd*(.4+R(seed+i+30)*1.6),r=r0*(.8+.7*R(seed+i+60));g.beginPath();g.moveTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r*.75);g.lineTo(cx+Math.cos(a-w)*2400,cy+Math.sin(a-w)*2400);g.lineTo(cx+Math.cos(a+w)*2400,cy+Math.sin(a+w)*2400);g.fill()}}
function streaks(n,ang,c,seed,a=1){g.save();g.translate(W/2,H/2);g.rotate(ang*D);g.globalAlpha=a;for(let i=0;i<n;i++){const y=(R(seed+i)-.5)*1900,x=(R(seed+i+50)-.5)*2400,l=300+R(seed+i+80)*900,h=2+R(seed+i+20)*9;trace([[x-l,y],[x,y-h],[x+l,y],[x,y+h]],false);g.fillStyle=C(c);g.fill()}g.restore();g.globalAlpha=1}
function grade(o={}){if(MODE!=='n')return;const v=g.createRadialGradient(W/2,H/2,500,W/2,H/2,1200);v.addColorStop(0,'rgba(8,8,24,0)');v.addColorStop(1,`rgba(8,8,24,${o.v??.5})`);g.fillStyle=v;g.fillRect(0,0,W,H);if(o.tint){g.globalCompositeOperation='soft-light';g.fillStyle=o.tint;g.fillRect(0,0,W,H);g.globalCompositeOperation='source-over'}}
