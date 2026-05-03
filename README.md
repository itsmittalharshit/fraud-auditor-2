# 🛡️ Triple-Engine Fraud Auditor

<div align="center">

![Fraud Auditor Banner](https://img.shields.io/badge/Triple--Engine-Fraud%20Auditor-00e5ff?style=for-the-badge&logo=shield&logoColor=white)

**A real-time fraud call detection system that runs entirely in your browser — powered by BrowserPod.**

[![License: MIT](https://img.shields.io/badge/License-MIT-9b59ff.svg?style=flat-square)](LICENSE)
[![Built with Vite](https://img.shields.io/badge/Built%20with-Vite-646cff?style=flat-square&logo=vite)](https://vitejs.dev)
[![Powered by BrowserPod](https://img.shields.io/badge/Powered%20by-BrowserPod-00e5ff?style=flat-square)](https://browserpod.io)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=node.js)](https://nodejs.org)

</div>

---

## 📖 What Is This?

The **Triple-Engine Fraud Auditor** is an open-source tool designed to detect phone and voice scams in real time. It analyses spoken or typed text through **three independent detection engines**, giving a combined risk score and a detailed breakdown of suspicious patterns.

It's built to protect vulnerable people — especially the elderly — from common fraud tactics like impersonation scams (HMRC, Amazon, Microsoft, banks, police), grandparent scams, and psychological manipulation calls.

> 🔒 Everything runs **inside your browser** via BrowserPod. No cloud server. No data leaves your machine.

---

## 🧠 How It Works — The Three Engines

```
┌─────────────────────────────────────────────────────────┐
│                  INPUT: Text / Audio / Mic               │
└───────────────────────┬─────────────────────────────────┘
                        │
          ┌─────────────┼─────────────┐
          ▼             ▼             ▼
   ┌────────────┐ ┌───────────┐ ┌──────────────┐
   │  ENGINE A  │ │ ENGINE B  │ │   ENGINE C   │
   │ Linguistic │ │Psych Tac- │ │  Interaction │
   │  Pattern   │ │tic Mapper │ │   Friction   │
   │  Matcher   │ │           │ │  Verifier    │
   └─────┬──────┘ └─────┬─────┘ └──────┬───────┘
         └──────────────┴──────────────┘
                        │
              ┌──────────▼──────────┐
              │  COMBINED RISK      │
              │  SCORE (0–100%)     │
              │  + RISK LEVEL       │
              └─────────────────────┘
```

| Engine | What It Detects |
|--------|----------------|
| **Engine A — Linguistic Pattern Matcher** | Scam vocabulary across three categories: *Financial*, *Authority*, and *Urgency* keywords. Each category is weighted by danger level. |
| **Engine B — Psychological Tactic Mapper** | Manipulation tactics: *Isolation* (don't tell anyone), *Fear/Relief* (you'll be arrested / but we can help), and *Cognitive Overload* (rapid multi-step instructions). Outputs a radar chart. |
| **Engine C — Interaction Friction Verifier** | Generates nonsense challenge questions to detect scripted/AI-generated responses. Flags calls where responses are suspiciously instant. |

---

## ✨ Features

- 🎙️ **Live microphone analysis** — real-time speech-to-text detection as a call happens
- 📁 **Audio file upload** — drop an MP3, WAV, OGG, or M4A recording for post-call analysis
- ✍️ **Text input mode** — paste a transcript or type a script manually
- 📊 **Radar chart** — visualises psychological pressure axes (urgency, fear, isolation, confusion, authority)
- 🎭 **Scam templates** — built-in realistic example scripts (HMRC, Amazon, Microsoft, Bank, Grandchild scam)
- 🤖 **AI speech pattern detection** — identifies over-formal or scripted phrasing typical of AI-voiced calls
- 🔦 **Lighthouse evidence logger** — detailed server-side console log of every analysis
- 🏃 **Runs in-browser** — BrowserPod boots a real Node.js/Express server inside a WebAssembly container

---

## 🚀 Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- A **BrowserPod API key** — get one free at [https://browserpod.io](https://browserpod.io)
- _(Optional)_ An **Anthropic API key** for audio transcription — [https://console.anthropic.com](https://console.anthropic.com)

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/fraud-auditor.git
cd fraud-auditor
```

### 2. Set Up Your Environment Variables

```bash
cp .env.example .env
```

Open `.env` and fill in your keys:

```env
VITE_BROWSERPOD_API_KEY=your_browserpod_api_key_here
VITE_ANTHROPIC_API_KEY=your_anthropic_api_key_here   # optional
```

> ⚠️ **Never commit your `.env` file.** It is already listed in `.gitignore`.

### 3. Install & Run

```bash
npm install
npm run dev
```

Open your browser at **http://localhost:5173** — the app will boot a BrowserPod container, install dependencies inside it, and launch the Express fraud-analysis server automatically.

---

## 📁 Project Structure

```
fraud-auditor/
├── index.html              # Outer shell — boot screen & BrowserPod UI
├── main.js                 # BrowserPod bootstrap logic
├── package.json            # Outer shell dependencies (Vite + BrowserPod)
├── vite.config.js          # Vite config (COOP/COEP headers for SharedArrayBuffer)
├── .env.example            # Template — copy to .env and add your keys
├── .gitignore
└── public/
    └── project/            # Inner app (runs inside BrowserPod container)
        ├── server.js       # Express server — all three fraud engines live here
        ├── script.js       # Frontend JS — UI, audio handling, chart rendering
        ├── index.html      # Dashboard UI
        ├── styles.css      # Cyberpunk-themed stylesheet
        └── package.json    # Inner app dependencies (Express)
```

### Key Distinction — Two Layers

| Layer | Where | Purpose |
|-------|-------|---------|
| **Outer shell** (root) | Runs in your real browser tab | Boots BrowserPod, shows loading screen |
| **Inner app** (`public/project/`) | Runs inside BrowserPod container | The actual fraud analysis server + dashboard |

---

## 🔑 Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_BROWSERPOD_API_KEY` | ✅ Yes | Your BrowserPod API key. Get it at [browserpod.io](https://browserpod.io) |
| `VITE_ANTHROPIC_API_KEY` | ⬜ Optional | Enables audio-to-text transcription via Anthropic's API |

---

## 🧪 Risk Levels

| Score | Level | Meaning |
|-------|-------|---------|
| 0–24% | 🟢 **LOW** | Likely benign |
| 25–49% | 🟡 **MODERATE** | Review recommended |
| 50–74% | 🟠 **HIGH** | Suspicious — proceed with caution |
| 75–100% | 🔴 **CRITICAL** | High probability scam |

---

## 🤝 Contributing

Contributions are welcome! Here's how to get involved:

1. **Fork** the repository
2. Create a feature branch: `git checkout -b feature/your-feature-name`
3. Commit your changes: `git commit -m "feat: describe your change"`
4. Push to your branch: `git push origin feature/your-feature-name`
5. Open a **Pull Request**

Please keep PRs focused — one feature or fix per PR. Include a clear description of what changed and why.

---

## 📜 License

MIT © 2025 — see [LICENSE](LICENSE) for details.

---

## 🙏 Acknowledgements

- [BrowserPod](https://browserpod.io) — for making it possible to run a real Node.js server inside a browser tab
- [Anthropic](https://anthropic.com) — for the audio transcription API
- Everyone working to protect vulnerable people from phone fraud

---

<div align="center">

**Built to protect. Open to improve.**

⭐ Star this repo if you find it useful!

</div>
