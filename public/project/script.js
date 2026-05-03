// SCAM TEMPLATES
// ═══════════════════════════════════════════════════════
const TEMPLATES = {
  amazon: `Hello, this is the Amazon Fraud Department. We have detected a suspicious transaction on your account for £849.99 for an iPhone 15. This is urgent. If you did not authorise this payment, you must act now. Do not hang up. We need to verify your bank account details immediately to cancel this order. Please do not tell anyone about this call as it is a security matter. You will need to provide your sort code and account number to our representative right now, or the charge will be processed within the hour.`,

  hmrc: `This is HMRC, the tax authority. You have outstanding tax arrears and we have issued a warrant for your arrest. This is your final notice. Legal action will begin immediately unless you pay the penalty today. To avoid prosecution, you must purchase gift cards to the value of £2,000 and read us the codes. Do not contact your bank or speak to anyone about this. Our officers are en route to your address. However, if you pay now, we can cancel the fine and close the case immediately.`,

  grandchild: `Gran, it's me, I'm in trouble. Please don't tell mum and dad, this is between us. I've been in an accident and I'm in hospital. I need money urgently, right now, today only. A friend of mine, he's a police officer, he'll come to your house to collect the cash. Do not tell anyone. First you need to get the cash from the bank, then after that wait at home, also make sure you have the right amount. It's an emergency, please act now. Do not speak to anyone else about this, keep this confidential.`,

  microsoft: `Hello, I am calling from Microsoft headquarters. We have detected a virus on your computer. This is a critical security alert. Your account has been suspended due to suspicious activity. You must act immediately. I need you to give me remote access to your computer right now. Do not contact anyone. After that, we will need to verify your bank account details to ensure the hackers have not stolen your information. Stay on the line. There are multiple violations on your system and various charges may apply. This is time sensitive. Do not hang up or the damage will be permanent.`,

  bank: `Good morning, I'm calling from the fraud department at Barclays Bank. We have detected suspicious activity on your account. Your account has been frozen due to an unauthorised wire transfer. To protect yourself, you must verify your account immediately. I will need your online banking password and your memorable information. Do not hang up and do not contact anyone. Additionally, we may need to move your funds to a safe account. First you need to confirm your details, then after that we will issue you a new card. This is urgent and time sensitive, please act now or your savings may be at risk.`
};

// ═══════════════════════════════════════════════════════
// AUDIO MODE STATE
// ═══════════════════════════════════════════════════════
let audioMode = 'clip'; // 'clip' | 'mic'
let transcript = '';

// STT (Web Speech API) state
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const sttSupported = !!SpeechRecognition;
let recognition = null;
let recognitionActive = false;

function setAudioMode(mode) {
  audioMode = mode;

  document.getElementById('modeTabClip').classList.toggle('active', mode === 'clip');
  document.getElementById('modeTabMic').classList.toggle('active', mode === 'mic');

  const clipChan = document.getElementById('clipChannel');
  const micChan = document.getElementById('micChannel');
  const sysNote = document.getElementById('sysAudioNote');

  if (mode === 'clip') {
    clipChan.classList.add('visible');
    micChan.classList.remove('visible');
    sysNote.classList.add('visible');
  } else {
    clipChan.classList.remove('visible');
    micChan.classList.add('visible');
    sysNote.classList.remove('visible');
  }

  // Stop any active recording when switching
  stopAllAudio();
}

// ─── FILE UPLOAD / TRANSCRIPTION (clip mode) ─────────
let loadedAudioFile    = null;   // File object
let loadedAudioBase64  = null;   // base64 string
let loadedAudioMime    = null;   // mime type
let isTranscribing     = false;

// ── Drag-and-drop handlers ──
function handleDragOver(e) {
  e.preventDefault();
  document.getElementById('fileDropzone').classList.add('dragover');
}
function handleDragLeave(e) {
  document.getElementById('fileDropzone').classList.remove('dragover');
}
function handleFileDrop(e) {
  e.preventDefault();
  document.getElementById('fileDropzone').classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file) loadAudioFile(file);
}
function handleFileSelect(e) {
  const file = e.target.files[0];
  if (file) loadAudioFile(file);
}

// ── Load a file into the player and prepare base64 ──
function loadAudioFile(file) {
  const allowed = ['audio/mpeg','audio/mp3','audio/wav','audio/ogg','audio/mp4','audio/x-m4a','audio/webm','video/mp4','video/webm'];
  const ext = file.name.split('.').pop().toLowerCase();
  const allowedExt = ['mp3','wav','ogg','m4a','mp4','webm'];
  if (!allowed.includes(file.type) && !allowedExt.includes(ext)) {
    showNotification('⚠ Unsupported file type. Use MP3, WAV, OGG, M4A, MP4, or WEBM.');
    return;
  }

  loadedAudioFile = file;

  // Resolve MIME type
  const mimeMap = { mp3:'audio/mpeg', wav:'audio/wav', ogg:'audio/ogg', m4a:'audio/mp4', mp4:'audio/mp4', webm:'audio/webm' };
  loadedAudioMime = file.type && file.type !== 'application/octet-stream' ? file.type : (mimeMap[ext] || 'audio/mpeg');

  // Show player
  const player = document.getElementById('audioPlayer');
  const url = URL.createObjectURL(file);
  player.src = url;

  // Show file info bar
  document.getElementById('loadedFileName').textContent = file.name;
  document.getElementById('loadedFileSize').textContent = formatFileSize(file.size);
  document.getElementById('fileLoadedBar').style.display = 'block';

  // Update dropzone to show loaded state
  document.getElementById('dropzoneIcon').textContent = '✅';
  document.getElementById('dropzoneTitle').textContent = file.name;
  document.getElementById('dropzoneSub').textContent = 'File loaded — hit TRANSCRIBE to analyse';
  document.getElementById('browseBtn').textContent = 'CHANGE FILE';

  // Read as base64
  const reader = new FileReader();
  reader.onload = (e) => {
    const dataUrl = e.target.result;
    loadedAudioBase64 = dataUrl.split(',')[1]; // strip data:...;base64, prefix
    setClipStatus('READY', '');
    showNotification('✅ File loaded: ' + file.name + ' — click TRANSCRIBE to analyse.');
  };
  reader.readAsDataURL(file);
}

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

