export const metadata = { title: "Credits" };

/** Sources of the Bible text, the lectionary citations and the calendar data (also in CREDITS.md). */
export default function Credits() {
  return (
    <div className="container-page prose-mlg max-w-3xl py-10">
      <h1 className="section-title">Credits</h1>
      <h2>Bible text</h2>
      <p><strong>Douay-Rheims Bible</strong>, Challoner revision (1899 American edition). Public domain. Text from <a href="https://ebible.org/details.php?id=engDRA" rel="noopener" target="_blank">eBible.org (engDRA)</a>. Verse numbers were converted to modern Catholic numbering using the Vulgate versification mapping from <a href="https://github.com/ubsicap/versification_json" rel="noopener" target="_blank">ubsicap/versification_json</a> (MIT licence, © 2019 UBS ICAP); Sirach and Tobit were aligned against <a href="https://ebible.org/details.php?id=eng-Brenton" rel="noopener" target="_blank">Brenton’s English Septuagint</a> (public domain).</p>
      <h2>Mass readings (lectionary)</h2>
      <p>Reading <em>citations</em> come from the <a href="https://github.com/igorlaguiar/ambo-liturgical-calendars" rel="noopener" target="_blank">ambo liturgical calendars</a> (MIT licence), whose citations follow the daily readings published by the USCCB, and from the <a href="https://github.com/Liturgical-Calendar/LiturgicalCalendarAPI" rel="noopener" target="_blank">Liturgical Calendar API</a> lectionary files (Apache License 2.0). The text shown is the Douay-Rheims above, not the lectionary translation used at Mass in Nigeria; psalm responses and acclamations are not included.</p>
      <p>The small “Compare with USCCB” link opens the <a href="https://bible.usccb.org/" rel="noopener nofollow" target="_blank">USCCB daily readings</a> for the same date. No USCCB text is copied.</p>
      <h2>Liturgical calendar</h2>
      <p>Calculated by this site from the General Norms for the Liturgical Year and the Calendar, with the Epiphany, the Ascension and Corpus Christi on Sundays as in Nigeria, and checked against the ambo calendars.</p>
    </div>
  );
}
