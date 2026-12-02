// Facts about a date for Dates: birth facts, the moon, fun numbers and
// anniversary gifts. No page code here.

var agefacts = {
  // ---- Born on ----

  // [month, day, sign]: the sign for dates before (month, day).
  signs: [
    [1, 20, "Capricorn ♑"], [2, 19, "Aquarius ♒"], [3, 21, "Pisces ♓"], [4, 20, "Aries ♈"],
    [5, 21, "Taurus ♉"], [6, 21, "Gemini ♊"], [7, 23, "Cancer ♋"], [8, 23, "Leo ♌"],
    [9, 23, "Virgo ♍"], [10, 23, "Libra ♎"], [11, 22, "Scorpio ♏"], [12, 22, "Sagittarius ♐"]
  ],

  starSign: function (month, day) {
    for (var i = 0; i < this.signs.length; i++) {
      var s = this.signs[i];
      if (month < s[0] || (month === s[0] && day < s[1])) return s[2];
    }
    return "Capricorn ♑";
  },

  animals: {
    zi: "Rat 🐀", chou: "Ox 🐂", yin: "Tiger 🐅", mao: "Rabbit 🐇", chen: "Dragon 🐉", si: "Snake 🐍",
    wu: "Horse 🐎", wei: "Goat 🐐", shen: "Monkey 🐒", you: "Rooster 🐓", xu: "Dog 🐕", hai: "Pig 🐖"
  },

  // Uses the browser's Chinese calendar, so the year changes at the real
  // Lunar New Year rather than on January 1.
  chineseZodiac: function (local) {
    try {
      if (!this.chineseFormat) {
        this.chineseFormat = new Intl.DateTimeFormat("en-u-ca-chinese", { year: "numeric", timeZone: "UTC" });
      }
      var parts = this.chineseFormat.formatToParts(new Date(Date.UTC(local.year, local.month - 1, local.day, 12)));
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].type === "yearName") return this.animals[parts[i].value.split("-")[1]] || null;
      }
    } catch (e) {}
    return null;
  },

  birthstones: ["Garnet", "Amethyst", "Aquamarine", "Diamond", "Emerald", "Pearl",
    "Ruby", "Peridot", "Sapphire", "Opal", "Topaz", "Turquoise"],

  generation: function (year) {
    if (year < 1928) return "Greatest Generation";
    if (year <= 1945) return "Silent Generation";
    if (year <= 1964) return "Baby Boomer";
    if (year <= 1980) return "Gen X";
    if (year <= 1996) return "Millennial";
    if (year <= 2012) return "Gen Z";
    if (year <= 2024) return "Gen Alpha";
    return "Gen Beta";
  },

  weekday: function (local) {
    if (!this.weekdayFormat) {
      this.weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: "long", timeZone: "UTC" });
    }
    return this.weekdayFormat.format(new Date(Date.UTC(local.year, local.month - 1, local.day, 12)));
  },

  // ---- Moon ----

  // Mean lunar cycle from a known new moon (6 Jan 2000, 18:14 UTC).
  // Good to within about a day.
  SYNODIC: 29.530588853 * 86400000,
  NEW_MOON: Date.UTC(2000, 0, 6, 18, 14),
  phases: ["New moon 🌑", "Waxing crescent 🌒", "First quarter 🌓", "Waxing gibbous 🌔",
    "Full moon 🌕", "Waning gibbous 🌖", "Last quarter 🌗", "Waning crescent 🌘"],

  moonPhase: function (ms) {
    var age = ((ms - this.NEW_MOON) / this.SYNODIC) % 1;
    if (age < 0) age += 1;
    return this.phases[Math.floor(age * 8 + 0.5) % 8];
  },

  fullMoonsBetween: function (from, to) {
    var full = this.NEW_MOON + this.SYNODIC / 2;
    return Math.floor((to - full) / this.SYNODIC) - Math.floor((from - full) / this.SYNODIC);
  },

  // ---- Fun numbers ----

  AU_KM: 149597870.7,
  SIDEREAL_YEAR: 365.256363 * 86400000,
  SIDEREAL_DAY: 86164.0905 * 1000,
  GALAXY_KM_PER_S: 230,

  kmAroundSun: function (ms) {
    return ms / this.SIDEREAL_YEAR * 2 * Math.PI * this.AU_KM;
  },

  kmThroughGalaxy: function (ms) {
    return ms / 1000 * this.GALAXY_KM_PER_S;
  },

  earthSpins: function (ms) {
    return ms / this.SIDEREAL_DAY;
  },

  // ---- Anniversary gifts (traditional, US) ----

  gifts: {
    1: "Paper", 2: "Cotton", 3: "Leather", 4: "Fruit & flowers", 5: "Wood", 6: "Iron", 7: "Wool",
    8: "Bronze", 9: "Pottery", 10: "Tin", 11: "Steel", 12: "Silk", 13: "Lace", 14: "Ivory",
    15: "Crystal", 16: "Silver hollowware", 17: "Furniture", 18: "Porcelain", 19: "Bronze", 20: "China",
    25: "Silver", 30: "Pearl", 35: "Coral", 40: "Ruby", 45: "Sapphire", 50: "Gold", 55: "Emerald", 60: "Diamond"
  }
};
