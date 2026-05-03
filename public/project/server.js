const express = require('express');
const path = require('path');

const app = express();
// Increase limit to 50MB for audio file uploads sent as base64
app.use(express.json({ limit: '50mb' }));

app.use(express.static(__dirname));

// ─────────────────────────────────────────────
// SCAM DICTIONARY  (Engine A)
// ─────────────────────────────────────────────
const SCAM_DICT = {
  financial: [
    'bank account','wire transfer','gift card','bitcoin','crypto','payment',
    'refund','overcharge','outstanding balance','debt','invoice','prize',
    'lottery','inheritance','transfer fee','processing fee','tax arrears',
    'national insurance','tax refund','hmrc','irs','fine','penalty',
    'suspicious activity','frozen account','verify your account','direct debit',
    'sort code','routing number','western union','moneygram'
  ],
  authority: [
    'police','officer','detective','government','official','hmrc','irs',
    'amazon','microsoft','apple','bank','court','judge','warrant','legal action',
    'arrest','prosecution','department','agency','federal','authority',
    'representative','supervisor','manager','headquarters','fraud department'
  ],
  urgency: [
    'immediately','right now','today only','expires','urgent','emergency',
    'last chance','final notice','within 24 hours','within the hour',
    'act now','do not delay','time sensitive','critical','alert',
    'warning','suspended','terminated','cancelled','limited time',
    'do not hang up','stay on the line','do not tell'
  ]
};

const PRESSURE_PATTERNS = {
  isolation: [
    "don't tell anyone","keep this confidential","do not speak to",
    "don't contact your bank","stay on the line","do not hang up",
    "don't tell your family","this is between us","private matter",
    "no one else should know","don't talk to anyone",
    "do not tell","keep it between","don't mention","don't discuss",
    "do not discuss","between you and me","do not call anyone",
    "don't call the bank","don't call anyone","do not contact",
    "cannot speak to anyone","must not tell","must not contact",
    "confidential matter","security matter"
  ],
  fear_relief: [
    'your account has been','you owe','you are being','warrant for your arrest',
    'suspicious activity detected','we can help you','however we can resolve',
    'but if you pay now','fortunately','we can cancel the charge',
    'to protect yourself','to avoid arrest','to clear your name',
    'simple solution','easy fix','just need you to',
    'we can cancel','we can stop','however if you','but if you pay',
    'we can resolve','if you act now','if you pay','before it is too late',
    'your funds are at risk','your account will be','action will be taken',
    'legal action','we have detected','we have identified','you have been',
    'you will be charged','you will be arrested','we can protect',
    'officers are','en route','been compromised','at risk',
    'to avoid prosecution','to cancel the','we can close',
    'we can clear','we can remove','however you can','unless you',
    'if you do not',"if you don't",'failure to comply'
  ],
  cognitive_overload: [
    'first you need to','then after that','also make sure',"don't forget to",
    'at the same time','while you do that','and another thing','plus you must',
    'additionally','furthermore','multiple accounts','several issues',
    'various charges','a number of','number of violations',
    'first of all','and then','after that you','next you need',
    'you must also','you also need','you will need to','you will have to',
    'do not forget','make sure you','at the same','while you',
    'multiple violations','several accounts','a number of issues',
    'various accounts','number of charges','multiple charges',
    'different accounts','several steps','follow these steps'
  ]
};

const NONSENSE_CHALLENGES = {
  bank:    ["What is the bank's favourite fruit?", "How many clouds does a bank own?", "What colour is money when it sleeps?"],
  tax:     ["What does HMRC feed its goldfish?", "How tall is a tax return in miles?", "What sound does a tax form make at midnight?"],
  amazon:  ["What is Amazon's favourite pizza topping?", "How many packages does a parcel dream about?", "What does a delivery drone sing in the shower?"],
  tech:    ["What operating system do clouds run on?", "How many pixels does silence have?", "What is a computer's spirit animal?"],
  police:  ["What is a police badge's middle name?", "How many laws does a pencil know?", "What do handcuffs eat for breakfast?"],
  default: ["What is the moon's shoe size?", "How many stairs does Tuesday have?", "What colour is the number seven?"]
};

// ─────────────────────────────────────────────
// ENGINE A: Linguistic Pattern Matcher
// ─────────────────────────────────────────────
function engineA(text) {
  // Pure-JS tokenizer — equivalent to natural.WordTokenizer (alphabetic tokens only)
  const tokens = text.toLowerCase().match(/[a-z]+/g) || [];

  const hits = { financial: [], authority: [], urgency: [] };
  let totalHits = 0;

  for (const [category, terms] of Object.entries(SCAM_DICT)) {
    for (const term of terms) {
      if (text.toLowerCase().includes(term)) {
        hits[category].push(term);
        totalHits++;
      }
    }
  }

  const weightedScore =
    (hits.financial.length * 3) +
    (hits.authority.length * 2) +
    (hits.urgency.length * 2);

  const maxPossible = (SCAM_DICT.financial.length * 3) + (SCAM_DICT.authority.length * 2) + (SCAM_DICT.urgency.length * 2);
  const scoreA = Math.min(100, Math.round((weightedScore / maxPossible) * 100 * 6));

  return { scoreA, hits, totalHits, tokenCount: tokens.length };
}

