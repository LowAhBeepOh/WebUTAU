/* Basic piano roll scaffold — vanilla JS
   - Draw grid
   - Add notes by clicking
   - Simple play (sine fallback)
*/

const canvas = document.getElementById('piano-roll');
const ctx = canvas.getContext('2d');
let DPR = window.devicePixelRatio || 1;

const state = {
  pixelsPerBeat: 80,
  beatsPerMeasure: 4,
  totalBeats: 32,
  noteHeight: 28,
  lowestMidi: 48, // C3
  highestMidi: 84, // C6
  notes: [],
  transport: { playing: false, cursorBeat: 0 }
};

function resizeCanvas(){
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.floor(rect.width * DPR);
  canvas.height = Math.floor(rect.height * DPR);
  canvas.style.width = rect.width + 'px';
  canvas.style.height = rect.height + 'px';
  ctx.setTransform(DPR,0,0,DPR,0,0);
  draw();
}

function drawGrid(){
  const w = canvas.width / DPR;
  const h = canvas.height / DPR;
  ctx.clearRect(0,0,w,h);
  // horizontal lines (pitches)
  const rows = (state.highestMidi - state.lowestMidi + 1);
  const rh = h / rows;
  for(let i=0;i<=rows;i++){
    ctx.fillStyle = i%12===0 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.02)';
    ctx.fillRect(0,i*rh, w, 1);
  }
  // vertical beat lines
  const totalPixels = state.totalBeats * state.pixelsPerBeat;
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.beginPath();
  for(let b=0;b<=state.totalBeats;b++){
    const x = b * state.pixelsPerBeat + 0.5;
    ctx.moveTo(x,0);
    ctx.lineTo(x,h);
  }
  ctx.stroke();
}

function drawNotes(){
  const h = canvas.height/DPR;
  const rows = (state.highestMidi - state.lowestMidi + 1);
  const rh = h / rows;

  for(const n of state.notes){
    const x = n.start * state.pixelsPerBeat;
    const y = (state.highestMidi - n.midi) * rh;
    const w = Math.max(8, n.dur * state.pixelsPerBeat);
    ctx.fillStyle = '#2d9cdb';
    roundRect(ctx, x+1, y+2, w-2, rh-4, 3);
    ctx.fillStyle = '#fff';
    ctx.font = '11px sans-serif';
    ctx.fillText(n.lyric || '', x+6, y + rh/2 + 4);
  }
}

function draw(){
  drawGrid();
  drawNotes();
}

function roundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);
  ctx.arcTo(x,y,x+w,y,r);
  ctx.closePath();
  ctx.fill();
}

function canvasToBeat(x){
  return x / state.pixelsPerBeat;
}
function canvasToMidi(y){
  const h = canvas.height / DPR;
  const rows = (state.highestMidi - state.lowestMidi + 1);
  const rh = h / rows;
  const row = Math.floor(y / rh);
  return state.highestMidi - row;
}

// --- interactions: selection, dragging, resizing, deletion ---
state.selectedIndex = -1;
let drag = null;

function getNoteRect(n){
  const h = canvas.height/DPR;
  const rows = (state.highestMidi - state.lowestMidi + 1);
  const rh = h / rows;
  return {
    x: n.start * state.pixelsPerBeat,
    y: (state.highestMidi - n.midi) * rh,
    w: Math.max(8, n.dur * state.pixelsPerBeat),
    h: rh
  };
}

function hitTest(x,y){
  const h = canvas.height/DPR;
  const rows = (state.highestMidi - state.lowestMidi + 1);
  const rh = h / rows;
  for(let i = state.notes.length -1; i>=0; i--){
    const n = state.notes[i];
    const r = getNoteRect(n);
    if(x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h){
      if(x <= r.x + 8) return {idx:i, part:'left'};
      if(x >= r.x + r.w - 8) return {idx:i, part:'right'};
      return {idx:i, part:'body'};
    }
  }
  return null;
}

function snapBeat(b){ return Math.max(0, Math.round(b * 4) / 4); }

