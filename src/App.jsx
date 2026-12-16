import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const MAP = ['a','w','s','e','d','f','t','g','y','h','u','j','k','o','l','p',';',"'",']','\\','z','x','c','v','b']
const PAD_NAMES = ['KICK','SNARE','CLAP','CLOSED HAT','OPEN HAT','TOM','RIM','CRASH']
const PRESETS = ['Acoustic Grand','Electric Piano','Warm Synth','Deep Bass','Nylon Guitar']
const SOUNDFONTS = {'Acoustic Grand':'acoustic_grand_piano','Electric Piano':'electric_piano_1','Warm Synth':'synth_strings_1','Deep Bass':'synth_bass_1','Nylon Guitar':'acoustic_guitar_nylon'}
const clamp = (n,a,b) => Math.min(b,Math.max(a,n))
const noteName = n => ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][n%12]+(Math.floor(n/12)-1)

export default function App(){
  const [octave,setOctave]=useState(3),[preset,setPreset]=useState(PRESETS[0])
  const [volume,setVolume]=useState(78),[filter,setFilter]=useState(75),[attack,setAttack]=useState(8),[release,setRelease]=useState(35),[reverb,setReverb]=useState(22)
  const [bpm,setBpm]=useState(112),[active,setActive]=useState([]),[pads,setPads]=useState([])
  const [recording,setRecording]=useState(false),[playing,setPlaying]=useState(false),[events,setEvents]=useState([]),[elapsed,setElapsed]=useState(0),[metronome,setMetronome]=useState(false),[bank,setBank]=useState('A'),[power,setPower]=useState(true),[audioStatus,setAudioStatus]=useState('SAMPLES LOAD ON FIRST NOTE')
  const audio=useRef(null),voices=useRef(new Map()),soundfonts=useRef(new Map()),soundfontLoads=useRef(new Map()),recorded=useRef([]),start=useRef(0),timers=useRef([]),held=useRef(new Set())
  const engine=useCallback(()=>{
    if(!audio.current){const ctx=new(window.AudioContext||window.webkitAudioContext)(),master=ctx.createGain(),filterNode=ctx.createBiquadFilter(),comp=ctx.createDynamicsCompressor();filterNode.type='lowpass';comp.threshold.value=-16;comp.ratio.value=3;filterNode.connect(comp);comp.connect(master);master.connect(ctx.destination);audio.current={ctx,master,filterNode}}
    const a=audio.current;if(a.ctx.state==='suspended')a.ctx.resume();return a
  },[])
  useEffect(()=>{if(audio.current){const a=audio.current;a.master.gain.setTargetAtTime(power?volume/100:0,a.ctx.currentTime,.03);a.filterNode.frequency.setTargetAtTime(300+filter*145,a.ctx.currentTime,.04)}},[volume,filter,power])
  useEffect(()=>{if(!metronome)return;const id=setInterval(()=>{const {ctx}=engine(),o=ctx.createOscillator(),g=ctx.createGain(),now=ctx.currentTime;o.type='sine';o.frequency.value=1000;g.gain.setValueAtTime(.12,now);g.gain.exponentialRampToValueAtTime(.001,now+.045);o.connect(g);g.connect(audio.current.master);o.start(now);o.stop(now+.05)},60000/bpm);return()=>clearInterval(id)},[metronome,bpm,engine])
  const noteOn=useCallback((midi,vel=.82,rec=true)=>{
    if(voices.current.has(midi))return
    const {ctx,filterNode}=engine(),now=ctx.currentTime
    const sampled=soundfonts.current.get(preset)
    if(sampled){
      const source=sampled.play(midi,now,{gain:vel})
      voices.current.set(midi,{source,sampled:true})
    }else{
      const osc=ctx.createOscillator(),osc2=ctx.createOscillator(),gain=ctx.createGain(),vf=ctx.createBiquadFilter()
      const wave=preset==='Warm Synth'?'sawtooth':preset==='Deep Bass'?'triangle':'sine'
      osc.type=wave;osc2.type=preset==='Acoustic Grand'?'triangle':wave;osc.frequency.value=440*Math.pow(2,(midi-69)/12);osc2.frequency.value=osc.frequency.value*(preset==='Acoustic Grand'?2.002:1.003);osc2.detune.value=preset==='Warm Synth'?7:0
      vf.type='lowpass';vf.frequency.value=500+filter*160;gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(Math.max(.001,vel*.42),now+.015+attack/1000)
      osc.connect(vf);osc2.connect(vf);vf.connect(gain);gain.connect(filterNode);osc.start();osc2.start();voices.current.set(midi,{osc,osc2,gain})
      if(!soundfontLoads.current.has(preset)){
        setAudioStatus('LOADING INSTRUMENT SAMPLES');const load=import('soundfont-player').then(({default:Soundfont})=>Soundfont.instrument(ctx,SOUNDFONTS[preset],{soundfont:'FluidR3_GM',destination:filterNode})).then(inst=>{soundfonts.current.set(preset,inst);setAudioStatus('SAMPLED INSTRUMENT READY');return inst}).catch(err=>{console.warn('Soundfont load failed; using synth fallback.',err);setAudioStatus('SYNTH FALLBACK');soundfontLoads.current.delete(preset)})
        soundfontLoads.current.set(preset,load)
      }
    }
    setActive(v=>v.includes(midi)?v:[...v,midi]);if(rec&&recording)recorded.current.push({type:'on',note:midi,time:performance.now()-start.current,velocity:vel})
  },[engine,preset,filter,attack,recording])
  const noteOff=useCallback((midi,rec=true)=>{
    const v=voices.current.get(midi);if(v&&audio.current){const now=audio.current.ctx.currentTime;if(v.sampled){try{v.source.stop(now+Math.max(.04,release/1000))}catch{}}else{v.gain.gain.cancelScheduledValues(now);v.gain.gain.setTargetAtTime(.0001,now,Math.max(.025,release/1000));v.osc.stop(now+.4);v.osc2.stop(now+.4)}voices.current.delete(midi)}
    setActive(v=>v.filter(n=>n!==midi));if(rec&&recording)recorded.current.push({type:'off',note:midi,time:performance.now()-start.current})
  },[release,recording])
  const playPad=useCallback((i,rec=true)=>{
    const {ctx,filterNode}=engine(),now=ctx.currentTime,g=ctx.createGain(),o=ctx.createOscillator();g.connect(filterNode);g.gain.value=.65
    const buffer=ctx.createBuffer(1,ctx.sampleRate*.8,ctx.sampleRate),data=buffer.getChannelData(0);for(let j=0;j<data.length;j++)data[j]=Math.random()*2-1
    const noise=ctx.createBufferSource(),ng=ctx.createGain();noise.buffer=buffer;noise.connect(ng);ng.connect(g)
    if(i===0){o.type='sine';o.frequency.setValueAtTime(150,now);o.frequency.exponentialRampToValueAtTime(42,now+.22);g.gain.setValueAtTime(.8,now);g.gain.exponentialRampToValueAtTime(.001,now+.34);o.connect(g);o.start();o.stop(now+.36)}
    else if([1,2,3,4,6,7].includes(i)){const d=i===7?.8:i===4?.45:.2;ng.gain.setValueAtTime(i===2?.5:.34,now);ng.gain.exponentialRampToValueAtTime(.001,now+d);noise.start();noise.stop(now+d);if(i===1||i===2){o.type='triangle';o.frequency.value=i===1?185:260;g.gain.setValueAtTime(.25,now);g.gain.exponentialRampToValueAtTime(.001,now+.13);o.connect(g);o.start();o.stop(now+.14)}}
    else{o.type='sine';o.frequency.setValueAtTime(180,now);o.frequency.exponentialRampToValueAtTime(75,now+.18);g.gain.setValueAtTime(.45,now);g.gain.exponentialRampToValueAtTime(.001,now+.22);o.connect(g);o.start();o.stop(now+.24)}
    setPads(v=>[...v,i]);setTimeout(()=>setPads(v=>v.filter(x=>x!==i)),130);if(rec&&recording)recorded.current.push({type:'pad',pad:i,time:performance.now()-start.current})
  },[engine,recording])
  const keys=useMemo(()=>Array.from({length:25},(_,i)=>({midi:48+octave*12+i,name:noteName(48+octave*12+i),label:MAP[i]})),[octave])
  const stopPlayback=()=>{timers.current.forEach(clearTimeout);timers.current=[];[...voices.current.keys()].forEach(n=>noteOff(n,false));setPlaying(false)}
  const startRec=()=>{recorded.current=[];start.current=performance.now();setElapsed(0);setRecording(true);setPlaying(false)}
  const stopRec=()=>{setRecording(false);setEvents([...recorded.current]);setElapsed(performance.now()-start.current)}
  const playRec=()=>{if(!events.length)return;stopPlayback();setPlaying(true);const max=Math.max(...events.map(e=>e.time),0);events.forEach(e=>timers.current.push(setTimeout(()=>{if(e.type==='on')noteOn(e.note,e.velocity,false);if(e.type==='off')noteOff(e.note,false);if(e.type==='pad')playPad(e.pad,false)},e.time)));timers.current.push(setTimeout(()=>setPlaying(false),max+250))}
  useEffect(()=>{const down=e=>{if(e.repeat||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;const k=e.key.toLowerCase(),i=MAP.indexOf(k);if(i>=0){e.preventDefault();if(!held.current.has(k)){held.current.add(k);noteOn(48+octave*12+i)}}if(k>='1'&&k<='8')playPad(Number(k)-1);if(k===' '){e.preventDefault();if(recording)stopRec();else if(!playing)startRec()}};const up=e=>{const k=e.key.toLowerCase(),i=MAP.indexOf(k);if(i>=0){held.current.delete(k);noteOff(48+octave*12+i)}};window.addEventListener('keydown',down);window.addEventListener('keyup',up);return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up)}},[noteOn,noteOff,playPad,octave,recording,playing])
  useEffect(()=>()=>{timers.current.forEach(clearTimeout);if(audio.current)audio.current.ctx.close()},[])
  useEffect(()=>{if(!recording)return;const id=setInterval(()=>setElapsed(performance.now()-start.current),100);return()=>clearInterval(id)},[recording])
  const download=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({name:'J-Audio session',bpm,events},null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='j-audio-session.json';a.click();URL.revokeObjectURL(url)}
  const time=ms=>String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')
  const white=keys.filter(k=>!k.name.includes('#'))
  return <main className="app-shell">
    <header className="topbar"><a className="brand"><span className="brand-mark">J</span><span>J-AUDIO<small>VIRTUAL STUDIO</small></span></a><div className="top-center"><i className="live-dot"/> BROWSER INSTRUMENT <span className="top-divider">/</span> SESSION 001</div><div className="top-actions"><span className="status"><i/> {audioStatus}</span><button className={'power-btn '+(power?'on':'')} onClick={()=>setPower(v=>!v)}>⏻</button></div></header>
    <section className="intro"><div><div className="eyebrow">VIRTUAL MIDI PERFORMANCE</div><h1>Play it like<br/><em>the real thing.</em></h1><p>A familiar 25-key controller layout with responsive pads, knobs and sampled instruments.</p></div><div className="intro-meta"><span>01 — INSTRUMENT</span><strong>MPK / 25 KEY</strong><span>02 — ENGINE</span><strong>WEB AUDIO · POLYPHONIC</strong></div></section>
    <section className="control-strip"><div className="strip-block preset-block"><label>INSTRUMENT</label><select value={preset} onChange={e=>setPreset(e.target.value)}>{PRESETS.map(p=><option key={p}>{p}</option>)}</select></div><div className="strip-block"><label>TEMPO</label><div className="bpm-control"><button onClick={()=>setBpm(v=>clamp(v-1,40,220))}>−</button><strong>{bpm}</strong><span>BPM</span><button onClick={()=>setBpm(v=>clamp(v+1,40,220))}>+</button></div></div><button className={'metro-btn '+(metronome?'selected':'')} onClick={()=>setMetronome(v=>!v)}>◷ <span>METRONOME<small>{metronome?'ON':'OFF'}</small></span></button><div className="strip-spacer"/><div className="level"><label>MASTER</label><div className="level-track"><span style={{width:volume+'%'}}/></div><b>{volume}%</b></div></section>
    <section className="instrument-panel"><div className="panel-heading"><div><span className="section-index">01</span><h2>25-KEY MIDI CONTROLLER</h2><span className="panel-sub">MPK-INSPIRED LAYOUT</span></div><div className="controller-label">J-AUDIO <b>25</b> <span>MK I</span></div></div>
      <div className="controller-photo-stage">
        <img className="akai-photo" src="https://easymusiccenter.com/cdn/shop/products/MPKminiMKIII_ortho_web_1200x1200.png?v=1621509503" alt="AKAI MPK mini MK3" draggable="false"/>
        <div className="akai-hit-layer">
          <div className="akai-joystick-hit" title="X-Y controller" />
          <div className="akai-function-hit" aria-label="Controller function buttons"><button title="Arpeggiator" onClick={()=>setMetronome(v=>!v)} /><button title="Octave down" onClick={()=>setOctave(v=>clamp(v-1,1,6))}/><button title="Octave up" onClick={()=>setOctave(v=>clamp(v+1,1,6))}/><button title="Record" onClick={recording?stopRec:startRec}/></div>
          <div className="akai-screen-hit"><b>{preset.toUpperCase()}</b><small>{bpm} BPM · OCT {octave}</small></div>
          <div className="akai-pad-hit-grid">{PAD_NAMES.map((name,i)=><button key={name} className={pads.includes(i)?'hit':''} title={name} aria-label={name} onPointerDown={e=>{e.preventDefault();playPad(bank==='A'?i:(i+4)%8)}}><span>{i+1}</span></button>)}</div>
          <div className="akai-knob-hit-grid">
            {[{name:'VOLUME',value:volume,set:setVolume},{name:'FILTER',value:filter,set:setFilter},{name:'ATTACK',value:attack,set:setAttack},{name:'RELEASE',value:release,set:setRelease},{name:'REVERB',value:reverb,set:setReverb},{name:'TONE',value:filter,set:setFilter},{name:'SEND',value:35,set:()=>{}},{name:'PAN',value:50,set:()=>{}}].map((k,i)=><label key={k.name} title={k.name}><input aria-label={k.name} type="range" min="0" max="100" value={k.value} onChange={e=>k.set(+e.target.value)}/><span>{k.name}</span></label>)}
          </div>
          <div className="akai-keyboard-hit">
            {white.map(k=><div key={k.midi} className={'akai-white-hit'+(active.includes(k.midi)?' pressed':'')} aria-label={k.name} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);noteOn(k.midi)}} onPointerUp={()=>noteOff(k.midi)} onPointerLeave={e=>{if(e.buttons)noteOff(k.midi)}} />)}
            {keys.filter(k=>k.name.includes('#')).map(k=>{const wi=white.findIndex(w=>w.midi>k.midi);return <div key={k.midi} className={'akai-black-hit'+(active.includes(k.midi)?' pressed':'')} style={{left:((wi+.0)*(100/15))+'%'}} aria-label={k.name} onPointerDown={e=>{e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);noteOn(k.midi)}} onPointerUp={()=>noteOff(k.midi)} onPointerLeave={e=>{if(e.buttons)noteOff(k.midi)}}/>})}
          </div>
        </div>
      </div></section>
    <section className="bottom-grid"><div className="record-panel"><div className="panel-heading"><div><span className="section-index">02</span><h2>SESSION RECORDER</h2><span className="panel-sub">CAPTURE YOUR PERFORMANCE</span></div><span className={'record-status '+(recording?'recording':'')}>{recording?'● RECORDING':'● STANDBY'}</span></div><div className="recorder-body"><div className="timer">{time(elapsed)}</div><div className="waveform">{Array.from({length:46},(_,i)=><i key={i} style={{height:(10+((i*17+Math.sin(i*2.3)*15)%34))+'px'}}/>)}</div><div className="transport"><button className="rec-button" onClick={recording?stopRec:startRec}><span/></button><button className="transport-btn" onClick={playing?stopPlayback:playRec} disabled={!events.length}>{playing?'Ⅱ':'▶'} PLAY</button><button className="transport-btn" onClick={()=>{stopPlayback();setEvents([]);recorded.current=[];setElapsed(0)}}>↺ CLEAR</button><button className="transport-btn export-btn" onClick={download} disabled={!events.length}>↓ EXPORT</button></div><div className="rec-foot"><span>{events.length} EVENTS CAPTURED</span><span>{events.length?'SESSION READY':'PRESS RECORD TO BEGIN'}</span></div></div></div>
    <div className="settings-panel"><div className="panel-heading"><div><span className="section-index">03</span><h2>SOUND DESIGN</h2><span className="panel-sub">SHAPE YOUR OUTPUT</span></div></div><div className="sound-controls">{[{name:'OUTPUT LEVEL',v:volume,set:setVolume},{name:'LOW-PASS FILTER',v:filter,set:setFilter},{name:'REVERB MIX',v:reverb,set:setReverb}].map(k=><ReactSlider key={k.name} {...k}/>)}<div className="hint-box">TIP <span>Use your computer keyboard to play notes. The keys are mapped across two octaves.</span></div></div></div></section>
    <footer><span>© 2026 J-AUDIO STUDIO</span><span>MADE TO MAKE SOUND <b>✳</b></span><span>WEB AUDIO ENGINE · V 1.0</span></footer>
  </main>
}
function ReactSlider({name,v,set}){return <><label>{name}<b>{v}%</b></label><input type="range" min="0" max="100" value={v} onChange={e=>set(+e.target.value)}/></>}
