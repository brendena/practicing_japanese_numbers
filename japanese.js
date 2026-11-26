/*
 * Japanese number & counter readings, question generation and answer parsing.
 * Runs in the browser (window.JP) and in Node (require('./japanese.js')) for tests.
 */
(function (root) {
  'use strict';

  const DIGITS = ['ぜろ', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
  const HUNDREDS = ['', 'ひゃく', 'にひゃく', 'さんびゃく', 'よんひゃく', 'ごひゃく', 'ろっぴゃく', 'ななひゃく', 'はっぴゃく', 'きゅうひゃく'];
  const THOUSANDS = ['', 'せん', 'にせん', 'さんぜん', 'よんせん', 'ごせん', 'ろくせん', 'ななせん', 'はっせん', 'きゅうせん'];
  const BIG_UNITS = [[1e12, 'ちょう', '兆'], [1e8, 'おく', '億'], [1e4, 'まん', '万']];
  const KANJI_DIGITS = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const PHONE_DIGITS = ['ぜろ', 'いち', 'にい', 'さん', 'よん', 'ごお', 'ろく', 'なな', 'はち', 'きゅう'];
  const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  const MAX_NUMBER = 999999999999999; // 999兆… (stays inside JS safe integers)
  const COUNTER_MAX = 99999999;       // counters stop below 1億

  // ---------------------------------------------------------------------------
  // Plain numbers
  //
  // A number is read as a list of "words" ({kana, key}). `key` records what the
  // word ends with, which is what decides how a counter attaches to it:
  //   1–9 = a bare digit, 10 = …じゅう, 100 = …ゃく, 1000 = …せん/ぜん,
  //   1e4 = …まん, 1e8 = …おく, 1e12 = …ちょう
  // ---------------------------------------------------------------------------

  function chunkWords(c, beforeBigUnit) {
    const words = [];
    const th = Math.floor(c / 1000), h = Math.floor(c / 100) % 10, t = Math.floor(c / 10) % 10, o = c % 10;
    if (th) words.push({ kana: th === 1 && beforeBigUnit && c === 1000 ? 'いっせん' : THOUSANDS[th], key: 1000 });
    if (h) words.push({ kana: HUNDREDS[h], key: 100 });
    if (t) words.push({ kana: (t > 1 ? DIGITS[t] : '') + 'じゅう', key: 10 });
    if (o) words.push({ kana: DIGITS[o], key: o });
    return words;
  }

  // 一兆 いっちょう, 八兆 はっちょう, 十兆 じゅっちょう
  function geminateBefore(word) {
    if (word.key === 1) return 'いっ';
    if (word.key === 8) return 'はっ';
    if (word.key === 10) return word.kana.slice(0, -1) + 'っ';
    return word.kana;
  }

  function numberWords(n) {
    if (n === 0) return [{ kana: 'ぜろ', key: 0 }];
    const words = [];
    let rest = n;
    for (const [unit, kana] of BIG_UNITS) {
      const c = Math.floor(rest / unit);
      rest -= c * unit;
      if (!c) continue;
      const ws = chunkWords(c, true);
      const last = ws[ws.length - 1];
      if (unit === 1e12) last.kana = geminateBefore(last);
      last.kana += kana;
      last.key = unit;
      words.push(...ws);
    }
    if (rest) words.push(...chunkWords(rest, false));
    return words;
  }

  function chunkKanji(c) {
    let s = '';
    for (const [u, k] of [[1000, '千'], [100, '百'], [10, '十']]) {
      const d = Math.floor(c / u) % 10;
      if (d) s += (d > 1 ? KANJI_DIGITS[d] : '') + k;
    }
    if (c % 10) s += KANJI_DIGITS[c % 10];
    return s;
  }

  function toKanji(n) {
    if (n === 0) return '〇';
    let out = '', rest = n;
    for (const [unit, , kanji] of BIG_UNITS) {
      const c = Math.floor(rest / unit);
      rest -= c * unit;
      if (c) out += (c === 1 ? '一' : chunkKanji(c)) + kanji;
    }
    if (rest) out += chunkKanji(rest);
    return out;
  }

  // ---------------------------------------------------------------------------
  // Counters
  //
  //   base     kana added after a regular number (ほん)
  //   forms    full replacements when the number ends in that digit (1–9) or in
  //            じゅう (10), e.g. {1: 'いっぽん', 3: 'さんぼん'}
  //   after100 replaces the final く of …ひゃく (ひゃっぽん); default appends base
  //   afterN   appended after …せん / …まん (せんぼん); default appends base
  //   whole    whole-number exceptions (ひとり, はつか)
  // ---------------------------------------------------------------------------

  function counter(base, opts) {
    opts = opts || {};
    return { base, forms: opts.forms || {}, whole: opts.whole || null, after100: opts.after100 || null, afterN: opts.afterN || null };
  }
  // h- counters: 1/6/8/10/100 → っp, 3 & …ん → b (本 匹 杯) or p (分)
  function hCounter(h, p, b, moreForms) {
    return counter(h, {
      forms: Object.assign({ 1: 'いっ' + p, 3: 'さん' + b, 6: 'ろっ' + p, 8: 'はっ' + p, 10: 'じゅっ' + p }, moreForms),
      after100: 'っ' + p, afterN: b,
    });
  }
  // k- counters: small っ after 1, 6, 8, 10, 100 (個 回 階 ヶ月)
  function kCounter(k, moreForms, afterN) {
    return counter(k, {
      forms: Object.assign({ 1: 'いっ' + k, 6: 'ろっ' + k, 8: 'はっ' + k, 10: 'じゅっ' + k }, moreForms),
      after100: 'っ' + k, afterN,
    });
  }
  // s- / t- counters: small っ after 1, 8, 10 (冊 歳 頭 足 週間)
  function sCounter(s, moreForms, opts) {
    return counter(s, Object.assign({ forms: Object.assign({ 1: 'いっ' + s, 8: 'はっ' + s, 10: 'じゅっ' + s }, moreForms) }, opts));
  }

  function counterWords(n, c) {
    if (c.whole && c.whole[n] != null) return [{ kana: c.whole[n], key: n }];
    const words = numberWords(n);
    const last = words[words.length - 1];
    const k = last.key;
    if (k >= 1 && k <= 9) last.kana = c.forms[k] || DIGITS[k] + c.base;
    else if (k === 10) last.kana = last.kana.slice(0, -3) + (c.forms[10] || 'じゅう' + c.base);
    else if (k === 100) last.kana = c.after100 ? last.kana.slice(0, -1) + c.after100 : last.kana + c.base;
    else if (k === 1000 || k === 1e4) last.kana += c.afterN || c.base;
    else last.kana += c.base;
    return words;
  }

  // ---------------------------------------------------------------------------
  // Practice types
  // ---------------------------------------------------------------------------

  const GROUPS = [
    { id: 'numbers', label: 'Numbers & money' },
    { id: 'things', label: 'Counting people & things' },
    { id: 'time', label: 'Time & dates' },
    { id: 'other', label: 'Other counters' },
  ];

  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const ONE_TO_TEN = range(1, 10);
  const ordinal = (n) => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));

  const TYPES = [
    // Numbers & money
    {
      id: 'number', group: 'numbers', jp: '数字', label: 'Numbers', desc: 'Plain numbers: いち, に, さん…',
      range: 'number', limits: [0, MAX_NUMBER],
      ref: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 17, 19, 20, 40, 70, 90, 100, 300, 600, 800, 1000, 3000, 8000,
        10000, 100000, 1000000, 10000000, 100000000, 1000000000000],
      irregular: [300, 600, 800, 3000, 8000, 10000, 10000000, 1000000000000],
      notes: { 0: 'also れい', 4: 'also し', 7: 'also しち', 9: 'also く', 10000: 'always いちまん', 10000000: 'also せんまん', 100000000: 'always いちおく' },
    },
    {
      id: 'en', group: 'numbers', jp: '円', label: 'Money', desc: 'Prices in yen. Note 4円 = よえん',
      range: 'number', limits: [1, MAX_NUMBER], suffix: '円', ask: 'いくら',
      counter: counter('えん', { forms: { 4: 'よえん' } }),
      ref: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 100, 400, 1000, 4000, 10000, 40000],
    },
    { id: 'phone', group: 'numbers', kind: 'phone', jp: '電話', label: 'Phone numbers', desc: 'Read digit by digit. 2 = にい, 5 = ごお, dashes = の' },

    // People & things
    {
      id: 'tsu', group: 'things', jp: '〜つ', label: 'General things', desc: 'Native Japanese counting, 1–10: ひとつ, ふたつ…',
      fixed: [1, 10], ask: 'いくつ', noHighlight: true,
      counter: counter('', { whole: { 1: 'ひとつ', 2: 'ふたつ', 3: 'みっつ', 4: 'よっつ', 5: 'いつつ', 6: 'むっつ', 7: 'ななつ', 8: 'やっつ', 9: 'ここのつ', 10: 'とお' } }),
      fmt: (n) => (n === 10 ? '10' : n + 'つ'), kanjiFmt: (n) => (n === 10 ? '十' : toKanji(n) + 'つ'),
    },
    {
      id: 'nin', group: 'things', jp: '人', label: 'People', desc: 'People. Note ひとり, ふたり, よにん',
      suffix: '人', ask: 'なんにん', ref: [...ONE_TO_TEN, 11, 12, 14, 20],
      counter: counter('にん', { whole: { 1: 'ひとり', 2: 'ふたり' }, forms: { 4: 'よにん' } }),
    },
    { id: 'hon', group: 'things', jp: '本', label: 'Long things', desc: 'Long, thin things: pens, bottles, trees, umbrellas', suffix: '本', ask: 'なんぼん', counter: hCounter('ほん', 'ぽん', 'ぼん'), ref: [...ONE_TO_TEN, 100, 1000] },
    { id: 'hiki', group: 'things', jp: '匹', label: 'Small animals', desc: 'Small animals: cats, dogs, fish, insects', suffix: '匹', ask: 'なんびき', counter: hCounter('ひき', 'ぴき', 'びき'), ref: [...ONE_TO_TEN, 100, 1000] },
    { id: 'hai', group: 'things', jp: '杯', label: 'Cups & bowls', desc: 'Cups, glasses and bowls of food or drink', suffix: '杯', ask: 'なんばい', counter: hCounter('はい', 'ぱい', 'ばい'), ref: [...ONE_TO_TEN, 100] },
    { id: 'ko', group: 'things', jp: '個', label: 'Small objects', desc: 'Small, compact objects: apples, eggs, balls', suffix: '個', ask: 'なんこ', counter: kCounter('こ'), ref: [...ONE_TO_TEN, 100] },
    { id: 'mai', group: 'things', jp: '枚', label: 'Flat things', desc: 'Flat things: paper, shirts, plates, tickets', suffix: '枚', ask: 'なんまい', counter: counter('まい') },
    { id: 'dai', group: 'things', jp: '台', label: 'Machines', desc: 'Machines and vehicles: cars, bikes, computers', suffix: '台', ask: 'なんだい', counter: counter('だい') },
    { id: 'satsu', group: 'things', jp: '冊', label: 'Books', desc: 'Books, notebooks, magazines', suffix: '冊', ask: 'なんさつ', counter: sCounter('さつ') },
    { id: 'soku', group: 'things', jp: '足', label: 'Footwear', desc: 'Pairs of shoes, socks, boots', suffix: '足', ask: 'なんぞく', counter: sCounter('そく', { 3: 'さんぞく' }, { afterN: 'ぞく' }) },
    { id: 'tou', group: 'things', jp: '頭', label: 'Large animals', desc: 'Large animals: cows, horses, elephants', suffix: '頭', ask: 'なんとう', counter: sCounter('とう') },

    // Time & dates
    { id: 'time', group: 'time', kind: 'time', jp: '時刻', label: 'Clock time', desc: 'Times like 3:45 (answer as h:mm)' },
    {
      id: 'ji', group: 'time', jp: '時', label: "O'clock", desc: 'Hours on the clock (24-hour). Note よじ, しちじ, くじ',
      fixed: [0, 23], suffix: '時', ask: 'なんじ', ref: range(0, 12), extra: (n) => n + ':00',
      counter: counter('じ', { forms: { 4: 'よじ', 7: 'しちじ', 9: 'くじ' }, whole: { 0: 'れいじ' } }),
    },
    {
      id: 'fun', group: 'time', jp: '分', label: 'Minutes', desc: 'Minutes. ふん / ぷん changes with the number',
      limits: [1, 999], suffix: '分', ask: 'なんぷん', ref: [...ONE_TO_TEN, 15, 20, 30, 45, 60],
      counter: hCounter('ふん', 'ぷん', 'ぷん', { 4: 'よんぷん' }),
    },
    {
      id: 'jikan', group: 'time', jp: '時間', label: 'Hours', desc: 'Hours of duration. Note よじかん, くじかん',
      limits: [1, 9999], suffix: '時間', ask: 'なんじかん',
      counter: counter('じかん', { forms: { 4: 'よじかん', 9: 'くじかん' } }),
    },
    { id: 'date', group: 'time', kind: 'date', jp: '日付', label: 'Dates', desc: 'Dates like 9/20 (answer as month/day)' },
    {
      id: 'gatsu', group: 'time', jp: '月', label: 'Months', desc: 'Month names: January = いちがつ. Note しがつ, しちがつ, くがつ',
      fixed: [1, 12], suffix: '月', ask: 'なんがつ', ref: range(1, 12), extra: (n) => MONTHS_EN[n - 1],
      counter: counter('がつ', { forms: { 4: 'しがつ', 7: 'しちがつ', 9: 'くがつ' } }),
    },
    {
      id: 'nichi', group: 'time', jp: '日', label: 'Days of month', desc: 'The 1st–31st: ついたち, ふつか, みっか…',
      fixed: [1, 31], suffix: '日', ask: 'なんにち', ref: range(1, 31), extra: (n) => 'the ' + ordinal(n),
      counter: counter('にち', {
        whole: { 1: 'ついたち', 2: 'ふつか', 3: 'みっか', 4: 'よっか', 5: 'いつか', 6: 'むいか', 7: 'なのか', 8: 'ようか', 9: 'ここのか', 10: 'とおか', 14: 'じゅうよっか', 20: 'はつか', 24: 'にじゅうよっか' },
        forms: { 7: 'しちにち', 9: 'くにち' },
      }),
    },
    { id: 'kagetsu', group: 'time', jp: 'ヶ月', label: 'Months (duration)', desc: 'Number of months', limits: [1, 9999], suffix: 'ヶ月', ask: 'なんかげつ', counter: kCounter('かげつ') },
    { id: 'shuukan', group: 'time', jp: '週間', label: 'Weeks', desc: 'Number of weeks', limits: [1, 9999], suffix: '週間', ask: 'なんしゅうかん', counter: sCounter('しゅうかん') },
    {
      id: 'nen', group: 'time', jp: '年', label: 'Years', desc: 'Years (3年 = 3 years, or the year 3). Note よねん',
      limits: [1, 9999], suffix: '年', ask: 'なんねん', noComma: true, ref: [...ONE_TO_TEN, 14, 2000, 2024],
      counter: counter('ねん', { forms: { 4: 'よねん' } }),
    },

    // Other counters
    { id: 'kai', group: 'other', jp: '回', label: 'Times', desc: 'Number of times / occurrences', suffix: '回', ask: 'なんかい', counter: kCounter('かい'), ref: [...ONE_TO_TEN, 100] },
    { id: 'kaisou', group: 'other', jp: '階', label: 'Floors', desc: 'Floors of a building. Note さんがい', limits: [1, 200], suffix: '階', ask: 'なんがい', counter: kCounter('かい', { 3: 'さんがい' }, 'がい') },
    { id: 'ban', group: 'other', jp: '番', label: 'Number in order', desc: 'No. 1, No. 2… (order, numbered things)', suffix: '番', ask: 'なんばん', counter: counter('ばん') },
    {
      id: 'sai', group: 'other', jp: '歳', label: 'Age', desc: 'Age in years. Note はたち for 20',
      limits: [1, 120], suffix: '歳', ask: 'なんさい', ref: [...ONE_TO_TEN, 20],
      counter: sCounter('さい', {}, { whole: { 20: 'はたち' } }),
    },
  ];
  const TYPE_BY_ID = Object.fromEntries(TYPES.map((t) => [t.id, t]));

  // ---------------------------------------------------------------------------
  // Questions
  // ---------------------------------------------------------------------------

  const randInt = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const kanaOf = (words) => words.map((w) => w.kana);

  function rangeFor(type, ranges) {
    if (type.fixed) return type.fixed;
    const [lo, hi] = type.limits || [1, COUNTER_MAX];
    const [rmin, rmax] = type.range === 'number' ? [ranges.numMin, ranges.numMax] : [ranges.ctrMin, ranges.ctrMax];
    const a = Math.max(lo, rmin), b = Math.min(hi, rmax);
    return a <= b ? [a, b] : [lo, hi];
  }

  function formatNumber(n, type) {
    return type && type.noComma ? String(n) : n.toLocaleString('en-US');
  }

  function finish(q) {
    q.kana = q.words.join(' ');
    q.speech = q.speech || q.words.join('');
    q.romaji = toRomaji(q.kana);
    return q;
  }

  function numberQuestion(type, n) {
    const words = type.counter ? counterWords(n, type.counter) : numberWords(n);
    return finish({
      type, key: type.id + ':' + n, n,
      words: kanaOf(words),
      display: type.fmt ? type.fmt(n) : formatNumber(n, type) + (type.suffix || ''),
      kanji: type.kanjiFmt ? type.kanjiFmt(n) : toKanji(n) + (type.suffix || ''),
      extra: type.extra ? type.extra(n) : '',
      check: (s) => parseNumber(s) === n,
      placeholder: 'Type the number you hear',
    });
  }

  function timeQuestion(h, m, han) {
    const type = TYPE_BY_ID.time;
    const words = kanaOf(counterWords(h, TYPE_BY_ID.ji.counter));
    if (han) words.push('はん');
    else if (m) words.push(...kanaOf(counterWords(m, TYPE_BY_ID.fun.counter)));
    const hm = h + ':' + String(m).padStart(2, '0');
    return finish({
      type, key: 'time:' + hm + (han ? 'h' : ''),
      words, display: hm, kanji: h + '時' + (han ? '半' : m ? m + '分' : ''),
      extra: han ? 'はん = half past' : '',
      check: (s) => { const t = parseTime(s); return !!t && t.h === h && t.m === m; },
      placeholder: 'Type the time, e.g. 3:45',
    });
  }

  function dateQuestion(mo, d) {
    const type = TYPE_BY_ID.date;
    const words = [...kanaOf(counterWords(mo, TYPE_BY_ID.gatsu.counter)), ...kanaOf(counterWords(d, TYPE_BY_ID.nichi.counter))];
    return finish({
      type, key: 'date:' + mo + '/' + d,
      words, display: mo + '/' + d, kanji: mo + '月' + d + '日', extra: MONTHS_EN[mo - 1] + ' ' + d,
      check: (s) => { const t = parseDate(s); return !!t && t.m === mo && t.d === d; },
      placeholder: 'Type the date as month/day, e.g. 9/20',
    });
  }

  function phoneQuestion(groups) {
    const type = TYPE_BY_ID.phone;
    const read = groups.map((g) => [...g].map((ch) => PHONE_DIGITS[+ch]).join(''));
    const words = [];
    read.forEach((r, i) => { if (i) words.push('の'); words.push(r); });
    const digits = groups.join('');
    return finish({
      type, key: 'phone:' + digits,
      words, speech: read.join('の、'), display: groups.join('-'), kanji: '', extra: '',
      check: (s) => toHalfWidth(s).replace(/\D/g, '') === digits,
      placeholder: 'Type the phone number, e.g. 090-1234-5678',
    });
  }

  function randomDigits(k) {
    let s = '';
    for (let i = 0; i < k; i++) s += randInt(0, 9);
    return s;
  }

  function makeQuestion(type, ranges) {
    if (type.kind === 'time') {
      const h = randInt(1, 12);
      const m = Math.random() < 0.3 ? 5 * randInt(0, 11) : randInt(0, 59);
      return timeQuestion(h, m, m === 30 && Math.random() < 0.5);
    }
    if (type.kind === 'date') {
      const mo = randInt(1, 12);
      return dateQuestion(mo, randInt(1, MONTH_DAYS[mo - 1]));
    }
    if (type.kind === 'phone') {
      const r = Math.random();
      if (r < 0.6) return phoneQuestion(['0' + pick(['9', '8', '7']) + '0', randomDigits(4), randomDigits(4)]);
      if (r < 0.85) return phoneQuestion([pick(['03', '06']), randomDigits(4), randomDigits(4)]);
      return phoneQuestion(['0120', randomDigits(3), randomDigits(3)]);
    }
    const [lo, hi] = rangeFor(type, ranges);
    return numberQuestion(type, randInt(lo, hi));
  }

  // Rows for the reference page.
  function referenceItems(type) {
    if (type.kind === 'time') {
      return [[1, 0], [4, 0], [7, 0], [9, 0], [12, 0], [3, 30, true], [3, 30], [10, 15], [2, 45], [6, 1], [8, 8]]
        .map(([h, m, han]) => timeQuestion(h, m, !!han));
    }
    if (type.kind === 'date') {
      return [[1, 1], [2, 14], [3, 3], [4, 20], [5, 5], [7, 7], [9, 24], [12, 25]].map(([m, d]) => dateQuestion(m, d));
    }
    if (type.kind === 'phone') {
      const digits = PHONE_DIGITS.map((kana, d) => finish({ type, words: [kana], display: String(d), kanji: '', extra: '', irregular: d === 2 || d === 5 }));
      return [...digits, phoneQuestion(['090', '1234', '5678']), phoneQuestion(['03', '5555', '0123'])];
    }
    const nums = type.ref || ONE_TO_TEN;
    return nums.map((n) => {
      const q = numberQuestion(type, n);
      if (type.irregular) q.irregular = type.irregular.includes(n);
      else if (type.counter && !type.noHighlight) q.irregular = q.speech !== kanaOf(numberWords(n)).join('') + type.counter.base;
      q.note = type.notes ? type.notes[n] || '' : '';
      return q;
    });
  }

  // ---------------------------------------------------------------------------
  // Answer parsing
  // ---------------------------------------------------------------------------

  function toHalfWidth(s) {
    return String(s)
      .replace(/[！-～]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
      .replace(/　/g, ' ');
  }

  // "12,345", "162k" (=162000), "35m" (=350000, m = 万), "６本" → number, else null
  function parseNumber(s) {
    s = toHalfWidth(s).toLowerCase().replace(/[\s,_']/g, '').replace(/^[¥$]/, '').replace(/[^\x00-\x7F]+$/, '');
    const m = s.match(/^(\d+)([km]*)$/);
    if (!m) return null;
    const zeros = [...m[2]].map((c) => (c === 'k' ? '000' : '0000')).join('');
    const n = Number(m[1] + zeros);
    return Number.isSafeInteger(n) ? n : null;
  }

  // "3:45", "3 45", "345", "3時45分", "3時半", "3" → {h, m}
  function parseTime(s) {
    s = toHalfWidth(s).trim().replace(/\s+/g, ' ');
    let m = s.match(/^(\d{1,2})\s*(?::|時|\.|h| )\s*(\d{1,2}|半)?\s*分?$/i);
    if (m) return { h: +m[1], m: m[2] === '半' ? 30 : m[2] ? +m[2] : 0 };
    m = s.match(/^(\d{1,2})(\d{2})$/);
    if (m) return { h: +m[1], m: +m[2] };
    m = s.match(/^(\d{1,2})$/);
    return m ? { h: +m[1], m: 0 } : null;
  }

  // "9/20", "9-20", "9.20", "9 20", "9月20日" → {m, d}
  function parseDate(s) {
    s = toHalfWidth(s).trim();
    const m = s.match(/^(\d{1,2})\s*(?:\/|-|\.|月|\s)\s*(\d{1,2})\s*日?$/);
    return m ? { m: +m[1], d: +m[2] } : null;
  }

  // ---------------------------------------------------------------------------
  // Romaji (wāpuro style: じゅう → juu)
  // ---------------------------------------------------------------------------

  const ROMAJI = {
    'あ': 'a', 'い': 'i', 'う': 'u', 'え': 'e', 'お': 'o',
    'か': 'ka', 'き': 'ki', 'く': 'ku', 'け': 'ke', 'こ': 'ko',
    'さ': 'sa', 'し': 'shi', 'す': 'su', 'せ': 'se', 'そ': 'so',
    'た': 'ta', 'ち': 'chi', 'つ': 'tsu', 'て': 'te', 'と': 'to',
    'な': 'na', 'に': 'ni', 'ぬ': 'nu', 'ね': 'ne', 'の': 'no',
    'は': 'ha', 'ひ': 'hi', 'ふ': 'fu', 'へ': 'he', 'ほ': 'ho',
    'ま': 'ma', 'み': 'mi', 'む': 'mu', 'め': 'me', 'も': 'mo',
    'や': 'ya', 'ゆ': 'yu', 'よ': 'yo',
    'ら': 'ra', 'り': 'ri', 'る': 'ru', 'れ': 're', 'ろ': 'ro',
    'わ': 'wa', 'を': 'o', 'ん': 'n',
    'が': 'ga', 'ぎ': 'gi', 'ぐ': 'gu', 'げ': 'ge', 'ご': 'go',
    'ざ': 'za', 'じ': 'ji', 'ず': 'zu', 'ぜ': 'ze', 'ぞ': 'zo',
    'だ': 'da', 'ぢ': 'ji', 'づ': 'zu', 'で': 'de', 'ど': 'do',
    'ば': 'ba', 'び': 'bi', 'ぶ': 'bu', 'べ': 'be', 'ぼ': 'bo',
    'ぱ': 'pa', 'ぴ': 'pi', 'ぷ': 'pu', 'ぺ': 'pe', 'ぽ': 'po',
  };
  const YOUON = { 'ゃ': 'a', 'ゅ': 'u', 'ょ': 'o' };

  function toRomaji(kana) {
    const chars = [...kana];
    let out = '', geminate = false, afterN = false;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch === 'っ') { geminate = true; continue; }
      let syl;
      const next = chars[i + 1];
      if (next && YOUON[next] && ROMAJI[ch]) {
        const base = ROMAJI[ch];
        syl = (/^(sh|ch|j)/.test(base) ? base.slice(0, -1) : base.slice(0, -1) + 'y') + YOUON[next];
        i++;
      } else if (ch === 'ー') {
        syl = out.slice(-1);
      } else {
        syl = ROMAJI[ch] || ch;
      }
      if (geminate) { syl = (syl.startsWith('ch') ? 't' : syl[0]) + syl; geminate = false; }
      if (afterN && /^[aeiouy]/.test(syl)) out += "'";
      out += syl;
      afterN = ch === 'ん';
    }
    return out;
  }

  const JP = {
    GROUPS, TYPES, TYPE_BY_ID, MAX_NUMBER, COUNTER_MAX,
    numberWords, counterWords, toKanji, toRomaji, formatNumber,
    makeQuestion, numberQuestion, timeQuestion, dateQuestion, phoneQuestion, referenceItems, rangeFor,
    parseNumber, parseTime, parseDate, toHalfWidth,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = JP;
  else root.JP = JP;
})(typeof window !== 'undefined' ? window : globalThis);
