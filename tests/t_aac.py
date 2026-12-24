from common import *
def ffaac(b64):
    raw = base64.b64decode(b64)
    r = subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar','48000','-ac','2','-i','-','-c:a','aac','-b:a','192k','-f','adts','-'], input=raw, capture_output=True, check=True).stdout
    frames=[]; i=0
    while i+7 <= len(r):
        n = ((r[i+3]&3)<<11)|(r[i+4]<<3)|(r[i+5]>>5); frames.append(base64.b64encode(r[i:i+n]).decode()); i+=n
    return frames
MOCK = """
window.AudioEncoder = class {
  static async isConfigSupported(){ return {supported:true}; }
  constructor(o){ this.o=o; this.parts=[]; this.state='unconfigured'; this.encodeQueueSize=0; }
  configure(){ this.state='configured'; }
  encode(ad){ const n=ad.numberOfFrames, L=new Float32Array(n), R=new Float32Array(n); ad.copyTo(L,{planeIndex:0,format:'f32-planar'}); ad.copyTo(R,{planeIndex:1,format:'f32-planar'});
    const x=new Float32Array(n*2); for(let i=0;i<n;i++){x[2*i]=L[i];x[2*i+1]=R[i];} this.parts.push(x); }
  async flush(){ const u=new Uint8Array(await new Blob(this.parts).arrayBuffer()); let s=''; for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));
    for (const f of await window.ffaac(btoa(s))) { const d=Uint8Array.from(atob(f),c=>c.charCodeAt(0)); this.o.output({byteLength:d.length, copyTo:(t)=>t.set(d)}); } }
  close(){ this.state='closed'; }
};
"""
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        ctx, page = await new_context(b, MOCK)
        await page.expose_function('ffaac', ffaac)
        await page.goto(URL); await ready(page)
        await seed(page)
        dec = await page.evaluate("AudioDecoder.isConfigSupported({codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2}).then(r=>r.supported, e=>e.message)")
        print('AudioDecoder AAC', dec)
        d = await page.evaluate("aacDelay()")
        check('encoder delay measured', d == 1024, d)
        # one click at exactly 1.5 s in the sound track
        await page.evaluate("""(async()=>{ const x=new Float32Array(SR); for(let i=0;i<200;i++) x[i]=Math.sin(i*0.6)*(1-i/200);
          await importFiles([new File([wavBlob([x,x])],'click.wav',{type:'audio/wav'})],'library-audio');
          const a=Object.values(P.assets).find(a=>a.name==='click');
          P.clips=P.clips.filter(c=>c.trackId==='v1' && c.start<4); P.clips.push(makeClip({trackId:'a1',assetId:a.id,start:1.5,dur:1})); changed(); })()""")
        await page.evaluate("Exporter.run({res:720,fps:30,quality:'standard'},()=>{}).then(r=>window.__r=r).catch(e=>window.__r={e:e.stack})")
        await page.wait_for_function("window.__r", timeout=300000)
        err = await page.evaluate("window.__r.e"); check('export with AAC', not err, err)
        if not err:
            out = ROOT/'out/aac.mp4'; await save_blob(page,'window.__r.blob',out); info=probe(out)
            check('aac + h264', 'aac' in info and 'h264' in info and not decode_errors(out), info)
            a = pcm(out); first = next((i for i in range(0,len(a),2) if abs(a[i])>1500), -1)/2/48000
            check('click lands at 1.5 s', abs(first-1.5)<0.004, f'{first:.5f}s, total {len(a)/96000:.3f}s')
        check('no page errors', not page.errors, page.errors[:3])
        await b.close()
    summary()
asyncio.run(main())