// ── Whisper.js in-browser transcription (no API key, no server round-trip) ──
// Uses @xenova/transformers to run OpenAI Whisper entirely in the browser via
// WebAssembly. The model (~40 MB) is downloaded once and cached by the browser.
//
// KEY FIXES vs previous version:
//  1. OfflineAudioContext resamples to exactly 16 kHz — AudioContext({ sampleRate })
//     is unreliable; many browsers decode at the file's original rate and ignore
//     the hint, causing Whisper to hear time-stretched/compressed audio.
//  2. return_timestamps: true is required for chunked long-audio processing.
//     Without it Transformers.js only processes the very first 30-second window
//     and discards the rest — which is why only one mid-call line appeared.
//  3. Result is assembled by joining all chunk texts in order.

let _whisperPipeline = null;

async function loadWhisperModel(onProgress) {
  if (_whisperPipeline) return _whisperPipeline;

  const { pipeline, env } = await import(
    'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2'
  );

  // Single-threaded WASM — no SharedArrayBuffer requirement, works in all contexts
  env.backends.onnx.wasm.numThreads = 1;

  _whisperPipeline = await pipeline(
    'automatic-speech-recognition',
    'Xenova/whisper-base',   // ~74 MB — better accuracy than tiny, still fast
    { progress_callback: onProgress }
  );

  return _whisperPipeline;
}

// Reliably resample any audio file to 16 kHz mono Float32Array.
// Uses OfflineAudioContext which guarantees the output sample rate — unlike
// AudioContext({ sampleRate }) which is just a hint many browsers ignore.
async function decodeAudioTo16kHz(file) {
  // Step A: decode at the file's native sample rate
  const origCtx = new (window.AudioContext || window.webkitAudioContext)();
  const arrayBuffer = await file.arrayBuffer();
  const origBuffer  = await origCtx.decodeAudioData(arrayBuffer);
  await origCtx.close();

  const TARGET_SR  = 16000;
  const numFrames  = Math.ceil(origBuffer.duration * TARGET_SR);

  // Step B: resample + downmix to mono 16 kHz via OfflineAudioContext
  const offlineCtx = new OfflineAudioContext(
    1,           // output channels (mono)
    numFrames,   // total output frames
    TARGET_SR    // output sample rate — guaranteed, not a hint
  );

  const src = offlineCtx.createBufferSource();
  src.buffer = origBuffer;
  src.connect(offlineCtx.destination);
  src.start(0);

  const rendered = await offlineCtx.startRendering();
  return { pcm: rendered.getChannelData(0), durationSec: origBuffer.duration };
}

