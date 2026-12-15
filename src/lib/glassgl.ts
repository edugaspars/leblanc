// Vidro líquido ao vivo em WebGL: um fundo de bolhas animado e, sobre cada elemento `.gl-el`,
// refração dessa cena em tempo real (distorção na borda + leve separação de cor).

export interface GlassState {
  dark: boolean
  /** cor das bolhas, #rrggbb */
  color: string
}

const MAX = 16

const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'
const FS = `
precision highp float;
uniform vec2 uV;uniform float uK,uT,uCA,uS,uD;uniform int uN;uniform vec3 uBase,uCol;
uniform vec4 uR[${MAX}];uniform float uRad[${MAX}];
float blob(vec2 p,vec2 c,float R){vec2 d=(p-c)/R;return exp(-dot(d,d)*2.4);}
float bokeh(vec2 p,vec2 c,float r,float soft){float d=length(p-c);float e=1.-smoothstep(r-1.5-soft,r+soft,d);
 float g=length(p-(c+vec2(-.24,-.32)*r))/(1.81*r);float v=g<.58?mix(.7,.14,g/.58):mix(.14,0.,clamp((g-.58)/.14,0.,1.));return v*e;}
vec3 bg(vec2 p,float soft){
 float W=uV.x,H=uV.y,t=uT;
 float a=0.;
 a+=blob(p,vec2(W*.04+sin(t*.21)*70.,H*.02+cos(t*.17)*60.),300.)*.34;
 a+=blob(p,vec2(W*1.02+sin(t*.15+1.)*60.,H*.42+cos(t*.19)*120.),250.)*.28;
 a+=blob(p,vec2(W*.10+cos(t*.13)*90.,H*1.02+sin(t*.23)*50.),300.)*.30;
 a+=blob(p,vec2(W*(.55+.28*sin(t*.11)),H*(.48+.22*cos(t*.09))),210.)*.18;
 vec3 c=mix(uBase,uCol,clamp(a,0.,.7));
 float b=0.;
 b+=.50*bokeh(p,vec2(W*.46+sin(t*.31)*60.,H*.10+cos(t*.27)*40.),75.,soft);
 b+=.40*bokeh(p,vec2(W*.72+cos(t*.23)*50.,H*.55+sin(t*.29)*70.),45.,soft);
 b+=.32*bokeh(p,vec2(W*.30+sin(t*.19)*80.,H*.70+cos(t*.21)*50.),105.,soft);
 b+=.55*bokeh(p,vec2(W*.90+sin(t*.37)*30.,H*.16+cos(t*.33)*50.),35.,soft);
 b+=.38*bokeh(p,vec2(W*.12+cos(t*.25)*50.,H*.38+sin(t*.2)*60.),60.,soft);
 vec3 bk=mix(uCol,vec3(1.),.5*uD+.1);
 return mix(c,bk,clamp(b,0.,1.)*mix(.55,.8,uD));}
float sdRB(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec2 nRB(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;vec2 s=vec2(p.x<0.?-1.:1.,p.y<0.?-1.:1.);if(q.x>0.&&q.y>0.)return normalize(q)*s;return q.x>q.y?vec2(s.x,0.):vec2(0.,s.y);}
void main(){
 vec2 p=vec2(gl_FragCoord.x,uV.y*uK-gl_FragCoord.y)/uK;
 vec3 col=vec3(0.);bool hit=false;
 for(int i=0;i<${MAX};i++){
  if(i>=uN)break;
  vec4 R=uR[i];vec2 h=R.zw*.5;vec2 lp=p-(R.xy+h);float r=uRad[i];float sd=sdRB(lp,h,r);
  if(sd<0.){
   hit=true;float d=-sd,B=min(40.,r+10.),m=d<B?(1.-d/B)*(1.-d/B):0.;
   if(m>0.){vec2 off=-nRB(lp,h,r)*m*uS;float ca=uCA*m;
    col=vec3(bg(p+off*(1.+ca),14.).r,bg(p+off,14.).g,bg(p+off*(1.-ca),14.).b);}
   else col=bg(p,14.);
   float l=dot(col,vec3(.299,.587,.114));col=mix(vec3(l),col,1.6)*mix(1.03,1.1,uD);
   float ty=clamp((p.y-R.y)/R.w,0.,1.);col+=vec3(1.,.98,.94)*mix(.075,.03,ty)*mix(.6,1.,uD);
   col+=vec3(1.,.97,.9)*m*.05;
   break;}
 }
 if(!hit)col=bg(p,0.);
 gl_FragColor=vec4(col,1.);}`

