// ─────────────────────────────────────────────────────
// BrowserPod Bootstrap — Triple-Engine Fraud Auditor
// ─────────────────────────────────────────────────────
import { BrowserPod } from '@leaningtech/browserpod';

const API_KEY = import.meta.env.VITE_BROWSERPOD_API_KEY || '';

// Anthropic API key — used server-side for audio transcription
// Set this to your Anthropic API key (https://console.anthropic.com)
const ANTHROPIC_API_KEY = import.meta.env.VITE_ANTHROPIC_API_KEY || '';

// ── DOM refs ──
const bootScreen    = document.getElementById('bootScreen');
const bootLog       = document.getElementById('bootLog');
const progressFill  = document.getElementById('progressFill');
const progressStage = document.getElementById('progressStage');
const progressPct   = document.getElementById('progressPct');
const statusDot     = document.getElementById('statusDot');
const statusTxt     = document.getElementById('statusTxt');
const dashboardFrame = document.getElementById('dashboardFrame');
const consoleToggle = document.getElementById('consoleToggle');
const errorOverlay  = document.getElementById('errorOverlay');
const errorMsg      = document.getElementById('errorMsg');

function setProgress(pct, stage, log, highlight = false) {
  progressFill.style.width = pct + '%';
  progressPct.textContent = pct + '%';
  progressStage.textContent = stage;
  bootLog.textContent = log;
  bootLog.className = 'boot-log' + (highlight ? ' highlight' : '');
}

function setStatus(text, state) {
  statusTxt.textContent = text;
  statusTxt.className = 'status-txt' + (state ? ' ' + state : '');
  statusDot.className = 'status-dot' + (state ? ' ' + state : '');
}

function showError(msg) {
  errorMsg.textContent = msg;
  errorOverlay.classList.add('visible');
  setStatus('ERROR', 'error');
}

async function copyFile(pod, path) {
  const f = await pod.createFile('/' + path, 'binary');
  const resp = await fetch(path);
  if (!resp.ok) throw new Error(`Failed to fetch ${path}: ${resp.status}`);
  const buf = await resp.arrayBuffer();
  await f.write(buf);
  await f.close();
}

// Files to copy into the pod (served from public/)
const POD_FILES = [
  'project/server.js',
  'project/package.json',
  'project/index.html',
  'project/script.js',
  'project/styles.css',
];

async function boot() {
  // ── API Key validation ──
  if (!API_KEY) {
    showError(
      'BrowserPod API key is missing. ' +
      'Copy .env.example to .env and set VITE_BROWSERPOD_API_KEY. ' +
      'Get your key at https://browserpod.io'
    );
    return;
  }

  try {
    setProgress(5, 'BOOTING', 'Initializing BrowserPod runtime…', true);
    setStatus('BOOTING POD…', '');

    const pod = await BrowserPod.boot({ apiKey: API_KEY });

    setProgress(20, 'BOOTED', 'Pod is live — creating terminal…', true);

    const consoleEl = document.getElementById('console-el');
    const terminal = await pod.createDefaultTerminal(consoleEl);

    setProgress(25, 'TERMINAL', 'Terminal attached — registering portal handler…');

    // Register portal handler EARLY — before any pod.run calls, as required by BrowserPod docs
    const portalTimeout = setTimeout(() => {
      showError('Server started but no portal received after 60s. Check the terminal for errors.');
    }, 60000);

    pod.onPortal(({ url, port }) => {
      clearTimeout(portalTimeout);
      console.log(`[BrowserPod] Portal ready on port ${port}: ${url}`);
      setProgress(100, 'ONLINE', `Dashboard live on port ${port}`, true);
      setStatus('ALL ENGINES ARMED', 'online');

      dashboardFrame.src = url;
      dashboardFrame.classList.add('active');
      bootScreen.classList.add('hidden');
      consoleToggle.classList.add('visible');
    });

    await pod.createDirectory('/project');
    setProgress(30, 'FILESYSTEM', 'Created /project directory');

    for (let i = 0; i < POD_FILES.length; i++) {
      const filePath = POD_FILES[i];
      setProgress(
        30 + Math.round(((i + 1) / POD_FILES.length) * 15),
        'COPYING FILES',
        `Copying ${filePath.split('/').pop()}…`
      );
      await copyFile(pod, filePath);
    }

    setProgress(50, 'INSTALLING', 'Running npm install (this may take a moment)…', true);

    await pod.run('npm', ['install'], {
      terminal,
      cwd: '/project',
      echo: true,
    });

    setProgress(80, 'STARTING', 'npm install complete — starting Express server…', true);

    setProgress(85, 'LAUNCHING', 'Launching server — waiting for portal…', true);

    // Do NOT await — the server runs forever and pod.run only resolves on process exit.
    // Wrap in an async IIFE so we can catch errors without blocking the boot sequence.
    (async () => {
      try {
        await pod.run('node', ['server.js'], {
          terminal,
          cwd: '/project',
          echo: true,
          env: ANTHROPIC_API_KEY ? [`ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}`] : [],
        });
      } catch (err) {
        console.error('[BrowserPod] Server process error:', err);
        showError('Server crashed: ' + (err.message || String(err)));
      }
    })();

  } catch (err) {
    console.error('[BrowserPod] Boot failed:', err);
    showError(err.message || 'Unknown error during BrowserPod initialization.');
  }
}

boot();
