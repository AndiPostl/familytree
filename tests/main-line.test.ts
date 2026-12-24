import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mainLine, unfold } from '../lib/main-line';
import { marriage, person } from './fixtures';

/**
 * Großeltern O1 ⚭ O2 → Vater V und Onkel U; U ⚭ T → Cousin C.
 * Großeltern O3 ⚭ O4 → Mutter M.
 * V ⚭ M → Hauptperson H und Schwester S; S ⚭ W (Schwager) → Nichte N; W hat Vater WV.
 * H ⚭ E (Ehefrau) → Kind K; K ⚭ KE → Enkel EN.
 */
function family() {
  const p = (id: string, fatherId?: string, motherId?: string) => person(id, id, 'Muster', { fatherId, motherId });
  const people = [
    p('O1'), p('O2'), p('O3'), p('O4'),
    p('V', 'O1', 'O2'), p('U', 'O1', 'O2'), p('T'), p('C', 'U', 'T'),
    p('M', 'O3', 'O4'),
    p('H', 'V', 'M'), p('S', 'V', 'M'), p('WV'), p('W', 'WV'), p('N', 'W', 'S'),
    p('E'), p('K', 'H', 'E'), p('KE'), p('EN', 'K', 'KE'),
  ];
  const marriages = [marriage('O1', 'O2'), marriage('O3', 'O4'), marriage('V', 'M'), marriage('U', 'T'), marriage('S', 'W'), marriage('H', 'E'), marriage('K', 'KE')];
  return { people, marriages };
}

const sorted = (ids: Iterable<string>) => [...ids].sort();

describe('Hauptlinie', () => {
  it('umfasst Hauptperson, Vorfahren und Nachkommen – keine Geschwister, keine Ehepartner', () => {
    const { people } = family();
    assert.deepEqual(sorted(mainLine(people, 'H')), sorted(['H', 'V', 'M', 'O1', 'O2', 'O3', 'O4', 'K', 'EN']));
  });

  it('ist leer, wenn die Hauptperson nicht zur Ansicht gehört', () => {
    assert.equal(mainLine(family().people, 'gibt-es-nicht').size, 0);
  });

  it('kommt mit einem Kreis in den Daten zurecht', () => {
    const people = [person('a', 'A', 'X', { fatherId: 'b' }), person('b', 'B', 'X', { fatherId: 'a' })];
    assert.deepEqual(sorted(mainLine(people, 'a')), ['a', 'b']);
  });
});

describe('Ein- und Ausklappen', () => {
  it('zeigt ohne Aufklappen nur die Hauptlinie und zählt, was an jeder Karte fehlt', () => {
    const { people, marriages } = family();
    const state = unfold(people, marriages, 'H', []);
    assert.equal(state.visible.size, 9);
    assert.equal(state.hidden.get('H'), 2, 'Schwester und Ehefrau');
    assert.equal(state.hidden.get('V'), 2, 'Bruder U – und S, die als Kind von V zählt');
    assert.equal(state.hidden.get('K'), 2, 'die Mutter E und der Ehepartner KE');
    assert.equal(state.hidden.get('O3'), undefined, 'an O3 hängt niemand Verborgenes');
    assert.equal(state.open.size, 0);
  });

  it('klappt an der Hauptperson Geschwister und Ehepartner auf', () => {
    const { people, marriages } = family();
    const state = unfold(people, marriages, 'H', ['H']);
    assert.ok(state.visible.has('S') && state.visible.has('E'));
    assert.ok(!state.visible.has('W') && !state.visible.has('N'), 'die Familie der Schwester kommt erst mit ihrem eigenen Symbol');
    assert.equal(state.hidden.get('S'), 2, 'Schwager und Nichte');
    assert.deepEqual(sorted(state.open), ['H']);
  });

  it('geht Schritt für Schritt weiter – und nimmt beim Einklappen alles Abhängige mit', () => {
    const { people, marriages } = family();
    const wide = unfold(people, marriages, 'H', ['H', 'S', 'W']);
    assert.ok(['S', 'E', 'W', 'N', 'WV'].every((id) => wide.visible.has(id)));
    // H wieder eingeklappt: S ist weg, und mit ihr alles, was nur über S und W zu sehen war.
    const narrow = unfold(people, marriages, 'H', ['S', 'W']);
    assert.equal(narrow.visible.size, 9);
    assert.equal(narrow.open.size, 0, 'wer nicht zu sehen ist, gilt nicht als aufgeklappt');
  });

  it('lässt stehen, was auch auf anderem Weg sichtbar ist', () => {
    const { people, marriages } = family();
    // S ist über H und über V erreichbar.
    assert.ok(unfold(people, marriages, 'H', ['H', 'V']).visible.has('S'));
    assert.ok(unfold(people, marriages, 'H', ['V']).visible.has('S'));
    assert.ok(unfold(people, marriages, 'H', ['V']).visible.has('U'));
    assert.ok(!unfold(people, marriages, 'H', ['V']).visible.has('E'));
  });
});
