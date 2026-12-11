// Bingo Quiz - server không cần cài thư viện nào: chỉ cần Node.js. Chạy: node server.js
const http=require('http'),fs=require('fs'),os=require('os'),path=require('path');
const PORT=+process.env.PORT||3000,KEY=process.env.HOST_KEY||Math.random().toString(36).slice(2,6);
const Q=JSON.parse(fs.readFileSync(path.join(__dirname,'questions.json'),'utf8'));
const QT=30000,PT=15000,MAXW=5; // 30s/câu, 15s chọn số, 5 người nhận quà
const L=[];for(let i=0;i<5;i++)L.push([0,1,2,3,4].map(j=>i*5+j),[0,1,2,3,4].map(j=>j*5+i));
L.push([0,6,12,18,24],[4,8,12,16,20]);
const nlines=(c,d)=>L.filter(l=>l.every(i=>d.includes(c[i]))).length;
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const nums=()=>[...Array(25)].map((_,i)=>i+1);
const allDone=()=>Object.keys(G.pl).every(i=>G.pl[i].rank||G.ans[i]!==undefined); // người đã Bingo không cần trả lời nữa
let G,clients=new Set();
function reset(){if(G)clearTimeout(G.timer);G={ph:'lobby',q:-1,pl:{},called:[],ans:{},rank:[],picks:[],pi:0,tEnd:0,win:[],timer:0,correct:-1};push()}
function startQ(){clearTimeout(G.timer);G.q++;if(G.q>=Q.length||G.called.length>=25)return end();
  Object.assign(G,{ph:'question',ans:{},rank:[],correct:-1,tEnd:Date.now()+QT});G.timer=setTimeout(endQ,QT);push()}
function endQ(){clearTimeout(G.timer);G.correct=Q[G.q].a;const n=Math.min(3,25-G.called.length);
  G.picks=G.rank.slice(0,n).reverse(); // hạng chậm nhất chọn trước, nhanh nhất chọn cuối
  G.pi=0;nextPick()}
function nextPick(){clearTimeout(G.timer);
  if(G.pi>=G.picks.length){G.ph='between';G.tEnd=0;return push()}
  G.ph='pick';G.tEnd=Date.now()+PT;const id=G.picks[G.pi];if(G.pl[id].rank)return doPick(id,0); // người đã Bingo: tự bốc số ngẫu nhiên, nhường lượt
  G.timer=setTimeout(()=>doPick(id,0),PT);push()}
function doPick(pid,n){if(G.ph!=='pick'||G.picks[G.pi]!==pid)return;
  if(!n||n<1||n>25||G.called.includes(n)){const r=nums().filter(x=>!G.called.includes(x));n=r[Math.random()*r.length|0]}
  G.called.push(n);G.pi++;nextPick()}
function end(){clearTimeout(G.timer);G.ph='end';G.tEnd=0;push()}
function view(pid,host){
  const nm=id=>G.pl[id]?{n:G.pl[id].name,t:G.pl[id].team}:null,p=G.pl[pid],ph=G.ph;
  const s={ph,qi:G.q,total:Q.length,left:Math.max(0,G.tEnd-Date.now()),called:G.called,np:Object.keys(G.pl).length,win:G.win.map(nm),max:MAXW,correct:G.correct};
  if(['question','pick','between'].includes(ph))s.q={t:Q[G.q].t,o:Q[G.q].o};
  if(ph==='question'){s.na=Object.keys(G.ans).length;s.nc=G.rank.length}
  if(ph==='pick'||ph==='between')s.fast=G.rank.slice(0,3).map(nm);
  if(ph==='pick'){s.picker=nm(G.picks[G.pi]);s.order=G.picks.map(nm);s.pi=G.pi}
  if(host&&ph==='lobby')s.names=Object.values(G.pl).map(x=>({n:x.name,t:x.team}));
  s.me=p?{n:p.name,t:p.team,card:p.card,ans:G.ans[pid]??null,rank:p.rank,turn:ph==='pick'&&G.picks[G.pi]===pid}:null;
  return s}