canvas.addEventListener('mousedown', (ev)=>{
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  const hit = hitTest(x,y);
  const beat = canvasToBeat(x);

  // double-click to directly edit lyric
  if(ev.detail === 2 && hit){
    state.selectedIndex = hit.idx;
    updateInspector();
    lyricInput.focus();
    lyricInput.select();
    ev.preventDefault();
    return;
  }

  if(hit){
    state.selectedIndex = hit.idx;
    updateInspector();
    const note = state.notes[hit.idx];
    if(hit.part === 'left'){
      drag = {type:'resize-left', idx: hit.idx, startBeat: note.start, dur: note.dur, startX: beat};
    } else if(hit.part === 'right'){
      drag = {type:'resize-right', idx: hit.idx, startBeat: note.start, dur: note.dur, startX: beat};
    } else {
      drag = {type:'drag', idx: hit.idx, offset: beat - note.start};
    }
    canvas.style.cursor = 'grabbing';
  } else {
    // create new note and start dragging it
    const midi = canvasToMidi(y);
    const newNote = { start: Math.floor(beat), dur: 1, midi, lyric: '' };
    state.notes.push(newNote);
    state.selectedIndex = state.notes.length - 1;
    drag = {type:'drag', idx: state.selectedIndex, offset: 0};
    updateInspector();
  }
  draw();
  ev.preventDefault();
});

canvas.addEventListener('mousemove', (ev)=>{
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  const beat = canvasToBeat(x);
  if(drag){
    const note = state.notes[drag.idx];
    if(!note) return;
    if(drag.type === 'drag'){
      const newStart = snapBeat(beat - drag.offset);
      note.start = Math.max(0, Math.min(newStart, state.totalBeats - 0.25));
      const newMidi = canvasToMidi(y);
      note.midi = Math.max(state.lowestMidi, Math.min(state.highestMidi, newMidi));
    } else if(drag.type === 'resize-left'){
      const delta = snapBeat(beat - drag.startX);
      let newStart = snapBeat(drag.startBeat + delta);
      let newDur = snapBeat(drag.dur - (newStart - drag.startBeat));
      if(newDur < 0.25){ newDur = 0.25; newStart = drag.startBeat + (drag.dur - newDur); }
      if(newStart < 0) newStart = 0;
      note.start = newStart;
      note.dur = newDur;
    } else if(drag.type === 'resize-right'){
      const delta = snapBeat(beat - drag.startX);
      let newDur = snapBeat(Math.max(0.25, drag.dur + delta));
      if(note.start + newDur > state.totalBeats) newDur = state.totalBeats - note.start;
      note.dur = newDur;
    }
    updateInspector();
    draw();
  } else {
    const hit = hitTest(x,y);
    if(hit){
      if(hit.part === 'left' || hit.part === 'right') canvas.style.cursor = 'ew-resize';
      else canvas.style.cursor = 'grab';
    } else {
      canvas.style.cursor = 'default';
    }
  }

  // pitch edit hover cursor
  if(pitchEditMode && state.selectedIndex >= 0){
    const note = state.notes[state.selectedIndex];
    if(note){
      // check if near a pitch point
      if(note.pitch){
        for(const p of note.pitch){
          const s = pointScreenPos(note,p);
          const dx = x - s.x, dy = y - s.y;
          if(Math.hypot(dx,dy) < 8){ canvas.style.cursor = 'pointer'; return; }
        }
      }
    }
  }
});

window.addEventListener('mouseup', ()=>{
  if(drag){ drag = null; canvas.style.cursor = 'default'; }
});

