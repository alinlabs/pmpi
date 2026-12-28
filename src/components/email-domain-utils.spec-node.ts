import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_EMAIL_DOMAINS,
  applyEmailDomainSuggestion,
  getEmailDomainSuggestions,
} from './email-domain-utils.ts';

test('getEmailDomainSuggestions opens with all default domains right after typing @', () => {
  assert.deepEqual(getEmailDomainSuggestions('budi'), {
    shouldOpen: false,
    localPart: 'budi',
    domainQuery: '',
    suggestions: [],
  });

  assert.deepEqual(getEmailDomainSuggestions('budi@'), {
    shouldOpen: true,
    localPart: 'budi',
    domainQuery: '',
    suggestions: [...DEFAULT_EMAIL_DOMAINS],
  });

  assert.deepEqual(getEmailDomainSuggestions('@'), {
    shouldOpen: true,
    localPart: '',
    domainQuery: '',
    suggestions: [...DEFAULT_EMAIL_DOMAINS],
  });
});

test('getEmailDomainSuggestions filters matching domains and closes on exact match or non-matching domain', () => {
  const gMatch = getEmailDomainSuggestions('budi@g');
  assert.equal(gMatch.shouldOpen, true);
  assert.deepEqual(gMatch.suggestions, ['gmail.com']);

  const pMatch = getEmailDomainSuggestions('budi@PM');
  assert.equal(pMatch.shouldOpen, true);
  assert.deepEqual(pMatch.suggestions, ['pmpi.co.id']);

  const oMatch = getEmailDomainSuggestions('budi@out');
  assert.equal(oMatch.shouldOpen, true);
  assert.deepEqual(oMatch.suggestions, ['outlook.com']);

  const exactMatch = getEmailDomainSuggestions('budi@gmail.com');
  assert.equal(exactMatch.shouldOpen, false);
  assert.deepEqual(exactMatch.suggestions, []);

  const customMatch = getEmailDomainSuggestions('budi@yahoo.com');
  assert.equal(customMatch.shouldOpen, false);
  assert.deepEqual(customMatch.suggestions, []);
});

test('applyEmailDomainSuggestion replaces partial domain cleanly while preserving local part', () => {
  assert.equal(applyEmailDomainSuggestion('budi@', 'pmpi.co.id'), 'budi@pmpi.co.id');
  assert.equal(applyEmailDomainSuggestion('budi.santoso@gm', 'gmail.com'), 'budi.santoso@gmail.com');
  assert.equal(applyEmailDomainSuggestion('ani@o', 'outlook.com'), 'ani@outlook.com');
});
