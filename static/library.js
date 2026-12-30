const books=JSON.parse(sessionStorage.getItem('tutorBooks')||'[]');
const sampleBook={id:'sample',name:'Sample · Fluid mechanics',pages:[
 'Pressure is the force acting perpendicular to a surface divided by its area. The SI unit of pressure is the pascal, equal to one newton per square metre. In a stationary liquid, pressure increases with depth because of the weight of the liquid above.',
 'Pascal’s law states that a change in pressure applied to a confined fluid is transmitted undiminished throughout the fluid. A hydraulic lift uses this principle to move a heavy load with a small input force. The larger piston travels a shorter distance.',
 'Viscosity measures a fluid’s resistance to flow. Honey has a higher viscosity than water and flows more slowly under similar conditions. Heating most liquids reduces their viscosity, making them easier to pour.'
]};
function localSource(ids,passageOnly=false){
 const chosen=books.filter(b=>ids.includes(b.id));
 if(!chosen.length)return null;
 return {local:true,ids:chosen.map(b=>b.id),passageOnly,name:chosen.length===1?chosen[0].name:chosen.length+' files'};
}
// A restored conversation must never search an incomplete set after storage overflow.
function ensureAvailable(source){
 if(source.ids.some(id=>!books.some(b=>b.id===id)))throw Error('Some files have expired. Add them again or choose files in My sources.');
}
function storeBooks(){
 try{sessionStorage.setItem('tutorBooks',JSON.stringify(books));return ''}
 catch{return 'Large files are available until you refresh this tab.'}
}
function useSample(){
 if(!books.some(b=>b.id==='sample'))books.push(sampleBook);
 storeBooks();$('modal').close();setSource(localSource(['sample'],true));
 status('Sample notes · Try “What is viscosity?” or “How does a hydraulic lift work?”');
}
async function readPages(file){
 if(file.size>100*1024*1024)throw Error('Over 100 MB');
 if(/\.txt$/i.test(file.name))return [await file.text()];
 if(!/\.pdf$/i.test(file.name))throw Error('Choose PDF or TXT');
 const pdf=await import('/static/vendor/pdfjs/pdf.min.mjs');
 pdf.GlobalWorkerOptions.workerSrc='/static/vendor/pdfjs/pdf.worker.min.mjs';
 const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
 const pages=[];
 try{
  const doc=await task.promise;
  for(let n=1;n<=doc.numPages;n++){
   const page=await doc.getPage(n);
   const text=await page.getTextContent();
   pages.push(text.items.map(i=>i.str).join(' '));page.cleanup();
  }
  return pages;
 }finally{await task.destroy()}
}
async function addBooks(files){
 if(busy||!files.length)return;
 lock(true);
 const ids=(current.source?.ids||[]).filter(id=>id!=='sample'),errors=[];
 try{
  for(const file of files){
   status('Reading '+file.name+'…');
   try{
    const pages=(await readPages(file)).map(p=>p.replace(/\s+/g,' ').trim());
    if(!pages.some(Boolean))throw Error('No readable text. Scanned PDFs need OCR.');
    let name=file.name,n=2;
    while(books.some(b=>b.name===name))name=file.name+' ('+(n++)+')';
    const id=crypto.randomUUID();books.push({id,name,pages});ids.push(id);
   }catch(e){errors.push(file.name+' · '+e.message)}
  }
  if(files.length>errors.length)setSource(localSource(ids,current.source?.passageOnly&&!current.source.ids.includes('sample')));
  status([...errors,storeBooks()].filter(Boolean).join(' · '));
 }finally{lock(false)}
}
$('up').onclick=()=>$('file').click();
$('file').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';addBooks(files)};
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{
 e.preventDefault();
 if(e.dataTransfer.files.length&&!busy){$('modal').close();addBooks(Array.from(e.dataTransfer.files))}
});

