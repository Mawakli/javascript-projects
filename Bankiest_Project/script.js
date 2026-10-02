'use strict';

/////////////////////////////////////////////////
// BANKIST APP

/////////////////////////////////////////////////
// Constants

const LOGOUT_SECONDS = 120;
const LOAN_DELAY_MS = 2500;
const LOAN_DEPOSIT_RULE = 0.1; // loan <= 10x the largest deposit

// Static demo rates: how many units of each currency equal 1 EUR
const EUR_RATES = { EUR: 1, USD: 1.17 };

// Convert via EUR and round to cents
const convert = (amount, from, to) =>
  Math.round((amount / EUR_RATES[from]) * EUR_RATES[to] * 100) / 100;

// Registration rules
const WELCOME_BONUS = 1000; // new accounts start with a deposit so they're usable
const NEW_ACCOUNT_INTEREST = 1.2; // %
const NAME_PATTERN = /^[\p{L}][\p{L}\s'-]{1,29}$/u; // letters, 2-30 chars
// No leading zero: PINs are stored as numbers, so 0123 would become 123
const PIN_PATTERN = /^[1-9]\d{3}$/;

/////////////////////////////////////////////////
// Data

const account1 = {
  owner: 'Hamza Berkchi',
  movements: [200, 455.23, -306.5, 25000, -642.21, -133.9, 79.97, 1300],
  interestRate: 1.2, // %
  pin: 1111,

  movementsDates: [
    '2019-11-18T21:31:17.178Z',
    '2019-12-23T07:42:02.383Z',
    '2020-01-28T09:15:04.904Z',
    '2020-04-01T10:17:24.185Z',
    '2020-05-08T14:11:59.604Z',
    '2020-07-26T17:01:17.194Z',
    '2020-07-28T23:36:17.929Z',
    '2020-08-01T10:51:36.790Z',
  ],
  currency: 'EUR',
  locale: 'pt-PT',
};

const account2 = {
  owner: 'Oussama Essaifi',
  movements: [5000, 3400, -150, -790, -3210, -1000, 8500, -30],
  interestRate: 1.5,
  pin: 2222,

  movementsDates: [
    '2019-11-01T13:15:33.035Z',
    '2019-11-30T09:48:16.867Z',
    '2019-12-25T06:04:23.907Z',
    '2020-01-25T14:18:46.235Z',
    '2020-02-05T16:33:06.386Z',
    '2020-04-10T14:43:26.374Z',
    '2020-06-25T18:49:59.371Z',
    '2020-07-26T12:01:20.894Z',
  ],
  currency: 'USD',
  locale: 'en-US',
};

/////////////////////////////////////////////////
// Persistence (localStorage)

const STORAGE_KEY = 'bankist-accounts';

const loadAccounts = function () {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    // Fall back to the demo accounts if nothing valid is saved
    if (Array.isArray(stored) && stored.length > 0) return stored;
  } catch (err) {
    console.error('Could not load saved accounts:', err);
  }
  return [account1, account2];
};

const saveAccounts = function () {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
  } catch (err) {
    console.error('Could not save accounts:', err);
  }
};

const accounts = loadAccounts();

/////////////////////////////////////////////////
// Elements
const labelWelcome = document.querySelector('.welcome');
const labelDate = document.querySelector('.date');
const labelBalance = document.querySelector('.balance__value');
const labelSumIn = document.querySelector('.summary__value--in');
const labelSumOut = document.querySelector('.summary__value--out');
const labelSumInterest = document.querySelector('.summary__value--interest');
const labelTimer = document.querySelector('.timer');

const containerApp = document.querySelector('.app');
const containerMovements = document.querySelector('.movements');

const btnLogin = document.querySelector('.login__btn');
const btnTransfer = document.querySelector('.form__btn--transfer');
const btnLoan = document.querySelector('.form__btn--loan');
const btnClose = document.querySelector('.form__btn--close');
const btnSort = document.querySelector('.btn--sort');
const btnLogout = document.querySelector('.btn--logout');

