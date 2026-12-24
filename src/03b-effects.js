/* ---------- the rest of the effects, filters and transitions ---------- */
const fxDef = (name, cat, params, fs, extra) => ({ name, cat, params, fs, ...extra });
const A01 = (d = 0.6) => [['amount', 'Amount', 0, 1, d]];
/* wraps a color change: `code` edits x (straight color), uv and c are available */
const colorFx = (code, pre = '') => `${pre} void main(){ vec2 uv=v_uv; vec4 c=T(uv); vec3 x=un(c); float l=luma(x); ${code} o=pm(x,c.a); }`;
const NOISE = `float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+vec2(1,1)),f.x),f.y); }`;
const MIRR = `vec2 mir(vec2 u){ return abs(mod(u-1.0,2.0)-1.0); }`;
const asp = `vec2 ar(){ return u_res/min(u_res.x,u_res.y); }`;

Object.assign(FX, {
  /* color grading (their controls live in the Color panel) */
  wheels: fxDef('Color wheels', 'Color', ['lift', 'gamma', 'gain', 'offset'].flatMap((k) => [[k + 'X', k + ' x', -1, 1, 0], [k + 'Y', k + ' y', -1, 1, 0], [k + 'L', k + ' level', -1, 1, 0]]),
    `vec3 push(vec2 p){ float a=atan(p.y,p.x)/6.28318, m=min(1.0,length(p)); vec3 h=hsv(fract(a),1.0,1.0); return (h-luma(h))*m; }
     ${colorFx(`vec3 lift=push(vec2(u_p[0],u_p[1]))*0.25+u_p[2]*0.25; vec3 gam=push(vec2(u_p[3],u_p[4]))*0.6+u_p[5]*0.6; vec3 gain=push(vec2(u_p[6],u_p[7]))*0.5+u_p[8]*0.5; vec3 off=push(vec2(u_p[9],u_p[10]))*0.2+u_p[11]*0.3;
       x=x*(1.0+gain)+lift*(1.0-x)+off; x=pow(max(x,0.0),exp2(-gam));`)}`, { hidden: true }),
  curves: fxDef('Curves', 'Color', [['amount', 'Strength', 0, 1, 1]], `uniform sampler2D u_curve; ${colorFx(`vec3 k=clamp(x,0.,1.)*(255.0/256.0)+0.5/256.0; x=mix(x,vec3(texture(u_curve,vec2(k.r,0.5)).r,texture(u_curve,vec2(k.g,0.5)).g,texture(u_curve,vec2(k.b,0.5)).b),u_p[0]);`)}`, { hidden: true }),
  hsl: fxDef('Color mixer', 'Color', ['red', 'orange', 'yellow', 'green', 'aqua', 'blue', 'purple', 'magenta'].flatMap((k) => [[k + 'H', k + ' hue', -1, 1, 0], [k + 'S', k + ' saturation', -1, 1, 0], [k + 'L', k + ' brightness', -1, 1, 0]]),
    `vec3 toHsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-6)),d/(q.x+1e-6),q.x); }
     ${colorFx(`vec3 k=toHsv(clamp(x,0.,1.)); float C[9]=float[9](0.,30.,60.,120.,180.,240.,280.,320.,360.); float H=k.x*360.0, dh=0., ds=0., dl=0.;
       for(int i=0;i<8;i++){ float lo=C[i],hi=C[i+1]; if(H>=lo&&H<hi){ float f=(H-lo)/(hi-lo); int j=i*3, n=((i+1)%8)*3; dh=mix(u_p[j],u_p[n],f); ds=mix(u_p[j+1],u_p[n+1],f); dl=mix(u_p[j+2],u_p[n+2],f); } }
       float w=smoothstep(0.02,0.25,k.y); vec3 y=hsv(fract(k.x+dh*w*0.12),clamp(k.y*(1.0+ds*w),0.,1.),clamp(k.z*(1.0+dl*w*0.6),0.,1.)); x=y;`)}`, { hidden: true }),

  /* color */
  bleach: fxDef('Bleach bypass', 'Color', A01(0.8), colorFx(`vec3 y=mix(2.0*x*l,1.0-2.0*(1.0-x)*(1.0-l),step(0.5,l)); x=mix(x,y,u_p[0]);`)),
  sepia: fxDef('Sepia', 'Color', A01(1), colorFx(`x=mix(x,vec3(l*1.08+0.06,l*0.93+0.03,l*0.72),u_p[0]);`)),
  mono: fxDef('Black & white', 'Color', [['amount', 'Amount', 0, 1, 1], ['contrast', 'Contrast', -0.5, 1, 0.2], ['filter', 'Red filter', -1, 1, 0]], colorFx(`float g=dot(x,vec3(0.3+u_p[2]*0.4,0.59-u_p[2]*0.25,0.11-u_p[2]*0.15)); x=mix(x,vec3((g-0.5)*(1.0+u_p[1])+0.5),u_p[0]);`)),
  colorpop: fxDef('Color pop', 'Color', [['hue', 'Keep hue', 0, 1, 0], ['range', 'Range', 0.01, 0.4, 0.09], ['fade', 'Fade others', 0, 1, 1]], `vec3 toHue(vec3 c){ float M=max(c.r,max(c.g,c.b)), m=min(c.r,min(c.g,c.b)), d=M-m; float h= d<1e-4?0.: M==c.r?mod((c.g-c.b)/d,6.): M==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.; return vec3(h/6.,d,M); } ${colorFx(`vec3 k=toHue(x); float d=abs(k.x-u_p[0]); d=min(d,1.0-d); float keep=(1.0-smoothstep(u_p[1],u_p[1]+0.05,d))*smoothstep(0.05,0.2,k.y); x=mix(x,vec3(l),(1.0-keep)*u_p[2]);`)}`),
  tint: fxDef('Tint wash', 'Color', A01(0.5), colorFx(`x=mix(x,u_col*(0.25+l),u_p[0]);`), { color: '#3a7bff' }),
  gradient: fxDef('Gradient overlay', 'Color', [['amount', 'Strength', 0, 1, 0.6], ['angle', 'Angle', 0, 360, 90], ['hue', 'First hue', 0, 1, 0.6], ['hue2', 'Second hue', 0, 1, 0.9]], colorFx(`float a=radians(u_p[1]); float k=clamp(dot(uv-0.5,vec2(cos(a),sin(a)))+0.5,0.,1.); vec3 g=hsv(mix(u_p[2],u_p[3],k),0.8,1.0); x=mix(x,1.0-(1.0-x)*(1.0-g*0.55),u_p[0]);`)),
  cross: fxDef('Cross process', 'Color', A01(0.8), colorFx(`vec3 y=vec3(smoothstep(0.0,1.0,x.r),smoothstep(-0.05,0.95,x.g),x.b*0.75+0.14); x=mix(x,y,u_p[0]);`)),
  solarize: fxDef('Solarize', 'Color', [['level', 'Level', 0, 1, 0.5]], colorFx(`x=mix(x,1.0-x,step(vec3(u_p[0]),x));`), { pulse: 0 }),
  threshold: fxDef('Threshold', 'Color', [['level', 'Level', 0, 1, 0.45], ['soft', 'Softness', 0, 0.3, 0.02]], colorFx(`x=vec3(smoothstep(u_p[0]-u_p[1],u_p[0]+u_p[1]+0.001,l));`), { pulse: 0 }),
  rainbow: fxDef('Rainbow cycle', 'Color', [['amount', 'Amount', 0, 1, 0.55], ['speed', 'Speed', 0, 3, 0.5]], colorFx(`vec3 g=hsv(fract(uv.x*0.5+uv.y*0.5+u_time*u_p[1]),0.9,1.0); x=mix(x,g*(0.2+l),u_p[0]);`), { anim: true }),

  /* blur and focus */
  radial: fxDef('Spin blur', 'Blur', A01(0.4), `void main(){ vec4 s=vec4(0.); vec2 d=(v_uv-0.5)*u_res; for(int i=0;i<24;i++){ float a=(float(i)/23.0-0.5)*u_p[0]*0.35; vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*d; s+=T(q/u_res+0.5); } o=s/24.0; }`, { pulse: 0 }),
  tiltshift: fxDef('Tilt shift', 'Blur', [['amount', 'Blur', 0, 40, 18], ['pos', 'Focus height', 0, 1, 0.45], ['size', 'Focus size', 0.02, 0.6, 0.18]], `void main(){ float k=smoothstep(u_p[2],u_p[2]+0.25,abs(v_uv.y-u_p[1])); float r=u_p[0]*S*k; vec4 s=vec4(0.); for(int i=0;i<32;i++){ float f=float(i); s+=T(v_uv+vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+0.5)/32.0)*r/u_res); } o=s/32.0; }`),
  bokeh: fxDef('Lens blur', 'Blur', [['amount', 'Radius', 0, 40, 16], ['bright', 'Highlights', 0, 3, 1.4]], `void main(){ vec4 s=vec4(0.); float w=0.; for(int i=0;i<60;i++){ float f=float(i); vec4 c=T(v_uv+vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+0.5)/60.0)*u_p[0]*S/u_res); float k=1.0+pow(luma(c.rgb),4.0)*u_p[1]*4.0; s+=c*k; w+=k; } o=s/w; }`, { pulse: 0 }),
  soft: fxDef('Dreamy soft', 'Blur', A01(0.6), `void main(){ vec4 c=T(v_uv); vec4 s=vec4(0.); for(int i=0;i<40;i++){ float f=float(i); s+=T(v_uv+vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+0.5)/40.0)*22.0*S/u_res); } s/=40.0; vec3 g=1.0-(1.0-c.rgb)*(1.0-s.rgb*0.75); o=vec4(mix(c.rgb,g,u_p[0]),c.a); }`, { pulse: 0 }),
  edgeblur: fxDef('Blurred edges', 'Blur', [['amount', 'Blur', 0, 50, 22], ['size', 'Sharp area', 0, 0.8, 0.3]], `void main(){ float r=u_p[0]*S*smoothstep(u_p[1],u_p[1]+0.35,length(v_uv-0.5)); vec4 s=vec4(0.); for(int i=0;i<32;i++){ float f=float(i); s+=T(v_uv+vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+0.5)/32.0)*r/u_res); } o=s/32.0; }`),
  surface: fxDef('Smooth skin', 'Blur', A01(0.6), `void main(){ vec4 c=T(v_uv); vec3 s=vec3(0.); float w=0.; for(int x=-4;x<=4;x++) for(int y=-4;y<=4;y++){ vec3 q=T(v_uv+vec2(x,y)*2.2*S/u_res).rgb; float k=exp(-dot(q-c.rgb,q-c.rgb)*60.0-float(x*x+y*y)/24.0); s+=q*k; w+=k; } o=vec4(min(mix(c.rgb,s/w,u_p[0])*(1.0+0.05*u_p[0]),vec3(c.a)),c.a); }`),

  /* distort */
  twirl: fxDef('Twirl', 'Distort', [['amount', 'Turn', -3, 3, 1.4], ['size', 'Size', 0.1, 1, 0.55]], `${asp} void main(){ vec2 d=(v_uv-0.5)*ar(); float r=length(d); float a=u_p[0]*pow(max(0.0,1.0-r/u_p[1]),2.0)*3.0; d=mat2(cos(a),sin(a),-sin(a),cos(a))*d; o=T(d/ar()+0.5); }`, { pulse: 0 }),
  ripple: fxDef('Water ripple', 'Distort', [['amount', 'Height', 0, 1, 0.5], ['freq', 'Rings', 5, 60, 26], ['speed', 'Speed', 0, 12, 6]], `${asp} void main(){ vec2 d=(v_uv-0.5)*ar(); float r=length(d); float w=sin(r*u_p[1]-u_time*u_p[2])*u_p[0]*0.02; o=T(v_uv+(r>0.001?d/r:vec2(0.))*w/ar()); }`, { anim: true, pulse: 0 }),
  pinch: fxDef('Pinch', 'Distort', [['amount', 'Amount', -1, 1, 0.6]], `${asp} void main(){ vec2 d=(v_uv-0.5)*ar(); float r=length(d)*1.6; float k=r<1.0?pow(max(r,0.001),u_p[0]*0.8):1.0; o=T(d*k/ar()+0.5); }`, { pulse: 0 }),
  haze: fxDef('Heat haze', 'Distort', A01(0.5), `${NOISE} void main(){ vec2 n=vec2(vn(v_uv*vec2(9.,14.)+vec2(0.,-u_time*2.5)),vn(v_uv*vec2(11.,13.)+vec2(5.,-u_time*2.1)))-0.5; o=T(v_uv+n*u_p[0]*0.03); }`, { anim: true, pulse: 0 }),
  glass: fxDef('Frosted glass', 'Distort', A01(0.5), `void main(){ vec2 g=floor(v_uv*u_res/max(2.0,3.0*S)); vec2 n=vec2(rnd(g),rnd(g+7.0))-0.5; o=T(v_uv+n*u_p[0]*40.0*S/u_res); }`, { pulse: 0 }),
  liquid: fxDef('Liquid', 'Distort', [['amount', 'Amount', 0, 1, 0.5], ['speed', 'Speed', 0, 4, 1]], `${NOISE} void main(){ vec2 p=v_uv*4.0; float t=u_time*u_p[1]; vec2 n=vec2(vn(p+vec2(t,0.))+0.5*vn(p*2.0-t), vn(p+vec2(3.,t))+0.5*vn(p*2.0+t))-0.75; o=T(v_uv+n*u_p[0]*0.08); }`, { anim: true, pulse: 0 }),
  tiles: fxDef('Tile shift', 'Distort', [['amount', 'Shift', 0, 1, 0.5], ['count', 'Tiles', 2, 30, 9]], `${MIRR} void main(){ vec2 g=floor(v_uv*u_p[1]); vec2 n=vec2(rnd(g+floor(u_time*6.0)),rnd(g+9.0+floor(u_time*6.0)))-0.5; o=T(mir(v_uv+n*u_p[0]*0.12)); }`, { anim: true, pulse: 0 }),
  stripes: fxDef('Sliced stripes', 'Distort', [['amount', 'Shift', 0, 1, 0.45], ['count', 'Slices', 2, 60, 14]], `${MIRR} void main(){ float row=floor(v_uv.y*u_p[1]); float n=mod(row,2.0)*2.0-1.0; o=T(mir(v_uv+vec2(n*u_p[0]*0.12,0.))); }`, { pulse: 0 }),
  stretch: fxDef('Stretch', 'Distort', [['x', 'Width', 0.3, 3, 1.35], ['y', 'Height', 0.3, 3, 1]], `${MIRR} void main(){ o=T(mir((v_uv-0.5)/vec2(u_p[0],u_p[1])+0.5)); }`, { pulse: 0 }),
  tiny: fxDef('Tiny planet', 'Distort', [['amount', 'Amount', 0, 1, 1], ['spin', 'Turn', 0, 1, 0]], `${asp}${MIRR} void main(){ vec2 d=(v_uv-0.5)*ar()*2.0; float a=atan(d.y,d.x)/6.28318+0.5+u_p[1]; float r=length(d); vec2 p=vec2(fract(a),clamp(r*0.8,0.,1.)); o=T(mix(v_uv,mir(p),u_p[0])); }`),
  grid: fxDef('Screen grid', 'Distort', [['across', 'Across', 1, 6, 2], ['down', 'Down', 1, 6, 2]], `void main(){ o=T(fract(v_uv*floor(vec2(u_p[0],u_p[1])+0.5))); }`),

  /* art */
  halftone: fxDef('Halftone', 'Art', [['size', 'Dot size', 4, 40, 12], ['amount', 'Amount', 0, 1, 1]], `void main(){ vec4 c=T(v_uv); float s=u_p[0]*S; vec2 p=mat2(0.707,0.707,-0.707,0.707)*(v_uv*u_res); vec2 cell=(floor(p/s)+0.5)*s; vec2 back=mat2(0.707,-0.707,0.707,0.707)*cell/u_res; vec3 k=un(T(back)); float d=length(p-cell)/s; float dot_=1.0-smoothstep(sqrt(luma(k))*0.72-0.08,sqrt(luma(k))*0.72+0.08,d); o=pm(mix(un(c),clamp(k*1.25,0.,1.)*dot_,u_p[1]),c.a); }`),
  comic: fxDef('Comic book', 'Art', [['levels', 'Colors', 3, 10, 5], ['ink', 'Ink lines', 0, 2, 1]], `float L(vec2 d){ return luma(T(v_uv+d*max(1.0,1.6*S)/u_res).rgb); } ${colorFx(`float gx=L(vec2(1,-1))+2.*L(vec2(1,0))+L(vec2(1,1))-L(vec2(-1,-1))-2.*L(vec2(-1,0))-L(vec2(-1,1)); float gy=L(vec2(-1,1))+2.*L(vec2(0,1))+L(vec2(1,1))-L(vec2(-1,-1))-2.*L(vec2(0,-1))-L(vec2(1,-1)); float n=floor(u_p[0]); x=floor(mix(vec3(l),x,1.35)*n+0.5)/n; x*=1.0-clamp((length(vec2(gx,gy))-0.25)*2.0*u_p[1],0.,1.);`)}`),
  sketch: fxDef('Pencil sketch', 'Art', A01(1), `float L(vec2 d){ return luma(T(v_uv+d*max(1.0,1.5*S)/u_res).rgb); } ${colorFx(`float g=abs(L(vec2(1,0))-L(vec2(-1,0)))+abs(L(vec2(0,1))-L(vec2(0,-1))); float p=1.0-clamp(g*3.2,0.,1.); p*=0.9+0.1*rnd(floor(uv*u_res/2.0)); x=mix(x,vec3(p),u_p[0]);`)}`),
  emboss: fxDef('Emboss', 'Art', A01(1), colorFx(`vec2 d=vec2(max(1.0,2.0*S))/u_res; float g=0.5+(luma(T(uv-d).rgb)-luma(T(uv+d).rgb))*2.0; x=mix(x,vec3(g),u_p[0]);`)),
  oil: fxDef('Oil paint', 'Art', [['size', 'Brush', 1, 6, 3]], `void main(){ vec4 c=T(v_uv); vec2 st=max(1.0,2.0*S)/u_res*u_p[0]/4.0; vec3 best=c.rgb; float bv=1e9; for(int q=0;q<4;q++){ vec2 dir=vec2(q%2==0?-1.:1., q<2?-1.:1.); vec3 m=vec3(0.), s=vec3(0.); for(int i=0;i<=4;i++) for(int j=0;j<=4;j++){ vec3 k=T(v_uv+vec2(i,j)*dir*st).rgb; m+=k; s+=k*k; } m/=25.0; s=abs(s/25.0-m*m); float v=s.r+s.g+s.b; if(v<bv){ bv=v; best=m; } } o=vec4(best,c.a); }`),
  crosshatch: fxDef('Crosshatch', 'Art', A01(1), colorFx(`vec2 p=uv*u_res/max(1.0,S); float g=1.0; if(l<0.8&&mod(p.x+p.y,12.0)<2.0) g=0.15; if(l<0.55&&mod(p.x-p.y,12.0)<2.0) g=0.1; if(l<0.35&&mod(p.x+p.y+6.0,12.0)<2.0) g=0.05; if(l<0.18&&mod(p.x-p.y+6.0,12.0)<2.0) g=0.0; x=mix(x,vec3(g),u_p[0]);`)),
  led: fxDef('LED wall', 'Art', [['size', 'Dot size', 4, 40, 14]], `void main(){ float s=u_p[0]*S; vec2 p=v_uv*u_res; vec2 cell=(floor(p/s)+0.5)*s; vec4 c=T(cell/u_res); float d=length(p-cell)/s; o=vec4(c.rgb*(1.0-smoothstep(0.34,0.48,d))*1.25,c.a); }`, { pulse: 0 }),
  lowpoly: fxDef('Crystals', 'Art', [['size', 'Size', 8, 80, 26]], `void main(){ float s=u_p[0]*S; vec2 p=v_uv*u_res/s; vec2 i=floor(p); float best=9.; vec2 at=p; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ vec2 g=i+vec2(x,y); vec2 q=g+vec2(rnd(g),rnd(g+3.1)); float d=distance(p,q); if(d<best){ best=d; at=q; } } o=T(at*s/u_res); }`),
  code: fxDef('Green code', 'Art', A01(1), colorFx(`vec2 cell=floor(uv*u_res/(14.0*max(S,0.4))); float fall=fract(rnd(vec2(cell.x,1.0))+cell.y*0.035+u_time*(0.4+rnd(vec2(cell.x,2.))*0.6)); vec2 f=fract(uv*u_res/(14.0*max(S,0.4))); float glyph=step(0.5,rnd(floor(f*4.0)+cell+floor(u_time*8.0)*0.01)); vec3 g=vec3(0.1,1.0,0.35)*l*(0.35+glyph*0.9)*(0.4+pow(fall,3.0)*1.4); x=mix(x,g,u_p[0]);`), { anim: true }),

  /* retro and screens */
  crt: fxDef('Old TV', 'Retro', A01(0.8), `void main(){ float a=u_p[0]; vec2 d=v_uv-0.5; vec2 uv=0.5+d*(1.0+dot(d,d)*0.25*a); if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.){ o=vec4(0,0,0,1); return; } vec4 c=T(uv); vec3 x=un(c); float line=0.5+0.5*sin(uv.y*u_res.y/max(S,0.3)*1.6); x*=1.0-a*0.3*line; float m=mod(floor(v_uv.x*u_res.x/max(1.0,2.0*S)),3.0); x*=mix(vec3(1.0),vec3(m==0.?1.25:0.85,m==1.?1.25:0.85,m==2.?1.25:0.85),a*0.7); x*=1.0-dot(d,d)*a*0.9; o=pm(x*1.08,c.a); }`),
  oldfilm: fxDef('Old film', 'Retro', A01(0.8), colorFx(`float a=u_p[0]; float t=floor(u_time*18.0); x=mix(x,vec3(l*1.05+0.05,l*0.95+0.03,l*0.8),a); x*=1.0-a*0.18*rnd(vec2(t,2.)); float sx=rnd(vec2(t,5.)); x+=a*0.5*(1.0-smoothstep(0.0,0.0025,abs(uv.x-sx)))*step(0.4,rnd(vec2(t,9.))); vec2 g=floor(uv*u_res/(6.0*max(S,0.3))); x*=1.0-a*0.8*step(0.9965,rnd(g+t)); x*=1.0-a*smoothstep(0.45,0.85,length(uv-0.5)); x+=(rnd(uv*u_res+t)-0.5)*0.12*a;`), { anim: true }),
  dust: fxDef('Dust and scratches', 'Retro', A01(0.7), `${NOISE} ${colorFx(`float t=floor(u_time*12.0); vec2 p=uv*vec2(26.,34.)+rnd(vec2(t,1.))*40.0; float sp=smoothstep(0.82,0.9,vn(p))*step(0.7,rnd(floor(p)+t)); float sc=(1.0-smoothstep(0.0,0.002,abs(uv.x-rnd(vec2(t,3.))-sin(uv.y*9.0)*0.004))); x=mix(x,vec3(0.92),clamp((sp+sc*0.7)*u_p[0],0.,1.));`)}`, { anim: true }),
  scan: fxDef('Scan lines', 'Retro', [['amount', 'Amount', 0, 1, 0.6], ['size', 'Line size', 2, 16, 5], ['roll', 'Roll', 0, 5, 1]], colorFx(`float k=0.5+0.5*sin((uv.y*u_res.y/(u_p[1]*max(S,0.3))+u_time*u_p[2]*4.0)*6.28318); x*=1.0-u_p[0]*0.55*k;`), { anim: true }),
  eightbit: fxDef('8-bit game', 'Retro', [['size', 'Pixel size', 3, 30, 9], ['colors', 'Colors', 2, 8, 4]], `void main(){ vec2 b=vec2(max(2.0,u_p[0]*S))/u_res; vec4 c=T((floor(v_uv/b)+0.5)*b); float n=floor(u_p[1]); vec2 g=floor(v_uv/b); float dith=(mod(g.x+g.y*2.0,4.0)/4.0-0.375)/n; o=pm(floor((un(c)+dith)*n+0.5)/n,c.a); }`),
  trinitron: fxDef('Color bleed', 'Retro', A01(0.6), colorFx(`float d=u_p[0]*0.018; vec3 a=un(T(uv+vec2(d,0.))), b=un(T(uv+vec2(d*2.0,0.))), e=un(T(uv-vec2(d,0.))); x=vec3(mix(x.r,(a.r+b.r)*0.5,0.8), x.g, mix(x.b,e.b,0.8)); x=mix(x,x*1.1+0.03,u_p[0]);`)),
  thermal: fxDef('Thermal camera', 'Retro', A01(1), colorFx(`vec3 h=hsv(clamp(0.72-l*0.82,0.,1.)+step(0.88,l)*0.12,0.95,0.35+l*0.75); x=mix(x,h,u_p[0]);`)),
  night: fxDef('Night vision', 'Retro', A01(1), colorFx(`float n=rnd(uv*u_res+u_time)-0.5; vec3 g=vec3(0.12,1.0,0.25)*(pow(l,0.6)*1.2+n*0.25); g*=1.0-smoothstep(0.3,0.75,length(uv-0.5)); g*=0.85+0.15*step(0.5,fract(uv.y*u_res.y/(4.0*max(S,0.3)))); x=mix(x,g,u_p[0]);`), { anim: true }),
  xray: fxDef('X-ray', 'Retro', A01(1), colorFx(`vec3 g=(1.0-vec3(l))*vec3(0.75,0.95,1.15); g=(g-0.5)*1.35+0.45; x=mix(x,g,u_p[0]);`), { pulse: 0 }),
  camcorder: fxDef('Camcorder', 'Retro', A01(1), colorFx(`float a=u_p[0]; x=mix(x,x*vec3(0.98,1.04,1.02)+0.04,a); x+=(rnd(uv*u_res+u_time)-0.5)*0.08*a; vec2 e=abs(uv-0.5); float br=step(0.4,e.x)*step(e.x,0.43)*step(0.43,e.y)*step(e.y,0.438)+step(0.42,e.x)*step(e.x,0.43)*step(0.37,e.y)*step(e.y,0.438); x=mix(x,vec3(1.0),clamp(br,0.,1.)*a); vec2 d=(uv-vec2(0.13,0.9))*u_res/min(u_res.x,u_res.y); x=mix(x,vec3(1.0,0.1,0.1),(1.0-smoothstep(0.018,0.022,length(d)))*step(0.5,fract(u_time))*a);`), { anim: true }),

  /* light and weather */
  flare: fxDef('Lens flare', 'Light', [['amount', 'Brightness', 0, 2, 1], ['x', 'Sun X', 0, 1, 0.72], ['y', 'Sun Y', 0, 1, 0.75], ['move', 'Drift', 0, 1, 0.3]], `${asp} void main(){ vec4 c=T(v_uv); vec2 s=vec2(u_p[1]+sin(u_time*0.7)*u_p[3]*0.25,u_p[2]); vec2 d=(v_uv-s)*ar(); float r=length(d); vec3 f=vec3(1.0,0.85,0.6)*(0.02/(r+0.02))*1.6; f+=vec3(1.0,0.7,0.4)*exp(-abs(d.y)*90.0)*exp(-abs(d.x)*2.2)*0.8; for(int i=1;i<6;i++){ vec2 g=mix(s,1.0-s,float(i)*0.27); float q=length((v_uv-g)*ar()); float sz=0.03+0.025*mod(float(i)*1.7,3.0); f+=hsv(float(i)*0.17,0.55,1.0)*(1.0-smoothstep(sz*0.7,sz,q))*0.16; } f*=u_p[0]; o=vec4(1.0-(1.0-c.rgb)*(1.0-min(f,1.0)*c.a),c.a); }`, { anim: true, pulse: 0 }),
  rays: fxDef('God rays', 'Light', [['amount', 'Brightness', 0, 2, 1], ['x', 'Source X', 0, 1, 0.5], ['y', 'Source Y', 0, 1, 0.85], ['threshold', 'Threshold', 0, 1, 0.55]], `void main(){ vec4 c=T(v_uv); vec2 d=(vec2(u_p[1],u_p[2])-v_uv)/40.0; vec2 q=v_uv; vec3 s=vec3(0.); float w=1.0; for(int i=0;i<40;i++){ q+=d; vec3 k=T(q).rgb; s+=k*smoothstep(u_p[3],u_p[3]+0.3,luma(k))*w; w*=0.95; } s*=u_p[0]*0.12; o=vec4(1.0-(1.0-c.rgb)*(1.0-clamp(s,0.,1.)),c.a); }`, { pulse: 0 }),
  prism: fxDef('Rainbow prism', 'Light', [['amount', 'Amount', 0, 1, 0.6], ['angle', 'Angle', 0, 360, 35]], colorFx(`float a=radians(u_p[1]); float k=dot(uv-0.5,vec2(cos(a),sin(a)))*3.0+sin(u_time*0.8)*0.5; float band=exp(-k*k*3.0); vec3 h=hsv(fract(k*0.9+0.5),0.9,1.0)*band*u_p[0]*0.75; x=1.0-(1.0-x)*(1.0-h);`), { anim: true }),
  sparkle: fxDef('Sparkles', 'Light', [['amount', 'Amount', 0, 1, 0.7], ['size', 'Size', 20, 140, 60]], `void main(){ vec4 c=T(v_uv); float s=u_p[1]*S; vec2 p=v_uv*u_res/s; vec2 i=floor(p); vec3 add=vec3(0.); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ vec2 g=i+vec2(x,y); if(rnd(g+1.7)>u_p[0]*0.45) continue; vec2 q=(p-g-vec2(rnd(g),rnd(g+4.0))); float tw=pow(max(0.0,sin(u_time*(2.0+rnd(g+8.0)*4.0)+rnd(g)*20.0)),3.0); float star=(0.012/(abs(q.x*q.y)*12.0+0.012))*exp(-dot(q,q)*14.0)+exp(-dot(q,q)*90.0); add+=vec3(1.0,0.95,0.85)*star*tw; } o=vec4(min(c.rgb+add*c.a,1.0),c.a); }`, { anim: true, pulse: 0 }),
  snow: fxDef('Snow', 'Light', [['amount', 'Amount', 0, 1, 0.6], ['speed', 'Speed', 0.2, 3, 1], ['wind', 'Wind', -1, 1, 0.2]], `void main(){ vec4 c=T(v_uv); float a=0.; for(int l=0;l<3;l++){ float n=8.0+float(l)*7.0; vec2 p=v_uv*vec2(n,n*u_res.y/u_res.x); p.y+=u_time*u_p[1]*(1.2+float(l)*0.3); p.x+=sin(u_time+p.y*0.6)*0.25-u_time*u_p[2]; vec2 g=floor(p), f=fract(p)-0.5; vec2 j=vec2(rnd(g+float(l))-0.5,rnd(g+3.3)-0.5)*0.6; if(rnd(g+9.0+float(l))<u_p[0]) a+=(1.0-smoothstep(0.03,0.13-float(l)*0.02,length(f-j)))*(1.0-float(l)*0.22); } o=vec4(mix(c.rgb,vec3(c.a),clamp(a,0.,1.)),c.a); }`, { anim: true }),
  rain: fxDef('Rain', 'Light', [['amount', 'Amount', 0, 1, 0.6], ['speed', 'Speed', 0.3, 3, 1.3], ['slant', 'Slant', -0.6, 0.6, 0.15]], `void main(){ vec4 c=T(v_uv); float a=0.; for(int l=0;l<3;l++){ float n=34.0+float(l)*22.0; vec2 p=v_uv; p.x+=p.y*u_p[2]; vec2 q=vec2(p.x*n, p.y*n*0.09+u_time*u_p[1]*(6.0+float(l))); vec2 g=floor(q), f=fract(q); if(rnd(g+float(l)*7.0)<u_p[0]*0.55) a+=(1.0-smoothstep(0.02,0.09,abs(f.x-0.5)))*smoothstep(0.0,0.25,f.y)*smoothstep(0.8,0.4,f.y)*0.5; } o=vec4(mix(c.rgb*(1.0-u_p[0]*0.15),vec3(0.82,0.88,1.0)*c.a,clamp(a,0.,1.)),c.a); }`, { anim: true }),
  confetti: fxDef('Confetti', 'Light', [['amount', 'Amount', 0, 1, 0.6], ['speed', 'Speed', 0.2, 3, 1]], `void main(){ vec4 c=T(v_uv); vec3 col=c.rgb; for(int l=0;l<2;l++){ float n=10.0+float(l)*8.0; vec2 p=v_uv*vec2(n,n*u_res.y/u_res.x); p.y+=u_time*u_p[1]*(2.0+float(l)); vec2 g=floor(p), f=fract(p)-0.5; if(rnd(g+float(l)*13.0)<u_p[0]*0.7){ float an=u_time*(2.0+rnd(g)*5.0); vec2 q=mat2(cos(an),sin(an),-sin(an),cos(an))*(f-(vec2(rnd(g+1.0),rnd(g+2.0))-0.5)*0.4); if(abs(q.x)<0.17&&abs(q.y)<0.08*abs(cos(an*1.7))+0.015) col=hsv(rnd(g+5.0),0.85,1.0)*c.a; } } o=vec4(col,c.a); }`, { anim: true }),
  fog: fxDef('Fog', 'Light', [['amount', 'Amount', 0, 1, 0.55], ['speed', 'Speed', 0, 2, 0.5]], `${NOISE} void main(){ vec4 c=T(v_uv); vec2 p=v_uv*vec2(3.,4.)+vec2(u_time*u_p[1]*0.5,0.); float n=vn(p)*0.55+vn(p*2.3+u_time*u_p[1]*0.3)*0.3+vn(p*5.1)*0.15; float k=smoothstep(0.25,0.85,n)*u_p[0]; o=vec4(mix(c.rgb,vec3(0.86,0.89,0.93)*c.a,k),c.a); }`, { anim: true }),
  fire: fxDef('Embers', 'Light', A01(0.7), `void main(){ vec4 c=T(v_uv); vec3 add=vec3(1.0,0.32,0.04)*pow(1.0-v_uv.y,3.0)*0.5*u_p[0]; for(int l=0;l<3;l++){ float n=9.0+float(l)*6.0; vec2 p=v_uv*vec2(n,n*u_res.y/u_res.x); p.y-=u_time*(1.4+float(l)*0.5); p.x+=sin(p.y*1.3+u_time*2.0)*0.3; vec2 g=floor(p), f=fract(p)-0.5; if(rnd(g+float(l)*5.0)<u_p[0]*0.45){ vec2 q=f-(vec2(rnd(g),rnd(g+2.0))-0.5)*0.5; add+=vec3(1.0,0.55,0.12)*(0.012/(dot(q,q)+0.012))*0.7*(1.0-v_uv.y*0.8); } } o=vec4(min(c.rgb+add*c.a,1.0),c.a); }`, { anim: true, pulse: 0 }),
  neonframe: fxDef('Neon frame', 'Light', [['amount', 'Glow', 0, 2, 1], ['inset', 'Inset', 0.02, 0.25, 0.07], ['hue', 'Hue', 0, 1, 0.85], ['cycle', 'Color cycle', 0, 2, 0]], `void main(){ vec4 c=T(v_uv); vec2 px=u_res*0.5-abs((v_uv-0.5)*u_res)-u_p[1]*min(u_res.x,u_res.y); float d=(px.x>0.&&px.y>0.)?min(px.x,px.y):length(min(px,0.)); float k=d/(min(u_res.x,u_res.y)); vec3 h=hsv(fract(u_p[2]+u_time*u_p[3]),0.85,1.0); float g=(0.0022/(k+0.0022)+exp(-k*k*30000.0))*u_p[0]; o=vec4(min(c.rgb+h*g*c.a,1.0),c.a); }`, { anim: true, pulse: 0 }),

  /* motion */
  spin: fxDef('Spin', 'Motion', [['speed', 'Turns per second', -3, 3, 0.4], ['zoom', 'Zoom', 1, 3, 1.5]], `${MIRR} void main(){ float a=u_time*u_p[0]*6.28318; vec2 d=(v_uv-0.5)*u_res; d=mat2(cos(a),sin(a),-sin(a),cos(a))*d; o=T(mir(d/u_res/u_p[1]+0.5)); }`, { anim: true }),
  pulsezoom: fxDef('Heartbeat zoom', 'Motion', [['amount', 'Zoom', 0, 1, 0.5], ['rate', 'Per second', 0.3, 8, 2]], `void main(){ float k=pow(1.0-fract(u_time*u_p[1]),3.0); o=T((v_uv-0.5)/(1.0+u_p[0]*0.25*k)+0.5); }`, { anim: true }),
  swing: fxDef('Swing', 'Motion', [['amount', 'Angle', 0, 1, 0.4], ['rate', 'Speed', 0.2, 4, 1.2]], `${MIRR} void main(){ float a=sin(u_time*u_p[1]*6.28318)*u_p[0]*0.3; vec2 d=(v_uv-0.5)*u_res; d=mat2(cos(a),sin(a),-sin(a),cos(a))*d; o=T(mir(d/u_res/(1.0+u_p[0]*0.2)+0.5)); }`, { anim: true, pulse: 0 }),
  bounce: fxDef('Bounce', 'Motion', [['amount', 'Height', 0, 1, 0.5], ['rate', 'Per second', 0.3, 6, 2]], `${MIRR} void main(){ float y=abs(sin(u_time*u_p[1]*3.14159))*u_p[0]*0.12; o=T(mir(v_uv-vec2(0.,y))); }`, { anim: true, pulse: 0 }),
  quake: fxDef('Earthquake', 'Motion', A01(0.6), `${MIRR} void main(){ float t=floor(u_time*30.0); vec2 j=(vec2(rnd(vec2(t,1.)),rnd(vec2(t,2.)))-0.5)*u_p[0]*0.12; vec4 s=vec4(0.); for(int i=0;i<8;i++) s+=T(mir((v_uv-0.5)/(1.0+u_p[0]*0.08)+0.5+j*(float(i)/7.0))); o=s/8.0; }`, { anim: true, pulse: 0 }),
  ghost: fxDef('Ghost trail', 'Motion', [['amount', 'Strength', 0, 1, 0.6], ['dist', 'Distance', 0, 1, 0.35]], `${MIRR} void main(){ vec4 c=T(v_uv); vec2 d=vec2(cos(u_time*2.0),sin(u_time*2.7))*u_p[1]*0.12; vec3 s=c.rgb; for(int i=1;i<=3;i++){ float f=float(i)/3.0; s=mix(s,max(s,T(mir((v_uv-0.5)/(1.0+f*u_p[1]*0.3)+0.5+d*f)).rgb),u_p[0]*(1.0-f*0.5)); } o=vec4(s,c.a); }`, { anim: true, pulse: 0 }),
  zoomloop: fxDef('Endless zoom', 'Motion', [['speed', 'Speed', -2, 2, 0.6]], `${MIRR} void main(){ float k=fract(u_time*u_p[0]); vec2 d=v_uv-0.5; vec4 a=T(mir(d/exp2(k)+0.5)), b=T(mir(d/exp2(k-1.0)+0.5)); o=mix(a,b,k); }`, { anim: true }),

  /* key and mask */
  luma: fxDef('Brightness key', 'Key & mask', [['level', 'Cut below', 0, 1, 0.3], ['soft', 'Softness', 0, 0.5, 0.08], ['invert', 'Cut the light parts', 0, 1, 0]], `void main(){ vec4 c=T(v_uv); float a=smoothstep(u_p[0]-u_p[1],u_p[0]+u_p[1]+0.001,luma(un(c))); if(u_p[2]>0.5) a=1.0-a; o=c*a; }`, { choices: { invert: ['No', 'Yes'] } }),
  shapes: fxDef('Shape cutout', 'Key & mask', [['shape', 'Shape', 0, 5, 2], ['size', 'Size', 0.1, 1.5, 0.8], ['x', 'Center X', 0, 1, 0.5], ['y', 'Center Y', 0, 1, 0.5], ['rot', 'Turn', -180, 180, 0], ['feather', 'Feather', 0, 0.3, 0.01]], `${asp} float shape(vec2 p,int k){ float r=length(p), a=atan(p.x,p.y);
    if(k==0) return r-1.0; if(k==1){ float n=floor(a/1.0472+0.5)*1.0472; return r*cos(a-n)-0.9; } if(k==2){ float m=abs(mod(a+0.6283,1.2566)-0.6283); return r*(cos(m)+sin(m)*1.3)-1.0; }
    if(k==3){ p*=1.15; p.y+=0.15; float x=abs(p.x); float y=p.y-sqrt(x)*0.65; return length(vec2(x,y))-0.85; } if(k==4) return abs(p.x)+abs(p.y)-1.1; return max(abs(p.x)*0.866+p.y*0.5,-p.y)-0.6; }
    void main(){ vec4 c=T(v_uv); vec2 p=(v_uv-vec2(u_p[2],u_p[3]))*ar()*2.0; float a=radians(u_p[4]); p=mat2(cos(a),sin(a),-sin(a),cos(a))*p/u_p[1]; float d=shape(p,int(u_p[0]+0.5)); o=c*(1.0-smoothstep(-u_p[5]-0.006,u_p[5]+0.006,d)); }`, { choices: { shape: ['Circle', 'Hexagon', 'Star', 'Heart', 'Diamond', 'Triangle'] }, pulse: 1 }),
  linear: fxDef('Split mask', 'Key & mask', [['pos', 'Position', 0, 1, 0.5], ['angle', 'Angle', 0, 360, 0], ['feather', 'Feather', 0, 0.5, 0.02]], `void main(){ vec4 c=T(v_uv); float a=radians(u_p[1]); float k=dot(v_uv-0.5,vec2(cos(a),sin(a)))+0.5; o=c*(1.0-smoothstep(u_p[0]-u_p[2]-0.001,u_p[0]+u_p[2]+0.001,k)); }`, { pulse: 0 }),
  rounded: fxDef('Rounded corners', 'Key & mask', [['radius', 'Roundness', 0, 0.5, 0.08], ['inset', 'Inset', 0, 0.3, 0.04], ['border', 'Border', 0, 0.06, 0.012]], `void main(){ vec4 c=T(v_uv); float m=min(u_res.x,u_res.y); vec2 half_=u_res*0.5-u_p[1]*m; float r=u_p[0]*m; vec2 q=abs((v_uv-0.5)*u_res)-half_+r; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r; float inside=1.0-smoothstep(-1.0,1.0,d); float line=smoothstep(-u_p[2]*m-1.0,-u_p[2]*m+1.0,d); o=mix(c,vec4(u_col,1.0),line*step(0.0001,u_p[2]))*inside; }`, { color: '#ffffff' })
});
/* group the originals under the new headings */
for (const [cat, list] of Object.entries({ Blur: ['blur', 'zoomblur', 'motion', 'sharpen'], Distort: ['mirror', 'kaleido', 'wave', 'fisheye'], Art: ['pixelate', 'posterize', 'edges'], Retro: ['vhs', 'grain', 'glitch', 'rgb'], Light: ['glow', 'vignette', 'leak', 'flash', 'strobe'] })) for (const k of list) FX[k].cat = cat;
for (const k of ['glitch', 'vhs', 'grain', 'shake', 'punch', 'flash', 'strobe', 'leak', 'wave', 'kaleido']) FX[k].anim = true;
const FX_CATS = ['Color', 'Blur', 'Light', 'Motion', 'Distort', 'Retro', 'Art', 'Key & mask'];