// ─────────────────────────────────────────────
// ENGINE B: Psychological Tactic Mapper
// ─────────────────────────────────────────────
function engineB(text) {
  const lowerText = text.toLowerCase();
  const tacticsFound = { isolation: [], fear_relief: [], cognitive_overload: [] };

  for (const [tactic, phrases] of Object.entries(PRESSURE_PATTERNS)) {
    for (const phrase of phrases) {
      if (lowerText.includes(phrase)) {
        tacticsFound[tactic].push(phrase);
      }
    }
  }

  const urgencyScore   = Math.min(100, countMatches(lowerText, SCAM_DICT.urgency) * 20);
  const fearScore      = Math.min(100, tacticsFound.fear_relief.length * 14);
  const isolationScore = Math.min(100, tacticsFound.isolation.length * 18);
  const confusionScore = Math.min(100, tacticsFound.cognitive_overload.length * 15);
  const authorityScore = Math.min(100, countMatches(lowerText, SCAM_DICT.authority) * 16);

  // Weighted formula: take the best axes more seriously (max + weighted average)
  // so one very strong signal still lifts the overall score
  const axes = [urgencyScore, fearScore, isolationScore, confusionScore, authorityScore];
  const axisMax = Math.max(...axes);
  const axisAvg = Math.round(axes.reduce((a, b) => a + b, 0) / axes.length);
  const scoreB = Math.min(100, Math.round((axisMax * 0.5) + (axisAvg * 0.5)));

  return {
    scoreB,
    tacticsFound,
    radarData: {
      urgency:   urgencyScore,
      fear:      fearScore,
      isolation: isolationScore,
      confusion: confusionScore,
      authority: authorityScore
    }
  };
}

function countMatches(text, terms) {
  return terms.filter(t => text.includes(t)).length;
}

// ─────────────────────────────────────────────
// AI SPEECH PATTERN DETECTION
// ─────────────────────────────────────────────
const AI_SPEECH_PATTERNS = {
  over_formal: [
    'i would like to inform you','please be advised','kindly note',
    'it is imperative that','as per our records','in accordance with',
    'pursuant to','i am reaching out','i hope this message finds you',
    'i wanted to let you know','i apologize for any inconvenience',
    'thank you for your understanding','do not hesitate to contact',
    'feel free to reach out','please do not hesitate'
  ],
  unnatural_phrasing: [
    'certainly','absolutely','of course','rest assured',
    'i understand your concern','i completely understand',
    'that is a great question','i am here to assist',
    'i am here to help you','allow me to','let me assist you',
    'i will be happy to','i would be more than happy',
    'needless to say','it goes without saying'
  ],
  scripted_transitions: [
    'first and foremost','moving forward','going forward',
    'at this point in time','in terms of','with that being said',
    'that being said','having said that','as i mentioned',
    'as previously stated','to summarize','to recap',
    'in conclusion','to put it simply','in other words'
  ],
  repetitive_confirmation: [
    'yes yes','i see i see','understood understood',
    'correct correct','exactly exactly','yes that is correct',
    'that is absolutely right','you are absolutely right',
    'i can confirm that','i can assure you'
  ]
};

function detectAISpeechPatterns(text) {
  const lower = text.toLowerCase();
  const found = { over_formal: [], unnatural_phrasing: [], scripted_transitions: [], repetitive_confirmation: [] };
  let totalHits = 0;

  for (const [cat, phrases] of Object.entries(AI_SPEECH_PATTERNS)) {
    for (const phrase of phrases) {
      if (lower.includes(phrase)) {
        found[cat].push(phrase);
        totalHits++;
      }
    }
  }

  const totalPossible = Object.values(AI_SPEECH_PATTERNS).reduce((s, a) => s + a.length, 0);
  const aiScore = Math.min(100, Math.round((totalHits / totalPossible) * 100 * 10));
  const triggered = totalHits >= 2;

  return { aiScore, found, totalHits, triggered };
}

