// One camera implementation for inline/modal viewing. Never inject SVG markup;
// source and captions belong to the document, camera state to this page only.
(() => {
  'use strict';
  // Every text of the viewer, English and Traditional Chinese side by side.
  // check_viewer_texts.py stops a text that has one language or stands elsewhere.
  const texts = {
    viewer: ['Image viewer', '圖片檢視器'],
    interactiveViewer: ['Interactive image viewer', '互動圖片檢視器'],
    zoomLevel: ['Zoom relative to Fit', '相對於「符合視窗」的縮放比例'],
    zoomOut: ['Zoom out', '縮小'],
    zoomIn: ['Zoom in', '放大'],
    fitImage: ['Fit image', '讓圖片符合視窗'],
    fit: ['Fit', '符合視窗'],
    expand: ['Expand image viewer', '展開檢視器'],
    fullscreen: ['Toggle fullscreen', '切換全螢幕'],
    fullscreenFailed: ['Fullscreen unavailable: {reason}', '無法使用全螢幕。'],
    close: ['Close image viewer', '關閉檢視器'],
    controls: ['Image controls: drag to pan; plus or minus to zoom; zero to fit; arrows to pan', '圖片操作：拖曳可移動；加號或減號可縮放；0 可符合視窗；方向鍵可移動'],
    retryLoading: ['Retry image loading', '重新載入圖片'],
    retry: ['Retry', '重試'],
    previous: ['Previous image', '上一張圖片'],
    next: ['Next image', '下一張圖片'],
    position: ['Image in gallery', '圖集中的位置'],
    hint: ['Drag to pan · + / − to zoom · 0 to fit', '拖曳可移動 · + / − 縮放 · 0 符合視窗'],
    loading: ['Loading image…', '正在載入圖片…'],
    failed: ['Unable to load this image.', '無法載入這張圖片。'],
    viewImage: ['View image', '檢視圖片'],
    viewDiagram: ['View diagram', '檢視圖解'],
    waiting: ['Waiting for the native Mermaid diagram.', '正在等待 Mermaid 圖解繪製完成。'],
    mermaidSource: ['Mermaid source', 'Mermaid 原始碼'],
    copySource: ['Copy Mermaid source', '複製 Mermaid 原始碼'],
    copy: ['Copy', '複製']
  };
  const chinese = /^zh(?:-|$)/i.test(document.documentElement.lang.trim());
  const words = Object.fromEntries(Object.entries(texts).map(([name, [en, zh]]) => [name, chinese ? zh : en]));
  const svgProperties = [
    'color','fill','fill-opacity','fill-rule','stroke','stroke-width','stroke-linecap',
    'stroke-linejoin','stroke-dasharray','stroke-dashoffset','stroke-opacity','opacity',
    'font-family','font-size','font-style','font-weight','letter-spacing','word-spacing',
    'text-anchor','dominant-baseline','text-decoration','text-rendering','shape-rendering',
    'visibility','display','background-color','clip-path','mask','marker-start','marker-mid',
    'marker-end','filter'
  ];
  const htmlProperties = [
    'color','font-family','font-size','font-style','font-weight','line-height','text-align',
    'text-decoration','white-space','word-break','overflow-wrap','vertical-align',
    'background-color','border','box-sizing','display','height','max-height','max-width',
    'margin','min-height','min-width','padding','width'
  ];

  function svgViewBox(svg) {
    const box=svg.viewBox?.baseVal;
    if(box&&box.width>0&&box.height>0) return {x:box.x,y:box.y,width:box.width,height:box.height};
    try {
      const bounds=svg.getBBox();
      if(bounds.width>0&&bounds.height>0) return {x:bounds.x,y:bounds.y,width:bounds.width,height:bounds.height};
    } catch (_) {}
    const rect=svg.getBoundingClientRect();
    return rect.width>0&&rect.height>0 ? {x:0,y:0,width:rect.width,height:rect.height} : null;
  }

  function readySvg(svg) {
    if (!svg || !svg.isConnected) return false;
    if (!svgViewBox(svg)) return false;
    const rect = svg.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function localizeSvgReferences(value) {
    return value.replace(/url\((['"]?)(.*?)\1\)/g, (match, quote, reference) => {
      try {
        const resolved = new URL(reference, window.location.href);
        if (resolved.origin === window.location.origin &&
            resolved.pathname === window.location.pathname &&
            resolved.search === window.location.search && resolved.hash) {
          return `url("${resolved.hash}")`;
        }
      } catch (_) {}
      return match;
    });
  }

  function snapshotSvg(svg) {
    const clone = svg.cloneNode(true);
    const sourceNodes = [svg, ...svg.querySelectorAll('*')];
    const cloneNodes = [clone, ...clone.querySelectorAll('*')];
    const viewBox = svgViewBox(svg);
    const width = viewBox.width;
    const height = viewBox.height;
    if (!clone.hasAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${width} ${height}`);
    clone.setAttribute('width', `${width}px`);
    clone.setAttribute('height', `${height}px`);
    clone.setAttribute('preserveAspectRatio', svg.getAttribute('preserveAspectRatio') || 'xMidYMid meet');
    clone.setAttribute('role', 'img');
    clone.style.width = `${width}px`;
    clone.style.height = `${height}px`;
    clone.style.maxWidth = 'none';

    for (let i = 0; i < sourceNodes.length; i++) {
      const source = sourceNodes[i];
      const target = cloneNodes[i];
      if (!(source instanceof Element) || !(target instanceof Element)) continue;
      const computed = getComputedStyle(source);
      const properties = source.namespaceURI === 'http://www.w3.org/1999/xhtml'
        ? [...svgProperties, ...htmlProperties]
        : svgProperties;
      for (const property of properties) {
        const value = computed.getPropertyValue(property);
        if (value) target.style.setProperty(property, localizeSvgReferences(value));
      }
      if (source.namespaceURI === 'http://www.w3.org/1999/xhtml' &&
          !target.hasAttribute('xmlns')) {
        target.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
      }
    }
    return clone;
  }

  function createDiagramEntry(svg, label) {
    const markup = new XMLSerializer().serializeToString(snapshotSvg(svg));
    const url = URL.createObjectURL(new Blob([markup], {type:'image/svg+xml;charset=utf-8'}));
    return {
      src:url, alt:label, caption:label, description:'',
      cleanup:()=>URL.revokeObjectURL(url)
    };
  }

  function start() {
    const mermaidWrappers = [...document.querySelectorAll('.askr-mermaid-view[data-askr-mermaid-view]')];
    for (const wrapper of mermaidWrappers) {
      const source = wrapper.querySelector('pre.mermaid-js');
      if (!source) throw new Error('Askr Mermaid viewer could not capture native Mermaid source before rendering.');
      wrapper.dataset.askrMermaidSource = source.textContent;
    }
    const entries = [...document.querySelectorAll('a.askr-image-entry')].map(anchor => ({
      anchor, src:anchor.href, alt:anchor.querySelector('img')?.alt || '',
      caption:anchor.closest('.quarto-figure,figure')?.querySelector('figcaption')?.textContent || anchor.title || '',
      description:anchor.dataset.askrDescription || '', group:anchor.dataset.askrGallery
    }));
    if (!entries.length && !mermaidWrappers.length) return;
    const loop = document.querySelector('#askr-viewer-config')?.dataset.loop !== 'false';
    function resolve(id) {
      const el = document.getElementById(id);
      const anchor = el?.closest('.askr-image-entry') || el?.querySelector('.askr-image-entry');
      return entries.find(e => e.anchor === anchor);
    }
    const dialog = document.createElement('dialog'); dialog.className='askr-viewer-dialog';
    dialog.setAttribute('aria-label',words.viewer); document.body.append(dialog);
    let active=null, trigger=null, home=null, group=[], index=0, scroll=0, overflow='', backdrop=false;
    function button(label,text,action) {
      const b=document.createElement('button'); b.type='button'; b.title=label;
      b.setAttribute('aria-label',label); b.textContent=text; b.addEventListener('click',action); return b;
    }
    class Viewer {
      constructor(entry,label) {
        this.entry=entry; this.ratio=1; this.cx=this.cy=.5; this.points=new Map(); this.loaded=false; this.ticket=0;
        this.root=document.createElement('section'); this.root.className='askr-viewer';
        this.root.setAttribute('aria-label',label || words.interactiveViewer);
        this.toolbar=document.createElement('div'); this.toolbar.className='askr-viewer-toolbar';
        this.percent=document.createElement('output'); this.percent.setAttribute('aria-label',words.zoomLevel);
        this.out=button(words.zoomOut,'−',()=>this.zoom(1/1.25)); this.in=button(words.zoomIn,'+',()=>this.zoom(1.25));
        this.fitButton=button(words.fitImage,words.fit,()=>this.fit());
        this.expand=button(words.expand,'↗',()=>open(this.entry,this.expand,this));
        this.full=button(words.fullscreen,'⛶',async()=>{
          try { if(document.fullscreenElement) await document.exitFullscreen(); else await this.root.requestFullscreen(); }
          catch(e) { this.status.textContent=words.fullscreenFailed.replace('{reason}',()=>e.message); }
        });
        this.closeButton=button(words.close,'×',()=>close());
        this.toolbar.append(this.out,this.in,this.fitButton,this.percent,this.expand,this.full,this.closeButton);
        this.stage=document.createElement('div'); this.stage.className='askr-viewer-stage'; this.stage.tabIndex=0;
        this.stage.setAttribute('role','region');
        this.stage.setAttribute('aria-label',words.controls);
        this.image=document.createElement('img'); this.image.draggable=false;
        this.status=document.createElement('p'); this.status.className='askr-viewer-status'; this.status.setAttribute('role','status');
        this.retry=button(words.retryLoading,words.retry,()=>this.load(this.entry));
        this.stage.append(this.image,this.status,this.retry);
        this.caption=document.createElement('div'); this.caption.className='askr-viewer-caption';
        this.nav=document.createElement('div'); this.nav.className='askr-viewer-navigation';
        this.prev=button(words.previous,'←',()=>change(-1)); this.next=button(words.next,'→',()=>change(1));
        this.count=document.createElement('output'); this.count.setAttribute('aria-label',words.position);
        this.nav.append(this.prev,this.count,this.next);
        const hint=document.createElement('p'); hint.className='askr-viewer-hint'; hint.textContent=words.hint;
        this.root.append(this.toolbar,this.stage,this.caption,this.nav,hint); this.modal(false);
        this.stage.addEventListener('wheel',e=>{
          if(active!==this && document.activeElement!==this.stage) return;
          e.preventDefault(); const r=this.stage.getBoundingClientRect();
          this.zoom(Math.exp(-e.deltaY*.002),e.clientX-r.left,e.clientY-r.top);
        },{passive:false});
        this.stage.addEventListener('keydown',e=>{
          if(e.target!==this.stage) return;
          if(['+','=','-','0','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) e.preventDefault();
          if(e.key==='+'||e.key==='=') this.zoom(1.25); else if(e.key==='-') this.zoom(1/1.25);
          else if(e.key==='0') this.fit();
          else if(e.key.startsWith('Arrow')) this.pan(e.key==='ArrowLeft'?40:e.key==='ArrowRight'?-40:0,e.key==='ArrowUp'?40:e.key==='ArrowDown'?-40:0);
        });
        this.stage.addEventListener('pointerdown',e=>{
          if(e.target.closest('button')||e.button!==0) return;
          this.stage.focus({preventScroll:true}); this.stage.setPointerCapture(e.pointerId);
          this.points.set(e.pointerId,{x:e.clientX,y:e.clientY});
        });
        this.stage.addEventListener('pointermove',e=>{
          if(!this.points.has(e.pointerId)) return;
          const a=[...this.points.values()]; this.points.set(e.pointerId,{x:e.clientX,y:e.clientY}); const b=[...this.points.values()];
          if(a.length===1) this.pan(b[0].x-a[0].x,b[0].y-a[0].y);
          else if(a.length===2) {
            const d=p=>Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y), c=p=>({x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2});
            const x=c(a),y=c(b),r=this.stage.getBoundingClientRect();
            if(d(a)) this.zoom(d(b)/d(a),x.x-r.left,x.y-r.top); this.pan(y.x-x.x,y.y-x.y);
          }
        });
        for(const type of ['pointerup','pointercancel','lostpointercapture']) this.stage.addEventListener(type,e=>this.points.delete(e.pointerId));
        this.observer=new ResizeObserver(()=>this.draw()); this.observer.observe(this.stage); this.load(entry);
      }
      modal(on) {
        this.expand.hidden=on; this.full.hidden=!on||!document.fullscreenEnabled||!this.root.requestFullscreen;
        this.closeButton.hidden=!on; this.nav.hidden=!on||group.length<2;
        if(on) { this.count.textContent=`${index+1} / ${group.length}`; this.prev.disabled=!loop&&index===0; this.next.disabled=!loop&&index===group.length-1; }
      }
      load(entry) {
        this.entry=entry; this.loaded=false; this.ratio=1; this.cx=this.cy=.5;
        this.status.textContent=words.loading; this.retry.hidden=true; this.image.hidden=true;
        this.in.disabled=this.out.disabled=this.fitButton.disabled=true; this.caption.replaceChildren();
        for(const text of [entry.caption,entry.description]) if(text) { const p=document.createElement('p'); p.textContent=text; this.caption.append(p); }
        this.caption.hidden=!this.caption.childElementCount;
        const ticket=++this.ticket, loader=new Image();
        loader.onload=()=>{
          if(ticket!==this.ticket) return;
          this.nw=loader.naturalWidth; this.nh=loader.naturalHeight; this.image.src=loader.src; this.image.alt=entry.alt || entry.caption;
          this.image.hidden=false; this.loaded=true; this.status.textContent=''; this.retry.hidden=true;
          this.in.disabled=this.out.disabled=this.fitButton.disabled=false; this.draw();
        };
        loader.onerror=()=>{ if(ticket===this.ticket) { this.status.textContent=words.failed; this.retry.hidden=false; } };
        loader.src=entry.src;
      }
      dims() { const w=this.stage.clientWidth,h=this.stage.clientHeight; return {w,h,fit:Math.min(w/this.nw,h/this.nh)}; }
      draw() {
        this.percent.textContent=`${Math.round(this.ratio*100)}%`;
        if(!this.loaded||!this.stage.clientWidth||!this.stage.clientHeight) return;
        const {w,h,fit}=this.dims(),s=fit*this.ratio;
        this.image.style.width=`${this.nw}px`; this.image.style.height=`${this.nh}px`;
        this.image.style.transform=`translate(${w/2-this.cx*this.nw*s}px, ${h/2-this.cy*this.nh*s}px) scale(${s})`;
      }
      fit() { this.ratio=1; this.cx=this.cy=.5; this.draw(); }
      pan(dx,dy) { if(!this.loaded) return; const s=this.dims().fit*this.ratio; this.cx-=dx/(this.nw*s); this.cy-=dy/(this.nh*s); this.draw(); }
      zoom(factor,x,y) {
        if(!this.loaded) return; const {w,h,fit}=this.dims(); x??=w/2; y??=h/2;
        const ratio=this.ratio*factor; if(!(ratio>0)||!Number.isFinite(ratio)) return;
        const old=fit*this.ratio,next=fit*ratio;
        this.cx+=(x-w/2)/this.nw*(1/old-1/next); this.cy+=(y-h/2)/this.nh*(1/old-1/next);
        this.ratio=ratio; this.draw();
      }
      destroy() { ++this.ticket; this.observer.disconnect(); this.root.remove(); this.entry.cleanup?.(); }
    }
    function open(entry,origin,existing=null) {
      if(dialog.open) { entry.cleanup?.(); return; } trigger=origin; scroll=window.scrollY;
      overflow=document.body.style.overflow; document.body.style.overflow='hidden';
      group=existing?[entry]:entry.group?entries.filter(e=>e.group===entry.group):[entry]; index=group.indexOf(entry);
      active=existing||new Viewer(entry);
      if(existing) {
        home=document.createElement('div'); home.setAttribute('aria-hidden','true');
        home.style.height=`${active.root.getBoundingClientRect().height}px`; active.root.before(home);
      }
      dialog.append(active.root); active.modal(true); dialog.showModal(); active.draw(); active.closeButton.focus({preventScroll:true});
    }
    async function close() { if(document.fullscreenElement && dialog.contains(document.fullscreenElement)) await document.exitFullscreen(); if(dialog.open) dialog.close(); }
    dialog.addEventListener('close',()=>{
      if(!active) return; active.points.clear();
      if(home) { home.replaceWith(active.root); home=null; active.modal(false); active.draw(); } else active.destroy();
      active=null; document.body.style.overflow=overflow; window.scrollTo({top:scroll,behavior:'instant'});
      if(trigger?.isConnected) trigger.focus({preventScroll:true}); trigger=null;
    });
    dialog.addEventListener('cancel',e=>{ if(document.fullscreenElement && dialog.contains(document.fullscreenElement)) { e.preventDefault(); document.exitFullscreen(); } });
    dialog.addEventListener('pointerdown',e=>{ backdrop=e.target===dialog; });
    dialog.addEventListener('pointerup',e=>{ if(backdrop&&e.target===dialog) close(); backdrop=false; });
    function change(delta) {
      const next=index+delta; if(!loop&&(next<0||next>=group.length)) return;
      index=(next+group.length)%group.length; active.points.clear(); active.load(group[index]); active.modal(true);
    }
    for(const request of document.querySelectorAll('.askr-inline-request')) {
      const entry=resolve(request.dataset.askrImageTarget); if(!entry) throw new Error('Askr inline viewer target missing.');
      const viewer=new Viewer(entry,request.dataset.label); entry.anchor.hidden=true; entry.anchor.after(viewer.root);
      const originalCaption=entry.anchor.closest('.quarto-figure,figure')?.querySelector('figcaption');
      if(originalCaption) originalCaption.hidden=true;
      entry.anchor.closest('.askr-image-source')?.classList.add('askr-image-source-inline'); request.remove();
    }
    for(const entry of entries) {
      entry.anchor.setAttribute('aria-haspopup','dialog');
      entry.anchor.setAttribute('aria-label',entry.alt || entry.caption || words.viewImage);
      entry.anchor.addEventListener('click',e=>{ e.preventDefault(); open(entry,entry.anchor); });
    }
    for(const link of document.querySelectorAll('.askr-image-view')) {
      const entry=resolve(link.dataset.askrImageTarget); if(!entry) throw new Error('Askr image button target missing.');
      link.href=entry.src; link.setAttribute('role','button');
      link.addEventListener('click',e=>{ e.preventDefault(); open(entry,link); });
      link.addEventListener('keydown',e=>{ if(e.key===' ') { e.preventDefault(); open(entry,link); } });
    }

    function mermaidButton(label, text, action) {
      const b=document.createElement('button'); b.type='button'; b.className='askr-mermaid-control';
      b.textContent=text; b.setAttribute('aria-label',label); b.title=label;
      b.addEventListener('click',action); return b;
    }
    function sourceDisclosure(wrapper) {
      const details=document.createElement('details'); details.className='askr-mermaid-source';
      const summary=document.createElement('summary'); summary.textContent=words.mermaidSource;
      details.append(summary);
      let populated=false;
      details.addEventListener('toggle',()=>{
        if(!details.open||populated) return;
        populated=true;
        const source=wrapper.dataset.askrMermaidSource || '';
        const frame=document.createElement('div'); frame.className='askr-mermaid-source-frame';
        const copyRow=document.createElement('div'); copyRow.className='askr-mermaid-copy-row';
        const pre=document.createElement('pre'), code=document.createElement('code');
        code.textContent=source; pre.append(code);
        const status=document.createElement('span'); status.className='askr-copy-status';
        status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
        const copy=document.createElement('button'); copy.type='button';
        copy.className='askr-copy-button askr-copy-mermaid';
        copy.dataset.askrCopyKind='mermaid'; copy.dataset.askrCopyLabel=words.copySource;
        copy.textContent=words.copy; copy.setAttribute('aria-label',words.copySource); copy.title=words.copySource;
        copyRow.append(status,copy);
        frame.append(copyRow,pre);
        details.append(frame);
      });
      return details;
    }
    function watchMermaid(wrapper) {
      const label=wrapper.dataset.askrMermaidLabel || words.viewDiagram;
      const view=mermaidButton(label,label,()=>{
        const svg=wrapper.querySelector('svg');
        if(!readySvg(svg)) { view.disabled=true; status.textContent=words.waiting; return; }
        open(createDiagramEntry(svg,label),view);
      });
      view.setAttribute('aria-haspopup','dialog');
      view.disabled=true;
      const details=sourceDisclosure(wrapper);
      const status=document.createElement('p'); status.className='askr-mermaid-status';
      status.setAttribute('role','status'); status.textContent=words.waiting;
      wrapper.append(view,details,status);
      let mutations, resizing;
      const stopWatching=()=>{ mutations.disconnect(); resizing.disconnect(); window.removeEventListener('pagehide',stopWatching); };
      const check=()=>{
        const ready=readySvg(wrapper.querySelector('svg'));
        const waiting=ready?'':words.waiting;
        if(view.disabled!==!ready) view.disabled=!ready;
        if(status.textContent!==waiting) status.textContent=waiting;
        if(ready) stopWatching();
      };
      mutations=new MutationObserver(check);
      resizing=new ResizeObserver(check);
      mutations.observe(wrapper,{childList:true,subtree:true});
      resizing.observe(wrapper);
      window.addEventListener('pagehide',stopWatching,{once:true});
      check();
    }
    for(const wrapper of mermaidWrappers) watchMermaid(wrapper);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true}); else start();
})();
