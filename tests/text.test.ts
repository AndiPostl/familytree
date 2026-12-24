import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { asText, foldText } from '../lib/text';

describe('asText', () => {
  it('gibt einfache Werte als Text zurück', () => {
    assert.equal(asText('Anna'), 'Anna');
    assert.equal(asText(1884), '1884');
    assert.equal(asText(true), 'true');
    assert.equal(asText(new Date('1884-08-07T00:00:00Z')).slice(0, 10), '1884-08-07');
  });

  it('macht aus allem Übrigen leeren Text statt „[object Object]“', () => {
    assert.equal(asText(undefined), '');
    assert.equal(asText(null), '');
    assert.equal(asText({ name: 'Anna' }), '');
    assert.equal(asText(['a']), '');
  });
});

describe('foldText', () => {
  it('ignoriert Groß-/Kleinschreibung und Akzente', () => {
    assert.equal(foldText('  Müller '), 'muller');
    assert.equal(foldText('Müllner'), 'mullner');
    assert.equal(foldText('Ödön'), 'odon');
    assert.equal(foldText('Huber'), 'huber');
  });
});
