// Run with: node tests/readings.test.js
const assert = require('assert');
const JP = require('../japanese.js');

let failures = 0;
function check(label, actual, expected) {
  try { assert.strictEqual(actual, expected); }
  catch { failures++; console.log(`FAIL ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`); }
}

const read = (n) => JP.numberWords(n).map((w) => w.kana).join('');
const readAs = (id, n) => JP.counterWords(n, JP.TYPE_BY_ID[id].counter).map((w) => w.kana).join('');

// Plain numbers
const plain = {
  0: 'ぜろ', 4: 'よん', 7: 'なな', 9: 'きゅう', 10: 'じゅう', 11: 'じゅういち', 14: 'じゅうよん', 20: 'にじゅう',
  99: 'きゅうじゅうきゅう', 100: 'ひゃく', 300: 'さんびゃく', 600: 'ろっぴゃく', 800: 'はっぴゃく', 999: 'きゅうひゃくきゅうじゅうきゅう',
  1000: 'せん', 3000: 'さんぜん', 8000: 'はっせん', 1234: 'せんにひゃくさんじゅうよん',
  10000: 'いちまん', 12345: 'いちまんにせんさんびゃくよんじゅうご', 100000: 'じゅうまん', 1000000: 'ひゃくまん',
  10000000: 'いっせんまん', 15000000: 'せんごひゃくまん', 100000000: 'いちおく', 800000000: 'はちおく',
  100010001: 'いちおくいちまんいち', 1000000000000: 'いっちょう', 8000000000000: 'はっちょう', 10000000000000: 'じゅっちょう',
  20000000000000: 'にじゅっちょう', 300600: 'さんじゅうまんろっぴゃく',
};
for (const [n, kana] of Object.entries(plain)) check(`number ${n}`, read(+n), kana);

// Counters
const counters = {
  hon: { 1: 'いっぽん', 2: 'にほん', 3: 'さんぼん', 4: 'よんほん', 6: 'ろっぽん', 8: 'はっぽん', 10: 'じゅっぽん', 11: 'じゅういっぽん', 13: 'じゅうさんぼん', 20: 'にじゅっぽん', 100: 'ひゃっぽん', 300: 'さんびゃっぽん', 1000: 'せんぼん', 10000: 'いちまんぼん' },
  hiki: { 1: 'いっぴき', 3: 'さんびき', 6: 'ろっぴき', 8: 'はっぴき', 10: 'じゅっぴき', 5: 'ごひき' },
  hai: { 1: 'いっぱい', 3: 'さんばい', 4: 'よんはい', 6: 'ろっぱい', 9: 'きゅうはい' },
  fun: { 1: 'いっぷん', 2: 'にふん', 3: 'さんぷん', 4: 'よんぷん', 5: 'ごふん', 6: 'ろっぷん', 8: 'はっぷん', 10: 'じゅっぷん', 15: 'じゅうごふん', 20: 'にじゅっぷん', 45: 'よんじゅうごふん' },
  ko: { 1: 'いっこ', 3: 'さんこ', 6: 'ろっこ', 8: 'はっこ', 10: 'じゅっこ', 100: 'ひゃっこ' },
  kai: { 1: 'いっかい', 3: 'さんかい', 6: 'ろっかい', 10: 'じゅっかい' },
  kaisou: { 1: 'いっかい', 3: 'さんがい', 4: 'よんかい', 8: 'はっかい', 23: 'にじゅうさんがい' },
  kagetsu: { 1: 'いっかげつ', 6: 'ろっかげつ', 10: 'じゅっかげつ' },
  satsu: { 1: 'いっさつ', 6: 'ろくさつ', 8: 'はっさつ', 10: 'じゅっさつ' },
  soku: { 1: 'いっそく', 3: 'さんぞく', 8: 'はっそく' },
  sai: { 1: 'いっさい', 8: 'はっさい', 10: 'じゅっさい', 20: 'はたち', 21: 'にじゅういっさい', 30: 'さんじゅっさい' },
  shuukan: { 1: 'いっしゅうかん', 8: 'はっしゅうかん', 3: 'さんしゅうかん' },
  nin: { 1: 'ひとり', 2: 'ふたり', 3: 'さんにん', 4: 'よにん', 7: 'ななにん', 11: 'じゅういちにん', 12: 'じゅうににん', 14: 'じゅうよにん' },
  tsu: { 1: 'ひとつ', 4: 'よっつ', 8: 'やっつ', 9: 'ここのつ', 10: 'とお' },
  mai: { 4: 'よんまい', 7: 'ななまい', 9: 'きゅうまい' },
  en: { 4: 'よえん', 14: 'じゅうよえん', 400: 'よんひゃくえん', 4000: 'よんせんえん', 1500: 'せんごひゃくえん', 10000: 'いちまんえん' },
  ji: { 0: 'れいじ', 4: 'よじ', 7: 'しちじ', 9: 'くじ', 14: 'じゅうよじ', 12: 'じゅうにじ' },
  jikan: { 4: 'よじかん', 9: 'くじかん', 24: 'にじゅうよじかん' },
  gatsu: { 1: 'いちがつ', 4: 'しがつ', 7: 'しちがつ', 9: 'くがつ', 11: 'じゅういちがつ', 12: 'じゅうにがつ' },
  nichi: {
    1: 'ついたち', 2: 'ふつか', 3: 'みっか', 4: 'よっか', 5: 'いつか', 6: 'むいか', 7: 'なのか', 8: 'ようか', 9: 'ここのか', 10: 'とおか',
    11: 'じゅういちにち', 14: 'じゅうよっか', 17: 'じゅうしちにち', 19: 'じゅうくにち', 20: 'はつか', 24: 'にじゅうよっか', 29: 'にじゅうくにち', 30: 'さんじゅうにち', 31: 'さんじゅういちにち',
  },
  nen: { 4: 'よねん', 2024: 'にせんにじゅうよねん', 1999: 'せんきゅうひゃくきゅうじゅうきゅうねん' },
};
for (const [id, table] of Object.entries(counters)) {
  for (const [n, kana] of Object.entries(table)) check(`${id} ${n}`, readAs(id, +n), kana);
}