const btnOpenRegister = document.querySelector('.btn--open-register');
const btnsCloseModal = document.querySelectorAll('.modal__close');
const modal = document.querySelector('.register-modal');
const overlay = document.querySelector('.overlay');
const formRegister = document.querySelector('.modal__form');
const inputRegName = document.querySelector('.modal__input--name');
const inputRegPin = document.querySelector('.modal__input--pin');
const selectRegCurrency = document.querySelector('.modal__input--currency');

const filterButtons = document.querySelectorAll('.filters__btn');
const inputFilterFrom = document.querySelector('.filters__input--from');
const inputFilterTo = document.querySelector('.filters__input--to');
const btnFilterClear = document.querySelector('.filters__clear');
const labelFilterCount = document.querySelector('.filters__count');
const btnFilter = document.querySelector('.btn--filter');
const filterPanel = document.querySelector('.filter-panel');

const btnChart = document.querySelector('.btn--chart');
const chartModal = document.querySelector('.chart-modal');
const chartBody = document.querySelector('.chart-modal__body');
const chartCaption = document.querySelector('.chart-modal__caption');

const inputLoginUsername = document.querySelector('.login__input--user');
const inputLoginPin = document.querySelector('.login__input--pin');
const inputTransferTo = document.querySelector('.form__input--to');
const inputTransferAmount = document.querySelector('.form__input--amount');
const inputLoanAmount = document.querySelector('.form__input--loan-amount');
const inputCloseUsername = document.querySelector('.form__input--user');
const inputClosePin = document.querySelector('.form__input--pin');

/////////////////////////////////////////////////
// State
let currentAccount, timer, toastTimer;
let sorted = false;

// type: 'all' | 'deposits' | 'withdrawals'; from/to are timestamps (or null)
const DEFAULT_FILTERS = { type: 'all', from: null, to: null };
let filters = { ...DEFAULT_FILTERS };

/////////////////////////////////////////////////
// Helpers

// Normalise usernames typed by the user ("  JS " -> "js")
const cleanUsername = value => value.trim().toLowerCase();

// FIX: opacity: 0 alone leaves the app clickable, so also block pointer events
const showApp = function () {
  containerApp.style.opacity = 1;
  containerApp.style.pointerEvents = 'auto';
};

const hideApp = function () {
  containerApp.style.opacity = 0;
  containerApp.style.pointerEvents = 'none';
};

// FIX: feedback for the user (errors and successes) instead of failing silently
const showMessage = function (text, type = 'error', duration = 3000) {
  let toast = document.querySelector('.toast');

  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    Object.assign(toast.style, {
      position: 'fixed',
      bottom: '3rem',
      left: '50%',
      transform: 'translateX(-50%)',
      padding: '1.2rem 2.4rem',
      borderRadius: '1rem',
      color: '#fff',
      fontSize: '1.5rem',
      fontWeight: '600',
      zIndex: '1000',
      transition: 'opacity 0.3s',
      pointerEvents: 'none',
    });
    document.body.append(toast);
  }

  toast.textContent = text;
  toast.style.background = type === 'error' ? '#f5465d' : '#39b385';
  toast.style.opacity = 1;

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.style.opacity = 0), duration);
};

// Small button to wipe saved data and restore the demo accounts
const createResetButton = function () {
  const btn = document.createElement('button');
  btn.textContent = 'Reset demo data';
  Object.assign(btn.style, {
    position: 'fixed',
    bottom: '1rem',
    left: '1rem',
    padding: '0.6rem 1.2rem',
    fontSize: '1.2rem',
    fontFamily: 'inherit',
    background: 'transparent',
    border: '1px solid currentColor',
    borderRadius: '0.6rem',
    color: 'inherit',
    opacity: '0.6',
    cursor: 'pointer',
  });
  btn.addEventListener('click', function () {
    if (!confirm('Reset all accounts to the original demo data?')) return;
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
  });
  document.body.append(btn);
};
createResetButton();

/////////////////////////////////////////////////
// Functions

