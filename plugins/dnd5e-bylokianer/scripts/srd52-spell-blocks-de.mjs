// The tables and stat blocks of the official German SRD 5.2.1 spells, set as Markdown, by English
// slug. The column dumps scatter their cells, so srd52-spells-de.mjs replaces the body lines from
// `from` up to (not including) `until` (to the spell's end when null) with `markdown`, as
// srd52-spell-blocks.mjs does for the English. The text is copied from the dumps and checked against
// the German PDF (pages 127, 131, 132, 138, 146, 149, 165–168, 180, 191, 192, 197); a stat block
// after the higher-level paragraph moves into the description, before it. Characters as printed:
// the minus sign (−), the en dash in ranges (–).

const STAT_HEAD = '| | | MOD | RW |\n|---|---|---|---|';

/** A stat block's ability rows: `[score, mod, save]` per ability, Stä to Cha. */
function abilities(rows) {
	const names = ['Stä', 'Ges', 'Kon', 'Int', 'Wei', 'Cha'];
	return `${STAT_HEAD}\n${rows.map((r, i) => `| ${names[i]} | ${r.join(' | ')} |`).join('\n')}`;
}

const lines = (...paragraphs) => paragraphs.join('\n\n');
const table = (...rows) => rows.join('\n');
const CR = '**HG** − (EP 0, ÜB entspricht deinem Übungsbonus)';

