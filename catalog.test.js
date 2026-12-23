import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeCatalog } from './catalog.js';

const baseCatalog = identity => sanitizeCatalog({
  identity,
  departments: [{ id: 'boys', title: 'قسم البنين', visible: true, stages: [{ id: 'primary', title: 'الابتدائية', visible: true }] }],
  areas: [],
  adminRecords: []
});

test('formatted welcome title is validated by visible characters, not HTML markup', () => {
  const formatted = '<span style="color:#2fae6f;font-size:24px"><strong>مرحبًا بفريق الاعتماد السعودي والتميز المدرسي</strong></span>';
  const result = baseCatalog({ welcomeTitle: formatted, welcomeText: 'نص الترحيب' });
  assert.equal(result.ok, true);
  assert.equal(result.data.identity.welcomeTitle, formatted);
});

test('welcome title still rejects more than 200 visible characters', () => {
  const longText = `<span style="color:#2fae6f">${'ن'.repeat(201)}</span>`;
  const result = baseCatalog({ welcomeTitle: longText, welcomeText: 'نص الترحيب' });
  assert.equal(result.ok, false);
  assert.match(result.error, /عنوان الترحيب: أطول من المسموح \(200\)/);
});
