const test = require('node:test');
const assert = require('node:assert');
const { deJour } = require('./heures');

// 9 décembre 2026 : Paris = UTC + 1 ; 9 juillet 2026 : Paris = UTC + 2.
const hiver = (hhmm) => Date.parse(`2026-12-09T${hhmm}:00+01:00`);
const ete = (hhmm) => Date.parse(`2026-07-09T${hhmm}:00+02:00`);

test('alertes de 8 h à 20 h à Paris, jamais le soir ni la nuit', () => {
  for (const h of [hiver, ete]) {
    assert.strictEqual(deJour(h('07:59')), false);
    assert.strictEqual(deJour(h('08:00')), true);
    assert.strictEqual(deJour(h('14:30')), true);
    assert.strictEqual(deJour(h('20:00')), true);
    assert.strictEqual(deJour(h('20:01')), false);
    assert.strictEqual(deJour(h('23:30')), false);
    assert.strictEqual(deJour(h('03:00')), false);
  }
});
