// Page code for Dates. Date maths lives in time.js.

var app = {
  storageKey: "whatsmyage.people",

  // What a date can be. "person" kinds take part in comparisons and the
  // life-in-weeks grid.
  kinds: {
    birthday: {
      label: "Birthday", badge: "", person: true,
      nameLabel: "Name", namePlaceholder: "", dateLabel: "Birth date", timeLabel: "Birth time",
      zoneLabel: "Time zone of birth", unit: "years old",
      next: function (n) { return "Turns " + n; }, today: "Birthday today! 🎉"
    },
    pet: {
      label: "Pet's birthday", badge: "Pet",
      nameLabel: "Pet's name", namePlaceholder: "", dateLabel: "Birth date", timeLabel: "Birth time",
      zoneLabel: "Time zone of birth", unit: "years old",
      next: function (n) { return "Turns " + n; }, today: "Birthday today! 🐾"
    },
    anniversary: {
      label: "Anniversary", badge: "Anniversary",
      nameLabel: "What's the anniversary?", namePlaceholder: "e.g. Our wedding", dateLabel: "Date",
      timeLabel: "Time", zoneLabel: "Time zone", unit: "years",
      next: function (n) { return app.ordinal(n) + " anniversary"; }, today: "Anniversary today! 💍"
    },
    work: {
      label: "Work anniversary", badge: "Work",
      nameLabel: "Job or company", namePlaceholder: "e.g. Started at Acme", dateLabel: "Start date",
      timeLabel: "Time", zoneLabel: "Time zone", unit: "years",
      next: function (n) { return app.ordinal(n) + " work anniversary"; }, today: "Work anniversary today! 🎉"
    },
    sobriety: {
      label: "Sobriety", badge: "Sober",
      nameLabel: "Name", namePlaceholder: "", dateLabel: "Sober since", timeLabel: "Time",
      zoneLabel: "Time zone", unit: "years sober",
      next: function (n) { return n + (n === 1 ? " year" : " years") + " sober"; }, today: "Sober anniversary today! 🎉"
    },
    other: {
      label: "Other", badge: "",
      nameLabel: "What happened?", namePlaceholder: "e.g. Moved to Boston", dateLabel: "Date",
      timeLabel: "Time", zoneLabel: "Time zone", unit: "years",
      next: function (n) { return n + (n === 1 ? " year" : " years"); }, today: "Anniversary today! 🎉"
    }
  },

  entries: [],
  expanded: {},
  editingId: null,
  compare: { a: null, b: null },
  updaters: [],
  drawers: [],
  refreshAt: Infinity,
  celebrations: [],

  init: function () {
    this.entries = this.load();
    this.setUpForm();
    this.setUpCalendar();
    this.render();
    this.celebrateToday();
    setInterval(function () { app.tick(); }, 1000);

    var resizeTimer;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        app.drawers.forEach(function (draw) { draw(); });
      }, 150);
    });

    // Ask the browser not to clear our storage when space runs low.
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(function () {});
    }
  },

  // ---- Storage ----

  load: function () {
    try {
      var data = JSON.parse(localStorage.getItem(this.storageKey));
      if (!Array.isArray(data)) return [];
      return data.filter(function (e) {
        return e && typeof e.id === "string" && typeof e.name === "string" &&
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(e.born) &&
          agetime.isValidZone(e.timeZone);
      }).map(function (e) {
        // Entries saved before kinds existed are birthdays.
        if (!app.kinds[e.kind]) e.kind = "birthday";
        return e;
      });
    } catch (e) {
      return [];
    }
  },

  save: function () {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.entries));
      return true;
    } catch (e) {
      alert("Couldn't save. Your browser may be blocking storage (for example in a private window).");
      return false;
    }
  },

  people: function () {
    return this.entries.filter(function (e) { return app.kinds[e.kind].person; });
  },

  // ---- Add dialog ----

  setUpForm: function () {
    var form = document.getElementById("add-person");
    var dialog = document.getElementById("add-dialog");
    var select = form.elements.timeZone;
    var kindSelect = form.elements.kind;
    var local = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

    Object.keys(this.kinds).forEach(function (key) {
      var option = document.createElement("option");
      option.value = key;
      option.textContent = app.kinds[key].label;
      kindSelect.appendChild(option);
    });

    var zones = typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone") : [local];
    if (zones.indexOf(local) === -1) zones = [local].concat(zones);
    zones.forEach(function (zone) {
      var option = document.createElement("option");
      option.value = zone;
      option.textContent = zone.replace(/_/g, " ");
      select.appendChild(option);
    });

    var applyKind = function () {
      var k = app.kinds[kindSelect.value];
      document.getElementById("name-label").textContent = k.nameLabel;
      document.getElementById("date-label").textContent = k.dateLabel;
      document.getElementById("time-label").textContent = k.timeLabel;
      document.getElementById("zone-label").textContent = k.zoneLabel;
      form.elements.name.placeholder = k.namePlaceholder;
    };
    kindSelect.addEventListener("change", applyKind);

    // Opens the dialog empty to add, or filled in to edit `entry`.
    this.openDialog = function (entry) {
      form.reset();
      app.editingId = entry ? entry.id : null;
      kindSelect.value = entry ? entry.kind : "birthday";
      form.elements.name.value = entry ? entry.name : "";
      form.elements.date.value = entry ? entry.born.slice(0, 10) : "";
      form.elements.time.value = entry ? entry.born.slice(11, 16) : "";
      select.value = entry ? entry.timeZone : local;
      form.elements.date.max = agetime.todayIn(select.value);
      document.getElementById("add-title").textContent = entry ? "Edit " + entry.name : "Add a date";
      document.getElementById("save-entry").textContent = entry ? "Save" : "Add";
      document.getElementById("delete-entry").hidden = !entry;
      applyKind();
      app.showError("");
      dialog.showModal();
    };

    document.getElementById("open-add").addEventListener("click", function () {
      app.openDialog(null);
    });
    document.getElementById("cancel-add").addEventListener("click", function () {
      dialog.close();
    });
    document.getElementById("delete-entry").addEventListener("click", function () {
      var entry = app.entryById(app.editingId);
      if (entry && confirm("Delete " + entry.name + "? This can't be undone.")) {
        app.remove(entry.id);
        dialog.close();
      }
    });
    // Clicking the dimmed area outside the dialog closes it.
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) dialog.close();
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      app.saveFromForm(form);
    });
  },

  saveFromForm: function (form) {
    var name = form.elements.name.value.trim();
    var kind = form.elements.kind.value;
    var date = form.elements.date.value;
    var time = form.elements.time.value || "00:00";
    var timeZone = form.elements.timeZone.value;
    this.showError("");

    if (!this.kinds[kind]) return this.showError("Choose what this date is.");
    if (!name) return this.showError("Enter a name.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return this.showError("Enter a valid date.");
    if (!agetime.isValidZone(timeZone)) return this.showError("Choose a time zone.");

    var entry = {
      id: this.editingId || Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      kind: kind,
      name: name,
      born: date + "T" + time.slice(0, 5) + ":00",
      timeZone: timeZone
    };
    if (agetime.start(entry) > Date.now()) {
      return this.showError("That date is in the future.");
    }

    var before = this.entries;
    var editing = this.editingId;
    this.entries = editing
      ? this.entries.map(function (e) { return e.id === editing ? entry : e; })
      : this.entries.concat([entry]);
    if (!this.save()) {
      this.entries = before;
      return;
    }
    document.getElementById("add-dialog").close();
    this.render();
  },

  remove: function (id) {
    var before = this.entries;
    this.entries = this.entries.filter(function (e) { return e.id !== id; });
    if (!this.save()) {
      this.entries = before;
      return;
    }
    delete this.expanded[id];
    this.render();
  },

  showError: function (message) {
    document.getElementById("form-error").textContent = message;
  },

  // ---- Rendering ----
  //
  // render() rebuilds everything when entries change. Text that changes
  // every second is updated by small "updater" functions from tick().

  render: function () {
    this.updaters = [];
    this.drawers = [];
    this.refreshAt = Infinity;
    this.celebrations = [];
    document.getElementById("empty").hidden = this.entries.length > 0;
    this.renderList();
    this.renderUpcoming();
    this.renderTogether();
    this.renderTimeline();
    this.tick();
  },

  tick: function () {
    var now = Date.now();
    // Something just passed: celebrate if it was a birthday or milestone,
    // then rebuild so the lists move on.
    if (now >= this.refreshAt) {
      var due = this.celebrations.filter(function (c) { return c.time <= now; });
      if (due.length) this.celebrate(due.map(function (c) { return c.message; }).join("\n"));
      return this.render();
    }
    this.updaters.forEach(function (update) { update(now); });
  },

  // ---- Celebrations ----

  // Celebrate `message` if the page is open when `time` arrives.
  celebrateAt: function (time, message) {
    this.celebrations.push({ time: time, message: message });
    this.refreshAt = Math.min(this.refreshAt, time);
  },

  anniversaryMessage: function (entry, n) {
    return entry.name + " · " + this.kinds[entry.kind].next(n) + " today! 🎉";
  },

  // On load: celebrate anything whose day is today, once per entry per day.
  celebrateToday: function () {
    var now = Date.now();
    var seen = {};
    try { seen = JSON.parse(localStorage.getItem("dates.celebrated")) || {}; } catch (e) {}
    var messages = [];
    this.entries.forEach(function (entry) {
      if (!agetime.isAnniversaryToday(entry, now)) return;
      var today = agetime.todayIn(entry.timeZone);
      if (seen[entry.id] === today) return;
      seen[entry.id] = today;
      messages.push(app.anniversaryMessage(entry, agetime.years(entry, now).whole));
    });
    if (!messages.length) return;
    try { localStorage.setItem("dates.celebrated", JSON.stringify(seen)); } catch (e) {}
    this.celebrate(messages.join("\n"));
  },

  // A message pop-up, plus confetti unless the viewer prefers less motion.
  celebrate: function (message) {
    var old = document.querySelector(".toast");
    if (old) old.remove();
    var toast = this.el("div", "toast", message);
    toast.setAttribute("role", "status");
    toast.addEventListener("click", function () { toast.remove(); });
    document.body.appendChild(toast);
    setTimeout(function () { toast.remove(); }, 5000);

    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var canvas = document.getElementById("confetti");
    if (reduce || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var dpr = window.devicePixelRatio || 1;
    var w = window.innerWidth, h = window.innerHeight;
    canvas.hidden = false;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var colours = ["#8ac6c3", "#3f8f8a", "#e07a5f", "#f2cc8f", "#c0587e", "#5b7fc7"];
    var bits = [];
    for (var i = 0; i < 160; i++) {
      bits.push({
        x: w / 2 + (Math.random() - 0.5) * 120, y: h * 0.35,
        vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4,
        size: 5 + Math.random() * 6, spin: Math.random() * Math.PI, vs: (Math.random() - 0.5) * 0.4,
        colour: colours[i % colours.length]
      });
    }
    var started = performance.now();
    var frame = function (t) {
      var elapsed = t - started;
      ctx.clearRect(0, 0, w, h);
      bits.forEach(function (b) {
        b.vy += 0.35;
        b.vx *= 0.99;
        b.x += b.vx;
        b.y += b.vy;
        b.spin += b.vs;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.spin);
        ctx.globalAlpha = Math.max(0, 1 - elapsed / 3000);
        ctx.fillStyle = b.colour;
        ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
        ctx.restore();
      });
      if (elapsed < 3000) requestAnimationFrame(frame);
      else canvas.hidden = true;
    };
    requestAnimationFrame(frame);
  },

  live: function (update) {
    this.updaters.push(update);
  },

  el: function (tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  },

  renderList: function () {
    var list = document.getElementById("entries");
    list.textContent = "";
    this.entries.forEach(function (entry) {
      list.appendChild(app.renderEntry(entry));
    });
  },

  renderEntry: function (entry) {
    var kind = this.kinds[entry.kind];
    var el = this.el;
    var item = el("li", "entry kind-" + entry.kind);
    var panelId = "details-" + entry.id;

    // Top row: name, live age, remove.
    var row = el("div", "row");
    var toggle = el("button", "toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-controls", panelId);
    toggle.appendChild(el("span", "chevron", "▸"));
    toggle.appendChild(el("span", "name", entry.name));
    if (kind.badge) toggle.appendChild(el("span", "badge", kind.badge));
    row.appendChild(toggle);

    var age = el("span", "age");
    row.appendChild(age);
    this.live(function (now) {
      age.textContent = agetime.years(entry, now).value.toFixed(7) + " " + kind.unit;
    });

    var edit = el("button", "edit", "Edit");
    edit.type = "button";
    edit.setAttribute("aria-label", "Edit " + entry.name);
    edit.addEventListener("click", function () {
      app.openDialog(entry);
    });
    row.appendChild(edit);
    item.appendChild(row);

    // Progress to the next birthday or anniversary.
    var progress = el("div", "progress");
    var track = el("div", "track");
    var bar = el("div", "bar");
    track.appendChild(bar);
    var nextText = el("span", "next");
    progress.appendChild(track);
    progress.appendChild(nextText);
    item.appendChild(progress);
    this.live(function (now) {
      var y = agetime.years(entry, now);
      var fraction = (now - y.last) / (y.next - y.last);
      bar.style.width = (fraction * 100).toFixed(3) + "%";
      var isToday = agetime.isAnniversaryToday(entry, now);
      item.classList.toggle("today", isToday);
      nextText.textContent = isToday ? kind.today
        : app.nextText(entry, y.whole + 1) + " " + app.relative(y.next - now) +
          " (" + app.formatDate(y.next, false) + ")";
    });
    var y0 = agetime.years(entry, Date.now());
    this.celebrateAt(y0.next, this.anniversaryMessage(entry, y0.whole + 1));

    // Details panel.
    var panel = el("div", "details");
    panel.id = panelId;
    var open = !!this.expanded[entry.id];
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) item.classList.add("open");
    this.renderDetails(entry, panel);
    item.appendChild(panel);

    toggle.addEventListener("click", function () {
      var nowOpen = panel.hidden;
      panel.hidden = !nowOpen;
      app.expanded[entry.id] = nowOpen;
      toggle.setAttribute("aria-expanded", String(nowOpen));
      item.classList.toggle("open", nowOpen);
      if (nowOpen) app.drawers.forEach(function (draw) { draw(); });
    });

    return item;
  },

  renderDetails: function (entry, panel) {
    var el = this.el;
    var kind = this.kinds[entry.kind];

    // Exact calendar breakdown.
    var exact = el("p", "exact");
    panel.appendChild(exact);
    this.live(function (now) {
      exact.textContent = app.formatDiff(agetime.breakdown(entry, now)) || "Just now";
    });
    panel.appendChild(el("p", "since",
      "Since " + this.formatDate(agetime.start(entry), true) +
      (entry.timeZone !== this.localZone() ? " (" + entry.timeZone.replace(/_/g, " ") + ")" : "")));

    // Facts about the day itself.
    var b = agetime.local(entry);
    var born = entry.kind === "birthday" || entry.kind === "pet";
    panel.appendChild(el("h3", "", born ? "Born on…" : "On that day"));
    var facts = el("dl", "stats");
    panel.appendChild(facts);
    var factRows = [
      [born ? "Born on a" : "It was a", agefacts.weekday(b)],
      ["Moon", agefacts.moonPhase(agetime.start(entry))]
    ];
    if (born) {
      factRows.push(["Star sign", agefacts.starSign(b.month, b.day)]);
      var animal = agefacts.chineseZodiac(b);
      if (animal) factRows.push(["Chinese zodiac", animal]);
      factRows.push(["Birthstone", agefacts.birthstones[b.month - 1]]);
    }
    if (entry.kind === "birthday") factRows.push(["Generation", agefacts.generation(b.year)]);
    factRows.forEach(function (row) {
      app.stat(facts, row[0]).textContent = row[1];
    });

    // Totals in other units.
    panel.appendChild(el("h3", "", "In other units"));
    var units = el("dl", "stats");
    panel.appendChild(units);
    var unitRows = [
      ["Months", function (now) { var b = agetime.breakdown(entry, now); return b.years * 12 + b.months; }],
      ["Weeks", function (now, ms) { return Math.floor(ms / agetime.WEEK); }],
      ["Days", function (now, ms) { return Math.floor(ms / agetime.DAY); }],
      ["Hours", function (now, ms) { return Math.floor(ms / 3600000); }],
      ["Minutes", function (now, ms) { return Math.floor(ms / 60000); }],
      ["Seconds", function (now, ms) { return Math.floor(ms / 1000); }]
    ];
    var start = agetime.start(entry);
    unitRows.forEach(function (u) {
      var value = app.stat(units, u[0]);
      app.live(function (now) {
        value.textContent = u[1](now, now - start).toLocaleString();
      });
    });

    // Fun numbers. Space ones are calculated; body ones are estimates.
    panel.appendChild(el("h3", "", "Fun numbers"));
    var fun = el("dl", "stats");
    panel.appendChild(fun);
    var whole = function (n) { return Math.floor(n).toLocaleString(); };
    var funRows = [
      ["Today is day", function (now) {
        var t = agetime.parts(now, entry.timeZone);
        return (Math.round((Date.UTC(t.year, t.month - 1, t.day) - Date.UTC(b.year, b.month - 1, b.day)) / agetime.DAY) + 1).toLocaleString();
      }],
      ["Full moons", function (now) { return "~" + agefacts.fullMoonsBetween(start, now).toLocaleString(); }],
      ["Around the Sun", function (now) { return whole(agefacts.kmAroundSun(now - start)) + " km"; }],
      ["Through the galaxy", function (now) { return whole(agefacts.kmThroughGalaxy(now - start)) + " km"; }],
      ["Earth spins", function (now) {
        return agefacts.earthSpins(now - start).toLocaleString(undefined, { maximumFractionDigits: 3 });
      }]
    ];
    if (kind.person) {
      funRows.push(
        ["Heartbeats", function (now) { return "~" + whole((now - start) / 60000 * 80); }],
        ["Breaths", function (now) { return "~" + whole((now - start) / 60000 * 15); }],
        ["Hours asleep", function (now) { return "~" + whole((now - start) / 3600000 / 3); }]
      );
    }
    funRows.forEach(function (row) {
      var value = app.stat(fun, row[0]);
      app.live(function (now) { value.textContent = row[1](now); });
    });
    panel.appendChild(el("p", "hint", kind.person
      ? "Heartbeats, breaths and sleep are estimates (80 beats and 15 breaths a minute, a third of life asleep)."
      : "Full moons are counted from the average lunar cycle, so may be off by one."));

    // Milestones.
    panel.appendChild(el("h3", "", "Milestones"));
    var milestones = agetime.milestones(entry, Date.now());
    var mlist = el("ul", "milestones");
    panel.appendChild(mlist);
    milestones.upcoming.forEach(function (m) {
      var li = el("li");
      li.appendChild(el("strong", "", m.count.toLocaleString() + " " + m.unit));
      var when = el("span", "when");
      li.appendChild(when);
      var label = entry.name + " " + app.milestoneWhat(entry, m);
      li.appendChild(app.calendarButton(label, function () { return app.milestoneEvent(entry, m); }, label));
      mlist.appendChild(li);
      app.live(function (now) {
        when.textContent = app.relative(m.time - now) + " · " + app.formatDate(m.time, true);
      });
    });
    if (milestones.upcoming.length) {
      var nextM = milestones.upcoming[0];
      this.celebrateAt(nextM.time, entry.name + " just hit " + this.milestoneWhat(entry, nextM) + "! 🎉");
    }
    if (milestones.recent) {
      var li = el("li", "past");
      li.appendChild(el("strong", "", milestones.recent.count.toLocaleString() + " " + milestones.recent.unit));
      li.appendChild(el("span", "when", "passed " + this.formatDate(milestones.recent.time, true)));
      mlist.appendChild(li);
    }

    // Traditional anniversary gifts.
    if (entry.kind === "anniversary") {
      panel.appendChild(el("h3", "", "Anniversary gifts"));
      var reached = agetime.years(entry, Date.now()).whole;
      var gifts = el("ul", "gifts");
      var marked = false;
      Object.keys(agefacts.gifts).map(Number).forEach(function (n) {
        var state = n <= reached ? "done" : !marked ? "next" : "later";
        if (state === "next") marked = true;
        var chip = el("li", "gift " + state);
        chip.appendChild(el("b", "", app.ordinal(n)));
        chip.appendChild(document.createTextNode(agefacts.gifts[n]));
        chip.title = app.formatDate(agetime.monthsAfter(entry, 12 * n), false);
        gifts.appendChild(chip);
      });
      panel.appendChild(gifts);
    }

    // Other planets.
    panel.appendChild(el("h3", "", "On other planets"));
    var planets = el("dl", "stats");
    panel.appendChild(planets);
    agetime.planets.forEach(function (p) {
      var value = app.stat(planets, p.name);
      var yearMs = p.period * 365.25 * agetime.DAY;
      app.live(function (now) {
        value.textContent = ((now - start) / yearMs).toFixed(4) + " " + kind.unit;
      });
    });

    if (kind.person) this.renderWeeks(entry, panel);

    var cal = el("button", "calendar", "Add to calendar");
    cal.type = "button";
    cal.addEventListener("click", function () {
      app.openCalendar([entry.id]);
    });
    panel.appendChild(cal);
  },

  stat: function (dl, label) {
    var wrap = this.el("div");
    wrap.appendChild(this.el("dt", "", label));
    var value = this.el("dd");
    wrap.appendChild(value);
    dl.appendChild(wrap);
    return value;
  },

  // One square per week, one row per year of life.
  renderWeeks: function (entry, panel) {
    var el = this.el;
    panel.appendChild(el("h3", "", "Life in weeks"));
    var canvas = el("canvas", "weeks");
    var caption = el("p", "hint");
    panel.appendChild(canvas);
    panel.appendChild(caption);
    var lastWeek = -1;

    var draw = function () {
      if (panel.hidden) return;
      var now = Date.now();
      var y = agetime.years(entry, now);
      var thisYear = Math.floor((now - y.last) / agetime.WEEK);
      var rows = Math.max(90, y.whole + 1);
      var cols = 52;
      var width = canvas.parentNode.clientWidth;
      var cell = Math.max(3, Math.floor(width / cols));
      var gap = cell >= 6 ? 1 : 0;
      var dpr = window.devicePixelRatio || 1;
      canvas.style.width = cols * cell + "px";
      canvas.style.height = rows * cell + "px";
      canvas.width = cols * cell * dpr;
      canvas.height = rows * cell * dpr;
      var ctx = canvas.getContext("2d");
      ctx.scale(dpr, dpr);
      var styles = getComputedStyle(canvas);
      var colours = {
        lived: styles.getPropertyValue("--lived").trim() || "#3f8f8a",
        now: styles.getPropertyValue("--current").trim() || "#e07a5f",
        future: styles.getPropertyValue("--future").trim() || "#e4e4e4"
      };
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var state = r < y.whole || (r === y.whole && c < thisYear) ? "lived"
            : r === y.whole && c === thisYear ? "now" : "future";
          ctx.fillStyle = colours[state];
          ctx.fillRect(c * cell, r * cell, cell - gap, cell - gap);
        }
      }
      var lived = Math.floor((now - agetime.start(entry)) / agetime.WEEK);
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", lived.toLocaleString() + " weeks lived");
      caption.textContent = lived.toLocaleString() + " weeks lived. Each row is one year (" +
        rows + " shown), each square one week.";
      lastWeek = lived;
    };
    this.drawers.push(draw);
    this.live(function (now) {
      var lived = Math.floor((now - agetime.start(entry)) / agetime.WEEK);
      if (lived !== lastWeek) draw();
    });
  },

  // ---- Upcoming ----

  renderUpcoming: function () {
    var section = document.getElementById("upcoming");
    var list = document.getElementById("upcoming-list");
    list.textContent = "";
    section.hidden = this.entries.length === 0;
    var now = Date.now();
    var items = [];

    this.entries.forEach(function (entry) {
      var kind = app.kinds[entry.kind];
      var y = agetime.years(entry, now);
      if (agetime.isAnniversaryToday(entry, now)) {
        items.push({ entry: entry, time: y.last, today: true, what: kind.today });
        // Drop the "today" item at midnight.
        app.refreshAt = Math.min(app.refreshAt, agetime.nextMidnight(now, entry.timeZone));
      }
      items.push({
        entry: entry, time: y.next, yearly: true, what: app.nextText(entry, y.whole + 1),
        event: function () { return app.occurrenceEvent(entry, y.whole + 1, y.next); }
      });
      agetime.milestones(entry, now).upcoming.forEach(function (m) {
        items.push({
          entry: entry, time: m.time, what: app.milestoneWhat(entry, m),
          event: function () { return app.milestoneEvent(entry, m); }
        });
      });
    });

    items.sort(function (a, b) { return a.time - b.time; });
    items.slice(0, 10).forEach(function (item) {
      var li = app.el("li", item.today ? "today" : "");
      var what = app.el("span", "what");
      what.appendChild(app.el("strong", "", item.entry.name));
      what.appendChild(document.createTextNode(" · " + item.what));
      li.appendChild(what);
      var when = app.el("span", "when");
      li.appendChild(when);
      list.appendChild(li);
      if (item.today) {
        when.textContent = "Today";
        return;
      }
      var label = item.entry.name + " " + item.what;
      li.appendChild(app.calendarButton(label, item.event, label));
      app.refreshAt = Math.min(app.refreshAt, item.time);
      app.live(function (now) {
        when.textContent = app.relative(item.time - now) + " · " + app.formatDate(item.time, !item.yearly);
      });
    });
  },

  // "Turns 44", or "16th anniversary · 🎁 Silver hollowware" for anniversaries.
  nextText: function (entry, n) {
    var text = this.kinds[entry.kind].next(n);
    if (entry.kind === "anniversary" && agefacts.gifts[n]) text += " · 🎁 " + agefacts.gifts[n];
    return text;
  },

  milestoneWhat: function (entry, m) {
    var text = m.count.toLocaleString() + " " + m.unit;
    if (this.kinds[entry.kind].unit === "years old") return text + " old";
    if (entry.kind === "sobriety") return text + " sober";
    return text;
  },

  // ---- Calendar (.ics) ----

  // Title of the yearly repeating event.
  yearlyTitle: function (entry) {
    switch (entry.kind) {
      case "birthday":
      case "pet": return entry.name + "'s birthday";
      case "sobriety": return entry.name + "'s sobriety anniversary";
      case "work": return "Work anniversary: " + entry.name;
      default: return entry.name + " anniversary";
    }
  },

  // Calendar events for `entries`. options.yearly adds the repeating
  // birthday/anniversary; options.milestoneYears adds milestones that fall
  // within that many years from now (0 for none).
  calendarEvents: function (entries, options) {
    var now = Date.now();
    var until = now + options.milestoneYears * 365.25 * agetime.DAY;
    var stamp = this.icsTime(now);
    var events = [];

    entries.forEach(function (entry) {
      if (options.yearly) {
        var b = agetime.local(entry);
        // Feb 29 dates repeat on the last day of February.
        events.push([
          "UID:" + entry.id + "-yearly@whatsmyage",
          "DTSTAMP:" + stamp,
          "DTSTART;VALUE=DATE:" + b.year + agetime.pad(b.month) + agetime.pad(b.day),
          b.month === 2 && b.day === 29
            ? "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1" : "RRULE:FREQ=YEARLY",
          "SUMMARY:" + app.icsText(app.yearlyTitle(entry)),
          "DESCRIPTION:" + app.icsText("Since " + app.formatDate(agetime.start(entry), false) + "."),
          "TRANSP:TRANSPARENT"
        ]);
      }
      if (options.milestoneYears > 0) {
        agetime.allMilestones(entry, until).forEach(function (m) {
          if (m.time > now) events.push(app.milestoneEvent(entry, m));
        });
      }
    });
    return events;
  },

  // A single milestone, at its exact time.
  milestoneEvent: function (entry, m) {
    return [
      "UID:" + entry.id + "-" + m.count + "-" + m.unit + "@whatsmyage",
      "DTSTAMP:" + this.icsTime(Date.now()),
      "DTSTART:" + this.icsTime(m.time),
      "DTEND:" + this.icsTime(m.time + 15 * 60000),
      "SUMMARY:" + this.icsText(entry.name + ": " + this.milestoneWhat(entry, m)),
      "TRANSP:TRANSPARENT"
    ];
  },

  // One birthday or anniversary (the `n`th), as a one-off all-day event on
  // its local date.
  occurrenceEvent: function (entry, n, time) {
    var p = agetime.parts(time, entry.timeZone);
    var day = function (d) {
      var u = new Date(Date.UTC(p.year, p.month - 1, p.day + d));
      return u.getUTCFullYear() + agetime.pad(u.getUTCMonth() + 1) + agetime.pad(u.getUTCDate());
    };
    return [
      "UID:" + entry.id + "-year-" + n + "@whatsmyage",
      "DTSTAMP:" + this.icsTime(Date.now()),
      "DTSTART;VALUE=DATE:" + day(0),
      "DTEND;VALUE=DATE:" + day(1),
      "SUMMARY:" + this.icsText(entry.name + ": " + this.kinds[entry.kind].next(n)),
      "TRANSP:TRANSPARENT"
    ];
  },

  // A small 📅 button that downloads one event.
  calendarButton: function (label, makeEvent, fileName) {
    var button = this.el("button", "cal-one", "📅");
    button.type = "button";
    button.title = "Add to calendar";
    button.setAttribute("aria-label", "Add " + label + " to calendar");
    button.addEventListener("click", function () {
      app.downloadCalendar([makeEvent()], fileName);
    });
    return button;
  },

  calendarFile: function (events) {
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Dates//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH"
    ];
    events.forEach(function (event) {
      lines.push("BEGIN:VEVENT");
      lines.push.apply(lines, event);
      lines.push("END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(this.icsFold).join("\r\n") + "\r\n";
  },

  // Opens the calendar dialog with `checkedIds` ticked (all if null).
  openCalendar: function (checkedIds) {
    var dialog = document.getElementById("cal-dialog");
    var form = document.getElementById("cal-form");
    var list = document.getElementById("cal-entries");
    form.reset();
    list.textContent = "";
    this.entries.forEach(function (entry) {
      var label = app.el("label", "check");
      var box = app.el("input");
      box.type = "checkbox";
      box.name = "entry";
      box.value = entry.id;
      box.checked = !checkedIds || checkedIds.indexOf(entry.id) !== -1;
      label.appendChild(box);
      label.appendChild(document.createTextNode(entry.name));
      var badge = app.kinds[entry.kind].badge;
      if (badge) label.appendChild(app.el("span", "badge", badge));
      list.appendChild(label);
    });
    this.updateCalendarCount();
    dialog.showModal();
  },

  calendarChoice: function () {
    var form = document.getElementById("cal-form");
    var ids = Array.prototype.filter.call(form.querySelectorAll("input[name=entry]"), function (box) {
      return box.checked;
    }).map(function (box) { return box.value; });
    return {
      entries: this.entries.filter(function (e) { return ids.indexOf(e.id) !== -1; }),
      options: {
        yearly: form.elements.yearly.checked,
        milestoneYears: form.elements.milestones.checked ? Number(form.elements.years.value) : 0
      }
    };
  },

  updateCalendarCount: function () {
    var choice = this.calendarChoice();
    var count = this.calendarEvents(choice.entries, choice.options).length;
    document.getElementById("cal-count").textContent = count === 0
      ? "Nothing selected."
      : "Adds " + count.toLocaleString() + (count === 1 ? " event." : " events.");
    document.getElementById("cal-download").disabled = count === 0;
    var boxes = document.querySelectorAll("#cal-entries input");
    var allOn = Array.prototype.every.call(boxes, function (b) { return b.checked; });
    document.getElementById("cal-toggle-all").textContent = allOn ? "Select none" : "Select all";
  },

  setUpCalendar: function () {
    var dialog = document.getElementById("cal-dialog");
    var form = document.getElementById("cal-form");
    document.getElementById("calendar-all").addEventListener("click", function () {
      app.openCalendar(null);
    });
    form.addEventListener("change", function () {
      app.updateCalendarCount();
    });
    document.getElementById("cal-toggle-all").addEventListener("click", function () {
      var boxes = document.querySelectorAll("#cal-entries input");
      var allOn = Array.prototype.every.call(boxes, function (b) { return b.checked; });
      Array.prototype.forEach.call(boxes, function (b) { b.checked = !allOn; });
      app.updateCalendarCount();
    });
    document.getElementById("cal-cancel").addEventListener("click", function () {
      dialog.close();
    });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) dialog.close();
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var choice = app.calendarChoice();
      var events = app.calendarEvents(choice.entries, choice.options);
      if (!events.length) return;
      app.downloadCalendar(events, choice.entries.length === 1 ? choice.entries[0].name : "dates");
      dialog.close();
    });
  },

  icsTime: function (ms) {
    return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  },

  icsText: function (text) {
    return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  },

  // Calendar lines must be at most 75 bytes; longer ones continue on the
  // next line after a space.
  icsFold: function (line) {
    var encoder = new TextEncoder();
    var out = "", bytes = 0;
    for (var ch of line) {
      var n = encoder.encode(ch).length;
      if (bytes + n > 75) {
        out += "\r\n ";
        bytes = 1;
      }
      out += ch;
      bytes += n;
    }
    return out;
  },

  downloadCalendar: function (events, name) {
    var blob = new Blob([this.calendarFile(events)], { type: "text/calendar;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    var file = (name || "").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase();
    link.download = (file || "dates") + ".ics";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  },

  // ---- Together (two or more people) ----

  renderTogether: function () {
    var section = document.getElementById("together");
    var body = document.getElementById("together-body");
    var people = this.people();
    body.textContent = "";
    section.hidden = people.length < 2;
    if (people.length < 2) return;
    var el = this.el;

    var combined = el("p", "combined");
    body.appendChild(combined);
    this.live(function (now) {
      var total = people.reduce(function (sum, p) { return sum + agetime.years(p, now).value; }, 0);
      combined.textContent = "Combined age of all " + people.length + " people: " +
        total.toFixed(7) + " years";
    });

    // Compare picker.
    var ids = people.map(function (p) { return p.id; });
    if (ids.indexOf(this.compare.a) === -1) this.compare.a = ids[0];
    if (ids.indexOf(this.compare.b) === -1 || this.compare.b === this.compare.a) {
      this.compare.b = ids[0] === this.compare.a ? ids[1] : ids[0];
    }
    var picker = el("div", "picker");
    var pickA = this.personSelect(people, "a", "First person");
    var pickB = this.personSelect(people, "b", "Second person");
    picker.appendChild(el("span", "", "Compare"));
    picker.appendChild(pickA);
    picker.appendChild(el("span", "", "with"));
    picker.appendChild(pickB);
    body.appendChild(picker);

    var a = this.entryById(this.compare.a);
    var b = this.entryById(this.compare.b);
    if (a === b) {
      body.appendChild(el("p", "hint", "Pick two different people."));
      return;
    }
    var older = agetime.start(a) <= agetime.start(b) ? a : b;
    var younger = older === a ? b : a;
    var o = agetime.start(older), y = agetime.start(younger);
    var facts = el("ul", "facts");
    body.appendChild(facts);

    var gap = this.formatDiff(agetime.breakdown(older, y));
    facts.appendChild(el("li", "", gap
      ? older.name + " is " + gap + " older than " + younger.name + "."
      : older.name + " and " + younger.name + " were born at the same moment."));
    if (!gap) return;

    var ratio = el("li");
    facts.appendChild(ratio);
    this.live(function (now) {
      ratio.textContent = younger.name + " is " + ((now - y) / (now - o) * 100).toFixed(5) +
        "% of " + older.name + "'s age.";
    });

    [3, 2].forEach(function (times) {
      var t = agetime.timesAsOld(older, younger, times);
      var word = times === 2 ? "twice" : "three times";
      var li = el("li");
      facts.appendChild(li);
      app.live(function (now) {
        li.textContent = older.name + (t <= now ? " was " : " will be ") + "exactly " + word + " " +
          younger.name + "'s age " + (t <= now ? "on " : app.relative(t - now) + ", on ") +
          app.formatDate(t, true) + ".";
      });
    });

    var then = el("li");
    var later = el("li");
    facts.appendChild(then);
    facts.appendChild(later);
    this.live(function (now) {
      then.textContent = older.name + " was " + younger.name + "'s current age on " +
        app.formatDate(o + (now - y), false) + ".";
      later.textContent = younger.name + " will be " + older.name + "'s current age on " +
        app.formatDate(y + (now - o), false) + ".";
    });
  },

  personSelect: function (people, slot, label) {
    var select = this.el("select");
    select.setAttribute("aria-label", label);
    people.forEach(function (p) {
      var option = app.el("option", "", p.name);
      option.value = p.id;
      select.appendChild(option);
    });
    select.value = this.compare[slot];
    select.addEventListener("change", function () {
      app.compare[slot] = select.value;
      app.render();
    });
    return select;
  },

  entryById: function (id) {
    for (var i = 0; i < this.entries.length; i++) {
      if (this.entries[i].id === id) return this.entries[i];
    }
    return null;
  },

  // ---- Timeline ----

  renderTimeline: function () {
    var section = document.getElementById("timeline");
    var holder = document.getElementById("timeline-chart");
    section.hidden = this.entries.length === 0;
    if (!this.entries.length) {
      holder.textContent = "";
      return;
    }
    var entries = this.entries.slice().sort(function (a, b) {
      return agetime.start(a) - agetime.start(b);
    });

    var draw = function () {
      var NS = "http://www.w3.org/2000/svg";
      var now = Date.now();
      var width = Math.max(280, holder.clientWidth || 560);
      var rowH = 36, top = 8, axisH = 24;
      var height = top + entries.length * rowH + axisH;
      var firstYear = new Date(agetime.start(entries[0])).getFullYear();
      var span = new Date(now).getFullYear() - firstYear + 1;
      var step = span > 80 ? 20 : span > 30 ? 10 : span > 12 ? 5 : span > 5 ? 2 : 1;
      firstYear = Math.floor(firstYear / step) * step;
      var x0 = new Date(firstYear, 0, 1).getTime();
      var x1 = now + (now - x0) * 0.02;
      var x = function (t) { return 4 + (t - x0) / (x1 - x0) * (width - 8); };

      var svg = document.createElementNS(NS, "svg");
      svg.setAttribute("width", width);
      svg.setAttribute("height", height);
      svg.setAttribute("viewBox", "0 0 " + width + " " + height);
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "Timeline of " + entries.map(function (e) {
        return e.name + " since " + new Date(agetime.start(e)).getFullYear();
      }).join(", "));
      var add = function (tag, attrs, text) {
        var node = document.createElementNS(NS, tag);
        for (var k in attrs) node.setAttribute(k, attrs[k]);
        if (text !== undefined) node.textContent = text;
        svg.appendChild(node);
        return node;
      };

      var axisY = top + entries.length * rowH;
      for (var year = firstYear; new Date(year, 0, 1).getTime() <= x1; year += step) {
        var tx = x(new Date(year, 0, 1).getTime());
        add("line", { x1: tx, x2: tx, y1: top, y2: axisY, "class": "grid" });
        add("text", { x: tx, y: axisY + 16, "class": "tick", "text-anchor": "middle" }, String(year));
      }

      entries.forEach(function (e, i) {
        var y0 = top + i * rowH;
        var s = x(agetime.start(e));
        var label = add("text", { x: s, y: y0 + 13, "class": "label" },
          e.name + " · " + agetime.years(e, now).whole);
        // Keep labels near the right edge from running off the chart.
        if (s > width * 0.6) {
          label.setAttribute("x", x(now));
          label.setAttribute("text-anchor", "end");
        }
        add("rect", {
          x: s, y: y0 + 18, width: Math.max(2, x(now) - s), height: 10, rx: 3,
          "class": "bar kind-" + e.kind
        });
      });

      var nowX = x(now);
      add("line", { x1: nowX, x2: nowX, y1: top, y2: axisY, "class": "today" });

      holder.textContent = "";
      holder.appendChild(svg);
    };
    this.drawers.push(draw);
    draw();
  },

  // ---- Formatting ----

  formatDiff: function (d) {
    var parts = [];
    [["years", "year"], ["months", "month"], ["days", "day"],
      ["hours", "hour"], ["minutes", "minute"], ["seconds", "second"]].forEach(function (u) {
      var n = d[u[0]];
      if (n) parts.push(n + " " + (n === 1 ? u[1] : u[0]));
    });
    return parts.join(", ");
  },

  relative: function (ms) {
    if (!this.rtf) this.rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
    var abs = Math.abs(ms), sign = ms < 0 ? -1 : 1;
    var units = [
      ["year", 365.25 * agetime.DAY, 2 * 365.25 * agetime.DAY],
      ["month", 30.44 * agetime.DAY, 60 * agetime.DAY],
      ["day", agetime.DAY, 2 * agetime.DAY],
      ["hour", 3600000, 2 * 3600000],
      ["minute", 60000, 2 * 60000]
    ];
    for (var i = 0; i < units.length; i++) {
      if (abs >= units[i][2]) return this.rtf.format(sign * Math.floor(abs / units[i][1]), units[i][0]);
    }
    return this.rtf.format(sign * Math.floor(abs / 1000), "second");
  },

  formatDate: function (ms, withTime) {
    var key = withTime ? "dtfTime" : "dtfDate";
    if (!this[key]) {
      this[key] = new Intl.DateTimeFormat(undefined, withTime
        ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
    }
    return this[key].format(new Date(ms));
  },

  localZone: function () {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  },

  ordinal: function (n) {
    var s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }
};

app.init();
