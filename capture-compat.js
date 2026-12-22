// Real PCM fallback for browsers where AudioWorklet cannot deliver input.
// Used only with ScriptProcessorNode; no simulated samples or level meters.
export class PCMCollector {
 constructor(rate,send){
  this.rate=rate;this.send=send;this.count=0;this.recording=false;this.active=false;this.seq=0;this.total=0;this.pos=0;this.blockSize=4096;this.buf=[];this.max=0;this.expected=0;
 }
 command(m){
  if(m.type==='start'){
   this.expected=m.channels;this.max=m.maxFrames;this.total=0;this.seq=0;this.pos=0;this.buf=Array.from({length:m.channels},()=>new Float32Array(this.blockSize));this.recording=true;this.active=true;this.send({type:'started'});
  }else if(m.type==='pause'){this.flush();this.active=false;this.send({type:'paused'})}
  else if(m.type==='resume'&&this.recording){this.active=true;this.send({type:'resumed'})}
  else if(m.type==='stop'){this.finish('stop')}
 }
 flush(){
  if(!this.pos)return;
  const channels=this.buf.map(b=>b.slice(0,this.pos));
  this.send({type:'chunk',seq:this.seq++,frames:this.pos,channels});this.pos=0;
 }
 finish(reason){this.flush();this.active=false;this.recording=false;this.send({type:'finished',reason,frames:this.total})}
 process(channels){
  if(!channels.length||!channels[0]?.length)return;
  const n=channels[0].length,count=channels.length;
  if(count!==this.count){this.count=count;this.send({type:'format',channels:count,sampleRate:this.rate})}
  const levels=channels.map(data=>{let peak=0,sum=0;for(let i=0;i<data.length;i++){const x=data[i];peak=Math.max(peak,Math.abs(x));sum+=x*x}return{peak,rms:Math.sqrt(sum/data.length),clip:peak>=.999}});
  this.send({type:'meter',channels:count,levels});
  if(!this.active)return;
  if(count!==this.expected){this.finish('channel-change');return}
  let i=0;
  while(i<n&&this.active){
   const take=Math.min(n-i,this.blockSize-this.pos,this.max-this.total);
   if(take<=0){this.finish('limit');break}
   for(let c=0;c<count;c++)this.buf[c].set(channels[c].subarray(i,i+take),this.pos);
   i+=take;this.pos+=take;this.total+=take;
   if(this.pos===this.blockSize)this.flush();
   if(this.total>=this.max)this.finish('limit');
  }
 }
}
export function selectCompatChannels(settings){return settings?.channelCount===2?2:1}
export function readyState(rec){
 const capture=rec.state==='testing'&&rec.stream&&((rec.channels>=1&&rec.channels<=2&&['worklet','script'].includes(rec.backend))||rec.backend==='media');
 if(!capture)return {ready:false,reason:'input'};
 if(rec.videoEnabled&&!rec.videoStream)return {ready:false,reason:'camera'};
 if(rec.mode==='split'&&rec.backend!=='media'&&(!rec.testL||!rec.testR||rec.channels!==2))return {ready:false,reason:'split'};
 return {ready:true,reason:''};
}
