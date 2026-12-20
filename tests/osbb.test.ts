import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCsv,
  constantTimeEqual,
  csvCell,
  escapeAndTruncate,
  escapeHtml,
  truncateTelegramHtml,
} from '../src/shared/utils.ts';
import {
  canTransitionTicket,
  formatDelta,
  normalizeApartment,
  normalizePhone,
  parseMeterReading,
  parsePollInput,
  renderProgressBar,
  validateMeterReading,
} from '../src/shared/validation.ts';

describe('meter reading validation and delta calculation', () => {
  it('parses valid readings with dot or comma decimal separators', () => {
    assert.equal(parseMeterReading('124.5'), 124.5);
    assert.equal(parseMeterReading('124,25'), 124.25);
    assert.equal(parseMeterReading(' 380 '), 380);
    assert.equal(parseMeterReading('0'), 0);
  });

  it('rejects negative, non-numeric, and overly precise values', () => {
    assert.equal(parseMeterReading('-10'), null);
    assert.equal(parseMeterReading('abc'), null);
    assert.equal(parseMeterReading('12.3456'), null);
    assert.equal(parseMeterReading(''), null);
  });

  it('calculates delta for first and subsequent readings', () => {
    const first = validateMeterReading('100.5', null);
    assert.equal(first.ok, true);
    assert.equal(first.value, 100.5);
    assert.equal(first.delta, null);
    assert.equal(formatDelta(first.delta ?? null, 'м³'), 'перший запис');

    const next = validateMeterReading('112.75', 100.5);
    assert.equal(next.ok, true);
    assert.equal(next.value, 112.75);
    assert.equal(next.delta, 12.25);
    assert.equal(formatDelta(next.delta ?? null, 'м³'), '+12.25 м³');
  });

  it('rejects readings smaller than previous reading with warning', () => {
    const invalid = validateMeterReading('95', 100.5);
    assert.equal(invalid.ok, false);
    assert.match(invalid.warning ?? '', /менший за попередній/);
  });
});

describe('poll percentage bar rendering', () => {
  it('renders 80% bar as ████████░░', () => {
    const result = renderProgressBar(8, 10, 10);
    assert.equal(result.bar, '████████░░');
    assert.equal(result.percent, 80);
  });

  it('handles zero total votes safely', () => {
    const result = renderProgressBar(0, 0, 10);
    assert.equal(result.bar, '░░░░░░░░░░');
    assert.equal(result.percent, 0);
  });

  it('caps ratio at 100% if votes exceed total', () => {
    const result = renderProgressBar(15, 10, 10);
    assert.equal(result.bar, '██████████');
    assert.equal(result.percent, 100);
  });
});

describe('ticket status transitions', () => {
  it('allows valid forward transitions', () => {
    assert.equal(canTransitionTicket('new', 'in_progress'), true);
    assert.equal(canTransitionTicket('new', 'done'), true);
    assert.equal(canTransitionTicket('new', 'rejected'), true);
    assert.equal(canTransitionTicket('in_progress', 'done'), true);
    assert.equal(canTransitionTicket('rejected', 'in_progress'), true);
  });

  it('blocks invalid transitions from done', () => {
    assert.equal(canTransitionTicket('done', 'new'), false);
    assert.equal(canTransitionTicket('done', 'in_progress'), false);
    assert.equal(canTransitionTicket('done', 'rejected'), false);
  });
});

describe('CSV formula escaping', () => {
  it('neutralizes leading formula triggers and escapes double quotes', () => {
    assert.equal(csvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
    assert.equal(csvCell('+cmd|"/c calc"'), `"'+cmd|""/c calc"""`);
    assert.equal(csvCell('-100'), `"'-100"`);
    assert.equal(csvCell('@HYPERLINK("x")'), `"'@HYPERLINK(""x"")"`);
    assert.equal(csvCell('Кв. 42'), '"Кв. 42"');
  });

  it('builds UTF-8 BOM CSV with CRLF rows', () => {
    const csv = buildCsv(['apt', 'val'], [['42', 120.5]]);
    assert.ok(csv.startsWith('\uFEFF"apt","val"\r\n"42","120.5"'));
  });
});

describe('HTML escaping and safe truncation', () => {
  it('escapes HTML special characters', () => {
    assert.equal(escapeHtml(`<script>"a" & 'b'</script>`), '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;');
  });

  it('slices plain text BEFORE escaping HTML entities', () => {
    const out = escapeAndTruncate('<<<>>>', 4);
    // Plain slice of length 3 -> '<<<' -> escaped + ellipsis
    assert.equal(out, '&lt;&lt;&lt;…');
  });

  it('never splits an HTML entity or tag during 4096 truncation', () => {
    const html = `${'a'.repeat(4093)}&amp;tail`;
    const truncated = truncateTelegramHtml(html, 4096);
    assert.ok(truncated.length <= 4096);
    assert.ok(truncated.endsWith('…'));
    assert.ok(!truncated.includes('&am…'));
  });
});

describe('profile and poll input helpers', () => {
  it('normalizes apartment and Ukrainian phone numbers', () => {
    assert.equal(normalizeApartment(' 12 А '), '12А');
    assert.equal(normalizeApartment('invalid!'), null);
    assert.equal(normalizePhone('050 123-45-67'), '+380501234567');
    assert.equal(normalizePhone('+380671112233'), '+380671112233');
    assert.equal(normalizePhone('123'), null);
  });

  it('parses valid admin poll input and compares secrets in constant time', async () => {
    const poll = parsePollInput('Встановити шлагбаум?\nТак, Ні, Потрібне обговорення');
    assert.deepEqual(poll, {
      question: 'Встановити шлагбаум?',
      options: ['Так', 'Ні', 'Потрібне обговорення'],
    });
    assert.equal(parsePollInput('Лише один рядок'), null);
    assert.equal(await constantTimeEqual('secret-token', 'secret-token'), true);
    assert.equal(await constantTimeEqual('secret-token', 'wrong-token'), false);
  });
});
