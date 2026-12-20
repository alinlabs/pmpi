import assert from 'node:assert/strict';
import test from 'node:test';
import rawSubmissionTypes from '../../data/json/submission-types.json';
import { submissionTypeCatalogSchema } from '../../data/schemas/submission-type-schema';
import {
  getShortDocumentDescription,
  SHORT_DOCUMENT_DESCRIPTIONS,
} from './document-catalog-descriptions';

test('every document category has a concise short description', () => {
  const catalog = submissionTypeCatalogSchema.parse(rawSubmissionTypes).items;

  for (const item of catalog) {
    const shortDesc = getShortDocumentDescription(item.category, item.description);
    assert.ok(shortDesc.trim().length > 0, `Missing short description for ${item.category}`);
    assert.ok(
      shortDesc in Object.fromEntries(Object.values(SHORT_DOCUMENT_DESCRIPTIONS).map((v) => [v, true])),
      `Category ${item.category} should have an explicit short description`,
    );
    assert.ok(
      shortDesc.split(/\s+/).length <= 7,
      `Short description for ${item.category} is too long: "${shortDesc}"`,
    );
  }
});
