function interference(host,phase,ratio=1,time=0,showSum=true){
 const k=Math.PI/180,a=phase*k,amp=Math.sqrt(Math.max(0,1+ratio*ratio+2*ratio*Math.cos(a))),x=132,y=148,R=57
 const colors=['#0c9d91','#657cdd','#e67739']
 const line=(x,y,u,v,c='currentColor',w=1,extra='')=>'<path d="M'+x+' '+y+' L'+u+' '+v+'" stroke="'+c+'" stroke-width="'+w+'" '+extra+'/>'
 const text=(x,y,s,c='currentColor',size=18)=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" font-size="'+size+'" text-anchor="middle">'+s+'</text>'
 const dot=(x,y,c)=>'<circle cx="'+x+'" cy="'+y+'" r="5" fill="'+c+'"/>'
 const en=document.documentElement.lang.startsWith('en')
 let svg='<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+(en?"Phase difference ":"相位差 ")+Math.round(phase)+(en?' degrees, amplitude ratio ':' 度，合成振幅比 ')+amp.toFixed(2)+'" style="width:100%;display:block;font-family:inherit" viewBox="0 0 860 318">'
 for(let r of [R,2*R])svg+='<circle cx="132" cy="148" r="'+r+'" stroke="currentColor" stroke-opacity=".25" stroke-dasharray="3 4" fill="none"/>'
 for(let j=-2;j<=2;j++)svg+=line(298,y+j*R,846,y+j*R, 'currentColor',1,'opacity=".18"')+text(277,y+j*R+6,-j,'currentColor',15)
 for(let j=0;j<=8;j++)svg+=line(298+68*j,34,298+68*j,262,'currentColor',1,'opacity=".12"')
 svg+=line(10,y,250,y,'currentColor',1,'opacity=".4"')+line(x,26,x,270,'currentColor',1,'opacity=".4"')
 let X=x+R*Math.cos(time),Y=y-R*Math.sin(time),U=X+ratio*R*Math.cos(time+a),V=Y-ratio*R*Math.sin(time+a)
 for(let j=0;j<(showSum?3:2);j++){
 let c=colors[j],d=''
 for(let i=0;i<=544;i+=2){let z=time+i*Math.PI/136,b=Math.sin(z),e=ratio*Math.sin(z+a);d+=(i?'L':'M')+(298+i)+' '+(y-R*[b,e,b+e][j]).toFixed(2)}
 svg+='<path fill="none" d="'+d+'" stroke="'+c+'" stroke-width="'+(j===2?4:2.8)+'" '+(j===1?'stroke-dasharray="7 4"':'')+'/>'
 }
 if(showSum)svg+=line(x,y,U,V,colors[2],8,'opacity=".65"')+line(U,V,298,V,colors[2],1.5,'stroke-dasharray="4 5"')+dot(298,V,colors[2])
 svg+=line(x,y,X,Y,colors[0],4)+line(X,Y,U,V,colors[1],3,'stroke-dasharray="6 3"')+dot(X,Y,colors[0])+dot(U,V,showSum?colors[2]:colors[1])+text(132,301,'θ = '+Math.round(phase)+'°')+text(362,301,en?"Wave A":"波 A",colors[0])+text(486,301,en?"Wave B":"波 B",colors[1])+text(700,301,showSum?(en?"Amplitude  ":"合成振幅  ")+amp.toFixed(2)+' A':(en?"Amplitude ?":"合成振幅 ？"),colors[2])
 host.innerHTML=svg+'</svg>'
}
if(window.AskrMotion)AskrMotion.define('interference',(host,ctx)=>{
 let angle=0,goal=0,stage=0,clock=0
 host.style.width='94%';host.style.margin='auto'
 function paint(){interference(host,angle,1,clock,stage>0)}
 return {start(){ctx.frame(t=>{clock=-t*1.8;angle+=(goal-angle)*.065;paint()})},step(k){stage=k;goal=[0,0,90,180][k]??180;paint()},still(){angle=goal;clock=0;paint()},stop(){clock=0}}
})
