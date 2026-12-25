(() => {
  const host = document.querySelector('#askr-opening');
  if (!host) return;
  const zh = document.documentElement.lang.startsWith('zh');
  const labels = zh ? ['研究筆記','技術文件','互動故事','簡報','兩道波相遇時','相位差','合成振幅'] : ['Notes','Technical document','Interactive story','Slides','When two waves meet','Phase difference','Amplitude'];
  const wave = (x,y,w,h,phase=0,color='#159889') => {
    let d='';
    for(let i=0;i<=100;i++){
      const px=x+w*i/100, py=y-h*Math.sin(i*Math.PI/20+phase);
      d+=(i?'L':'M')+px.toFixed(1)+' '+py.toFixed(1);
    }
    return '<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="2.5" stroke-linecap="round"/>';
  };
  const line=(x,y,w,c='#b6c8c1')=>'<path d="M'+x+' '+y+'h'+w+'" stroke="'+c+'" stroke-width="2" stroke-linecap="round"/>';
  const txt=(x,y,s,size=12,c='#263e39',extra='')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+c+'" '+extra+'>'+s+'</text>';
  const paper=(x,y,w,h,fill)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="9" fill="'+fill+'" stroke="#a5b7ad" stroke-width="1" filter="url(#paper-shadow)"/>';
  const grid=(x,y,w,h)=>Array.from({length:7},(_,i)=>'<path d="M'+(x+i*w/6)+' '+y+'v'+h+'" stroke="#97b3ac" opacity=".25"/>').join('')+line(x,y+h/2,w,'#91aaa3');
  const note=paper(30,35,244,309,'#f1e8d5')+txt(49,68,labels[0],15,'#52655a')+
    '<path d="M49 80h188" stroke="#b1a690"/>' +txt(49,110,'ψ₁ = A sin u',18,'#376958','font-family="Georgia,serif" font-style="italic"')+
    txt(49,138,'ψ₂ = A sin(u + θ)',17,'#376958','font-family="Georgia,serif" font-style="italic"')+
    grid(51,160,195,78)+wave(51,199,195,25)+wave(51,199,195,25,1.8,'#7385b9')+
    line(51,263,166,'#b4a891')+line(51,278,140,'#b4a891')+line(51,293,180,'#b4a891');
  const article=paper(0,0,238,305,'#fffaf0')+txt(17,26,'ASKR / 01',10,'#397568','letter-spacing="1.5"')+
    txt(17,53,labels[4],zh?17:16)+line(17,66,198)+line(17,80,183)+line(17,92,201)+
    txt(20,126,'ψ = 2A cos(θ/2) sin(u + θ/2)',12,'#336557','font-family="Georgia,serif" font-style="italic"')+
    line(17,145,197)+line(17,158,168)+grid(17,175,202,68)+wave(17,209,202,21)+wave(17,209,202,14,2,'#d18450')+
    line(17,263,198)+line(17,276,128);
  const story=paper(0,0,238,305,'#e4f1eb')+txt(17,26,'ASKR / 02',10,'#397568','letter-spacing="1.5"')+
    txt(17,53,labels[4],zh?17:16)+
    '<rect x="14" y="70" width="210" height="151" rx="6" fill="#163c3b"/>'+
    '<circle cx="63" cy="137" r="32" stroke="#78b9a6" stroke-dasharray="3 4" fill="none"/>'+
    '<path d="M31 137h65 M63 105v64 M63 137l22 -22 10 31" stroke="#6cd3b8" stroke-width="2" fill="none"/>'+
    grid(109,94,101,89)+wave(109,138,101,24,0,'#6cd3b8')+wave(109,138,101,18,1.6,'#e5a16d')+
    txt(17,245,labels[5],11,'#376958')+line(20,263,195,'#99b2a5')+
    '<circle cx="133" cy="263" r="6" fill="#138b79"/>'+line(17,285,89);
  const slide=paper(0,0,266,172,'#183b3c')+txt(17,25,'ASKR / 03',10,'#81d7bf','letter-spacing="1.5"')+
    txt(17,49,labels[4],zh?17:16,'#f9f1df')+
    grid(17,62,229,73)+wave(17,99,229,25,0,'#5dcab0')+wave(17,99,229,19,1.6,'#e5a16d')+
    txt(17,155,'01  /  03',10,'#9acbbb')+txt(238,155,'→',15,'#9acbbb');
  host.innerHTML = '<svg viewBox="0 0 510 410" role="img" aria-label="'+(zh?'研究筆記變成文件、互動故事與簡報':'Research notes become a document, interactive story and slides')+'" style="display:block;width:100%;height:auto;font-family:system-ui,sans-serif;overflow:visible">'+
    '<defs><filter id="paper-shadow" x="-30%" y="-30%" width="170%" height="180%"><feDropShadow dx="2" dy="8" stdDeviation="8" flood-color="#183a34" flood-opacity=".20"/></filter></defs>'+
    '<g class="opening-note">'+note+'</g>'+
    '<g class="opening-product opening-article" transform="translate(116 43) rotate(-8)">'+article+'</g>'+
    '<g class="opening-product opening-story" transform="translate(244 99) rotate(7)">'+story+'</g>'+
    '<g class="opening-product opening-slide" transform="translate(144 240) rotate(-3)">'+slide+'</g>'+
    '</svg>';
  const svg=host.querySelector('svg');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function play(){
    if(reduced.matches || !svg.animate) return;
    const groups=svg.querySelectorAll('.opening-product');
    groups.forEach((g,i)=>g.animate([{opacity:0,translate:'-28px 24px',scale:'.88'},{opacity:1,translate:'0 0',scale:'1'}],{duration:750,delay:300+i*250,easing:'cubic-bezier(.2,.75,.25,1)',fill:'backwards'}));
  }
  if('IntersectionObserver' in window && !reduced.matches){
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){play();observer.disconnect();}
    },{threshold:.2});
    observer.observe(host);
  }
})();
