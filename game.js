// ============================================================
// MATH RUSH — game engine
// ============================================================
// The interesting part of this project is generateQuestion(level).
// Instead of storing a fixed list of questions, we generate them
// on the fly based on the current level number. Higher levels swap
// in harder operation types and start including "trap" wrong
// answers that match a common mistake (e.g. ignoring order of
// operations). This is the kind of thing interviewers like to see
// because it shows algorithmic thinking instead of hardcoded data.
// ============================================================

const QUESTIONS_PER_LEVEL = 5;
const BASE_TIME_MS = 12000; // time given for a question at level 1
const MIN_TIME_MS = 4000;   // time never drops below this, no matter how high the level
const STARTING_LIVES = 3;

// ---------- Small helpers ----------
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Turns a correct answer + a set of distractors into a shuffled,
// de-duplicated list of 4 multiple-choice options.
function buildChoices(correct, distractors) {
  const unique = new Set(distractors.filter(d => d !== correct));
  const choices = [correct, ...unique].slice(0, 4);
  // If we somehow don't have 4 unique choices, pad with nearby numbers
  while (choices.length < 4) {
    const filler = correct + randomInt(-10, 10);
    if (!choices.includes(filler)) choices.push(filler);
  }
  return shuffle(choices);
}

// ---------- Question generators, one per difficulty tier ----------
// Each generator returns { text, answer, choices }.
// The "tier" a level belongs to is decided in generateQuestion() below.

function genAddSub(level) {
  const range = 10 + level * 5;
  const a = randomInt(1, range);
  const b = randomInt(1, range);
  const isAdd = Math.random() < 0.5;
  const answer = isAdd ? a + b : a - b;
  const text = isAdd ? `${a} + ${b}` : `${a} - ${b}`;
  // Common mistakes: off-by-one, or swapping + / - on subtraction
  const distractors = [answer + 1, answer - 1, isAdd ? a - b : a + b];
  return { text, answer, choices: buildChoices(answer, distractors) };
}

function genMulDiv(level) {
  const useDivision = Math.random() < 0.5;
  if (useDivision) {
    // Build a division problem that always divides evenly
    const divisor = randomInt(2, 9);
    const answer = randomInt(2, 12);
    const dividend = divisor * answer;
    const distractors = [answer + 1, answer - 1, dividend - divisor];
    return {
      text: `${dividend} ÷ ${divisor}`,
      answer,
      choices: buildChoices(answer, distractors)
    };
  }
  const a = randomInt(2, 9 + Math.floor(level / 2));
  const b = randomInt(2, 12);
  const answer = a * b;
  // Classic trap: adding instead of multiplying
  const distractors = [answer + a, answer - b, a + b];
  return { text: `${a} × ${b}`, answer, choices: buildChoices(answer, distractors) };
}

function genOrderOfOperations(level) {
  // This tier is where the game gets "tricky" — someone who does
  // left-to-right instead of proper order of operations (BODMAS/PEMDAS)
  // will land on a specific wrong answer, which we deliberately
  // include as a distractor.
  const a = randomInt(2, 12);
  const b = randomInt(2, 9);
  const c = randomInt(2, 9);
  const useParens = level >= 9 && Math.random() < 0.5;

  if (useParens) {
    // (a + b) * c  vs the trap of computing a + (b * c)
    const correct = (a + b) * c;
    const trap = a + (b * c);
    const text = `(${a} + ${b}) × ${c}`;
    return { text, answer: correct, choices: buildChoices(correct, [trap, correct + c, correct - c]) };
  }

  // a + b * c  →  correct order does multiplication first
  const correct = a + b * c;
  const trap = (a + b) * c; // the left-to-right mistake
  const text = `${a} + ${b} × ${c}`;
  return { text, answer: correct, choices: buildChoices(correct, [trap, correct + 1, correct - 1]) };
}

function genNegativesAndBigger(level) {
  // Highest tier: bigger numbers, subtraction that can go negative,
  // still wrapped in an order-of-operations shape for extra bite.
  const a = randomInt(5, 20);
  const b = randomInt(10, 25);
  const c = randomInt(2, 6);
  const correct = a - b * c;
  const trap = (a - b) * c;
  const text = `${a} - ${b} × ${c}`;
  return { text, answer: correct, choices: buildChoices(correct, [trap, correct + c, correct - c]) };
}

