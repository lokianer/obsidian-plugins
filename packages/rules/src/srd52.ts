// The SRD 5.2.1 (CC-BY-4.0, Wizards of the Coast) as rules data; see the package README for the
// attribution.
//
// The files are imported as text (`?raw`, minified by the build) and parsed on first use: a string
// literal costs the JavaScript engine far less at plugin load than the same data as an object
// literal, and only a character feature needs it.

import armor from '../data/srd-5.2.1/armor.json?raw';
import backgrounds from '../data/srd-5.2.1/backgrounds.json?raw';
import classes from '../data/srd-5.2.1/classes.json?raw';
import creation from '../data/srd-5.2.1/creation.json?raw';
import feats from '../data/srd-5.2.1/feats.json?raw';
import items from '../data/srd-5.2.1/items.json?raw';
import languages from '../data/srd-5.2.1/languages.json?raw';
import magicItems from '../data/srd-5.2.1/magic-items.json?raw';
import skills from '../data/srd-5.2.1/skills.json?raw';
import species from '../data/srd-5.2.1/species.json?raw';
import subclasses from '../data/srd-5.2.1/subclasses.json?raw';
import tools from '../data/srd-5.2.1/tools.json?raw';
import weapons from '../data/srd-5.2.1/weapons.json?raw';
import type { RulesData } from './model';

let data: RulesData | null = null;
const parse = (text: string): unknown => JSON.parse(text);

/** The SRD 5.2.1 rules data, parsed on the first call; every call returns the same object. */
export function srd52(): RulesData {
  data ??= {
    classes: parse(classes),
    subclasses: parse(subclasses),
    species: parse(species),
    backgrounds: parse(backgrounds),
    feats: parse(feats),
    armor: parse(armor),
    weapons: parse(weapons),
    skills: parse(skills),
    tools: parse(tools),
    languages: parse(languages),
    items: [...(parse(items) as unknown[]), ...(parse(magicItems) as unknown[])],
    creation: parse(creation),
  } as unknown as RulesData;
  return data;
}