const formatMovementDate = function (date, locale) {
  const calcDaysPassed = (date1, date2) =>
    Math.round(Math.abs(date2 - date1) / (1000 * 60 * 60 * 24));

  const daysPassed = calcDaysPassed(new Date(), date);

  if (daysPassed === 0) return 'Today';
  if (daysPassed === 1) return 'Yesterday';
  if (daysPassed <= 7) return `${daysPassed} days ago`;

  return new Intl.DateTimeFormat(locale).format(date);
};

const formatCur = function (value, locale, currency) {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency,
  }).format(value);
};

const matchesFilters = function (item) {
  const { type, from, to } = filters;

  if (type === 'deposits' && item.movement < 0) return false;
  if (type === 'withdrawals' && item.movement > 0) return false;

  const time = new Date(item.movementDate).getTime();
  if (from !== null && time < from) return false;
  if (to !== null && time > to) return false;

  return true;
};

const resetFilters = function () {
  filters = { ...DEFAULT_FILTERS };
  filterButtons.forEach(btn =>
    btn.classList.toggle('filters__btn--active', btn.dataset.type === 'all')
  );
  inputFilterFrom.value = inputFilterTo.value = '';
};

const closeFilterPanel = function () {
  filterPanel.classList.add('hidden');
  btnFilter.setAttribute('aria-expanded', 'false');
};

// Sorting and filtering both start from a clean slate for each session
const resetViewState = function () {
  sorted = false;
  resetFilters();
  closeFilterPanel();
};

const displayMovements = function (acc) {
  containerMovements.innerHTML = '';

  // Keep each movement's original number so sorting/filtering doesn't renumber
  const allMovements = acc.movements.map((mov, i) => ({
    number: i + 1,
    movement: mov,
    movementDate: acc.movementsDates.at(i),
  }));

  const visible = allMovements.filter(matchesFilters);

  if (sorted) visible.sort((a, b) => a.movement - b.movement);

  visible.forEach(function (obj) {
    const { number, movement, movementDate } = obj;
    const type = movement > 0 ? 'deposit' : 'withdrawal';

    const date = new Date(movementDate);
    const displayDate = formatMovementDate(date, acc.locale);

    const formattedMov = formatCur(movement, acc.locale, acc.currency);

    const html = `
      <div class="movements__row">
        <div class="movements__type movements__type--${type}">${number} ${type}</div>
        <div class="movements__date">${displayDate}</div>
        <div class="movements__value">${formattedMov}</div>
      </div>
    `;

    containerMovements.insertAdjacentHTML('afterbegin', html);
  });

  if (visible.length === 0) {
    const text =
      allMovements.length === 0
        ? 'No movements yet'
        : 'No movements match these filters';
    containerMovements.innerHTML = `<div class="movements__empty">${text}</div>`;
  }

  labelFilterCount.textContent = `${visible.length} of ${allMovements.length}`;

  btnFilter.classList.toggle(
    'btn--filter-active',
    filters.type !== 'all' || filters.from !== null || filters.to !== null
  );
};

const calcDisplayBalance = function (acc) {
  acc.balance = acc.movements.reduce((sum, mov) => sum + mov, 0);
  labelBalance.textContent = formatCur(acc.balance, acc.locale, acc.currency);
};

const calcDisplaySummary = function (acc) {
  const incomes = acc.movements
    .filter(mov => mov > 0)
    .reduce((sum, mov) => sum + mov, 0);
  labelSumIn.textContent = formatCur(incomes, acc.locale, acc.currency);

  const out = acc.movements
    .filter(mov => mov < 0)
    .reduce((sum, mov) => sum + mov, 0);
  labelSumOut.textContent = formatCur(Math.abs(out), acc.locale, acc.currency);

  const interest = acc.movements
    .filter(mov => mov > 0)
    .map(deposit => (deposit * acc.interestRate) / 100)
    .filter(int => int >= 1)
    .reduce((sum, int) => sum + int, 0);
  labelSumInterest.textContent = formatCur(interest, acc.locale, acc.currency);
};