/* ---------- filters described by their grade ----------
   [name, contrast, saturation, warmth, tint, fade, gamma, monochrome, shadow rgb, highlight rgb] */
const N3 = [0, 0, 0];
const PLOOKS = {
  Cinematic: [['Blockbuster', 0.18, 0.05, 0, 0, 0, 1, 0, [-0.06, 0.02, 0.09], [0.1, 0.02, -0.07]], ['Desert epic', 0.15, -0.1, 0.45, 0, 0, 0.95, 0, [0.03, 0, -0.04], [0.08, 0.03, -0.06]], ['Cold thriller', 0.2, -0.3, -0.45, -0.05, 0, 0.92, 0, [-0.04, 0, 0.07], [-0.02, 0.02, 0.04]], ['Green matrix', 0.18, -0.35, 0, -0.45, 0, 0.93, 0, [-0.04, 0.05, -0.04], [-0.03, 0.05, -0.02]], ['Film stock', 0.08, -0.08, 0.1, 0, 0.3, 1, 0, [0.01, 0.01, 0.05], [0.05, 0.03, -0.02]], ['Noir blue', 0.35, -0.75, -0.3, 0, 0, 0.9, 0, [-0.02, 0, 0.08], N3], ['Golden hour', 0.1, 0.15, 0.55, 0.05, 0.1, 1.08, 0, [0.04, 0, -0.02], [0.12, 0.06, -0.05]], ['Deep drama', 0.4, -0.15, 0, 0, 0, 0.85, 0, [-0.02, -0.01, 0.02], [0.04, 0.01, -0.02]]],
  Portrait: [['Soft skin', -0.08, -0.05, 0.15, 0.04, 0.15, 1.12, 0, [0.02, 0, 0], [0.03, 0.01, 0]], ['Peach', 0, 0.05, 0.25, 0.12, 0.2, 1.1, 0, [0.03, 0, 0.01], [0.08, 0.02, -0.01]], ['Porcelain', -0.05, -0.15, -0.1, 0.05, 0.18, 1.18, 0, N3, [0.01, 0.01, 0.03]], ['Bronze', 0.14, 0.08, 0.35, 0, 0, 0.94, 0, [0.04, 0.01, -0.03], [0.07, 0.03, -0.04]], ['Rosy', 0, 0.1, 0.05, 0.22, 0.12, 1.06, 0, [0.02, 0, 0.02], [0.07, 0, 0.03]], ['Studio', 0.12, 0.06, 0.04, 0, 0, 1.06, 0, N3, [0.02, 0.02, 0.02]]],
  Nature: [['Lush', 0.1, 0.4, 0, -0.18, 0, 1.02, 0, [-0.02, 0.03, -0.02], [0.02, 0.02, -0.02]], ['Ocean', 0.1, 0.25, -0.3, 0, 0, 1.04, 0, [-0.04, 0.03, 0.08], [-0.02, 0.04, 0.05]], ['Autumn', 0.12, 0.2, 0.4, 0.06, 0, 0.98, 0, [0.04, -0.01, -0.03], [0.1, 0.02, -0.08]], ['Alpine', 0.16, 0.1, -0.18, 0, 0, 1.08, 0, [-0.01, 0, 0.04], [0, 0.01, 0.03]], ['Sunset', 0.12, 0.3, 0.4, 0.2, 0, 0.98, 0, [0.04, -0.02, 0.06], [0.14, 0.02, -0.06]], ['Clear sky', 0.08, 0.3, -0.12, -0.04, 0, 1.08, 0, [0, 0.01, 0.03], [-0.02, 0.01, 0.05]]],
  Retro: [['Polaroid', -0.05, -0.1, 0.18, -0.06, 0.4, 1.06, 0, [0, 0.03, 0.06], [0.07, 0.05, -0.03]], ['70s', 0.05, -0.05, 0.45, -0.08, 0.35, 1, 0, [0.06, 0.02, -0.02], [0.08, 0.06, -0.06]], ['80s neon', 0.2, 0.35, -0.05, 0.3, 0.1, 1, 0, [0.02, -0.04, 0.16], [0.14, -0.03, 0.08]], ['90s camera', 0.12, 0.15, 0.08, -0.1, 0.22, 1.05, 0, [0, 0.02, 0.03], [0.04, 0.03, 0]], ['Faded print', -0.15, -0.3, 0.1, 0, 0.6, 1.08, 0, [0.03, 0.01, 0.05], [0.02, 0.01, -0.02]], ['Sepia tone', 0.1, 0, 0, 0, 0.2, 1.04, 1, [0.09, 0.04, -0.03], [0.1, 0.05, -0.06]], ['Lomo', 0.35, 0.3, 0.05, 0, 0, 0.9, 0, [-0.03, 0.02, 0.03], [0.07, 0.01, -0.05]], ['Expired', 0, -0.2, -0.05, -0.3, 0.45, 1.02, 0, [0.02, 0.06, 0.03], [0.08, 0.04, -0.04]]],
  'B&W': [['Silver', 0.1, 0, 0, 0, 0.05, 1.05, 1, N3, N3], ['Hard black', 0.55, 0, 0, 0, 0, 0.9, 1, N3, N3], ['Matte', -0.12, 0, 0, 0, 0.55, 1.05, 1, N3, N3], ['Blue steel', 0.25, 0, 0, 0, 0, 0.95, 1, [-0.03, 0, 0.07], [-0.02, 0, 0.04]], ['Platinum', -0.02, 0, 0, 0, 0.15, 1.2, 1, [0.02, 0.01, 0], [0.02, 0.02, 0.01]], ['Newsprint', 0.3, 0, 0, 0, 0.25, 1, 1, [0.03, 0.02, 0], [0.04, 0.03, -0.01]]],
  Mood: [['Moody', 0.2, -0.25, -0.1, 0, 0.15, 0.82, 0, [-0.02, 0.01, 0.04], [0.04, 0.01, -0.03]], ['Dark teal', 0.22, -0.05, -0.2, -0.1, 0, 0.82, 0, [-0.08, 0.04, 0.07], [0.04, 0.01, -0.02]], ['Purple haze', 0.05, 0.05, -0.1, 0.4, 0.25, 1, 0, [0.07, -0.02, 0.13], [0.06, 0, 0.08]], ['Blood red', 0.3, -0.45, 0.2, 0.1, 0, 0.88, 0, [0.09, -0.03, -0.03], [0.06, -0.01, -0.01]], ['Pastel', -0.2, 0.05, 0, 0.1, 0.35, 1.25, 0, [0.02, 0.02, 0.06], [0.05, 0.02, 0.04]], ['Bright pop', 0.14, 0.55, 0.05, 0, 0, 1.15, 0, N3, N3], ['Acid', 0.3, 0.8, -0.1, -0.35, 0, 1, 0, [0.06, -0.03, 0.12], [0.02, 0.12, -0.08]], ['Ice', 0.1, -0.35, -0.6, 0, 0.1, 1.15, 0, [-0.02, 0.02, 0.07], [0, 0.03, 0.06]]],
  Food: [['Tasty', 0.12, 0.3, 0.2, 0, 0, 1.08, 0, N3, [0.03, 0.01, -0.02]], ['Bakery', 0, 0.12, 0.38, 0.03, 0.18, 1.1, 0, [0.03, 0.01, -0.01], [0.05, 0.03, -0.02]], ['Fresh', 0.08, 0.35, -0.05, -0.1, 0, 1.12, 0, N3, [0, 0.02, 0]]]
};
/* index 0–9 are the originals; everything after is a graded look. Never reorder: saved edits point here. */
const LOOK_LIST = LOOKS.map((name, i) => ({ name, cat: ['Cinematic', 'Cinematic', 'Portrait', 'Mood', 'Retro', 'B&W', 'Nature', 'Cinematic', 'Mood', 'Portrait'][i], p: null }));
for (const [cat, list] of Object.entries(PLOOKS)) for (const [name, ...p] of list) LOOK_LIST.push({ name, cat, p: p.flat() });
for (let i = 10; i < LOOK_LIST.length; i++) LOOKS.push(LOOK_LIST[i].name);
const LOOK_CATS = ['All', 'Cinematic', 'Portrait', 'Nature', 'Retro', 'B&W', 'Mood', 'Food'];
FX.look.params = [['amount', 'Strength', 0, 1, 0.8], ['preset', 'Look', 0, LOOKS.length - 1, 0]];
FX.look.fs = LOOK_GLSL + `vec3 graded(vec3 x){ x=pow(max(x,0.0),vec3(1.0/u_p[7])); x=(x-0.5)*(1.0+u_p[2])+0.5; float l=luma(x); x=mix(vec3(l),x,1.0+u_p[3]); x=mix(x,vec3(l),u_p[8]);
  x+=u_p[4]*vec3(0.13,0.0,-0.13)+u_p[5]*vec3(0.06,-0.1,0.06); x+=vec3(u_p[9],u_p[10],u_p[11])*(1.0-smoothstep(0.0,0.65,l))+vec3(u_p[12],u_p[13],u_p[14])*smoothstep(0.35,1.0,l); return mix(x,x*0.82+0.12,u_p[6]); }
  void main(){ vec4 c=T(v_uv); vec3 x=un(c); int i=int(u_p[1]+0.5); vec3 y=i<10?look(i,x):graded(x); o=pm(mix(x,clamp(y,0.,1.),u_p[0]),c.a); }`;

