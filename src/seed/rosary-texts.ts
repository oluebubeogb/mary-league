/**
 * Seed rosary texts. English is the traditional text. Igbo, Yoruba and Hausa are DRAFTS:
 * no approved translation was supplied, online sources disagree on spelling and diacritics,
 * so every non-English row is seeded with isDraft=true and its source noted. Admins edit in-app
 * (each edit is a new version) and a fluent speaker or priest should review before recording.
 */
type T = { title: string; text: string; meditation?: string; source?: string };

export const EN: Record<string, T> = {
  sign_of_cross: { title: "Sign of the Cross", text: "In the name of the Father, and of the Son, and of the Holy Spirit. Amen." },
  apostles_creed: { title: "Apostles' Creed", text: "I believe in God, the Father almighty, Creator of heaven and earth, and in Jesus Christ, his only Son, our Lord, who was conceived by the Holy Spirit, born of the Virgin Mary, suffered under Pontius Pilate, was crucified, died and was buried; he descended into hell; on the third day he rose again from the dead; he ascended into heaven, and is seated at the right hand of God the Father almighty; from there he will come to judge the living and the dead.\n\nI believe in the Holy Spirit, the holy catholic Church, the communion of saints, the forgiveness of sins, the resurrection of the body, and life everlasting. Amen." },
  our_father: { title: "Our Father", text: "Our Father, who art in heaven, hallowed be thy name; thy kingdom come; thy will be done on earth as it is in heaven. Give us this day our daily bread; and forgive us our trespasses, as we forgive those who trespass against us; and lead us not into temptation, but deliver us from evil. Amen." },
  hail_mary: { title: "Hail Mary", text: "Hail Mary, full of grace, the Lord is with thee. Blessed art thou amongst women, and blessed is the fruit of thy womb, Jesus. Holy Mary, Mother of God, pray for us sinners, now and at the hour of our death. Amen." },
  glory_be: { title: "Glory Be", text: "Glory be to the Father, and to the Son, and to the Holy Spirit. As it was in the beginning, is now, and ever shall be, world without end. Amen." },
  fatima: { title: "O My Jesus (Fatima Prayer)", text: "O my Jesus, forgive us our sins, save us from the fires of hell; lead all souls to heaven, especially those in most need of thy mercy. Amen." },
  hail_holy_queen: { title: "Hail, Holy Queen", text: "Hail, holy Queen, Mother of mercy, our life, our sweetness and our hope. To thee do we cry, poor banished children of Eve; to thee do we send up our sighs, mourning and weeping in this valley of tears. Turn then, most gracious advocate, thine eyes of mercy toward us; and after this our exile, show unto us the blessed fruit of thy womb, Jesus. O clement, O loving, O sweet Virgin Mary.\n\nPray for us, O holy Mother of God, that we may be made worthy of the promises of Christ." },
  closing_prayer: { title: "Closing Prayer", text: "Let us pray. O God, whose only-begotten Son, by his life, death and resurrection, has purchased for us the rewards of eternal life; grant, we beseech thee, that meditating upon these mysteries of the most holy Rosary of the Blessed Virgin Mary, we may imitate what they contain and obtain what they promise, through the same Christ our Lord. Amen." },

  mystery_joyful_1: { title: "The Annunciation", text: "The first Joyful Mystery: the Annunciation. The angel Gabriel announces to Mary that she will be the Mother of God. (Luke 1:26-38)", meditation: "Fruit of the mystery: humility. Like Mary, let me say yes to God today." },
  mystery_joyful_2: { title: "The Visitation", text: "The second Joyful Mystery: the Visitation. Mary visits her cousin Elizabeth. (Luke 1:39-56)", meditation: "Fruit of the mystery: love of neighbour. Who can I help this week?" },
  mystery_joyful_3: { title: "The Nativity", text: "The third Joyful Mystery: the Nativity. Jesus is born in Bethlehem. (Luke 2:1-20)", meditation: "Fruit of the mystery: poverty of spirit. Make room for Jesus in my heart." },
  mystery_joyful_4: { title: "The Presentation", text: "The fourth Joyful Mystery: the Presentation of Jesus in the Temple. (Luke 2:22-38)", meditation: "Fruit of the mystery: obedience. Offer my day to God." },
  mystery_joyful_5: { title: "The Finding in the Temple", text: "The fifth Joyful Mystery: the Finding of Jesus in the Temple. (Luke 2:41-52)", meditation: "Fruit of the mystery: joy in finding Jesus. Seek him first." },
  mystery_sorrowful_1: { title: "The Agony in the Garden", text: "The first Sorrowful Mystery: the Agony in the Garden. (Matthew 26:36-46)", meditation: "Fruit of the mystery: sorrow for sin. Not my will, but yours be done." },
  mystery_sorrowful_2: { title: "The Scourging at the Pillar", text: "The second Sorrowful Mystery: the Scourging at the Pillar. (John 19:1)", meditation: "Fruit of the mystery: purity. Keep my body and mind pure." },
  mystery_sorrowful_3: { title: "The Crowning with Thorns", text: "The third Sorrowful Mystery: the Crowning with Thorns. (Matthew 27:27-31)", meditation: "Fruit of the mystery: courage. Stand firm when I am mocked for my faith." },
  mystery_sorrowful_4: { title: "The Carrying of the Cross", text: "The fourth Sorrowful Mystery: Jesus carries his Cross. (John 19:17)", meditation: "Fruit of the mystery: patience. Carry my cross with love." },
  mystery_sorrowful_5: { title: "The Crucifixion", text: "The fifth Sorrowful Mystery: the Crucifixion and Death of Jesus. (Luke 23:33-46)", meditation: "Fruit of the mystery: perseverance. Mary stood by the Cross; stay close to Jesus." },
  mystery_glorious_1: { title: "The Resurrection", text: "The first Glorious Mystery: the Resurrection. (Matthew 28:1-10)", meditation: "Fruit of the mystery: faith. Jesus is alive!" },
  mystery_glorious_2: { title: "The Ascension", text: "The second Glorious Mystery: the Ascension of Jesus into heaven. (Acts 1:6-11)", meditation: "Fruit of the mystery: hope. Heaven is my home." },
  mystery_glorious_3: { title: "The Descent of the Holy Spirit", text: "The third Glorious Mystery: the Descent of the Holy Spirit at Pentecost. (Acts 2:1-4)", meditation: "Fruit of the mystery: wisdom and zeal. Come, Holy Spirit." },
  mystery_glorious_4: { title: "The Assumption", text: "The fourth Glorious Mystery: the Assumption of Mary into heaven.", meditation: "Fruit of the mystery: devotion to Mary. Ask our Mother to lead me to her Son." },
  mystery_glorious_5: { title: "The Coronation of Mary", text: "The fifth Glorious Mystery: the Coronation of Mary as Queen of Heaven and Earth. (Revelation 12:1)", meditation: "Fruit of the mystery: trust in Mary's intercession. Queen of Nigeria, pray for us." },
  mystery_luminous_1: { title: "The Baptism of Jesus", text: "The first Luminous Mystery: the Baptism of Jesus in the Jordan. (Matthew 3:13-17)", meditation: "Fruit of the mystery: openness to the Holy Spirit. Live my baptism." },
  mystery_luminous_2: { title: "The Wedding at Cana", text: "The second Luminous Mystery: the Wedding at Cana. (John 2:1-11)", meditation: "Fruit of the mystery: to Jesus through Mary. Do whatever he tells you." },
  mystery_luminous_3: { title: "The Proclamation of the Kingdom", text: "The third Luminous Mystery: the Proclamation of the Kingdom and the call to conversion. (Mark 1:14-15)", meditation: "Fruit of the mystery: conversion. Turn back to God." },
  mystery_luminous_4: { title: "The Transfiguration", text: "The fourth Luminous Mystery: the Transfiguration. (Luke 9:28-36)", meditation: "Fruit of the mystery: desire for holiness. Listen to him." },
  mystery_luminous_5: { title: "The Institution of the Eucharist", text: "The fifth Luminous Mystery: the Institution of the Eucharist. (Luke 22:14-20)", meditation: "Fruit of the mystery: love of the Eucharist. Receive him worthily." },
};

