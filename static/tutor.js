const $ = id => document.getElementById(id);
const icons = {
 panel:'M4 3h16q1 0 1 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 1-2M9 3v18',
 plus:'M12 4v16M4 12h16', x:'M6 6l12 12M6 18L18 6',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 folder:'M2 7V5q0-2 2-2h5l3 3h8q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7h10',
 settings:'M10 2h4l.6 2.6 2.3 1.3 2.6-.7 2 3.5-1.9 2v2.6l1.9 2-2 3.5-2.6-.7-2.3 1.3L14 22h-4l-.6-2.6-2.3-1.3-2.6.7-2-3.5 1.9-2v-2.6l-1.9-2 2-3.5 2.6.7 2.3-1.3zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.01',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 moon:'M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 clip:'M21 11L11 21a6 6 0 0 1-8-9l10-10a4.2 4.2 0 0 1 6 6L9 18a2.2 2.2 0 0 1-3-3l9-9',
 arrow:'M12 20V4m-7 7 7-7 7 7',
 lines:'M4 5h16M4 10h16M4 15h12M4 20h8',
 bulb:'M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4',
 cards:'M6 8l14-3 3 13-14 3zM4 16 1 5l14-3',
 file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h5',
 chat:'M21 13a8 8 0 0 1-8 7H5l-3 2 1.5-6A9 9 0 1 1 21 13Z'
};
function icon(name){
 return '<svg aria-hidden="true" viewBox="0 0 24 24">'+(name==='drive'?
 '<path fill="#0F9D58" d="M9 2h6L6 19 1 15z"/><path fill="#4285F4" d="M1 15h22l-3 6H4z"/><path fill="#F4B400" d="M9 2h6l8 13h-7z"/><path fill="#EA4335" d="M9 2h6l-3 5z"/><path fill="#1967D2" d="M16 15h7l-3 6z"/><path fill="#188038" d="M1 15h7l-4 6z"/>':
 '<path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" d="'+icons[name]+'"/>')+'</svg>';
}
document.querySelectorAll('[data-i]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.i)));
const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
function paper(style){
 document.documentElement.dataset.paper=style;
 localStorage.setItem('tutorPaper',style);
}
paper(localStorage.getItem('tutorPaper')||'lilac');
const fresh=()=>({id:crypto.randomUUID(),messages:[],source:null,draft:''});
let chats=JSON.parse(sessionStorage.getItem('tutorChats')||'[]'), current=chats[0]||fresh(), busy=false;
function element(parent,tag,text,cls=''){
 const el=document.createElement(tag);el.textContent=text;el.className=cls;parent.append(el);return el;
}
function button(parent,label,action,symbol,cls='item'){
 const el=element(parent,'button','',cls);
 if(symbol)el.innerHTML=icon(symbol);
 element(el,'span',label,'truncate');el.onclick=action;return el;
}
function save(){
 chats=[current,...chats.filter(c=>c.id!==current.id)].slice(0,30);
 try{sessionStorage.setItem('tutorChats',JSON.stringify(chats))}catch{status('Tab storage full. New chats may disappear after refresh.')}

}
function historyList(container,term=''){
 container.replaceChildren();
 for(const c of chats){
  if(!c.title||!c.title.toLowerCase().includes(term.toLowerCase()))continue;
  button(container,c.title,()=>switchTo(c),'chat','item'+(current===c?' selected':''));
 }
 if(!container.children.length)element(container,'p',term?'No matching chats.':'No chats yet');
}
function status(text=''){$('status').textContent=text;$('status').hidden=!text}
function switchTo(c){
 if(busy){$('modal').close();return}
 current.draft=$('q').value;current=c;
 $('modal').close();status();$('q').value=c.draft||'';resize();render();
}
function render(){
 const chatting=current.messages.length>0;
 document.body.classList.toggle('chat',chatting);
 $('log').hidden=!chatting;$('log').replaceChildren();
 $('title').textContent=current.title||'New chat';
 $('active').hidden=!current.source;
 $('source').textContent=current.source?.name||'';
 $('source').insertAdjacentHTML('afterbegin',icon(current.source?.drive?'drive':'file'));
 $('intro').textContent=current.source?'Your source is ready. Ask a question to get started.':'Bring your notes. I’ll help you make sense of them.';
 for(const m of current.messages){
  const el=element($('log'),'div','',m.you?'message you':'message');
  if(!m.you)element(el,'strong','AI Tutor').insertAdjacentHTML('afterbegin','<span class="mark"></span>');
  el.append(document.createTextNode(m.text));
  if(m.image){const img=element(el,'img','');img.alt=m.image.title;img.src=m.image.url}
  if(m.refs?.length){
   element(el,'small','Sources · '+m.refs.join('  ·  '));
  }
 }
 $('log').scrollTop=$('log').scrollHeight;
}
function lock(value){
 busy=value;
 for(const id of ['send','up','drive','new','remove','library','search','settings'])$(id).disabled=value;
 $('restart').disabled=value;
}
async function call(url,body){
 const options={method:'POST',body};
 if(body&&!(body instanceof FormData)){options.headers={'Content-Type':'application/json'};options.body=JSON.stringify(body)}
 const res=await fetch(url,options);
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(Array.isArray(data.detail)?data.detail[0].msg:data.detail||'Request failed. Please try again.');
 return data;
}
function setSource(source){

 if(current.messages.length){const draft=$('q').value;current=fresh();current.draft=draft}
 current.source=source;save();render();$('q').focus();
}
async function upload(file){
 if(!file||busy)return;
 if(!file.name.toLowerCase().endsWith('.pdf'))return status('Choose a PDF file.');
 const form=new FormData();form.append('file',file);
 lock(true);status('Reading your PDF…');
 try{
  const data=await call('/upload',form);
  setSource({name:file.name,id:data.topicId});
  status();
 }catch(e){status(e.message)}finally{lock(false)}
}
$('file').onchange=()=>{upload($('file').files[0]);$('file').value=''};
$('up').onclick=()=>$('file').click();
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{e.preventDefault();if(!$('modal').open)upload(e.dataTransfer.files[0])};
$('remove').onclick=()=>{setSource(null);status()};
$('restart').onclick=$('new').onclick=()=>switchTo(fresh());
async function sync(){
 $('modal').close();lock(true);status('Syncing Google Drive…');
 try{
  const data=await call('/sync-drive');
  if(data.indexed)await chooseIndexed();
  status(data.indexed+' documents indexed · '+data.skipped.length+' skipped');
 }catch(e){status(e.message)}finally{lock(false)}
}
async function send(e){
 e.preventDefault();
 const question=$('q').value.trim();
 if(!question||busy){$('q').focus();return}
 const source=current.source;
 if(!source)return status('Add a PDF or select Google Drive first. Your question will stay here.');
 status();lock(true);$('q').value='';resize();current.draft='';
 current.title ||= question;
 const reply={text:'Looking through your sources…'};
 current.messages.push({you:true,text:question},reply);render();
 try{
  const data=await (source.drive?call('/ask',{query:question,...driveScope(source)}):call('/chat',{topicId:source.id,question}));
  reply.text=data.answer;reply.image=data.image;
  reply.refs=[...new Set((data.sources||[]).map(s=>typeof s==='string'?s:source.name+' · p. '+s.pages))];
 }catch(e){reply.text=e.message;$('q').value||=question;resize()}
 finally{lock(false);save();render()}
}
function resize(){const q=$('q');q.style.height='';q.style.height=Math.max(68,q.scrollHeight)+'px'}
$('q').oninput=()=>{resize();if(!busy)status()};
$('composer').onsubmit=send;
$('q').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing)send(e)};
document.querySelectorAll('[data-prompt]').forEach(el=>el.onclick=()=>{
 $('q').value=el.dataset.prompt;$('q').focus();resize();
});
function modal(title){
 $('heading').textContent=title;
 const body=$('content');body.replaceChildren();$('modal').showModal();return body;
}
$('close').onclick=()=>$('modal').close();
$('modal').onclick=e=>{if(e.target===$('modal'))$('modal').close()};
$('search').onclick=()=>{
 const box=modal('Chat history'),input=element(box,'input',''),results=element(box,'div','');
 input.placeholder='Search by first question';input.focus();input.oninput=()=>historyList(results,input.value);input.oninput();
};
document.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!busy)$('search').click()}
});
$('drive').onclick=async()=>{
 const box=modal('Google Drive');
 const personal=element(box,'section','','drivePanel');
 element(personal,'strong','Select from Google Drive');
 personalDrive(personal);
 const link=element(box,'a','Open Google Drive ↗','driveLink');
 link.href='https://drive.google.com/drive/my-drive';
 link.target='_blank';
 link.rel='noopener noreferrer';
 link.insertAdjacentHTML('afterbegin',icon('drive'));
 element(box,'p','Opens your Drive in a new tab. For a single file, download a PDF there and add it here.');
 button(box,'Add PDF from this device',()=>{$('modal').close();$('up').click()},'clip');
 const panel=element(box,'section','','drivePanel');
 element(panel,'strong','Folder sync');
 const note=element(panel,'p','Checking server setup…');
 try{
  const res=await fetch('/drive-status',{cache:'no-store'});
  if(!res.ok)throw Error();
  const info=await res.json();
  if(!info.ready){
   note.textContent='Setup needed. Sync reads a folder shared with a service account. It does not open a file picker.';
   const details=element(panel,'details','');
   element(details,'summary','Show setup steps');
   const list=element(details,'ol','');
   for(const step of [...info.steps,'Enable the Drive API, share the folder with the service account as Viewer, then restart the server.'])element(list,'li',step);
   return;
  }
  note.textContent='Sync checks your configured folder in the background. '+info.indexed+' documents indexed.';
  if(info.indexed)button(panel,'Select synced files',chooseIndexed,'folder','primary');
  if(info.indexed)button(panel,'Use all indexed files',()=>{$('modal').close();status();setSource({drive:true,name:'Google Drive'})},'drive');
  button(panel,'Sync Google Drive',sync,'drive','primary');
 }catch{
  note.textContent='Could not check folder sync. Restart the updated AI Tutor server and try again.';
 }
};
$('library').onclick=()=>{
 const box=modal('My sources'),seen=new Set();
 for(const c of chats){
  const s=c.source;if(!s||seen.has(s.selection||s.id||s.docIds?.join(',')||'drive'))continue;
  seen.add(s.selection||s.id||s.docIds?.join(',')||'drive');button(box,s.name,()=>{$('modal').close();status();setSource(s)},s.drive?'drive':'file');
 }
 if(!seen.size)element(box,'p','Your sources will appear here.');
 button(box,'Add PDF',()=>{$('modal').close();$('up').click()},'clip');
 button(box,'Google Drive',()=>$('drive').click(),'drive');
};
$('settings').onclick=()=>{
 const box=modal('Settings');
 element(box,'p','Choose your paper color');
 for(const [key,label] of [['lilac','Lilac'],['cream','Parchment'],['mint','Mint green']]){
  button(box,label,()=>{paper(key);$('modal').close()},'file');
 }
 element(box,'p','This tab remembers up to 30 recent chats and sources. Clearing history leaves your indexed files on the server.');
 button(box,'Clear tab history',()=>{
  const confirmBox=modal('Clear chat history?');
  element(confirmBox,'p','This deletes all chats and source shortcuts in this tab.');
  button(confirmBox,'Clear history',()=>{chats=[];sessionStorage.removeItem('tutorChats');switchTo(fresh())},null,'primary');
 },null,'item danger');
};
$('help').onclick=()=>{
 const box=modal('Help & tips');
 for(const line of ['Drop a text-based PDF here or choose Add PDF. For Drive, configure the service account and folder on the server, then sync.','Ask a specific question. Each question is answered independently. Selecting another source starts a new conversation.','Enter sends your question. Shift + Enter adds a line. Press ⌘ K or Ctrl + K to search chats.'])element(box,'p',line);
};
$('q').value=current.draft||'';render();