// Time, date, phone
check('time 3:45', JP.timeQuestion(3, 45, false).speech, 'さんじよんじゅうごふん');
check('time 4:00', JP.timeQuestion(4, 0, false).speech, 'よじ');
check('time 9:30 han', JP.timeQuestion(9, 30, true).speech, 'くじはん');
check('time 7:10', JP.timeQuestion(7, 10, false).speech, 'しちじじゅっぷん');
check('date 4/20', JP.dateQuestion(4, 20).speech, 'しがつはつか');
check('date 9/24', JP.dateQuestion(9, 24).speech, 'くがつにじゅうよっか');
check('phone', JP.phoneQuestion(['090', '1234', '5678']).speech, 'ぜろきゅうぜろの、いちにいさんよんの、ごおろくななはち');

// Display / kanji
check('kanji 12345', JP.toKanji(12345), '一万二千三百四十五');
check('kanji 10000000', JP.toKanji(10000000), '千万');
check('kanji 100000000', JP.toKanji(100000000), '一億');
check('display hon 1234', JP.numberQuestion(JP.TYPE_BY_ID.hon, 1234).display, '1,234本');
check('display nen 2024', JP.numberQuestion(JP.TYPE_BY_ID.nen, 2024).display, '2024年');

// Romaji
check('romaji roppyaku', JP.toRomaji('ろっぴゃく'), 'roppyaku');
check('romaji itchou', JP.toRomaji('いっちょう'), 'itchou');
check('romaji san\'en', JP.toRomaji('さんえん'), "san'en");
check('romaji juuyokka', JP.toRomaji('じゅうよっか'), 'juuyokka');
check('romaji kyuu', JP.toRomaji('きゅうひゃく'), 'kyuuhyaku');
check('romaji shuukan', JP.toRomaji('いっしゅうかん'), 'isshuukan');
check('romaji spaces', JP.toRomaji('いちまん にせん'), 'ichiman nisen');

// Parsing
check('parse 12,345', JP.parseNumber('12,345'), 12345);
check('parse 162k', JP.parseNumber('162k'), 162000);
check('parse 35m', JP.parseNumber('35m'), 350000);
check('parse fullwidth', JP.parseNumber('１２３'), 123);
check('parse with counter kanji', JP.parseNumber('6本'), 6);
check('parse yen sign', JP.parseNumber('¥500'), 500);
check('parse junk', JP.parseNumber('abc'), null);
check('parse 1.5k rejected', JP.parseNumber('1.5k'), null);
check('time 3:45', JSON.stringify(JP.parseTime('3:45')), '{"h":3,"m":45}');
check('time 345', JSON.stringify(JP.parseTime('345')), '{"h":3,"m":45}');
check('time 1230', JSON.stringify(JP.parseTime('1230')), '{"h":12,"m":30}');
check('time 3時半', JSON.stringify(JP.parseTime('3時半')), '{"h":3,"m":30}');
check('time fullwidth', JSON.stringify(JP.parseTime('３：０５')), '{"h":3,"m":5}');
check('time 9', JSON.stringify(JP.parseTime('9')), '{"h":9,"m":0}');
check('date 9/20', JSON.stringify(JP.parseDate('9/20')), '{"m":9,"d":20}');
check('date 9月20日', JSON.stringify(JP.parseDate('9月20日')), '{"m":9,"d":20}');
check('phone check', JP.phoneQuestion(['090', '1234', '5678']).check('09012345678'), true);
check('phone check dashes', JP.phoneQuestion(['090', '1234', '5678']).check('090-1234-5678'), true);

// Every type can generate questions that pass their own check with the canonical answer
const ranges = { numMin: 0, numMax: 10000, ctrMin: 1, ctrMax: 100 };
for (const type of JP.TYPES) {
  for (let i = 0; i < 300; i++) {
    const q = JP.makeQuestion(type, ranges);
    if (!q.check(q.display)) { failures++; console.log(`FAIL ${type.id}: own answer ${q.display} rejected`); break; }
    if (/undefined|NaN/.test(q.speech + q.display + q.kanji + q.romaji)) { failures++; console.log(`FAIL ${type.id}: bad text ${q.speech} ${q.display}`); break; }
    if (/[^぀-ゟ、]/.test(q.speech)) { failures++; console.log(`FAIL ${type.id}: non-hiragana speech ${q.speech}`); break; }
  }
  JP.referenceItems(type).forEach((q) => {
    if (/undefined|NaN/.test(q.speech + q.display + q.romaji)) { failures++; console.log(`FAIL ref ${type.id}: ${q.display}`); }
  });
}

// Range clamping
check('range: counter clamp', JSON.stringify(JP.rangeFor(JP.TYPE_BY_ID.sai, { ctrMin: 1, ctrMax: 1000 })), '[1,120]');
check('range: no overlap falls back', JSON.stringify(JP.rangeFor(JP.TYPE_BY_ID.sai, { ctrMin: 500, ctrMax: 1000 })), '[1,120]');
check('range: fixed', JSON.stringify(JP.rangeFor(JP.TYPE_BY_ID.gatsu, { ctrMin: 1, ctrMax: 1000 })), '[1,12]');

if (failures) { console.log(`\n${failures} failure(s)`); process.exit(1); }
console.log('All reading tests passed.');
