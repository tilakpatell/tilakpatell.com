// Optional, locally synthesized score. No audio resources are allocated
// before the first user gesture that enables sound.
export function createSound(){
  let ctx, mix, engine, enabled=false, suspendTimer, revision=0
  let lastJump=null, lastChime=-Infinity, lastPass=-Infinity, nextUpdate=0
  let nextPhrase=2.7, phrase=0, thunderAt=0
  const clamp=x=>Math.min(1,Math.max(0,x))
  const note=m=>440*2**((m-69)/12)
  function gain(output,value){
    const g=ctx.createGain()
    g.gain.value=value
    g.connect(output)
    return g
  }
  function pan(output,value){
    const p=ctx.createStereoPanner()
    p.pan.value=value
    p.connect(output)
    return p
  }
  function filter(output,type,frequency,Q=.63){
    const f=ctx.createBiquadFilter()
    f.type=type
    f.frequency.value=frequency
    f.Q.value=Q
    f.connect(output)
    return f
  }
  function modulate(param,period,depth){
    const lfo=ctx.createOscillator()
    lfo.frequency.value=1/period
    lfo.connect(gain(param,depth))
    lfo.start()
  }
  function noise(seconds,room=false){
    const b=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*seconds),ctx.sampleRate)
    for(let channel=0;channel<2;channel++){
      const samples=b.getChannelData(channel)
      let prev=0
      for(let i=0;i<samples.length;i++){
        const x=Math.random()*2-1
        if(!room){samples[i]=x;continue}
        const t=i/ctx.sampleRate
        // Diffuse stereo reflections with a short pre-delay. Highs die
        // away first and both channels fade completely before the loop end.
        prev+= (.66/(1+4*t))*(x-prev)
        samples[i]=prev*clamp((t-.023)*22)*Math.exp(-3.15*t)*(1-t/seconds)
      }
    }
    return b
  }
  function build(){
    mix=gain(ctx.destination,0)
    const out=filter(mix,'highpass',32)
    const hall=ctx.createConvolver()
    hall.buffer=noise(2.85,true)
    hall.connect(gain(out,.47))
    const score=gain(out,1)
    score.connect(hall)
    const bed=gain(score,1), light=gain(score,.45), shadow=gain(score,.35)
    const open=gain(score,.6)
    const wave=ctx.createPeriodicWave(new Float32Array(9),
      new Float32Array([0,1,.29,.119,.045,.047,.022,.011,.007]))
    // Overlapping, independently breathing voices avoid a fixed loop.
    // The common fifth lets the color of each location fade in smoothly.
    for(const [bus,key,volume,period,place] of [
      [bed,38,.048,28.7,-.11],[bed,45,.029,21.5,.21],[bed,50,.023,17.1,-.32],
      [open,57,.023,14.3,.54],[open,64,.018,23.2,-.65],[open,69,.009,35.8,.22],
      [light,54,.026,19.4,.41],[light,61,.012,29.2,-.57],
      [shadow,43,.028,24.1,-.32],[shadow,59,.021,16.4,.53]
    ]){
      const env=gain(pan(bus,place),volume)
      modulate(env.gain,period,volume*.56)
      for(const side of [-1,1]){
        const osc=ctx.createOscillator()
        osc.setPeriodicWave(wave)
        osc.frequency.value=note(key)
        osc.detune.value=side*(key>50?3.25:1.93)
        modulate(osc.detune,period*.51+side*1.23,1.84)
        osc.connect(gain(env,.55))
        osc.start()
      }
    }
    const field=noise(6.17)
    function air(bus,cutoff,period,depth,rate){
      const envelope=gain(bus,1)
      modulate(envelope.gain,period,depth)
      const f=filter(envelope,'lowpass',cutoff)
      modulate(f.frequency,period*1.29,cutoff*.39)
      const source=ctx.createBufferSource()
      source.buffer=field
      source.loop=true
      source.playbackRate.value=rate
      source.connect(f)
      source.start(0,Math.random()*4)
    }
    const breeze=pan(out,0), wind=gain(breeze,0), surf=gain(out,0)
    air(wind,425,9.73,.46,.89)
    air(wind,118,15.13,.37,.77)
    air(surf,1430,7.16,.85,1.07)
    air(surf,410,8.41,.71,.91)
    const hull=gain(breeze,0)
    air(hull,185,4.3,.15,.72)
    const rain=gain(out,0),quake=gain(out,0),storm=gain(out,0)
    air(filter(rain,'highpass',660),4100,6.37,.22,1.15)
    air(filter(quake,'highpass',45),91,1.7,.54,.63)
    air(filter(quake,'bandpass',102,1.4),195,.66,.43,.82)
    // Stereo impacts with random resonance and decay. Two pitches of
    // the same buffer overlap to keep individual drops from synchronizing.
    const taps=ctx.createBuffer(2,Math.round(3.67*ctx.sampleRate),ctx.sampleRate)
    for(let ch=0;ch<2;ch++){
      const data=taps.getChannelData(ch)
      for(let i=0;i<750;i++){
        const start=Math.floor(Math.random()*data.length)
        const f=620+Math.random()**2*2700,peak=.13+.81*Math.random()**3
        for(let j=0;j<ctx.sampleRate*.024;j++){
          const t=j/ctx.sampleRate
          const strike=Math.sin(6.283*t*f*(1+8*t))+.6*(Math.random()-.5)
          data[(start+j)%data.length]+=strike*peak*Math.exp(-t*330)
        }
      }
    }
    for(const k of [.84,1.17]){
      const src=ctx.createBufferSource()
      src.buffer=taps
      src.loop=true
      src.playbackRate.value=k
      src.connect(gain(rain,.86))
      src.start(0,k)
    }
    thunderAt=0
    return {score,bed,light,shadow,open,wind,surf,hull,breeze,field,wave,rain,quake,storm}
  }
  async function setEnabled(on){
    const id=++revision
    clearTimeout(suspendTimer)
    if(!on){
      enabled=false
      if(ctx&&mix){
        const now=ctx.currentTime
        mix.gain.cancelScheduledValues(now)
        mix.gain.setTargetAtTime(0,now,.021)
        suspendTimer=setTimeout(()=>{
          if(!enabled&&id===revision&&ctx.state==='running')ctx.suspend().catch(()=>{})
        },190)
      }
      return false
    }
    try{
      if(!ctx||ctx.state==='closed'){
        ctx=new AudioContext({latencyHint:'interactive'})
        engine=build()
        nextPhrase=2.7
        lastPass=lastChime=-Infinity
      }
      if(ctx.state!=='running')await ctx.resume()
      if(id!==revision)return enabled
      enabled=true
      const now=ctx.currentTime
      mix.gain.cancelScheduledValues(now)
      mix.gain.setTargetAtTime(.82,now,.32)
      nextUpdate=0
      return true
    }catch{
      if(id===revision){
        enabled=false
        ctx?.close().catch(()=>{})
        ctx=mix=engine=null
      }
      return false
    }
  }
  // Each transient owns finite sources. The tail continues in the hall.
  function phraseSwell(now){
    // Open intervals drift over the sustained fifth. Stagger both the
    // entrances and the stereo position so the harmony changes gradually.
    const voices=[[43,59,62],[47,62,69],[40,59,66],[45,64,71],[38,57,66]][phrase]
    phrase=(phrase+1)%5
    nextPhrase=now+13+Math.random()*6
    voices.forEach((key,i)=>{
      const t=now+i*1.7
      const osc=ctx.createOscillator()
      osc.setPeriodicWave(engine.wave)
      osc.frequency.value=note(key)
      const env=gain(pan(engine.score,(i-1)*.51),0)
      osc.connect(env)
      env.gain.setValueAtTime(0,t)
      env.gain.linearRampToValueAtTime([.021,.017,.012][i],t+4.8)
      env.gain.setTargetAtTime(0,t+5.3,2.55)
      osc.start(t)
      osc.stop(t+21)
    })
  }
  function flyby(now){
    if(now-lastPass<.26)return
    lastPass=now
    const stereo=pan(engine.score,-.58)
    stereo.pan.linearRampToValueAtTime(.56,now+.85)
    const rise=gain(stereo,0)
    rise.gain.linearRampToValueAtTime(.33,now+.31)
    rise.gain.exponentialRampToValueAtTime(.0001,now+1.57)
    const sweep=filter(rise,'lowpass',165,.93)
    sweep.frequency.exponentialRampToValueAtTime(1530,now+.29)
    sweep.frequency.exponentialRampToValueAtTime(96,now+1.2)
    const rush=ctx.createBufferSource()
    rush.buffer=engine.field
    rush.connect(sweep)
    rush.start(now,Math.random()*3)
    rush.stop(now+1.6)
    const body=ctx.createOscillator()
    body.setPeriodicWave(engine.wave)
    body.frequency.value=128
    body.frequency.exponentialRampToValueAtTime(52,now+.63)
    body.connect(gain(rise,.21))
    body.start(now)
    body.stop(now+1.6)
  }
  function chime(){
    if(!enabled)return
    const now=ctx.currentTime
    if(now-lastChime<.23)return
    lastChime=now
    const key=[69,74,76,78][Math.floor(Math.random()*4)]
    for(const [partial,level,offset,decay] of [[1,.029,0,1.65],[1.5,.013,.052,1.33],[2.01,.006,.006,.78]]){
      const osc=ctx.createOscillator()
      const env=gain(engine.score,0)
      const t=now+offset
      osc.frequency.value=note(key)*partial
      osc.connect(env)
      env.gain.setValueAtTime(0,t)
      env.gain.linearRampToValueAtTime(level,t+.024)
      env.gain.exponentialRampToValueAtTime(.00001,t+decay)
      osc.start(t)
      osc.stop(t+decay)
    }
  }
  function thunder(now){
    const stereo=pan(engine.storm,Math.random()*.92-.46)
    for(let i=0;i<3;i++){
      const t=now+i*(.47+.29*Math.random())
      const env=gain(stereo,0),roll=ctx.createBufferSource()
      const tone=filter(env,'lowpass',240/(1+i*.45),1.12)
      tone.frequency.exponentialRampToValueAtTime(59,t+1.95)
      env.gain.setValueAtTime(0,t)
      env.gain.linearRampToValueAtTime(.66/(1+i*.47),t+.09+i*.14)
      env.gain.exponentialRampToValueAtTime(.0001,t+3.75)
      roll.buffer=engine.field
      roll.playbackRate.value=.67+.22*Math.random()
      roll.connect(tone)
      roll.start(t,Math.random()*1.4)
      roll.stop(t+3.8)
    }
  }
  function update(v,s){
    if(!enabled)return
    const now=ctx.currentTime
    if(s.jump&&lastJump!==s.jump)flyby(now)
    lastJump=s.jump
    if(now<nextUpdate)return
    nextUpdate=now+.07
    if(now>=nextPhrase)phraseSwell(now)
    const o=v.obj, day=clamp(v.day??.5), thrust=clamp(v.thrust??0)
    const atmosphere=o.air&&!s.map?Math.exp(-8*v.clearance/o.air):0
    // Navigation includes terrain elevation in the eye position, while
    // clearance measures height above ground. Open water is sea level.
    const ocean=o.k===1&&atmosphere>.015&&v.eye.length()-1-v.clearance<.0000001
    const waves=ocean?Math.exp(-s.h*11):0
    const darkness=o.qso?.96:o.gal?.63:s.map?.54:.13+.63*(1-day)
    const fade=(node,level,time)=>node.gain.setTargetAtTime(level,now,time)
    fade(engine.bed,1-.34*atmosphere,1.8)
    fade(engine.light,1-darkness,2.4)
    fade(engine.shadow,darkness,2.4)
    fade(engine.open,o.nebula||s.map?1.12:.8-.56*atmosphere,2.7)
    const c=v.climate
    const km=Math.max(0,v.clearance*o.r)
    const local=atmosphere*Math.exp(-km*.89)
    const wind=clamp((c?.wind||0)/17)
    const rain=v.clouds&&o.k===1?clamp(c?.precipitation||0)*local*clamp(((c?.temp??10)+1)/4):0
    const burst=v.event?.kind==='eruption'&&v.obj.air?v.event.strength*Math.min(1,v.event.age*.48)*Math.exp(-Math.max(0,v.event.age-9)*.08)*(.78+.15*Math.sin(v.event.age*5.6)):0
    const slide=v.event?.kind==='mudslide'?v.event.strength*Math.sin(Math.PI*v.event.age/v.event.duration)*.43:0
    const quake=s.map?0:Math.max(burst,slide,clamp(v.seismic?.strength||0)*Math.exp(-km*4))
    fade(engine.wind,atmosphere*(.18+.11*thrust)+local*(.04+.41*wind),.54)
    fade(engine.rain,.125*Math.sqrt(rain),.35)
    fade(engine.quake,.74*quake,quake>.03?.09:.42)
    fade(engine.storm,clamp((rain-.43)*2),.4)
    if(rain>.68&&v.thunder>4.5&&thunderAt>0&&thunderAt<=4.5)thunder(now)
    thunderAt=v.thunder??-1
    fade(engine.surf,.19*waves,.78)
    fade(engine.hull,v.craft?.095+.44*thrust:0,.22)
    engine.breeze.pan.setTargetAtTime(Math.min(.66,Math.max(-.66,(v.bank||0)*1.5)),now,.26)
  }
  return {setEnabled,update,chime}
}
