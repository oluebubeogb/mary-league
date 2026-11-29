# Credits and licences for bundled content

The same information is shown to visitors at `/credits`. Photo credits for the demo seed are in `public/seed/CREDITS.md`.

## Bible text: Douay-Rheims (Challoner revision, 1899 American edition)
- **Text:** eBible.org, `engDRA` (USFM). **Public domain.** The eBible copyright page is kept at `data/bible/source/engDRA-copr.htm`.
- **Versification:** the Vulgate mapping (`vul.vrs`) and the original-language mapping (`org.vrs`) from [ubsicap/versification_json](https://github.com/ubsicap/versification_json), **MIT licence**, © 2019 UBS ICAP (`data/bible/source/versification-LICENSE.txt`). Used to convert Douay/Vulgate verse numbers to modern Catholic (NABRE) numbering.
- **Alignment aid:** Brenton's English Septuagint (eBible.org `eng-Brenton`), **public domain**, used only to align Sirach and Tobit. None of its text is shown.
- Build: `npm run bible:build -- <engDRA_usfm.zip> <brenton.zip>` writes `data/bible/dra.json.gz` (73 books, 35,442 verses).

## Mass readings (lectionary citations)
- **[ambo](https://ambo.today) liturgical calendars** (`data/lectionary/source/united-states-2026.json`, `-2027.json`), **MIT licence** (`AMBO-LICENSE`). They carry the lectionary *citations* published by the USCCB for each day; no reading text. See `PROVENANCE.md`.
- **[Liturgical Calendar API](https://github.com/Liturgical-Calendar/LiturgicalCalendarAPI)** lectionary files (`data/lectionary/source/litcal/`), **Apache License 2.0** (`litcal/LICENSE`). Used to fill citations by celebration for other years.
- The text shown for each reading is the Douay-Rheims above, **not** the lectionary translation used at Mass in Nigeria. Psalm responses and Gospel acclamations use the Douay-Rheims of the customary verses (or, when that verse is not known, a verse of the same psalm or gospel); they are not the official lectionary wording.

## USCCB
- Only a small optional **"Compare with USCCB"** link to `bible.usccb.org/bible/readings/MMDDYY.cfm`. No USCCB text (NABRE) is copied, stored or displayed.

## Liturgical calendar
- Calculated by this project (`src/lib/liturgy/calendar.ts`) from the General Norms for the Liturgical Year and the Calendar, with Nigerian transfers (Epiphany, Ascension, Corpus Christi on Sundays) and Nigerian propers (Bl. Cyprian Michael Iwene Tansi, 20 January). Checked against the ambo calendars in `tests/round8.test.ts`.

## A licensed lectionary later
The schema is translation-aware (`bible_translations`, `bible_verses.translation`) and `lectionary_texts` can hold licensed reading HTML per day and reading; when present it replaces the Douay-Rheims text automatically. Load a licensed translation only with written permission from its rights holder (for Nigeria, the CBCN / the publisher of the lectionary in use).
