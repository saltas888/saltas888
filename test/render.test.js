import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderPage } from '../src/render.js';
import { company } from './fixtures.js';

const page = (overrides) => renderPage(company(overrides), 'dokimi-domain.gr');

test('shows every field of the ΙΚΕ table', () => {
  const html = page({ in_liquidation: true });
  for (const text of [
    'ΔΟΚΙΜΗ Ι.Κ.Ε.', '000000000001', 'Δήμος Δοκιμής', 'Οδός 1, 00000 Δοκιμή',
    '1.000,00\u00a0€, ολοσχερώς καταβεβλημένο', 'Εγγυητικές εισφορές', '0,00\u00a0€',
    'Οδός 2, 00000 Δοκιμή', 'Κεφαλαιακή', 'https://dokimi.dokimi-domain.gr', 'Υπό εκκαθάριση',
  ]) assert.ok(html.includes(text), text);
});

test('leaves out what does not apply', () => {
  const html = page({ capital: undefined });
  for (const text of ['Εταιρικό κεφάλαιο', 'Υπό εκκαθάριση', 'Επικοινωνία', 'noindex', 'undefined']) {
    assert.ok(!html.includes(text), text);
  }
});

test('capital and the ΓΕΜΗ link close the page', () => {
  const html = page({ gemi: '000263601000', phone: '210 0000000' });
  assert.ok(html.includes('href="https://publicity.businessportal.gr/company/263601000"'));
  assert.ok(html.indexOf('Εταιρικό κεφάλαιο') > html.indexOf('Επικοινωνία'));
});

test('fully paid is stated only when set', () => {
  assert.ok(!page({ capital: { amount: 1000 } }).includes('καταβεβλημένο'));
});

test('a sole partner who manages is shown in both roles, ignoring accents and case', () => {
  assert.ok(page({ managers: ['ΑΛΦΑ ΒΗΤΑ'] }).includes('Μοναδικός εταίρος και διαχειριστής'));
});

test('an outside manager is shown only as manager', () => {
  const html = page({ managers: ['Γάμμα Δέλτα'] });
  assert.ok(html.includes('<span>Διαχειριστής</span>'));
  assert.ok(!html.includes('εταίρος και'));
});

test('company data is escaped', () => {
  const html = page({ name: '<script>"A" & Β</script>' });
  assert.ok(!html.includes('<script'));
  assert.ok(html.includes('&lt;script&gt;&quot;A&quot; &amp; Β'));
});

test('demo pages say so and stay out of search engines', () => {
  const html = page({ demo: true });
  assert.ok(html.includes('Δοκιμαστική σελίδα'));
  assert.ok(html.includes('noindex'));
});