const SRC_DRAFT = "Draft compiled from common Catholic usage in Nigeria; spelling and diacritics need review by a fluent speaker or priest";
const PLACEHOLDER = (lang: string) => `English placeholder: ${lang} translation needed (use the diocesan prayer book)`;

export const IG: Record<string, T> = {
  sign_of_cross: { title: "Akara Obe", text: "N'aha Nna, na nke Ọkpara, na nke Mmụọ Nsọ. Amen.", source: SRC_DRAFT },
  our_father: { title: "Nna Anyị", text: "Nna anyị nọ n'eluigwe, ka aha gị dị nsọ; ka alaeze gị bịa; ka e mee uche gị n'ụwa dịka e si eme ya n'eluigwe. Nye anyị taa nri anyị nke ụbọchị niile; gbaghara anyị mmehie anyị, dịka anyị si agbaghara ndị mmehiere anyị; ekwela ka anyị daba n'ọnwụnwa, kama zọpụta anyị n'ihe ọjọọ. Amen.", source: SRC_DRAFT + "; cf. dominicweb.eu/en/prayers/igbo" },
  hail_mary: { title: "Ekele Maria", text: "Ekele, Maria, i juputara na grasia, Onyenwe anyị nọnyere gị. I nwere ngọzị n'etiti ụmụ nwaanyị niile, ngọzị dịkwara nwa nke afọ gị, Jizọs. Nsọ Maria, Nne Chineke, kpeere anyị ndị mmehie ekpere, ugbu a na mgbe ọnwụ anyị. Amen.", source: SRC_DRAFT + "; cf. dominicweb.eu/en/prayers/igbo" },
  glory_be: { title: "Otuto", text: "Otuto dịrị Nna, na Ọkpara, na Mmụọ Nsọ. Dịka ọ dị na mbụ, ugbu a, na mgbe niile, ruo mgbe ebighị ebi. Amen.", source: SRC_DRAFT },
  fatima: { title: "Jizọs m (Ekpere Fatima)", text: "Jizọs m, gbaghara anyị mmehie anyị, zọpụta anyị n'ọkụ ala mmụọ; duru mkpụrụ obi niile gaa n'eluigwe, karịsịa ndị kachasị mkpa ebere gị. Amen.", source: SRC_DRAFT },
  apostles_creed: { title: "Ekwem", text: "Ekwem na Chineke, Nna nwe ike niile, onye kere eluigwe na ala; ekwekwara m na Jizọs Kraịst, otu Ọkpara ya, Onyenwe anyị, onye a tụụrụ ime ya site n'ike Mmụọ Nsọ, a mụrụ ya site na Nwanyị Na-amaghị Nwoke, Maria; ọ tara ahụhụ n'oge Pọntiọs Paịlet, a kpọgidere ya n'obe, ọ nwụrụ, e liri ya; ọ gbadara n'ala mmụọ; n'ụbọchị nke atọ, o si n'ọnwụ bilie; ọ rịgoro n'eluigwe, ọ nọ ọdụ n'aka nri Chineke Nna nwe ike niile; o si n'ebe ahụ ga-abịa ikpe ndị dị ndụ na ndị nwụrụ anwụ ikpe.\n\nEkwere m na Mmụọ Nsọ, na Nzukọ Nsọ Katọlik, na mmekọ nke ndị nsọ, na mgbaghara mmehie, na mbilite n'ọnwụ nke anụ ahụ, na ndụ ebighị ebi. Amen.", source: SRC_DRAFT + "; cf. dominicweb.eu/en/prayers/igbo (dialect version)" },
  hail_holy_queen: { title: "Ekele, Nne Eze", text: "Ekele, Nne Eze, Nne ebere, ndụ anyị, ụtọ anyị na olileanya anyị, ekele. Anyị na-akpọku gị, anyị bụ ụmụ Iv a chụpụrụ achụpụ; anyị na-asụ ude, na-eti mkpu, na-ebe akwa na ndagwurugwu anya mmiri a. Ya mere, Onye na-arịọrọ anyị arịrịọ, chee anya ebere gị n'ebe anyị nọ; mgbe ọbịbịa anyị n'ụwa a gasịrị, gosi anyị Jizọs, mkpụrụ ngọzị nke afọ gị. Ebere, ịhụnanya, ụtọ, Nwanyị Ngọzi Maria.\n\nKpeere anyị ekpere, Nne nsọ nke Chineke, ka anyị wee kwesị inweta nkwa Kraịst.", source: SRC_DRAFT },
  closing_prayer: { title: "Ekpere Ikpeazụ", text: "Ka anyị kpee ekpere. Chineke, onye Ọkpara gị naanị, site na ndụ ya, ọnwụ ya na mbilite n'ọnwụ ya, zụtaara anyị ụgwọ ọrụ ndụ ebighị ebi; anyị na-arịọ gị, mee ka anyị, site n'ịtụgharị uche n'ihe omimi ndị a nke Rosarị Nsọ nke Nwanyị Ngọzi Maria, ṅomie ihe ha nwere ma nweta ihe ha kwere ná nkwa; site n'aka otu Kraịst ahụ, Onyenwe anyị. Amen.", source: SRC_DRAFT },
};

