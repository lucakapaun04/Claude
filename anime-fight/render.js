// node render.js sheet <out.jpg-dir> f1,f2,...   |   node render.js film <out-dir> [workers]
const {chromium}=require('playwright'),fs=require('fs'),{spawn}=require('child_process'),path=require('path');
(async()=>{const[,,mode,out,arg]=process.argv;fs.mkdirSync(out,{recursive:true});const b=await chromium.launch();
const open=async()=>{const p=await b.newPage();p.on('pageerror',e=>{console.error('PAGE',e.message);process.exit(1)});await p.goto('file://'+path.join(__dirname,'index.html'));await p.evaluate(()=>document.fonts.ready);return p};
const grab=(p,f,q)=>p.evaluate(([f,q])=>{renderFrame(f);return document.getElementById('c').toDataURL('image/jpeg',q).slice(23)},[f,q]).then(s=>Buffer.from(s,'base64'));
const p0=await open();const info=await p0.evaluate(()=>INFO);
if(mode==='info')console.log(JSON.stringify(info));
else if(mode==='sheet'){for(const x of arg.split(',')){const[c,l]=x.split(':');const f=l===undefined?+c:info.cuts.find(k=>k.id===c).start+ +l;fs.writeFileSync(`${out}/${x.replace(':','_')}.jpg`,await grab(p0,f,.85))}}
else{const n=+arg||4,N=info.TOTAL,sz=Math.ceil(N/n);await Promise.all([...Array(n).keys()].map(async i=>{const p=await open();const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-r','24','-i','-','-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-r','24',`${out}/part${i}.mp4`],{stdio:['pipe','inherit','inherit']});for(let f=i*sz;f<Math.min(N,(i+1)*sz);f++)if(!ff.stdin.write(await grab(p,f,.96)))await new Promise(r=>ff.stdin.once('drain',r));ff.stdin.end();await new Promise(r=>ff.on('close',r))}));
fs.writeFileSync(`${out}/list.txt`,[...Array(n).keys()].map(i=>`file 'part${i}.mp4'`).join('\n'))}
await b.close()})();