function openLibrary(){
 const box=modal('My sources'),chosen=new Set(books.filter(b=>current.source?.ids?.includes(b.id)).map(b=>b.id));
 button(box,'Add PDFs or text files',()=>{$('modal').close();$('up').click()},'clip');
 button(box,'Choose from Google Drive',()=>$('drive').click(),'drive');
 button(box,'Try sample notes · Fluid mechanics',useSample,'file');
 if(books.length){
  const filter=element(box,'input','');filter.placeholder='Search filenames';
  const list=element(box,'div','','driveList');
  const all=button(box,'Select all',null);
  const mode=element(box,'label','','bookMode'),only=element(mode,'input','');
  only.type='checkbox';only.checked=!!current.source?.passageOnly;
  element(mode,'span','Show matching passages only');
  const apply=button(box,'Use selected',()=>{
   $('modal').close();status();setSource(localSource([...chosen],only.checked));
  },'file','primary');
  function count(){
   apply.disabled=!chosen.size;
   apply.lastElementChild.textContent='Use selected ('+chosen.size+')';
   const full=chosen.size===books.length;
   all.lastElementChild.textContent=full?'Deselect all':'Select all';
   all.onclick=()=>{if(full)chosen.clear();else for(const b of books)chosen.add(b.id);update()};
  }
  function update(){
   list.replaceChildren();
   for(const b of books){
    if(!b.name.toLowerCase().includes(filter.value.trim().toLowerCase()))continue;
    const row=element(list,'div','','bookRow'),label=element(row,'label','');
    const check=element(label,'input','');check.type='checkbox';check.checked=chosen.has(b.id);
    check.onchange=()=>{if(check.checked)chosen.add(b.id);else chosen.delete(b.id);count()};
    element(label,'span',b.name);
    const remove=button(row,'',()=>{
     books.splice(books.indexOf(b),1);chosen.delete(b.id);
     for(const c of new Set([...chats,current])){
      if(c.source?.ids?.includes(b.id))c.source=localSource(c.source.ids,c.source.passageOnly);
     }
     save();status(storeBooks());render();update();
    },'x','icon');
    remove.setAttribute('aria-label','Remove '+b.name);
   }
   if(!list.children.length)element(list,'p',books.length?'No matching files.':'No local files.');
   count();
  }
  filter.oninput=update;update();
  element(box,'p','Local files stay in this tab. Removing a file keeps earlier answers in chat history.');
 }
 const seen=new Set();
 for(const c of chats){
  const s=c.source;
  if(!s||s.local)continue;
  const key=s.selection||s.id||s.docIds?.join(',')||'drive';
  if(seen.has(key))continue;
  if(!seen.size)element(box,'strong','Recent sources');
  seen.add(key);
  button(box,s.name,()=>{
   if(s.available?.length>1)return chooseIndexed(s);
   $('modal').close();status();setSource(s);
  },s.drive?'drive':'file');
 }
}
$('library').onclick=openLibrary;
$('source').onclick=()=>current.source?.available?.length>1?chooseIndexed(current.source):openLibrary();

function* chunks(book){
 for(const [i,text] of book.pages.entries()){
  for(let start=0;start<text.length;){
   let end=Math.min(text.length,start+900);
   if(end<text.length){
    const boundary=text.lastIndexOf(' ',end);
    if(boundary>start+600)end=boundary;
   }
   yield {file_name:book.name,page:i+1,chunk_text:text.slice(start,end)};
   if(end===text.length)break;
   start=end-100;
  }
 }
}
const ignored=new Set('a an the is are be been of for what how do does can could it and or to in there this these that why when where which me my from on with i we you your tell please explain simply simple terms concept summarize summary key points about notes files documents give show'.split(' '));
function keywords(text){
 return new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>!ignored.has(w)).map(w=>w.replace(/(?<=.{3})s$/,'')));
}
function findPassages(source,question,limit){
 ensureAvailable(source);
 const terms=keywords(question),general=!question||(!terms.size&&/summar|key points/i.test(question));
 const groups=[];
 for(const book of books.filter(b=>source.ids.includes(b.id))){
  const ranked=[];
  for(const p of chunks(book)){
   let score=1;
   if(!general){
    const words=keywords(p.chunk_text);
    score=[...terms].filter(t=>words.has(t)).length;
    if(!score)continue;
   }
   ranked.push({score,p});
   if(general&&ranked.length===limit)break;
  }
  ranked.sort((a,b)=>b.score-a.score);groups.push(ranked.slice(0,limit));
 }
 const hits=[];
 for(let i=0;i<limit;i++)for(const g of groups)if(g[i])hits.push(g[i]);
 hits.sort((a,b)=>b.score-a.score);
 return hits.slice(0,limit).map(h=>h.p);
}
async function libraryAnswer(source,question){
 const passages=findPassages(source,question,5);
 if(!passages.length)return {answer:'No matching passage in the selected notes. Try another keyword or change My sources.'};
 if(!source.passageOnly){
  try{
   const result=await call('/library-answer',{question,passages});
   if(result.sources?.length)return {...result,passages};
  }catch(e){return {answer:'AI answer unavailable. Here are the matching passages.',passages}}
 }
 return {answer:'Matching passages from your notes',passages};
}
async function libraryQuiz(source){
 const passages=findPassages(source,'',100);
 if(!passages.length)throw Error('Add your files again to start a quiz.');
 return (await call('/library-quiz',passages)).questions;
}
if(location.pathname==='/drive')openLibrary();