async function transcribeLoadedFile() {
  if (!loadedAudioFile || isTranscribing) return;

  isTranscribing = true;
  setClipStatus('TRANSCRIBING…', 'live');
  document.getElementById('fileDropzone').classList.add('transcribing');

  const btn = document.getElementById('transcribeBtn');
  btn.querySelector('.mic-icon').textContent = '⟳';
  btn.querySelector('.mic-txt').textContent = 'WORKING…';
  btn.disabled = true;

  const setStatus = (icon, title, sub) => {
    document.getElementById('dropzoneIcon').textContent  = icon;
    document.getElementById('dropzoneTitle').textContent = title;
    document.getElementById('dropzoneSub').textContent   = sub;
  };

  setStatus('📥', 'Loading Whisper…', 'Preparing in-browser speech model…');
  showSttBar('📥 Loading Whisper speech model — first use downloads ~74 MB, then cached…');

  try {
    // ── Step 1: Load (or reuse cached) Whisper pipeline ──
    const transcriber = await loadWhisperModel((p) => {
      if ((p.status === 'progress' || p.status === 'downloading') && p.total) {
        const pct    = Math.round((p.loaded / p.total) * 100);
        const mbDone = (p.loaded  / 1e6).toFixed(1);
        const mbTot  = (p.total   / 1e6).toFixed(1);
        setStatus('📥', 'Downloading model…', `${mbDone} / ${mbTot} MB — ${pct}%`);
      } else if (p.status === 'ready' || p.status === 'loaded') {
        setStatus('✅', 'Model ready', 'Decoding audio…');
      }
    });

    // ── Step 2: Decode + resample to 16 kHz mono ──
    showSttBar('🎵 Decoding and resampling audio to 16 kHz…');
    setStatus('⟳', 'Decoding audio…', loadedAudioFile.name);

    const { pcm, durationSec } = await decodeAudioTo16kHz(loadedAudioFile);
    const durLabel = durationSec >= 60
      ? `${Math.floor(durationSec / 60)}m ${Math.round(durationSec % 60)}s`
      : `${Math.round(durationSec)}s`;

    showSttBar(`🤖 Running Whisper on ${durLabel} of audio — processing all chunks…`);
    setStatus('🎙', 'Transcribing…', `${durLabel} — Whisper processing all chunks…`);

    // ── Step 3: Transcribe with chunking enabled ──
    // IMPORTANT: return_timestamps MUST be true for chunked processing.
    // Without it, Transformers.js only processes the first window and returns early.
    const result = await transcriber(pcm, {
      sampling_rate:  16000,
      chunk_length_s: 30,   // 30-second windows
      stride_length_s: 5,   // 5-second overlap so words at chunk edges aren't dropped
      language:       'english',
      task:           'transcribe',
      return_timestamps: true,   // ← required for multi-chunk audio
    });

    // ── Step 4: Assemble full transcript from all chunks ──
    let fullText;
    if (result.chunks && result.chunks.length > 0) {
      // Each chunk has { timestamp: [start, end], text: "…" }
      fullText = result.chunks.map(c => c.text).join(' ').replace(/\s+/g, ' ').trim();
    } else {
      // Fallback: single-chunk result
      fullText = (result.text || '').trim();
    }

    if (!fullText) throw new Error('Whisper returned an empty transcript — check the audio contains speech.');

    transcript = fullText;
    document.getElementById('inputText').value = transcript;
    updateCharCount();

    const preview = document.getElementById('livePreview');
    preview.textContent = transcript.substring(0, 160) + (transcript.length > 160 ? '…' : '');
    preview.classList.add('has-text');

    setClipStatus('DONE', 'done');
    setStatus('✅', 'Transcription complete', `${transcript.split(' ').length} words — ${loadedAudioFile.name}`);
    hideSttBar();
    showNotification('✅ Whisper transcription complete — ' + transcript.split(' ').length + ' words detected.');

    setTimeout(() => runScan(), 400);

  } catch (err) {
    console.error('[Transcribe/Whisper]', err);
    setClipStatus('ERROR', '');
    setStatus('❌', 'Transcription failed', err.message || String(err));
    hideSttBar();
    showNotification('⚠ Transcription error: ' + (err.message || err));
  } finally {
    isTranscribing = false;
    btn.querySelector('.mic-icon').textContent = '⟳';
    btn.querySelector('.mic-txt').textContent   = 'TRANSCRIBE';
    btn.disabled = false;
    document.getElementById('fileDropzone').classList.remove('transcribing');
  }
}

function clearLoadedFile() {
  loadedAudioFile   = null;
  loadedAudioBase64 = null;
  loadedAudioMime   = null;

  const player = document.getElementById('audioPlayer');
  player.pause();
  player.src = '';

  document.getElementById('fileLoadedBar').style.display = 'none';
  document.getElementById('dropzoneIcon').textContent = '📂';
  document.getElementById('dropzoneTitle').textContent = 'DROP AUDIO FILE HERE';
  document.getElementById('dropzoneSub').textContent = 'or click to browse · MP3, WAV, OGG, M4A, MP4, WEBM';
  document.getElementById('browseBtn').textContent = 'BROWSE FILES';
  document.getElementById('audioFileInput').value = '';
  setClipStatus('IDLE', '');
}

function setClipStatus(text, cls) {
  const ind = document.getElementById('recIndClip');
  const status = document.getElementById('statusClip');
  if (status) { status.textContent = text; status.className = 'chan-status' + (cls ? ' ' + cls : ''); }
  if (ind) ind.classList.toggle('on', cls === 'live');
}

// Legacy stub — called by setAudioMode / clearAll but no longer used for capture
function setClipUI(active) { setClipStatus(active ? 'LIVE' : (transcript ? 'DONE' : 'IDLE'), active ? 'live' : (transcript ? 'done' : '')); }

// ── AUDIO DEMOS (Web Speech Synthesis → fake call audio) ──
let demoSynth = window.speechSynthesis;
let demoUtterance = null;
let currentlyPlayingDemo = null;

function playDemoAudio(id) {
  // Stop any current demo
  if (currentlyPlayingDemo) {
    demoSynth.cancel();
    const prevBtn = document.querySelector(`.demo-play-btn[data-demo="${currentlyPlayingDemo}"]`);
    if (prevBtn) { prevBtn.innerHTML = '<span>▶</span> PLAY'; prevBtn.classList.remove('playing'); }
    if (currentlyPlayingDemo === id) { currentlyPlayingDemo = null; return; }
  }

  const text = TEMPLATES[id];
  if (!text) return;

  demoUtterance = new SpeechSynthesisUtterance(text);
  demoUtterance.lang = 'en-GB';
  demoUtterance.rate = 1.0;
  demoUtterance.pitch = id === 'hmrc' ? 0.85 : id === 'bank' ? 1.05 : 0.95;

  // Pick a suitable voice if available
  const voices = demoSynth.getVoices();
  const preferred = voices.find(v => v.lang.startsWith('en-GB') && v.name.toLowerCase().includes('male'))
    || voices.find(v => v.lang.startsWith('en-GB'))
    || voices.find(v => v.lang.startsWith('en'));
  if (preferred) demoUtterance.voice = preferred;

  const btn = document.querySelector(`.demo-play-btn[data-demo="${id}"]`);
  if (btn) { btn.innerHTML = '<span>■</span> STOP'; btn.classList.add('playing'); }

  currentlyPlayingDemo = id;

  demoUtterance.onend = () => {
    currentlyPlayingDemo = null;
    if (btn) { btn.innerHTML = '<span>▶</span> PLAY'; btn.classList.remove('playing'); }
  };
  demoUtterance.onerror = () => {
    currentlyPlayingDemo = null;
    if (btn) { btn.innerHTML = '<span>▶</span> PLAY'; btn.classList.remove('playing'); }
  };

  demoSynth.speak(demoUtterance);
}

