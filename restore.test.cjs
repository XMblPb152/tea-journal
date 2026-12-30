const assert = require('node:assert/strict');
const { preview } = require('./journal-restore.js');
let passed = 0;
function test(name, fn) { fn(); passed += 1; console.log('ok - ' + name); }
const wrap = data => JSON.stringify({ format: 'tea-journal-backup', version: 1, key: 'uncle-seryozha-tea-v2', exportedAt: '2026-12-30T19:12:32.938Z', data });
const empty = { theme: 'light', userReviews: [], userPurchases: [], flags: { favReview: {}, repeatReview: {}, favTea: {}, triedTea: {}, wishlistTea: {} }, consumed: {}, cart: {} };
const review = { id: 'r1', rating: 5, notes: 'ТЕСТ' };
const purchase = { id: 'p1', items: [{ id: '01', name: 'Чай', price: null }] };

test('empty backup into empty journal adds nothing', () => {
  const { next, counts } = preview(wrap(empty), {});
  assert.deepEqual(next, {});
  assert.deepEqual(counts.userReviews, { added: 0, duplicates: 0 });
  assert.deepEqual(counts.userPurchases, { added: 0, duplicates: 0 });
  assert.deepEqual(counts.flags, { added: 0, kept: 0 });
  assert.deepEqual(counts.consumed, { added: 0, kept: 0 });
  assert.deepEqual(counts.cart, { added: 0, kept: 0 });
});
test('new review and purchase are added', () => {
  const { next, counts } = preview(wrap({ userReviews: [review], userPurchases: [purchase] }), empty);
  assert.deepEqual(next.userReviews, [review]);
  assert.deepEqual(next.userPurchases, [purchase]);
  assert.equal(counts.userReviews.added, 1);
  assert.equal(counts.userPurchases.added, 1);
});
test('same record again is a duplicate, not a copy', () => {
  const current = { userReviews: [review], userPurchases: [] };
  const { next, counts } = preview(wrap({ userReviews: [review] }), current);
  assert.deepEqual(next.userReviews, [review]);
  assert.deepEqual(counts.userReviews, { added: 0, duplicates: 1 });
});
test('same ID with different content is refused', () => {
  const current = { userReviews: [review] };
  assert.throws(() => preview(wrap({ userReviews: [{ ...review, rating: 4 }] }), current), /Конфликт ID: r1/);
});
test('existing records are kept and stay first', () => {
  const old = { id: 'r0', rating: 4 };
  const { next } = preview(wrap({ userReviews: [review] }), { userReviews: [old] });
  assert.deepEqual(next.userReviews, [old, review]);
});
test('current journal object is not modified', () => {
  const current = { userReviews: [], flags: { favTea: { a: true } }, cart: { x: 1 } };
  const before = JSON.stringify(current);
  preview(wrap({ userReviews: [review], flags: { favTea: { b: true } }, cart: { y: 2 }, consumed: { z: 3 } }), current);
  assert.equal(JSON.stringify(current), before);
});
test('missing flags, consumed and cart are added', () => {
  const data = { flags: { favTea: { a: true }, wishlistTea: { b: true } }, consumed: { k1: 7 }, cart: { t1: 25 } };
  const { next, counts } = preview(wrap(data), empty);
  assert.deepEqual(next.flags.favTea, { a: true });
  assert.deepEqual(next.flags.wishlistTea, { b: true });
  assert.deepEqual(next.consumed, { k1: 7 });
  assert.deepEqual(next.cart, { t1: 25 });
  assert.deepEqual(counts.flags, { added: 2, kept: 0 });
  assert.deepEqual(counts.consumed, { added: 1, kept: 0 });
  assert.deepEqual(counts.cart, { added: 1, kept: 0 });
});
test('existing values are never overwritten', () => {
  const current = { flags: { favTea: { a: false } }, consumed: { k1: 14 }, cart: { t1: 50 } };
  const data = { flags: { favTea: { a: true } }, consumed: { k1: 7 }, cart: { t1: 25 } };
  const { next, counts } = preview(wrap(data), current);
  assert.deepEqual(next, current);
  assert.deepEqual(counts.flags, { added: 0, kept: 1 });
  assert.deepEqual(counts.consumed, { added: 0, kept: 1 });
  assert.deepEqual(counts.cart, { added: 0, kept: 1 });
});
test('equal existing values are not counted as differences', () => {
  const current = { flags: { favTea: { a: true } }, cart: { t1: 25 } };
  const { counts } = preview(wrap({ flags: { favTea: { a: true } }, cart: { t1: 25 } }), current);
  assert.deepEqual(counts.flags, { added: 0, kept: 0 });
  assert.deepEqual(counts.cart, { added: 0, kept: 0 });
});
test('flags are created when the journal has none', () => {
  const { next } = preview(wrap({ flags: { triedTea: { a: true } } }), {});
  assert.deepEqual(next, { flags: { triedTea: { a: true } } });
});
test('unknown flag groups and theme are ignored', () => {
  const { next, counts } = preview(wrap({ theme: 'dark', flags: { other: { a: true } } }), { theme: 'light' });
  assert.deepEqual(next, { theme: 'light' });
  assert.equal(counts.flags.added, 0);
});
test('wrong format, version, key and damaged copies are refused', () => {
  const base = { format: 'tea-journal-backup', version: 1, key: 'uncle-seryozha-tea-v2', data: {} };
  for (const patch of [{ format: 'x' }, { version: 2 }, { key: 'other' }, { damaged: true }, { data: [] }, { data: null }]) {
    assert.throws(() => preview(JSON.stringify({ ...base, ...patch }), {}), /Неверная копия/);
  }
  assert.throws(() => preview('{"format":', {}));
});
test('dangerous keys are refused', () => {
  assert.throws(() => preview('{"format":"tea-journal-backup","version":1,"key":"uncle-seryozha-tea-v2","data":{"cart":{"__proto__":{"a":1}}}}', {}), /Недопустимый ключ/);
  assert.throws(() => preview(wrap({ flags: { favTea: { constructor: true } } }), {}), /Недопустимый ключ/);
});
test('wrong shapes are refused', () => {
  assert.throws(() => preview(wrap({ userReviews: {} }), {}), /Неверный список/);
  assert.throws(() => preview(wrap({ userReviews: [{ rating: 5 }] }), {}), /Проверьте ID/);
  assert.throws(() => preview(wrap({ userPurchases: [{ id: 'p1' }] }), {}), /Неверная покупка/);
  assert.throws(() => preview(wrap({ flags: [] }), {}), /Неверные пометки в копии/);
  assert.throws(() => preview(wrap({ flags: { favTea: [] } }), {}), /Неверные пометки в копии/);
  assert.throws(() => preview(wrap({ cart: [] }), {}), /Неверный раздел копии: cart/);
  assert.throws(() => preview(wrap({ cart: { a: 1 } }), { cart: [] }), /Неверный раздел дневника: cart/);
  assert.throws(() => preview(wrap({ flags: { favTea: { a: true } } }), { flags: [] }), /Неверные пометки в дневнике/);
  assert.throws(() => preview(wrap({}), null), /Не удалось прочитать дневник/);
});
test('legacy Analytics download restores into an empty browser', () => {
  const file = JSON.stringify({exportedAt:'2026-12-30T15:23:00Z', saved:{...empty,userReviews:[review]}});
  assert.deepEqual(preview(file,{}).next.userReviews,[review]);
});
test('unsupported versions cannot use the legacy route', () => {
  assert.throws(()=>preview(JSON.stringify({exportedAt:'2026-12-30', version:2, saved:empty}),{}));
});
test('invalid rating does not break the feed', () => {
  for (const rating of [-1,6,2.5]) assert.throws(()=>preview(wrap({userReviews:[{...review,rating}]}),empty),/оценка/);
});
test('only booleans are flags', () => {
  assert.throws(()=>preview(wrap({flags:{favTea:{a:'false'}}}),empty),/пометки/);
});
test('quantities are finite nonnegative numbers', () => {
  for(const key of ['consumed','cart']) for(const v of [-1,'1',null,{}]) {
    assert.throws(()=>preview(wrap({[key]:{a:v}}),empty),/количество/);
  }
});
test('bad or ambiguous receipt items are rejected', () => {
  const row=purchase.items[0];
  for(const items of [[row,row],[{...row,grams:-1}],[{...row,price:'unknown'}],[{...row,name:''}]]) {
    assert.throws(()=>preview(wrap({userPurchases:[{...purchase,items}]}),empty));
  }
});
assert.equal(passed,20);
console.log(passed + '/20 passed');