// ---------- The dispatcher ----------
// This is the function the rest of the game calls. It picks which
// tier of question to generate based on the level number, so
// difficulty ramps up automatically as the player progresses.
function generateQuestion(level) {
  if (level <= 2) return genAddSub(level);
  if (level <= 5) return genMulDiv(level);
  if (level <= 8) return genOrderOfOperations(level);
  return genNegativesAndBigger(level);
}

// ============================================================
// Game state + UI wiring
// ============================================================

const state = {
  level: 1,
  questionIndexInLevel: 0,
  score: 0,
  lives: STARTING_LIVES,
  streak: 0,
  currentQuestion: null,
  timerStart: null,
  timerDuration: BASE_TIME_MS,
  timerRAF: null,
  locked: false // true while showing correct/wrong feedback, to ignore extra clicks
};

// ---------- Element refs ----------
const startScreen = document.getElementById('startScreen');
const gameScreen = document.getElementById('gameScreen');
const levelCompleteScreen = document.getElementById('levelCompleteScreen');
const gameOverScreen = document.getElementById('gameOverScreen');

const startBtn = document.getElementById('startBtn');
const nextLevelBtn = document.getElementById('nextLevelBtn');
const retryBtn = document.getElementById('retryBtn');

const bestScoreDisplay = document.getElementById('bestScoreDisplay');
const levelDisplay = document.getElementById('levelDisplay');
const scoreDisplay = document.getElementById('scoreDisplay');
const livesDisplay = document.getElementById('livesDisplay');
const progressFill = document.getElementById('progressFill');
const timerBar = document.getElementById('timerBar');
const questionText = document.getElementById('questionText');
const answersGrid = document.getElementById('answersGrid');
const feedback = document.getElementById('feedback');
const streakBadge = document.getElementById('streakBadge');
const streakCount = document.getElementById('streakCount');

const completedLevel = document.getElementById('completedLevel');
const levelSummary = document.getElementById('levelSummary');
const finalLevel = document.getElementById('finalLevel');
const finalScore = document.getElementById('finalScore');
const newBestBadge = document.getElementById('newBestBadge');

// ---------- localStorage for best score ----------
// This is what makes progress "persist" without needing a backend —
// perfectly fine for a single-player local high score.
function getBestScore() {
  return Number(localStorage.getItem('mathRushBestScore') || 0);
}
function setBestScoreIfHigher(score) {
  const best = getBestScore();
  if (score > best) {
    localStorage.setItem('mathRushBestScore', String(score));
    return true;
  }
  return false;
}

bestScoreDisplay.textContent = getBestScore();

// ---------- Screen switching ----------
function showScreen(el) {
  [startScreen, gameScreen, levelCompleteScreen, gameOverScreen].forEach(s => s.classList.add('hidden'));
  el.classList.remove('hidden');
}

// ---------- Starting / restarting ----------
startBtn.addEventListener('click', startGame);
retryBtn.addEventListener('click', startGame);
nextLevelBtn.addEventListener('click', () => {
  state.level += 1;
  state.questionIndexInLevel = 0;
  showScreen(gameScreen);
  nextQuestion();
});

function startGame() {
  state.level = 1;
  state.questionIndexInLevel = 0;
  state.score = 0;
  state.lives = STARTING_LIVES;
  state.streak = 0;
  showScreen(gameScreen);
  nextQuestion();
}

// ---------- Question flow ----------
function nextQuestion() {
  if (state.questionIndexInLevel >= QUESTIONS_PER_LEVEL) {
    finishLevel();
    return;
  }

  state.locked = false;
  state.currentQuestion = generateQuestion(state.level);

  // Time budget shrinks as levels rise, but never below MIN_TIME_MS
  state.timerDuration = Math.max(MIN_TIME_MS, BASE_TIME_MS - state.level * 600);

  renderHUD();
  renderQuestion();
  startTimer();
}

