// Camisa 2D que gira. Recebe a arte da frente e a das costas (mesmo contorno) e desenha em qualquer ângulo.
// modo "carta": plana. modo "volume": infla a silhueta (z² = altura) e calcula a superfície pixel a pixel.
const camisa2d=(()=>{
 const AS=2500/2778,GX=1.25,GY=1.15,W=300,H=276,Q=3,PX=2*GX/W;
 // punhos do molde (coordenadas da arte, 0 a 1): canto de cima e canto de baixo da manga esquerda
 const PU=[[0.0000,0.1908],[0.0691,0.3692]],P2=PU.map(([u,v])=>[u*2-1,(1-2*v)*AS]);
 let campo;
 const edt=(m,w,h)=>{const I=1e9,f=new Float32Array(w*h);for(let i=0;i<w*h;i++)f[i]=m[i]?0:I;const n=Math.max(w,h),v=new Int32Array(n),z=new Float32Array(n+1),g=new Float32Array(n);
  const um=(o,s,n)=>{for(let q=0;q<n;q++)g[q]=f[o+q*s];let k=0;v[0]=0;z[0]=-I;z[1]=I;for(let q=1;q<n;q++){let s2;do{const r=v[k];s2=((g[q]+q*q)-(g[r]+r*r))/(2*q-2*r)}while(s2<=z[k]&&--k>-1);k++;v[k]=q;z[k]=s2;z[k+1]=I}k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;f[o+q*s]=(q-v[k])**2+g[v[k]]}};
  for(let x=0;x<w;x++)um(x,w,h);for(let y=0;y<h;y++)um(y*w,1,w);return f};
 const faz=img=>{const w=W*Q,h=H*Q,c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true}),X=v=>(v/GX+1)/2*w,Y=v=>(1-v/GY)/2*h;
  x.drawImage(img,X(-1),Y(AS),X(1)-X(-1),Y(-AS)-Y(AS));let A=x.getImageData(0,0,w,h).data,b=0;for(let i=3;i<A.length;i+=4)if(A[i]>127)b=Math.max(b,i/4/w|0);
  let l=w,r=0;for(let i=0;i<w;i++)if(A[((b-6)*w+i)*4+3]>127){l=Math.min(l,i);r=Math.max(r,i)}const barra=GY*(1-2*(b-1)/h);
  // prolonga barra e mangas para além do corte, assim elas terminam abertas e não arredondadas
  x.fillStyle='#000';x.fillRect(l,b-6,r-l+1,h);const[a,d]=P2,L=Math.hypot(d[0]-a[0],d[1]-a[1]),n=[(d[1]-a[1])/L,-(d[0]-a[0])/L];
  for(const s of[1,-1]){x.beginPath();for(const[p,e]of[[a,-.03],[a,.3],[d,.3],[d,-.03]]){const q=[s*(p[0]+n[0]*e),p[1]+n[1]*e];x.lineTo(X(q[0]),Y(q[1]))}x.fill()}
  A=x.getImageData(0,0,w,h).data;const M=new Uint8Array(w*h),N=new Uint8Array(w*h);for(let i=0;i<w*h;i++){M[i]=A[i*4+3]>127;N[i]=1-M[i]}
  const di=edt(N,w,h),de=edt(M,w,h),D=new Float32Array(W*H),u=new Float32Array(W*H);
  for(let y=0;y<H;y++)for(let i=0;i<W;i++){const k=(y*Q+1)*w+i*Q+1;D[y*W+i]=(M[k]?Math.sqrt(di[k])-.5:.5-Math.sqrt(de[k]))*PX/Q}
  // membrana presa no contorno e livre na borda da grade
  for(let t=0;t<420;t++)for(let y=1;y<H;y++)for(let i=1;i<W-1;i++){const k=y*W+i;if(D[k]<=0)continue;const s=(y<H-1?u[k+W]:u[k-W]);u[k]+=1.955*((u[k-1]+u[k+1]+u[k-W]+s+PX*PX)/4-u[k])}
  // perto do contorno: altura = razão suave × distância exata, o que deixa a borda lisa
  let R=new Float32Array(W*H),K=new Uint8Array(W*H);for(let k=0;k<W*H;k++)if(D[k]>PX*2.5){R[k]=u[k]/D[k];K[k]=1}
  for(let t=0;t<9;t++){const R2=R.slice(),K2=K.slice();for(let y=1;y<H-1;y++)for(let i=1;i<W-1;i++){const k=y*W+i;if(K[k])continue;let s=0,c=0;for(const o of[-1,1,-W,W,-W-1,-W+1,W-1,W+1])if(K[k+o]){s+=R[k+o];c++}if(c){R2[k]=s/c;K2[k]=1}}R=R2;K=K2}
  const T=new Float32Array(W*H*2);for(let k=0;k<W*H;k++){const t=Math.min(1,Math.max(0,(D[k]-.02)/.06)),m=t*t*(3-2*t);T[k*2]=(D[k]>0?(1-m)*R[k]*D[k]+m*u[k]:(R[k]||.1)*D[k]);T[k*2+1]=D[k]}
  return{T,barra,n,o:a}};
 const VS=`#version 300 es
 in vec2 p;out vec2 q;void main(){q=p;gl_Position=vec4(p,0,1);}`;
 const FS=`#version 300 es
 precision highp float;in vec2 q;uniform sampler2D F,B,C;uniform float th,s,barra;uniform vec4 pu;out vec4 o;
 const float A=${AS.toFixed(5)},K=.72,E=.0075;
 vec2 cp(vec2 p){return texture(C,vec2((p.x/${GX}+1.)*.5,(1.-p.y/${GY})*.5)).rg;}
 float corte(vec2 p){vec2 m=vec2(-abs(p.x),p.y);return max(barra-p.y,m.x<-.6?dot(m-pu.xy,pu.zw):-1.);}
 vec4 arte(vec2 p,bool b){vec2 u=vec2(p.x*.5+.5,.5-p.y*.5/A);if(b)u.x=1.-u.x;return b?texture(B,u):texture(F,u);}
 float f(vec3 p){float z=p.z/s;return z*z-K*cp(p.xy).x;}
 float dist(vec3 p){float v=f(p);vec2 q2=cp(p.xy);return max(q2.y<=0.?length(vec2(q2.y,p.z)):v/length(vec2(K*q2.x/max(q2.y,.002),2.*p.z/s/s)),corte(p.xy));}
 void main(){vec2 P=q/.93;float c=cos(th),k=sin(th),cam=4.6;vec3 ro=vec3(-cam*k,0,cam*c),rf=vec3(P,-cam),rd=vec3(rf.x*c-rf.z*k,rf.y,rf.x*k+rf.z*c);
  if(s<.004){float t=-ro.z/rd.z;vec3 p=ro+rd*t;o=vec4(0);if(t>0.&&abs(p.x)<1.&&abs(p.y)<A)o=arte(p.xy,c<0.);o.rgb*=${'mix(.72,1.,abs(c))'};return;}
  float h=.44*s;vec3 bx=vec3(1.03,A+.03,h),i0=(-bx-ro)/rd,i1=(bx-ro)/rd,mi=min(i0,i1),ma=max(i0,i1);float t0=max(max(mi.x,mi.y),mi.z),t1=min(min(ma.x,ma.y),ma.z);o=vec4(0);if(t0>t1)return;
  float dt=(t1-t0)/80.,t=t0,perto=1.,tm=t0;bool hit=false;
  for(int i=0;i<=80;i++){vec3 p=ro+rd*t;float v=f(p),e=dist(p);if(v<0.&&corte(p.xy)<0.){hit=true;break;}if(e<perto){perto=e;tm=t;}t+=dt;}
  if(!hit){float a0=tm-dt,b0=tm+dt;for(int i=0;i<14;i++){float m1=mix(a0,b0,.38),m2=mix(a0,b0,.62);if(dist(ro+rd*m1)<dist(ro+rd*m2))b0=m2;else a0=m1;}perto=min(perto,dist(ro+rd*(a0+b0)*.5));float w=E*min(1.,s*3.),a=1.-smoothstep(w-.0015,w+.0015,perto);o=vec4(0,0,0,a);return;}
  float a=t-dt,b=t;for(int i=0;i<9;i++){float m=(a+b)*.5;vec3 p=ro+rd*m;if(f(p)<0.&&corte(p.xy)<0.)b=m;else a=m;}
  vec3 p=ro+rd*b;float e=.012;vec2 g=vec2(cp(p.xy+vec2(e,0)).x-cp(p.xy-vec2(e,0)).x,cp(p.xy+vec2(0,e)).x-cp(p.xy-vec2(0,e)).x)/(2.*e);
  vec2 gd=vec2(cp(p.xy+vec2(e,0)).y-cp(p.xy-vec2(e,0)).y,cp(p.xy+vec2(0,e)).y-cp(p.xy-vec2(0,e)).y);gd/=max(length(gd),1e-4);
  float d=cp(p.xy).y;vec2 pt=p.xy+gd*max(0.,.02-d)*min(1.,s*3.);float cm=corte(vec2(-abs(pt.x),pt.y));bool tampa=f(p)<-.004&&corte(p.xy)>-.004;
  if(cm>-.02)pt+=(pt.y<barra+.03?vec2(0,1):vec2(sign(pt.x)*pu.z,-pu.w))*(cm+(tampa?.035:.02))*min(1.,s*3.);
  vec4 x=arte(pt,p.z<0.);vec3 cor=x.rgb/max(x.a,.01);
  vec3 n=normalize(vec3(-K*g,2.*p.z/s));n=vec3(n.x*c+n.z*k,n.y,-n.x*k+n.z*c);float l=.6+.46*max(0.,dot(n,normalize(vec3(-.35,.45,.9))));
  cor*=mix(1.,l,min(1.,s*1.4));if(tampa)cor=x.rgb/max(x.a,.01)*(f(p)>-.22*K*cp(p.xy).x?.9:.42);
  o=vec4(min(cor,1.),1);}`;
 const ld=u=>new Promise((r,e)=>{const m=new Image;m.onload=()=>r(m);m.onerror=e;m.src=u});
 return(cv,urlF,urlC,modo,pronto)=>{
  const gl=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false});if(!gl)return null;
  const sh=(t,x)=>{const q=gl.createShader(t);gl.shaderSource(q,x);gl.compileShader(q);if(!gl.getShaderParameter(q,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(q));return q};
  const P=gl.createProgram();gl.attachShader(P,sh(gl.VERTEX_SHADER,VS));gl.attachShader(P,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(P);gl.useProgram(P);const U=n=>gl.getUniformLocation(P,n),uth=U('th'),us=U('s');
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const lp=gl.getAttribLocation(P,'p');gl.enableVertexAttribArray(lp);gl.vertexAttribPointer(lp,2,gl.FLOAT,false,0,0);
  const tex=n=>{gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const w of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,w,gl.CLAMP_TO_EDGE)};
  const arte=(m,n)=>{tex(n);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,m);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);const x=gl.getExtension('EXT_texture_filter_anisotropic');if(x)gl.texParameteri(gl.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,8)};
  let ok=false,ult=0;const desenha=th=>{ult=th;if(!ok)return;gl.viewport(0,0,cv.width,cv.height);const k=Math.min(1,Math.abs(Math.sin(th))/.62);gl.uniform1f(uth,th);gl.uniform1f(us,modo=='volume'?k*k*(3-2*k):0);gl.drawArrays(gl.TRIANGLES,0,3)};
  const ini=Promise.all([ld(urlF),ld(urlC)]).then(([f,c])=>{arte(f,0);arte(c,1);tex(2);if(modo=='volume'){campo=campo||faz(f);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG16F,W,H,0,gl.RG,gl.FLOAT,campo.T);gl.uniform1f(U('barra'),campo.barra);gl.uniform4f(U('pu'),...campo.o,...campo.n)}else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
   for(const p of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);gl.uniform1i(U('F'),0);gl.uniform1i(U('B'),1);gl.uniform1i(U('C'),2);ok=true;desenha(ult);pronto&&pronto()});
  let vez=0;return{troca(a,b){const v=++vez;return Promise.all([ld(a),ld(b),ini]).then(([f,c])=>{if(v==vez){arte(f,0);arte(c,1);desenha(ult)}})},desenha,foto(th,z){const w=cv.width,h=cv.height,a=ult;cv.width=cv.height=z;desenha(th);const u=cv.toDataURL('image/webp',.92);cv.width=w;cv.height=h;desenha(a);return u}}}})();
