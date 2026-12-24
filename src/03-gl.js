/* ---------- GPU effects ---------- */
const VS = `#version 300 es
in vec2 p; out vec2 v_uv;
void main(){ v_uv=p*0.5+0.5; gl_Position=vec4(p,0.,1.); }`;
const HEAD = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex; uniform vec2 u_res; uniform float u_time; uniform float u_p[24]; uniform vec3 u_col; uniform float u_pass;
#define S (min(u_res.x,u_res.y)/1080.0)
float rnd(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float luma(vec3 c){ return dot(c,vec3(0.2126,0.7152,0.0722)); }
vec4 T(vec2 uv){ return texture(u_tex,uv); }
vec3 un(vec4 c){ return c.a>0.0001?c.rgb/c.a:vec3(0.); }
vec4 pm(vec3 c,float a){ return vec4(clamp(c,0.,1.)*a,a); }
vec3 hsv(float h,float s,float v){ vec3 k=mod(vec3(5.,3.,1.)+h*6.0,6.0); return v-v*s*clamp(min(k,4.0-k),0.,1.); }
`;
const LOOKS = ['Teal & orange', 'Cinema', 'Warm film', 'Cool night', 'Vintage', 'Noir', 'Vivid', 'Bleach', 'Cyberpunk', 'Dream'];
const LOOK_GLSL = `
vec3 look(int i, vec3 x){ float l=luma(x);
 if(i==0){ vec3 t=mix(vec3(0.0,0.35,0.45),vec3(1.0,0.62,0.3),smoothstep(0.15,0.85,l)); return (mix(x,x*0.4+t*l*1.25,0.65)-0.5)*1.12+0.5; }
 if(i==1){ vec3 y=(x-0.5)*1.18+0.48; return mix(vec3(luma(y)),y,0.82)*vec3(0.98,1.0,1.05); }
 if(i==2){ return mix(vec3(0.08,0.05,0.03),x*vec3(1.1,1.0,0.86)+vec3(0.04,0.02,0.0),0.94); }
 if(i==3){ return (mix(vec3(l),x,0.7)*vec3(0.76,0.92,1.2)-0.5)*1.1+0.47; }
 if(i==4){ vec3 y=vec3(dot(x,vec3(0.45,0.7,0.18)),dot(x,vec3(0.35,0.65,0.17)),dot(x,vec3(0.27,0.53,0.13))); return mix(x,y,0.65)*0.9+0.08; }
 if(i==5){ return vec3((l-0.5)*1.45+0.48); }
 if(i==6){ return (mix(vec3(l),x,1.45)-0.5)*1.15+0.5; }
 if(i==7){ return (mix(x,vec3(l),0.55)-0.5)*1.4+0.5; }
 if(i==8){ vec3 t=mix(vec3(0.22,0.0,0.6),vec3(0.1,0.95,1.0),smoothstep(0.1,0.9,l)); t=mix(t,vec3(1.0,0.2,0.8),smoothstep(0.35,0.75,x.r-x.b+0.3)); return mix(x,t*(0.35+l),0.75); }
 vec3 y=x*0.84+0.16; return mix(y,vec3(1.0,0.86,0.92)*luma(y),0.3); }
`;

/* params: [key, label, min, max, default]; `pulse` = index that follows the beat when "Pulse on beats" is on */
const FX = {
  adjust: { name: 'Color correct', cat: 'Color', params: [['exposure', 'Exposure', -1.5, 1.5, 0], ['contrast', 'Contrast', -1, 1, 0], ['saturation', 'Saturation', -1, 1, 0], ['temp', 'Warmth', -1, 1, 0], ['tint', 'Tint', -1, 1, 0], ['highlights', 'Highlights', -1, 1, 0], ['shadows', 'Shadows', -1, 1, 0], ['vibrance', 'Vibrance', -1, 1, 0]],
    fs: `void main(){ vec4 c=T(v_uv); vec3 x=un(c); x*=pow(2.0,u_p[0]); x=(x-0.5)*(1.0+u_p[1])+0.5;
    x+=vec3(u_p[3],0.0,-u_p[3])*0.13+vec3(u_p[4]*0.06,-u_p[4]*0.1,u_p[4]*0.06);
    float l=luma(x); x+=u_p[5]*0.35*smoothstep(0.45,1.0,l)+u_p[6]*0.35*(1.0-smoothstep(0.0,0.55,l));
    x=mix(vec3(luma(x)),x,1.0+u_p[2]); float mx=max(x.r,max(x.g,x.b)),mn=min(x.r,min(x.g,x.b));
    x=mix(vec3(luma(x)),x,1.0+u_p[7]*(1.0-clamp(mx-mn,0.,1.))); o=pm(x,c.a); }` },
  look: { name: 'Film look', cat: 'Color', params: [['amount', 'Strength', 0, 1, 0.8], ['preset', 'Look', 0, 9, 0]], choices: { preset: LOOKS },
    fs: LOOK_GLSL + `void main(){ vec4 c=T(v_uv); vec3 x=un(c); o=pm(mix(x,clamp(look(int(u_p[1]+0.5),x),0.,1.),u_p[0]),c.a); }` },
  split: { name: 'Split tone', cat: 'Color', params: [['shHue', 'Shadow hue', 0, 1, 0.55], ['shAmt', 'Shadows', 0, 1, 0.35], ['hiHue', 'Light hue', 0, 1, 0.08], ['hiAmt', 'Lights', 0, 1, 0.3]],
    fs: `void main(){ vec4 c=T(v_uv); vec3 x=un(c); float l=luma(x); x+=(hsv(u_p[0],1.0,1.0)-0.5)*u_p[1]*0.5*(1.0-smoothstep(0.0,0.6,l)); x+=(hsv(u_p[2],1.0,1.0)-0.5)*u_p[3]*0.5*smoothstep(0.4,1.0,l); o=pm(x,c.a); }` },
  hue: { name: 'Hue shift', cat: 'Color', params: [['shift', 'Shift', -0.5, 0.5, 0.15]], pulse: 0,
    fs: `void main(){ vec4 c=T(v_uv); vec3 x=un(c); float a=u_p[0]*6.28318; vec3 k=vec3(0.57735); x=x*cos(a)+cross(k,x)*sin(a)+k*dot(k,x)*(1.0-cos(a)); o=pm(x,c.a); }` },
  duotone: { name: 'Duotone', cat: 'Color', params: [['amount', 'Strength', 0, 1, 1], ['a', 'Dark hue', 0, 1, 0.72], ['b', 'Light hue', 0, 1, 0.12]],
    fs: `void main(){ vec4 c=T(v_uv); vec3 x=un(c); vec3 d=mix(hsv(u_p[1],0.85,0.35),hsv(u_p[2],0.55,1.0),luma(x)); o=pm(mix(x,d,u_p[0]),c.a); }` },
  invert: { name: 'Invert', cat: 'Color', params: [['amount', 'Amount', 0, 1, 1]], pulse: 0,
    fs: `void main(){ vec4 c=T(v_uv); vec3 x=un(c); o=pm(mix(x,1.0-x,u_p[0]),c.a); }` },
  lut: { name: 'Custom LUT', cat: 'Color', hidden: true, params: [['amount', 'Strength', 0, 1, 1]],
    fs: `uniform sampler2D u_lut; uniform float u_n;
    vec3 samp(vec3 c, float b){ return texture(u_lut, vec2((c.r*(u_n-1.0)+0.5)/u_n, (b*u_n + c.g*(u_n-1.0)+0.5)/(u_n*u_n))).rgb; }
    void main(){ vec4 c=T(v_uv); vec3 x=clamp(un(c),0.,1.); float b=x.b*(u_n-1.0); vec3 y=mix(samp(x,floor(b)),samp(x,min(floor(b)+1.0,u_n-1.0)),fract(b)); o=pm(mix(x,y,u_p[0]),c.a); }` },

  blur: { name: 'Blur', cat: 'Stylize', params: [['amount', 'Radius', 0, 60, 14]], pulse: 0, passes: 2,
    fs: `void main(){ vec2 d=u_pass<0.5?vec2(1.,0.):vec2(0.,1.); float r=u_p[0]*S; vec4 s=vec4(0.); float w=0.; for(int i=-12;i<=12;i++){ float k=exp(-float(i*i)/60.0); s+=T(v_uv+d*float(i)*r/12.0/u_res)*k; w+=k; } o=s/w; }` },
  zoomblur: { name: 'Zoom blur', cat: 'Stylize', params: [['amount', 'Amount', 0, 1, 0.4]], pulse: 0,
    fs: `void main(){ vec4 s=vec4(0.); for(int i=0;i<20;i++){ float k=1.0-u_p[0]*0.25*float(i)/20.0; s+=T((v_uv-0.5)*k+0.5); } o=s/20.0; }` },
  motion: { name: 'Motion blur', cat: 'Stylize', params: [['amount', 'Length', 0, 200, 60], ['angle', 'Angle', 0, 360, 0]], pulse: 0,
    fs: `void main(){ float a=radians(u_p[1]); vec2 d=vec2(cos(a),sin(a))*u_p[0]*S/u_res; vec4 s=vec4(0.); for(int i=0;i<24;i++) s+=T(v_uv+d*(float(i)/23.0-0.5)); o=s/24.0; }` },
  rgb: { name: 'RGB split', cat: 'Stylize', params: [['amount', 'Offset', 0, 60, 16], ['angle', 'Angle', 0, 360, 0]], pulse: 0,
    fs: `void main(){ float a=radians(u_p[1]); vec2 d=vec2(cos(a),sin(a))*u_p[0]*S/u_res; vec4 r=T(v_uv+d),g=T(v_uv),b=T(v_uv-d); o=vec4(r.r,g.g,b.b,max(g.a,max(r.a,b.a))); }` },
  glitch: { name: 'Glitch', cat: 'Stylize', params: [['amount', 'Amount', 0, 1, 0.5]], pulse: 0,
    fs: `void main(){ float t=floor(u_time*14.0); float row=floor(v_uv.y*mix(8.0,40.0,rnd(vec2(t,1.)))); float n=rnd(vec2(row,t)); float sh=n>1.0-u_p[0]*0.45?(rnd(vec2(t,row))-0.5)*0.25*u_p[0]:0.0; vec2 uv=v_uv+vec2(sh,0.); float d=0.012*u_p[0]*rnd(vec2(t,7.)); vec4 g=T(uv); o=vec4(T(uv+vec2(d,0.)).r,g.g,T(uv-vec2(d,0.)).b,g.a); if(rnd(vec2(row*3.0,t+5.0))>1.0-u_p[0]*0.05) o.rgb=o.gbr; }` },
  vhs: { name: 'VHS tape', cat: 'Stylize', params: [['amount', 'Amount', 0, 1, 0.7]],
    fs: `void main(){ float a=u_p[0]; vec2 uv=v_uv; uv.x+=(sin(uv.y*90.0+u_time*7.0)*0.0016+(rnd(vec2(floor(uv.y*240.0),floor(u_time*24.0)))-0.5)*0.004)*a; float band=smoothstep(0.04,0.0,abs(fract(uv.y*0.8-u_time*0.23)-0.5)); uv.x+=band*0.02*a; vec4 g=T(uv); vec3 x=un(g); x.r=mix(x.r,un(T(uv+vec2(0.006*a,0.))).r,a); x.b=mix(x.b,un(T(uv-vec2(0.006*a,0.))).b,a); x=mix(x,x*0.86+0.08,a); x*=1.0-a*0.18*step(0.5,fract(v_uv.y*u_res.y/(4.0*max(S,0.3)))); x+=(rnd(uv*u_res+u_time)-0.5)*0.14*a+band*0.12*a; o=pm(x,g.a); }` },
  grain: { name: 'Film grain', cat: 'Stylize', params: [['amount', 'Amount', 0, 1, 0.35]],
    fs: `void main(){ vec4 c=T(v_uv); vec3 x=un(c); float n=rnd(floor(v_uv*u_res/max(1.0,2.0*S))+fract(u_time)*91.0)-0.5; o=pm(x+n*u_p[0]*0.35,c.a); }` },
  vignette: { name: 'Vignette', cat: 'Stylize', params: [['amount', 'Amount', 0, 1, 0.55], ['soft', 'Softness', 0.05, 1, 0.55]], pulse: 0,
    fs: `void main(){ vec4 c=T(v_uv); float d=length((v_uv-0.5)*vec2(1.25)); float v=smoothstep(0.85-u_p[1]*0.6,0.95,d); o=vec4(c.rgb*(1.0-v*u_p[0]),c.a); }` },
  sharpen: { name: 'Sharpen', cat: 'Stylize', params: [['amount', 'Amount', 0, 3, 1]],
    fs: `void main(){ vec2 d=max(1.0,1.5*S)/u_res; vec4 c=T(v_uv); vec4 n=(T(v_uv+vec2(d.x,0))+T(v_uv-vec2(d.x,0))+T(v_uv+vec2(0,d.y))+T(v_uv-vec2(0,d.y)))*0.25; o=vec4(clamp(c.rgb+(c.rgb-n.rgb)*u_p[0],0.,c.a),c.a); }` },
  glow: { name: 'Glow', cat: 'Stylize', params: [['amount', 'Amount', 0, 2, 0.8], ['threshold', 'Threshold', 0, 1, 0.55]], pulse: 0,
    fs: `void main(){ vec4 c=T(v_uv); vec3 s=vec3(0.); float w=0.; for(int i=1;i<=40;i++){ float f=float(i); float r=sqrt(f/40.0)*46.0*S; vec2 uv=v_uv+vec2(cos(f*2.39996),sin(f*2.39996))*r/u_res; vec3 x=T(uv).rgb; float k=1.0-f/48.0; s+=x*smoothstep(u_p[1],u_p[1]+0.25,luma(x))*k; w+=k; } vec3 g=s/w*u_p[0]*1.8; o=vec4(min(vec3(1.0),1.0-(1.0-c.rgb)*(1.0-clamp(g,0.,1.))),max(c.a,min(1.0,luma(g)))); }` },
  pixelate: { name: 'Mosaic', cat: 'Stylize', params: [['amount', 'Block size', 1, 80, 24]], pulse: 0,
    fs: `void main(){ vec2 b=max(vec2(1.0),vec2(u_p[0]*S))/u_res; o=T((floor(v_uv/b)+0.5)*b); }` },
  posterize: { name: 'Posterize', cat: 'Stylize', params: [['levels', 'Levels', 2, 12, 5]],
    fs: `void main(){ vec4 c=T(v_uv); float n=floor(u_p[0]); o=pm(floor(un(c)*n)/(n-1.0),c.a); }` },
  edges: { name: 'Neon edges', cat: 'Stylize', params: [['amount', 'Strength', 0, 1, 1], ['hue', 'Hue', 0, 1, 0.52]], pulse: 0,
    fs: `float L(vec2 d){ return luma(T(v_uv+d*max(1.0,2.0*S)/u_res).rgb); } void main(){ vec4 c=T(v_uv); float gx=L(vec2(1,-1))+2.0*L(vec2(1,0))+L(vec2(1,1))-L(vec2(-1,-1))-2.0*L(vec2(-1,0))-L(vec2(-1,1)); float gy=L(vec2(-1,1))+2.0*L(vec2(0,1))+L(vec2(1,1))-L(vec2(-1,-1))-2.0*L(vec2(0,-1))-L(vec2(1,-1)); vec3 e=hsv(u_p[1],0.8,1.0)*clamp(length(vec2(gx,gy))*1.4,0.,1.); o=vec4(mix(c.rgb,e*c.a,u_p[0]),c.a); }` },
  mirror: { name: 'Mirror', cat: 'Stylize', params: [['mode', 'Axis', 0, 2, 0]], choices: { mode: ['Left to right', 'Top to bottom', 'Four way'] },
    fs: `void main(){ vec2 uv=v_uv; int m=int(u_p[0]+0.5); if(m!=1) uv.x=uv.x>0.5?1.0-uv.x:uv.x; if(m!=0) uv.y=uv.y>0.5?1.0-uv.y:uv.y; o=T(uv); }` },
  kaleido: { name: 'Kaleidoscope', cat: 'Stylize', params: [['seg', 'Segments', 3, 16, 6], ['spin', 'Spin', 0, 2, 0.3]],
    fs: `void main(){ vec2 d=(v_uv-0.5)*u_res; float r=length(d); float a=atan(d.y,d.x)+u_time*u_p[1]; float s=6.28318/floor(u_p[0]); a=abs(mod(a,s)-s*0.5); vec2 uv=vec2(cos(a),sin(a))*r/u_res+0.5; o=T(abs(mod(uv-1.0,2.0)-1.0)); }` },
  wave: { name: 'Wave', cat: 'Stylize', params: [['amount', 'Height', 0, 60, 18], ['freq', 'Waves', 1, 30, 8]], pulse: 0,
    fs: `void main(){ vec2 uv=v_uv; uv.x+=sin(uv.y*u_p[1]*6.28318+u_time*5.0)*u_p[0]*S/u_res.x; o=T(uv); }` },
  fisheye: { name: 'Fisheye', cat: 'Stylize', params: [['amount', 'Bulge', -1, 1, 0.5]], pulse: 0,
    fs: `void main(){ vec2 d=v_uv-0.5; float r2=dot(d,d)*2.0; vec2 uv=0.5+d*(1.0+u_p[0]*(r2-0.5)); o=(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)?vec4(0,0,0,1):T(uv); }` },

  shake: { name: 'Camera shake', cat: 'Motion', params: [['amount', 'Amount', 0, 1, 0.5], ['speed', 'Speed', 1, 30, 14]], pulse: 0,
    fs: `float n(float x){ float i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(rnd(vec2(i,3.)),rnd(vec2(i+1.0,3.)),f)-0.5; } void main(){ float t=u_time*u_p[1]; vec2 off=vec2(n(t),n(t+37.0))*u_p[0]*0.09; float r=n(t+91.0)*u_p[0]*0.05; vec2 d=(v_uv-0.5)*u_res; d=mat2(cos(r),sin(r),-sin(r),cos(r))*d; o=T(d/u_res/(1.0+u_p[0]*0.1)+0.5+off); }` },
  punch: { name: 'Zoom punch', cat: 'Motion', params: [['amount', 'Zoom', 0, 1, 0.45]], pulse: 0, beat: true,
    fs: `void main(){ o=T((v_uv-0.5)/(1.0+u_p[0]*0.3)+0.5); }` },
  flash: { name: 'Flash', cat: 'Motion', params: [['amount', 'Brightness', 0, 1, 0.7]], pulse: 0, beat: true, color: '#ffffff',
    fs: `void main(){ vec4 c=T(v_uv); o=vec4(mix(c.rgb,u_col*c.a,u_p[0]),c.a); }` },
  strobe: { name: 'Strobe', cat: 'Motion', params: [['amount', 'Amount', 0, 1, 1], ['rate', 'Per second', 1, 15, 8]], color: '#000000',
    fs: `void main(){ vec4 c=T(v_uv); float on=step(0.5,fract(u_time*u_p[1])); o=vec4(mix(c.rgb,u_col*c.a,u_p[0]*on),c.a); }` },
  leak: { name: 'Light leak', cat: 'Motion', params: [['amount', 'Amount', 0, 1, 0.7]], pulse: 0,
    fs: `void main(){ vec4 c=T(v_uv); float t=u_time*0.6; float a=smoothstep(0.75,0.0,length(v_uv-vec2(0.15+0.3*sin(t),0.2+0.2*cos(t*1.3)))); float b=smoothstep(0.8,0.0,length(v_uv-vec2(0.9+0.2*cos(t*0.8),0.75+0.25*sin(t*1.1)))); vec3 l=(vec3(1.0,0.45,0.1)*a+vec3(1.0,0.12,0.45)*b)*u_p[0]*c.a; o=vec4(1.0-(1.0-c.rgb)*(1.0-min(l,vec3(1.0))),c.a); }` },

  chroma: { name: 'Green screen', cat: 'Key & mask', params: [['similar', 'Similarity', 0, 1, 0.4], ['smooth', 'Softness', 0, 0.5, 0.1], ['spill', 'Spill fix', 0, 1, 0.5]], color: '#00d050',
    fs: `vec2 cc(vec3 c){ return vec2(-0.169*c.r-0.331*c.g+0.5*c.b, 0.5*c.r-0.419*c.g-0.081*c.b); } void main(){ vec4 c=T(v_uv); vec3 x=un(c); float d=distance(cc(x),cc(u_col)); float a=smoothstep(u_p[0]*0.45,u_p[0]*0.45+u_p[1]+0.001,d); float sp=(1.0-smoothstep(u_p[0]*0.45,u_p[0]*0.45+0.25,d))*u_p[2]; x=mix(x,vec3(luma(x)),sp); o=pm(x,c.a*a); }` },
  mask: { name: 'Shape mask', cat: 'Key & mask', params: [['shape', 'Shape', 0, 1, 1], ['w', 'Width', 0.05, 1.5, 0.7], ['h', 'Height', 0.05, 1.5, 0.5], ['x', 'Center X', 0, 1, 0.5], ['y', 'Center Y', 0, 1, 0.5], ['feather', 'Feather', 0, 0.5, 0.03], ['invert', 'Invert', 0, 1, 0]], choices: { shape: ['Rectangle', 'Ellipse'], invert: ['Off', 'On'] },
    fs: `void main(){ vec4 c=T(v_uv); vec2 d=(v_uv-vec2(u_p[3],u_p[4]))/(vec2(u_p[1],u_p[2])*0.5); float r=u_p[0]<0.5?max(abs(d.x),abs(d.y)):length(d); float a=1.0-smoothstep(1.0-u_p[5]*2.0,1.0+u_p[5]*2.0+0.004,r); if(u_p[6]>0.5) a=1.0-a; o=c*a; }` },
  crop: { name: 'Crop', cat: 'Key & mask', params: [['l', 'Left', 0, 0.9, 0], ['r', 'Right', 0, 0.9, 0], ['t', 'Top', 0, 0.9, 0.1], ['b', 'Bottom', 0, 0.9, 0.1]],
    fs: `void main(){ float a=step(u_p[0],v_uv.x)*step(v_uv.x,1.0-u_p[1])*step(u_p[2],v_uv.y)*step(v_uv.y,1.0-u_p[3]); o=T(v_uv)*a; }` },
  bars: { name: 'Cinema bars', cat: 'Key & mask', params: [['amount', 'Bar size', 0, 0.45, 0.12]], pulse: 0,
    fs: `void main(){ vec4 c=T(v_uv); float a=step(u_p[0],v_uv.y)*step(v_uv.y,1.0-u_p[0]); o=mix(vec4(0,0,0,1),c,a); }` }
};
function makeFx(type) {
  const d = FX[type];
  const f = { id: uid('f'), type, on: true, p: Object.fromEntries(d.params.map((p) => [p[0], p[4]])) };
  if (d.color) f.color = d.color;
  if (d.beat) f.beat = true;
  return f;
}

const TRANSITIONS = { dissolve: 'Dissolve', dipBlack: 'Dip to black', dipWhite: 'Dip to white', flash: 'Flash', whipLeft: 'Whip left', whipRight: 'Whip right', zoomIn: 'Zoom in', zoomOut: 'Zoom out', spin: 'Spin', glitch: 'Glitch', rgb: 'RGB smear', blur: 'Blur', pixel: 'Mosaic', pushLeft: 'Push left', pushUp: 'Push up', wipe: 'Wipe', iris: 'Circle', luma: 'Luma fade' };
const TRANS_ID = Object.keys(TRANSITIONS);
const TRANS_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_a, u_b; uniform float u_pr, u_time; uniform int u_type; uniform vec2 u_res;
float rnd(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec2 mir(vec2 u){ return abs(mod(u-1.0,2.0)-1.0); }
vec4 A(vec2 u){ return texture(u_a,u); } vec4 B(vec2 u){ return texture(u_b,u); }
vec2 Z(vec2 u,float z){ return (u-0.5)/z+0.5; }
vec2 R(vec2 u,float a){ vec2 d=(u-0.5)*u_res; d=mat2(cos(a),sin(a),-sin(a),cos(a))*d; return d/u_res+0.5; }
vec4 P(vec2 u){ return u_pr<0.5?A(mir(u)):B(mir(u)); }
void main(){
 float p=u_pr; vec2 uv=v_uv; float e=p<0.5?4.0*p*p*p:1.0-pow(-2.0*p+2.0,3.0)/2.0; float hump=sin(3.14159*p);
 int t=u_type;
 if(t==0) o=mix(A(uv),B(uv),p);
 else if(t==1) o=p<0.5?mix(A(uv),vec4(0,0,0,1),p*2.0):mix(vec4(0,0,0,1),B(uv),p*2.0-1.0);
 else if(t==2) o=p<0.5?mix(A(uv),vec4(1),p*2.0):mix(vec4(1),B(uv),p*2.0-1.0);
 else if(t==3){ o=P(Z(uv,1.0+hump*0.12)); float f=pow(1.0-abs(p-0.5)*2.0,2.0); o=vec4(min(o.rgb+f*1.1,vec3(1)),max(o.a,f)); }
 else if(t==4||t==5){ float dir=t==4?1.0:-1.0; vec4 s=vec4(0); for(int i=0;i<24;i++){ float q=clamp(e+(float(i)/23.0-0.5)*hump*0.22,0.0,1.0); float x=uv.x+q*dir; vec2 w=vec2(fract(x),uv.y); bool inA = dir>0.0? x<1.0 : x>0.0; s+=inA?A(w):B(w); } o=s/24.0; }
 else if(t==6||t==7){ float zin=t==6?1.0:-1.0; float z=p<0.5?pow(2.6,zin*e*2.0):pow(2.6,-zin*(1.0-e)*2.0); vec4 s=vec4(0); for(int i=0;i<16;i++){ float k=1.0+(float(i)/15.0)*hump*0.18; s+=P(Z(uv,z*k)); } o=s/16.0; }
 else if(t==8){ float a=p<0.5?e*3.14159:(e-1.0)*3.14159; vec4 s=vec4(0); for(int i=0;i<16;i++){ s+=P(R(Z(uv,1.0+hump*0.3),a+(float(i)/15.0-0.5)*hump*0.5)); } o=s/16.0; }
 else if(t==9){ float tt=floor(u_time*24.0); float row=floor(uv.y*18.0); float n=rnd(vec2(row,tt)); vec2 u=uv+vec2((n-0.5)*hump*0.35*step(0.4,rnd(vec2(tt,row))),0.0); bool b=rnd(vec2(floor(uv.y*9.0),floor(uv.x*4.0)+tt))<p; float d=0.02*hump; vec2 c=mir(u); vec4 g=b?B(c):A(c); o=vec4(b?B(mir(u+vec2(d,0))).r:A(mir(u+vec2(d,0))).r, g.g, b?B(mir(u-vec2(d,0))).b:A(mir(u-vec2(d,0))).b, g.a); }
 else if(t==10){ vec2 d=vec2(hump*0.09,0); o=vec4(mix(A(mir(uv+d*p)).r,B(mir(uv+d*(1.0-p))).r,smoothstep(0.2,0.6,p)), mix(A(uv).g,B(uv).g,smoothstep(0.3,0.7,p)), mix(A(mir(uv-d*p)).b,B(mir(uv-d*(1.0-p))).b,smoothstep(0.4,0.8,p)), mix(A(uv).a,B(uv).a,p)); }
 else if(t==11){ vec4 s=vec4(0); float r=hump*0.06*min(u_res.x,u_res.y); for(int i=0;i<32;i++){ float f=float(i); vec2 u=mir(uv+vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+0.5)/32.0)*r/u_res); s+=mix(A(u),B(u),smoothstep(0.3,0.7,p)); } o=s/32.0; }
 else if(t==12){ vec2 b=vec2(1.0+hump*hump*90.0*min(u_res.x,u_res.y)/1080.0)/u_res; o=P((floor(uv/b)+0.5)*b); }
 else if(t==13) o=uv.x+e<1.0?A(uv+vec2(e,0)):B(uv+vec2(e-1.0,0));
 else if(t==14) o=uv.y+e<1.0?A(uv+vec2(0,e)):B(uv+vec2(0,e-1.0));
 else if(t==15) o=mix(A(uv),B(uv),smoothstep(-0.02,0.02,e*1.04-0.02-uv.x));
 else if(t==16){ float r=length((uv-0.5)*u_res)/length(u_res*0.5); o=mix(A(uv),B(uv),smoothstep(-0.02,0.02,e*1.04-0.02-r)); }
 else if(t==17){ float l=dot(A(uv).rgb,vec3(0.33)); o=mix(A(uv),B(uv),smoothstep(l-0.15,l+0.15,p*1.3-0.15)); }
 else if(t==18) o=uv.x+e>1.0?B(uv+vec2(e-1.0,0)):A(uv);
 else if(t==19) o=uv.x<e?B(uv+vec2(1.0-e,0)):A(uv);
 else if(t==20) o=uv.y+e>1.0?B(uv+vec2(0,e-1.0)):A(uv);
 else if(t==21) o=uv.y<e?B(uv+vec2(0,1.0-e)):A(uv);
 else if(t==22) o=uv.x<e?B(uv+vec2(1.0-e,0)):A(uv-vec2(e,0));
 else if(t==23) o=uv.y<e?B(uv+vec2(0,1.0-e)):A(uv-vec2(0,e));
 else if(t>=24&&t<=33){ float k; vec2 d=(uv-0.5)*u_res; float m=min(u_res.x,u_res.y); float soft=0.012;
   if(t==24) k=1.0-uv.x; else if(t==25) k=1.0-uv.y; else if(t==26) k=uv.y; else if(t==27) k=(uv.x+1.0-uv.y)*0.5;
   else if(t==28) k=fract(atan(d.x,d.y)/6.28318+1.0); else if(t==29) k=fract(uv.y*9.0);
   else if(t==30){ vec2 g=floor(uv*vec2(8.0,8.0*u_res.y/u_res.x)); vec2 f=fract(uv*vec2(8.0,8.0*u_res.y/u_res.x)); k=mod(g.x+g.y,2.0)*0.5+f.x*0.5; }
   else if(t==31) k=rnd(floor(uv*vec2(24.0,24.0*u_res.y/u_res.x)));
   else if(t==32) k=abs(uv.x-0.5)*2.0; else k=1.0-abs(uv.x-0.5)*2.0;
   o=mix(A(uv),B(uv),smoothstep(k-soft,k+soft,e*(1.0+soft*2.0)-soft)); }
 else if(t==34){ float n=rnd(floor(uv*14.0))*0.3+rnd(floor(uv*40.0))*0.12; float k=uv.x*0.45+(1.0-uv.y)*0.2+n; float q=p*1.6-0.3; o=k<q?B(uv):A(uv); float edge=exp(-pow((k-q)*7.0,2.0))*hump; o.rgb=min(o.rgb+vec3(1.6,0.7,0.15)*edge,vec3(1)); }
 else if(t==35){ o=P(uv); float a=smoothstep(0.9,0.0,length(uv-vec2(p*1.6-0.3,0.55))); float b=smoothstep(0.7,0.0,length(uv-vec2(1.3-p*1.6,0.3))); vec3 l=(vec3(1.0,0.55,0.15)*a+vec3(1.0,0.2,0.5)*b)*pow(hump,0.6)*1.3; o.rgb=1.0-(1.0-o.rgb)*(1.0-min(l,vec3(1))); }
 else if(t==36){ vec2 d=uv-0.5; float r=length(d); vec2 u=uv+(r>0.001?d/r:vec2(0))*sin(r*40.0-p*24.0)*0.035*hump; o=mix(A(mir(u)),B(mir(u)),smoothstep(0.25,0.75,p)); }
 else if(t==37){ vec2 d=(uv-0.5)*u_res; float r=length(d)/length(u_res*0.5); float a=hump*hump*6.0*max(0.0,1.0-r); d=mat2(cos(a),sin(a),-sin(a),cos(a))*d; vec2 u=mir(d/u_res+0.5); o=mix(A(u),B(u),smoothstep(0.35,0.65,p)); }
 else if(t==38){ vec4 s=vec4(0); for(int i=0;i<20;i++){ float f=float(i)/19.0; vec2 u=mir((uv-0.5)*(1.0-hump*0.55*f)+0.5); s+=mix(A(u),B(u),smoothstep(0.3,0.7,p)); } o=s/20.0; }
 else if(t>=39&&t<=41){ vec2 q=(uv-0.5)*u_res/min(u_res.x,u_res.y); float sz=max(e*2.4,0.001); q/=sz; float d;
   if(t==39){ q.y+=0.12; float x=abs(q.x*1.1); d=length(vec2(x,q.y*1.1-sqrt(x)*0.6))-0.55; }
   else if(t==40){ float a=atan(q.x,q.y), r=length(q); float m=abs(mod(a+0.6283,1.2566)-0.6283); d=r*(cos(m)+sin(m)*1.3)-0.62; }
   else d=abs(q.x)+abs(q.y)-0.75;
   o=mix(A(uv),B(uv),p>0.995?1.0:smoothstep(0.012,-0.012,d*sz)); }
 else if(t==42){ float row=floor(uv.y*7.0); float d=mod(row,2.0)*2.0-1.0; float off=clamp(e*1.35-rnd(vec2(row,3.))*0.35,0.0,1.0); float x=uv.x+d*off; o=(x<0.0||x>1.0)?B(vec2(fract(x),uv.y)):A(vec2(x,uv.y)); }
 else if(t==43){ float w=abs(cos(p*3.14159)); float x=(uv.x-0.5)/max(w,0.001)+0.5; float y=(uv.y-0.5)/(1.0-hump*0.12*(uv.x-0.5)*(p<0.5?1.0:-1.0))+0.5; o=(x<0.0||x>1.0||y<0.0||y>1.0)?vec4(0,0,0,1):(p<0.5?A(vec2(x,y)):B(vec2(x,y))); o.rgb*=0.55+0.45*w; }
 else if(t==44){ float edge=1.0-e; o=vec4(0,0,0,1);
   if(uv.x<edge){ float x=uv.x/max(edge,0.001); float y=(uv.y-0.5)*(1.0+(1.0-x)*e*0.35)+0.5; if(y>=0.0&&y<=1.0) o=A(vec2(x,y))*vec4(vec3(1.0-e*0.5),1); }
   else { float x=(uv.x-edge)/max(e,0.001); float y=(uv.y-0.5)*(1.0+x*(1.0-e)*0.35)+0.5; if(y>=0.0&&y<=1.0) o=B(vec2(x,y))*vec4(vec3(0.5+e*0.5),1); } }
 else if(t==45){ vec2 d=uv-0.5; float r2=dot(d,d); vec2 ua=mir(0.5+d*(1.0-e*1.6*r2))  , ub=mir(0.5+d*(1.0-(1.0-e)*1.6*r2)); ua=mir(0.5+(ua-0.5)/(1.0+e*1.5)); ub=mir(0.5+(ub-0.5)/(1.0+(1.0-e)*1.5)); o=mix(A(ua),B(ub),smoothstep(0.3,0.7,p)); }
 else if(t==46){ vec3 h=clamp(abs(fract(p*1.5+vec3(0.0,0.67,0.33))*6.0-3.0)-1.0,0.0,1.0); o=p<0.5?mix(A(uv),vec4(h,1),p*2.0):mix(vec4(h,1),B(uv),p*2.0-1.0); }
 else { float n=floor(p*9.0); o=mod(n,2.0)<0.5?(p<0.66?A(uv):B(uv)):(p<0.33?vec4(1):B(uv)); if(p>0.95) o=B(uv); }
}`;
/* Draws one layer flat, turned or in perspective. u_inv takes a screen pixel back to a place on the
   layer; several of them, a moment apart, make motion blur. Shrunk pictures are read at several
   points per pixel, so small overlays of 4K footage stay clean. */
/* what fills the space past the sides of a photo or video that has been moved, turned or shrunk */
const EDGES = ['', 'mirror', 'repeat'];
/* One picture put in its place. The program is built with only the parts a layer needs, because the
   plain case (a video filling the frame) runs for every pixel of every frame:
   P perspective, M a mask, B motion blur, E mirrored or repeated edges, S samples across one pixel (0 = work it out). */
const LAYER_FS = (P, M, B, E, S) => `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex, u_mask; uniform vec2 u_res, u_tsize, u_wide; uniform mat3 u_inv[16]; uniform vec3 u_fw[16];
uniform float u_opacity, u_flip, u_edge; uniform int u_n;
vec4 pick(vec2 u){
 ${E ? 'u=u_edge>1.5?fract(u):abs(mod(u-1.0,2.0)-1.0);' : 'u=clamp(u,0.,1.);'}
 ${M ? 'float k=textureLod(u_mask,u,0.0).a;' : ''}
 if(u_flip>0.5) u.x=1.0-u.x;
 return textureLod(u_tex,u,0.0)${M ? '*k' : ''};
}
vec4 one(int i){
 ${P ? `vec3 q=u_inv[i]*vec3(v_uv*u_res,1.0); vec2 uv=q.xy/q.z; vec2 dx=dFdx(uv), dy=dFdy(uv), w=max(abs(dx)+abs(dy),vec2(1e-7));
 if(dot(u_fw[i],vec3(uv,1.0))<=0.02) return vec4(0.);` : 'vec2 uv=(u_inv[i]*vec3(v_uv*u_res,1.0)).xy, dx=u_inv[i][0].xy, dy=u_inv[i][1].xy, w=max(abs(dx)+abs(dy),vec2(1e-7));'}
 ${E ? 'float a=1.0;' : 'vec2 e=min(uv,1.0-uv)/w; float a=clamp(min(e.x,e.y)+0.5,0.,1.); if(a<=0.0) return vec4(0.);'}
 ${S === 1 ? 'return pick(uv)*a;' : `${S ? `const int n=${S};` : 'float fp=max(length(dx*u_tsize),length(dy*u_tsize)); int n=int(clamp(ceil(fp*0.55),1.0,4.0));'}
 vec4 s=vec4(0.); for(int y=0;y<n;y++) for(int x=0;x<n;x++) s+=pick(uv+dx*((float(x)+0.5)/float(n)-0.5)+dy*((float(y)+0.5)/float(n)-0.5));
 return s/float(n*n)*a;`}
}
void main(){ ${B ? 'vec4 s=vec4(0.); for(int i=0;i<u_n;i++) s+=one(i); o=s/float(max(u_n,1))*u_opacity;' : 'o=one(0)*u_opacity;'} }`;
/* one layer shown only where another one is */
const MATTE_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o; uniform sampler2D u_tex, u_matte; uniform int u_mode;
void main(){ vec4 m=texture(u_matte,v_uv); float k=u_mode<2?m.a:dot(m.rgb,vec3(0.2126,0.7152,0.0722)); if(u_mode==1||u_mode==3) k=1.0-k; o=texture(u_tex,v_uv)*k; }`;
const MATTES = [['alpha', 'Inside it'], ['alphaInv', 'Outside it'], ['luma', 'By its brightness'], ['lumaInv', 'By its darkness']];
const BLENDS = ['normal', 'darken', 'multiply', 'color burn', 'linear burn', 'lighten', 'screen', 'color dodge', 'add', 'overlay', 'soft light', 'hard light', 'vivid light', 'linear light', 'pin light', 'hard mix', 'difference', 'exclusion', 'subtract', 'divide', 'hue', 'saturation', 'color', 'luminosity'];
const COMP_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_base, u_layer; uniform int u_mode; uniform float u_opacity;
float L(vec3 c){ return dot(c,vec3(0.3,0.59,0.11)); }
vec3 clip3(vec3 c){ float l=L(c), n=min(c.r,min(c.g,c.b)), x=max(c.r,max(c.g,c.b)); if(n<0.0) c=l+(c-l)*l/max(l-n,1e-5); if(x>1.0) c=l+(c-l)*(1.0-l)/max(x-l,1e-5); return c; }
vec3 setL(vec3 c,float l){ return clip3(c+(l-L(c))); }
float sat(vec3 c){ return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); }
vec3 setS(vec3 c,float s){ float n=min(c.r,min(c.g,c.b)), x=max(c.r,max(c.g,c.b)); return x>n?(c-n)*s/(x-n):vec3(0.); }
vec3 burn(vec3 b,vec3 s){ return 1.0-min((1.0-b)/max(s,1e-4),1.0); }
vec3 dodge(vec3 b,vec3 s){ return min(b/max(1.0-s,1e-4),1.0); }
vec3 hard(vec3 b,vec3 s){ return mix(2.0*b*s,1.0-2.0*(1.0-b)*(1.0-s),step(0.5,s)); }
void main(){
 vec4 b=texture(u_base,v_uv), l=texture(u_layer,v_uv)*u_opacity;
 vec3 s=l.a>0.0001?l.rgb/l.a:vec3(0.), c=b.rgb, r=s;
 if(u_mode==1) r=min(c,s);
 else if(u_mode==2) r=c*s;
 else if(u_mode==3) r=burn(c,s);
 else if(u_mode==4) r=max(c+s-1.0,0.0);
 else if(u_mode==5) r=max(c,s);
 else if(u_mode==6) r=1.0-(1.0-c)*(1.0-s);
 else if(u_mode==7) r=dodge(c,s);
 else if(u_mode==8) r=min(c+s,1.0);
 else if(u_mode==9) r=hard(s,c);
 else if(u_mode==10) r=(1.0-2.0*s)*c*c+2.0*s*c;
 else if(u_mode==11) r=hard(c,s);
 else if(u_mode==12) r=mix(burn(c,2.0*s),dodge(c,2.0*s-1.0),step(0.5,s));
 else if(u_mode==13) r=clamp(c+2.0*s-1.0,0.,1.);
 else if(u_mode==14) r=mix(min(c,2.0*s),max(c,2.0*s-1.0),step(0.5,s));
 else if(u_mode==15) r=step(1.0,c+s);
 else if(u_mode==16) r=abs(c-s);
 else if(u_mode==17) r=c+s-2.0*c*s;
 else if(u_mode==18) r=max(c-s,0.0);
 else if(u_mode==19) r=min(c/max(s,1e-4),1.0);
 else if(u_mode==20) r=setL(setS(s,sat(c)),L(c));
 else if(u_mode==21) r=setL(setS(c,sat(s)),L(c));
 else if(u_mode==22) r=setL(s,L(c));
 else if(u_mode==23) r=setL(c,L(s));
 o=vec4(mix(c,r,l.a),1.0);
}`;
const COPY_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o; uniform sampler2D u_tex; uniform float u_flip, u_opacity;
void main(){ o=texture(u_tex, u_flip>0.5?vec2(v_uv.x,1.0-v_uv.y):v_uv)*u_opacity; }`;

const LUTS = new Map(); // id -> {n, data}
const hexRgb = (h6) => [1, 3, 5].map((i) => parseInt(h6.slice(i, i + 2), 16) / 255);

/* how strongly a beat-synced effect fires at time t: 1 on the beat, fading fast */
function beatEnv(t) {
  let last = null;
  for (const m of P.markers) if (m.t <= t + 0.012 && (last === null || m.t > last)) last = m.t;
  if (!P.markers.length) last = Math.floor((t + 0.012) * 2) / 2;
  return last === null ? 0 : Math.exp(-Math.max(0, t - last) * 8);
}

class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: true });
    if (!gl) throw new Error('This browser does not support WebGL 2');
    this.gl = gl; this.canvas = canvas; this.progs = new Map(); this.texs = new Map(); this.fbos = new Map(); this.texts = new Map(); this.sheets = new Map(); this.echoes = new Map(); this.w = 0; this.h = 0;
    this.setup();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.progs.clear(); this.texs.clear(); this.fbos.clear(); this.sheets.clear(); this.texts.clear(); this.w = 0; this.setup(); if (this === Player.r) Player.reinit(); });
  }
  /* state the graphics context forgets when iOS takes it away */
  setup() {
    const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  size(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = this.canvas.width = w; this.h = this.canvas.height = h;
    for (const f of this.fbos.values()) { this.gl.deleteTexture(f.tex); this.gl.deleteFramebuffer(f.fb); }
    this.fbos.clear();
  }
  prog(name, fs) {
    let p = this.progs.get(name);
    if (p) return p;
    const gl = this.gl;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(name + ': ' + gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr);
    const locs = new Map();
    p = { pr, loc: (n) => { if (!locs.has(n)) locs.set(n, gl.getUniformLocation(pr, n)); return locs.get(n); } };
    this.progs.set(name, p); return p;
  }
  newTex() {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  fbo(name) {
    let f = this.fbos.get(name);
    if (f) return f;
    const gl = this.gl, tex = this.newTex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.w, this.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    f = { fb, tex }; this.fbos.set(name, f); return f;
  }
  clear(name, a) {
    const gl = this.gl, f = this.fbo(name);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(0, 0, 0, a); gl.clear(gl.COLOR_BUFFER_BIT); return f;
  }
  /* uniforms: number -> float, array -> vec2/3, {i} int, {arr} float[], {tex} sampler */
  draw(p, target, uniforms, over) {
    const gl = this.gl;
    if (over) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    gl.useProgram(p.pr);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
    gl.viewport(0, 0, this.w, this.h);
    let unit = 0;
    for (const [k, v] of Object.entries(uniforms)) {
      const l = p.loc(k);
      if (l === null) continue;
      if (typeof v === 'number') gl.uniform1f(l, v);
      else if (Array.isArray(v)) (v.length === 2 ? gl.uniform2fv(l, v) : gl.uniform3fv(l, v));
      else if (v.i !== undefined) gl.uniform1i(l, v.i);
      else if (v.arr) gl.uniform1fv(l, v.arr);
      else if (v.m3) gl.uniformMatrix3fv(l, false, v.m3);
      else if (v.v3) gl.uniform3fv(l, v.v3);
      else { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex); gl.uniform1i(l, unit); unit++; }
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (over) gl.disable(gl.BLEND);
    return target;
  }
  upload(key, el, always, stamp) {
    const gl = this.gl;
    let t = this.texs.get(key);
    if (!t) { t = { tex: this.newTex(), ready: false }; this.texs.set(key, t); }
    else if (!always) return t;
    if (el && !(stamp && t.ready && t.stamp === stamp)) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el); t.ready = true; t.stamp = stamp; } catch (e) { /* frame not decodable yet */ }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    }
    return t;
  }
  /* something drawn with a pen on a sheet (shapes, masks) and kept until it changes */
  sheet(key, sig, w, h, paint) {
    let e = this.sheets.get(key);
    if (!e) { e = { canvas: document.createElement('canvas'), sig: null }; this.sheets.set(key, e); }
    const fresh = sig !== e.sig;
    if (fresh) {
      if (e.canvas.width !== w || e.canvas.height !== h) { e.canvas.width = w; e.canvas.height = h; } else e.canvas.getContext('2d').clearRect(0, 0, w, h);
      const g = e.canvas.getContext('2d'); g.save(); paint(g); g.restore(); e.sig = sig;
    }
    return this.upload('sheet:' + key, e.canvas, fresh).tex;
  }
  forget(id) {
    for (const k of ['shape:', 'mask:']) { this.sheets.delete(k + id); const x = this.texs.get('sheet:' + k + id); if (x) { this.gl.deleteTexture(x.tex); this.texs.delete('sheet:' + k + id); } }
    this.texts.delete(id); const x = this.texs.get('text:' + id); if (x) { this.gl.deleteTexture(x.tex); this.texs.delete('text:' + id); }
  }
  /* screen-to-layer matrices at this moment, and around it when the layer has motion blur */
  places(clip, t, size) {
    const [W, H] = ASPECTS[P.aspect], kx = this.w / W, ky = this.h / H, sz = [size[0] / kx, size[1] / ky];
    const at = (q) => { const m = Space.project(clip, q, sz); return [m[0] * kx, m[1] * kx, m[2] * kx, m[3] * ky, m[4] * ky, m[5] * ky, m[6], m[7], m[8]]; };
    let list = [at(t)];
    if (clip.mb > 0) {
      const half = clip.mb / P.fps / 2, a = at(t - half), b = at(t + half);
      let far = 0;
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) { const p = M3.at(a, u, v), q = M3.at(b, u, v), d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (Number.isFinite(d)) far = Math.max(far, d); }
      if (far > 1.2) { const n = Math.min(16, Math.max(4, Math.ceil(far / 5) + 2)); list = Array.from({ length: n }, (_, i) => at(t + (i / (n - 1) - 0.5) * 2 * half)); }
    }
    const inv = [], fw = [];
    for (const m of list) { const q = M3.inv(m); if (!q) continue; inv.push(q[0], q[3], q[6], q[1], q[4], q[7], q[2], q[5], q[8]); fw.push(m[6], m[7], m[8]); }
    return { n: fw.length / 3, inv: new Float32Array(inv), fw: new Float32Array(fw) };
  }
  lutTex(id) {
    const key = 'lut:' + id;
    let t = this.texs.get(key);
    if (t) return t;
    const l = LUTS.get(id);
    if (!l) return null;
    const gl = this.gl; t = { tex: this.newTex(), n: l.n, ready: true };
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, l.n, l.n * l.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, l.data);
    this.texs.set(key, t); return t;
  }
  curveTex(f) {
    const key = 'curve:' + f.id, sig = JSON.stringify(f.curves || {}), gl = this.gl;
    let c = this.texs.get(key);
    if (!c) { c = { tex: this.newTex(), ready: true, sig: null }; this.texs.set(key, c); }
    if (c.sig !== sig) { c.sig = sig; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, curvePixels(f.curves)); }
    return c;
  }
  applyFx(input, clip, lt, t, slot) {
    let cur = input, flip = 0;
    for (const f of clip.fx) {
      if (!f.on || (this.bypass && GRADE_TYPES.includes(f.type))) continue;
      const def = FX[f.type];
      if (!def) continue;
      const vals = def.params.map((p) => liveAt(clip, `fx.${f.id}.${p[0]}`, lt));
      if (f.beat && def.pulse !== undefined) vals[def.pulse] *= beatEnv(t);
      const prog = this.prog('fx:' + f.type, HEAD + def.fs);
      for (let pass = 0; pass < (def.passes || 1); pass++) {
        const arr = new Float32Array(24); arr.set(vals.slice(0, 24));
        if (f.type === 'look') { const g = LOOK_LIST[Math.round(vals[1])]; if (g && g.p) arr.set(g.p, 2); }
        const uni = { u_tex: { tex: cur.tex }, u_res: [this.w, this.h], u_time: t, u_pass: pass, 'u_p[0]': { arr }, u_col: hexRgb(f.color || '#ffffff') };
        if (f.type === 'curves') uni.u_curve = { tex: this.curveTex(f).tex };
        if (f.type === 'lut') { const l = this.lutTex(f.lut); if (!l) continue; uni.u_lut = { tex: l.tex }; uni.u_n = l.n; }
        /* trails: this effect also sees its own last picture */
        let keep = null;
        if (def.feedback) {
          const key = `echo:${clip.id}:${f.id}`, last = this.echoes.get(key), gap = last === undefined ? 1 : t - last, had = this.fbos.has(key);
          for (const [k, q] of this.echoes) if (k !== key && Math.abs(q - t) > 1) { const o = this.fbos.get(k); if (o) { this.gl.deleteTexture(o.tex); this.gl.deleteFramebuffer(o.fb); this.fbos.delete(k); } this.echoes.delete(k); }
          keep = this.fbo(key); if (!had || gap < -1e-4 || gap > 0.3) this.clear(key, 0);
          this.echoes.set(key, t); uni.u_prev = { tex: keep.tex }; uni.u_dt = clamp(gap, 0, 0.3);
        }
        const target = this.fbo(slot + (flip ^= 1));
        this.draw(prog, target, uni);
        if (keep) this.draw(this.prog('copy', COPY_FS), keep, { u_tex: { tex: target.tex }, u_flip: 0, u_opacity: 1 });
        cur = target;
      }
    }
    return cur;
  }
  /* onto: a sheet to draw straight on top of, for a layer that needs nothing done to it afterwards */
  clipLayer(clip, t, getSource, slot, deep = 0, onto = null) {
    if (clip.hold) t = clip.start + heldTime(clip, t - clip.start);
    const W = this.w, H = this.h, lt = t - clip.start;
    const base = onto || this.clear(slot, 0);
    const an = animState(clip, lt);
    let tex = null, size = null, dots = null;
    if (clip.type === 'text') {
      let entry = this.texts.get(clip.id);
      if (!entry) { entry = { canvas: document.createElement('canvas'), sig: '' }; this.texts.set(clip.id, entry); }
      const os = sharpness(clip, W, H), sig = textSignature(clip, lt, W, H) + os;
      const fresh = sig !== entry.sig;
      if (fresh) { renderText(entry.canvas, clip, lt, W, H, os); entry.sig = sig; }
      const u = this.upload('text:' + clip.id, entry.canvas, fresh);
      tex = u.tex; size = [W, H]; dots = [W * os, H * os];
    } else if (clip.type === 'shape') {
      const os = sharpness(clip, W, H), S = shapeNow(clip, lt);
      tex = this.sheet('shape:' + clip.id, JSON.stringify(S) + W + 'x' + H + '@' + os, Math.round(W * os), Math.round(H * os), (g) => { g.scale(os, os); drawShape(g, S, W, H); });
      size = [W, H]; dots = [W * os, H * os];
    } else if (clip.type === 'media') {
      const s = getSource(clip);
      if (s) {
        const u = this.upload(s.key, s.el, s.dynamic, s.stamp);
        if (u.ready && s.w) {
          const k = (clip.fit === 'contain' ? Math.min : Math.max)(W / s.w, H / s.h);
          tex = u.tex; size = [s.w * k, s.h * k]; dots = [s.w, s.h];
        }
      }
    }
    if (!tex) return base;
    const at = this.places(clip, t, size), masks = (clip.masks || []).filter((m) => m.on !== false), solid = clamp(liveAt(clip, 'opacity', lt) * an.o, 0, 1);
    if (!at.n || !solid) return base;
    let mask = null;
    if (masks.length) {
      const now = masksNow(clip, lt), k = Math.min(1, 2048 / Math.max(size[0], size[1])), mw = Math.max(2, Math.round(size[0] * k)), mh = Math.max(2, Math.round(size[1] * k));
      mask = this.sheet('mask:' + clip.id, JSON.stringify(now) + mw + 'x' + mh, mw, mh, (g) => drawMasks(g, now, mw, mh));
    }
    const edge = clip.type === 'media' ? EDGES.indexOf(clip.edge || '') : 0;
    /* flat to the viewer: how many of the picture's own dots fall in one of ours is the same everywhere */
    const v = at.inv, flat = at.n === 1 && Math.abs(v[2]) < 1e-9 && Math.abs(v[5]) < 1e-9 && Math.abs(v[8] - 1) < 1e-6;
    const dense = flat ? clamp(Math.ceil(Math.max(Math.hypot(v[0] * dots[0], v[1] * dots[1]), Math.hypot(v[3] * dots[0], v[4] * dots[1])) * 0.55), 1, 4) : 0;
    const flags = [flat ? 0 : 1, mask ? 1 : 0, at.n > 1 ? 1 : 0, edge > 0 ? 1 : 0, dense];
    let layer = this.draw(this.prog('layer' + flags.join(''), LAYER_FS(...flags)), base, {
      u_tex: { tex }, ...(mask ? { u_mask: { tex: mask } } : {}), u_res: [W, H], u_tsize: dots, 'u_inv[0]': { m3: at.inv }, ...(flat ? {} : { 'u_fw[0]': { v3: at.fw } }), u_n: { i: at.n }, u_opacity: solid, u_flip: clip.flip ? 1 : 0, u_edge: edge
    }, !!onto);
    if (onto) return layer;
    layer = this.applyFx(layer, clip, lt, t, slot + '_fx');
    const by = clip.matte && deep < 2 && Space.part(clip.matte.id, t);
    if (by && by !== clip) {
      const on = t >= by.start - 1e-4 && t < clipEnd(by) + 1e-4, m = on ? this.clipLayer(by, t, getSource, slot + '_m', deep + 1) : this.clear(slot + '_m', 0);
      layer = this.draw(this.prog('matte', MATTE_FS), this.fbo(slot + '_cut'), { u_tex: { tex: layer.tex }, u_matte: { tex: m.tex }, u_mode: { i: Math.max(0, MATTES.findIndex((x) => x[0] === clip.matte.how)) } });
    }
    return layer;
  }
  render(t, getSource) {
    if (this.lost || !this.w) return;
    let flip = 0, base = this.clear('comp0', 1);
    const composite = (layer, mode, opacity) => {
      if (mode === 'normal' || !BLENDS.includes(mode)) { this.draw(this.prog('copy', COPY_FS), base, { u_tex: { tex: layer.tex }, u_flip: 0, u_opacity: opacity }, true); return; }
      const target = this.fbo('comp' + (flip ^= 1));
      this.draw(this.prog('comp', COMP_FS), target, { u_base: { tex: base.tex }, u_layer: { tex: layer.tex }, u_mode: { i: Math.max(0, BLENDS.indexOf(mode)) }, u_opacity: opacity });
      base = target;
    };
    for (const item of visualStack(t)) {
      if (item.trans) {
        const a = item.a ? this.clipLayer(item.a, t, getSource, 'trA') : this.clear('trA', 0);
        const b = this.clipLayer(item.b, t, getSource, 'trB');
        const out = this.draw(this.prog('trans', TRANS_FS), this.fbo('trOut'), { u_a: { tex: a.tex }, u_b: { tex: b.tex }, u_pr: item.p, u_time: t, u_type: { i: Math.max(0, TRANS_ID.indexOf(item.trans)) }, u_res: [this.w, this.h] });
        composite(out, item.b.blend, 1);
      } else if (item.clip.type === 'adjust') {
        const c = item.clip, lt = t - c.start;
        const out = this.applyFx(base, c, lt, t, 'adj');
        if (out !== base) composite(out, 'normal', clamp(liveAt(c, 'opacity', lt), 0, 1));
      } else if (item.clip.type !== 'null' && item.clip.type !== 'camera') {
        const c = item.clip;
        if ((c.blend === 'normal' || !c.blend) && !c.matte && !c.fx.some((f) => f.on)) this.clipLayer(c, t, getSource, 'lay', 0, base);
        else composite(this.clipLayer(c, t, getSource, 'lay'), c.blend || 'normal', 1);
      }
    }
    this.draw(this.prog('copy', COPY_FS), null, { u_tex: { tex: base.tex }, u_flip: 1, u_opacity: 1 });
  }
}

/* .cube LUT files (Premiere, Resolve and camera makers all export these) */
function parseCube(text) {
  let n = 0; const vals = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('LUT_3D_SIZE')) { n = parseInt(line.split(/\s+/)[1], 10); continue; }
    if (/^[-\d.]/.test(line)) { const p = line.split(/\s+/).map(Number); if (p.length >= 3) vals.push(p[0], p[1], p[2]); }
  }
  if (!n || n > 65 || vals.length < n * n * n * 3) throw new Error('This is not a 3D .cube LUT');
  const data = new Uint8Array(n * n * n * 4);
  for (let i = 0; i < n * n * n; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(clamp(vals[i * 3 + k], 0, 1) * 255); data[i * 4 + 3] = 255; }
  return { n, data };
}

