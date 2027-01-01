(()=>{
const root=document.querySelector('.askr-home'),host=document.querySelector('#home-wave'),slider=document.querySelector('#home-phase');
if(!root||!host||!slider)return;
const zh=document.documentElement.lang.startsWith('zh');
// Preserve deep links into the former homepage reading sample.
const oldSections=['reading-rhythm','mobile-callout-inspection-target','a-reading-sample','keep-the-page-quiet',
 '閱讀節奏','行動版提示框檢視目標','閱讀範例','讓頁面保持清爽'];
if(oldSections.some(id=>location.hash==='#'+encodeURIComponent(id))){
 location.replace('documents/reading.html'+location.search+location.hash);
 return;
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const scenes=[...root.querySelectorAll('.front-scene')];
const links=[...root.querySelectorAll('.front-path a')];
const header=document.querySelector('#quarto-header');
const path=root.querySelector('.front-path');
let angle=0, timer, touched=false, active=-1, labFrame, slideFrame;
function paint(value){
 slider.value=Math.round(value);
 document.querySelector('#home-value').textContent=slider.value+'°';
 interference(host,Number(slider.value),1,.55);
}
function tween(ms,draw){
 const start=performance.now();
 function frame(now){
  const k=Math.max(0,Math.min((now-start)/ms,1));
  draw(k*k*(3-2*k));
  if(k<1)handle=requestAnimationFrame(frame);
 }
 let handle=requestAnimationFrame(frame);
 return ()=>cancelAnimationFrame(handle);
}
slider.addEventListener('input',()=>{
 touched=true;clearTimeout(timer);labFrame?.();paint(slider.value);
});
paint(0);
slider.disabled=false;
const deck=root.querySelector('#demo-wave'),button=root.querySelector('#reveal-sum');
const labels=zh?['揭曉','轉到 90°','轉到 180°','重新開始']:['Reveal','Rotate to 90°','Rotate to 180°','Restart'];
let step=0;
function play(next){
 slideFrame?.();
 step=next;
 button.textContent=labels[step]+(step===3?' ↺':' →');
 root.querySelector('#cue-status').textContent='0'+(step+1)+' / 04';
 const goal=[0,0,90,180][step],from=angle;
 const draw=k=>{
  angle=from+(goal-from)*k;
  interference(deck,angle,1,-2*Math.PI*k,step!==0);
 };
 if(reduced.matches||!step)draw(1);
 else slideFrame=tween(1500,draw);
}
play(0);
button.addEventListener('click',()=>play((step+1)%4));
button.disabled=false;
function locate(){
 const h=header.offsetHeight;
 root.style.setProperty('--nav',h+'px');
 const focus=(innerHeight+h+path.offsetHeight)/2;
 const index=scenes.findLastIndex(el=>el.getBoundingClientRect().top<=focus);
 if(active!==index){
  active=index;
  links.forEach((a,i)=>i===index?a.setAttribute('aria-current','step'):a.removeAttribute('aria-current'));
  scenes[index]?.classList.add('in-view');
 }
 clearTimeout(timer);
 const box=host.getBoundingClientRect();
 if(!touched&&!reduced.matches&&index===1&&box.top>=h+path.offsetHeight&&box.bottom<=innerHeight){
  timer=setTimeout(()=>{
   touched=true;
   labFrame=tween(1500,k=>paint(k*90));
  },350);
 }
}
addEventListener('scroll',locate,{passive:true});
addEventListener('resize',locate);
locate();
})();
