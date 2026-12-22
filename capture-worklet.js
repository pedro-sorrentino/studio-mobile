class StudioCapture extends AudioWorkletProcessor {
 constructor(){
  super();this.active=false;this.take=false;this.count=0;this.seq=0;this.pos=0;this.arr=[];this.total=0;this.last=0;this.max=0;this.expected=0;this.peak=[];this.sq=[];this.n=0;this.bufSize=4096;
  this.port.onmessage=({data:m})=>{
   if(m.type==='start'){this.seq=0;this.pos=0;this.total=0;this.expected=m.channels;this.max=m.maxFrames;this.active=true;this.take=true;this.arr=Array.from({length:m.channels},()=>new Float32Array(this.bufSize));this.port.postMessage({type:'started'});}
   if(m.type==='pause'){this.flush();this.active=false;this.port.postMessage({type:'paused'});}
   if(m.type==='resume'&&this.take){this.active=true;this.port.postMessage({type:'resumed'});}
   if(m.type==='stop'){this.finish('stop');}
  };
 }
 flush(){
  if(!this.pos)return;
  const channels=this.arr.map(x=>x.slice(0,this.pos));
  this.port.postMessage({type:'chunk',seq:this.seq++,frames:this.pos,channels},channels.map(x=>x.buffer));
  this.pos=0;
 }
 finish(reason){
  this.flush();this.active=false;this.take=false;
  this.port.postMessage({type:'finished',reason,frames:this.total});
 }
 process(inputs,outputs){
  const inCh=inputs[0]||[],out=outputs[0]||[];
  for(const a of out)a.fill(0);
  if(inCh.length){
   const count=inCh.length,n=inCh[0].length;
   if(this.count!==count){this.count=count;this.peak=Array(count).fill(0);this.sq=Array(count).fill(0);this.n=0;this.port.postMessage({type:'format',channels:count,sampleRate});}
   for(let c=0;c<count;c++){const d=inCh[c];let peak=this.peak[c],sq=this.sq[c];for(let i=0;i<n;i++){const v=d[i];peak=Math.max(peak,Math.abs(v));sq+=v*v}this.peak[c]=peak;this.sq[c]=sq}
   this.n+=n;
   if(this.n>=sampleRate/20){
    this.port.postMessage({type:'meter',channels:count,levels:this.peak.map((p,c)=>({peak:p,rms:Math.sqrt(this.sq[c]/this.n),clip:p>=.999}))});
    this.peak.fill(0);this.sq.fill(0);this.n=0;
   }
   if(this.active&&count!==this.expected){this.finish('channel-change');return true;}
   if(this.active){
    let i=0;
    while(i<n&&this.active){
     const take=Math.min(n-i,this.bufSize-this.pos,this.max-this.total);
     if(take<=0){this.finish('limit');break}
     for(let c=0;c<count;c++)this.arr[c].set(inCh[c].subarray(i,i+take),this.pos);
     i+=take;this.pos+=take;this.total+=take;if(this.pos===this.bufSize)this.flush();
     if(this.total>=this.max){this.finish('limit');break}
    }
   }
  }
  return true;
 }
}
registerProcessor('studio-capture',StudioCapture);