function renderHUD() {
  levelDisplay.textContent = state.level;
  scoreDisplay.textContent = state.score;
  livesDisplay.textContent = '❤️'.repeat(state.lives) + '🖤'.repeat(STARTING_LIVES - state.lives);
  progressFill.style.width = `${(state.questionIndexInLevel / QUESTIONS_PER_LEVEL) * 100}%`;

  if (state.streak >= 2) {
    streakBadge.classList.remove('hidden');
    streakCount.textContent = state.streak;
  } else {
    streakBadge.classList.add('hidden');
  }
}

function renderQuestion() {
  feedback.textContent = '';
  questionText.textContent = `${state.currentQuestion.text} = ?`;
  answersGrid.innerHTML = '';

  state.currentQuestion.choices.forEach(choice => {
    const btn = document.createElement('button');
    btn.className = 'answer-btn';
    btn.textContent = choice;
    btn.addEventListener('click', () => handleAnswer(choice, btn));
    answersGrid.appendChild(btn);
  });
}

function handleAnswer(choice, btnEl) {
  if (state.locked) return;
  state.locked = true;
  stopTimer();

  const correct = choice === state.currentQuestion.answer;
  const allButtons = answersGrid.querySelectorAll('.answer-btn');
  allButtons.forEach(b => b.disabled = true);

  if (correct) {
    btnEl.classList.add('correct');
    state.streak += 1;
    // Faster answers and longer streaks earn more points
    const timeLeftRatio = getTimeLeftRatio();
    const basePoints = 10 * state.level;
    const speedBonus = Math.round(basePoints * timeLeftRatio * 0.5);
    const streakBonus = Math.min(state.streak, 5) * 5;
    const gained = basePoints + speedBonus + streakBonus;
    state.score += gained;
    feedback.textContent = `+${gained} points${state.streak >= 2 ? ` · streak x${state.streak}` : ''}`;
  } else {
    btnEl.classList.add('wrong');
    allButtons.forEach(b => {
      if (Number(b.textContent) === state.currentQuestion.answer) b.classList.add('correct');
    });
    state.streak = 0;
    state.lives -= 1;
    feedback.textContent = `Correct answer was ${state.currentQuestion.answer}`;
  }

  renderHUD();

  setTimeout(() => {
    if (state.lives <= 0) {
      endGame();
      return;
    }
    state.questionIndexInLevel += 1;
    nextQuestion();
  }, 1100);
}

function finishLevel() {
  completedLevel.textContent = state.level;
  levelSummary.textContent = `Score so far: ${state.score}. Level ${state.level + 1} will be a little tighter on time.`;
  showScreen(levelCompleteScreen);
}

function endGame() {
  stopTimer();
  finalLevel.textContent = state.level;
  finalScore.textContent = state.score;
  const isNewBest = setBestScoreIfHigher(state.score);
  newBestBadge.textContent = isNewBest ? '🏆 New best score!' : '';
  bestScoreDisplay.textContent = getBestScore();
  showScreen(gameOverScreen);
}

// ---------- Timer ----------
// Uses requestAnimationFrame so the bar animates smoothly instead of
// jumping in fixed steps, and reading time-left ratio for scoring.
function startTimer() {
  state.timerStart = performance.now();
  timerBar.style.background = '';
  tickTimer();
}

function tickTimer() {
  const elapsed = performance.now() - state.timerStart;
  const ratio = Math.max(0, 1 - elapsed / state.timerDuration);
  timerBar.style.width = `${ratio * 100}%`;

  if (ratio < 0.25) timerBar.style.background = 'var(--pink)';
  else if (ratio < 0.5) timerBar.style.background = 'var(--yellow)';

  if (elapsed >= state.timerDuration) {
    if (!state.locked) {
      handleAnswer(null, { classList: { add: () => {} } }); // time's up = counts as wrong
    }
    return;
  }
  state.timerRAF = requestAnimationFrame(tickTimer);
}

function stopTimer() {
  if (state.timerRAF) cancelAnimationFrame(state.timerRAF);
}

function getTimeLeftRatio() {
  const elapsed = performance.now() - state.timerStart;
  return Math.max(0, 1 - elapsed / state.timerDuration);
                                             }
