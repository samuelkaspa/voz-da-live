const http=require('http'),fs=require('fs'),path=require('path');
const {WebSocketServer}=require('ws');
const {TikTokLiveConnection,WebcastEvent}=require('tiktok-live-connector');
const {MsEdgeTTS,OUTPUT_FORMAT}=require('msedge-tts');
const esc=s=>s.replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=v=>{v=Math.max(-50,Math.min(100,parseInt(v)||0));return (v<0?'':'+')+v};
const MIDIA=path.join(__dirname,'midia'),telas=new Set();
fs.mkdirSync(MIDIA,{recursive:true});
const TIPOS={'.mp3':'audio/mpeg','.mp4':'video/mp4'};
const mesmaOrigem=req=>{try{return !req.headers.origin||new URL(req.headers.origin).host===req.headers.host}catch{return false}};
const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x');
  if(u.pathname==='/upload'&&req.method==='POST'){
    const nome=path.basename(u.searchParams.get('n')||'').replace(/[^\w.\- ]/g,'_');
    if(!mesmaOrigem(req)||!TIPOS[path.extname(nome).toLowerCase()]){res.writeHead(403);return res.end()}
    const partes=[];let total=0;
    req.on('data',d=>{total+=d.length;if(total>50e6)req.destroy();else partes.push(d)});
    req.on('end',()=>{const final=Date.now()+'-'+nome;fs.writeFileSync(path.join(MIDIA,final),Buffer.concat(partes));res.end(final)});
    return;
  }
  if(u.pathname.startsWith('/midia/')){
    let f;try{f=path.basename(decodeURIComponent(u.pathname))}catch{f=''}
    const p=path.join(MIDIA,f),tipo=TIPOS[path.extname(f).toLowerCase()];
    if(!tipo||!fs.existsSync(p)){res.writeHead(404);return res.end()}
    res.writeHead(200,{'Content-Type':tipo});return fs.createReadStream(p).pipe(res);
  }
  if(u.pathname==='/tts'){
    try{
      const q=u.searchParams,t=new MsEdgeTTS();
      await t.setMetadata(q.get('v')||'pt-BR-FranciscaNeural',OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      const {audioStream}=t.toStream(esc((q.get('t')||'').slice(0,500)),{rate:num(q.get('r'))+'%',pitch:num(q.get('p'))+'Hz'});
      const parts=[];
      audioStream.on('data',d=>parts.push(d));
      audioStream.on('end',()=>{res.writeHead(200,{'Content-Type':'audio/mpeg'});res.end(Buffer.concat(parts));t.close()});
      audioStream.on('error',()=>{res.writeHead(500);res.end()});
    }catch(e){console.log('TTS:',e.message||e);res.writeHead(500);res.end()}
    return;
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
  res.end(fs.readFileSync(path.join(__dirname,'index.html')));
});
new WebSocketServer({server}).on('connection',(ws,req)=>{
  if(!mesmaOrigem(req))return ws.close();
  if(req.url==='/overlay'){telas.add(ws);ws.on('close',()=>telas.delete(ws));return}
  let live;
  const send=o=>ws.readyState===1&&ws.send(JSON.stringify(o));
  const stop=()=>{if(live){live.disconnect();live=null}};
  const ev=(tipo,d,texto='',extra={})=>send({...extra,tipo,nome:d.user?.nickname||d.user?.uniqueId||d.user?.displayId||'alguém',texto});
  ws.on('message',async m=>{
    let msg;try{msg=JSON.parse(m)}catch{return}
    if(msg.overlay){for(const t of telas)if(t.readyState===1)t.send(JSON.stringify(msg.overlay));return}
    stop(); if(!msg.user)return send({tipo:'status',texto:'Desconectado'});
    const c=live=new TikTokLiveConnection(msg.user);
    c.on(WebcastEvent.CHAT,d=>ev('chat',d,d.comment||d.content||''));
    c.on(WebcastEvent.GIFT,d=>{
      const g=d.giftDetails||d.gift||{};
      if(g.giftType===1&&!d.repeatEnd)return;
      const gift=g.giftName||g.name||d.giftName||'presente',qtd=d.repeatCount||1;
      const img=g.giftImage?.url?.[0]||g.giftImage?.urlList?.[0]||g.image?.urlList?.[0]||g.image?.url?.[0]||d.giftPictureUrl||'';
      ev('presente',d,qtd+' '+gift,{gift,qtd,img,moedas:(g.diamondCount||d.diamondCount||0)*qtd});
    });
    c.on(WebcastEvent.LIKE,d=>ev('like',d,'',{qtd:Number(d.likeCount||d.count)||1,id:d.user?.uniqueId||d.user?.displayId||d.user?.userId}));
    c.on(WebcastEvent.FOLLOW,d=>ev('seguiu',d));
    c.on(WebcastEvent.MEMBER,d=>ev('entrou',d));
    c.on(WebcastEvent.STREAM_END,()=>send({tipo:'status',texto:'A live terminou'}));
    try{await c.connect();send({tipo:'status',texto:'Conectado em @'+msg.user,ok:true});
      try{const r=await c.fetchAvailableGifts(),l=Array.isArray(r)?r:r?.gifts||r?.data?.gifts||[];send({tipo:'lista',nomes:l.map(x=>x.name||x.giftName).filter(Boolean)})}catch(e){console.log('Lista de presentes:',e.message||e)}}
    catch(e){console.log(e);send({tipo:'status',texto:'Não conectou. Confira o nome e se a live está no ar.'})}
  });
  ws.on('close',stop);
});
server.listen(3000,process.env.HOST||'127.0.0.1',()=>console.log('Abra http://localhost:3000'));
