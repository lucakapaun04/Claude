// The cut list. f = local frame (24 fps), t = exposed drawing frame (on twos unless a cut asks for ones).
const J='juno',O='orrin';
const bg=c=>{g.fillStyle=C(c,'bg');g.fillRect(0,0,W,H)};
const fig=(p,o)=>{figure(p,o)};
const fist=(p,s,t,hot=1)=>{const h=joint(p,'hF'),v=[-p.vx*p.dir*p.dir||0,-(p.vy||0)-14];flame(h[0],h[1],s,v[0],v[1],t)};
const isImp=(f,a)=>{for(const[s,m]of a){if(f===s)return m}return'n'};
const steamBG=(f,n,y,s,seed,a)=>{g.globalAlpha=a;for(let i=0;i<n;i++)puff(R(seed+i)*W,y+R(seed+i+9)*120-((f+i*13)%50)*3,(f+i*13)%50,50,s,seed+i*7,'#9fb0c9','#6f80a0',7);g.globalAlpha=1};
function wave(t,w){const h=w*860;if(h<6)return;for(const[k,c]of[[1,'#0f3d57'],[.86,'#17667f'],[.66,'#2596a8'],[.4,'#59cfd0']]){const P=[[-2200,60]];for(let i=0;i<=16;i++){const u=i/16;P.push([-1800+u*3600,HZ+60-h*k*(.62+.38*Math.sin(u*Math.PI))-Math.sin(i*1.7+t*.12)*34*w])}P.push([2200,60]);shape(P,c,{lw:k===1?6:0,b:2})}
    for(let i=0;i<20;i++){const x=-1500+i*160,y0=HZ-20,y1=HZ-h*(.35+.5*R(i));brush([[x,y0],[x+30*Math.sin(i+t*.1),(y0+y1)/2],[x+60*Math.sin(i),y1]],5+R(i)*7,'#a9f2ee')}
    for(let i=0;i<=16;i++){const u=i/16,x=-1700+u*3400,y=HZ+60-h*(.62+.38*Math.sin(u*Math.PI))-Math.sin(i*1.7+t*.12)*34*w;for(let q=0;q<3;q++){g.fillStyle='#eafffd';g.beginPath();g.arc(x+(R(i*3+q)-.5)*150,y+R(i+q*7)*40,18+R(i*5+q+Math.floor(t/4))*26*w,0,7);g.fill()}}}