// Initials of the owner; if taken, add a number (js, js2, js3...)
const generateUsername = function (owner, accs) {
  const base = owner
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map(name => name[0])
    .join('');

  let username = base;
  let n = 2;
  while (accs.some(acc => acc.username === username)) username = `${base}${n++}`;
  return username;
};

const createUsernames = function (accs) {
  accs.forEach(function (acc) {
    // Don't overwrite usernames that were already generated and saved
    acc.username ??= generateUsername(acc.owner, accs);
  });
};
createUsernames(accounts);

const updateUI = function (acc) {
  // displayMovements reads the current sort/filter state itself
  displayMovements(acc);
  calcDisplayBalance(acc);
  calcDisplaySummary(acc);
};

// FIX: one place that fully resets the session (timeout, close account)
const logOut = function () {
  clearInterval(timer);
  currentAccount = undefined;
  resetViewState();
  closeModal();
  labelWelcome.textContent = 'Log in to get started';
  hideApp();
};

const startLogOutTimer = function () {
  const tick = function () {
    const min = String(Math.trunc(time / 60)).padStart(2, 0);
    const sec = String(time % 60).padStart(2, 0);

    labelTimer.textContent = `${min}:${sec}`;

    // When 0 seconds, log out the user
    if (time === 0) logOut();

    time--;
  };

  let time = LOGOUT_SECONDS;

  tick();
  const timer = setInterval(tick, 1000);

  return timer;
};

const resetTimer = function () {
  clearInterval(timer);
  timer = startLogOutTimer();
};

///////////////////////////////////////
// Event handlers

hideApp();

btnLogin.addEventListener('click', function (e) {
  e.preventDefault();

  // FIX: only assign currentAccount once the PIN is verified, otherwise a
  // wrong PIN would silently switch the active account
  const account = accounts.find(
    acc => acc.username === cleanUsername(inputLoginUsername.value)
  );

  if (account?.pin !== +inputLoginPin.value) {
    showMessage('Wrong username or PIN');
    inputLoginPin.value = '';
    return;
  }

  currentAccount = account;

  labelWelcome.textContent = `Welcome back, ${
    currentAccount.owner.split(' ')[0]
  }`;
  showApp();

  // Current date and time
  const now = new Date();
  const options = {
    hour: 'numeric',
    minute: 'numeric',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  };
  labelDate.textContent = new Intl.DateTimeFormat(
    currentAccount.locale,
    options
  ).format(now);

  // Clear input fields
  inputLoginUsername.value = inputLoginPin.value = '';
  inputLoginPin.blur();

  resetViewState();
  resetTimer();
  updateUI(currentAccount);
});

btnTransfer.addEventListener('click', function (e) {
  e.preventDefault();
  if (!currentAccount) return;

  const amount = +inputTransferAmount.value;
  const receiverAcc = accounts.find(
    acc => acc.username === cleanUsername(inputTransferTo.value)
  );

  // FIX: tell the user exactly why the transfer was refused
  if (!(amount > 0)) return showMessage('Enter an amount greater than 0');
  if (!receiverAcc) return showMessage('No account with that username');
  if (receiverAcc.username === currentAccount.username)
    return showMessage("You can't transfer money to yourself");
  if (currentAccount.balance < amount)
    return showMessage('Insufficient balance');

  // The amount is in the sender's currency; the receiver gets it converted
  const received = convert(
    amount,
    currentAccount.currency,
    receiverAcc.currency
  );

  // Doing the transfer
  currentAccount.movements.push(-amount);
  receiverAcc.movements.push(received);

  const now = new Date().toISOString();
  currentAccount.movementsDates.push(now);
  receiverAcc.movementsDates.push(now);
  saveAccounts();

  inputTransferAmount.value = inputTransferTo.value = '';
  const receiverName = receiverAcc.owner.split(' ')[0];
  const sentText = formatCur(
    amount,
    currentAccount.locale,
    currentAccount.currency
  );
  const receivedText = formatCur(
    received,
    receiverAcc.locale,
    receiverAcc.currency
  );
  showMessage(
    currentAccount.currency === receiverAcc.currency
      ? `Sent ${sentText} to ${receiverName}`
      : `Sent ${sentText}, ${receiverName} received ${receivedText}`,
    'success'
  );

  updateUI(currentAccount);
  resetTimer();
});

