(()=>{
const root=document.querySelector('#wave-story'); if(!root)return;
const $=s=>root.querySelector(s), all=s=>Array.from(root.querySelectorAll(s))
const clamp=x=>Math.max(0,Math.min(1,x))
const chapters=[
 [['同相','從兩道相同的波開始','同頻率、同方向、等振幅。兩支向量指向同一邊，頭尾相接，總長正好是兩倍。','A + A = 2A',0],
 ['錯開','把第二支轉九十度','波峰錯開四分之一個週期。兩支向量形成直角，橘線的長度可以用畢氏定理算出來。','√(A² + A²) = √2 A',90],
 ['相消','回到原點','再轉九十度，第二支向量剛好走回起點。右圖的橘線就這樣變成一條水平線。','A − A = 0',180]],
 [['先猜','如果把它們加起來？','先藏起答案。注意兩道波重疊的地方，藍色虛線與綠線此刻一起升降。觀眾會把合成波畫在哪裡？','',0],
 ['揭曉','讓答案動起來','橘點跟著左圖的合成向量上下移動。請觀眾看右邊，橘色波峰有多高？','',0],
 ['相消','波還在動，總和呢？','現在兩道波上下相反。盯著橘點看，無論兩道波怎麼走，橘點都停在零。','',180]]
]
if(root.dataset.language==='en'){const words=["In phase", "Start with two identical waves", "Equal frequency, direction and amplitude. The vectors point the same way and add head to tail to twice the length.", "A + A = 2A", "Out of phase", "Rotate the second vector by ninety degrees", "The peaks shift by a quarter period. The vectors form a right angle. The orange length follows the Pythagorean theorem.", "√(A² + A²) = √2 A", "Cancellation", "Return to the origin", "Rotate another ninety degrees. The second vector returns to the origin. The sum lies on the horizontal axis.", "A − A = 0", "Predict", "What happens when we add them?", "Hide the answer. Notice where the dashed blue and green lines rise together. Where would you draw the sum?", "", "Reveal", "Animate the answer", "The orange point follows the sum of the vectors. How high is the orange wave peak?", "", "Cancel", "The waves move. What about the sum?", "The waves now move in opposite directions. Watch the orange point stay at zero.", ""]; let i=0; chapters.forEach(rows=>rows.forEach(row=>{for(let k=0;k<4;k++)row[k]=words[i++]}));}
const labels={"停穩後自動播放": "Autoplay after settling", "讀完後向下滾動播放": "Scroll to play after reading", "點選目前步驟播放": "Select this step to play", "再往下捲一次，原地播放": "Scroll once to play here", "靜態圖解": "Still diagram", "先讀推導，再看動畫": "Read the derivation first", "點選下一步繼續": "Select the next step", "向下捲動繼續": "Scroll to continue", "暫停動畫": "Pause animation", "播放動畫": "Play animation", "繼續動畫": "Resume animation", "重播動畫": "Replay animation"};
const trText=s=>root.dataset.language==='en'?(labels[s]||s):s;
const reduced=matchMedia('(prefers-reduced-motion: reduce)')

const head=()=>document.querySelector('#quarto-header')?.offsetHeight||0
const make=(tag,cls,content)=>{const el=document.createElement(tag);el.className=cls;if(content)el.textContent=content;return el}
const replay=$('#motion')
const playback = [[false,true,true],[false,false,false]] // true waits for the next gesture
const tracks=all('.track').map((el,n)=>{
 const rows=chapters[n],find=s=>el.querySelector(s)
 const flow=make('div','flow'),plate=make('div','plate'),copy=make('div','copy')
 const label=find('.tag'), name=make('span','')
 name.append(...label.childNodes)
 label.append(name,make('small','',trText(n?'停穩後自動播放':'讀完後向下滾動播放')))
 const link=find('.copy a'),ticks=find('.ticks'),host=find(n?'.frame':'#diagram')
 plate.append(label,find('.panel'),find('.ctrl'))
 flow.append(copy,plate);el.replaceChildren(flow)
 const tr={el,n,plate,flow,rows,steps:[],buttons:[],index:-1,angle:0,clock:0,host}
 rows.forEach(([label,title,text,formula],i)=>{
 const block=make('section','scene')
 block.append(make('small','','0'+(i+1)+'　'+label),make('h2','',title),make('p','',text))
 if(formula)block.append(make('div','formula',formula))
 if(link&&i===rows.length-1)block.append(link)
 copy.append(block);tr.steps.push(block)
 const btn=make('button','','0'+(i+1)+' '+label)
 btn.onclick=()=>{
 if(tr.waiting&&i===tr.index&&!pending){play(tr);return}
 if(tr.short){select(tr,i,true);return}
 if(tr.index===i&&tr.visible&&!pending)return
 jump(tr,i)

 }
 tr.buttons.push(btn);ticks.append(btn)
 })
 return tr
})
function measure(){
 const h=head(),win=innerHeight-h
 root.style.setProperty('--window',win+'px');root.style.setProperty('--head',h+'px')
 for(const tr of tracks){
 tr.flow.classList.remove('short')
 const ph=tr.plate.offsetHeight,stacked=matchMedia('(max-width:760px)').matches
 tr.short=stacked?win-ph<195:tr.plate.scrollHeight>win+2
 tr.flow.classList.toggle('short',tr.short)
 tr.flow.style.setProperty('--plate',ph+'px')
 tr.focus=h+(stacked?(ph+win)/2:win/2)
 }
 update()
}
function draw(tr){
 interference(tr.host,tr.angle,1,tr.n?tr.clock:.65,!tr.n||tr.index>0)
}
function animate(tr,duration){
 cancelAnimationFrame(tr.raf)
 tr.resume=null
 let start=performance.now(),elapsed=0
 const before=tr.angle,goal=tr.rows[tr.index][4],clock=tr.clock
 if(!duration){tr.angle=goal;draw(tr);if(tr.n)replay.textContent=trText('播放動畫');return}
 if(tr.n)replay.textContent=trText('暫停動畫')
 tr.resume=()=>{
 start=performance.now()-elapsed
 replay.textContent=trText('暫停動畫')
 tr.raf=requestAnimationFrame(frame)
 }
 function frame(now){
 elapsed=Math.max(0,now-start)
 const p=clamp(elapsed/duration),a=clamp(p*1.6)
 tr.angle=before+(goal-before)*a*a*(3-2*a)
 if(tr.n)tr.clock=clock-2*Math.PI*(p*p*(3-2*p))
 draw(tr)
 if(p<1)tr.raf=requestAnimationFrame(frame)
 else if(tr.n)replay.textContent=trText('重播動畫')
 }
 tr.raf=requestAnimationFrame(frame)
}
replay.onclick=()=>{
 const tr=tracks[1]
 if(replay.textContent===trText('暫停動畫')){cancelAnimationFrame(tr.raf);replay.textContent=trText('繼續動畫')}
 else if(replay.textContent===trText('繼續動畫')&&tr.resume)tr.resume()
 else animate(tr,3000)
}
function select(tr,i,visible){
 if(tr.index===i&&tr.visible===visible)return
 tr.index=i;tr.visible=visible
 tr.steps.forEach((s,k)=>{
 s.classList.toggle('current',i===k)
 tr.buttons[k].classList.toggle('on',i===k)
 tr.buttons[k].setAttribute('aria-pressed',i===k)
 })
 if(tr.n)$('#count').textContent='0'+(i+1)+' / '+String(tr.steps.length).padStart(2,'0')
 tr.waiting = visible && playback[tr.n][i] && !reduced.matches
 if(tr.waiting){
 cancelAnimationFrame(tr.raf)
 tr.resume=null
 if(tr.n)replay.textContent=trText('播放動畫')
 tr.angle= i ? tr.rows[i-1][4] : tr.rows[i][4]
 draw(tr)
 } else animate(tr,visible&&!reduced.matches?(tr.n?2450:620):0)
 hint(tr)
}
function hint(tr){
 const touch=matchMedia('(pointer: coarse)').matches||tr.short
 const text=tr.waiting?(touch?'點選目前步驟播放':'再往下捲一次，原地播放')
   :reduced.matches?'靜態圖解':tr.n?'停穩後自動播放'
   :tr.index===0?'先讀推導，再看動畫':touch?'點選下一步繼續':'向下捲動繼續'
 tr.plate.querySelector('.tag small').textContent=trText(text)
 tr.buttons.forEach((b,i)=>b.classList.toggle('playable',tr.waiting&&i===tr.index))
}
function play(tr){
 tr.waiting=false; hint(tr)
 if(!reduced.matches) animate(tr,tr.n?2450:620)
}
let pending=null,quietTimer=0,naturalTimer=0,lastGesture=0

const reader=$('#read')
function stopOffset(tr,i){
 const step=tr.steps[i]
 if(!step)return reader.getBoundingClientRect().top-head()-24
 const box=step.getBoundingClientRect()
 return box.top+box.height/2-tr.focus
}
function jump(tr,i,dir=0){
 pending={tr,i,dir}; clearTimeout(quietTimer);clearTimeout(naturalTimer)
 cancelAnimationFrame(tr.raf)
 scrollTo({top:scrollY+stopOffset(tr,i),behavior:reduced.matches?'instant':'smooth'})
 settle()
}
function settle(){
 clearTimeout(quietTimer)
 quietTimer=setTimeout(()=>{
 if(!pending)return
 const {tr,i}=pending;pending=null
 if(!tr.steps[i]||!plateFits(tr)){update();return}
 tr.visible=false
 for(const other of tracks)if(other!==tr)select(other,other.index,false)
 select(tr,i,true)
 },350)
}
const points=tracks.flatMap(tr=>tr.steps.map((_,i)=>({tr,i})))
// The article entrance is a final stop, with no animation or stops inside it.
const speaker=tracks.at(-1)
points.push({tr:speaker,i:speaker.steps.length})
function plateFits(tr){
 const r=tr.plate.getBoundingClientRect()
 return r.top>=head()-2&&r.bottom<=innerHeight+2
}
function interrupt(){
 if(pending){clearTimeout(quietTimer);pending=null}
 for(const tr of tracks)cancelAnimationFrame(tr.raf)
 clearTimeout(naturalTimer)
}
addEventListener('wheel',e=>{
 if(!root.contains(e.target)||e.ctrlKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return
 if(e.target.closest('input,textarea,select'))return
 const dir=Math.sign(e.deltaY)
 const now=performance.now()
 const fresh=now-lastGesture>220
 lastGesture=now

 const active=tracks.find(t=>t.visible && plateFits(t) && t.waiting)
 if(active && dir>0 && !pending){
 if(!fresh){e.preventDefault();return}
 e.preventDefault();play(active);return
 }

 if(pending){
   e.preventDefault()
   if(dir===-pending.dir){
     const k=points.findIndex(p=>p.tr===pending.tr&&p.i===pending.i)
     const back=points[k+dir]
     if(back&&!back.tr.short)jump(back.tr,back.i,dir)
   }
   return
 }
 const win=innerHeight-head()
 const stops=points.filter(p=>!p.tr.short).map(p=>({...p,offset:stopOffset(p.tr,p.i)}))
 if(!stops.length)return
 const first=stops[0],last=stops.at(-1)
 const reach=Math.max(win*.65,Math.min(win,Math.abs(e.deltaY)))
 if(first.offset>reach||last.offset < -3)return
 const next=(dir>0?stops:stops.reverse()).find(p=>dir*p.offset>3)
 if(!next)return
 if(!fresh){e.preventDefault();return}
 e.preventDefault()
 interrupt()
 jump(next.tr,next.i,dir)
},{passive:false})
addEventListener('pointerdown',()=>{if(pending)interrupt()},{passive:true})
addEventListener('keydown',()=>{if(pending)interrupt()})
function update(){
 clearTimeout(naturalTimer)
 const h=head(),y=scrollY


 if(pending){settle();return}
 for(const tr of tracks){
 const r=tr.el.getBoundingClientRect()
 const i=tr.short?Math.max(0,tr.index):Math.max(0,tr.steps.findLastIndex((s,i)=>{
 const box=s.getBoundingClientRect()
 return box.top<=tr.focus+(tr.index>=i?12:-12)
 }))
 const visible=r.top<=tr.focus&&r.bottom>tr.focus&&plateFits(tr)
 if(tr.index<0||!visible){select(tr,i,visible)}
 else if(tr.index!==i||tr.visible!==visible){
 clearTimeout(naturalTimer)
 naturalTimer=setTimeout(()=>{if(!pending)select(tr,i,visible)},350)
 }
 }

}
function path(fn,w,color,weight,attrs=''){
 let d=''
 for(let x=0;x<=w;x+=3)d+=(x?'L':'M')+x+' '+fn(x).toFixed(1)
 return '<path d="'+d+'" stroke="'+color+'" stroke-width="'+weight+'" fill="none" '+attrs+'/>'
}
for(let k=0;k<2;k++){
 const wave=x=>Math.sin(x/26)
 $(k?'#apart':'#together').innerHTML='<svg viewBox="0 0 330 150" style="display:block;width:100%">'+path(()=>75,330,'var(--line)',1)+path(x=>75-31*wave(x),330,'#009989',3)+path(x=>75-(k?-31:31)*wave(x),330,'#637bde',2.5,'stroke-dasharray="6 4"')+path(x=>75-(k?0:62)*wave(x),330,'#e67739',3)+'</svg>'
}
all('.sizes button').forEach((b,i)=>b.onclick=()=>{const el=$('#read');el.style.fontSize=Math.min(26,Math.max(16,parseFloat(getComputedStyle(el).fontSize)+(i?2:-2)))+'px'})
let current=0
function experiment(){
 const d=+$('#angle').value,r=$('#ratio').value/100
 $('#degrees').textContent=d+'°';$('#level').textContent=r.toFixed(2)+' A'
 interference($('#lab'),d,r,.65)
 const a=Math.sqrt(1+r*r+2*r*Math.cos(d*Math.PI/180))
 if(root.dataset.language==='en'){
 const msg=r<1?'Even in opposite phase, '+(1-r).toFixed(2)+' A remains.':d===180?'Equal waves in opposite phase cancel completely.':d===0||d===360?'The peaks coincide and the amplitude doubles.':d===120||d===240?'The vectors and their sum form an equilateral triangle.':'Try a phase difference near 180° and watch the orange line.'
 $('#conclusion').textContent='Combined amplitude: '+a.toFixed(2)+' A. '+msg
 return
 }
 $('#conclusion').textContent='合成振幅為 '+a.toFixed(2)+' A。'+(r<1?'即使反相，也會留下 '+(1-r).toFixed(2)+' A。':d===180?'兩波一樣高，方向相反，恰好完全抵消。':d===0||d===360?'兩個波峰重疊，振幅加倍。':d===120||d===240?'兩支向量與合成向量圍成正三角形，三邊等長。':'試著讓相位差接近 180°，觀察橘線的高度。')
}
function preset(i){
 current=i
 const [d,r]=[[180,50],[0,100],[120,100]][i]
 $('#ratio').value=r;$('#angle').value=d
 all('.cases button').forEach((b,k)=>b.setAttribute('aria-pressed',k===i))
 experiment()
}
all('.cases button').forEach((b,i)=>b.onclick=()=>preset(i))
$('#reset').onclick=()=>preset(current)
$('#angle').oninput=$('#ratio').oninput=experiment
preset(0)
addEventListener('scroll',update,{passive:true})
addEventListener('resize',measure)
measure();document.fonts.ready.then(measure)

// The sticky diagrams change height after fonts and the site header load.
const entry=tracks.find(tr=>'#'+tr.el.id===location.hash)
if(entry){
 const guard=new AbortController()
 for(const name of ['wheel','touchstart','keydown','pointerdown']){
  addEventListener(name,()=>guard.abort(),{signal:guard.signal,passive:true})
 }
 addEventListener('load',async()=>{
  await document.fonts.ready
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   if(guard.signal.aborted)return
   guard.abort()
   if(location.hash!=='#'+entry.el.id)return
   measure()
   scrollBy({top:entry.el.getBoundingClientRect().top-head(),behavior:'instant'})
   update()
  }))
 },{once:true,signal:guard.signal})
}

})();