function push(){clients.forEach(send)}
function send(c){try{c.res.write('data: '+JSON.stringify(view(c.pid,c.host))+'\n\n')}catch(e){}}
setInterval(()=>clients.forEach(c=>{try{c.res.write(': ka\n\n')}catch(e){}}),15000);
const body=req=>new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{try{r(JSON.parse(d))}catch{r({})}})});
function lan(){for(const a of Object.values(os.networkInterfaces()).flat())if(a.family==='IPv4'&&!a.internal)return a.address;return'localhost'}
const PUB=process.env.PUBLIC_URL||`http://${lan()}:${PORT}`;
const FILES={'/play':'play.html','/host':'host.html','/qrcode.js':'qrcode.js'};
reset();
http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x'),P=u.pathname,json=(o,c=200)=>{res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
  if(req.method==='POST'){
    const b=await body(req),pid=b.pid,p=G.pl[pid];
    if(P==='/join'){
      if(G.ph!=='lobby')return json({m:'Game đã bắt đầu, không thể vào thêm'});
      const name=String(b.name||'').trim().slice(0,30),team=String(b.team||'').trim().slice(0,20);
      if(!name||!team)return json({m:'Hãy nhập đủ Họ tên và Tổ'});
      const id=Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-3);
      G.pl[id]={name,team,card:shuffle(nums()),rank:0,cool:0};push();return json({pid:id})}
    if(P==='/answer'){
      const o=+b.o;if(!p||G.ph!=='question'||G.ans[pid]!==undefined||p.rank||!(o>=0&&o<4))return json({ok:0});
      G.ans[pid]=o;if(o===Q[G.q].a)G.rank.push(pid);
      if(G.rank.length>=3||allDone())endQ();else push();return json({ok:1})}
    if(P==='/pick'){doPick(pid,+b.n);return json({ok:1})}
    if(P==='/bingo'){
      if(!p||p.rank||G.ph==='lobby'||G.ph==='end')return json({ok:0,m:'Không thể bấm lúc này'});
      if(Date.now()<p.cool)return json({ok:0,m:'Chờ vài giây rồi thử lại'});
      if(nlines(p.card,G.called)>=3){G.win.push(pid);p.rank=G.win.length;if(G.win.length>=MAXW)end();else if(G.ph==='pick'&&G.picks[G.pi]===pid)doPick(pid,0);else if(G.ph==='question'&&allDone())endQ();else push();return json({ok:1,m:'🎉 BINGO!'})}
      p.cool=Date.now()+3000;return json({ok:0,m:'❌ Chưa đủ 3 hàng!'})}
    if(P==='/h'){
      if(b.k!==KEY)return json({m:'Sai khóa host'},403);
      if(b.a==='next'&&((G.ph==='lobby'&&Object.keys(G.pl).length)||G.ph==='between'))startQ();
      if(b.a==='endq'&&G.ph==='question')endQ();
      if(b.a==='reset')reset();return json({ok:1})}
    return json({},404)}
  if(P==='/ev'){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive','X-Accel-Buffering':'no'});
    const c={res,pid:u.searchParams.get('pid'),host:u.searchParams.get('k')===KEY};
    clients.add(c);req.on('close',()=>clients.delete(c));return send(c)}
  if(P==='/info'){const h=req.headers.host||'',pr=String(req.headers['x-forwarded-proto']||'http').split(',')[0];return json({url:(process.env.PUBLIC_URL||/^(localhost|127\.)/.test(h)?PUB:pr+'://'+h)+'/play'})}
  if(P==='/'){res.writeHead(302,{Location:'/play'});return res.end()}
  const f=FILES[P];if(!f){res.writeHead(404);return res.end('404')}
  res.writeHead(200,{'Content-Type':f.endsWith('.js')?'text/javascript':'text/html; charset=utf-8'});
  res.end(fs.readFileSync(path.join(__dirname,'public',f)))
}).listen(PORT,'0.0.0.0',()=>{
  console.log('\n=== BINGO QUIZ ===\nMở trang điều khiển (host) trên máy này:\n  http://localhost:'+PORT+'/host?k='+KEY+'\nNgười chơi quét mã QR (hoặc vào): '+PUB+'/play\n');
});
