// An invented book for the C6 dialogs and the sheet: made-up records under real book keys, so the
// tiles show a book title. No book text: every name and summary here is our own invention.

import {
  type Feature,
  loadRules,
  type Rules,
  type RulesData,
  srd52,
  type Text,
} from '@obsidian-plugins/rules';

const text = (en: string, de?: string): Text => (de === undefined ? { en } : { en, de });

const feature = (id: string, name: Text, level: number, extra: Partial<Feature> = {}): Feature => ({
  id,
  name,
  level,
  text: text(`${name.en}: a made-up effect.`, `${name.en}: eine erfundene Wirkung.`),
  grants: [],
  choices: [],
  ...extra,
});

function fixtureBook(): RulesData {
  const empty = Object.fromEntries(
    Object.keys(srd52()).map((key) => [key, []]),
  ) as unknown as RulesData;
  return {
    ...empty,
    subclasses: [
      {
        id: 'cleric/gloom-lantern-domain',
        class: 'cleric',
        rules: '2024',
        name: text('Gloom Lantern Domain', 'Domäne der Dämmerlaterne'),
        source: 'phb24',
        summary: text(
          'A made-up domain of shaded light.',
          'Eine erfundene Domäne gedämpften Lichts.',
        ),
        // No German name: the UI falls back to the English one.
        features: [feature('gloom-lantern-glow', text('Lantern Glow'), 3, { partial: true })],
      },
    ],
    species: [
      {
        id: 'ember-folk',
        rules: '2024',
        name: text('Ember Folk'),
        size: ['medium'],
        speed: 30,
        source: 'frhof',
        summary: text('Made-up folk with a spark inside.', 'Erfundenes Volk mit einem Funken.'),
        features: [feature('ember-folk-spark', text('Ember Spark', 'Glutfunke'), 1)],
      },
    ],
  };
}

/** The SRD 5.2.1 rules with the invented book after them. */
export const bookRules = (): Rules => loadRules([srd52(), fixtureBook()]);