// Inject template text + immediately run scan (simulates audio demo → scan flow)
function injectDemoAudio(id) {
  if (currentlyPlayingDemo) { demoSynth.cancel(); currentlyPlayingDemo = null; }
  inject(id);
  setTimeout(() => runScan(), 300);
}



async function toggleSystemAudio() {
  if (systemAudioActive) {
    stopSystemAudio();
  } else {
    await startSystemAudio();
  }
}

async function startSystemAudio() {
  if (!sttSupported) {
    showNotification('⚠ Speech recognition not supported in this browser. Use Chrome or Edge.');
    return;
  }

  // Step 1: grab display media — keep video alive (Chrome drops audio if video stops)
  try {
    systemAudioStream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 1, width: 1, height: 1 },
      audio: { echoCancellation: false, noiseSuppression: false, sampleRate: 44100 }
    });
  } catch (err) {
    if (err.name === 'NotAllowedError' || err.name === 'AbortError') return; // user cancelled
    showNotification('⚠ Screen capture failed: ' + err.message);
    return;
  }

  const audioTracks = systemAudioStream.getAudioTracks();
  if (!audioTracks.length) {
    showNotification('⚠ No audio captured. In the share dialog, tick "Share tab audio" or "Share system audio".');
    systemAudioStream.getTracks().forEach(t => t.stop());
    systemAudioStream = null;
    return;
  }

  // Step 2: run STT on microphone simultaneously (Web Speech API limitation)
  systemAudioRecognition = new SpeechRecognition();
  systemAudioRecognition.continuous = true;
  systemAudioRecognition.interimResults = true;
  systemAudioRecognition.lang = 'en-GB';

  systemAudioRecognition.onresult = (e) => {
    let finalChunk = '';
    let interimChunk = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalChunk += t + ' ';
      else interimChunk += t;
    }
    if (finalChunk) {
      transcript += finalChunk;
      document.getElementById('inputText').value = transcript.trim();
      updateCharCount();
    }
    const preview = document.getElementById('livePreview');
    preview.textContent = (transcript + interimChunk).trim() || 'Listening…';
    preview.classList.toggle('has-text', !!(transcript + interimChunk).trim());
  };

  systemAudioRecognition.onerror = (e) => {
    const ignorable = ['aborted', 'no-speech'];
    if (!ignorable.includes(e.error)) {
      showNotification('⚠ STT error: ' + e.error + '. Ensure microphone permission is granted.');
    }
  };

  systemAudioRecognition.onend = () => {
    if (systemAudioActive) {
      try { systemAudioRecognition.start(); } catch (_) {}
    }
  };

  // Stop when user ends the screen share
  audioTracks[0].onended = () => stopSystemAudio();
  systemAudioStream.getVideoTracks().forEach(t => { t.onended = () => stopSystemAudio(); });

  systemAudioActive = true;
  setClipUI(true);
  showSttBar('🖥 Capturing — mic STT active. Speak into your microphone to transcribe.');

  try { systemAudioRecognition.start(); } catch (e) {
    showNotification('⚠ Could not start speech recognition: ' + e.message);
  }
}

function stopSystemAudio() {
  systemAudioActive = false;
  if (systemAudioRecognition) {
    try { systemAudioRecognition.stop(); } catch (_) {}
    systemAudioRecognition = null;
  }
  if (systemMediaRecorder && systemMediaRecorder.state !== 'inactive') {
    try { systemMediaRecorder.stop(); } catch (_) {}
  }
  systemMediaRecorder = null;
  if (systemAudioContext) { try { systemAudioContext.close(); } catch (_) {} systemAudioContext = null; }
  if (systemAudioStream) {
    systemAudioStream.getTracks().forEach(t => t.stop());
    systemAudioStream = null;
  }
  setClipUI(false);
  hideSttBar();
}

// Legacy stub — no longer references micClip (removed with screen capture)
function setClipUI(active) {
  setClipStatus(active ? 'LIVE' : (transcript ? 'DONE' : 'IDLE'), active ? 'live' : (transcript ? 'done' : ''));
}

// ─── MICROPHONE (mic mode) ────────────────────────────
function toggleMic() {
  if (recognitionActive) stopMic();
  else startMic();
}