$('art').innerHTML=`<svg viewBox="0 0 320 148" fill="none" stroke="#272134" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
<ellipse cx="161" cy="137" rx="62" ry="6" fill="#cfc0ed" opacity=".65" stroke="none"/>
<g class="buddy">
<path d="M107 66C107-11 211-11 214 66L206 70C202 4 122 4 115 70Z" fill="#ab8bf9"/>
<path d="M139 111Q142 125 128 131Q118 125 112 132Q108 139 126 138Q145 140 149 113M173 111Q171 129 185 132Q194 125 201 132Q206 139 187 138Q169 140 165 115" fill="#292433"/>
<path d="M147 33Q158 8 173 34L186 54 214 58Q237 61 218 78L198 94 201 116Q204 135 181 124L158 113 132 124Q110 134 115 111L120 92 99 71Q84 55 108 54L134 52Z" fill="#ffda53"/>
<path d="M151 33Q157 22 163 28M122 109l-2 8" stroke="#fff5ae" stroke-width="4"/>
<path d="M120 92Q99 119 82 94M199 96q25 18 41-10" stroke-width="4"/>
<path d="M86 98Q75 103 73 91Q73 84 78 86Q77 77 82 78Q85 78 86 86Q96 80 91 91Z" fill="#fffdf5"/>
<path d="M235 91q-6-4-4-13 2-7 6 1l2-11q4-6 6 2l-1 9q8-7 8 1-1 11-11 14Z" fill="#fffdf5"/>
<g fill="#b99aff"><rect x="96" y="54" width="22" height="39" rx="10" transform="rotate(-9 107 73)"/><rect x="202" y="54" width="22" height="39" rx="10" transform="rotate(9 213 73)"/></g>
<path d="M105 60l4 26M216 61l-4 24"/>
<g fill="#292332" stroke="none"><ellipse cx="145" cy="70" rx="4" ry="7"/><ellipse cx="175" cy="70" rx="4" ry="7"/></g>
<path d="M151 81q8 13 18 0"/>
<g stroke="none" fill="#ff906b"><ellipse cx="137" cy="82" rx="7" ry="4"/><ellipse cx="183" cy="82" rx="7" ry="4"/></g></g>
<path d="M58 39l-5-22 23-5 4 20M55 38q-4-7-11 0t5 6q7-1 6-6M80 32q-4-6-10 0t4 6q7-1 6-6" fill="#926ae7"/>
<path d="M254 37q10 0 13-15 1 13 12 15-11 1-13 15-1-13-12-15M43 94q9-1 10-11 2 10 10 11-8 1-10 11-1-9-10-11" fill="#ffdb56" stroke-width="2.5"/>
<path d="M274 100l19-7m-21 17 13 3M71 66l-16-5M238 17l6-10" stroke="#8761da" stroke-width="4"/>
</svg>`;
$('art').onclick=()=>{
 const buddy=$('art').querySelector('.buddy');
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
 buddy.animate([{transform:'rotate(0)'},{transform:'translateY(-8px) rotate(-9deg)'},{transform:'rotate(7deg)'},{transform:'rotate(0)'}],{duration:520});
};
