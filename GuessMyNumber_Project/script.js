'use strict';

const LEVELS = { easy: 10, normal: 20, hard: 50 };
const START_SCORE = 20;

// State
let level = 'normal';
let maxNumber = LEVELS[level];
let secretNumber;
let score;
let guesses = [];
const highscores = JSON.parse(localStorage.getItem('highscores')) || {
  easy: 0,
  normal: 0,
  hard: 0,
};

// DOM elements (selected once)
const checkButton = document.querySelector('.check');
const againButton = document.querySelector('.again');
const guessElement = document.querySelector('.guess');
const guessesEl = document.querySelector('.guesses');
const scoreEl = document.querySelector('.score');
const highscoreEl = document.querySelector('.highscore');
const numberEl = document.querySelector('.number');
const betweenEl = document.querySelector('.between');
const levelButtons = document.querySelectorAll('.level-btn');

// Helpers
const generateSecret = function () {
  return Math.trunc(Math.random() * maxNumber) + 1;
};

const displayMessage = function (message) {
  document.querySelector('.message').textContent = message;
};

const displayGuesses = function () {
  guessesEl.textContent = guesses.length ? guesses.join(', ') : '-';
};

const displayHighscore = function () {
  highscoreEl.textContent = highscores[level];
};

const resetGame = function () {
  secretNumber = generateSecret();
  console.log(secretNumber)
  score = START_SCORE;
  guesses = [];

  checkButton.disabled = false;
  scoreEl.textContent = score;
  numberEl.textContent = '?';
  numberEl.style.width = '15rem';
  guessElement.value = '';
  guessElement.max = maxNumber;
  betweenEl.textContent = `(Between 1 and ${maxNumber})`;
  document.querySelector('body').style.backgroundColor = '#222';

  displayGuesses();
  displayHighscore();
  displayMessage('Start guessing...');
};

const handleCheck = function (event) {
  if (event.type === 'keydown' && event.key !== 'Enter') return;
  event.preventDefault();
  if (checkButton.disabled) return;

  const guess = Number(guessElement.value);

  // Invalid input (empty, out of range)
  if (!guess || guess < 1 || guess > maxNumber) {
    displayMessage(`Type a number between 1 and ${maxNumber}!`);
    return;
  }

  // Optional: same guess twice doesn't cost a point
  if (guesses.includes(guess)) {
    displayMessage('You already tried that! 🔁');
    return;
  }

  guesses.push(guess);
  displayGuesses();

  if (guess === secretNumber) {
    // Win
    checkButton.disabled = true;
    numberEl.textContent = secretNumber;
    numberEl.style.width = '30rem';
    document.querySelector('body').style.backgroundColor = '#60b347';
    displayMessage('Correct Guess 🌟');

    if (score > highscores[level]) {
      highscores[level] = score;
      localStorage.setItem('highscores', JSON.stringify(highscores));
      displayHighscore();
    }
  } else {
    // Wrong guess
    score--;
    scoreEl.textContent = score;

    if (score < 1) {
      checkButton.disabled = true;
      numberEl.textContent = secretNumber;
      displayMessage('Game Over! 😔');
    } else {
      displayMessage(guess > secretNumber ? 'Too High 📈' : 'Too Low 📉');
    }
  }
};

// Events
checkButton.addEventListener('click', handleCheck);
guessElement.addEventListener('keydown', handleCheck);
againButton.addEventListener('click', resetGame);
document.querySelector('.difficulty').addEventListener('click', function (e) {
  const btn = e.target.closest('.level-btn');
  if (!btn || btn.dataset.level === level) return;

  level = btn.dataset.level;
  maxNumber = LEVELS[level];

  levelButtons.forEach(b => b.classList.toggle('active', b === btn));
  resetGame();
});
// Start
resetGame();