function drawNotes(){
  const h = canvas.height/DPR;
  const rows = (state.highestMidi - state.lowestMidi + 1);
  const rh = h / rows;

  for(let i=0;i<state.notes.length;i++){
    const n = state.notes[i];
    const x = n.start * state.pixelsPerBeat;
    const y = (state.highestMidi - n.midi) * rh;
    const w = Math.max(8, n.dur * state.pixelsPerBeat);
    if(i === state.selectedIndex){
      ctx.fillStyle = '#4cc3ff';
      roundRect(ctx, x+1, y+2, w-2, rh-4, 3);
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x+1, y+2, w-2, rh-4);
      // draw handles
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x-1, y + rh/2 - 6, 6, 12);
      ctx.fillRect(x + w -5, y + rh/2 - 6, 6, 12);
    } else {
      ctx.fillStyle = '#2d9cdb';
      roundRect(ctx, x+1, y+2, w-2, rh-4, 3);
    }
    // draw lyric
    ctx.fillStyle = '#fff';
    ctx.font = '11px sans-serif';
    ctx.fillText(n.lyric || '', x+6, y + rh/2 + 4);

    // continuation visual for '+' (shows previous touching lyric)
    if(n.lyric === '+'){
      const prev = state.notes[i-1];
      if(prev && Math.abs((prev.start + prev.dur) - n.start) < 1e-6){
        ctx.fillStyle = '#b0b0b0';
        ctx.font = '10px sans-serif';
        ctx.fillText('(' + (prev.lyric || '') + ')', x + 26, y + rh/2 + 4);
        ctx.font = '11px sans-serif';
      }
    }

    // draw pitch curve for selected note (and optionally for others)
    if(n.pitch && (i === state.selectedIndex || false)){
      drawPitchCurve(n);
    }
  }
}

// inspector binding
const lyricInput = document.getElementById('note-lyric');
const deleteBtn = document.getElementById('delete-note');
const selectedPanel = document.getElementById('selected-panel');
const noSelection = document.getElementById('no-selection');

function updateInspector(){
  if(state.selectedIndex >= 0 && state.notes[state.selectedIndex]){
    const n = state.notes[state.selectedIndex];
    selectedPanel.classList.add('active');
    noSelection.classList.add('hidden');
    lyricInput.value = n.lyric || '';
    document.getElementById('note-start').textContent = n.start;
    document.getElementById('note-dur').textContent = n.dur;
    document.getElementById('note-midi').textContent = n.midi;
    // sample preview
    const info = getSampleInfo(n.lyric, state.selectedIndex);
    document.getElementById('note-sample').textContent = info ? (info.alias || info.filename) : 'None';
  } else {
    selectedPanel.classList.remove('active');
    noSelection.classList.remove('hidden');
  }
}

lyricInput.addEventListener('input', ()=>{
  if(state.selectedIndex >= 0){
    state.notes[state.selectedIndex].lyric = lyricInput.value;
    updateInspector();
    draw();
  }
});

// Enter to commit and create next note after the selected note
lyricInput.addEventListener('keydown', (ev)=>{
  if(ev.key === 'Enter' && state.selectedIndex >= 0){
    const cur = state.notes[state.selectedIndex];
    // create next note one beat after current end
    const newStart = Math.ceil(cur.start + cur.dur);
    const newNote = { start: newStart, dur: 1, midi: cur.midi, lyric: '' };
    state.notes.push(newNote);
    state.selectedIndex = state.notes.length - 1;
    updateInspector();
    draw();
    ev.preventDefault();
  } else if(ev.key === 'Escape'){
    lyricInput.blur();
  }
});

// play note sample preview
const playSampleBtn = document.getElementById('play-sample');
playSampleBtn.addEventListener('click', ()=>{
  if(state.selectedIndex < 0) return;
  const n = state.notes[state.selectedIndex];
  const info = getSampleInfo(n.lyric, state.selectedIndex);
  if(info && info.buffer){
    const t = audioCtx.currentTime + 0.02;
    const dur = Math.min(n.dur * 0.5, info.buffer.duration - ((info.params && info.params.offset) ? (info.params.offset/1000) : 0));
    const src = audioCtx.createBufferSource();
    src.buffer = info.buffer;
    src.connect(audioCtx.destination);
    const offset = (info.params && info.params.offset) ? (info.params.offset/1000) : 0;
    src.start(t, offset);
    src.stop(t + dur + 0.02);
  } else {
    // fallback sine
    playNote(n.midi, n.dur * 0.5);
  }
});

deleteBtn.addEventListener('click', ()=>{
  if(state.selectedIndex >= 0){
    state.notes.splice(state.selectedIndex, 1);
    state.selectedIndex = -1;
    updateInspector();
    draw();
  }
});

