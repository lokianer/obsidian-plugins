// The subclasses, species, backgrounds and feats of the 2024 books that the SRD 5.2.1 does not
// ship: facts and summaries in our own words, never the books' text (see the package README).
// `loadRules` merges them after the SRD, so an SRD id always wins.
//
// Imported as text (`?raw`) and parsed on first use, as `srd52.ts` does.

import frhofBackgrounds from '../data/frhof/backgrounds.json?raw';
import frhofFeats from '../data/frhof/feats.json?raw';
import frhofSpecies from '../data/frhof/species.json?raw';
import frhofSubclasses from '../data/frhof/subclasses.json?raw';
import phb24Backgrounds from '../data/phb24/backgrounds.json?raw';
import phb24Feats from '../data/phb24/feats.json?raw';
import phb24Species from '../data/phb24/species.json?raw';
import phb24Subclasses from '../data/phb24/subclasses.json?raw';
import type { RulesData } from './model';

/** The four record lists of a book as text. */
interface BookTexts {
  subclasses: string;
  species: string;
  backgrounds: string;
  feats: string;
}

/** A book's data set: its four record lists parsed, every other list empty. */
const parseBook = (texts: BookTexts): RulesData =>
  ({
    classes: [],
    subclasses: JSON.parse(texts.subclasses) as unknown,
    species: JSON.parse(texts.species) as unknown,
    backgrounds: JSON.parse(texts.backgrounds) as unknown,
    feats: JSON.parse(texts.feats) as unknown,
    armor: [],
    weapons: [],
    skills: [],
    tools: [],
    languages: [],
    items: [],
    creation: [],
  }) as RulesData;

let phb: RulesData | null = null;
let faerun: RulesData | null = null;

/** Player's Handbook (2024), parsed on the first call; every call returns the same object. */
export function phb24(): RulesData {
  phb ??= parseBook({
    subclasses: phb24Subclasses,
    species: phb24Species,
    backgrounds: phb24Backgrounds,
    feats: phb24Feats,
  });
  return phb;
}

/** Forgotten Realms: Heroes of Faerûn, parsed on the first call; every call returns the same object. */
export function frhof(): RulesData {
  faerun ??= parseBook({
    subclasses: frhofSubclasses,
    species: frhofSpecies,
    backgrounds: frhofBackgrounds,
    feats: frhofFeats,
  });
  return faerun;
}
