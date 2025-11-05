// script.js — загружает suicides.csv и data/codes.json, рендерит пары с флагами

// Утилиты
let score = 0;
let attempts = 0;
let streak = 0;
let bestStreak = 0;
let history = [];

function normalizeName(s) {
  if (!s) return '';
  return s
    .toString()
    .trim()
    .replace(/^"|"$/g, '')       // убрать внешние кавычки
    .replace(/\s+/g, ' ')        // множественные пробелы → один
    .toLowerCase();
}

// Попробуем загрузить codes.json, поддерживая JSON и простой TSV/CSV lines
async function loadCodes() {
  const url = 'data/codes.json';
  try {
    const res = await fetch(url);
    const txt = await res.text();
    // 1) Попробуем распарсить как JSON
    try {
      const obj = JSON.parse(txt);
      // ожидаем формат { "ad": "Andorra", ... }
      const map = {};
      for (const [code, name] of Object.entries(obj)) {
        map[normalizeName(name)] = code.toLowerCase();
      }
      return map;
    } catch (e) {
      // не JSON — разберём построчно
      const lines = txt.trim().split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const map = {};
      for (const line of lines) {
        // разделитель: таб или запятая
        let parts = line.split('\t');
        if (parts.length < 2) parts = line.split(',');
        if (parts.length >= 2) {
          let code = parts[0].trim().replace(/^"|"$/g, '').toLowerCase();
          let name = parts.slice(1).join(',').trim().replace(/^"|"$/g, '');
          if (code && name) map[normalizeName(name)] = code;
        }
      }
      return map;
    }
  } catch (err) {
    console.warn('Не удалось загрузить codes.json:', err);
    return {}; // пустая мапа
  }
}

async function loadCSV() {
  const res = await fetch('data/suicides.csv');
  const text = await res.text();

  const delimiter = text.includes(';') ? ';' : ',';
  const rows = text.trim().split(/\r?\n/);
  const header = rows.shift().split(delimiter).map(h => h.trim().replaceAll('"', ''));

  const idxCountry = header.indexOf('country');
  const idxRate = header.indexOf('SuicideRate_BothSexes_RatePer100k_2021');

  if (idxCountry === -1 || idxRate === -1) {
    console.error('Не найдены нужные столбцы в CSV');
    console.log('Заголовки:', header);
    return [];
  }

  return rows.map(line => {
    const cols = line.split(delimiter).map(c => c.trim().replaceAll('"', ''));
    return {
      rawCountry: cols[idxCountry],
      country: cols[idxCountry],
      rate: parseFloat(cols[idxRate]) || 0
    };
  }).filter(r => r.rawCountry && !isNaN(r.rate));
}

// Функция для поиска ISO-кода по названию страны с эвристиками
function findIsoForCountry(name, codesMap) {
  if (!name) return null;
  const n = normalizeName(name);

  // 1) Прямой матч
  if (codesMap[n]) return codesMap[n];

  // 2) Попытка убрать слова типа "the", "republic of" и т.п.
  const cleaned = n.replace(/\b(the|republic of|federation of|kingdom of|islamic republic of)\b/g, '').replace(/\s+/g,' ').trim();
  if (codesMap[cleaned]) return codesMap[cleaned];

  // 3) Частичное совпадение: если ключ содержит все слова из имени или имя содержит ключ
  const words = cleaned.split(' ').filter(Boolean);
  for (const [keyName, code] of Object.entries(codesMap)) {
    // если keyName содержит первое слово
    if (words.some(w => keyName.includes(w))) return code;
    // или если name contains keyName
    if (keyName.includes(words[0])) return code;
  }

  // 4) Попробовать матч по первым двум буквам (крайний случай)
  for (const code of Object.values(codesMap)) {
    if (code === n.slice(0,2)) return code;
  }

  // не найдено
  return null;
}

function randomPair(arr) {
  const i = Math.floor(Math.random() * arr.length);
  let j = Math.floor(Math.random() * arr.length);
  while (j === i) j = Math.floor(Math.random() * arr.length);
  return [arr[i], arr[j]];
}

// Основная инициализация
async function init() {
  const codesMap = await loadCodes();
  const data = await loadCSV();

  for (const item of data) {
    item.iso2 = findIsoForCountry(item.country, codesMap);
  }

  const c0n = document.getElementById('c0_name');
  const c1n = document.getElementById('c1_name');
  const c0b = document.getElementById('c0_btn');
  const c1b = document.getElementById('c1_btn');
  const result = document.getElementById('result');
  const newBtn = document.getElementById('newPair');
  const resetBtn = document.getElementById('resetStats');
  const stats = document.getElementById('stats');
  const historyList = document.getElementById('historyList');

  let currentPair = [];

function resetStats() {
  score = 0;
  streak = 0;
  bestStreak = 0;
  history = [];
  updateStats();
  updateHistory();
}

  function updateStats() {
    stats.textContent = `Попыток: ${attempts} | Счёт: ${score} | Серия: ${streak} | Рекорд: ${bestStreak}`;
  }

  function updateHistory() {
    historyList.innerHTML = '';
    for (let i = history.length - 1; i >= 0; i--) {
      const h = history[i];
      const li = document.createElement('li');
      li.classList.add(h.correct ? 'correct' : 'wrong');
      li.innerHTML = `
		${h.flag1 ? `<img src="https://flagcdn.com/w40/${h.flag1}.png" class="flag history-flag" alt="${h.country1}">` : ''}
		${h.country1}
		&nbsp;vs&nbsp;
		${h.flag2 ? `<img src="https://flagcdn.com/w40/${h.flag2}.png" class="flag history-flag" alt="${h.country2}">` : ''}
		${h.country2} — ${h.correct ? 'верно' : 'ошибка'}
`;
      historyList.appendChild(li);
    }
  }

  function renderPair() {
    currentPair = randomPair(data);
    const f0 = currentPair[0].iso2 ? `<img class="flag" src="https://flagcdn.com/w160/${currentPair[0].iso2}.png" alt="${currentPair[0].country}">` : '';
	const f1 = currentPair[1].iso2 ? `<img class="flag" src="https://flagcdn.com/w160/${currentPair[1].iso2}.png" alt="${currentPair[1].country}">` : '';
    c0n.innerHTML = `${f0}${currentPair[0].country}`;
    c1n.innerHTML = `${f1}${currentPair[1].country}`;
    c0b.disabled = false;
    c1b.disabled = false;
    result.textContent = '';
  }

  function choose(idx) {
	attempts++;
    const [a, b] = currentPair;
    const correctIdx = a.rate > b.rate ? 0 : 1;
    c0b.disabled = true;
    c1b.disabled = true;

    const correct = idx === correctIdx;
    if (correct) {
      score++;
      streak++;
      if (streak > bestStreak) bestStreak = streak;
    } else {
      streak = 0;
    }

	history.push({
		country1: a.country,
		flag1: a.iso2,
		country2: b.country,
		flag2: b.iso2,
		correct
	});
    if (history.length > 10) history.shift();

    updateStats();
    updateHistory();

    result.innerHTML = `
      ${correct ? '✅ Верно!' : '❌ Неверно.'}<br>
      ${a.country}: ${a.rate.toFixed(1)} на 100k<br>
      ${b.country}: ${b.rate.toFixed(1)} на 100k
    `;
  }

  c0b.onclick = () => choose(0);
  c1b.onclick = () => choose(1);
  newBtn.onclick = renderPair;
  resetBtn.onclick = resetStats;

  updateStats();
  updateHistory();
  renderPair();
}

init().catch(e => console.error(e));
