const driveScope=source=>({selection:source.selection,doc_ids:source.docIds});
const pickerTypes=['application/pdf','text/plain','application/vnd.google-apps.document'];
const googleScope='https://www.googleapis.com/auth/drive.file';

function useDrive(files,selection,available=files){
 $('modal').close();status();
 const name=files.length===1?files[0].name:files.length+' Drive files';
 setSource({drive:true,name,selection,available:available.map(({id,name})=>({id,name})),docIds:files.map(f=>f.id)});
}

async function chooseIndexed(previous=null){
 const box=modal(previous?.selection?'Choose imported files':'Select synced files');
 const note=element(box,'p','Loading synced documents…');
 try{
  let files=previous?.available;
  if(!previous?.selection){
   const res=await fetch('/drive-files',{cache:'no-store'});
   files=await res.json();
   if(!res.ok)throw Error(files.detail);
  }
  if(!note.isConnected)return;
  note.textContent='Chat and Bloom Quiz will use only the files you check.';
  const filter=element(box,'input','');filter.placeholder='Filter by file or folder';
  const list=element(box,'div','','driveList'),chosen=new Set(previous?.docIds||[]);
  const submit=button(box,'Choose files',()=>useDrive(files.filter(f=>chosen.has(f.id)),previous?.selection,files),'drive','primary');
  submit.disabled=!chosen.size;
  const update=()=>{
   list.replaceChildren();
   for(const f of files){
    const path=(f.folder?f.folder+' / ':'')+f.name;
    if(!path.toLowerCase().includes(filter.value.toLowerCase()))continue;
    const label=element(list,'label','');
    const check=element(label,'input','');check.type='checkbox';check.checked=chosen.has(f.id);
    element(label,'span',path);
    check.onchange=()=>{
     if(check.checked)chosen.add(f.id);else chosen.delete(f.id);
     submit.disabled=!chosen.size||chosen.size>100;
     submit.lastElementChild.textContent=chosen.size>100?'Select up to 100 files':'Use selected ('+chosen.size+')';
    };
   }
   if(!list.children.length)element(list,'p','No files match.');
  };
  filter.oninput=update;update();
 }catch(e){note.textContent=e.message}
}

let libraries;
function loadGoogle(){
 const script=src=>new Promise((resolve,reject)=>{
  const node=document.createElement('script');node.src=src;node.onload=resolve;
  node.onerror=()=>reject(Error('Could not load Google. Check your connection and reopen Drive.'));
  document.head.append(node);
 });
 libraries ||= Promise.all([
  script('https://accounts.google.com/gsi/client'),
  script('https://apis.google.com/js/api.js').then(()=>new Promise((resolve,reject)=>
   gapi.load('picker',{callback:resolve,onerror:()=>reject(Error('Google Picker failed to load.'))})))
 ]).catch(e=>{libraries=null;throw e});
 return libraries;
}

async function importPicked(files,token){
 if(!files.length||files.length>10)return status('Select one to ten Drive files.');
 lock(true);
 try{
  const form=new FormData();
  form.append('metadata',JSON.stringify(files.map(({id,name})=>({id,name}))));
  for(const f of files){
   status('Reading '+f.name+'…');
   if(!pickerTypes.includes(f.mimeType))throw Error('Select PDF, TXT or Google Docs only.');
   const doc=f.mimeType===pickerTypes[2];
   const url='https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(f.id)+
     (doc?'/export?mimeType=text%2Fplain':'?alt=media&supportsAllDrives=true');
   const res=await fetch(url,{headers:{Authorization:'Bearer '+token},redirect:'error'});
   if(!res.ok)throw Error('Unable to read '+f.name+'. Check download permissions and try again.');
   const blob=await res.blob();
   if(blob.size>20*1024*1024)throw Error('Choose files under 20 MB each.');
   form.append('files',blob.slice(0,blob.size,doc?'text/plain':f.mimeType),f.name);
  }
  status('Indexing your selection…');
  const result=await call('/sync-drive',form);
  useDrive(files,result.selection);
 }catch(e){status(e.message)}finally{lock(false)}
}