btnLoan.addEventListener('click', function (e) {
  e.preventDefault();
  if (!currentAccount) return;

  const amount = Math.floor(inputLoanAmount.value);

  if (!(amount > 0)) return showMessage('Enter a loan amount greater than 0');

  if (!currentAccount.movements.some(mov => mov >= amount * LOAN_DEPOSIT_RULE))
    return showMessage('Loan refused: it must be at most 10x your largest deposit');

  inputLoanAmount.value = '';
  showMessage('Loan request received, processing...', 'success');

  // FIX: remember who asked, because the user may log out before the delay ends
  const loanAccount = currentAccount;

  setTimeout(function () {
    loanAccount.movements.push(amount);
    loanAccount.movementsDates.push(new Date().toISOString());
    saveAccounts();

    // Only touch the UI/timer if that account is still the active one
    if (currentAccount === loanAccount) {
      updateUI(loanAccount);
      resetTimer();
      showMessage('Loan approved', 'success');
    }
  }, LOAN_DELAY_MS);
});

btnClose.addEventListener('click', function (e) {
  e.preventDefault();
  if (!currentAccount) return;

  if (
    cleanUsername(inputCloseUsername.value) === currentAccount.username &&
    +inputClosePin.value === currentAccount.pin
  ) {
    const index = accounts.findIndex(
      acc => acc.username === currentAccount.username
    );
    accounts.splice(index, 1);
    saveAccounts();

    // FIX: full reset (timer, currentAccount, welcome text), not just hiding
    logOut();
    showMessage('Account closed', 'success');
  } else {
    showMessage('Wrong username or PIN');
  }

  inputCloseUsername.value = inputClosePin.value = '';
});

btnSort.addEventListener('click', function (e) {
  e.preventDefault();
  if (!currentAccount) return;

  sorted = !sorted;
  displayMovements(currentAccount);
});

btnLogout.addEventListener('click', function () {
  logOut();
  showMessage('You have been logged out', 'success');
});

///////////////////////////////////////
// Account registration

// Currency options come from the same table used for conversion
Object.keys(EUR_RATES).forEach(cur =>
  selectRegCurrency.insertAdjacentHTML(
    'beforeend',
    `<option value="${cur}">${cur}</option>`
  )
);

const capitalizeName = name =>
  name
    .split(' ')
    .map(word => word[0].toUpperCase() + word.slice(1))
    .join(' ');

const openModal = function () {
  modal.classList.remove('hidden');
  overlay.classList.remove('hidden');
  inputRegName.focus();
};

const closeModal = function () {
  modal.classList.add('hidden');
  chartModal.classList.add('hidden');
  overlay.classList.add('hidden');
  formRegister.reset();
};

btnOpenRegister.addEventListener('click', openModal);
btnsCloseModal.forEach(btn => btn.addEventListener('click', closeModal));
overlay.addEventListener('click', closeModal);

document.addEventListener('keydown', function (e) {
  // The overlay is visible whenever any modal is open
  if (e.key === 'Escape' && !overlay.classList.contains('hidden')) closeModal();
});