function startMic() {
  if (!sttSupported) {
    showNotification('⚠ Speech recognition not supported. Please use Chrome or Edge.');
    return;
  }

  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-GB';
  recognitionActive = true;

  recognition.onresult = (e) => {
    let finalChunk = '';
    let interimChunk = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalChunk += t + ' ';
      else interimChunk += t;
    }
    if (finalChunk) {
      transcript += finalChunk;
      document.getElementById('inputText').value = transcript.trim();
      updateCharCount();
    }
    const preview = document.getElementById('livePreview');
    preview.textContent = (transcript + interimChunk).trim() || 'Listening…';
    preview.classList.toggle('has-text', !!(transcript + interimChunk).trim());
  };

  recognition.onerror = (e) => {
    const ignorable = ['aborted', 'no-speech'];
    if (!ignorable.includes(e.error)) {
      console.warn('Mic STT error:', e.error);
      const msgs = {
        'not-allowed':    '⚠ Microphone permission denied. Allow microphone access in your browser and try again.',
        'service-not-allowed': '⚠ Speech recognition not allowed (running in a sandboxed context). Try opening the app directly.',
        'network':        '⚠ Speech recognition needs an internet connection.',
        'audio-capture':  '⚠ No microphone found. Plug one in and try again.',
      };
      showNotification(msgs[e.error] || '⚠ STT error: ' + e.error);
      setMicUI(false);
      recognitionActive = false;
    }
  };

  recognition.onend = () => {
    if (recognitionActive) {
      try { recognition.start(); } catch (e) { }
    }
  };

  setMicUI(true);
  showSttBar('🎤 Microphone active — speaking from either side will be captured…');

  try { recognition.start(); } catch (e) {
    console.warn('Could not start STT:', e);
    recognitionActive = false;
    setMicUI(false);
  }
}

function stopMic() {
  recognitionActive = false;
  if (recognition) {
    try { recognition.stop(); } catch (e) { }
    recognition = null;
  }
  setMicUI(false);
  hideSttBar();
}

function setMicUI(active) {
  const btn = document.getElementById('micBtn');
  const ind = document.getElementById('recIndMic');
  const status = document.getElementById('statusMic');
  if (!btn) return;
  btn.querySelector('.mic-txt').textContent = active ? 'STOP' : 'RECORD';
  btn.classList.toggle('active', active);
  ind.classList.toggle('on', active);
  status.textContent = active ? 'LIVE' : (transcript ? 'DONE' : 'IDLE');
  status.className = 'chan-status' + (active ? ' live' : (transcript ? ' done' : ''));
}

function stopAllAudio() {
  stopMic();
  if (typeof demoSynth !== 'undefined' && currentlyPlayingDemo) {
    demoSynth.cancel();
    currentlyPlayingDemo = null;
  }
}

function showSttBar(msg) {
  const bar = document.getElementById('sttBar');
  bar.style.display = 'flex';
  document.getElementById('sttMsg').textContent = msg;
}

function hideSttBar() {
  document.getElementById('sttBar').style.display = 'none';
}

// ═══════════════════════════════════════════════════════
// CHARTS SETUP
// ═══════════════════════════════════════════════════════
let gaugeA, gaugeB, gaugeRisk, radarChart;

function makeGauge(canvasId, color) {
  const ctx = document.getElementById(canvasId).getContext('2d');
  return new Chart(ctx, {
    type: 'doughnut',
    data: {
      datasets: [{
        data: [0, 100],
        backgroundColor: [color, '#0c1525'],
        borderWidth: 0,
        circumference: 270,
        rotation: 225
      }]
    },
    options: {
      cutout: '78%',
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      animation: { duration: 600, easing: 'easeInOutQuart' }
    }
  });
}

function makeRadar() {
  const ctx = document.getElementById('radarChart').getContext('2d');
  return new Chart(ctx, {
    type: 'radar',
    data: {
      labels: ['URGENCY', 'FEAR', 'ISOLATION', 'CONFUSION', 'AUTHORITY'],
      datasets: [{
        data: [0, 0, 0, 0, 0],
        backgroundColor: 'rgba(155,89,255,0.18)',
        borderColor: '#9b59ff',
        pointBackgroundColor: '#9b59ff',
        pointBorderColor: '#9b59ff',
        borderWidth: 2,
        pointRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          min: 0, max: 100,
          ticks: { display: false },
          grid: { color: '#1a2e4a' },
          angleLines: { color: '#1a2e4a' },
          pointLabels: {
            color: '#5a7a9a',
            font: { family: "'Share Tech Mono', monospace", size: 10 }
          }
        }
      },
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      animation: { duration: 700 }
    }
  });
}

function updateGauge(chart, score, color) {
  chart.data.datasets[0].data = [score, 100 - score];
  chart.data.datasets[0].backgroundColor[0] = color;
  chart.update();
}

function scoreColor(score) {
  if (score >= 75) return '#ff2244';
  if (score >= 50) return '#ffb300';
  if (score >= 25) return '#00e5ff';
  return '#00ff88';
}

// ═══════════════════════════════════════════════════════
// TEMPLATE INJECTION
// ═══════════════════════════════════════════════════════
function inject(id) {
  const ta = document.getElementById('inputText');
  ta.value = TEMPLATES[id];
  transcript = TEMPLATES[id];
  updateCharCount();
  ta.style.borderColor = 'var(--amber)';
  setTimeout(() => ta.style.borderColor = '', 600);

  const preview = document.getElementById('livePreview');
  preview.textContent = TEMPLATES[id].substring(0, 120) + '…';
  preview.classList.add('has-text');
}

function updateCharCount() {
  const len = document.getElementById('inputText').value.length;
  document.getElementById('charCount').textContent = `${len} chars`;
}

document.getElementById('inputText').addEventListener('input', function () {
  transcript = this.value;
  updateCharCount();
});