export const YO: Record<string, T> = {
  sign_of_cross: { title: "Àmì Àgbélébùú", text: "Ní orúkọ Baba, àti ti Ọmọ, àti ti Ẹ̀mí Mímọ́. Àmín.", source: SRC_DRAFT },
  our_father: { title: "Baba Wa", text: "Baba wa tí ń bẹ ní ọ̀run, ọ̀wọ̀ ni fún orúkọ Rẹ; ìjọba Rẹ dé; ìfẹ́ Tìrẹ ni kí a ṣe ní ayé bí wọ́n ti ń ṣe ní ọ̀run. Fún wa ní oúnjẹ òòjọ́ wa lónìí; dárí ẹ̀ṣẹ̀ wa jì wá, bí àwa ti ń dáríjì àwọn tí ó ṣẹ̀ wá. Má fà wá sínú ìdẹwò, ṣùgbọ́n gbà wá lọ́wọ́ ibi. Àmín.", source: SRC_DRAFT },
  hail_mary: { title: "Yìn Màríà", text: "Yìn Màríà, o kún fún oore-ọ̀fẹ́, Olúwa wà pẹ̀lú Rẹ; alábùkún ni ìwọ nínú àwọn obìnrin, alábùkún sì ni ọmọ inú Rẹ, Jésù. Màríà Mímọ́, Ìyá Ọlọ́run, gbàdúrà fún àwa ẹlẹ́ṣẹ̀, nísisìyí àti ní wákàtí ikú wa. Àmín.", source: SRC_DRAFT + "; cf. benziger.lima-city.de Ave Maria (Yoruba)" },
  glory_be: { title: "Ògo Ni Fún Baba", text: "Ògo ni fún Baba, àti fún Ọmọ, àti fún Ẹ̀mí Mímọ́. Bí ó ti wà ní àtètèkọ́ṣe, bẹ́ẹ̀ ni ó wà nísisìyí, bẹ́ẹ̀ ni yóò sì wà títí ayé àìnípẹ̀kun. Àmín.", source: SRC_DRAFT },
  fatima: { title: "Jésù Mi (Àdúrà Fátímà)", text: "Jésù mi, dárí ẹ̀ṣẹ̀ wa jì wá, gbà wá lọ́wọ́ iná ọ̀run àpáàdì; mú gbogbo ọkàn lọ sí ọ̀run, pàápàá jùlọ àwọn tí ó nílò àánú Rẹ jùlọ. Àmín.", source: SRC_DRAFT },
};