// 'submit' (not 'click') so pressing Enter inside the form works too
formRegister.addEventListener('submit', function (e) {
  e.preventDefault();

  // Collapse extra spaces: "  ali   ben  " -> "ali ben"
  const owner = inputRegName.value.trim().replace(/\s+/g, ' ');
  const pin = inputRegPin.value;
  const currency = selectRegCurrency.value;

  if (!NAME_PATTERN.test(owner))
    return showMessage('Enter a valid name (letters only, 2-30 characters)');
  if (!PIN_PATTERN.test(pin))
    return showMessage('PIN must be 4 digits and cannot start with 0');

  const newAccount = {
    owner: capitalizeName(owner),
    movements: [WELCOME_BONUS],
    movementsDates: [new Date().toISOString()],
    interestRate: NEW_ACCOUNT_INTEREST,
    pin: +pin,
    currency,
    locale: navigator.language,
  };
  newAccount.username = generateUsername(newAccount.owner, accounts);

  accounts.push(newAccount);
  saveAccounts();
  closeModal();

  // Pre-fill the login so the new user only has to type the PIN
  inputLoginUsername.value = newAccount.username;
  inputLoginPin.focus();

  showMessage(
    `Account created! Your username is "${newAccount.username}". Log in with your PIN.`,
    'success',
    7000
  );
});

///////////////////////////////////////
// Filtering movements

const applyFilters = function () {
  if (!currentAccount) return;

  if (filters.from !== null && filters.to !== null && filters.from > filters.to)
    showMessage('The "From" date is after the "To" date');

  displayMovements(currentAccount);
};

// Date inputs give 'YYYY-MM-DD'; turn them into timestamps covering the whole day
const startOfDay = value =>
  value ? new Date(`${value}T00:00:00`).getTime() : null;
const endOfDay = value =>
  value ? new Date(`${value}T23:59:59.999`).getTime() : null;

filterButtons.forEach(btn =>
  btn.addEventListener('click', function () {
    filters.type = btn.dataset.type;
    filterButtons.forEach(b =>
      b.classList.toggle('filters__btn--active', b === btn)
    );
    applyFilters();
  })
);

inputFilterFrom.addEventListener('change', function () {
  filters.from = startOfDay(inputFilterFrom.value);
  applyFilters();
});

inputFilterTo.addEventListener('change', function () {
  filters.to = endOfDay(inputFilterTo.value);
  applyFilters();
});

btnFilterClear.addEventListener('click', function () {
  resetFilters();
  applyFilters();
});

// Filter panel (popover attached to the FILTER button)
btnFilter.addEventListener('click', function () {
  const isHidden = filterPanel.classList.toggle('hidden');
  btnFilter.setAttribute('aria-expanded', String(!isHidden));
});

// Click anywhere outside the panel and its buttons closes it
document.addEventListener('click', function (e) {
  if (filterPanel.classList.contains('hidden')) return;
  if (!e.target.closest('.summary__actions')) closeFilterPanel();
});

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') closeFilterPanel();
});

///////////////////////////////////////
// Spending chart (plain SVG, no library)

const CHART_MONTHS = 6; // show the last N months that have activity