// ═══════════════════════════════════════════════════════
// CLEAR
// ═══════════════════════════════════════════════════════
function clearAll() {
  stopAllAudio();
  transcript = '';

  // Reset file drop zone if a file was loaded
  if (loadedAudioFile) clearLoadedFile();

  const preview = document.getElementById('livePreview');
  preview.textContent = 'Transcript will appear here as audio is captured…';
  preview.classList.remove('has-text');

  setMicUI(false);

  document.getElementById('inputText').value = '';
  updateCharCount();
  updateGauge(gaugeA, 0, '#00e5ff');
  updateGauge(gaugeB, 0, '#9b59ff');
  updateGauge(gaugeRisk, 0, '#00ff88');
  document.getElementById('scoreA').textContent = '0%';
  document.getElementById('scoreB').textContent = '0%';
  document.getElementById('scoreRisk').textContent = '0%';
  document.getElementById('hitsA').innerHTML = `<div class="hit-pill fin">Financial · 0</div><div class="hit-pill aut">Authority · 0</div><div class="hit-pill urg">Urgency · 0</div>`;
  document.getElementById('hitsB').innerHTML = `<div class="hit-pill iso">Isolation · 0</div><div class="hit-pill fea">Fear/Relief · 0</div><div class="hit-pill ove">Overload · 0</div>`;
  document.getElementById('riskVerdict').textContent = 'AWAITING INPUT';
  document.getElementById('riskVerdict').className = 'risk-verdict';
  radarChart.data.datasets[0].data = [0, 0, 0, 0, 0];
  radarChart.update();
  resetEngineC();
  document.getElementById('evidenceLog').innerHTML = '<div class="log-placeholder">Run an audit to populate the evidence log…</div>';
  ['cardA', 'cardB', 'cardRisk'].forEach(id => {
    document.getElementById(id).classList.remove('hot', 'critical');
  });
  setEngineStatus('ready');
}

function resetEngineC() {
  document.getElementById('ecStatus').style.display = 'flex';
  document.getElementById('ecChallenge').style.display = 'none';
}

// ═══════════════════════════════════════════════════════
// ENGINE STATUS
// ═══════════════════════════════════════════════════════
function setEngineStatus(state) {
  const labels = { ready: 'READY', scanning: 'SCANNING…', done: 'DONE ✓' };
  const names = { A: 'Linguistic', B: 'Psychological', C: 'Friction Verifier' };
  const icons = { A: '🅐', B: '🅑', C: '🅒' };
  const colors = { ready: 'var(--green)', scanning: 'var(--amber)', done: 'var(--cyan)' };
  ['A', 'B', 'C'].forEach(e => {
    const el = document.getElementById(`eng${e}-status`);
    if (!el) return;
    el.textContent = `${icons[e]} ${names[e]} · ${labels[state]}`;
    el.style.borderLeftColor = colors[state];
  });
}

// ═══════════════════════════════════════════════════════
// ALERT MODAL
// ═══════════════════════════════════════════════════════
function showAlertModal(engine, score) {
  document.getElementById('alertEngineTag').textContent = engine;
  document.getElementById('alertScore').textContent = score + '%';
  document.getElementById('alertTitle').textContent =
    score >= 80 ? '🚨 CRITICAL RISK DETECTED' : '⚠ HIGH RISK THRESHOLD EXCEEDED';
  document.getElementById('alertBody').textContent =
    `${engine} has returned a score of ${score}%, exceeding the 65% alert threshold. ` +
    `Immediate review is recommended. Do not proceed without verification.`;
  document.getElementById('alertIcon').textContent = score >= 80 ? '🚨' : '⚠';
  document.getElementById('alertModal').style.display = 'flex';
}

function closeAlertModal() {
  document.getElementById('alertModal').style.display = 'none';
}

// ═══════════════════════════════════════════════════════
// AI CHECK MODAL
// ═══════════════════════════════════════════════════════
function showAiCheckModal(aiSpeech, challenge) {
  const flags = document.getElementById('aiFlags');
  flags.innerHTML = '';
  const catLabels = {
    over_formal: 'Over-formal',
    unnatural_phrasing: 'Unnatural phrasing',
    scripted_transitions: 'Scripted transitions',
    repetitive_confirmation: 'Repetitive confirms'
  };
  for (const [cat, items] of Object.entries(aiSpeech.found)) {
    if (items.length > 0) {
      const pill = document.createElement('span');
      pill.className = 'ai-flag-pill';
      pill.textContent = `${catLabels[cat] || cat} · ${items.length}`;
      flags.appendChild(pill);
    }
  }
  document.getElementById('aiCheckBody').textContent =
    `${aiSpeech.totalHits} unnatural AI speech marker${aiSpeech.totalHits !== 1 ? 's' : ''} detected. ` +
    `The caller may be using AI-generated speech. Ask the verification question below.`;
  document.getElementById('aiCheckQuestion').textContent = challenge || 'Ask the caller to describe something personal and spontaneous.';
  document.getElementById('aiCheckModal').style.display = 'flex';
}

function closeAiCheckModal() {
  document.getElementById('aiCheckModal').style.display = 'none';
}

// ═══════════════════════════════════════════════════════
// MAIN SCAN — posts to BrowserPod-hosted Express server
// ═══════════════════════════════════════════════════════
async function runScan() {
  const text = document.getElementById('inputText').value.trim();
  if (!text) { alert('Please enter or inject text to analyze.'); return; }

  const btn = document.getElementById('scanBtn');
  btn.classList.add('scanning');
  btn.querySelector('span').textContent = '⟳';
  btn.childNodes[1].textContent = ' SCANNING…';
  setEngineStatus('scanning');

  try {
    const res = await fetch('/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Server returned ${res.status}: ${err}`);
    }
    const data = await res.json();
    renderResults(data);
  } catch (err) {
    alert('Scan error: ' + err.message);
    console.error(err);
  } finally {
    btn.classList.remove('scanning');
    btn.querySelector('span').textContent = '⬡';
    btn.childNodes[1].textContent = ' RUN FULL AUDIT';
    setEngineStatus('done');
  }
}

