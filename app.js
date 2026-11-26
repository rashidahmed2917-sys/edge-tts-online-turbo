const $ = id => document.getElementById(id);
const VOICES_FALLBACK = { 'en-US-AndrewNeural': 'Andrew · US Male', 'en-US-BrianNeural':'Brian · US Male', 'en-US-GuyNeural':'Guy · US Male', 'en-US-JennyNeural':'Jenny · US Female' };
const state = { job: null, working: false, timer: null, audioURL: null, jobID: null };
const authHeader = () => {
  const key = sessionStorage.getItem('edgeCloudAccessKey') || '';
  return key ? { 'Authorization': 'Bearer ' + key } : {};
};
async function api(path, options={}) {
  const resp=await fetch(path, { ...options, cache:'no-store', headers:{...authHeader(), ...(options.headers||{})}});
  let obj;
  if((resp.headers.get('content-type')||'').includes('application/json')) obj=await resp.json();
  if(!resp.ok) throw new Error((obj && (obj.detail||obj.error)) || `HTTP ${resp.status}`);
  return obj ?? resp;
}
function status(text, good=true) {const el=$('serverStatus');el.textContent=`● ${text}`;el.classList.toggle('bad',!good);}
async function checkServer(){
 try {const data=await api('/api/health');status('Cloud server connected');$('voice').replaceChildren(...Object.entries(data.voice_list||VOICES_FALLBACK).map(([v,label])=>{const opt=document.createElement('option');opt.value=v;opt.textContent=label;return opt;}));}
 catch(e){ status(e.message.includes('Access key')?'Access key required':'Server connection failed', false);if(e.message.includes('Access key'))$('accessPanel').open=true; }
}
function stats(){const script=$('script').value;const words=(script.match(/\S+/g)||[]).length;$('scriptStats').textContent=`${script.length.toLocaleString()} characters · ${words.toLocaleString()} words`;$('timeEstimate').textContent=words?`≈ ${Math.round(words/150)} min narration`:'Estimated narration: —';}
function setBusy(busy){state.working=busy;$('generate').disabled=busy;$('preview').disabled=busy;}
function error(msg){$('error').hidden=false;$('error').textContent=msg;}
function reset(){
 $('error').hidden=true;$('progress').hidden=true;$('result').hidden=true;
 if(state.audioURL){URL.revokeObjectURL(state.audioURL);state.audioURL=null;}
}
function sleep(ms){return new Promise(r=>setTimeout(r,ms));}
function progress(pct,message){$('progress').hidden=false;$('progressFill').style.width=`${pct}%`;$('progressPercent').textContent=pct+'%';$('message').textContent=message;}
async function generate(preview=false){
 if(state.working)return;
 const text=$('script').value.trim();if(!text){error('Please paste or upload a script first.');return;}
 setBusy(true);reset();progress(0,'Starting cloud job...');const started=Date.now();let id;
 const ticker=setInterval(()=>{$('elapsed').textContent=`Elapsed: ${Math.floor((Date.now()-started)/1000)}s`;},1000);
 try{
   const requestBody={text,preview,voice:$('voice').value,speed:Number($('speed').value),pitch:Number($('pitch').value),parallel:Number($('parallel').value)};
   const created=await api('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(requestBody)});
   id=created.id;state.jobID=id;
   while(true){
     const j=await api('/api/status/'+encodeURIComponent(id));
     progress(j.progress||0,j.message||'Processing...');
     if(j.status==='ready'){
       progress(100,'MP3 ready — downloading from cloud...');
       const response=await api('/api/audio/'+encodeURIComponent(id));
       const blob=await response.blob();
       state.audioURL=URL.createObjectURL(blob);
       $('player').src=state.audioURL;
       $('resultMeta').textContent=`${(blob.size/1024/1024).toFixed(2)} MB · ${j.elapsed_seconds}s to generate`;
       $('result').hidden=false;$('progress').hidden=true;
       break;
     }
     if(j.status==='error')throw new Error(j.message||'Voice generation failed');
     await sleep(1250);
   }
 }catch(e){error('Generation failed: '+e.message+'\nIf Microsoft blocks the high-speed mode, select Stable (1) or Balanced (2).');$('progress').hidden=true;}
 finally {clearInterval(ticker);setBusy(false);}
}
function download(){if(!state.audioURL)return;const a=document.createElement('a');a.href=state.audioURL;a.download='edge-voiceover-'+(state.jobID||'online').slice(0,8)+'.mp3';document.body.append(a);a.click();a.remove();}
document.addEventListener('DOMContentLoaded',()=>{
 $('script').addEventListener('input',stats);stats();
 $('uploadFile').addEventListener('change',async e=>{if(e.target.files[0]){$('script').value=(await e.target.files[0].text()).slice(0,65000);stats();}});
 $('sample').addEventListener('click',()=>{$('script').value='Imagine two friends who both start saving money. One starts today, and the other waits ten years. The surprising difference is not just how much they save, but how long their money has to grow. This is the power of compound interest.';stats();});
 $('speed').addEventListener('input',()=>{$('speedValue').textContent=Number($('speed').value).toFixed(2)+'×';});
 $('pitch').addEventListener('input',()=>{$('pitchValue').textContent=($('pitch').value>0?'+':'')+$('pitch').value+' Hz';});
 $('saveKey').addEventListener('click',()=>{sessionStorage.setItem('edgeCloudAccessKey',$('accessKey').value.trim());$('accessKey').value='';checkServer();});
 $('generate').addEventListener('click',()=>generate(false));$('preview').addEventListener('click',()=>generate(true));$('download').addEventListener('click',download);
 checkServer();
});