// Group movements by month: { key: '2020-07', date, income, spending }
const monthlyTotals = function (acc) {
  const months = new Map();

  acc.movements.forEach((mov, i) => {
    const date = new Date(acc.movementsDates[i]);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, 0)}`;

    const month = months.get(key) ?? { key, date, income: 0, spending: 0 };
    if (mov > 0) month.income += mov;
    else month.spending += Math.abs(mov);
    months.set(key, month);
  });

  return [...months.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-CHART_MONTHS);
};

// Round the top of the axis up to a "nice" number (e.g. 25 000 -> 25 000, 26 000 -> 30 000)
const niceMax = function (value) {
  const pow = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(
    n => n * pow >= value
  );
  return step * pow;
};

const buildChartSvg = function (acc, data) {
  const W = 560;
  const H = 300;
  const margin = { top: 20, right: 16, bottom: 44, left: 62 };
  const plotW = W - margin.left - margin.right;
  const plotH = H - margin.top - margin.bottom;
  const baseline = margin.top + plotH;

  const largest = Math.max(...data.flatMap(m => [m.income, m.spending]));
  const max = niceMax(largest || 1);
  const y = value => baseline - (value / max) * plotH;

  const compact = new Intl.NumberFormat(acc.locale, {
    style: 'currency',
    currency: acc.currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  });
  const monthLabel = new Intl.DateTimeFormat(acc.locale, {
    month: 'short',
    year: '2-digit',
  });

  // Horizontal grid lines + value labels on the left
  const TICKS = 4;
  const grid = Array.from({ length: TICKS + 1 }, (_, i) => {
    const value = (max / TICKS) * i;
    return `
      <line class="chart__grid" x1="${margin.left}" x2="${W - margin.right}" y1="${y(value)}" y2="${y(value)}" />
      <text class="chart__label" x="${margin.left - 8}" y="${y(value) + 4}" text-anchor="end">${compact.format(value)}</text>`;
  }).join('');

  // Two bars (in / out) per month, with a hover tooltip on each
  const groupW = plotW / data.length;
  const barW = Math.min(groupW * 0.32, 34);

  const bars = data
    .map(m => {
      const center = margin.left + groupW * data.indexOf(m) + groupW / 2;
      const label = monthLabel.format(m.date);

      const bar = (cls, name, value, x) => `
        <rect class="chart__bar ${cls}" x="${x}" y="${y(value)}" width="${barW}" height="${baseline - y(value)}" rx="3">
          <title>${label} - ${name}: ${formatCur(value, acc.locale, acc.currency)}</title>
        </rect>`;

      return `
        ${bar('chart__bar--in', 'In', m.income, center - barW - 2)}
        ${bar('chart__bar--out', 'Out', m.spending, center + 2)}
        <text class="chart__label" x="${center}" y="${baseline + 20}" text-anchor="middle">${label}</text>`;
    })
    .join('');

  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Money in and out per month">${grid}${bars}</svg>`;
};

const buildChartStats = function (acc, data) {
  const monthLabel = new Intl.DateTimeFormat(acc.locale, {
    month: 'long',
    year: 'numeric',
  });

  const avgSpending =
    data.reduce((sum, m) => sum + m.spending, 0) / data.length;
  const topMonth = data.reduce((a, b) => (b.spending > a.spending ? b : a));

  return `
    <div class="chart-stats">
      <div>
        <p class="chart-stats__label">Avg. monthly spending</p>
        <p class="chart-stats__value">${formatCur(avgSpending, acc.locale, acc.currency)}</p>
      </div>
      <div>
        <p class="chart-stats__label">Highest spending month</p>
        <p class="chart-stats__value">${
          topMonth.spending > 0
            ? `${monthLabel.format(topMonth.date)} · ${formatCur(topMonth.spending, acc.locale, acc.currency)}`
            : '-'
        }</p>
      </div>
    </div>`;
};

const showSpendingChart = function () {
  if (!currentAccount) return;

  const data = monthlyTotals(currentAccount);

  chartCaption.textContent =
    data.length === 1
      ? 'Showing 1 month with activity'
      : `Showing the last ${data.length} months with activity`;
  chartBody.innerHTML =
    buildChartSvg(currentAccount, data) +
    buildChartStats(currentAccount, data);

  chartModal.classList.remove('hidden');
  overlay.classList.remove('hidden');
};

btnChart.addEventListener('click', showSpendingChart);

///////////////////////////////////////
// Dark mode
// The initial theme is set by a tiny inline script in <head> (before first
// paint). This code keeps the button, the saved choice and the page in sync.

const THEME_KEY = 'bankist-theme';
const btnTheme = document.querySelector('.theme-toggle');

const getSavedTheme = function () {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch (err) {
    return null;
  }
};

const applyTheme = function (theme) {
  document.documentElement.dataset.theme = theme;
  btnTheme.textContent = theme === 'dark' ? '\u2600' : '\u263E'; // sun / moon
  btnTheme.setAttribute(
    'aria-label',
    theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
  );
};

applyTheme(document.documentElement.dataset.theme || 'light');

btnTheme.addEventListener('click', function () {
  const next =
    document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);

  try {
    localStorage.setItem(THEME_KEY, next);
  } catch (err) {
    console.error('Could not save theme:', err);
  }
});

// Follow the operating system's theme, but only until the user picks one
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
  if (!getSavedTheme()) applyTheme(e.matches ? 'dark' : 'light');
});