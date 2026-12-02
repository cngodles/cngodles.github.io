// Date maths for Dates. No page code here, so it can be
// tested on its own.
//
// An entry's start is stored as local wall-clock time ("YYYY-MM-DDTHH:MM:SS")
// in an IANA time zone, so birthdays and anniversaries land at the same
// local time every year, whatever daylight saving is doing.

var agetime = {
  WEEK: 7 * 86400000,
  DAY: 86400000,
  formatters: {},

  // Sidereal orbital periods in Julian years (365.25 days).
  planets: [
    { name: "Mercury", period: 0.2408467 },
    { name: "Venus", period: 0.61519726 },
    { name: "Mars", period: 1.8808158 },
    { name: "Jupiter", period: 11.862615 },
    { name: "Saturn", period: 29.447498 },
    { name: "Uranus", period: 84.016846 },
    { name: "Neptune", period: 164.79132 }
  ],

  // ---- Time zones ----

  // Calendar fields of a UTC timestamp as seen in a time zone.
  parts: function (ms, tz) {
    if (!this.formatters[tz]) {
      this.formatters[tz] = new Intl.DateTimeFormat("en-US", {
        timeZone: tz, hourCycle: "h23",
        year: "numeric", month: "numeric", day: "numeric",
        hour: "numeric", minute: "numeric", second: "numeric"
      });
    }
    var p = {};
    this.formatters[tz].formatToParts(new Date(ms)).forEach(function (part) {
      if (part.type !== "literal") p[part.type] = Number(part.value);
    });
    return p;
  },

  // Offset of a time zone from UTC at a given instant, in ms.
  offset: function (ms, tz) {
    var p = this.parts(ms, tz);
    var asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return asUtc - Math.floor(ms / 1000) * 1000;
  },

  // UTC timestamp of a local wall-clock time in a time zone.
  toUtc: function (p, tz) {
    var guess = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    var ms = guess - this.offset(guess, tz);
    return guess - this.offset(ms, tz);
  },

  isValidZone: function (tz) {
    if (typeof tz !== "string" || !tz) return false;
    try {
      this.parts(0, tz);
      return true;
    } catch (e) {
      return false;
    }
  },

  todayIn: function (tz) {
    var p = this.parts(Date.now(), tz);
    return p.year + "-" + this.pad(p.month) + "-" + this.pad(p.day);
  },

  pad: function (n) {
    return (n < 10 ? "0" : "") + n;
  },

  daysInMonth: function (year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  },

  // ---- Entries ----

  local: function (entry) {
    var b = entry.born.split(/[-T:]/).map(Number);
    return { year: b[0], month: b[1], day: b[2], hour: b[3], minute: b[4], second: b[5] };
  },

  start: function (entry) {
    return this.toUtc(this.local(entry), entry.timeZone);
  },

  // The instant `months` calendar months after the start, at the same local
  // time. A day that doesn't exist that month (e.g. Feb 29, Jan 31) falls on
  // the month's last day.
  monthsAfter: function (entry, months) {
    var b = this.local(entry);
    var total = b.month - 1 + months;
    var year = b.year + Math.floor(total / 12);
    var month = total - Math.floor(total / 12) * 12 + 1;
    return this.toUtc({
      year: year, month: month,
      day: Math.min(b.day, this.daysInMonth(year, month)),
      hour: b.hour, minute: b.minute, second: b.second
    }, entry.timeZone);
  },

  // Whole years plus the fraction of the way from the last birthday (or
  // anniversary) to the next one.
  years: function (entry, now) {
    var whole = this.parts(now, entry.timeZone).year - this.local(entry).year;
    if (this.monthsAfter(entry, 12 * whole) > now) whole--;
    var last = this.monthsAfter(entry, 12 * whole);
    var next = this.monthsAfter(entry, 12 * (whole + 1));
    return { whole: whole, last: last, next: next, value: whole + (now - last) / (next - last) };
  },

  // Calendar difference between two sets of wall-clock fields.
  diff: function (a, b) {
    var r = {
      years: b.year - a.year, months: b.month - a.month, days: b.day - a.day,
      hours: b.hour - a.hour, minutes: b.minute - a.minute, seconds: b.second - a.second
    };
    if (r.seconds < 0) { r.seconds += 60; r.minutes--; }
    if (r.minutes < 0) { r.minutes += 60; r.hours--; }
    if (r.hours < 0) { r.hours += 24; r.days--; }
    var y = b.year, m = b.month;
    while (r.days < 0) {
      m--;
      if (m < 1) { m = 12; y--; }
      r.days += this.daysInMonth(y, m);
      r.months--;
    }
    while (r.months < 0) { r.months += 12; r.years--; }
    return r;
  },

  // "43 years, 6 months, 23 days, ..." from the start until `target`,
  // counted on the calendar in the entry's time zone. Whole months are
  // counted the same way as monthsAfter, so Jan 31 + 1 month is Feb 28/29.
  breakdown: function (entry, target) {
    var b = this.local(entry);
    var t = this.parts(target, entry.timeZone);
    var months = (t.year - b.year) * 12 + (t.month - b.month);
    if (this.monthsAfter(entry, months) > target) months--;
    var r = this.diff(this.parts(this.monthsAfter(entry, months), entry.timeZone), t);
    r.years = Math.floor(months / 12);
    r.months = months % 12;
    return r;
  },

  // ---- Milestones ----

  // Round numbers (one significant digit) of each unit, from the smallest
  // that's worth celebrating.
  milestoneUnits: [
    { unit: "seconds", ms: 1000, from: 1e8 },
    { unit: "minutes", ms: 60000, from: 1e6 },
    { unit: "hours", ms: 3600000, from: 1e4 },
    { unit: "days", ms: 86400000, from: 1e3 },
    { unit: "weeks", ms: 7 * 86400000, from: 1e2 },
    { unit: "months", months: true, from: 1e2 }
  ],

  // Every milestone up to `until`, soonest first.
  allMilestones: function (entry, until) {
    var start = this.start(entry);
    var all = [];
    var self = this;
    this.milestoneUnits.forEach(function (u) {
      for (var power = u.from; ; power *= 10) {
        for (var n = 1; n <= 9; n++) {
          var count = n * power;
          var time = u.months ? self.monthsAfter(entry, count) : start + count * u.ms;
          if (time > until) return;
          all.push({ count: count, unit: u.unit, time: time });
        }
      }
    });
    return all.sort(function (a, b) { return a.time - b.time; });
  },

  // The most recent milestone and the next three.
  milestones: function (entry, now) {
    var all = this.allMilestones(entry, now + 150 * 365.25 * this.DAY);
    var past = all.filter(function (m) { return m.time <= now; });
    return {
      recent: past.length ? past[past.length - 1] : null,
      upcoming: all.filter(function (m) { return m.time > now; }).slice(0, 3)
    };
  },

  // Whether `now` falls on the local calendar day of the last birthday or
  // anniversary (not counting the start date itself).
  isAnniversaryToday: function (entry, now) {
    var y = this.years(entry, now);
    if (y.whole < 1) return false;
    var a = this.parts(now, entry.timeZone), b = this.parts(y.last, entry.timeZone);
    return a.year === b.year && a.month === b.month && a.day === b.day;
  },

  // Start of the next local day in a time zone.
  nextMidnight: function (now, tz) {
    var p = this.parts(now, tz);
    return this.toUtc({ year: p.year, month: p.month, day: p.day + 1, hour: 0, minute: 0, second: 0 }, tz);
  },

  // ---- Comparing two people ----

  // `older` and `younger` are entries. Returns the instants when the older
  // one is exactly `times` times the younger one's age.
  timesAsOld: function (older, younger, times) {
    var o = this.start(older), y = this.start(younger);
    return y + (y - o) / (times - 1);
  }
};
