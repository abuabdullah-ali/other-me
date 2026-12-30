// Makes public/room/simple-*.webp, the finished pictures that simple.js uses, and
// prints the numbers for PROOFS in room.js. Needs Playwright, and the site running:
//   PT=8080 node scripts/room/simple.cjs
const {chromium}=require('playwright');const fs=require('fs');(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:900,height:900}});p.on('pageerror',e=>console.log(e.message));await p.goto('http://localhost:'+process.env.PT+'/no');
await p.setContent('<canvas id=c style="position:absolute;left:0;top:0;width:640px;height:720px"></canvas>');
const r=await p.evaluate(async()=>{const {createRoom}=await import('/room.js');const c=document.getElementById('c');const room=createRoom(c),gl=c.getContext('webgl2');
const tex=(r,g,b)=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([r,g,b,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);return t};
const city={photo:tex(0,0,0),scene:tex(0,0,255),shape:1.5,focus:.5,evening:0};const im=(s)=>new Promise(d=>{const i=new Image();i.onload=()=>d(i);i.src=s});const out={};
await Promise.all([-1,0,1,2,3,4,5].map(s=>room.load(s)));
for(const st of [-1,0,1,2,3,4,5])for(const [n,clock,lamp] of [['day',.4,0],['night',.95,1]]){
const base={city,nextCity:null,slide:0,air:{cloud:.3,rain:0,snow:0,fog:0},life:1,flash:0,next:0,mix:0};
const other={...base,stage:st<0?0:-1,lamp:0},me={...base,stage:st,lamp:st<0||st>3?0:lamp};
room.draw([other,me],clock,0,{only:true});
const k=document.createElement('canvas');k.width=640;k.height=720;const x=k.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0,640,720);
const d=x.getImageData(0,0,640,720);
if(st>=0){x.setTransform(-1,0,0,1,640,0);x.drawImage(await im(`/room/${st}-glass.webp`),0,0,640,720);const g=x.getImageData(0,0,640,720).data;for(let i=0;i<d.data.length;i+=4){const a=1-g[i]/255;d.data[i+3]=Math.round(a*255);if(a>.05)for(let j=0;j<3;j++)d.data[i+j]=Math.min(255,d.data[i+j]/Math.max(a,.5));}}
x.setTransform(1,0,0,1,0,0);x.putImageData(d,0,0);out[`${st<0?'wall':st}-${n}`]=k.toDataURL('image/webp',.86)}
const seen=[];await room.check(s=>seen.push(s));return {out,seen}});
for(const [n,d] of Object.entries(r.out)){fs.writeFileSync(`public/room/simple-${n}.webp`,Buffer.from(d.split(',')[1],'base64'))}
console.log(JSON.stringify(r.seen));await b.close()})()