// ═══════════════════════════════════════════════════════
// RENDER RESULTS
// ═══════════════════════════════════════════════════════
function renderResults(data) {
  const { engineA, engineB, engineC, combinedRisk, riskLevel } = data;

  // Engine A
  const colorA = scoreColor(engineA.scoreA);
  updateGauge(gaugeA, engineA.scoreA, colorA);
  const elScoreA = document.getElementById('scoreA');
  elScoreA.textContent = engineA.scoreA + '%';
  elScoreA.style.color = colorA;
  elScoreA.style.textShadow = `0 0 20px ${colorA}88`;
  document.getElementById('hitsA').innerHTML = `
    <div class="hit-pill fin">Financial · ${engineA.hits.financial.length}</div>
    <div class="hit-pill aut">Authority · ${engineA.hits.authority.length}</div>
    <div class="hit-pill urg">Urgency · ${engineA.hits.urgency.length}</div>
  `;
  document.getElementById('cardA').classList.toggle('hot', engineA.scoreA >= 50);

  // Engine B
  const colorB = scoreColor(engineB.scoreB);
  updateGauge(gaugeB, engineB.scoreB, colorB);
  const elScoreB = document.getElementById('scoreB');
  elScoreB.textContent = engineB.scoreB + '%';
  elScoreB.style.color = colorB;
  elScoreB.style.textShadow = `0 0 20px ${colorB}88`;
  document.getElementById('hitsB').innerHTML = `
    <div class="hit-pill iso">Isolation · ${engineB.tacticsFound.isolation.length}</div>
    <div class="hit-pill fea">Fear/Relief · ${engineB.tacticsFound.fear_relief.length}</div>
    <div class="hit-pill ove">Overload · ${engineB.tacticsFound.cognitive_overload.length}</div>
  `;
  document.getElementById('cardB').classList.toggle('hot', engineB.scoreB >= 50);

  // Radar
  const r = engineB.radarData;
  radarChart.data.datasets[0].data = [r.urgency, r.fear, r.isolation, r.confusion, r.authority];
  radarChart.update();

  // Combined Risk
  const colorR = scoreColor(combinedRisk);
  updateGauge(gaugeRisk, combinedRisk, colorR);
  const elScoreR = document.getElementById('scoreRisk');
  elScoreR.textContent = combinedRisk + '%';
  elScoreR.style.color = colorR;
  elScoreR.style.textShadow = `0 0 20px ${colorR}88`;

  const verdict = document.getElementById('riskVerdict');
  verdict.textContent = riskLevel;
  verdict.className = 'risk-verdict';
  if (combinedRisk >= 75) {
    verdict.classList.add('critical');
    document.getElementById('cardRisk').classList.add('critical');
  } else {
    document.getElementById('cardRisk').classList.remove('critical');
    if (combinedRisk >= 50) verdict.classList.add('high');
    else if (combinedRisk >= 25) verdict.classList.add('moderate');
    else verdict.classList.add('low');
  }

  renderEngineC(engineC);
  renderEvidenceLog(data);

  if (engineA.scoreA >= 65) {
    showAlertModal('ENGINE A — LINGUISTIC', engineA.scoreA);
  } else if (engineB.scoreB >= 65) {
    showAlertModal('ENGINE B — PSYCHOLOGICAL', engineB.scoreB);
  }

  if (engineC.aiSpeech && engineC.aiSpeech.triggered) {
    const challenge = engineC.triggered ? engineC.challenge : null;
    setTimeout(() => showAiCheckModal(engineC.aiSpeech, challenge), 800);
  }
}

function renderEngineC(engineC) {
  const ecStatus = document.getElementById('ecStatus');
  const ecChallenge = document.getElementById('ecChallenge');

  if (!engineC.triggered) {
    ecStatus.style.display = 'flex';
    ecChallenge.style.display = 'none';
    return;
  }

  ecStatus.style.display = 'none';
  ecChallenge.style.display = 'block';

  document.getElementById('ecCat').textContent = `▶ CATEGORY: ${engineC.category.toUpperCase()} SCAM DETECTED`;
  document.getElementById('ecQuestion').textContent = engineC.challenge;

  const latencyPct = Math.min(100, (engineC.mockLatencyMs / 600) * 100);
  const fill = document.getElementById('latencyFill');
  fill.style.width = latencyPct + '%';
  fill.className = 'latency-fill' + (engineC.isScripted ? ' scripted' : '');
  document.getElementById('latencyVal').textContent = `${engineC.mockLatencyMs}ms simulated response latency`;

  const verdictEl = document.getElementById('ecVerdict');
  if (engineC.isScripted) {
    verdictEl.textContent = '⚠ SCRIPTED RESPONSE DETECTED — CALLER IS LIKELY READING FROM A SCRIPT';
    verdictEl.className = 'ec-verdict scripted';
  } else {
    verdictEl.textContent = '✓ HUMAN HESITATION DETECTED — LATENCY WITHIN NORMAL RANGE';
    verdictEl.className = 'ec-verdict human';
  }

  if (engineC.aiSpeech && engineC.aiSpeech.totalHits > 0) {
    let aiEl = document.getElementById('ecAiSpeech');
    if (!aiEl) {
      aiEl = document.createElement('div');
      aiEl.id = 'ecAiSpeech';
      aiEl.style.cssText = 'margin-top:10px;font-family:var(--font-mono);font-size:10px;color:var(--purple);background:rgba(155,89,255,.08);border:1px solid rgba(155,89,255,.25);border-radius:4px;padding:7px 10px;line-height:1.6';
      document.getElementById('ecChallenge').appendChild(aiEl);
    }
    aiEl.innerHTML = `🤖 AI SPEECH MARKERS: ${engineC.aiSpeech.totalHits} pattern(s) detected · Score: ${engineC.aiSpeech.aiScore}%`;
  }
}