/* ---------- color grading: a fuller set of basic corrections ---------- */
FX.adjust.params = [...FX.adjust.params, ['whites', 'Whites', -1, 1, 0], ['blacks', 'Blacks', -1, 1, 0], ['clarity', 'Clarity', -1, 1, 0], ['dehaze', 'Dehaze', -1, 1, 0], ['fade', 'Fade', 0, 1, 0], ['gamma', 'Midtones', -1, 1, 0], ['hue', 'Hue', -0.5, 0.5, 0]];
FX.adjust.fs = `void main(){ vec4 c=T(v_uv); vec3 x=un(c);
  if(u_p[10]!=0.0){ vec3 s=vec3(0.); for(int i=0;i<24;i++){ float f=float(i); s+=un(T(v_uv+vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+0.5)/24.0)*36.0*S/u_res)); } s/=24.0; x+=(x-s)*u_p[10]*0.8; }
  x*=pow(2.0,u_p[0]); x=(x-0.5)*(1.0+u_p[1])+0.5;
  x+=vec3(u_p[3],0.0,-u_p[3])*0.13+vec3(u_p[4]*0.06,-u_p[4]*0.1,u_p[4]*0.06);
  float l=luma(x); x+=u_p[5]*0.35*smoothstep(0.45,1.0,l)+u_p[6]*0.35*(1.0-smoothstep(0.0,0.55,l));
  x+=u_p[8]*0.3*smoothstep(0.65,1.0,l)+u_p[9]*0.3*(1.0-smoothstep(0.0,0.3,l));
  if(u_p[11]!=0.0){ float d=u_p[11]*0.18; x=(x-d)/(1.0-d); x=mix(vec3(luma(x)),x,1.0+u_p[11]*0.25); }
  x=pow(max(x,0.0),vec3(exp2(-u_p[13]*0.8)));
  if(u_p[14]!=0.0){ float a=u_p[14]*6.28318; vec3 k=vec3(0.57735); x=x*cos(a)+cross(k,x)*sin(a)+k*dot(k,x)*(1.0-cos(a)); }
  x=mix(vec3(luma(x)),x,1.0+u_p[2]); float mx=max(x.r,max(x.g,x.b)),mn=min(x.r,min(x.g,x.b));
  x=mix(vec3(luma(x)),x,1.0+u_p[7]*(1.0-clamp(mx-mn,0.,1.))); x=mix(x,x*0.8+0.14,u_p[12]); o=pm(x,c.a); }`;

