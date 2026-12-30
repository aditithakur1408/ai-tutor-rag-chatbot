(()=>{
const svg=body=>`<svg aria-hidden="true" viewBox="0 0 100 108" fill="none" stroke="#34342b" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
const species=['Marigold','Cosmos','Bluebell','Daisy','Poppy','Aster'];
const palette=['#ffac40','#ff97af','#8bbffc','#fff9df','#ff795a','#c19afa'];
function flower(progress,kind){
 const y=74-42*progress, size=progress===1?1:.3+.55*progress;
 const petals=kind%2?8:6;
 return svg(`<ellipse cx="51" cy="100" rx="32" ry="5" fill="#303823" opacity=".12" stroke="none"/>
 <path d="M50 80 Q44 65 50 ${y}" stroke="#435536" stroke-width="4"/>
 ${progress>0?`<path fill="#9bc76c" d="M48 74Q26 75 22 53Q42 52 48 74Z"/><path d="M48 74L33 62"/>`:''}
 ${progress>.3?'<path fill="#7db55b" d="M49 65Q49 44 79 45Q75 66 49 65Z"/><path d="M49 65L67 53"/>':''}
 <g transform="translate(50 ${y}) scale(${size})">${progress>.45?
 repeat(petals,i=>`<ellipse fill="${palette[kind]}" rx="${petals===8?9:11}" ry="14" cy="-13" transform="rotate(${i*360/petals})"/>`)+
 '<circle r="11" fill="#ffdb69"/><path d="M-5-2v1M5-2v1M-3 3q3 3 6 0"/>':
 '<path d="M0 4Q-30 1-30-24Q-4-22 0 4Q1-28 29-31Q27-6 0 4Z" fill="#9ac76d"/>'}</g>
 <path d="M29 77h42l-6 22H35Z" fill="#dc8055"/><rect x="25" y="70" width="50" height="10" rx="3" fill="#ffad76"/>
 <path d="M43 86v2m14-2v2m-10 3q3 3 6 0"/>
 ${progress===1?'<path fill="#ffda61" stroke-width="1.7" d="M11 23q1 9 7 10-6 1-7 10-1-9-7-10 6-1 7-10M85 7q1 8 6 9-5 1-6 9-1-8-6-9 5-1 6-9"/>':''}`);
}
const addArt=(id,art)=>$(id).insertAdjacentHTML('afterbegin',art);
const notes=svg('<g transform="rotate(-11 50 50)"><rect x="17" y="18" width="60" height="78" rx="7" fill="#ec9056"/><rect x="23" y="13" width="56" height="76" rx="6" fill="#fff9ed"/><path d="M34 31h33M34 43h22M34 55h29M34 67h16"/><path d="M51 83l3-16 33-32 10 10-33 33Z" fill="#ffbf51"/><path d="M54 67l10 11m15-35 10 10M51 83l6-3-5-4Z" fill="#333"/></g>');
const bulb=svg('<g transform="rotate(13 50 54)"><path fill="#ffdb79" d="M38 77C38 65 20 62 20 40a30 30 0 0 1 60 0C80 62 62 65 62 77Z"/><path d="M47 76l-7-30 10 8 10-8-7 30M31 36q2-12 14-15"/><path d="M39 77h22v15l-6 6H45l-6-6z" fill="#bca9f4"/><path d="M39 84h22M41 91h18M4 42h7M12 12l6 6M82 12l6-6M89 42h8"/></g>');
addArt('summary',notes);addArt('explain',bulb);
addArt('play',flower(1,1));
addArt('garden','<svg aria-hidden="true" viewBox="0 0 24 24" fill="#96bd70" stroke="currentColor" stroke-width="1.5"><path d="M12 21v-7Q2 14 2 5Q12 5 12 14Q12 2 22 2Q22 13 12 14" stroke-linecap="round"/></svg>');
const demo=[
 ['Which data structure works like a stack of plates?','Stack','Queue','Graph','A stack removes the last item added first, just like taking the top plate.'],
 ['What carries sound from a ringing bell to your ears in a classroom?','Vibrating air','Light rays','Magnetic fields','The bell vibrates and creates pressure waves in the air.'],
 ['Which search repeatedly halves a sorted list?','Binary search','Linear search','Depth-first search','Binary search compares the target to the middle item and rules out half of the remaining list.'],
 ['What do plants take in from the air during photosynthesis to make sugars?','Carbon dioxide','Helium','Oxygen','Plants use light energy to turn carbon dioxide and water into sugars.'],
 ['Which part of a computer usually loses its contents when power goes off?','RAM','SSD','Hard drive','Ordinary RAM needs power to hold the data being used.'],
 ['On a graph of distance against time, what does the slope tell you?','Speed','Mass','Temperature','The slope is the change in distance divided by the change in time.'],
 ['Which planet has the shortest year?','Mercury','Venus','Earth','Mercury takes about 88 Earth days to orbit the Sun.'],
 ['Which number is prime?','29','21','39','Only 1 and 29 divide 29 evenly. Both 21 and 39 are divisible by 3.']
];
function shuffled(items){
 const result=[...items];
 for(let i=result.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];
 }
 return result;
}
let stats=JSON.parse(localStorage.getItem('bloomStats')||'null')||{flowers:0,best:0};
const update=()=>{$('gardenCount').textContent='My garden · '+stats.flowers};
update();
const box=$('content');
let round=null, loading=false;
function open(){
 if(!$('modal').open)modal('Bloom Quiz');
 $('modal').classList.add('bloom');
}
$('modal').addEventListener('close',()=>$('modal').classList.remove('bloom'));
function garden(){
 open();$('heading').textContent='My garden';box.replaceChildren();
 const patch=element(box,'div','','patch');
 patch.innerHTML=stats.flowers?repeat(Math.min(stats.flowers,6),i=>flower(1,i)):flower(0,0);
 element(box,'h3',stats.flowers?stats.flowers+' flower'+(stats.flowers===1?'':'s')+' grown':'Your first seed is ready');
 element(box,'p',stats.flowers?'Best streak · '+stats.best+' correct in a row. Collect all six varieties.':'Answer questions to grow a plant. Get every question right, including retries, to keep your flower.');
 element(box,'small','Progress is saved in this browser.');
 button(box,round?'Resume quiz':'Play Bloom Quiz',play,null,'primary');
}
$('garden').onclick=garden;
$('play').onclick=play;
async function play(){
 open();$('heading').textContent='Bloom Quiz';box.replaceChildren();
 if(round&&round.source===current.source)return draw();
 round=null;
 element(box,'p','Preparing your questions…');
 if(loading)return;
 const source=current.source;
 loading=true;
 try{
  const items=source?.local?await libraryQuiz(source):source?(await call('/quiz',source.drive?{drive:true,...driveScope(source)}:{topicId:source.id})).questions:
    shuffled(demo).slice(0,5).map(([prompt,answer,b,c,explanation])=>({prompt,answer,options:[answer,b,c],explanation,ref:'Starter mix'}));
  if(!$('modal').open||$('heading').textContent!=='Bloom Quiz')return;
  round={source:current.source,items,queue:[...items],solved:0,streak:0,first:0,attempts:0,kind:stats.flowers%6,name:source?.name||'Starter mix'};
  draw();
 }catch(e){
  if(!$('modal').open||$('heading').textContent!=='Bloom Quiz')return;
  box.replaceChildren();element(box,'p',e.message);
  button(box,'Back to study space',()=>$('modal').close(),null,'primary');
 }finally{loading=false}
}
function draw(){
 const r=round,q=r.queue[0],n=r.items.length;
 box.replaceChildren();
 const banner=element(box,'div','','banner');
 banner.innerHTML=flower(r.solved/n,r.kind);
 const info=element(banner,'div','');
 element(info,'strong',r.name,'truncate');
 element(info,'span',r.solved+' / '+n+' grown  ·  '+r.streak+' streak');
 const track=element(info,'div','','track');
 for(let j=0;j<n;j++)element(track,'i','',j<r.solved?'filled':'');
 if(r.attempts===0&&!r.pick)element(box,'small',r.name==='Starter mix'?'Play a starter round, or add a source for a custom quiz.':'Choose the missing word from your source.');
 element(box,'h3',q.prompt);
 const answers=element(box,'div','','answers');
 q.order ||= shuffled(q.options);
 q.order.forEach((choice,i)=>{
  const option=button(answers,choice,()=>{
   if(r.pick)return;
   r.pick=choice;
   if(choice===q.answer){
    r.streak++;r.solved++;
    if(!q.missed)r.first++;
    stats.best=Math.max(r.streak,stats.best);
   }else{q.missed=true;r.streak=0}
   r.attempts++;draw();
  },null,'option');
  const number=document.createElement('b');number.textContent=i+1;option.prepend(number);
  if(r.pick){
   option.disabled=true;
   if(choice===q.answer)option.classList.add('correct');
   else if(choice===r.pick)option.classList.add('wrong');
  }
 });
 if(r.pick){
  const correct=r.pick===q.answer;
  const feedback=element(box,'div','','feedback');
  feedback.setAttribute('role','status');
  element(feedback,'strong',correct?'Correct! Your plant grew.':'Almost! Try this one again shortly.');
  element(feedback,'div',q.explanation);
  element(feedback,'small',q.ref);
  const next=button(box,r.solved===n?'Collect flower':'Continue',()=>{
   r.queue.shift();
   if(!correct){q.order=null;r.queue.push(q)}
   r.pick=null;
   if(!r.queue.length)finish();else draw();
  },null,'primary');
  next.focus({preventScroll:true});
 }else answers.firstElementChild.focus({preventScroll:true});
 $('modal').scrollTop=0;
}
function finish(){
 const r=round;round=null;stats.flowers++;
 localStorage.setItem('bloomStats',JSON.stringify(stats));update();
 box.replaceChildren();
 element(box,'div','','prize').innerHTML=flower(1,r.kind);
 element(box,'h3','You grew a '+species[r.kind].toLowerCase()+'!');
 element(box,'p',r.first+' of '+r.items.length+' correct on the first try. All questions mastered.');
 button(box,'View my garden',garden,null,'primary');
 button(box,'Play again',play,null,'again');
}
document.addEventListener('keydown',event=>{
 if(!$('modal').open||!round||round.pick||event.repeat||!['1','2','3'].includes(event.key))return;
 box.querySelectorAll('.option')[Number(event.key)-1]?.click();
});
})();
