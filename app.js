import {db,allProjects,getProject,saveProject,addChunk,removeProject,duplicateProject,forChunks,getVideo,saveVideo,estimate} from './storage.js';
import {Colors,MAX_SECONDS,uid,clamp,db as levelDB,timecode,prettyTime,defaultFX,PRESETS,makeTrack,initTracks,duration,loadPCM,waveform,waveformSegment,MixGraph,offlineMix,wavBlob,originalWav,supportedAAC,encodeAAC,displayName} from './audio.js';
const $=(s,root=document)=>root.querySelector(s),$$=(s,root=document)=>[...root.querySelectorAll(s)];
const main=$('#main'),dlg=$('#dialog');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe=x=>escape(x);
const clone=x=>structuredClone(x);
const fmtDate=t=>new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(t));
const bytes=x=>x>=1e9?(x/1e9).toFixed(1)+' GB':x>=1e6?(x/1e6).toFixed(1)+' MB':Math.round(x/1e3)+' KB';
const titleByView={home:'Biblioteca',record:'Gravação',edit:'Editor multifaixa',mix:'Mixer',export:'Exportação'};
let storageSummary='Espaço disponível não informado',view='home',projects=[],project=null,pcm=null,selectedTrack=null,selectedClip=null,undo=[],redo=[],busy=false,clipZoom=1,rateChoice=48000,bitChoice=24,exportFormat='wav',exportBits=24,toastTimer,saveTimer,previousSliderState=null,projectToken=0,audioCtx=null,playGraph=null,playing=false,anchor=0,playStart=0,cursor=0,liveMeterFrame=0,saveQueue=Promise.resolve(),videoURL=null,refreshing=false;
let rec={stream:null,ctx:null,node:null,source:null,state:'idle',channels:0,actualRate:0,device:'',devices:[],levels:[],waves:[],mode:'stereo',swap:false,testL:false,testR:false,name:'',monitor:false,monitorVolume:.25,monitorNode:null,project:null,frames:0,pending:0,chain:Promise.resolve(),failure:null,lastSignal:0,formatAt:0,trackSettings:{},waitStop:null,videoStream:null,videoRecorder:null,videoChunks:[],videoBlob:null,stopReason:null,finalizing:false,testToken:0,videoEnabled:false};
const btn=(name,action,cls='',disabled=false,extra='')=>`<button class="btn ${cls}" data-action="${action}" ${disabled?'disabled':''} ${extra}>${name}</button>`;
const checked=x=>x?'checked':'';
const select=(key,options,value,attrs='')=>`<select data-field="${key}" ${attrs}>${options.map(([v,n])=>`<option value="${safe(v)}" ${String(v)===String(value)?'selected':''}>${safe(n)}</option>`).join('')}</select>`;
const field=(label,content)=>`<div class="field"><label>${label}</label>${content}</div>`;
const heading=(name,desc='',extra='')=>`<div class="heading"><div><h1>${name}</h1>${desc?`<p>${desc}</p>`:''}</div>${extra}</div>`;
const slider=(name,key,value,min,max,step=0.01,suffix='',scope='track',id='')=>`<div class="control-line"><label>${name}</label><output data-out="${scope}:${id}:${key}">${Number(value).toFixed(step<1?2:0)}${suffix}</output></div><input aria-label="${name}" class="range" type="range" data-param="${key}" data-scope="${scope}" data-id="${id}" data-suffix="${safe(suffix)}" min="${min}" max="${max}" step="${step}" value="${clamp(value,min,max)}">`;
const meter=(id,name,color='var(--mint)')=>`<div class="meter-label"><strong>${name}</strong><span data-db="${id}">−∞ dBFS</span></div><div class="level"><div class="level-fill" data-level="${id}" style="background:linear-gradient(90deg,${color},#9ee492 80%,#f9b56b 90%,#ff6178)"></div><div class="peak-indicator" data-peak="${id}"></div></div>`;
function toast(text,error=false){const t=$('#toast');t.textContent=text;t.className='show'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.className='',6500)}
function status(text){$('#footerStatus').textContent=text}
function setBusy(v,text='Processando…'){busy=v;main.classList.toggle('busy',v);status(v?text:'Pronto');if(v)toast(text)}
function handleError(e){console.error(e);toast(e?.message||String(e),true);status('Erro — consulte o aviso')}
function showDialog(title,html){$('#dialogTitle').textContent=title;$('#dialogBody').innerHTML=html;dlg.showModal()}
$('#dialogClose').onclick=()=>dlg.close();
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
function help(){showDialog('Instalar e utilizar',`<p><strong>iPhone:</strong> abra este endereço no Safari, toque em Compartilhar e escolha Adicionar à Tela de Início. Se disponível, ative Abrir como App da Web.</p><p>O aplicativo é local e não envia seus áudios ao GitHub. Após o primeiro acesso e a instalação do cache, pode ser utilizado offline. O Safari pode remover dados do navegador; faça backups dos projetos.</p><p><strong>LARK A1:</strong> selecione Stereo no LarkSound. Teste cada transmissor na tela de gravação. Confirme L/R apenas se os canais responderem separadamente. O Safari pode retornar um único canal ou dois canais misturados.</p><p><strong>Importante:</strong> mantenha esta tela em primeiro plano e desbloqueada durante a gravação. Cada captura é limitada a ${MAX_SECONDS/60} minutos para reduzir uso de memória. Se a câmera ou o microfone forem interrompidos, salvaremos o áudio recebido até onde o navegador permitir.</p>${btn('Solicitar armazenamento persistente','persist','block')}<p class="warning-text">Ainda não validado em um iPhone físico com LARK A1.</p>`)}
$('#help').onclick=$('#helpDesktop').onclick=help;
async function storageStatus(){try{const e=await estimate();storageSummary=e?.quota?bytes(e.usage||0)+' usados · '+bytes(Math.max(0,e.quota-(e.usage||0)))+' disponíveis (estimativa web)':'Espaço disponível não informado'}catch{storageSummary='Espaço disponível não informado'}$('#sideStorage').textContent=storageSummary;$$('[data-storage]').forEach(el=>el.textContent=storageSummary)}
function updateNav(){
 $$('nav button[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);b.disabled=(rec.state==='recording'||rec.state==='paused'||rec.finalizing)&&b.dataset.view!=='record'});
 $('#crumb').textContent=titleByView[view];$('#connection').textContent=navigator.onLine?'Dados armazenados localmente':'Modo offline';$('#connectionDot').style.background=navigator.onLine?'var(--mint)':'var(--amber)';
}
async function navigate(next){
 if(busy)return;
 if((rec.state==='recording'||rec.state==='paused'||rec.finalizing)&&next!=='record'){toast('Finalize a gravação antes de mudar de tela.');return}
 if(view==='record'&&next!=='record')await closeCapture();
 if(next==='record'&&playing)pausePlayback();
 if(next==='home'){await flushSave();await refreshList()}view=next;render();window.scrollTo(0,0);
}
$$('nav button[data-view]').forEach(b=>b.onclick=()=>navigate(b.dataset.view));
window.addEventListener('online',updateNav);window.addEventListener('offline',updateNav);
function emptyProject(){return `<div class="empty"><div class="empty-icon">≋</div><strong>Nenhum projeto aberto</strong><p>Grave ou selecione um projeto na biblioteca.</p>${btn('Abrir biblioteca','home','primary')}</div>`}
function render(){
 if(videoURL){URL.revokeObjectURL(videoURL);videoURL=null}
 updateNav();main.innerHTML=view==='home'?homeHTML():view==='record'?recordHTML():view==='edit'?editHTML():view==='mix'?mixHTML():exportHTML();
 main.classList.toggle('busy',busy);postRender();
}
function homeHTML(){
 const heroBars=[32,50,76,105,54,130,83,44,112,138,66,90,42,70,33,18];
 return heading('Seu estúdio','Grave, edite e mixe suas músicas no seu dispositivo.')+`<div class="surface hero"><div><div class="eyebrow">NOVA SESSÃO</div><h2>Pronto para gravar?</h2><p>Conecte seu microfone, teste a entrada e capture voz e instrumento com som real.</p>${btn('◉  Nova gravação','new','primary')}</div><div class="hero-graphic" aria-hidden="true">${heroBars.map(h=>`<span style="height:${h}px"></span>`).join('')}<small>STUDIO MOBILE</small></div></div><div class="section-title"><h2>Projetos</h2><div class="row">${btn('Importar backup','import-backup','small subtle')}<span>${projects.length} ${projects.length===1?'projeto':'projetos'}</span></div></div><input type="file" id="backupFile" accept=".studiomobile,application/octet-stream" hidden><input type="file" id="audioFile" accept="audio/*,.wav,.m4a,.mp3" hidden>${projects.length?projects.map(p=>`<div class="project-row"><button class="project-main" data-action="open" data-id="${p.id}"><span class="project-icon">≋</span><div style="min-width:0"><strong>${safe(p.name)}</strong><small>${prettyTime(p.frames/p.rate)} · ${p.tracks?.length||0} faixa(s) · ${fmtDate(p.date)}${p.status!=='ready'?' · INCOMPLETO':''}</small></div></button><div class="project-actions"><button class="icon-btn" data-action="project-menu" data-id="${p.id}" aria-label="Opções do projeto">⋯</button></div></div>`).join(''):`<div class="empty"><div class="empty-icon">≋</div><strong>Suas gravações aparecerão aqui</strong><p>Comece com o microfone ou importe uma gravação de áudio do dispositivo.</p>${btn('Importar áudio','import-audio','subtle')}</div>`}<div style="margin-top:14px">${projects.length?btn('＋ Importar áudio','import-audio','small subtle'):''}</div>`;
}
function recordHTML(){
 const active=rec.state==='recording'||rec.state==='paused',testing=rec.state==='testing',ready=testing&&rec.channels>=1&&rec.channels<=2&&(!rec.videoEnabled||!!rec.videoStream)&&(rec.mode!=='split'||rec.testL&&rec.testR);
 const nameInput=`<input id="recordName" data-field="recordName" placeholder="Nome da música" maxlength="120" value="${safe(rec.name)}" ${active?'disabled':''}>`;
 const mediaInfo=rec.actualRate?`${rec.channels||'…'} canal(is) · ${Math.round(rec.actualRate/100)/10} kHz PCM Web Audio`:'Aguardando teste de microfone';
 const channelNotes=rec.channels===1?`<div class="note">Entrada mono. Não é possível separar dois transmissores deste sinal.</div>`:rec.channels===2?`<div class="note info">Dois canais observados pelo processamento. Isso ainda não comprova que os dois transmissores estão isolados.</div>`:'';
 return heading('Gravação','Configure o microfone e confira o sinal antes de começar.')+`<div class="capture-grid"><section class="surface stack"><div class="row"><h2>Entrada de áudio</h2><span class="tag ${rec.stream?'':'gray'}">${rec.stream?'ATIVA':'SEM TESTE'}</span></div><div class="row" style="align-items:flex-start"><div><strong id="deviceName">${safe(rec.device||'Microfone não configurado')}</strong><p id="formatLabel" style="margin:5px 0">${mediaInfo}</p></div></div>${field('Nome da gravação',nameInput)}
 ${active?'':`<div class="label-grid">${field('Taxa desejada',select('captureRate',[[44100,'44,1 kHz'],[48000,'48 kHz']],rateChoice,testing?'disabled':''))}${field('Profundidade WAV',select('captureBits',[[16,'16 bits'],[24,'24 bits']],bitChoice))}</div>
 ${rec.devices.length?field('Entrada',select('device', [['','Padrão do iPhone'],...rec.devices.map((d,i)=>[d.deviceId,d.label||'Microfone '+(i+1)])],rec.trackSettings.deviceId||'',active?'disabled':'')):''}
 ${btn(testing?'Encerrar teste':'Testar microfone',testing?'close-test':'test','primary block',rec.finalizing)}`}
 <div id="captureMeters">${Array.from({length:Math.max(1,Math.min(rec.channels||1,2))},(_,i)=>meter('rec'+i,i===0?'Canal 1 / L':'Canal 2 / R',i===0?'var(--blue)':'var(--mint)')+`<canvas class="wave-canvas" data-livewave="${i}" aria-label="Forma de onda do canal ${i+1}"></canvas>`).join('')}</div>
 ${channelNotes}
 ${!active&&rec.channels===2?`<div class="field"><label>Modo</label>${select('captureMode',[['stereo','Preservar estéreo original'],['split','Separar L / R']],rec.mode)}</div>${rec.mode==='split'?`<p style="margin:0">No LarkSound, ative Stereo. Silencie um transmissor por vez e confira qual medidor reage.</p><label class="check"><input type="checkbox" data-field="testL" ${checked(rec.testL)}> Primeiro transmissor isolado em L.</label><label class="check"><input type="checkbox" data-field="testR" ${checked(rec.testR)}> Segundo transmissor isolado em R.</label><label class="check"><input type="checkbox" data-field="swap" ${checked(rec.swap)}> Inverter voz e violão (R / L).</label>`:''}`:''}
 ${!active&&testing?`<hr class="separator"><label class="check"><input type="checkbox" data-field="monitor" ${checked(rec.monitor)}> Monitorar (somente com fones de ouvido)</label>${rec.monitor?slider('Volume de monitoramento','monitorVolume',rec.monitorVolume,0,.7,.01,'','rec'):''}<p style="margin:0">Ganho físico é controlado no receptor/LarkSound. O navegador não fornece controle confiável de ganho USB.</p>`:''}
 </section><div class="stack"><section class="record-panel"><div class="record-status ${active?'rec':''}" id="recordState">${active?'<span class="rec-dot"></span>':''}${rec.state==='paused'?'Pausado':rec.state==='recording'?'Gravando':rec.finalizing?'Salvando':'Pronto para gravar'}</div><div class="timer" id="recordTimer">${timecode(rec.frames/(rec.actualRate||48000))}</div><span style="color:var(--muted);font-size:11px" data-storage>${safe(storageSummary)}</span><span style="color:var(--muted);font-size:12px">Limite por sessão: ${MAX_SECONDS/60} minutos</span><button class="record-btn ${active?'stop':''}" data-action="${active?'stop-record':'start-record'}" aria-label="${active?'Parar':'Gravar'}" ${!active&&!ready||rec.finalizing?'disabled':''}><span>REC</span></button><div class="row">${active&&!rec.videoEnabled?btn(rec.state==='paused'?'▶ Retomar':'Ⅱ Pausar','pause-record','subtle'):''}${active?btn('■ Parar e salvar','stop-record','danger small',rec.finalizing):''}</div><span class="warning-text">Não bloqueie a tela durante a captura.</span></section>
 <section class="surface stack"><div class="row"><h2>Câmera integrada</h2><span class="tag ${rec.videoEnabled?'':'gray'}">${rec.videoEnabled?'ATIVA':'OPCIONAL'}</span></div><p style="margin:0">Grave vídeo e áudio original juntos. As faixas WAV serão preservadas à parte. O vídeo não permite pausa.</p>${rec.videoEnabled?`<video class="video-preview" id="cameraPreview" muted playsinline autoplay></video>`:''}${!active?btn(rec.videoEnabled?'Desativar câmera':'Ativar câmera','toggle-camera','block',!testing||!globalThis.MediaRecorder):''}<p style="margin:0">A câmera nativa do iPhone pode interromper o microfone do Safari.</p></section>
 <div class="note">Nesta versão web, a gravação é de primeiro plano. Dados PCM são salvos em blocos no armazenamento local. Em caso de suspensão inesperada, os blocos já concluídos podem ser recuperados.</div></div></div>`;
}
function transportHTML(){const d=project?duration(project):0;return `<div class="surface transport"><div class="button-set">${btn(playing?'Ⅱ':'▶',playing?'pause-play':'play','primary small',!pcm||!d)}${btn('■','stop-play','small subtle',!d)}</div><div class="time" id="playTime">${timecode(cursor)}<small>de ${prettyTime(d)}</small></div><input type="range" aria-label="Posição de reprodução" min="0" max="${Math.max(.01,d)}" step=".01" value="${Math.min(cursor,d)}" id="seek"></div>`}
function clipColor(t){return Colors[t.kind]||Colors.audio}
function activeT(){return project?.tracks.find(t=>t.id===selectedTrack)}
function activeC(){return activeT()?.clips.find(c=>c.id===selectedClip)}
function editHTML(){
 if(!project)return heading('Editor multifaixa','Selecione uma sessão para começar.')+emptyProject();
 const d=duration(project),t=activeT(),c=activeC(),span=Math.max(1,d);
 return heading('Editor multifaixa',safe(project.name)+' · '+project.tracks.length+' faixa(s)')+`${project.note?`<div class="note" style="margin-bottom:12px">${safe(project.note)}</div>`:''}${transportHTML()}<div class="surface"><div class="row wrap"><h2>Linha do tempo</h2><div class="row">${btn('↶ Desfazer','undo','small subtle',!undo.length)}${btn('↷ Refazer','redo','small subtle',!redo.length)}</div></div><div style="height:14px"></div><div class="timeline"><div class="timeline-content" style="width:${clipZoom*100}%"><div class="ruler">${Array.from({length:5},(_,i)=>`<span>${prettyTime(d*i/4)}</span>`).join('')}</div>${project.tracks.map(tr=>`<div class="track-row"><div class="track-label ${tr.id===selectedTrack?'selected':''}" data-action="select-track" data-id="${tr.id}"><strong style="color:${clipColor(tr)}">${safe(tr.name)}</strong><div class="track-tools"><button class="mini ${tr.mute?'on':''}" data-action="mute" data-id="${tr.id}">M</button><button class="mini ${tr.solo?'on':''}" data-action="solo" data-id="${tr.id}">S</button></div></div><div class="lane" data-lane="${tr.id}">${tr.clips.map(cl=>`<button class="clip ${cl.id===selectedClip?'selected':''}" aria-label="Selecionar clipe ${safe(tr.name)}" data-action="select-clip" data-id="${tr.id}" data-clip="${cl.id}" style="--clipcolor:${clipColor(tr)};left:${cl.pos/span*100}%;width:${cl.length/span*100}%"><em>${safe(tr.name)}</em><canvas data-clipwave="${cl.id}" data-track="${tr.id}"></canvas></button>`).join('')}<div class="playhead" style="left:${Math.min(1,cursor/span)*100}%"></div></div></div>`).join('')}</div></div><div class="control-line"><label>Zoom da timeline</label><output>${clipZoom.toFixed(1)}×</output></div><input type="range" min="1" max="4" step=".5" value="${clipZoom}" id="zoom"></div>
 <div class="editor-grid" style="margin-top:16px"><section class="surface stack"><div class="row"><h2>${t?safe(t.name):'Clipe'}</h2>${t?`<span class="tag">${t.source==='stereo'?'STEREO':'MONO'}</span>`:''}</div>${c?`<div class="row wrap">${btn('✂ Dividir no cursor','split','small',!pcm)}${btn('Duplicar clipe','copy-clip','small subtle')}${btn('Remover clipe','delete-clip','small subtle')}</div>${slider('Posição na linha do tempo','pos',c.pos,0,Math.min(MAX_SECONDS+30,Math.max(10,d+20)),.01,' s','clip',c.id)}${slider('Início no arquivo','start',c.start,0,Math.max(.01,project.frames/project.rate-c.length),.01,' s','clip',c.id)}${slider('Duração','length',c.length,.01,Math.max(.01,project.frames/project.rate-c.start),.01,' s','clip',c.id)}${slider('Fade-in','fadeIn',c.fadeIn,0,Math.max(.01,c.length/2),.01,' s','clip',c.id)}${slider('Fade-out','fadeOut',c.fadeOut,0,Math.max(.01,c.length/2),.01,' s','clip',c.id)}`:'<p>Toque em um clipe na timeline para editar.</p>'}</section><section class="surface stack"><h2>Faixas</h2>${t?field('Nome da faixa',`<input data-field="trackName" maxlength="80" value="${safe(t.name)}">`):''}${t?btn('Duplicar faixa','copy-track','block subtle'):''}${t?btn('Remover faixa','delete-track','block subtle'):''}${btn('Abrir mixer','mix','primary block')}<div class="note info">As operações são não destrutivas. Os clipes apontam para posições do áudio original; os arquivos capturados não são modificados.</div></section></div>`;
}
function mixHTML(){
 if(!project)return heading('Mixer','Controle de volume, panorama e efeitos por faixa.')+emptyProject();
 const t=activeT();
 return heading('Mixer',safe(project.name))+`${transportHTML()}<div class="mix-grid"><section class="surface channel" style="--channel-color:#9da9b8"><div class="row"><strong>Master</strong><span class="tag gray">SAÍDA</span></div>${meter('master','Nível geral')}${slider('Volume master','master',project.master,0,1.2,.01,'','project')}${`<label class="check"><input type="checkbox" data-field="limiter" ${checked(project.limiter)}> Limitador de segurança</label>`}<p style="font-size:11px">Compressor rápido e proteção de picos digitais (não true peak).</p></section>${project.tracks.map(tr=>`<section class="surface channel ${tr.id===selectedTrack?'selected':''}" style="--channel-color:${clipColor(tr)}"><div class="row"><strong>${safe(tr.name)}</strong><span class="tag gray">${tr.source==='stereo'?'ST':'MONO'}</span></div>${meter(tr.id,'Saída',clipColor(tr))}${slider('Volume','volume',tr.volume,0,1.3,.01,'','track',tr.id)}${slider('Pan L / R','pan',tr.pan,-1,1,.01,'','track',tr.id)}<div class="row wrap">${btn('MUTE','mute','small '+(tr.mute?'primary':'subtle'),false,`data-id="${tr.id}"`)}${btn('SOLO','solo','small '+(tr.solo?'primary':'subtle'),false,`data-id="${tr.id}"`)}</div><p style="margin:10px 0 7px">${safe(tr.fx.preset)}${tr.fx.bypass?' · BYPASS':''}</p>${btn('Editar efeitos','select-fx','block small',false,`data-id="${tr.id}"`)}</section>`).join('')}</div>${t?fxHTML(t):''}`;
}
function fxHTML(t){
 const f={...defaultFX(),...t.fx},presets=t.kind==='audio'?[...PRESETS.voice,...PRESETS.guitar]:PRESETS[t.kind],i=t.id;
 const fxSlider=(name,key,min,max,step=.01,suffix='')=>slider(name,key,f[key],min,max,step,suffix,'fx',i);
 const off=(key,label)=>`<label class="check"><input type="checkbox" data-field="fxOff" data-id="${i}" data-key="${key}" ${checked(!f.off?.[key])}> ${label}</label>`;
 return `<section class="surface" style="margin-top:16px" id="fxPanel"><div class="row"><h2>Efeitos · ${safe(t.name)}</h2><span class="tag ${f.bypass?'warn':''}">${f.bypass?'BYPASS':'AO VIVO'}</span></div><div class="label-grid" style="margin-top:17px">${field('Preset',select('preset',[['Original','Original'],...presets.map(p=>[p.preset,p.preset])],f.preset,`data-id="${i}"`))}<div class="field"><label>Comparar</label>${btn(f.bypass?'Ouvir processado':'Ouvir original','bypass','block subtle',false,`data-id="${i}"`)}</div></div>${fxSlider('Intensidade geral','intensity',0,1)}
 ${btn('Restaurar preset','reset-preset','small subtle',false,`data-id="${i}"`)}
 <div class="fx-group"><div class="row"><h3>EQUALIZAÇÃO</h3>${off('eq','Ativo')}</div><div class="eq-grid">${['100 Hz','250 Hz','1 kHz','3 kHz','9 kHz'].map((name,k)=>`<div><label>${name}</label><input type="range" aria-label="EQ ${name}" data-param="eq${k}" data-scope="fx" data-id="${i}" data-suffix=" dB" min="-12" max="12" step=".5" value="${f.eq[k]}"><output data-out="fx:${i}:eq${k}">${f.eq[k]} dB</output></div>`).join('')}</div>${fxSlider('Filtro passa-altas','highPass',20,250,1,' Hz')}${fxSlider('Presença','presence',-6,6,.5,' dB')}${fxSlider('Brilho','brightness',-6,6,.5,' dB')}${fxSlider('Ressonância (180 Hz)','resonance',-9,9,.5,' dB')}</div>
 <div class="grid2" style="margin-top:16px"><div><div class="fx-group"><div class="row"><h3>COMPRESSOR</h3>${off('compression','Ativo')}</div>${fxSlider('Intensidade','compression',0,1)}${fxSlider('Threshold','threshold',-50,0,1,' dB')}${fxSlider('Ratio','ratio',1,12,.5,':1')}${fxSlider('Ataque','attack',1,100,1,' ms')}${fxSlider('Release','release',40,600,1,' ms')}</div><div class="fx-group"><div class="row"><h3>GATE</h3>${off('gate','Ativo')}</div>${fxSlider('Redução de ruído','gate',0,1)}${fxSlider('Threshold','gateThreshold',-85,-20,1,' dB')}</div><div class="fx-group"><div class="row"><h3>DE-ESSER</h3>${off('deess','Ativo')}</div>${fxSlider('Redução de sibilância','deess',0,1)}${fxSlider('Frequência','deessFreq',3000,10000,100,' Hz')}</div></div><div><div class="fx-group"><div class="row"><h3>REVERB</h3>${off('reverb','Ativo')}</div>${fxSlider('Ambiência','reverb',0,1)}${fxSlider('Tempo da sala','room',.2,3,.1,' s')}</div><div class="fx-group"><div class="row"><h3>DELAY</h3>${off('delay','Ativo')}</div>${fxSlider('Mistura','delay',0,1)}${fxSlider('Tempo','delayTime',40,700,10,' ms')}${fxSlider('Feedback','feedback',0,65,1,'%')}</div><div class="fx-group"><div class="row"><h3>SATURAÇÃO</h3>${off('saturation','Ativo')}</div>${fxSlider('Intensidade','saturation',0,1)}</div></div></div><p>Os efeitos são processados pelo Web Audio. O gate é um expansor dinâmico suave. Ajuste os presets ouvindo sua gravação; não há normalização automática.</p></section>`;
}
function exportHTML(){
 if(!project)return heading('Exportação','Exporte a mixagem ou faça uma cópia de segurança.')+emptyProject();
 return heading('Exportação',safe(project.name))+`<div class="grid2"><section class="surface stack"><h2>Mixagem final</h2><div class="label-grid">${field('Formato',select('exportFormat',[['wav','WAV PCM'],...(supportedAAC()?[['aac','M4A / AAC']]:[])],exportFormat))}${field('Profundidade',select('exportBits',[[16,'16 bits'],[24,'24 bits']],exportBits))}</div><p style="margin:0">${exportFormat==='aac'?'M4A codificado em tempo real, conforme suporte do navegador.':'Estéreo · '+project.rate+' Hz · '+exportBits+' bits'}</p>${btn('↗ Exportar mixagem','export-mix','primary block',!pcm||!duration(project))}</section><section class="surface stack"><h2>Arquivo original</h2><p style="margin:0">Exporte a captura exatamente nos canais recebidos, sem efeitos. Os bytes PCM são quantizados apenas na saída WAV.</p>${btn('Baixar captura original','export-source','block')}${btn('Backup completo do projeto','backup','block subtle')}<p style="margin:0">O backup .studiomobile inclui áudio PCM, metadados, edições e vídeo, se houver. Importe pela biblioteca para restaurar.</p></section></div><section class="surface" style="margin-top:16px"><h2>Faixas individuais</h2>${project.tracks.map(t=>`<div class="export-item"><div><strong style="color:${clipColor(t)}">${safe(t.name)}</strong><small>${t.source==='stereo'?'Estéreo':'Mono'} · original ou efeitos + edições</small></div><div class="export-buttons">${btn('Original WAV','export-track-source','small subtle',false,`data-id="${t.id}"`)}${btn('Processada','export-track','small',!pcm,`data-id="${t.id}"`)}</div></div>`).join('')||'<p>Nenhuma faixa no editor.</p>'}</section>${project.video?`<section class="surface stack"><h2>Vídeo capturado</h2><p style="margin:0">Vídeo com o áudio original gravado pelo navegador. A mixagem processada é exportada separadamente; substitua a trilha em um editor de vídeo para finalizar.</p>${btn('Compartilhar vídeo original','export-video','primary block')}</section>`:''}<div class="note" style="margin-top:16px">O Safari pode limpar o armazenamento local se houver falta de espaço. Exporte backups importantes. O GitHub Pages não recebe seus arquivos de gravação.</div>`;
}
function drawWave(canvas,values,color='var(--mint)'){
 const rect=canvas.getBoundingClientRect(),w=Math.max(1,Math.round(rect.width*devicePixelRatio)),h=Math.max(1,Math.round(rect.height*devicePixelRatio));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const c=canvas.getContext('2d');if(!c)return;c.clearRect(0,0,w,h);c.strokeStyle='#59747b44';c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.stroke();if(!values?.length)return;
 c.fillStyle=color.startsWith('var')?'#52e0bd':color;const step=w/values.length;
 for(let i=0;i<values.length;i++){const a=Math.max(.5,clamp(values[i],0,1)*(h/2-3));c.fillRect(i*step,h/2-a,Math.max(.8,step*.65),2*a)}
}
function renderWaves(){if(view==='edit'&&pcm)$$('[data-clipwave]').forEach(canvas=>{const t=project.tracks.find(x=>x.id===canvas.dataset.track),c=t?.clips.find(x=>x.id===canvas.dataset.clipwave);if(c){const src=pcm.channels[t.source==='stereo'?0:t.source];const a=waveformSegment(src,c.start*pcm.rate,(c.start+c.length)*pcm.rate,Math.max(24,Math.min(220,Math.round(canvas.clientWidth/2))));if(t.source==='stereo'&&pcm.channels[1]){const b=waveformSegment(pcm.channels[1],c.start*pcm.rate,(c.start+c.length)*pcm.rate,a.length);for(let i=0;i<a.length;i++)a[i]=Math.max(a[i],b[i])}drawWave(canvas,a,clipColor(t))}})}
function drawMeter(id,m){const fill=$('[data-level="'+id+'"]'),peak=$('[data-peak="'+id+'"]'),label=$('[data-db="'+id+'"]');if(!fill)return;const pct=x=>clamp((levelDB(x)+60)/60*100,0,100);fill.style.width=pct(m.rms)+'%';peak.style.left=Math.min(99,pct(m.peak))+'%';label.textContent=m.clip?'CLIP':m.peak>0?levelDB(m.peak).toFixed(1)+' dBFS':'−∞ dBFS';label.style.color=m.clip?'var(--red)':''}
function liveUI(){
 if(view==='record'){
  const timer=$('#recordTimer');if(timer)timer.textContent=timecode(rec.frames/(rec.actualRate||48000));
  rec.levels.forEach((m,i)=>{drawMeter('rec'+i,m);const c=$('[data-livewave="'+i+'"]');if(c)drawWave(c,rec.waves[i]||[],i===0?'#58bdec':'#52e0bd')});
 }
 if(playing&&playGraph&&audioCtx&&project){
  cursor=Math.min(duration(project),playStart+Math.max(0,audioCtx.currentTime-anchor));
  if(cursor>=duration(project)-.001){pausePlayback(false);cursor=0;render();return}
 }
 if((view==='edit'||view==='mix')&&project){
  const p=$('#playTime');if(p)p.innerHTML=timecode(cursor)+'<small>de '+prettyTime(duration(project))+'</small>';const seek=$('#seek');if(seek&&document.activeElement!==seek)seek.value=cursor;
  $$('.playhead').forEach(e=>e.style.left=(cursor/Math.max(1,duration(project))*100)+'%');
  if(view==='mix'){for(const t of project.tracks)drawMeter(t.id,playGraph?.meter(t.id)||{peak:0,rms:0});drawMeter('master',playGraph?.meter('master')||{peak:0,rms:0})}
 }
}
let prevFrame=0;function animate(ts){if(ts-prevFrame>80){liveUI();prevFrame=ts}liveMeterFrame=requestAnimationFrame(animate)}liveMeterFrame=requestAnimationFrame(animate);
window.addEventListener('resize',()=>requestAnimationFrame(renderWaves));
function postRender(){
 if(view==='record'&&rec.videoStream){const v=$('#cameraPreview');if(v){v.srcObject=rec.videoStream;v.play().catch(()=>{})}}
 if(view==='home'){$('#backupFile')?.addEventListener('change',e=>{const f=e.target.files[0];if(f)importBackup(f).catch(handleError)});$('#audioFile')?.addEventListener('change',e=>{const f=e.target.files[0];if(f)importAudio(f).catch(handleError)})}
 if(view==='edit')requestAnimationFrame(renderWaves);liveUI();
}
function loadTracks(p){selectedTrack=p.tracks[0]?.id||null;selectedClip=p.tracks[0]?.clips[0]?.id||null}
async function openProject(id){
 await flushSave();pausePlayback(false);let p=await getProject(id);if(!p)throw new Error('Projeto não encontrado.');
 if(p.status!=='ready'){if(!p.frames){throw new Error('Este projeto não possui amostras recuperáveis.')}p.note='Captura recuperada após interrupção. Pode estar incompleta.';p.status='ready';if(p.mode==='split'&&p.channels!==2)p.mode='stereo';initTracks(p);await saveProject(p)}
 project=p;pcm=null;cursor=0;undo=[];redo=[];loadTracks(p);view='edit';render();
 const token=++projectToken;setBusy(true,'Carregando áudio local…');
 try{const data=await loadPCM(p);if(token===projectToken)pcm=data;await refreshList();render()}finally{if(token===projectToken)setBusy(false)}
}
async function refreshList(){projects=await allProjects();await storageStatus()}
function scheduleSave(){if(!project)return;clearTimeout(saveTimer);const copy=clone(project);saveTimer=setTimeout(()=>{saveTimer=null;saveQueue=saveQueue.then(()=>saveProject(copy)).catch(handleError)},250)}
async function flushSave(){if(saveTimer){clearTimeout(saveTimer);saveTimer=null;const copy=project&&clone(project);if(copy)saveQueue=saveQueue.then(()=>saveProject(copy)).catch(handleError)}await saveQueue}
function pushUndo(){if(project){undo.push(clone(project));if(undo.length>45)undo.shift();redo=[]}}
function change(fn,structure=false){if(!project)return;pushUndo();if(structure)pausePlayback(false);fn(project);cursor=Math.min(cursor,duration(project));try{playGraph?.apply(project)}catch(e){handleError(e)}scheduleSave();render()}
function selectTrack(tid,cid){const t=project?.tracks.find(x=>x.id===tid);if(!t)return;selectedTrack=tid;selectedClip=cid&&t.clips.some(c=>c.id===cid)?cid:t.clips[0]?.id||null;render()}
function trackBy(id){return project?.tracks.find(t=>t.id===id)}
function setPreset(t,name){const options=[...PRESETS.voice,...PRESETS.guitar],p=options.find(x=>x.preset===name);t.fx=p?clone(p):defaultFX()}
function toggleUndo(isRedo){
 if(!(isRedo?redo:undo).length)return;
 pausePlayback(false);const from=isRedo?redo:undo,to=isRedo?undo:redo;to.push(clone(project));project=from.pop();if(!activeT())loadTracks(project);else if(!activeC())selectedClip=activeT()?.clips[0]?.id||null;cursor=Math.min(cursor,duration(project));scheduleSave();render();
}
async function play(){
 if(!pcm||!project||!duration(project))return;
 pausePlayback(false);if(cursor>=duration(project))cursor=0;
 const ctx=new (window.AudioContext||window.webkitAudioContext)();audioCtx=ctx;
 try{await ctx.resume();const graph=new MixGraph(ctx,project,pcm);await graph.setup();if(ctx!==audioCtx){graph.stop();return}playGraph=graph;playStart=cursor;anchor=graph.schedule(cursor);playing=true;render();status('Reproduzindo')}catch(e){if(ctx===audioCtx)audioCtx=null;await ctx.close().catch(()=>{});throw e}
}
function pausePlayback(doRender=true){if(playing&&audioCtx&&project)cursor=Math.min(duration(project),playStart+Math.max(0,audioCtx.currentTime-anchor));playing=false;playGraph?.stop();playGraph=null;const ctx=audioCtx;audioCtx=null;if(ctx)ctx.close().catch(()=>{});if(doRender)render();status('Pronto')}
let wake=null;
async function holdScreen(){try{if(navigator.wakeLock)wake=await navigator.wakeLock.request('screen')}catch{}}
async function releaseScreen(){try{await wake?.release()}catch{}wake=null}
async function testCapture(deviceId=''){
 if(rec.state!=='idle')await closeCapture();
 if(!navigator.mediaDevices?.getUserMedia||!globalThis.AudioContext)throw new Error('Abra o app por HTTPS no Safari ou navegador compatível.');
 setBusy(true,'Solicitando acesso ao microfone…');
 const token=++rec.testToken;let ctx=null,stream=null;
 try{
  try{ctx=new AudioContext({sampleRate:rateChoice,latencyHint:'interactive'})}catch{ctx=new AudioContext()}await ctx.resume();
  const audio={channelCount:{ideal:2},sampleRate:{ideal:rateChoice},echoCancellation:false,noiseSuppression:false,autoGainControl:false};
  if(deviceId)audio.deviceId={exact:deviceId};
  stream=await navigator.mediaDevices.getUserMedia({audio,video:false});
  if(token!==rec.testToken){stream.getTracks().forEach(t=>t.stop());await ctx.close();return}
  if(!ctx.audioWorklet)throw new Error('AudioWorklet indisponível. Atualize o iOS/Safari.');
  await ctx.audioWorklet.addModule(new URL('./capture-worklet.js',import.meta.url));
  const node=new AudioWorkletNode(ctx,'studio-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:2,channelCountMode:'max',channelInterpretation:'discrete'});
  const source=ctx.createMediaStreamSource(stream),silent=ctx.createGain(),monitor=ctx.createGain();silent.gain.value=0;monitor.gain.value=0;
  const track=stream.getAudioTracks()[0];
  Object.assign(rec,{stream,ctx,node,source,monitorNode:monitor,state:'testing',channels:0,actualRate:ctx.sampleRate,device:track.label||'Entrada selecionada pelo Safari',trackSettings:track.getSettings?.()||{},levels:[],waves:[],mode:'stereo',testL:false,testR:false,swap:false,frames:0,monitor:false,formatAt:0,lastSignal:performance.now(),failure:null});
  node.port.onmessage=event=>captureMessage(event.data);node.onprocessorerror=()=>{if(rec.state==='recording'||rec.state==='paused')stopRecording('O processamento de áudio foi interrompido.');else toast('Erro no processamento. Teste novamente.',true)};
  source.connect(node).connect(silent).connect(ctx.destination);source.connect(monitor).connect(ctx.destination);if(ctx.state!=='running')await ctx.resume();
  track.onended=()=>captureInterrupted('A entrada de áudio foi desconectada.');
  track.onmute=()=>{if(rec.state==='recording'||rec.state==='paused')captureInterrupted('O Safari silenciou a entrada de áudio.');else toast('Entrada silenciada. Confira a conexão.',true)};
  ctx.onstatechange=()=>{if((ctx.state==='suspended'||ctx.state==='interrupted'||ctx.state==='closed')&&(rec.state==='recording'||rec.state==='paused'))captureInterrupted('O navegador suspendeu a sessão de áudio.')};
  rec.devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput');
  render();setTimeout(()=>{if(rec.ctx===ctx&&rec.channels===0)toast('Nenhuma amostra recebida. Verifique a permissão e o microfone.',true)},3500);
 }catch(e){stream?.getTracks().forEach(t=>t.stop());await ctx?.close().catch(()=>{});rec.state='idle';rec.stream=null;rec.ctx=null;render();throw e}
 finally{setBusy(false)}
}
function captureInterrupted(text){if(rec.state==='recording'||rec.state==='paused')stopRecording(text).catch(handleError)}
function captureMessage(m){
 if(!rec.node)return;
 if(m.type==='format'){
  const old=rec.channels;rec.channels=m.channels;rec.actualRate=m.sampleRate;rec.formatAt=performance.now();
  if(rec.state==='testing'&&old!==m.channels){rec.testL=false;rec.testR=false;rec.mode=m.channels===1?'mono':'stereo';render()}
 }
 if(m.type==='meter'){
  rec.lastSignal=performance.now();rec.levels=m.levels;
  for(let i=0;i<m.levels.length;i++){if(!rec.waves[i])rec.waves[i]=[];rec.waves[i].push(m.levels[i].peak);if(rec.waves[i].length>145)rec.waves[i].shift()}
 }
 if(m.type==='chunk'&&rec.project){
  const id=rec.project.id;rec.frames+=m.frames;rec.pending++;
  if(rec.pending>60&&!rec.failure){rec.failure='A fila de armazenamento ficou lenta. Captura encerrada para preservar os blocos recebidos.';stopRecording(rec.failure).catch(handleError)}
  rec.chain=rec.chain.then(async()=>{if(!rec.writeFailed){try{await addChunk(id,m.seq,m.channels,m.frames)}catch(e){rec.writeFailed=true;rec.failure='Falha ao salvar no armazenamento: '+(e.message||e);stopRecording(rec.failure).catch(handleError)}}}).finally(()=>rec.pending--);
 }
 if(m.type==='finished'){
  rec.workletFinished=true;if(rec.waitStop){rec.waitStop();rec.waitStop=null}
  if(!rec.finalizing&&(rec.state==='recording'||rec.state==='paused')){
   const why=m.reason==='limit'?'Limite de duração atingido.':m.reason==='channel-change'?'A entrada mudou de canais durante a gravação.':'Captura encerrada.';
   stopRecording(why).catch(handleError)
  }
 }
}
async function closeCapture(){
 if(rec.state==='recording'||rec.state==='paused'||rec.finalizing)return;
 ++rec.testToken;rec.stream?.getTracks().forEach(t=>{t.onended=null;t.onmute=null;t.stop()});rec.videoStream?.getTracks().forEach(t=>t.stop());
 if(rec.ctx){rec.ctx.onstatechange=null;await rec.ctx.close().catch(()=>{})}
 try{rec.node?.disconnect();rec.source?.disconnect()}catch{}
 Object.assign(rec,{stream:null,ctx:null,node:null,source:null,monitorNode:null,state:'idle',channels:0,actualRate:0,levels:[],waves:[],monitor:false,frames:0,videoStream:null,videoRecorder:null,videoEnabled:false,project:null});
}
function videoMime(){if(!globalThis.MediaRecorder||!MediaRecorder.isTypeSupported)return '';return ['video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported(x))||''}
async function toggleCamera(){
 if(rec.videoEnabled){rec.videoStream?.getTracks().forEach(t=>t.stop());rec.videoStream=null;rec.videoEnabled=false;render();return}
 if(rec.state!=='testing')throw new Error('Teste o microfone primeiro.');
 if(!videoMime())throw new Error('Gravação de vídeo não disponível neste navegador.');
 try{rec.videoStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});rec.videoEnabled=true;rec.videoStream.getVideoTracks().forEach(t=>t.onended=()=>captureInterrupted('A câmera foi desconectada.'));render()}catch(e){rec.videoStream?.getTracks().forEach(t=>t.stop());rec.videoEnabled=false;throw e}
}
async function startRecording(){
 if(rec.state!=='testing'||!rec.channels||rec.channels>2||!rec.ctx)throw new Error('Teste uma entrada mono ou estéreo antes de gravar.');
 if(rec.mode==='split'&&(!rec.testL||!rec.testR||rec.channels!==2))throw new Error('Confirme o teste L/R ou preserve o estéreo original.');
 if(rec.ctx.state!=='running')await rec.ctx.resume();
 if(rec.stream.getAudioTracks().some(t=>t.readyState!=='live'||t.muted))throw new Error('Microfone não está ativo. Teste novamente.');
 const p={id:uid(),name:rec.name.trim()||'Nova gravação '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}),date:Date.now(),rate:rec.actualRate,channels:rec.channels,bits:bitChoice,mode:rec.channels===1?'mono':rec.mode,swap:rec.swap,frames:0,chunkCount:0,tracks:[],master:.85,limiter:true,status:'recording',device:rec.device,video:false,note:null};
 await saveProject(p);
 Object.assign(rec,{project:p,frames:0,pending:0,chain:Promise.resolve(),writeFailed:false,failure:null,workletFinished:false,finalizing:false,videoChunks:[],videoBlob:null,videoError:null,stopReason:null});
 if(rec.videoEnabled&&rec.videoStream){
  try{
   const combined=new MediaStream([...rec.videoStream.getVideoTracks(),...rec.stream.getAudioTracks()]);const r=new MediaRecorder(combined,{mimeType:videoMime(),videoBitsPerSecond:2500000,audioBitsPerSecond:160000});
   rec.videoRecorder=r;r.ondataavailable=e=>{if(e.data.size)rec.videoChunks.push(e.data)};
   r.onerror=e=>{rec.videoError=e.error?.message||'Erro do gravador de vídeo.';captureInterrupted(rec.videoError)};
   r.start(1000);
  }catch(e){rec.videoError='Vídeo indisponível: '+e.message;rec.videoRecorder=null;toast(rec.videoError,true)}
 }
 rec.state='recording';rec.node.port.postMessage({type:'start',channels:p.channels,maxFrames:Math.floor(p.rate*MAX_SECONDS)});holdScreen();render();
}
async function pauseRecord(){
 if(rec.videoEnabled)throw new Error('Pausa não disponível durante vídeo.');
 if(rec.state==='recording'){rec.node.port.postMessage({type:'pause'});rec.state='paused';render()}
 else if(rec.state==='paused'){if(rec.ctx.state!=='running')await rec.ctx.resume();rec.node.port.postMessage({type:'resume'});rec.state='recording';render()}
}
async function stopVideo(){
 const r=rec.videoRecorder;if(!r)return null;
 if(r.state!=='inactive')await new Promise(resolve=>{let t=setTimeout(resolve,3000);r.addEventListener('stop',()=>{clearTimeout(t);resolve()},{once:true});try{r.stop()}catch{clearTimeout(t);resolve()}});
 const blob=new Blob(rec.videoChunks,{type:r.mimeType||'video/mp4'});rec.videoRecorder=null;rec.videoChunks=[];return blob.size?blob:null;
}
async function stopRecording(reason=''){
 if(rec.finalizing||!rec.project||!['recording','paused'].includes(rec.state))return;
 rec.finalizing=true;rec.state='finishing';updateNav();render();setBusy(true,'Salvando áudio local…');
 const current=rec.project;let p;
 try{
  const videoPromise=stopVideo();
  if(!rec.workletFinished){
   const ack=new Promise(res=>rec.waitStop=res);rec.node?.port.postMessage({type:'stop'});
   await Promise.race([ack,new Promise(r=>setTimeout(r,1400))]);rec.waitStop=null;
  }
  if(!rec.workletFinished&&!reason)reason='O navegador não confirmou o último bloco; a captura parcial foi preservada.';
  await rec.chain;
  p=await getProject(current.id);if(!p||!p.frames){await removeProject(current.id);throw new Error('Não foram recebidas amostras de áudio nesta sessão.')}
  p.status='ready';p.note=rec.failure||reason||null;initTracks(p);
  const v=await videoPromise;
  if(v){try{await saveVideo(p.id,v);p.video=true;p.videoMime=v.type}catch(e){p.note=(p.note?p.note+' ':'')+'Falha ao salvar o vídeo: '+e.message}}
  if(rec.videoError)p.note=(p.note?p.note+' ':'')+rec.videoError;
  await saveProject(p);
 }catch(e){handleError(e)}finally{rec.finalizing=false;rec.state='testing';rec.project=null;await closeCapture();await releaseScreen();setBusy(false);await refreshList()}
 if(p?.frames){await openProject(p.id);toast(p.note?'Captura salva com aviso.':'Gravação salva.',!!p.note)}else{view='record';render()}
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){flushSave().catch(()=>{});if(rec.state==='recording'||rec.state==='paused')stopRecording('A página saiu do primeiro plano; captura encerrada para evitar lacunas.').catch(handleError)}
});
window.addEventListener('pagehide',()=>{if(rec.state==='recording'||rec.state==='paused')rec.node?.port.postMessage({type:'stop'});flushSave().catch(()=>{})});
navigator.mediaDevices?.addEventListener?.('devicechange',()=>{if(rec.state==='recording'||rec.state==='paused')captureInterrupted('Os dispositivos de áudio foram alterados.');});
setInterval(()=>{if(rec.state==='recording'&&performance.now()-rec.lastSignal>4500)captureInterrupted('O microfone deixou de entregar amostras ao navegador.')},1000);
async function importAudio(file){
 if(file.size>150*1024*1024)throw new Error('Arquivo grande demais para a memória do navegador.');setBusy(true,'Decodificando áudio…');const context=new AudioContext();let p=null;
 try{
  const a=await context.decodeAudioData(await file.arrayBuffer());
  if(a.duration>MAX_SECONDS+.1||a.numberOfChannels>2)throw new Error('Importe áudio mono/estéreo de até '+MAX_SECONDS/60+' minutos.');
  p={id:uid(),name:file.name.replace(/\.[^/.]+$/,''),date:Date.now(),rate:a.sampleRate,channels:a.numberOfChannels,bits:24,mode:a.numberOfChannels===2?'stereo':'mono',swap:false,frames:0,chunkCount:0,tracks:[],master:.85,limiter:true,status:'recording',video:false,note:'Importação decodificada para PCM na taxa do navegador.'};
  await saveProject(p);let seq=0;for(let offset=0;offset<a.length;offset+=4096){const n=Math.min(4096,a.length-offset),channels=Array.from({length:a.numberOfChannels},(_,c)=>a.getChannelData(c).slice(offset,offset+n));await addChunk(p.id,seq++,channels,n)}
  p=await getProject(p.id);p.status='ready';initTracks(p);await saveProject(p);
 }catch(e){if(p)await removeProject(p.id).catch(()=>{});throw e}finally{await context.close().catch(()=>{});setBusy(false)}
 await refreshList();await openProject(p.id);toast('Áudio importado.');
}
let outFile=null,outURL=null;
function prepared(blob,name){
 if(!blob?.size)throw new Error('Arquivo vazio.');
 if(outURL)URL.revokeObjectURL(outURL);outFile=new File([blob],name,{type:blob.type||'application/octet-stream'});outURL=URL.createObjectURL(outFile);
 showDialog('Arquivo pronto',`<p><strong>${safe(name)}</strong><br>${bytes(blob.size)}</p><div class="stack">${btn('Compartilhar / Salvar em Arquivos','share-file','primary block',!navigator.share||!navigator.canShare?.({files:[outFile]}))}${btn('Baixar arquivo','download-file','block')}`+(navigator.share?'<p>Se o compartilhamento não estiver disponível, use Baixar arquivo.</p>':'')+'</div>');
}
async function sharing(){if(!outFile)return;try{await navigator.share({files:[outFile],title:outFile.name})}catch(e){if(e.name!=='AbortError')handleError(e)}}
function download(){if(!outURL||!outFile)return;const a=document.createElement('a');a.href=outURL;a.download=outFile.name;document.body.append(a);a.click();a.remove()}
async function exportMix(single=null){
 if(!pcm||!project)throw new Error('Abra um projeto antes de exportar.');
 pausePlayback(false);const p=clone(project);if(single){const t=p.tracks.find(x=>x.id===single);if(!t)throw new Error('Faixa não encontrada.');t.mute=false;t.solo=false;p.tracks=[t];p.name=t.name}
 setBusy(true,'Renderizando áudio processado…');
 try{
  await new Promise(r=>setTimeout(r,30));const b=await offlineMix(p,pcm),arr=Array.from({length:b.numberOfChannels},(_,i)=>b.getChannelData(i));
  const aac=exportFormat==='aac'&&supportedAAC();const blob=aac?await encodeAAC(b,text=>toast(text)):wavBlob(arr,b.sampleRate,exportBits);
  prepared(blob,displayName(p)+(single?' — processada':' — mix')+(aac?'.m4a':'.wav'));
 }finally{setBusy(false)}
}
async function exportSource(t=null){setBusy(true,'Preparando WAV original…');try{const blob=await originalWav(project,t?t.source:'stereo',exportBits);prepared(blob,displayName(t?{name:t.name}:project)+' — original.wav')}finally{setBusy(false)}}
const MAGIC='SMOB1\n';
async function backup(){
 if(!project)return;await flushSave();setBusy(true,'Preparando backup completo…');
 try{
  const p=clone(project),parts=[],chunks=[];await forChunks(p.id,c=>{chunks.push(c.frames);for(const a of c.channels)parts.push(a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength))});
  const v=await getVideo(p.id),json=new TextEncoder().encode(JSON.stringify({project:p,chunks,videoBytes:v?.size||0,videoMime:v?.type||''}));const head=new ArrayBuffer(10);const h=new Uint8Array(head);h.set(new TextEncoder().encode(MAGIC));new DataView(head).setUint32(6,json.length,true);
  prepared(new Blob([head,json,...parts,...(v?[v]:[])],{type:'application/octet-stream'}),displayName(p)+'.studiomobile')
 }finally{setBusy(false)}
}
function cleanImported(p){
 if(!Number.isFinite(p.rate)||p.rate<8000||p.rate>192000||![1,2].includes(p.channels)||!Number.isInteger(p.frames)||p.frames<=0||p.frames/p.rate>MAX_SECONDS+.1)throw new Error('Backup de áudio incompatível.');
 const out={...p,id:uid(),name:String(p.name||'Projeto restaurado').slice(0,120),date:Date.now(),bits:p.bits===16?16:24,tracks:[],frames:0,chunkCount:0,status:'recording',master:clamp(p.master,0,1.2),limiter:!!p.limiter,video:false,note:'Projeto restaurado de backup.'};
 const total=p.frames/p.rate;
 for(const t of (Array.isArray(p.tracks)?p.tracks:[]).slice(0,12)){
  if(![0,1,'stereo'].includes(t.source)||t.source===1&&p.channels===1)continue;
  const kind=['voice','guitar','audio'].includes(t.kind)?t.kind:'audio',track=makeTrack(String(t.name||'Áudio').slice(0,80),kind,t.source,total);track.volume=clamp(t.volume,0,1.3);track.pan=clamp(t.pan,-1,1);track.mute=!!t.mute;track.solo=!!t.solo;
  const def=defaultFX(),f=t.fx||{};for(const k of Object.keys(def)){if(typeof def[k]==='number'&&Number.isFinite(f[k]))def[k]=f[k];else if(typeof def[k]==='boolean')def[k]=!!f[k]}
  def.intensity=clamp(def.intensity,0,1);def.eq=Array.from({length:5},(_,i)=>clamp(f.eq?.[i],-12,12));def.preset=String(f.preset||'Original').slice(0,80);def.off=Object.fromEntries(['eq','compression','gate','deess','reverb','delay','saturation'].map(k=>[k,!!f.off?.[k]]));
  // Bound parameters before applying to Web Audio.
  const bounds={highPass:[20,250],presence:[-6,6],brightness:[-6,6],resonance:[-9,9],compression:[0,1],threshold:[-50,0],ratio:[1,12],attack:[1,100],release:[40,600],gate:[0,1],gateThreshold:[-85,-20],deess:[0,1],deessFreq:[3000,10000],reverb:[0,1],room:[.2,3],delay:[0,1],delayTime:[40,700],feedback:[0,65],saturation:[0,1]};
  for(const [k,[lo,hi]] of Object.entries(bounds))def[k]=clamp(def[k],lo,hi);track.fx=def;
  track.clips=(Array.isArray(t.clips)?t.clips:[]).slice(0,100).map(c=>{const start=clamp(c.start,0,total-.001),len=clamp(c.length,.001,total-start);return{id:uid(),start,length:len,pos:clamp(c.pos,0,MAX_SECONDS+30),fadeIn:clamp(c.fadeIn,0,len/2),fadeOut:clamp(c.fadeOut,0,len/2)}});out.tracks.push(track)
 }return out;
}
async function importBackup(file){
 setBusy(true,'Restaurando backup…');let p=null;
 try{
  const h=await file.slice(0,10).arrayBuffer();if(h.byteLength!==10||new TextDecoder().decode(h.slice(0,6))!==MAGIC)throw new Error('Backup inválido.');
  const len=new DataView(h).getUint32(6,true);if(len<2||len>2e6||10+len>file.size)throw new Error('Metadados inválidos.');
  const meta=JSON.parse(await file.slice(10,10+len).text());p=cleanImported(meta.project);const frames=meta.project.frames,ch=p.channels,seq=meta.chunks;
  if(!Array.isArray(seq)||seq.length>40000||seq.some(n=>!Number.isInteger(n)||n<=0||n>4096)||seq.reduce((a,b)=>a+b,0)!==frames)throw new Error('Blocos de áudio inválidos.');
  const vSize=Number(meta.videoBytes)||0;if(!Number.isSafeInteger(vSize)||vSize<0||10+len+frames*ch*4+vSize!==file.size)throw new Error('Tamanho do backup não confere.');
  await saveProject(p);let offset=10+len;
  for(let i=0;i<seq.length;i++){const n=seq[i],channels=[];for(let c=0;c<ch;c++){channels.push(new Float32Array(await file.slice(offset,offset+n*4).arrayBuffer()));offset+=n*4}await addChunk(p.id,i,channels,n)}
  if(vSize){await saveVideo(p.id,file.slice(offset,offset+vSize,['video/mp4','video/webm'].includes(meta.videoMime)?meta.videoMime:'video/mp4'));p.video=true}
  p.frames=frames;p.chunkCount=seq.length;p.status='ready';await saveProject(p);
 }catch(e){if(p)await removeProject(p.id).catch(()=>{});throw e}finally{setBusy(false)}
 await refreshList();await openProject(p.id);toast('Backup restaurado.')
}
function projectMenu(id){
 const p=projects.find(x=>x.id===id);if(!p)return;
 showDialog('Opções do projeto',`<p>${safe(p.name)}</p><div class="stack">${field('Nome',`<input id="renameValue" maxlength="120" value="${safe(p.name)}">`)}${btn('Renomear','rename','block primary',false,`data-id="${id}"`)}${btn('Duplicar projeto','duplicate-project','block subtle',false,`data-id="${id}"`)}${btn('Excluir projeto','confirm-delete','block danger',false,`data-id="${id}"`)}</div>`);
}
async function actions(e){
 const el=e.target.closest('[data-action]');if(!el||el.disabled)return;const a=el.dataset.action,id=el.dataset.id,cid=el.dataset.clip;
 if(busy&&!['download-file','share-file'].includes(a))return;
 try{
 switch(a){
  case 'home':await navigate('home');break;case 'mix':await navigate('mix');break;
  case 'new':pausePlayback(false);rec.name='';await navigate('record');break;
  case 'test':await testCapture();break;
  case 'close-test':await closeCapture();render();break;
  case 'toggle-camera':await toggleCamera();break;
  case 'start-record':setBusy(true,'Preparando gravação…');try{await startRecording()}finally{setBusy(false)}break;
  case 'pause-record':await pauseRecord();break;
  case 'stop-record':await stopRecording();break;
  case 'open':await openProject(id);break;
  case 'project-menu':projectMenu(id);break;
  case 'persist':{if(navigator.storage?.persist){const ok=await navigator.storage.persist();toast(ok?'Armazenamento persistente concedido.':'O navegador não garantiu armazenamento persistente. Exporte backups.')}else toast('Esta opção não está disponível neste navegador.');break}
  case 'rename':{const p=await getProject(id),name=$('#renameValue')?.value.trim();if(!name)throw new Error('Informe um nome.');await flushSave();p.name=name;await saveProject(p);if(project?.id===id)project.name=name;dlg.close();await refreshList();render();break}
  case 'duplicate-project':{dlg.close();setBusy(true,'Duplicando arquivos locais…');try{await flushSave();await duplicateProject(await getProject(id));await refreshList();render();toast('Projeto duplicado.')}finally{setBusy(false)}break}
  case 'confirm-delete':showDialog('Excluir projeto?',`<p>Esta ação apaga permanentemente os áudios e edições do projeto neste dispositivo. Faça um backup antes.</p>${btn('Excluir definitivamente','delete-project','danger block',false,`data-id="${id}"`)}`);break;
  case 'delete-project':{await flushSave();if(project?.id===id){pausePlayback(false);project=null;pcm=null}await removeProject(id);dlg.close();await refreshList();view='home';render();toast('Projeto excluído.');break}
  case 'select-track':selectTrack(id);break;case 'select-clip':selectTrack(id,cid);break;
  case 'select-fx':selectTrack(id);$('#fxPanel')?.scrollIntoView({behavior:'smooth',block:'start'});break;
  case 'mute':case 'solo':change(()=>{const t=trackBy(id);if(t)t[a]=!t[a]});break;
  case 'bypass':change(()=>{const t=trackBy(id);if(t)t.fx.bypass=!t.fx.bypass});break;
  case 'reset-preset':change(()=>{const t=trackBy(id);if(t)setPreset(t,t.fx.preset)});break;
  case 'undo':toggleUndo(false);break;case 'redo':toggleUndo(true);break;
  case 'play':await play();break;
  case 'pause-play':pausePlayback();break;
  case 'stop-play':pausePlayback(false);cursor=0;render();break;
  case 'split':{const t=activeT(),c=activeC();if(!t||!c)return;const point=cursor-c.pos;if(point<=.02||point>=c.length-.02)throw new Error('Posicione o cursor dentro do clipe antes de dividir.');if(t.clips.length>=100)throw new Error('Limite de clipes atingido.');
   change(()=>{const copy={...c,id:uid(),start:c.start+point,length:c.length-point,pos:c.pos+point,fadeIn:0,fadeOut:Math.min(c.fadeOut,(c.length-point)/2)};c.length=point;c.fadeOut=0;c.fadeIn=Math.min(c.fadeIn,point/2);t.clips.splice(t.clips.indexOf(c)+1,0,copy);selectedClip=copy.id},true);break}
  case 'copy-clip':{const t=activeT(),c=activeC();if(t&&c){if(t.clips.length>=100||c.pos+2*c.length>MAX_SECONDS+30)throw new Error('Limite da timeline atingido.');change(()=>{const copy={...c,id:uid(),pos:c.pos+c.length};t.clips.push(copy);selectedClip=copy.id},true)}break}
  case 'delete-clip':{const t=activeT();if(t)change(()=>{t.clips=t.clips.filter(c=>c.id!==selectedClip);selectedClip=t.clips[0]?.id||null},true);break}
  case 'copy-track':{const t=activeT();if(t){if(project.tracks.length>=8)throw new Error('Limite de oito faixas nesta versão.');change(()=>{const copy=clone(t);copy.id=uid();copy.name+=' — cópia';copy.clips.forEach(c=>c.id=uid());project.tracks.push(copy);selectedTrack=copy.id;selectedClip=copy.clips[0]?.id||null},true)}break}
  case 'delete-track':{if(project)change(()=>{project.tracks=project.tracks.filter(t=>t.id!==selectedTrack);loadTracks(project)},true);break}
  case 'export-mix':await exportMix();break;
  case 'export-track':await exportMix(id);break;
  case 'export-source':await exportSource();break;
  case 'export-track-source':await exportSource(trackBy(id));break;
  case 'export-video':{const v=await getVideo(project.id);if(!v)throw new Error('Vídeo não encontrado.');prepared(v,displayName(project)+' — vídeo original.'+(v.type.includes('webm')?'webm':'mp4'));break}
  case 'backup':await backup();break;
  case 'share-file':await sharing();break;case 'download-file':download();break;
  case 'import-backup':$('#backupFile')?.click();break;
  case 'import-audio':$('#audioFile')?.click();break;
 }
 }catch(err){handleError(err)}
}
document.addEventListener('click',actions);
function updateSlider(e){
 const x=e.target;
 if(x.id==='seek'){if(playing)pausePlayback(false);cursor=Number(x.value);liveUI();return}
 if(x.id==='zoom'){clipZoom=Number(x.value);const tl=$('.timeline-content');if(tl)tl.style.width=clipZoom*100+'%';requestAnimationFrame(renderWaves);return}
 const key=x.dataset.param,scope=x.dataset.scope,id=x.dataset.id,val=Number(x.value);
 if(!key)return;
 const out=$('[data-out="'+scope+':'+id+':'+key+'"]');if(out)out.textContent=val.toFixed(Number(x.step)<1?2:0)+(x.dataset.suffix||'');
 if(scope==='rec'){rec.monitorVolume=val;if(rec.monitorNode)rec.monitorNode.gain.value=rec.monitor?val:0;return}
 if(!project)return;
 if(!previousSliderState)previousSliderState=clone(project);
 if(scope==='project')project[key]=val;
 else if(scope==='track'){const t=trackBy(id);if(t)t[key]=val}
 else if(scope==='fx'){const t=trackBy(id);if(t){if(key.startsWith('eq')&&key.length===3)t.fx.eq[Number(key[2])]=val;else t.fx[key]=val}}
 else if(scope==='clip'){
  if(playing)pausePlayback(false);const c=activeC();if(c&&c.id===id){c[key]=val;c.length=clamp(c.length,.01,project.frames/project.rate-c.start);c.fadeIn=clamp(c.fadeIn,0,c.length/2);c.fadeOut=clamp(c.fadeOut,0,c.length/2)}
 }
 try{playGraph?.apply(project)}catch(err){handleError(err)}scheduleSave();
}
document.addEventListener('input',e=>{if(e.target.dataset.field==='recordName')rec.name=e.target.value;if(e.target.type==='range')updateSlider(e)});
document.addEventListener('change',async e=>{
 const x=e.target,field=x.dataset.field,id=x.dataset.id;
 try{
 if(x.type==='range'){if(previousSliderState){undo.push(previousSliderState);if(undo.length>45)undo.shift();previousSliderState=null;redo=[];scheduleSave()}if(x.dataset.scope==='clip'||x.id==='seek'||x.id==='zoom')render();return}
 if(!field)return;
 switch(field){
 case 'captureRate':rateChoice=Number(x.value);break;
 case 'captureBits':bitChoice=Number(x.value);break;
 case 'device':await testCapture(x.value);break;
 case 'captureMode':rec.mode=x.value;rec.testL=false;rec.testR=false;render();break;
 case 'testL':rec.testL=x.checked;render();break;case 'testR':rec.testR=x.checked;render();break;case 'swap':rec.swap=x.checked;break;
 case 'monitor':rec.monitor=x.checked;if(rec.monitorNode)rec.monitorNode.gain.value=rec.monitor?rec.monitorVolume:0;render();break;
 case 'trackName':{const t=activeT(),val=x.value.trim();if(t&&val)change(()=>{t.name=val});break}
 case 'limiter':change(p=>p.limiter=x.checked);break;
 case 'preset':{const t=trackBy(id);if(t)change(()=>setPreset(t,x.value));break}
 case 'fxOff':{const t=trackBy(id);if(t)change(()=>{t.fx.off[x.dataset.key]=!x.checked});break}
 case 'exportFormat':exportFormat=x.value;render();break;
 case 'exportBits':exportBits=Number(x.value);render();break;
 }
 }catch(err){handleError(err)}
});
async function startup(){
 try{await db();await refreshList();render();if('serviceWorker'in navigator){navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(e=>console.warn('Cache offline não ativado',e))}}
 catch(e){main.innerHTML=heading('Não foi possível abrir o estúdio')+`<div class="note error">${safe(e.message)}. Use Safari fora da navegação privada e permita armazenamento local.</div>`;handleError(e)}
}
startup();