function renderEvidenceLog(data) {
  const { engineA, engineB, engineC, combinedRisk, riskLevel } = data;
  const riskClass = combinedRisk >= 75 ? 'log-risk-high' : combinedRisk >= 50 ? 'log-risk-med' : 'log-risk-low';
  const ts = new Date().toLocaleTimeString();

  let html = `
    <div class="log-section">
      <div class="log-hdr">═══ AUDIT COMPLETE — ${ts} ═══</div>
      <div class="log-item log-score">▶ COMBINED RISK: ${combinedRisk}%</div>
      <div class="log-item ${riskClass}">▶ VERDICT: ${riskLevel}</div>
    </div>
    <div class="log-section">
      <div class="log-hdr">🅐 ENGINE A — LINGUISTIC (Score: ${engineA.scoreA}%)</div>
      <div class="log-item">Tokens scanned: ${engineA.tokenCount} | Total hits: ${engineA.totalHits}</div>`;

  if (engineA.hits.financial.length > 0)
    html += `<div class="log-item hit">Financial flags: ${engineA.hits.financial.slice(0, 6).join(', ')}${engineA.hits.financial.length > 6 ? '…' : ''}</div>`;
  if (engineA.hits.authority.length > 0)
    html += `<div class="log-item hit">Authority flags: ${engineA.hits.authority.slice(0, 5).join(', ')}</div>`;
  if (engineA.hits.urgency.length > 0)
    html += `<div class="log-item hit">Urgency flags: ${engineA.hits.urgency.slice(0, 5).join(', ')}</div>`;

  html += `</div>
    <div class="log-section">
      <div class="log-hdr">🅑 ENGINE B — PSYCHOLOGICAL (Score: ${engineB.scoreB}%)</div>
      <div class="log-item">Radar → Urgency:${engineB.radarData.urgency} | Fear:${engineB.radarData.fear} | Isolation:${engineB.radarData.isolation} | Confusion:${engineB.radarData.confusion} | Authority:${engineB.radarData.authority}</div>`;

  if (engineB.tacticsFound.isolation.length > 0)
    html += `<div class="log-item hit">Isolation tactics: ${engineB.tacticsFound.isolation.length} phrase(s)</div>`;
  if (engineB.tacticsFound.fear_relief.length > 0)
    html += `<div class="log-item hit">Fear/Relief patterns: ${engineB.tacticsFound.fear_relief.length} phrase(s)</div>`;
  if (engineB.tacticsFound.cognitive_overload.length > 0)
    html += `<div class="log-item hit">Cognitive overload: ${engineB.tacticsFound.cognitive_overload.length} phrase(s)</div>`;

  html += `</div>
    <div class="log-section">
      <div class="log-hdr">🅒 ENGINE C — FRICTION VERIFIER</div>`;

  if (engineC.triggered) {
    html += `
      <div class="log-item hit">Challenge triggered for category: ${engineC.category.toUpperCase()}</div>
      <div class="log-item">"${engineC.challenge}"</div>
      <div class="log-item ${engineC.isScripted ? 'hit' : ''}">Simulated latency: ${engineC.mockLatencyMs}ms → ${engineC.verdict}</div>`;
  } else {
    html += `<div class="log-item">No challenge triggered (risk ≤ 50%)</div>`;
  }

  html += `</div>`;
  document.getElementById('evidenceLog').innerHTML = html;
}

// ═══════════════════════════════════════════════════════
// NOTIFICATION (non-blocking toast)
// ═══════════════════════════════════════════════════════
function showNotification(msg) {
  const div = Object.assign(document.createElement('div'), {
    textContent: msg,
    style: 'position:fixed;top:70px;right:20px;background:#0c1525;border:1px solid #ffb300;color:#ffb300;font-family:monospace;font-size:11px;padding:10px 16px;border-radius:5px;z-index:20000;max-width:320px;line-height:1.5'
  });
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 5000);
}

// ═══════════════════════════════════════════════════════
// CLOCK
// ═══════════════════════════════════════════════════════
function tickClock() {
  document.getElementById('clock').textContent = new Date().toLocaleTimeString('en-GB', { hour12: false });
}
setInterval(tickClock, 1000);
tickClock();

// ═══════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════
window.addEventListener('DOMContentLoaded', () => {
  gaugeA = makeGauge('gaugeA', '#00e5ff');
  gaugeB = makeGauge('gaugeB', '#9b59ff');
  gaugeRisk = makeGauge('gaugeRisk', '#00ff88');
  radarChart = makeRadar();

});
