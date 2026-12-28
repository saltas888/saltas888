import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../src/validate.js';
import { company, file } from './fixtures.js';

const errorsFor = (overrides) => validate(file(company(overrides))).errors;
const warningsFor = (overrides) => validate(file(company(overrides))).warnings;
const has = (messages, text) => messages.some((m) => m.includes(text));

test('a complete ΙΚΕ has no errors or warnings', () => {
  assert.deepEqual(validate(file(company())), { errors: [], warnings: [] });
});

test('missing capital is a warning for ΙΚΕ, never an error', () => {
  assert.deepEqual(errorsFor({ capital: undefined }), []);
  assert.ok(has(warningsFor({ capital: undefined }), 'capital'));
});

test('legally required fields are errors when missing', () => {
  for (const key of ['slug', 'name', 'legal_form', 'gemi', 'municipality', 'address', 'partners', 'managers']) {
    assert.ok(has(errorsFor({ [key]: undefined }), key), key);
  }
});

test('partners need an address and a known contribution', () => {
  const errors = errorsFor({ partners: [{ name: 'Α', contribution: 'άλλη' }] });
  assert.ok(has(errors, 'partners[1].address'));
  assert.ok(has(errors, 'partners[1].contribution'));
});

test('unquoted numbers are rejected, since YAML drops leading zeros', () => {
  assert.ok(has(errorsFor({ gemi: 123456 }), 'εισαγωγικά'));
});

test('Greek-formatted amounts are rejected instead of misread', () => {
  assert.ok(has(errorsFor({ capital: { amount: '1.000,00' } }), 'capital.amount'));
});

test('a mistyped field name is an error', () => {
  assert.ok(has(errorsFor({ in_liquidaton: true }), 'in_liquidaton'));
});

test('slugs must be safe subdomains and unique', () => {
  for (const slug of ['../x', 'Αθήνα', 'A', '-a', 'www', 'a.b']) assert.ok(has(errorsFor({ slug }), 'slug'), slug);
  assert.ok(has(validate(file(company(), company())).errors, 'υπάρχει ήδη'));
});

test('a μονοπρόσωπη company cannot have two partners', () => {
  const partner = company().partners[0];
  assert.ok(has(errorsFor({ legal_form: 'Μονοπρόσωπη ΙΚΕ', partners: [partner, partner] }), 'μονοπρόσωπη'));
});

test('guarantee total and partner categories must agree', () => {
  assert.ok(has(warningsFor({ guarantee_contributions: 500 }), 'εγγυητικ'));
});

test('other legal forms may omit partners and managers, with a warning', () => {
  const ae = { legal_form: 'ΑΕ', partners: undefined, managers: undefined };
  assert.deepEqual(errorsFor(ae), []);
  assert.ok(has(warningsFor(ae), 'ΑΕ'));
});

test('malformed input never throws', () => {
  for (const data of [null, [], 'x', {}, { companies: [null, 3, { partners: [null], address: 'x', legal_form: 5 }] }]) {
    assert.ok(validate(data).errors.length > 0);
  }
});

test('the placeholder domain is flagged', () => {
  assert.ok(has(validate({ ...file(company()), domain: 'example.gr' }).warnings, 'domain'));
});
