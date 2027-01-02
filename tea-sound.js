'use strict';
// End-of-steep signal. The bowl is a CC0 recording by Joseph Sardin, BigSoundBank no. 1110, trimmed and made louder.
const TeaSound=(()=>{
  const KINDS=[['bowl','Поющая чаша'],['beep','Короткий сигнал'],['off','Без звука']];
  let ctx,bowl,loading,current;
  const context=()=>ctx ||= new (window.AudioContext||window.webkitAudioContext)();
  // Decoding works before the browser lets the page play, so the first signal is not late.
  const load=()=>loading ||= fetch('singing-bowl.mp3').then(r=>{if(!r.ok)throw Error();return r.arrayBuffer();})
    .then(b=>new Promise((done,fail)=>context().decodeAudioData(b,done,fail))).then(b=>{bowl=b;}).catch(()=>{loading=null;});
  function unlock(){
    try{const c=context();load();if(c.state!=='running')c.resume().catch(()=>{});}catch{}
  }
  function stop(){try{current?.stop();}catch{}current=null;}
  function ring(c,kind){
    stop();
    if(kind==='bowl'&&bowl){
      const source=c.createBufferSource();source.buffer=bowl;source.connect(c.destination);source.start();current=source;
      return 'bowl';
    }
    const osc=c.createOscillator(),gain=c.createGain();
    osc.frequency.value=880;gain.gain.setValueAtTime(.8,c.currentTime);gain.gain.exponentialRampToValueAtTime(.001,c.currentTime+1.2);
    osc.connect(gain);gain.connect(c.destination);osc.start();osc.stop(c.currentTime+1.2);current=osc;
    return 'beep';
  }
  // Resolves to the sound actually played, or '' when the browser does not allow it. A late signal is dropped.
  async function play(kind='bowl'){
    if(kind==='off')return '';
    try{
      const c=context(),wait=ms=>new Promise(r=>setTimeout(r,ms));
      if(c.state!=='running')await Promise.race([c.resume(),wait(1500)]);
      if(c.state!=='running')return '';
      if(kind==='bowl'&&!bowl)await Promise.race([load(),wait(1500)]);
      return ring(c,kind);
    }catch{return '';}
  }
  return {KINDS,unlock,play,stop};
})();
