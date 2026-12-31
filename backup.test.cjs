const assert = require('node:assert/strict');
const { buildJournalBackup } = require('./journal-backup.js');
const now = new Date('2026-12-29T11:40:05.123Z');
let passed = 0;
function test(name, fn) { fn(); passed += 1; console.log('ok - ' + name); }

test('no saved journal gives no backup', () => {
  assert.equal(buildJournalBackup(null, now), null);
  assert.equal(buildJournalBackup(undefined, now), null);
});
test('valid journal is wrapped without changes', () => {
  const journal = { theme: 'dark', userReviews: [{ id: 'r1', rating: 5, notes: 'Ёлка «тест»' }], userPurchases: [{ id: 'p1', items: [{ id: '01', name: 'Чай' }] }], flags: { favTea: { a: true } }, consumed: {}, cart: {} };
  const result = buildJournalBackup(JSON.stringify(journal), now);
  const parsed = JSON.parse(result.text);
  assert.equal(result.damaged, false);
  assert.deepEqual(parsed.data, journal);
  assert.equal(parsed.format, 'tea-journal-backup');
  assert.equal(parsed.version, 1);
  assert.equal(parsed.key, 'uncle-seryozha-tea-v2');
  assert.equal(parsed.exportedAt, '2026-12-29T11:40:05.123Z');
  assert.equal('raw' in parsed, false);
});
test('unknown price and weight stay unknown', () => {
  const journal = { userPurchases: [{ id: 'p1', items: [{ id: '01', name: 'Чай', price: null }] }] };
  const item = JSON.parse(buildJournalBackup(JSON.stringify(journal), now).text).data.userPurchases[0].items[0];
  assert.equal(item.price, null);
  assert.equal('grams' in item, false);
});
test('filename is safe and dated', () => {
  assert.equal(buildJournalBackup('{}', now).filename, 'tea-journal-2026-12-29-11-40-05.json');
});
test('broken JSON is exported as raw text', () => {
  const result = buildJournalBackup('{"userReviews":[', now);
  const parsed = JSON.parse(result.text);
  assert.equal(result.damaged, true);
  assert.equal(parsed.damaged, true);
  assert.equal(parsed.raw, '{"userReviews":[');
  assert.equal('data' in parsed, false);
  assert.equal(result.filename, 'tea-journal-2026-12-29-11-40-05-damaged.json');
});
test('non-object JSON is treated as damaged', () => {
  for (const raw of ['[]', 'null', '5', '"text"']) {
    const result = buildJournalBackup(raw, now);
    assert.equal(result.damaged, true);
    assert.equal(JSON.parse(result.text).raw, raw);
  }
});
test('input text is not modified', () => {
  const raw = '{"cart":{"a":1}}';
  buildJournalBackup(raw, now);
  assert.equal(raw, '{"cart":{"a":1}}');
});
console.log(passed + '/7 passed');
