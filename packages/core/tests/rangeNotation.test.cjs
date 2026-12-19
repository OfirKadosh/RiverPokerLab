const assert = require('node:assert/strict');
const { test } = require('node:test');
const { parseRangeNotation: parse, formatRangeNotation: format, ContractError } = require('../src');

test('Range text covers pairs, plus, dashes, gappers and both suits', () => {
  assert.deepEqual(Object.keys(parse('QQ+')).sort(), ['AA', 'KK', 'QQ']);
  assert.deepEqual(Object.keys(parse('ATs+')).sort(), ['AJs', 'AKs', 'AQs', 'ATs']);
  assert.deepEqual(Object.keys(parse('KJ')).sort(), ['KJo', 'KJs']);
  assert.deepEqual(Object.keys(parse('A5s-A2s')).sort(), ['A2s', 'A3s', 'A4s', 'A5s']);
  assert.deepEqual(Object.keys(parse('99-66')).sort(), ['66', '77', '88', '99']);
  assert.deepEqual(Object.keys(parse('T9s-65s')).sort(), ['65s', '76s', '87s', '98s', 'T9s']);
  assert.equal(Object.keys(parse('22+, A2s+, K2s+, A2o+')).length, 13 + 12 + 11 + 12);
  assert.deepEqual(parse('AKs, ,  aqs;KK'), { AKs: 1, AQs: 1, KK: 1 });
});

test('Frequencies use @50%, :0.5 or :50%, round to 5% and later entries win', () => {
  assert.deepEqual(parse('AA, KK@50%, QQ:0.25, JJ:60%, TT@52%'), { AA: 1, KK: 0.5, QQ: 0.25, JJ: 0.6, TT: 0.5 });
  const edited = parse('22+, 77@0%, 88@25%');
  assert.equal(edited['77'], undefined);
  assert.equal(edited['88'], 0.25);
  assert.equal(edited['99'], 1);
});

test('Invalid text is rejected with a helpful message', () => {
  for (const bad of ['AAs', 'AX', 'A5s-K2s', 'A5s-A2o', '99-AKs', 'AA@150%', 'KK:50', 'AK+-AQ', 'JJ@']) {
    assert.throws(() => parse(bad), ContractError, bad);
  }
  assert.throws(() => parse('A'.repeat(9000)), /too long/);
});

test('Formatting compresses ranges and round-trips exactly', () => {
  assert.equal(format(parse('22+, A2s+, K9s+, ATo+')), '22+, A2s+, K9s+, ATo+');
  assert.equal(format(parse('99, 88, 77, 66, 55')), '99-55');
  assert.equal(format(parse('A5s, A4s, A3s, KQs')), 'A5s-A3s, KQs');
  assert.equal(format(parse('KK@50%, AA, QQ@50%, JJ@25%')), 'AA, KK-QQ@50%, JJ@25%');
  assert.equal(format({}), '');
  const messy = parse('22-55, 77+, A2s-A4s, A9s+, K7s-K5s, QTs, JTs, T9s, ATo+, KTo-KQo, 76s@50%, 65s@25%, 98o');
  assert.deepEqual(parse(format(messy)), messy);
});
