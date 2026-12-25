import {forChunks} from './storage.js?v=1.1.0';
export const Colors={voice:'#58bdec',guitar:'#52e0bd',audio:'#b194f2'};
export const MAX_SECONDS=300;
export const uid=()=>crypto.randomUUID();
export const clamp=(n,min,max)=>Math.min(max,Math.max(min,Number(n)||0));
export const db=x=>20*Math.log10(Math.max(.000001,x));
export const timecode=s=>{s=Math.max(0,Number(s)||0);const ms=Math.floor(s*10)%10;return [Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(x=>String(x).padStart(2,'0')).join(':')+'.'+ms};
export const prettyTime=s=>{s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
export const defaultFX=()=>({preset:'Original',intensity:1,bypass:false,eq:[0,0,0,0,0],highPass:25,presence:0,brightness:0,resonance:0,compression:0,threshold:-22,ratio:3,attack:12,release:150,gate:0,gateThreshold:-52,deess:0,deessFreq:6500,reverb:0,room:1.2,delay:0,delayTime:180,feedback:18,saturation:0,off:{}});
const preset=(name,eq,hp,comp,rev,de=0,sat=0)=>({...defaultFX(),preset:name,eq,highPass:hp,compression:comp,reverb:rev,deess:de,saturation:sat});
export const PRESETS={
 voice:[preset('Voz de estúdio',[-2,-1,0,2,1],80,.42,.11,.22),preset('Voz suave',[-1,1,0,-2,-2],70,.25,.07,.18),preset('Voz encorpada',[1,2,0,1,0],65,.35,.08,.12),preset('Voz cristalina',[-2,-2,0,2,3],90,.28,.06,.3),preset('Voz aconchegante',[1,2,0,-1,-2],65,.32,.1,.14,.09),preset('Voz profunda',[2,2,-1,0,-1],55,.4,.08),preset('Voz ambiente',[-1,0,0,1,0],75,.22,.32),preset('Voz de estúdio profissional',[-2,-1,1,2,1],85,.55,.14,.4,.05),preset('Voz ao vivo',[-2,-1,1,3,0],100,.52,.06,.2),preset('Voz seca',[0,0,0,0,0],35,0,0)],
 guitar:[preset('Violão de estúdio',[-1,-2,0,2,1],70,.24,.13),preset('Violão encorpado',[2,1,0,1,0],55,.28,.1),preset('Violão cristalino',[-2,-2,0,2,3],85,.22,.11),preset('Violão suave',[0,1,0,-2,-2],65,.19,.09),preset('Violão profundo',[3,1,-1,0,-1],45,.25,.12),preset('Violão ambiente',[-1,-1,0,1,1],65,.16,.32),preset('Violão profissional',[-2,-2,1,2,1],75,.35,.15),preset('Violão natural',[0,0,0,0,0],25,0,0)]
};
export function makeTrack(name,kind,source,duration){return {id:uid(),name,kind,source,volume:.8,pan:0,mute:false,solo:false,fx:defaultFX(),clips:[{id:uid(),start:0,length:duration,pos:0,fadeIn:0,fadeOut:0}]}}
export const duration=p=>Math.max(0,...p.tracks.flatMap(t=>t.clips.map(c=>c.pos+c.length)));
export function initTracks(p){const d=p.frames/p.rate;p.tracks=p.mode==='split'&&p.channels===2?[makeTrack('Voz','voice',p.swap?1:0,d),makeTrack('Violão','guitar',p.swap?0:1,d)]:[makeTrack(p.channels===2?'Estéreo original':'Áudio mono','audio',p.channels===2?'stereo':0,d)];return p}
export async function loadPCM(p,context){
 if(!p.frames||!p.rate||p.channels<1)throw new Error('Projeto sem áudio.');
 const channels=Array.from({length:p.channels},()=>new Float32Array(p.frames));let pos=0;
 await forChunks(p.id,c=>{if(c.channels.length!==p.channels||pos+c.frames>p.frames)throw new Error('Bloco incompatível.');for(let i=0;i<channels.length;i++)channels[i].set(c.channels[i],pos);pos+=c.frames});
 if(pos!==p.frames)throw new Error('O armazenamento não contém todas as amostras previstas.');
 const result={channels,rate:p.rate,frames:p.frames};
 return result;
}
export function waveform(data,bins=200){
 const counts=new Float32Array(bins);if(!data?.length)return counts;
 for(let i=0;i<data.length;i++){let idx=Math.min(bins-1,Math.floor(i/data.length*bins));counts[idx]=Math.max(counts[idx],Math.abs(data[i]))}return counts;
}
export function waveformSegment(data,start,end,bins=160){
 if(!data?.length)return new Float32Array(bins);const from=Math.floor(clamp(start,0,data.length)),to=Math.floor(clamp(end,from,data.length));
 return waveform(data.subarray(from,to),bins);
}
function bufferFor(ctx,pcm,source,cache){
 if(cache.has(source))return cache.get(source);
 const values=source==='stereo'?pcm.channels:[pcm.channels[source]];
 if(values.some(v=>!v))throw new Error('Canal de origem indisponível.');
 const b=ctx.createBuffer(values.length,pcm.frames,pcm.rate);
 for(let c=0;c<values.length;c++)b.copyToChannel(values[c],c);
 cache.set(source,b);return b;
}
const set=(param,val,ctx)=>{if(param)try{if(ctx.currentTime===0)param.setValueAtTime(val,0);else param.setTargetAtTime(val,ctx.currentTime,.012)}catch{param.value=val}};
function impulse(ctx,seconds){
 seconds=clamp(seconds,.2,3);const frames=Math.round(ctx.sampleRate*seconds),b=ctx.createBuffer(2,frames,ctx.sampleRate);
 for(let ch=0;ch<2;ch++){const a=b.getChannelData(ch);let seed=123456789+ch*7877;for(let i=0;i<frames;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;a[i]=(seed/2147483648-1)*Math.pow(1-i/frames,3.5)*.55}}return b;
}
function splitWet(ctx,input,effect){
 const dry=ctx.createGain(),wet=ctx.createGain(),out=ctx.createGain();input.connect(dry).connect(out);input.connect(effect);effect.connect(wet).connect(out);return{dry,wet,out,effect};
}
function curve(drive){
 const x=new Float32Array(2048),gain=1+drive*12,norm=Math.tanh(gain);
 for(let i=0;i<x.length;i++)x[i]=Math.tanh(gain*(i/(x.length-1)*2-1))/norm;
 return x;
}
const moduleURL=new URL('./dynamics-worklet.js',import.meta.url).href;
export class MixGraph{
 constructor(ctx,p,pcm){this.ctx=ctx;this.p=p;this.pcm=pcm;this.chains=new Map();this.sources=[];this.buffers=new Map()}
 async setup(){
  const ctx=this.ctx;
  if(ctx.audioWorklet)try{await ctx.audioWorklet.addModule(moduleURL);this.custom=true}catch(e){this.custom=false}
  this.masterInput=ctx.createGain();this.masterVolume=ctx.createGain();this.limiter=ctx.createDynamicsCompressor();this.masterMeter=ctx.createAnalyser();this.masterMeter.fftSize=1024;
  this.clipGuard=ctx.createWaveShaper();const guard=new Float32Array(2048);for(let i=0;i<guard.length;i++)guard[i]=clamp(i/(guard.length-1)*2-1,-.985,.985);this.clipGuard.curve=guard;
  this.masterDry=ctx.createGain();this.masterWet=ctx.createGain();this.masterVolume.connect(this.masterDry).connect(this.masterMeter);this.masterVolume.connect(this.limiter).connect(this.clipGuard).connect(this.masterWet).connect(this.masterMeter);this.masterInput.connect(this.masterVolume);
  this.limiter.threshold.value=-1;this.limiter.knee.value=0;this.limiter.ratio.value=20;this.limiter.attack.value=.001;this.limiter.release.value=.08;
  this.masterMeter.connect(ctx.destination);
  for(const t of this.p.tracks)this.createChain(t);
  this.apply(this.p);
 }
 createChain(t){
  const c=this.ctx,input=c.createGain();let entry=input,merger=null,prev=input;
  // Each numeric source is one independently recorded microphone. Feed its
  // original PCM at unity into BOTH channels before all effects; no equal-power
  // mono panner (-3 dB), no mix with the other microphone, no extra PCM copy.
  if(t.source!=='stereo'){
   entry=c.createGain();entry.channelCount=1;entry.channelCountMode='explicit';entry.channelInterpretation='discrete';
   merger=c.createChannelMerger(2);
   entry.connect(merger,0,0);entry.connect(merger,0,1);merger.connect(input);
  }
  let dyn=null;if(this.custom){dyn=new AudioWorkletNode(c,'studio-dynamics',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',channelInterpretation:'speakers'});prev.connect(dyn);prev=dyn}
  const filters=[['highpass',30],['lowshelf',100],['peaking',250],['peaking',1000],['peaking',3000],['highshelf',9000],['peaking',4000],['highshelf',8000],['peaking',180]].map(([type,f])=>{const x=c.createBiquadFilter();x.type=type;x.frequency.value=f;x.Q.value=type==='highpass'?.707:1.1;prev.connect(x);prev=x;return x});
  const comp=c.createDynamicsCompressor(),compressor=splitWet(c,prev,comp);prev=compressor.out;
  const shaper=c.createWaveShaper();shaper.oversample='2x';shaper.curve=curve(0);const sat=splitWet(c,prev,shaper);prev=sat.out;
  const delay=c.createDelay(1.5),feedback=c.createGain();delay.connect(feedback).connect(delay);const echo=splitWet(c,prev,delay);prev=echo.out;
  const conv=c.createConvolver();conv.buffer=impulse(c,1.2);const reverb=splitWet(c,prev,conv);prev=reverb.out;
  const direct=c.createGain(),processed=c.createGain(),volume=c.createGain(),pan=t.source==='stereo'?c.createStereoPanner():null,meter=c.createAnalyser();
  meter.fftSize=1024;input.connect(direct).connect(volume);prev.connect(processed).connect(volume);
  if(pan)volume.connect(pan).connect(meter);else volume.connect(meter);
  meter.connect(this.masterInput);
  this.chains.set(t.id,{entry,merger,input,dyn,filters,comp,compressor,sat,shaper,echo,delay,feedback,reverb,conv,direct,processed,volume,pan,meter,room:1.2,drive:0});
 }
 apply(p){
  this.p=p;const c=this.ctx,solo=p.tracks.some(t=>t.solo);
  set(this.masterVolume.gain,p.master??.85,c);set(this.masterDry.gain,p.limiter?0:1,c);set(this.masterWet.gain,p.limiter?1:0,c);
  for(const t of p.tracks){
   const chain=this.chains.get(t.id);if(!chain)continue;const f={...defaultFX(),...t.fx},strength=f.bypass?0:f.intensity,amount=k=>f.off?.[k]?0:strength*(f[k]||0),mix=(o,v)=>{set(o.wet.gain,v,c);set(o.dry.gain,1-v,c)};
   if(chain.dyn){set(chain.dyn.parameters.get('gate'),amount('gate'),c);set(chain.dyn.parameters.get('gateThreshold'),f.gateThreshold,c);set(chain.dyn.parameters.get('deess'),amount('deess'),c);set(chain.dyn.parameters.get('deessFreq'),Math.min(f.deessFreq,c.sampleRate*.44),c)}
   else if(amount('gate')||amount('deess'))throw new Error('O navegador não permite o processamento dinâmico. Desative Gate e De-esser e tente novamente.');
   set(chain.direct.gain,f.bypass?1:0,c);set(chain.processed.gain,f.bypass?0:1,c);const eq=f.off?.eq?0:strength;set(chain.filters[0].frequency,20+(f.highPass-20)*eq,c);for(let n=0;n<5;n++)set(chain.filters[n+1].gain,(f.eq[n]||0)*eq,c);set(chain.filters[6].gain,f.presence*eq,c);set(chain.filters[7].gain,f.brightness*eq,c);set(chain.filters[8].gain,f.resonance*eq,c);
   const comp=amount('compression');mix(chain.compressor,comp);set(chain.comp.threshold,f.threshold,c);set(chain.comp.ratio,f.ratio,c);set(chain.comp.attack,f.attack/1000,c);set(chain.comp.release,f.release/1000,c);
   const sat=amount('saturation');if(Math.abs(chain.drive-sat)>.025){chain.shaper.curve=curve(sat);chain.drive=sat}mix(chain.sat,sat*.48);
   mix(chain.echo,amount('delay')*.55);set(chain.delay.delayTime,f.delayTime/1000,c);set(chain.feedback.gain,amount('delay')?Math.min(.65,f.feedback/100):0,c);
   if(Math.abs(chain.room-f.room)>.15){chain.conv.buffer=impulse(c,f.room);chain.room=f.room}mix(chain.reverb,amount('reverb')*.8);
   set(chain.volume.gain,t.mute||(solo&&!t.solo)?0:t.volume,c);if(chain.pan)set(chain.pan.pan,t.pan,c);
  }
 }
 schedule(from=0,anchor=this.ctx.currentTime+.07){
  for(const t of this.p.tracks){
   const chain=this.chains.get(t.id),buffer=bufferFor(this.ctx,this.pcm,t.source,this.buffers);
   for(const clip of t.clips){
    const elapsed=Math.max(0,from-clip.pos),len=Math.min(clip.length-elapsed,buffer.duration-clip.start-elapsed);if(!(len>0))continue;
    const when=anchor+Math.max(0,clip.pos-from),src=this.ctx.createBufferSource(),gain=this.ctx.createGain();src.buffer=buffer;src.connect(gain).connect(chain.entry);
    const env=x=>Math.max(0,Math.min(1,clip.fadeIn>0?x/clip.fadeIn:1,clip.fadeOut>0?(clip.length-x)/clip.fadeOut:1));
    gain.gain.setValueAtTime(env(elapsed),when);
    const points=[clip.fadeIn,clip.length-clip.fadeOut,elapsed+len].filter(x=>x>elapsed&&x<=elapsed+len).sort((a,b)=>a-b);
    for(const x of points)gain.gain.linearRampToValueAtTime(env(x),when+x-elapsed);
    src.start(when,clip.start+elapsed,len);this.sources.push(src);
   }
  }
  return anchor;
 }
 stop(){for(const s of this.sources){try{s.stop()}catch{}}this.sources=[]}
 meter(which){
  const a=which==='master'?this.masterMeter:this.chains.get(which)?.meter;if(!a)return {rms:0,peak:0,clip:false};
  const x=new Float32Array(a.fftSize);a.getFloatTimeDomainData(x);let sum=0,peak=0;for(const v of x){sum+=v*v;peak=Math.max(peak,Math.abs(v))}return{peak,rms:Math.sqrt(sum/x.length),clip:peak>=.999};
 }
}
export async function offlineMix(p,pcm){
 const tail=p.tracks.some(t=>!t.fx.bypass&&t.fx.intensity&&(t.fx.reverb>0&&!t.fx.off?.reverb||t.fx.delay>0&&!t.fx.off?.delay))?2:0;
 const seconds=duration(p)+tail;if(!(seconds>0))throw new Error('Projeto sem clipes.');if(seconds>MAX_SECONDS+30)throw new Error('A mixagem excede o limite seguro desta versão web. Reduza a duração da timeline.');
 const ctx=new OfflineAudioContext(2,Math.ceil(seconds*p.rate),p.rate),g=new MixGraph(ctx,p,pcm);await g.setup();g.schedule(0,0);return ctx.startRendering();
}
function header(ch,frames,rate,bits){
 const buf=new ArrayBuffer(44),v=new DataView(buf),n=frames*ch*(bits/8),str=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
 str(0,'RIFF');v.setUint32(4,36+n+(n%2),true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,ch,true);v.setUint32(24,rate,true);v.setUint32(28,rate*ch*bits/8,true);v.setUint16(32,ch*bits/8,true);v.setUint16(34,bits,true);str(36,'data');v.setUint32(40,n,true);return buf;
}
function encodePart(arr,offset,count,bits){
 const n=arr.length,bps=bits/8,buf=new ArrayBuffer(count*n*bps),v=new DataView(buf);let p=0;
 for(let i=offset;i<offset+count;i++)for(let c=0;c<n;c++){let x=clamp(arr[c][i],-1,1);if(bits===16){v.setInt16(p,x<0?Math.round(x*32768):Math.round(x*32767),true);p+=2}else{const d=x<0?Math.round(x*8388608):Math.round(x*8388607);v.setUint8(p,d&255);v.setUint8(p+1,(d>>8)&255);v.setUint8(p+2,(d>>16)&255);p+=3}}return buf;
}
export function wavBlob(arr,rate,bits=24){const frames=arr[0].length,parts=[header(arr.length,frames,rate,bits)];for(let i=0;i<frames;i+=16384)parts.push(encodePart(arr,i,Math.min(16384,frames-i),bits));if((frames*arr.length*(bits/8))%2)parts.push(new Uint8Array(1));return new Blob(parts,{type:'audio/wav'})}
export function sourceWavChannels(channels,source,stereoOutput=false){
 if(source==='stereo'){
  if(stereoOutput&&channels.length===1)return [channels[0],channels[0]];
  return channels;
 }
 const input=channels[source];if(!input)throw new Error('Canal de origem indisponível.');
 return stereoOutput?[input,input]:[input];
}
export async function originalWav(p,source,bits=24,stereoOutput=false){
 const ch=stereoOutput?2:source==='stereo'?p.channels:1,parts=[header(ch,p.frames,p.rate,bits)];let frames=0;
 await forChunks(p.id,c=>{const channels=sourceWavChannels(c.channels,source,stereoOutput);if(channels.length!==ch)throw new Error('Quantidade de canais incompatível.');parts.push(encodePart(channels,0,c.frames,bits));frames+=c.frames});
 if(frames!==p.frames)throw new Error('Captura incompleta no armazenamento.');if((frames*ch*(bits/8))%2)parts.push(new Uint8Array(1));return new Blob(parts,{type:'audio/wav'});
}
export function supportedAAC(){return !!(globalThis.MediaRecorder&&MediaRecorder.isTypeSupported?.('audio/mp4'))}
export async function encodeAAC(buffer,notify){
 if(!supportedAAC())throw new Error('Este navegador não oferece gravação AAC/M4A. Use WAV.');
 const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination(),src=ctx.createBufferSource();await ctx.resume();src.buffer=buffer;src.connect(dest);
 const chunks=[],r=new MediaRecorder(dest.stream,{mimeType:'audio/mp4',audioBitsPerSecond:256000});
 try{return await new Promise((res,rej)=>{r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};r.onerror=e=>rej(e.error||new Error('Falha no codificador'));r.onstop=()=>res(new Blob(chunks,{type:r.mimeType||'audio/mp4'}));src.onended=()=>{if(r.state!=='inactive')r.stop()};r.start(500);notify?.('Codificando M4A em tempo real… mantenha a tela aberta.');src.start(ctx.currentTime+.05);})}finally{dest.stream.getTracks().forEach(t=>t.stop());await ctx.close()}
}
export function displayName(p){return p.name.replace(/[\\/:*?"<>|]/g,'-').trim()||'Studio Mobile'}