// ─────────────────────────────────────────────
// ENGINE C: Interaction-Friction Verifier
// ─────────────────────────────────────────────
function engineC(text, combinedRisk) {
  const lowerText = text.toLowerCase();
  let category = 'default';
  if (lowerText.includes('bank') || lowerText.includes('account'))  category = 'bank';
  else if (lowerText.includes('hmrc') || lowerText.includes('tax') || lowerText.includes('irs')) category = 'tax';
  else if (lowerText.includes('amazon') || lowerText.includes('parcel') || lowerText.includes('order')) category = 'amazon';
  else if (lowerText.includes('microsoft') || lowerText.includes('computer') || lowerText.includes('virus')) category = 'tech';
  else if (lowerText.includes('police') || lowerText.includes('officer') || lowerText.includes('arrest')) category = 'police';

  const challengePool = NONSENSE_CHALLENGES[category];
  const challenge = challengePool[Math.floor(Math.random() * challengePool.length)];

  const triggered = combinedRisk > 50;
  const mockLatencyMs = triggered ? Math.floor(Math.random() * 400) + 50 : null;
  const isScripted = mockLatencyMs !== null && mockLatencyMs < 200;

  const aiSpeech = detectAISpeechPatterns(text);

  return {
    triggered,
    category,
    challenge: triggered ? challenge : null,
    mockLatencyMs,
    isScripted,
    verdict: triggered
      ? (isScripted ? 'SCRIPTED_RESPONSE_DETECTED' : 'HUMAN_HESITATION_DETECTED')
      : 'NO_CHALLENGE_NEEDED',
    aiSpeech
  };
}

// ─────────────────────────────────────────────
// LIGHTHOUSE: Evidence Logger
// ─────────────────────────────────────────────
function lighthouse(text, results) {
  const divider = '═'.repeat(60);
  const ts = new Date().toISOString();
  console.log(`\n${divider}`);
  console.log(`🔦 LIGHTHOUSE FRAUD EVIDENCE LOG — ${ts}`);
  console.log(divider);
  console.log(`📝 INPUT (${results.engineA.tokenCount} tokens): "${text.substring(0, 120)}${text.length > 120 ? '…' : ''}"`);
  console.log(`\n🅐 ENGINE A — Linguistic Score: ${results.engineA.scoreA}%`);
  console.log(`   Financial hits  : ${results.engineA.hits.financial.join(', ') || 'none'}`);
  console.log(`   Authority hits  : ${results.engineA.hits.authority.join(', ') || 'none'}`);
  console.log(`   Urgency hits    : ${results.engineA.hits.urgency.join(', ') || 'none'}`);
  console.log(`\n🅑 ENGINE B — Psychological Score: ${results.engineB.scoreB}%`);
  console.log(`   Radar → Urgency:${results.engineB.radarData.urgency} | Fear:${results.engineB.radarData.fear} | Isolation:${results.engineB.radarData.isolation} | Confusion:${results.engineB.radarData.confusion} | Authority:${results.engineB.radarData.authority}`);
  console.log(`   Tactics → Isolation:[${results.engineB.tacticsFound.isolation.length}] Fear/Relief:[${results.engineB.tacticsFound.fear_relief.length}] Overload:[${results.engineB.tacticsFound.cognitive_overload.length}]`);
  console.log(`\n🅒 ENGINE C — Friction Verifier`);
  console.log(`   Category  : ${results.engineC.category.toUpperCase()}`);
  console.log(`   Triggered : ${results.engineC.triggered}`);
  if (results.engineC.triggered) {
    console.log(`   Challenge : "${results.engineC.challenge}"`);
    console.log(`   Latency   : ${results.engineC.mockLatencyMs}ms → ${results.engineC.verdict}`);
  }
  console.log(`\n⚠️  COMBINED RISK SCORE: ${results.combinedRisk}% — ${results.riskLevel}`);
  console.log(`${divider}\n`);
}

// ─────────────────────────────────────────────
// API ENDPOINT
// ─────────────────────────────────────────────
app.post('/analyze', (req, res) => {
  const { text } = req.body;
  if (!text || text.trim().length === 0) {
    return res.status(400).json({ error: 'No text provided.' });
  }

  const resultA = engineA(text);
  const resultB = engineB(text);

  const combinedRisk = Math.min(100, Math.round((resultA.scoreA * 0.5) + (resultB.scoreB * 0.5)));
  const resultC = engineC(text, combinedRisk);

  const riskLevel =
    combinedRisk >= 75 ? 'CRITICAL — HIGH PROBABILITY SCAM' :
    combinedRisk >= 50 ? 'HIGH — SUSPICIOUS' :
    combinedRisk >= 25 ? 'MODERATE — REVIEW RECOMMENDED' :
    'LOW — LIKELY BENIGN';

  const results = {
    engineA: resultA,
    engineB: resultB,
    engineC: resultC,
    combinedRisk,
    riskLevel
  };

  lighthouse(text, results);
  res.json(results);
});

// ─────────────────────────────────────────────
// START SERVER
// ─────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🛡️  Triple-Engine Fraud Auditor — ONLINE`);
  console.log(`   Running at http://localhost:${PORT}`);
  console.log(`   Engines A, B & C armed and ready.\n`);
});