const CUTS=[
{id:'01',len:96,fn(f,t){camOn({x:lerp(-20,10,f/96),y:lerp(-330,-250,E.io(f/96)),z:lerp(.78,.98,E.io(f/96))});stage(t);
  const a=act(J,1,[[0,'stand',-430,0]],t,{hood:1}),b=act(O,-1,[[0,'stand',430,0],[60,'stand',430,0],[80,'wide',430,0,'io']],t,{});a.vx=-6+Math.sin(t*.2)*4;b.vx=8+Math.sin(t*.17)*5;shadow(a);shadow(b);fig(a);fig(b);
  for(let i=0;i<3;i++)puff(430+(i-1)*50,-440-((t+i*14)%42)*2.4,(t+i*14)%42,42,26,i*9+(t+i*14)/42|0,'#aebbd0','#7787a6',6);camOff();rain(t,{});grade({v:.6})}},
{id:'02',len:54,fn(f,t){bg('#1b2338');g.fillStyle='#3a2230';g.beginPath();g.ellipse(960,620,900,620,0,0,7);g.fill();const o=seg(t,16,24,'out');
  faceOrrin({cy:570-lerp(0,16,f/54),s:lerp(1.12,1.2,f/54),lid:1-o,heat:o>.5,grin:t>36});steamBG(t,6,1080,130,3,.55);rain(t,{n:120,len:90,a:.4});grade({v:.65,tint:'rgba(255,110,40,.22)'})}},
{id:'03',len:60,fn(f,t){bg('#1c2e4b');g.fillStyle='#2c4565';g.beginPath();g.ellipse(960,560,860,640,0,0,7);g.fill();const bl=t>=22&&t<26?1:t>=20&&t<28?.5:0;
  faceJuno({cy:600+Math.sin(f*.09)*5,s:lerp(1.02,1.1,f/60),lid:Math.max(.22,bl),brow:t>38?1:0});
  const dy=(t%30)*3;g.fillStyle='#dff3ff';g.strokeStyle=INK();g.lineWidth=3;g.beginPath();g.ellipse(960,205+dy*dy*.02+(t%30)*.6,9,14,0,0,7);g.fill();g.stroke();
  rain(t,{n:150,len:90,a:.45});grade({v:.55,tint:'rgba(60,170,200,.2)'})}},
{id:'04',len:48,ones:[[18,30]],fn(f,t){MODE=isImp(f,[[20,'k'],[21,'k']]);const k=f>=20?Math.max(0,1-(f-20)/14)*10:0;camOn({x:470+(R(f)-.5)*k,y:-265+(R(f+9)-.5)*k,z:lerp(2.05,2.25,f/48),r:-3});stage(t,{noBeam:1});
  const keys=[[0,'wide',500,0],[8,'wide',500,0],[17,'wind',508,0,'io'],[20,'guard',490,0,'snap'],[48,'guard',484,0,'io']];const p=act(O,-1,keys,t,{heat:t>=19?1:0});
  if(t>=20)radial(joint(p,'hF')[0],joint(p,'hF')[1],150,26,MODE==='n'?'rgba(255,140,50,.35)':ACC,t,.02,'acc');shadow(p);fig(p);
  if(t>=20){const h=joint(p,'hF');flame(h[0],h[1],lerp(74,42,seg(t,20,30,'out')),.25,-1,t);ring(h[0],h[1],E.out(seg(t,20,32))*340,10*(1-seg(t,20,32)),'#ffd23d',.9)}
  if(MODE==='n'&&t>20)for(let i=0;i<8;i++)puff(500+(R(i)-.5)*300,-R(i+5)*420,t-20-i*.7,26,34,i*5,'#dfe4ec','#97a3bc',6);camOff();if(MODE==='n')rain(t,{n:120,len:90,a:.4});grade({v:.6,tint:'rgba(255,120,40,.2)'})}},
{id:'05',len:136,ones:[[8,24],[32,38],[46,52],[66,78],[98,112]],fn(f,t){
  const ok=[[0,'guard',640,0],[5,'wind',660,0,'out'],[8,'dash',600,0,'in'],[14,'dash',215,-6,'lin'],[18,'wind',150,0,'out'],[21,'punch',120,0,'snap'],[27,'punch',112,0],[32,'wind',95,0,'io'],[35,'punchB',60,0,'snap'],[41,'punchB',54,0],[46,'duck',30,0,'io'],[49,'upper',0,-14,'snap'],[56,'upper',-6,-8],[61,'guard',-30,0,'io'],[67,'wind',-50,0,'out'],[71,'dash',-180,0,'in'],[73,'punch',-262,0,'snap'],[94,'punch',-300,0,'io'],[100,'punch',-300,0],[102,'hit',-250,-22,'snap'],[112,'slide',160,0,'out'],[122,'slide',250,0,'out'],[136,'guard',256,0,'io']];
  const jk=[[0,'stand',-130,0],[12,'guard',-130,0,'io'],[18,'guard',-132,0],[21,'lean',-150,0,'snap'],[29,'lean',-166,0],[33,'guard',-172,0,'io'],[35,'duck',-178,0,'snap'],[42,'duck',-182,0],[47,'guard',-200,0,'io'],[50,'fly',-290,-95,'out'],[57,'lean',-480,-10,'lin'],[60,'slide',-530,0,'out'],[68,'castW',-540,0,'io'],[72,'cast',-540,0,'snap'],[90,'cast',-572,0,'io'],[96,'chamber',-500,0,'io'],[98,'chamber',-492,0],[101,'kick',-462,0,'snap'],[110,'kick',-458,0],[120,'guard',-450,0,'io'],[136,'guard',-450,0]];
  MODE=isImp(f,[[73,'w'],[74,'k'],[101,'k'],[102,'w']]);
  const sk=f>=73&&f<84?(84-f)*1.6:f>=101&&f<112?(112-f)*1.8:0;
  const ck=[[0,250,.95],[14,40,1.5],[44,-40,1.65],[62,-260,1.3],[73,-400,1.8],[92,-420,1.9],[101,-370,1.8],[114,-140,1.1],[136,-110,1.02]];let i=0;while(i<ck.length-2&&f>=ck[i+1][0])i++;const u=E.io(clamp((f-ck[i][0])/(ck[i+1][0]-ck[i][0])));const z=lerp(ck[i][2],ck[i+1][2],u);
  camOn({x:lerp(ck[i][1],ck[i+1][1],u)+(R(f)-.5)*sk,y:-300/z+(R(f+3)-.5)*sk,z,r:f>70&&f<100?-2:0});stage(t);
  const o=act(O,-1,ok,t,{heat:1}),j=act(J,1,jk,t,{hood:t<48?1:0,open:0});shadow(o);shadow(j);
  if(f>=8&&f<20){g.globalAlpha=.6;for(let i=0;i<9;i++){const y=-60-R(i+t)*430;brush([[o.x+60,y],[o.x+260,y+4],[o.x+560,y]],5+R(i)*7,'#ffb98a')}g.globalAlpha=1}
  puff(640,-6,t-8,24,60,3);
  if(t<48||t>73){fig(o);fig(j)}else{fig(j);fig(o)}
  if((t>=20&&t<25)||(t>=72&&t<76))smear(O,-1,ok,t,3,'hF',46,'#ff8a2b');if(t>=34&&t<38)smear(O,-1,ok,t,3,'hB',46,'#ff8a2b');if(t>=48&&t<53)smear(O,-1,ok,t,3,'hF',54,'#ff8a2b');if(t>=99&&t<104)smear(J,1,jk,t,3,'aF',40,'#6fe6e2');
  fist(o,t<100?34:24,t);
  if(t>=68&&t<96){const h=joint(j,'hF'),k=seg(t,68,73,'back'),wb=1+Math.sin(t*1.3)*.04;for(let q=0;q<3;q++){const a0=t*.35+q*2.1,P=[];for(let m=0;m<=10;m++){const a=a0+m*.32;P.push([h[0]+22+Math.cos(a)*34*k,h[1]+Math.sin(a)*150*k*wb])}water(P,26,t)}}
  if(MODE!=='n'){const h=f<90?joint(o,'hF'):[o.x-60,-230];radial(h[0],h[1],f<90?190:230,34,'x',f,.022)}
  if(t>=74){for(let i=0;i<7;i++)puff(-505+(R(i)-.5)*130,-230-(R(i+4)-.5)*260,t-74-i,26,62,i*11,'#eef2f7','#a3b0c8')}splash(-515,-230,t-73,26,8,5);
  if(t>=101){ring(-330,-235,E.out(seg(t,101,113))*330,16*(1-seg(t,101,113)),'#bff7f3',1);splash(-330,-235,t-101,20,8,31)}
  if(t>104){for(let i=0;i<6;i++)puff(-80+i*62,-4,t-104-i*1.6,26,48,i*13,'#b9c4d6','#7c89a4');line([[-150,14],[Math.max(-140,o.x-110),14]],5,'#ff7a1f')}
  camOff();if(MODE==='n')rain(t,{sx:cam.x*.8,len:80,a:.42});grade({v:.45})}},
{id:'06',len:88,ones:[[0,88]],fn(f,t){MODE=isImp(f,[[30,'w']]);
  const ok=[[0,'runA',980,0]];for(let q=1;q<=4;q++)ok.push([q*6,q%2?'runB':'runA',980-q*105,q%2?-16:0,'lin']);ok.push([27,'wind',505,0,'out'],[30,'punch',450,0,'snap'],[35,'punch',420,0],[40,'runB',330,-12,'io'],[45,'wind',240,0,'out'],[48,'punchB',190,0,'snap'],[52,'punchB',165,0],[58,'duck',80,0,'io'],[62,'duck',60,0],[66,'leap',10,-150,'out'],[78,'leap',-100,-420,'out'],[88,'leap',-150,-520,'out']);
  const cx=lerp(760,60,E.io(f/76)),cy=f>62?lerp(-235,-520,E.io((f-62)/22)):-235;camOn({x:cx,y:cy,z:lerp(1.5,1.15,E.io(f/88)),r:f>62?4*E.io((f-62)/26):-1.5});stage(t);const o=act(O,-1,ok,t,{heat:1});shadow(o);
  const N=[];for(let q=0;q<26;q++){const t0=q*2.3-12,sp=44,yy=-120-R(q)*330;N.push([t0,sp,yy])}
  const hit=[[30,-300,1],[48,-300,2]];
  for(const[t0,sp,yy]of N){const x=-700+(t-t0)*sp;if(t<t0)continue;const nearO=x>o.x-90&&t<62;if(nearO&&yy>-430){const tt=(o.x-90+700)/sp+t0;if(t-tt<5)splash(o.x-80,yy,t-tt+2,7,5,yy);continue}needle(x,yy+(t-t0)*.7,.03,64,9)}
  fig(o);fist(o,38,t);const hB=joint(o,'hB');flame(hB[0],hB[1],26,1,-.5,t);
  if(t>=28&&t<34)smear(O,-1,ok,t,3,'hF',52,'#ff8a2b');if(t>=46&&t<52)smear(O,-1,ok,t,3,'hB',52,'#ff8a2b');
  if(MODE!=='n')radial(joint(o,'hF')[0],joint(o,'hF')[1],170,30,'x',f,.024);
  for(const[a,y,s]of hit){if(t>=a){const x=a===30?250:-20;splash(x,y,t-a,28,10,s*50);for(let i=0;i<5;i++)puff(x+(R(i+s)-.5)*120,y+(R(i+s+4)-.5)*180,t-a-i,20,54,i*7+s,'#eef2f7','#a3b0c8')}}
  if(t>=62){puff(40,-4,t-62,24,95,4,'#b9c4d6','#7c89a4');debris(40,-10,t-62,9,17,70)}
  camOff();if(MODE==='n'){rain(t,{sx:cam.x*1.2,len:90,a:.4});streaks(10,2,'rgba(200,225,240,.28)',t*7)}grade({v:.5})}},
{id:'07',len:92,ones:[[26,36],[52,66]],fn(f,t){MODE=isImp(f,[[32,'k'],[33,'w'],[34,'k'],[56,'w'],[57,'k'],[58,'w']]);
  const ok=[[0,'leap',330,-760],[22,'leap',215,-500,'out'],[27,'leap',205,-490],[32,'slam',90,-330,'in'],[56,'slam',72,-300,'lin'],[59,'slam',20,-90,'snap'],[64,'slide',10,0,'out'],[92,'slide',10,0]];
  const jk=[[0,'guard',-70,0],[14,'castW',-70,0,'io'],[20,'shield',-70,0,'snap'],[31,'shield',-70,0],[34,'duck',-74,0,'snap'],[37,'shield',-76,0,'io'],[56,'shield',-90,0],[60,'fly',-300,-150,'snap'],[76,'fly',-1000,-210,'out'],[92,'fly',-1250,-120]];
  const sk=f>=32&&f<56?7-(f-32)*.1:f>=56&&f<76?(76-f)*1.7:0;const cy=lerp(-440,-310,seg(f,16,32,'io'));camOn({x:lerp(20,-10,f/92)+(R(f)-.5)*sk,y:cy+(R(f+5)-.5)*sk,z:lerp(.92,1.22,seg(f,14,34,'io'))-(f>56?.32*seg(f,56,72,'out'):0),r:lerp(-7,-3,f/92)});stage(t,{broken:t>=58?40:0});
  const o=act(O,-1,ok,t,{heat:1}),j=act(J,1,jk,t,{});if(t>=32&&t<56){o.x+=(R(t)-.5)*6;j.x+=(R(t+7)-.5)*5}shadow(j);
  if(f>=26&&f<56)radial(20,-390,f<32?520:360,40,'rgba(255,170,90,.30)',t,.014);
  const h=joint(o,'hF');
  if(t>=58){const k=seg(t,58,62,'out');for(let i=0;i<9;i++){const a=i/9*6.28,l=(170+R(i)*230)*k;line([[0,0],[Math.cos(a)*l*.5,Math.sin(a)*l*.12+(R(i+3)-.5)*20],[Math.cos(a)*l,Math.sin(a)*l*.2]],7,null,{smooth:false})}}
  fig(j);
  if(t>=16&&t<58){const k=seg(t,16,22,'back'),r=215*k,ds=t>=32?1-.16*seg(t,32,35,'snap'):1;for(let q=0;q<4;q++){const P=[];for(let m=0;m<=14;m++){const a=Math.PI*(1.06+m/14*.9),rr=r*(1-.14*q)+Math.sin(m*1.1+t*.7+q)*6;P.push([-50+Math.cos(a)*rr*1.05,-140+Math.sin(a)*rr*1.05*ds])}if(MODE==='n'||q==0)water(P,30-q*5,t+q)}}
  fig(o);flame(h[0],h[1],t>=26?66:46,.4,-1,t);if(t>=28&&t<34)smear(O,-1,ok,t,4,'hF',74,'#ff7a1f');if(t>=57&&t<61)smear(O,-1,ok,t,3,'hF',74,'#ff7a1f');
  if(MODE!=='n')radial(f<50?20:0,f<50?-350:-60,240,40,'x',f,.026);
  if(t>=33&&t<58)for(let i=0;i<9;i++){const a=(t*1.1+i*5)%16;puff(20+(R(i)-.5)*330,-330+R(i+3)*110,a,16,46,i*3+((t*1.1+i*5)/16|0),'#eef2f7','#a3b0c8',7)}splash(20,-340,t-32,30,10,3);
  if(t>=58){ring(0,0,E.out(seg(t,58,72))*900,30*(1-seg(t,58,72)),'#ffd9a0',.22);debris(0,0,t-58,26,25,120);for(let i=0;i<9;i++)puff((i-4)*95,-6,t-58-Math.abs(i-4)*.8,34,105,i*17,'#d5dbe6','#8b97b0');splash(-60,-150,t-58,34,15,61)}
  camOff();if(MODE==='n')rain(t,{len:80,a:.4});grade({v:.5,tint:t>=26?'rgba(255,120,40,.22)':null})}},
{id:'08a',len:44,fn(f,t){camOn({x:-190,y:-215,z:lerp(1.12,1.2,f/44)});stage(t,{noBeam:1,broken:620});const j=act(J,1,[[0,'kneel',-430,0],[44,'kneel',-430,0]],t,{}),o=act(O,-1,[[0,'wide',330,0],[10,'wide',330,0],[22,'runA',290,0,'io'],[34,'wide',250,0,'io'],[44,'wide',250,0]],t,{heat:1});o.ln=0;shadow(o);shadow(j);
  g.globalAlpha=.75;for(let i=0;i<8;i++)puff(120+i*70,-10-R(i)*60,(t*.6+i*9)%48,48,70,i*3,'#8495b2','#566784',7);g.globalAlpha=1;fig(o);fist(o,24,t);j.hd+=Math.sin(t*.3)*2;fig(j);camOff();rain(t,{len:75,a:.5});grade({v:.75})}},
{id:'08b',len:84,ones:[[58,64]],fn(f,t){const op=seg(t,60,63,'snap');bg('#16233d');g.fillStyle=op?'#1d6e80':'#223a5b';g.beginPath();g.ellipse(960,560,lerp(800,1100,op),lerp(620,800,op),0,0,7);g.fill();if(op)radial(960,560,640,44,'rgba(120,240,235,.35)',Math.floor(t/3),.012);
  faceJuno({hood:0,cy:560,s:lerp(1.08,1.2,E.io(f/84)),lid:1-op,glow:op>.4?1:0,brow:op,wind:op*26});
  const T=t<34?t:t<54?34+(1-(1-(t-34)/20)**2)*10:44;const k=seg(t,34,54);rain(T,{n:210,len:lerp(80,0,k),a:lerp(.45,.62,k),bead:k,sl:.03});grade({v:.6,tint:op?'rgba(70,230,230,.25)':'rgba(40,70,140,.3)'})}},
{id:'09',len:108,fn(f,t){const w=E.io(seg(f,14,90));camOn({x:-10,y:lerp(-225,-430,E.io(seg(f,20,96))),z:lerp(1.0,.74,E.io(seg(f,10,96)))});
  stage(t,{noBeam:1,broken:0,behind(){ // the sea stands up
wave(t,w)}});
  const j=act(J,1,[[0,'kneel',-430,0],[8,'kneel',-430,0],[34,'stand',-430,0,'io'],[44,'stand',-430,0],[62,'raise',-430,-30,'io'],[108,'raise',-430,-60,'lin']],t,{glow:1});j.vy=t>30?14:0;j.vx=-10;
  const o=act(O,-1,[[0,'wide',330,0],[36,'wide',330,0],[50,'guard',350,0,'io'],[80,'guard',352,0],[92,'wind',376,0,'io'],[108,'wind',378,0]],t,{heat:1});o.hd-=26*seg(t,56,72,'io');shadow(o);shadow(j);
  for(let i=0;i<14;i++){const u=seg(t,30+i*2,100+i*2,'out'),x=-900+i*135+R(i)*60,y=-u*(120+R(i+8)*300);if(u>0){const a=i+t*.03;shape([[-34,-7],[30,-9],[36,6],[-30,8]].map(([p,q])=>[x+p*Math.cos(a)-q*Math.sin(a),y+p*Math.sin(a)+q*Math.cos(a)]),'#6b5a5c',{lw:3,smooth:false})}}
  for(let q=0;q<3;q++){const k=seg(t,34+q*6,66+q*6,'io');if(k>0){const P=[];for(let m=0;m<=18;m++){const a=t*.13+q*2.1+m*.27;P.push([j.x+Math.cos(a)*(130+q*36)*k,j.y-60-m*17*k-q*30+Math.sin(a)*34])}water(P,20,t)}}
  fig(j);fig(o);fist(o,t>84?46:28,t);camOff();rain(-Math.max(0,(t-6))*seg(t,6,50)*.45+44,{n:260,len:lerp(0,-46,seg(t,16,60)),a:.62,bead:1,sl:.03});grade({v:.5,tint:'rgba(60,220,225,.2)'})}},
{id:'10',len:104,ones:[[12,104]],fn(f,t){MODE=isImp(f,[[37,'k'],[38,'k'],[39,'w'],[40,'w'],[41,'k'],[82,'w'],[83,'k'],[84,'k']]);
  const push=lerp(0,150,E.in(seg(f,46,82)));
  const jk=[[0,'raise',-620,-60],[12,'castW',-640,0,'io'],[20,'wind',-655,0,'out'],[26,'dash',-560,0,'in'],[34,'dash',-240,-10,'lin'],[37,'punch',-150,0,'snap'],[104,'punch',-150,0]],ok=[[0,'wind',560,0],[18,'wind',590,0,'out'],[26,'dash',500,0,'in'],[34,'dash',280,-8,'lin'],[37,'punch',225,0,'snap'],[104,'punch',225,0]];
  const sk=f>=37&&f<82?9+E.in(seg(f,44,82))*14:0;camOn({x:lerp(-20,60,seg(f,37,82))+(R(f)-.5)*sk,y:-250+(R(f+5)-.5)*sk,z:f<37?lerp(.86,1.2,E.in(f/37)):lerp(1.55,1.2,seg(f,37,50,'out')),r:f>=37?lerp(-4,3,seg(f,37,82)):0});stage(t,{noBeam:1,behind(){wave(t,1)}});
  const j=act(J,1,jk,t,{glow:1}),o=act(O,-1,ok,t,{heat:1});if(f>=37){j.x+=push+(R(f)-.5)*5;o.x+=push+(R(f+4)-.5)*6;j.vx=f>44?26:0;o.vx=f>44?-18+push*.3:0}
  const cxp=(joint(j,'hF')[0]+joint(o,'hF')[0])/2,cyp=(joint(j,'hF')[1]+joint(o,'hF')[1])/2;
  if(f>=41&&MODE==='n'){const e=seg(f,41,48,'out');g.globalAlpha=.9*e;g.fillStyle='#0f5a70';g.fillRect(cxp-2600,-1500,2600,1500-HZ*0);g.fillStyle='#8c2a1c';g.fillRect(cxp,-1500,2600,1500);g.globalAlpha=1;
    g.save();g.beginPath();g.rect(cxp-2600,-1600,2600,2400);g.clip();radial(cxp,cyp,190,46,'#3fc6cf',f,.02);radial(cxp,cyp,300,30,'#c8fbf6',f+40,.008);g.restore();g.save();g.beginPath();g.rect(cxp,-1600,2600,2400);g.clip();radial(cxp,cyp,190,46,'#ff7a1f',f+9,.02);radial(cxp,cyp,300,30,'#ffe08a',f+70,.008);g.restore()}
  if(f<37){shadow(j);shadow(o)}
  if(f<37)for(let q=0;q<4;q++){const h=joint(j,'hF'),k=seg(f,2,20,'io'),P=[];for(let m=0;m<=16;m++){const u=m/16,a=f*.4+q*1.6+u*5;P.push([h[0]-u*(f>22?620:300)+Math.cos(a)*lerp(20,130,u)*k,h[1]-u*(f>22?90:420)+Math.sin(a)*lerp(20,150,u)*k])}water(P,34*k,f)}
  fig(o);fig(j);if(f>=24&&f<37){smear(O,-1,ok,t,3,'hF',60,'#ff8a2b')}
  const oh=joint(o,'hF');if(MODE==='n'||f<42)flame(oh[0]+(f<37?0:30),oh[1],f<37?54:44,1,-.35,t);
  if(f>=37){if(MODE!=='n')radial(cxp,cyp,250,44,'x',f,.03);const r=44+12*R(f)+seg(f,44,82,'in')*42;if(MODE==='n'){const P=[];for(let i=0;i<22;i++){const a=i/22*6.283,k=i%2?1:.62+.2*R(i+f);P.push([cxp+Math.cos(a)*r*1.7*k,cyp+Math.sin(a)*r*1.7*k])}shape(P,'#fff8df',{lw:6,smooth:false});ring(cxp,cyp,((f*17)%260)+120,8,'#fff',1)}splash(cxp-20,cyp,(f-37)%18,20,12,f/18|0);for(let i=0;i<8;i++){const a=(f*1.2+i*4)%18;puff(cxp+(R(i)-.5)*180,cyp-60-a*12,a,18,54,i*3+((f*1.2+i*4)/18|0),'#fff','#b8c3d6',7)}}
  camOff();if(f>=85){MODE='n';const u=seg(f,85,94,'out');g.fillStyle=`rgba(247,250,248,${Math.min(1,.35+u)})`;g.fillRect(0,0,W,H)}else if(MODE==='n'&&f<37)streaks(12,0,'rgba(190,240,240,.3)',f*3);grade({v:f>=85?0:.4})}},
{id:'11',len:150,fn(f,t){const up=E.io(seg(f,74,132));camOn({x:0,y:lerp(-215,-470,up),z:lerp(1.3,1.12,E.io(f/150))});stage(t,{sky:'dawn',noBeam:1,lx:480,broken:40});
  const o=act(O,-1,[[0,'sit',190,0],[150,'sit',190,0]],t,{heat:0}),j=act(J,1,[[0,'stand',-240,0],[26,'stand',-240,0],[40,'runA',-190,0,'io'],[52,'stand',-120,0,'io'],[62,'stand',-120,0],[78,'cast',-120,0,'io'],[150,'cast',-120,0]],t,{open:1});if(t<62)j.open=0;if(t>62){j.hF=[lerp(.02,.27,seg(t,62,76,'io')),lerp(.31,.12,seg(t,62,76,'io'))];j.hB=[.02,.3];j.hy=.46;j.ln=8;j.fF=[-.09,0];j.fB=[.1,0]}
  o.hd=lerp(16,-14,seg(t,48,60,'io'));j.vx=-8+Math.sin(t*.13)*4;shadow(o);shadow(j);
  fig(o);const h=joint(o,'hF');for(let i=0;i<2;i++){const a=(t*.7+i*20)%40;puff(h[0],h[1]-20-a*2.4,a,40,18,i*5,'#fff4ea','#cdb7b5',5)}fig(j);
  camOff();for(let i=0;i<22;i++){const x=R(i)*W+Math.sin(t*.05+i)*14,y=(R(i+40)*H-t*1.1+H)%H;g.fillStyle='rgba(255,246,225,.7)';g.beginPath();g.arc(x,y,2+R(i+7)*4,0,7);g.fill()}
  const a=E.io(seg(f,94,116));if(a>0){g.globalAlpha=a;g.fillStyle='#fff6e6';g.textAlign='center';g.font='800 150px "Inter Display","Inter",sans-serif';g.letterSpacing='26px';g.fillText('STILLWATER',W/2+13,250);g.letterSpacing='8px';g.font='500 34px "Inter",sans-serif';g.fillText('Juno Pell  ×  Orrin Kast',W/2+4,318);g.globalAlpha=1}
  if(f<18){g.fillStyle=`rgba(247,250,248,${1-E.io(f/18)})`;g.fillRect(0,0,W,H)}grade({v:.3,tint:'rgba(255,190,130,.18)'});if(f>138){g.fillStyle=`rgba(8,8,16,${(f-138)/11})`;g.fillRect(0,0,W,H)}}}];
let _s=0;for(const c of CUTS){c.start=_s;_s+=c.len}const TOTAL=_s;
function renderFrame(F){const c=CUTS.find(c=>F>=c.start&&F<c.start+c.len),f=F-c.start;const ones=(c.ones||[]).some(([a,b])=>f>=a&&f<b);const t=ones?f:f-(f%2);BOIL=ones?t:Math.floor(t/4)+c.start;MODE='n';g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.clearRect(0,0,W,H);c.fn(f,t);MODE='n';return c.id}
window.INFO={TOTAL,cuts:CUTS.map(c=>({id:c.id,start:c.start,len:c.len}))};