export const HA: Record<string, T> = {
  sign_of_cross: { title: "Alamar Gicciye", text: "Da sunan Uba, da na Ɗa, da na Ruhu Mai Tsarki. Amin.", source: SRC_DRAFT },
  our_father: { title: "Ubanmu", text: "Ubanmu wanda ke cikin sama, a tsarkake sunanka, mulkinka ya zo, a aikata nufinka a duniya kamar yadda ake yinsa a sama. Ka ba mu yau abincinmu na yau da kullum, ka gafarta mana laifofinmu, kamar yadda mu ma muke gafarta wa waɗanda suka yi mana laifi. Kada ka kai mu cikin jaraba, amma ka cece mu daga mugunta. Amin.", source: SRC_DRAFT },
  hail_mary: { title: "Gaisuwa Maryamu", text: "Gaisuwa gare ki Maryamu, cike da alheri, Ubangiji yana tare da ke. Mai albarka ce ke cikin mata, mai albarka ne kuma ɗan cikinki, Yesu. Maryamu Mai Tsarki, Uwar Allah, ki yi mana addu'a, mu masu zunubi, yanzu da kuma a lokacin mutuwarmu. Amin.", source: SRC_DRAFT + "; cf. praylingo.com Hail Mary in Hausa" },
  glory_be: { title: "Ɗaukaka", text: "Ɗaukaka ga Uba, da Ɗa, da Ruhu Mai Tsarki. Kamar yadda yake tun farko, haka yake yanzu, haka kuma zai kasance har abada abadin. Amin.", source: SRC_DRAFT },
  fatima: { title: "Ya Yesu (Addu'ar Fatima)", text: "Ya Yesu, ka gafarta mana zunubanmu, ka cece mu daga wutar jahannama; ka kai dukan rayuka zuwa sama, musamman waɗanda suka fi bukatar jinƙanka. Amin.", source: SRC_DRAFT },
};

export function seedRows() {
  const rows: { language: string; prayerKey: string; title: string; text: string; meditation: string | null; source: string; isDraft: boolean }[] = [];
  for (const [k, v] of Object.entries(EN)) rows.push({ language: "en", prayerKey: k, title: v.title, text: v.text, meditation: v.meditation ?? null, source: "Traditional English text (common Catholic usage)", isDraft: false });
  for (const [lang, name, table] of [["ig", "Igbo", IG], ["yo", "Yoruba", YO], ["ha", "Hausa", HA]] as const) {
    for (const [k, en] of Object.entries(EN)) {
      const t = table[k];
      rows.push(t
        ? { language: lang, prayerKey: k, title: t.title, text: t.text, meditation: en.meditation ?? null, source: t.source ?? SRC_DRAFT, isDraft: true }
        : { language: lang, prayerKey: k, title: en.title, text: en.text, meditation: en.meditation ?? null, source: PLACEHOLDER(name), isDraft: true });
    }
  }
  return rows;
}