function hex(c: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim())
  const n = m ? parseInt(m[1], 16) : 0x0a84ff
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** Liga o vidro. Devolve a função de desligar, ou null se o navegador não tiver WebGL. */
export function startGlass(canvas: HTMLCanvasElement, getState: () => GlassState): (() => void) | null {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' })
  if (!gl) return null
  const sh = (type: number, src: string) => {
    const o = gl.createShader(type)!
    gl.shaderSource(o, src)
    gl.compileShader(o)
    return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null
  }
  const v = sh(gl.VERTEX_SHADER, VS)
  const f = sh(gl.FRAGMENT_SHADER, FS)
  if (!v || !f) return null
  const pr = gl.createProgram()!
  gl.attachShader(pr, v)
  gl.attachShader(pr, f)
  gl.linkProgram(pr)
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null
  gl.useProgram(pr)
  const bf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, bf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const la = gl.getAttribLocation(pr, 'a')
  gl.enableVertexAttribArray(la)
  gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0)
  const U: Record<string, WebGLUniformLocation | null> = {}
  for (const n of ['uV', 'uK', 'uT', 'uS', 'uCA', 'uD', 'uN', 'uBase', 'uCol', 'uR', 'uRad']) U[n] = gl.getUniformLocation(pr, n)

  // O fundo é suave e se move devagar: não precisa de 60 quadros nem de resolução cheia.
  // Só redesenha a toda velocidade quando o vidro muda de lugar ou de tamanho.
  const SCALE = 0.75
  const IDLE_MS = 50 // ~20 quadros por segundo com a janela em foco
  const BLUR_MS = 200 // ~5 quadros por segundo com a janela sem foco (tela compartilhada, print)
  const RA = new Float32Array(MAX * 4)
  const RD = new Float32Array(MAX)
  const radius = new WeakMap<Element, number>()
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const t0 = performance.now()
  let raf = 0
  let lastDraw = 0
  let lastSig = ''

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    if (gl.isContextLost()) return
    const W = window.innerWidth
    const H = window.innerHeight
    const els = document.querySelectorAll('.gl-el')
    let n = 0
    for (let i = 0; i < els.length && n < MAX; i++) {
      const el = els[i]
      const rc = el.getBoundingClientRect()
      if (rc.width < 12 || rc.height < 12 || rc.bottom < -30 || rc.top > H + 30 || rc.right < 0 || rc.left > W) continue
      let r = radius.get(el)
      if (r === undefined) {
        r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 20
        radius.set(el, r)
      }
      RA[n * 4] = rc.left
      RA[n * 4 + 1] = rc.top
      RA[n * 4 + 2] = rc.width
      RA[n * 4 + 3] = rc.height
      RD[n] = Math.min(r, rc.width / 2, rc.height / 2)
      n++
    }
    const st = getState()
    // assinatura do que está na tela: se mudou (rolagem, tamanho, tema), desenha já
    const sig = `${W}x${H}|${n}|${Array.prototype.slice.call(RA, 0, n * 4).join(',')}|${st.dark}|${st.color}`
    const changed = sig !== lastSig
    const wait = document.hasFocus() ? IDLE_MS : BLUR_MS
    if (!changed && now - lastDraw < wait) return
    lastSig = sig
    lastDraw = now
    const K = SCALE * Math.min(window.devicePixelRatio || 1, 1)
    const cwNew = Math.round(W * K)
    const chNew = Math.round(H * K)
    if (canvas.width !== cwNew || canvas.height !== chNew) {
      canvas.width = cwNew
      canvas.height = chNew
      canvas.style.width = W + 'px'
      canvas.style.height = H + 'px'
      gl.viewport(0, 0, cwNew, chNew)
    }
    gl.uniform2f(U.uV, W, H)
    gl.uniform1f(U.uK, canvas.width / W)
    gl.uniform1f(U.uT, still ? 0 : (now - t0) / 1000)
    gl.uniform1f(U.uS, 56)
    gl.uniform1f(U.uCA, 0.32)
    gl.uniform1f(U.uD, st.dark ? 1 : 0)
    gl.uniform1i(U.uN, n)
    gl.uniform3fv(U.uBase, st.dark ? [0, 0, 0] : [1, 1, 1])
    gl.uniform3fv(U.uCol, hex(st.color))
    gl.uniform4fv(U.uR, RA)
    gl.uniform1fv(U.uRad, RD)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  raf = requestAnimationFrame(frame)
  return () => {
    cancelAnimationFrame(raf)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
