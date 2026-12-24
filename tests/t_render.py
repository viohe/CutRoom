from common import *
OLD = r'''#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex; uniform vec2 u_res, u_size, u_off; uniform float u_rot, u_scale, u_opacity, u_flip;
void main(){
 vec2 d=v_uv*u_res-(u_res*0.5+u_off);
 float c=cos(-u_rot), s=sin(-u_rot); d=mat2(c,s,-s,c)*d; d/=max(u_scale,0.0001);
 vec2 uv=d/u_size+0.5;
 if(u_flip>0.5) uv.x=1.0-uv.x;
 vec2 e=min(uv,1.0-uv)*u_size*u_scale; float a=clamp(min(e.x,e.y)+0.5,0.,1.);
 o=texture(u_tex,clamp(uv,0.,1.))*a*u_opacity;
}'''
HELP = r'''
window.grab=(r)=>{ const g=r.gl; g.bindFramebuffer(g.FRAMEBUFFER,null); const b=new Uint8Array(r.w*r.h*4); g.readPixels(0,0,r.w,r.h,g.RGBA,g.UNSIGNED_BYTE,b); return b; };
window.diff=(a,b)=>{ let s=0,m=0; for(let i=0;i<a.length;i+=4){ const d=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]); s+=d; if(d>m)m=d; } return [s/(a.length/4), m]; };
window.lum=(b)=>{let s=0; for(let i=0;i<b.length;i+=4) s+=b[i]+b[i+1]+b[i+2]; return s/(b.length/4)};
window.pic=(()=>{ const c=document.createElement('canvas'); c.width=640;c.height=360; const g=c.getContext('2d'); const q=g.createLinearGradient(0,0,640,360); q.addColorStop(0,'#f40'); q.addColorStop(1,'#04f'); g.fillStyle=q; g.fillRect(0,0,640,360); g.fillStyle='#fff'; g.fillRect(40,40,160,80); g.fillStyle='#000'; g.beginPath(); g.arc(460,220,70,0,7); g.fill(); return c; })();
window.src=(c)=>({key:'pic',el:pic,dynamic:false,w:640,h:360});
window.setup=(clips)=>{ P=newProject('t','9:16'); P.assets={a:{id:'a',kind:'image',width:640,height:360}}; MEDIA.set('a',{img:pic,thumbs:[]}); P.clips=clips.map(c=>makeClip({assetId:'a',trackId:'v1',dur:4,...c})); };
window.R=new Renderer(document.createElement('canvas')); R.size(540,960);
window.shot=(t)=>{ R.render(t,src); return grab(R); };
'''
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices); b=await p.chromium.launch(args=ARGS)
        ctx,page=await open_page(b); E=page.evaluate; await E(HELP); await E("(s)=>{window.OLD=s}",OLD)
        # the new layer drawing matches the old one for every plain move
        r=await E(r'''()=>{ const out=[]; for (const c of [{}, {fit:'contain'}, {x:0.2,y:-0.1,scale:0.5}, {scale:1.4,rot:30,flip:true}, {fit:'contain',rot:-75,x:-0.1,opacity:0.6}]) {
            setup([c]); const a=shot(1), clip=P.clips[0], W=R.w,H=R.h,k=(clip.fit==='contain'?Math.min:Math.max)(W/640,H/360);
            const base=R.clear('oldA',0); const l=R.draw(R.prog('old',OLD),base,{u_tex:{tex:R.texs.get('pic').tex},u_res:[W,H],u_size:[640*k,360*k],u_off:[clip.x*W,clip.y*H],u_rot:clip.rot*Math.PI/180,u_scale:clip.scale,u_opacity:clip.opacity,u_flip:clip.flip?1:0});
            const bg=R.clear('oldB',1); const m=R.draw(R.prog('comp',COMP_FS),R.fbo('oldC'),{u_base:{tex:bg.tex},u_layer:{tex:l.tex},u_mode:{i:0},u_opacity:1}); R.draw(R.prog('copy',COPY_FS),null,{u_tex:{tex:m.tex},u_flip:1,u_opacity:1});
            out.push(diff(a,grab(R))); } return out; }''')
        check('plain layers look the same as before', all(x[0]<1.2 for x in r), r)
        # 3D, parents, camera, matte, masks, shapes, motion blur
        r=await E(r'''()=>{ const o={}; setup([{fit:'contain'}]); const flat=shot(1); const c=P.clips[0];
          c.ry=50; o.ry=diff(flat,shot(1))[0]; const m=Space.project(c,1); const L=[0,1].map(v=>M3.at(m,0,v)), Q=[0,1].map(v=>M3.at(m,1,v)); o.persp=[Math.abs(L[0][1]-L[1][1]),Math.abs(Q[0][1]-Q[1][1])]; c.ry=0;
          c.z=1; const f=Space.project(c,1); o.far=(M3.at(f,1,0)[0]-M3.at(f,0,0)[0])/1080; c.z=0;
          c.sx=0.5; const s=Space.project(c,1); o.sx=(M3.at(s,1,0)[0]-M3.at(s,0,0)[0])/1080; c.sx=1;
          c.ax=-0.5; c.rot=90; const q=Space.project(c,1); o.pivot=M3.at(q,0,0.5).slice(0,2).map(v=>+v.toFixed(3)); c.ax=0; c.rot=0; return o; }''')
        check('3D turn, depth, stretch and anchor', r['ry']>20 and abs(r['persp'][0]-r['persp'][1])>50 and 0.5<r['far']<0.65 and abs(r['sx']-0.5)<1e-6 and r['pivot']==[0,960], r)
        r=await E(r'''()=>{ setup([{id:'k',scale:0.3,x:0.2},{id:'n',type:'null',trackId:'v2'}]); const k=clipById('k'), n=clipById('n'), at=(t)=>M3.at(Space.project(k,t),0.5,0.5).slice(0,2);
          const a=at(1); Space.link(k,n,1); const b=at(1); n.x=0.1; const d=at(1); n.x=0; n.rot=90; const e=at(1); n.rot=0; n.scale=2; const s=at(1); n.scale=1.5; n.rot=20; n.x=.05; const pre=at(1); Space.unlink(k,1); const post=at(1); const loop=Space.link(n,k,1)&&Space.link(k,n,1); return {a,b,d,e,s,pre,post,loop}; }''')
        near=lambda x,y,e=0.5: all(abs(i-j)<e for i,j in zip(x,y))
        check('a layer follows its parent without jumping, and lets go in place', near(r['a'],r['b']) and near(r['d'],[r['a'][0]+108,r['a'][1]]) and near(r['e'],[540,960+216]) and near(r['s'],[540+432,960]) and near(r['pre'],r['post']) and r['loop'] is False, r)
        r=await E(r'''()=>{ setup([{id:'k',scale:0.3}]); P.clips.push(makeClip({id:'cam',type:'camera',trackId:'v2',dur:4})); const k=clipById('k'), cam=clipById('cam'), at=()=>M3.at(Space.project(k,1),0.5,0.5).slice(0,2), wide=()=>{const m=Space.project(k,1); return M3.at(m,1,.5)[0]-M3.at(m,0,.5)[0]};
          const a=at(), w=wide(); cam.x=0.1; const pan=at(); cam.x=0; cam.scale=2; const zoom=wide()/w; cam.scale=1; cam.z=0.5; const dolly=wide()/w; cam.z=0; cam.ry=40; const orbit=wide()/w; k.flat=true; const flat=wide()/w; return {a,pan,zoom,dolly,orbit,flat}; }''')
        check('camera pans, zooms, moves in and turns', near(r['pan'],[r['a'][0]-108,r['a'][1]]) and abs(r['zoom']-2)<1e-6 and 1.4<r['dolly']<1.7 and r['orbit']<0.85 and abs(r['flat']-1)<1e-9, r)
        r=await E(r'''()=>{ const px=(b,x,y)=>{const i=((R.h-1-y)*R.w+x)*4; return [b[i],b[i+1],b[i+2]]}; setup([{id:'k'}]); P.clips.push(makeClip({id:'s',type:'shape',trackId:'v2',dur:4,shape:{...SHAPE_DEFAULT,kind:'ellipse',w:50,h:50}}));
          const over=shot(1), k=clipById('k'); const col=px(over,270,480); k.matte={id:'s',how:'alpha'}; const inn=shot(1); const a=[px(inn,270,480),px(inn,20,20)]; k.matte.how='alphaInv'; const out=shot(1); const c=[px(out,270,480),px(out,20,20)]; return {col,a,c}; }''')
        check('a shape draws, and works as a matte both ways', r['col']==[255,176,46] and sum(r['a'][0])>50 and r['a'][1]==[0,0,0] and r['c'][0]==[0,0,0] and sum(r['c'][1])>50, r)
        r=await E(r'''()=>{ const px=(b,x,y)=>{const i=((R.h-1-y)*R.w+x)*4; return b[i]+b[i+1]+b[i+2]}; setup([{id:'k'}]); const k=clipById('k'), full=shot(1), o={}; const on=(m)=>{k.masks=[newMask(MASK_SHAPES.rect[1](1),m)]; const b=shot(1); return [px(b,270,480)>0.8*px(full,270,480)&&px(full,270,480)>0, px(b,8,8)>0.8*px(full,8,8)&&px(full,8,8)>0, px(b,272,200)]};
          o.add=on({}); o.inv=on({invert:true}); o.sub=on({mode:'subtract'}); o.op=(()=>{k.masks=[newMask(MASK_SHAPES.rect[1](1),{opacity:.5})]; return px(shot(1),270,480)/px(full,270,480)})();
          const edge=(m)=>{ k.masks=[newMask(MASK_SHAPES.rect[1](1),m)]; const b=shot(1); let n=0; for(let y=0;y<960;y++){ const v=px(b,270,y)/Math.max(1,px(full,270,y)); if(v>0.05&&v<0.95) n++; } return n; }; o.hard=edge({}); o.soft=edge({feather:12});
          const tall=(m)=>{ k.masks=[newMask(MASK_SHAPES.rect[1](1),m)]; const b=shot(1); let n=0; for(let y=0;y<960;y++) if(px(b,270,y)>0.5*px(full,270,y)) n++; return n; }; o.h=tall({}); o.grow=tall({grow:5}); o.shrink=tall({grow:-5}); o.softShrink=tall({grow:-5,feather:4}); o.softGrow=tall({grow:5,feather:4}); o.mv=(()=>{ k.masks=[newMask(MASK_SHAPES.rect[1](1),{y:0.3})]; const b=shot(1); return [px(b,270,200)>0,px(b,270,900)>0] })(); return o; }''')
        check('masks: add, invert, cut away, opacity, feather, expand, move', r['add'][:2]==[True,False] and r['inv'][:2]==[False,True] and r['sub'][:2]==[False,True] and abs(r['op']-.5)<.03 and r['hard']<6 and r['soft']>20 and r['grow']>r['h']+40 and r['shrink']<r['h']-40 and abs(r['softShrink']-r['shrink'])<12 and abs(r['softGrow']-r['grow'])<12 and r['mv']==[False,True], r)
        r=await E(r'''()=>{ const o={}; setup([{id:'k',scale:0.3}]); const k=clipById('k'); k.kf.x=[{t:0,v:-0.4,e:'linear'},{t:0.2,v:0.4,e:'linear'}]; const a=shot(0.1); k.mb=1; const b=shot(0.1); o.d=diff(a,b)[0]; o.n=R.places(k,0.1,[1080,600]).n; k.kf={}; o.still=R.places(k,0.1,[1080,600]).n; return o; }''')
        check('motion blur only where something moves', r['d']>1 and r['n']>=5 and r['still']==1, r)
        r=await E(r'''()=>{ const bad=[], lit=[]; for (const kind of Object.keys(SHAPE_KINDS)) { if (kind==='pen') continue; setup([]); P.clips=[makeClip({id:'s',type:'shape',trackId:'v1',dur:4,shape:{...SHAPE_DEFAULT,kind,sw:3,r:20}})]; const l=lum(shot(1)); if (l<2) bad.push(kind); lit.push(kind+':'+l.toFixed(0)); }
          setup([]); const s=makeClip({id:'s',type:'shape',trackId:'v1',dur:4,shape:{...SHAPE_DEFAULT,kind:'ellipse',paint:'none',sw:4}}); P.clips=[s]; const full=lum(shot(1)); s.shape.to=50; const half=lum(shot(1)); s.shape.from=50; const none=lum(shot(1)); s.shape.from=0; s.shape.shift=75; const wrap=lum(shot(1)); s.shape.shift=0; s.shape.to=100; s.shape.dash=5; const dash=lum(shot(1)); s.shape.dash=0; s.shape.reps=3; s.shape.rdx=5; const reps=lum(shot(1));
          s.kf['shape.to']=[{t:0,v:0,e:'linear'},{t:2,v:100,e:'linear'}]; s.shape.reps=1; const q=lum(shot(0.5)); return {bad,lit,half:half/full,none:none/full,wrap:wrap/full,dash:dash/full,reps:reps/full,q:q/full}; }''')
        check('every shape draws; line ends, offset, dashes, copies and animation work', not r['bad'] and abs(r['half']-.5)<.05 and r['none']<.02 and abs(r['wrap']-.5)<.06 and .3<r['dash']<.8 and r['reps']>1.8 and abs(r['q']-.25)<.06, r)
        r=await E(r'''()=>{ const out={bad:[],same:[]}; const sum=(b)=>{let h=0; for(let i=0;i<b.length;i+=16) h=(h*31+b[i])|0; return h}; setup([]); const base={id:'t',type:'text',trackId:'v1',dur:4,text:{...textPreset('impact','Hello big World')},animDur:1};
          const mk=(o)=>{ P.clips=[makeClip({...base,...o})]; }; mk({}); const still=shot(2), h0=sum(still);
          for (const a of Object.keys({...ANIMS,...TEXT_ANIMS})) { if(a==='none') continue; try { mk({animIn:a}); const b=shot(0.25), e=shot(2); if (sum(b)===h0) out.same.push('in '+a); if (sum(e)!==h0) out.bad.push('settles '+a+diff(e,still)); mk({animOut:a}); if (sum(shot(3.8))===h0) out.same.push('out '+a); } catch(e){ out.bad.push(a+': '+e.message) } }
          for (const a of Object.keys({...LOOP_ANIMS,...TEXT_LOOPS})) { if(a==='none') continue; try { mk({animLoop:a}); if (sum(shot(1.37))===sum(shot(1.71))&&a!=='blinkOn'&&a!=='shine') out.same.push('loop '+a); } catch(e){ out.bad.push(a+': '+e.message) } }
          for (const k of Object.keys(TEXT_PRESETS)) { try { P.clips=[makeClip({...base,text:textPreset(k,'Hello')})]; if (lum(shot(2))<0.5) out.bad.push('dark '+k); } catch(e){ out.bad.push(k+': '+e.message) } }
          for (const m of BLENDS) { setup([{id:'k'}]); P.clips.push(makeClip({id:'o',assetId:'a',trackId:'v2',dur:4,scale:.5,rot:40,blend:m})); try { shot(1) } catch(e){ out.bad.push(m+': '+e.message) } } return out; }''')
        check('all text styles, animations, loops and blend modes draw and settle', not r['bad'] and not r['same'], r)
        r=await E(r'''()=>{ setup([{id:'k'}]); const k=clipById('k'); k.kf.rot=[{t:0,v:0,e:'linear'},{t:1,v:90,e:'linear'}]; k.loop={rot:'offset'}; const a=liveAt(k,'rot',2.5); k.loop.rot='cycle'; const b=liveAt(k,'rot',2.5); k.loop.rot='pingpong'; const c=[liveAt(k,'rot',1.25),liveAt(k,'rot',2.25)]; k.wig={x:{a:.1,f:2}}; const w=[...Array(40)].map((_,i)=>liveAt(k,'x',i/10)); return {a,b,c,mx:Math.max(...w),mn:Math.min(...w),same:liveAt(k,'x',1)===liveAt(k,'x',1),ui:valAt(k,'x',1)}; }''')
        check('loops and wiggle', abs(r['a']-225)<1e-6 and abs(r['b']-45)<1e-6 and abs(r['c'][0]-67.5)<1e-6 and abs(r['c'][1]-22.5)<1e-6 and .04<r['mx']<.13 and -.13<r['mn']<-.04 and r['ui']==0, r)
        check('no page errors', not page.errors, page.errors[:3]); await b.close()
    summary()
if __name__=='__main__': asyncio.run(main())
