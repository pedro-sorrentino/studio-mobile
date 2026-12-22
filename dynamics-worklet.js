class StudioDynamics extends AudioWorkletProcessor {
 static get parameterDescriptors(){return [{name:'gate',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},{name:'gateThreshold',defaultValue:-52,minValue:-90,maxValue:-10,automationRate:'k-rate'},{name:'deess',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},{name:'deessFreq',defaultValue:6500,minValue:2500,maxValue:11000,automationRate:'k-rate'}]}
 constructor(){super();this.states=[]}
 process(inputs,outputs,params){
  const input=inputs[0]||[],out=outputs[0]||[];
  const gate=params.gate[0],th=Math.pow(10,params.gateThreshold[0]/20),de=params.deess[0],a=1-Math.exp(-2*Math.PI*Math.min(params.deessFreq[0],sampleRate*.43)/sampleRate);
  const attack=1-Math.exp(-1/(sampleRate*.004)),release=1-Math.exp(-1/(sampleRate*.085));
  for(let c=0;c<out.length;c++){
   let s=this.states[c]||(this.states[c]={low:0,full:0,high:0,gain:1});let src=input[c],dst=out[c];
   if(!src){dst.fill(0);continue}
   for(let i=0;i<dst.length;i++){
    const x=src[i];s.low+=a*(x-s.low);const hi=x-s.low,abs=Math.abs(x),h=Math.abs(hi);
    s.full+=(abs-s.full)*(abs>s.full?attack:release);s.high+=(h-s.high)*(h>s.high?attack:release);
    const target=gate?Math.max(1-gate,Math.min(1,Math.pow(s.full/Math.max(th,1e-6),2))):1;
    s.gain+=(target-s.gain)*(target>s.gain?attack:release);
    const reduction=de*Math.min(.78,Math.max(0,(s.high-.035)*12)*Math.min(1,s.high/Math.max(.012,s.full)*2.5));
    dst[i]=(x-hi*reduction)*s.gain;
   }
  }
  return true;
 }
}
registerProcessor('studio-dynamics',StudioDynamics);