/* ---------- curves: points to a smooth, never-overshooting table ---------- */
function curveTable(points) {
  const p = points && points.length > 1 ? points : [[0, 0], [1, 1]], n = p.length;
  const d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / Math.max(1e-6, p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return Array.from({ length: 256 }, (_, k) => {
    const x = k / 255;
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++;
    const h0 = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h0, t2 = t * t, t3 = t2 * t;
    return clamp((2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h0 * m[i] + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * h0 * m[i + 1], 0, 1);
  });
}
function curvePixels(curves = {}) {
  const all = curveTable(curves.m), chan = ['r', 'g', 'b'].map((k) => curveTable(curves[k])), data = new Uint8Array(1024);
  for (let i = 0; i < 256; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(chan[k][Math.round(all[i] * 255)] * 255); data[i * 4 + 3] = 255; }
  return data;
}

/* ---------- more transitions (new ones go at the end) ---------- */
Object.assign(TRANSITIONS, {
  slideLeft: 'Slide left', slideRight: 'Slide right', slideUp: 'Slide up', slideDown: 'Slide down', pushRight: 'Push right', pushDown: 'Push down',
  wipeLeft: 'Wipe left', wipeUp: 'Wipe up', wipeDown: 'Wipe down', diagonal: 'Diagonal', clock: 'Clock', blinds: 'Blinds', checker: 'Checkers', squares: 'Pixel dissolve', doors: 'Split doors', barn: 'Barn close',
  burn: 'Film burn', leak: 'Light leak', ripple: 'Ripple', swirl: 'Swirl', cross: 'Cross zoom', heart: 'Heart', star: 'Star', diamond: 'Diamond', bars: 'Sliding bars', flip: 'Card flip', cube: 'Cube turn', warp: 'Warp', color: 'Color fade', strobe: 'Strobe cut'
});
TRANS_ID.length = 0; TRANS_ID.push(...Object.keys(TRANSITIONS));