window.addEventListener('keydown', (ev)=>{
  if((ev.key === 'Delete' || ev.key === 'Backspace') && state.selectedIndex >= 0){
    state.notes.splice(state.selectedIndex, 1);
    state.selectedIndex = -1;
    updateInspector();
    draw();
  }
});

// pitch editing state
let pitchEditMode = false;
let pitchDrag = null;

function pointScreenPos(note, p){
  // p: {pos: normalized 0..1, cents}
  const r = getNoteRect(note);
  const x = r.x + p.pos * r.w;
  const y = r.y + r.h/2 - (p.cents/200) * r.h; // cents -> vertical displacement
  return {x,y};
}

function drawPitchCurve(note){
  const r = getNoteRect(note);
  if(!note.pitch) note.pitch = [{pos:0,cents:0},{pos:1,cents:0}];
  const pts = note.pitch.slice().sort((a,b)=>a.pos-b.pos);
  ctx.beginPath();
  for(let i=0;i<pts.length;i++){
    const s = pointScreenPos(note, pts[i]);
    if(i===0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  }
  ctx.strokeStyle = 'rgba(255,239,127,0.95)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // points
  for(let i=0;i<pts.length;i++){
    const s = pointScreenPos(note, pts[i]);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 4, 0, Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke();
  }
}

// voicebank data
const voicebank = {
  oto: {}, // alias -> {file, params}
  charmap: {}, // character -> alias
  files: {}, // filename -> File
  buffers: {} // filename -> AudioBuffer
};

function setVoicebankStatus(text){
  document.getElementById('voicebank-status').textContent = text;
}

function parseOto(text){
  const lines = text.split(/\r?\n/);
  for(const ln of lines){
    const line = ln.trim();
    if(!line || line.startsWith(';')) continue;
    const eq = line.indexOf('=');
    if(eq === -1) continue;
    const filename = line.substring(0, eq).trim();
    const rest = line.substring(eq+1).split(',').map(s=>s.trim());
    const alias = rest[0] || filename;
    // oto params: alias, offset, consonant, cutoff, preutterance, overlap
    const params = {
      offset: parseFloat(rest[1]) || 0,
      consonant: parseFloat(rest[2]) || 0,
      cutoff: parseFloat(rest[3]) || 0,
      preutter: parseFloat(rest[4]) || 0,
      overlap: parseFloat(rest[5]) || 0
    };
    voicebank.oto[alias] = { file: filename, params };
    // also store lowercase alias for easier lookup
    voicebank.oto[alias.toLowerCase()] = voicebank.oto[alias];
  }
}

function parseCharacter(text){
  const lines = text.split(/\r?\n/);
  for(const ln of lines){
    const line = ln.trim();
    if(!line || line.startsWith('#') || line.startsWith(';')) continue;
    const eq = line.indexOf('=');
    if(eq === -1) continue;
    const key = line.substring(0,eq).trim();
    const val = line.substring(eq+1).trim();
    if(key) voicebank.charmap[key] = val;
  }
}

async function loadVoicebank(files){
  setVoicebankStatus('Loading...');
  const encSel = document.getElementById('vb-encoding').value;
  const encoding = encSel === 'shift_jis' ? 'shift_jis' : 'utf-8';
  // reset
  voicebank.oto = {}; voicebank.charmap = {}; voicebank.files = {}; voicebank.buffers = {};

  const audioDecodes = [];
  for(const f of files){
    const name = f.name;
    voicebank.files[name] = f;
    const low = name.toLowerCase();
    if(low.endsWith('.wav') || low.endsWith('.mp3') || low.endsWith('.ogg')){
      const bufP = f.arrayBuffer().then(ab => audioCtx.decodeAudioData(ab)).then(buffer => { voicebank.buffers[name] = buffer; });
      audioDecodes.push(bufP);
    } else if(low === 'oto.ini'){
      const ab = await f.arrayBuffer();
      const txt = new TextDecoder(encoding).decode(ab);
      parseOto(txt);
    } else if(low === 'character.txt'){
      const ab = await f.arrayBuffer();
      const txt = new TextDecoder(encoding).decode(ab);
      parseCharacter(txt);
    } else {
      // ignore other files for now
    }
  }
  await Promise.all(audioDecodes);
  const sampleCount = Object.keys(voicebank.buffers).length;
  const otoCount = Object.keys(voicebank.oto).length / 2; // because we duplicated lowercase
  const charCount = Object.keys(voicebank.charmap).length;
  setVoicebankStatus(`Loaded ${sampleCount} samples, ${otoCount} oto entries, ${charCount} chars`);
  updateInspector();
}

function getSampleInfo(lyric, idx){
  // returns {buffer, alias, filename, params}
  if(!lyric) return null;
  if(lyric === '+'){
    const prev = state.notes[idx-1];
    const cur = state.notes[idx];
    if(prev && Math.abs((prev.start + prev.dur) - cur.start) < 1e-6){
      return getSampleInfo(prev.lyric, idx-1);
    }
    return null;
  }
  const q = lyric.trim();
  // 1) exact alias
  if(voicebank.oto[q]){
    const entry = voicebank.oto[q];
    const fname = entry.file;
    return { buffer: voicebank.buffers[fname] || null, alias: q, filename: fname, params: entry.params };
  }
  // case-insensitive alias
  if(voicebank.oto[q.toLowerCase()]){
    const entry = voicebank.oto[q.toLowerCase()];
    const fname = entry.file;
    return { buffer: voicebank.buffers[fname] || null, alias: q.toLowerCase(), filename: fname, params: entry.params };
  }
  // 2) character map
  if(voicebank.charmap[q]){
    const alias = voicebank.charmap[q];
    if(voicebank.oto[alias]){
      const entry = voicebank.oto[alias];
      return { buffer: voicebank.buffers[entry.file] || null, alias, filename: entry.file, params: entry.params };
    }
    if(voicebank.oto[alias.toLowerCase()]){
      const entry = voicebank.oto[alias.toLowerCase()];
      return { buffer: voicebank.buffers[entry.file] || null, alias: alias.toLowerCase(), filename: entry.file, params: entry.params };
    }
  }
  // 3) try filename match (strip extension)
  for(const fn of Object.keys(voicebank.buffers)){
    const base = fn.replace(/\.[^.]+$/, '');
    if(base.toLowerCase() === q.toLowerCase()) return { buffer: voicebank.buffers[fn], alias: base, filename: fn, params: null };
  }
  return null;
}

function findSampleForLyric(lyric, idx){
  const info = getSampleInfo(lyric, idx);
  return info ? info.buffer : null;
}

// hook file input
document.getElementById('vb-import').addEventListener('change', (e)=>{
  const files = Array.from(e.target.files);
  loadVoicebank(files).catch(err=>{ console.error(err); setVoicebankStatus('Error loading'); });
});

// pitch edit toggle
document.getElementById('pitch-toggle').addEventListener('click', ()=>{
  pitchEditMode = !pitchEditMode;
  document.getElementById('pitch-mode').textContent = 'Mode: ' + (pitchEditMode ? 'Edit' : 'Off');
});
window.addEventListener('keydown', (ev)=>{
  if(ev.key === 'p'){
    pitchEditMode = !pitchEditMode;
    document.getElementById('pitch-mode').textContent = 'Mode: ' + (pitchEditMode ? 'Edit' : 'Off');
  }
});

// pitch point interactions (augment existing mouse handlers)
canvas.addEventListener('mousedown', (ev)=>{
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  const beat = canvasToBeat(x);
  const hit = hitTest(x,y);
  if(pitchEditMode && state.selectedIndex >= 0 && state.notes[state.selectedIndex]){
    const note = state.notes[state.selectedIndex];
    // check near an existing point
    let found = null;
    if(note.pitch){
      for(let i=0;i<note.pitch.length;i++){
        const p = note.pitch[i];
        const s = pointScreenPos(note,p);
        const dx = x - s.x, dy = y - s.y;
        if(Math.hypot(dx,dy) < 8){ found = i; break; }
      }
    }
    if(found !== null){
      pitchDrag = {idx: state.selectedIndex, point: found, startY: y};
      return ev.preventDefault();
    }
    // add point if clicked inside note
    if(hit && hit.idx === state.selectedIndex && hit.part !== 'left' && hit.part !== 'right'){
      const r = getNoteRect(note);
      const rel = (x - r.x) / r.w;
      const pos = Math.max(0, Math.min(1, rel));
      const cents = 0;
      note.pitch = (note.pitch || []).concat([{pos,cents}]);
      note.pitch.sort((a,b)=>a.pos-b.pos);
      draw();
      return ev.preventDefault();
    }
  }
  // otherwise normal behavior (handled above by previous handlers) - let it continue
});

canvas.addEventListener('mousemove', (ev)=>{
  if(pitchDrag){
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const note = state.notes[pitchDrag.idx];
    const r = getNoteRect(note);
    const rel = (x - r.x) / r.w;
    const pos = Math.max(0, Math.min(1, rel));
    const cents = -((y - (r.y + r.h/2)) / r.h) * 200; // inverse to earlier mapping
    note.pitch[pitchDrag.point].pos = pos;
    note.pitch[pitchDrag.point].cents = cents;
    note.pitch.sort((a,b)=>a.pos-b.pos);
    draw();
    ev.preventDefault();
  }
});
window.addEventListener('mouseup', ()=>{ if(pitchDrag) { pitchDrag = null; } });

// helper: compute frequency multiplier for cents
function centsToRate(cents){ return Math.pow(2, cents/1200); }

// scheduled playback with pitch curves and optional sample use
function playAll(){
  if(state.transport.playing) return;
  state.transport.playing = true;
  document.getElementById('status').textContent = 'Playing';
  const now = audioCtx.currentTime;
  for(let i=0;i<state.notes.length;i++){
    const n = state.notes[i];
    const t = now + n.start * 0.5; // 120bpm
    const dur = n.dur * 0.5;
    const info = getSampleInfo(n.lyric, i);
    const pts = (n.pitch || [{pos:0,cents:0},{pos:1,cents:0}]).slice().sort((a,b)=>a.pos-b.pos);
    if(info && info.buffer){
      const src = audioCtx.createBufferSource();
      src.buffer = info.buffer;
      src.connect(audioCtx.destination);
      // set initial playbackRate and ramp according to pitch points
      src.playbackRate.setValueAtTime(1, t);
      for(const p of pts){
        const timeAt = t + p.pos * dur;
        const rate = centsToRate(p.cents);
        src.playbackRate.linearRampToValueAtTime(rate, timeAt);
      }
      let offset = (info.params && info.params.offset) ? (info.params.offset/1000) : 0;
      const preutter = (info.params && info.params.preutter) ? (info.params.preutter/1000) : 0;
      let startAt = t - preutter;
      if(startAt < audioCtx.currentTime + 0.01){
        // if start time is in the past, shift offset forward so playback begins now
        const delta = (audioCtx.currentTime + 0.01) - startAt;
        offset += delta;
        startAt = audioCtx.currentTime + 0.01;
      }
      src.start(startAt, offset);
      src.stop(t + dur + 0.05);
    } else {
      // sine oscillator with frequency ramps
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(midiToFreq(n.midi), t);
      g.gain.value = 0.0001;
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t);
      g.gain.exponentialRampToValueAtTime(0.2, t+0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      for(const p of pts){
        const timeAt = t + p.pos * dur;
        const f = midiToFreq(n.midi) * centsToRate(p.cents);
        o.frequency.linearRampToValueAtTime(f, timeAt);
      }
      o.stop(t + dur + 0.05);
    }
  }
  setTimeout(()=>{
    state.transport.playing = false;
    document.getElementById('status').textContent = 'Ready';
  }, state.totalBeats * 500 + 500);
}

// attach to play button (replace previous binding)
document.getElementById('play-btn').addEventListener('click', ()=>{
  if(audioCtx.state === 'suspended') audioCtx.resume();
  playAll();
});

// init
resizeCanvas();
initPianoKeys();
draw();

// note: '+' continuation behavior: if a note's lyric is a single '+' it inherits the previous touching note's lyric

