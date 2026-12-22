const DB_NAME='studio-mobile-pwa', DB_VERSION=1;
let opening;
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
const complete=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=t.onerror=()=>reject(t.error||new Error('Falha de armazenamento local.'))});
export function db(){
 if(!opening)opening=new Promise((resolve,reject)=>{
  const r=indexedDB.open(DB_NAME,DB_VERSION);
  r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('projects',{keyPath:'id'});d.createObjectStore('chunks',{keyPath:['projectId','seq']});d.createObjectStore('videos',{keyPath:'id'})};
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(new Error('Feche outras abas do Studio Mobile.'));
 });
 return opening;
}
export async function allProjects(){const d=await db();const t=d.transaction('projects');return (await request(t.objectStore('projects').getAll())).sort((a,b)=>b.date-a.date)}
export async function saveProject(p){const d=await db();const t=d.transaction('projects','readwrite');const done=complete(t);t.objectStore('projects').put(p);await done}
export async function getProject(id){const d=await db();return request(d.transaction('projects').objectStore('projects').get(id))}
export async function addChunk(projectId,seq,channels,frames){
 const d=await db();const t=d.transaction(['projects','chunks'],'readwrite');const done=complete(t);
 const store=t.objectStore('projects');const r=store.get(projectId);
 r.onsuccess=()=>{const p=r.result;if(!p){t.abort();return}p.frames=(p.frames||0)+frames;p.chunkCount=seq+1;p.channels=channels.length;store.put(p);t.objectStore('chunks').put({projectId,seq,channels,frames})};
 await done;
}
const range=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);
export async function forChunks(id,fn){
 const d=await db();const t=d.transaction('chunks');const done=complete(t);const r=t.objectStore('chunks').openCursor(range(id));
 r.onsuccess=()=>{let c=r.result;if(c){try{fn(c.value);c.continue()}catch(e){t.abort();}}};await done;
}
export async function getVideo(id){const d=await db();const v=await request(d.transaction('videos').objectStore('videos').get(id));return v?.blob}
export async function getEncodedAudio(id){return getVideo('audio:'+id)}
export async function saveEncodedAudio(id,blob){return saveVideo('audio:'+id,blob)}
export async function saveVideo(id,blob){const d=await db();const t=d.transaction('videos','readwrite');const done=complete(t);t.objectStore('videos').put({id,blob});await done}
export async function removeProject(id){
 const d=await db();const t=d.transaction(['projects','chunks','videos'],'readwrite');const done=complete(t);
 t.objectStore('projects').delete(id);t.objectStore('videos').delete(id);t.objectStore('videos').delete('audio:'+id);t.objectStore('chunks').delete(range(id));await done;
}
export async function duplicateProject(p){
 const copy=structuredClone(p);copy.id=crypto.randomUUID();copy.name+=' — cópia';copy.date=Date.now();copy.frames=0;copy.chunkCount=0;copy.status='recording';await saveProject(copy);
 try{
  const chunks=[];await forChunks(p.id,c=>chunks.push(c));for(const c of chunks)await addChunk(copy.id,c.seq,c.channels,c.frames);
  const v=await getVideo(p.id);if(v)await saveVideo(copy.id,v);const a=await getEncodedAudio(p.id);if(a)await saveEncodedAudio(copy.id,a);
  copy.frames=p.frames;copy.chunkCount=p.chunkCount;copy.status=p.status==='encoded'?'encoded':'ready';await saveProject(copy);return copy;
 }catch(e){await removeProject(copy.id);throw e}
}
export async function estimate(){if(!navigator.storage?.estimate)return null;return navigator.storage.estimate()}