export const BLOCKS_DE = {
	'animate-objects': {
		from: 'Belebter Gegenstand',
		until: null,
		markdown: lines(
			'**Belebter Gegenstand**',
			'*Konstrukt von höchstens riesiger Größe, gesinnungslos*',
			'**RK** 15',
			'**TP** 10 (höchstens mittelgroß), 20 (groß), 40 (riesig)',
			'**Bewegungsrate** 9 m',
			abilities([
				['16', '+3', '+3'],
				['10', '+0', '+0'],
				['10', '+0', '+0'],
				['3', '−4', '−4'],
				['3', '−4', '−4'],
				['1', '−5', '−5'],
			]),
			'**Immunitäten** Gift, Psychisch; Bezaubert, Erschöpft, Gelähmt, Verängstigt, Vergiftet',
			'**Sinne** Blindsicht 9 m; Passive Wahrnehmung 6',
			'**Sprachen** Versteht die Sprachen, die du sprichst',
			CR,
			'**Aktionen**',
			'***Hieb:*** *Nahkampfangriffswurf:* Bonus in Höhe deines Zauberangriff-Modifikators, Reichweite 1,5 m. *Treffer:* Energieschaden in Höhe von 1W4+3 (höchstens mittelgroß), 2W6+3 + deinem Zauberwirken-Attributsmodifikator (groß) oder 2W12+3 + deinem Zauberwirken-Attributsmodifikator (riesig).',
		),
	},
	augury: {
		from: 'Omen  ',
		until: 'Der Zauber berücksichtigt',
		markdown: lines(
			'**Omen**',
			table(
				'| Omen | Ergebnis des Vorhabens |',
				'|---|---|',
				'| Wohl | Gut |',
				'| Wehe | Schlecht |',
				'| Wohl und Wehe | Gut und schlecht |',
				'| Gleichgültig | Weder gut noch schlecht |',
			),
		),
	},
	confusion: {
		from: '1W10 Verhalten im Zug',
		until: 'Ein betroffenes Ziel',
		markdown: table(
			'| 1W10 | Verhalten im Zug |',
			'|---|---|',
			'| 1 | Das Ziel führt keine Aktion aus und verwendet seine gesamte Bewegungsrate, um sich zu bewegen. Würfle die Richtung mit 1W4 aus: 1: Norden, 2: Osten, 3: Süden, 4: Westen. |',
			'| 2–6 | Das Ziel bewegt sich nicht und führt keine Aktionen aus. |',
			'| 7–8 | Das Ziel bewegt sich nicht. Es führt die Angriffsaktion aus, um einen Nahkampfangriff gegen eine zufällige Kreatur in Reichweite auszuführen. Wenn sich keine Kreaturen in Reichweite befinden, führt das Ziel keine Aktionen aus. |',
			'| 9–10 | Das Ziel wählt sein Verhalten selbst aus. |',
		),
	},
	'control-weather': {
		from: 'Niederschlag',
		until: null,
		markdown: lines(
			'**Niederschlag**',
			table(
				'| Stufe | Bedingung |',
				'|---|---|',
				'| 1 | Wolkenlos |',
				'| 2 | Leicht bewölkt |',
				'| 3 | Bewölkt oder Bodennebel |',
				'| 4 | Regen, Hagel oder Schnee |',
				'| 5 | Starkregen, Hagelsturm oder Schneesturm |',
			),
			'**Temperatur**',
			table(
				'| Stufe | Bedingung |',
				'|---|---|',
				'| 1 | Extrem heiß |',
				'| 2 | Heiß |',
				'| 3 | Warm |',
				'| 4 | Kühl |',
				'| 5 | Kalt |',
				'| 6 | Eisig |',
			),
			'**Wind**',
			table(
				'| Stufe | Bedingung |',
				'|---|---|',
				'| 1 | Flaute |',
				'| 2 | Mäßiger Wind |',
				'| 3 | Starker Wind |',
				'| 4 | Starke Böen |',
				'| 5 | Sturm |',
			),
		),
	},
	creation: {
		from: 'Materialien',
		until: 'Verwenden von Zauberplätzen',
		markdown: lines(
			'**Materialien**',
			table(
				'| Material | Dauer |',
				'|---|---|',
				'| Pflanzliches Material | 24 Stunden |',
				'| Stein oder Kristall | 12 Stunden |',
				'| Edelmetalle | 1 Stunde |',
				'| Edelsteine | 10 Minuten |',
				'| Adamant oder Mithral | 1 Minute |',
			),
		),
	},
	'divine-word': {
		from: 'Effekte von Göttliches Wort',
		until: null,
		markdown: lines(
			'**Effekte von Göttliches Wort**',
			table(
				'| Trefferpunkte | Effekt |',
				'|---|---|',
				'| 0–20 | Das Ziel stirbt. |',
				'| 21–30 | Das Ziel ist eine Stunde lang betäubt, blind und taub. |',
				'| 31–40 | Das Ziel ist zehn Minuten lang blind und taub. |',
				'| 41–50 | Das Ziel ist eine Minute lang taub. |',
			),
		),
	},
	'find-steed': {
		from: 'Außerweltliches Reittier',
		until: null,
		markdown: lines(
			'**Außerweltliches Reittier**',
			'*Großes celestisches Wesen, Feenwesen oder Unhold (nach deiner Wahl), neutral*',
			'**RK** 10 + 1 pro Zaubergrad',
			'**TP** 5 + 10 pro Zaubergrad (das Reittier verfügt über eine Anzahl von W10-Trefferwürfeln in Höhe des Zaubergrades)',
			'**Bewegungsrate** 18 m, Fliegen 18 m (erfordert einen Zauber des mindestens 4. Grades)',
			abilities([
				['18', '+4', '+4'],
				['12', '+1', '+1'],
				['14', '+2', '+2'],
				['6', '−2', '−2'],
				['12', '+1', '+1'],
				['8', '−1', '−1'],
			]),
			'**Sinne** Passive Wahrnehmung 11',
			'**Sprachen** Telepathie auf 1,6 Kilometer (nur mit dir)',
			CR,
			'**Merkmale**',
			'***Lebensbindung:*** Wenn du Trefferpunkte durch einen Zauber ab dem 1. Grad zurückerhältst, erhält das Reittier die gleiche Anzahl von Trefferpunkten zurück, sofern du dich im Abstand von bis zu 1,5 Metern von ihm befindest.',
			'**Aktionen**',
			'***Außerweltlicher Hieb:*** *Nahkampfangriffswurf:* Bonus in Höhe deines Zauberangriff-Modifikators, Reichweite 1,5 m. *Treffer:* 1W8 plus Zaubergrad gleißender (celestisches Wesen), psychischer (Feenwesen) oder nekrotischer (Unhold) Schaden.',
			'**Bonusaktionen**',
			'***Böses Starren (nur Unhold, wird nach langer Rast aufgeladen):*** *Weisheitsrettungswurf:* Der SG entspricht deinem Zauberrettungswurf-SG, eine Kreatur im Abstand von bis zu 18 Metern, die vom Reittier gesehen werden kann. *Misserfolg:* Das Ziel ist bis zum Ende deines nächsten Zugs verängstigt.',
			'***Feenschritt (nur Feenwesen, wird nach langer Rast aufgeladen):*** Das Reittier teleportiert sich samt Reiter bis zu 18 Meter weit in einen freien Bereich deiner Wahl.',
			'***Heilende Berührung (nur celestisches Wesen, wird nach langer Rast aufgeladen):*** Eine Kreatur im Abstand von bis zu 1,5 Metern vom Reittier erhält eine Anzahl von Trefferpunkten in Höhe von 2W8 plus Zaubergrad zurück.',
		),
	},
	'giant-insect': {
		from: 'Rieseninsekt',
		until: null,
		markdown: lines(
			'**Rieseninsekt**',
			'*Großes Tier, gesinnungslos*',
			'**RK** 11 + Zaubergrad',
			'**TP** 30 + 10 für jeden Zaubergrad ab dem 4.',
			'**Bewegungsrate** 12 m, Klettern 12 m, Fliegen 12 m (nur Wespe)',
			abilities([
				['17', '+3', '+3'],
				['13', '+1', '+1'],
				['15', '+2', '+2'],
				['4', '−3', '−3'],
				['14', '+2', '+2'],
				['3', '−4', '−4'],
			]),
			'**Sinne** Dunkelsicht 18 m; Passive Wahrnehmung 12',
			'**Sprachen** Versteht die Sprachen, die du sprichst',
			CR,
			'**Merkmale**',
			'***Spinnenklettern:*** Das Insekt kann ohne Attributswürfe schwierige Oberflächen erklimmen und sich an Decken entlang bewegen.',
			'**Aktionen**',
			'***Mehrfachangriff:*** Das Insekt führt eine Anzahl von Angriffen aus, die der Hälfte des Zaubergrads entspricht (abgerundet).',
			'***Giftstich:*** *Nahkampfangriffswurf:* Bonus in Höhe deines Zauberangriff-Modifikators, Reichweite 3 m. *Treffer:* 1W6+3 plus Zaubergrad Stichschaden sowie 1W4 Giftschaden.',
			'***Netzbolzen (nur Spinne):*** *Fernkampfangriffswurf:* Bonus in Höhe deines Zauberangriff-Modifikators, Reichweite 18 m. *Treffer:* 1W10+3 plus Zaubergrad Wuchtschaden, und die Bewegungsrate des Ziels ist bis zum Beginn seines nächsten Zugs auf 0 verringert.',
			'**Bonusaktionen**',
			'***Giftspeien (nur Tausendfüßler):*** *Konstitutionsrettungswurf:* Dein Zauberrettungswurf-SG, eine Kreatur im Abstand von bis zu drei Metern, die vom Insekt gesehen werden kann. *Misserfolg:* Das Ziel ist bis zum Beginn des nächsten Zugs des Insekts vergiftet.',
		),
	},
	'prismatic-spray': {
		from: 'Regenbogenstrahlen',
		until: null,
		markdown: lines(
			'**Regenbogenstrahlen**',
			table(
				'| 1W8 | Strahl |',
				'|---|---|',
				'| 1 | **Rot:** *Misslungener Rettungswurf:* 12W6 Feuerschaden. *Erfolgreicher Rettungswurf:* Halb so viel Schaden. |',
				'| 2 | **Orange:** *Misslungener Rettungswurf:* 12W6 Säureschaden. *Erfolgreicher Rettungswurf:* Halb so viel Schaden. |',
				'| 3 | **Gelb:** *Misslungener Rettungswurf:* 12W6 Blitzschaden. *Erfolgreicher Rettungswurf:* Halb so viel Schaden. |',
				'| 4 | **Grün:** *Misslungener Rettungswurf:* 12W6 Giftschaden. *Erfolgreicher Rettungswurf:* Halb so viel Schaden. |',
				'| 5 | **Blau:** *Misslungener Rettungswurf:* 12W6 Kälteschaden. *Erfolgreicher Rettungswurf:* Halb so viel Schaden. |',
				'| 6 | **Indigoblau:** *Misslungener Rettungswurf:* Das Ziel ist festgesetzt und führt am Ende jedes seiner Züge einen Konstitutionsrettungswurf aus. Bei drei erfolgreichen Rettungswürfen endet der Zustand. Bei drei misslungenen Rettungswürfen wird das Ziel versteinert, bis es durch einen Effekt wie den des Zaubers Vollständige Genesung befreit wird. Die Erfolge und Misserfolge müssen nicht aufeinanderfolgen. Notiere einfach beide, bis das Ziel drei von einem hat. |',
				'| 7 | **Violett:** *Misslungener Rettungswurf:* Das Ziel ist blind und führt zu Beginn deines nächsten Zugs einen Weisheitsrettungswurf aus. Bei einem erfolgreichen Rettungswurf endet der Zustand. Misslingt der Wurf, so endet der Zustand, und die Kreatur wird auf eine andere Existenzebene (nach Wahl des SL) teleportiert. |',
				'| 8 | **Besonders:** Das Ziel wird von zwei Strahlen getroffen. Würfle zweimal. Bei einem Ergebnis von 8 würfelst du erneut. |',
			),
		),
	},
	'prismatic-wall': {
		from: 'Regenbogenschichten',
		until: null,
		markdown: lines(
			'**Regenbogenschichten**',
			table(
				'| Reihenfolge | Effekte |',
				'|---|---|',
				'| 1 | **Rot:** *Misslungener Rettungswurf:* 12W6 Feuerschaden. *Erfolgreicher Rettungswurf:* Halb so viel Schaden. *Zusätzliche Effekte:* Nichtmagische Fernkampfangriffe können diese Schicht nicht durchdringen. Die Schicht wird zerstört, wenn sie mindestens 25 Kälteschaden erleidet. |',
				'| 2 | **Orange:** *Misslungener Rettungswurf:* 12W6 Säureschaden. *Erfolgreicher Rettungswurf:* Halb so viel Schaden. *Zusätzliche Effekte:* Magische Fernkampfangriffe können diese Schicht nicht durchdringen. Die Schicht wird durch einen starken Wind (wie solchen durch Windstoß) zerstört. |',
				'| 3 | **Gelb:** *Misslungener Rettungswurf:* 12W6 Blitzschaden. *Erfolgreicher Rettungswurf:* Halb so viel Schaden. *Zusätzliche Effekte:* Die Schicht wird zerstört, wenn sie mindestens 60 Energieschaden erleidet. |',
				'| 4 | **Grün:** *Misslungener Rettungswurf:* 12W6 Giftschaden. *Erfolgreicher Rettungswurf:* Halb so viel Schaden. *Zusätzliche Effekte:* Die Schicht wird durch den Zauber Wände passieren oder einen Zauber des mindestens gleichen Grades zerstört, der auf einer festen Oberfläche ein Portal öffnet. |',
				'| 5 | **Blau:** *Misslungener Rettungswurf:* 12W6 Kälteschaden. *Erfolgreicher Rettungswurf:* Halb so viel Schaden. *Zusätzliche Effekte:* Die Schicht wird zerstört, wenn sie mindestens 25 Feuerschaden erleidet. |',
				'| 6 | **Indigoblau:** *Misslungener Rettungswurf:* Das Ziel ist festgesetzt und führt am Ende jedes seiner Züge einen Konstitutionsrettungswurf aus. Bei drei erfolgreichen Rettungswürfen endet der Zustand. Bei drei misslungenen Rettungswürfen wird das Ziel versteinert, bis es durch einen Effekt wie den des Zaubers Vollständige Genesung befreit wird. Die Erfolge und Misserfolge müssen nicht aufeinanderfolgen. Notiere einfach beide, bis das Ziel drei von einem hat. *Zusätzliche Effekte:* Zauber können diese Schicht nicht durchdringen. Die Schicht wird von hellem Licht des Zaubers Tageslicht zerstört. |',
				'| 7 | **Violett:** *Misslungener Rettungswurf:* Das Ziel ist blind und führt zu Beginn deines nächsten Zugs einen Weisheitsrettungswurf aus. Bei einem erfolgreichen Rettungswurf endet der Zustand. Misslingt der Wurf, so endet der Zustand, und die Kreatur wird auf eine andere Existenzebene (nach Wahl des SL) teleportiert. *Zusätzliche Effekte:* Diese Schicht wird durch den Zauber Magie bannen zerstört. |',
			),
		),
	},
	reincarnate: {
		from: '1W10  Spezies',
		until: 'Die reinkarnierte Kreatur',
		markdown: table(
			'| 1W10 | Spezies |',
			'|---|---|',
			'| 1 | Drachenblütiger |',
			'| 2 | Elf |',
			'| 3 | Erneut würfeln |',
			'| 4 | Gnom |',
			'| 5 | Goliath |',
			'| 6 | Halblingisch |',
			'| 7 | Mensch |',
			'| 8 | Orkisch |',
			'| 9 | Tiefling |',
			'| 10 | Zwerg |',
		),
	},
	scrying: {
		from: 'Dein Wissen über das Ziel ist',
		until: 'Bei einem erfolgreichen Rettungswurf',
		markdown: lines(
			table(
				'| Dein Wissen über das Ziel ist ... | Rettungswurf-Modifikator |',
				'|---|---|',
				'| ... aus zweiter Hand (du hast von dem Ziel gehört) | +5 |',
				'| ... aus erster Hand (du bist dem Ziel begegnet) | +0 |',
				'| ... umfassend (du kennst das Ziel gut) | −5 |',
			),
			table(
				'| Du hast etwas vom Ziel, und zwar ... | Rettungswurf-Modifikator |',
				'|---|---|',
				'| ... ein Abbild oder Porträt | −2 |',
				'| ... ein Kleidungsstück oder anderen Besitz | −4 |',
				'| ... ein Körperteil, eine Haarlocke oder ein Nagelstück | −10 |',
			),
		),
	},
	'summon-dragon': {
		from: 'Drakonischer Geist',
		until: null,
		markdown: lines(
			'**Drakonischer Geist**',
			'*Großer Drache, neutral*',
			'**RK** 14 + Zaubergrad',
			'**TP** 50 + 10 für jeden Zaubergrad ab dem 6.',
			'**Bewegungsrate** 9 m, Fliegen 18 m, Schwimmen 9 m',
			abilities([
				['19', '+4', '+4'],
				['14', '+2', '+2'],
				['17', '+3', '+3'],
				['10', '+0', '+0'],
				['14', '+2', '+2'],
				['14', '+2', '+2'],
			]),
			'**Resistenzen** Blitz, Feuer, Gift, Kälte, Säure',
			'**Immunitäten** Bezaubert, Verängstigt, Vergiftet',
			'**Sinne** Blindsicht 9 m, Dunkelsicht 18 m; Passive Wahrnehmung 12',
			'**Sprachen** Drakonisch, versteht die Sprachen, die du kennst',
			CR,
			'**Merkmale**',
			'***Gemeinsame Resistenzen:*** Wenn du den Geist herbeirufst, wähle eine seiner Resistenzen aus. Du bist gegen die ausgewählte Schadensart resistent, bis der Zauber endet.',
			'**Aktionen**',
			'***Mehrfachangriff:*** Der Geist führt eine Anzahl von Zerfetzen-Angriffen in Höhe der Hälfte des Zaubergrades (abgerundet) aus und setzt seine Odemwaffe ein.',
			'***Zerfetzen:*** *Nahkampfangriffswurf:* Bonus in Höhe deines Zauberangriff-Modifikators, Reichweite 3 m. *Treffer:* 1W6+4 + Zaubergrad Stichschaden.',
			'***Odemwaffe:*** *Geschicklichkeitsrettungswurf:* Der SG entspricht deinem Zauberrettungswurf-SG, alle Kreaturen in einem Kegel von neun Metern. *Misserfolg:* 2W6 Schaden von einer Art, gegen die dieser Geist resistent ist (nach deiner Wahl beim Wirken des Zaubers). *Erfolg:* Halber Schaden.',
		),
	},
	teleport: {
		from: 'Ergebnis der Teleportation',
		until: 'Vertrautheit: Hier',
		markdown: lines(
			'**Ergebnis der Teleportation**',
			table(
				'| Vertrautheit | Missgeschick | Ähnliches Gebiet | Abseits des Zielorts | Am Zielort |',
				'|---|---|---|---|---|',
				'| Dauerhafter Kreis | − | − | − | 1–100 |',
				'| Bezugsgegenstand | − | − | − | 1–100 |',
				'| Sehr vertraut | 1–5 | 6–13 | 14–24 | 25–100 |',
				'| Mehrfach gesehen | 1–33 | 34–43 | 44–53 | 54–100 |',
				'| Einmal gesehen oder Beschreibung erhalten | 1–43 | 44–53 | 54–73 | 74–100 |',
				'| Falscher Zielort | 1–50 | 51–100 | − | − |',
			),
		),
	},
};