function pickerSettings(panel,cfg){
 const settings=element(panel,'details','');
 element(settings,'summary','Browser setup');
 element(settings,'p','Only public Google Picker settings are saved in this browser. Never enter a client secret or account password.');
 const fields={};
 for(const [key,label] of [['appId','Project number'],['apiKey','Restricted browser key'],['clientId','Web client ID']]){
  const field=element(element(settings,'label',label),'input','');
  field.autocomplete='off';
  if(key==='apiKey')field.type='password';
  field.value=cfg[key]||'';
  fields[key]=field;
 }
 const message=element(settings,'p','');
 button(settings,'Save browser settings',()=>{
  const values=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]));
  if(!/^\d+$/.test(values.appId)||!/^AIza[\w-]{35}$/.test(values.apiKey)){
   message.textContent='Check the project number and the restricted browser key.';return;
  }
  if(values.clientId&&(!values.clientId.startsWith(values.appId+'-')||!values.clientId.endsWith('.apps.googleusercontent.com'))){
   message.textContent='Enter the Web client ID for this project.';return;
  }
  localStorage.setItem('tutor-picker',JSON.stringify(values));
  $('modal').close();$('drive').click();
 },'settings');
}

async function personalDrive(panel){
 const note=element(panel,'p','Checking Google Picker setup…');
 try{
  const res=await fetch('/drive-picker-config',{cache:'no-store'});
  if(!res.ok)throw Error('Restart the updated AI Tutor server to enable Google Picker.');
  let cfg=await res.json();
  if(!cfg.clientId||!cfg.appId||!cfg.apiKey){
   const local=JSON.parse(localStorage.getItem('tutor-picker')||'{}');
   cfg={...cfg,...local};
   pickerSettings(panel,cfg);
  }
  if(!note.isConnected)return;
  if(!cfg.appId||!cfg.clientId||!cfg.apiKey){
   note.textContent=cfg.apiKey&&cfg.appId?'Add the Web client ID to finish Google sign-in.':'Google Picker needs a one-time setup for this app.';
   const details=element(panel,'details','');
   element(details,'summary','How to enable file selection');
   const list=element(details,'ol','');
   for(const step of ['Enable Google Drive API and Google Picker API in the same Google Cloud project.',
     'Create a Web OAuth client with '+location.origin+' as an authorized JavaScript origin. Add your account as a test user if needed.',
     'Set GOOGLE_PICKER_CLIENT_ID, GOOGLE_PICKER_PROJECT_NUMBER and GOOGLE_PICKER_BROWSER_KEY on the server. Use a browser key restricted to this site and Picker API.',
     'Restart the server. Choose files from Drive will appear here.'])element(list,'li',step);
   return;
  }
  note.textContent='Loading Google Picker…';
  await loadGoogle();
  if(!note.isConnected)return;
  note.textContent='Select up to 10 PDFs, Google Docs or text files. AI Tutor processes copies on this server.';
  const fail=()=>{lock(false);status('Google did not connect. Allow pop-ups and sign in again.')};
  const auth=google.accounts.oauth2.initTokenClient({
   client_id:cfg.clientId,scope:googleScope,include_granted_scopes:false,error_callback:fail,
   callback:result=>{
    if(!result.access_token||result.error)return fail();
    try{
     const view=new google.picker.DocsView(google.picker.ViewId.DOCS)
      .setIncludeFolders(true).setSelectFolderEnabled(false).setMimeTypes(pickerTypes.join(','));
     const picker=new google.picker.PickerBuilder().addView(view)
      .enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
      .setAppId(cfg.appId).setDeveloperKey(cfg.apiKey).setOAuthToken(result.access_token)
      .setCallback(event=>{
       if(event.action===google.picker.Action.CANCEL){lock(false);status();picker.dispose()}
       if(event.action===google.picker.Action.PICKED){
        picker.dispose();lock(false);importPicked(event.docs,result.access_token);
       }
      }).build();
     picker.setVisible(true);
    }catch{fail()}
   }
  });
  button(panel,'Choose files from Drive',()=>{
   $('modal').close();lock(true);status('Choose your Google account…');
   try{auth.requestAccessToken({prompt:'select_account'})}catch{fail()}
  },'drive','primary');
 }catch(e){note.textContent=e.message}
}
