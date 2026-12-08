/*
 * GrafikGen engine: Polish calendar, labour-law checks, timetable generator.
 * Pure logic, no DOM. Works in the browser (window.Engine) and in Node (require).
 *
 * Data model (all stored client-side):
 *   state.shifts    [{id, code, name, start:'06:00', end:'14:15', hours:8, color,
 *                     auto:bool (generator uses it), needLeader:bool,
 *                     min:{wd:'', sat:'', sun:''} ('' = automatic)}]
 *   state.employees [{id, name, fte:1, rank:0|1|2|3 (0 none, 1 kierownik, 2 zastępca,
 *                     3 starszy pracownik – can lead a shift), allowed:[shiftId] ([] = all),
 *                     pattern:[shiftId per week], offset:int, maxConsecutive:'' | n,
 *                     noSundays:bool, offWeekdays:[0..6], note}]
 *   state.cells[empId][ 'YYYY-MM-DD' ] = {a: shiftId | day-off id (W, WN, WS, WSW) | 'U' | 'L4', lock:bool}
 *   state.req[empId][ 'YYYY-MM-DD' ]   = {type:'off'} | {type:'shift', shift:shiftId}
 *   state.days[ 'YYYY-MM-DD' ]         = {open:bool}   (override of shop open/closed)
 *   state.settings  {maxConsecutive}
 */
(function (root) {
  'use strict';

  // ---------- dates (all as 'YYYY-MM-DD' strings, UTC math) ----------
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const dayNum = s => Math.round(parse(s) / 86400000);
  const fromNum = n => { const d = new Date(n * 86400000); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
  const addDays = (s, n) => fromNum(dayNum(s) + n);
  const weekday = s => new Date(parse(s)).getUTCDay(); // 0 = Sunday
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const monthDays = (y, m) => Array.from({ length: daysInMonth(y, m) }, (_, i) => iso(y, m, i + 1));
  const weekIndex = s => Math.floor((dayNum(s) - 4) / 7); // weeks since Monday 1970-01-05
  const weekStart = s => addDays(s, -((weekday(s) + 6) % 7));
  const toMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const dm = s => `${s.slice(8)}.${s.slice(5, 7)}`;
  const fmtH = min => { const h = Math.floor(min / 60), m = Math.round(min % 60); return m ? `${h} h ${m} min` : `${h} h`; };
  const mod = (a, n) => ((a % n) + n) % n;

  // ---------- Polish calendar ----------
  function easter(y) { // Anonymous Gregorian algorithm
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return iso(y, month, day);
  }

  function holidays(y) {
    const e = easter(y), map = {};
    map[iso(y, 1, 1)] = 'Nowy Rok';
    map[iso(y, 1, 6)] = 'Trzech Króli';
    map[e] = 'Wielkanoc';
    map[addDays(e, 1)] = 'Poniedziałek Wielkanocny';
    map[iso(y, 5, 1)] = 'Święto Pracy';
    map[iso(y, 5, 3)] = 'Święto Konstytucji 3 Maja';
    map[addDays(e, 49)] = 'Zielone Świątki';
    map[addDays(e, 60)] = 'Boże Ciało';
    map[iso(y, 8, 15)] = 'Wniebowzięcie NMP';
    map[iso(y, 11, 1)] = 'Wszystkich Świętych';
    map[iso(y, 11, 11)] = 'Święto Niepodległości';
    if (y >= 2025) map[iso(y, 12, 24)] = 'Wigilia';
    map[iso(y, 12, 25)] = 'Boże Narodzenie';
    map[iso(y, 12, 26)] = 'Drugi dzień Bożego Narodzenia';
    return map;
  }

  function lastSunday(y, m) {
    for (let d = daysInMonth(y, m); ; d--) { const s = iso(y, m, d); if (weekday(s) === 0) return s; }
  }

  // Trading Sundays (ustawa o ograniczeniu handlu w niedziele), as of 2025:
  // last Sun of Jan, Apr, Jun, Aug; Palm Sunday; 3 Sundays before Christmas (2 before 2025).
  function tradingSundays(y) {
    const set = new Set([lastSunday(y, 1), addDays(easter(y), -7), lastSunday(y, 4), lastSunday(y, 6), lastSunday(y, 8)]);
    let s = iso(y, 12, 23);
    while (weekday(s) !== 0) s = addDays(s, -1);
    for (let i = 0; i < (y >= 2025 ? 3 : 2); i++) { set.add(s); s = addDays(s, -7); }
    return set;
  }

  const yearCache = {};
  function yearInfo(y) {
    if (!yearCache[y]) yearCache[y] = { hol: holidays(y), ts: tradingSundays(y) };
    return yearCache[y];
  }

  function dayInfo(state, d) {
    const yi = yearInfo(+d.slice(0, 4)), wd = weekday(d);
    const holiday = yi.hol[d] || null, trading = yi.ts.has(d);
    let open = !holiday && (wd !== 0 || trading);
    const ov = state.days && state.days[d];
    const overridden = !!(ov && typeof ov.open === 'boolean');
    if (overridden) open = ov.open;
    const closeAt = open && d === addDays(easter(+d.slice(0, 4)), -1) ? '14:00' : null; // Wielka Sobota
    return { date: d, wd, holiday, trading, open, overridden, closeAt };
  }

  // Wymiar czasu pracy (art. 130 KP): 8 h x Mon-Fri days, minus 8 h for every holiday on Mon-Sat.
  function monthNorm(y, m) {
    const hol = yearInfo(y).hol;
    let wk = 0, satHol = 0;
    for (const d of monthDays(y, m)) {
      const wd = weekday(d);
      if (wd >= 1 && wd <= 5 && !hol[d]) wk++;
      if (wd === 6 && hol[d]) satHol++;
    }
    return { hours: 8 * (wk - satHol), days: wk - satHol };
  }

  // ---------- state helpers ----------
  const ABSENCE = ['U', 'L4'];
  // Day-off types (ids are fixed; display codes can be renamed in settings.offCodes):
  //   W   – plain day off
  //   WN  – day off for working on a Sunday (art. 151^11 KP, within 6 days before/after)
  //   WS  – day off "for Saturday": working on a day off from the 5-day week (art. 129, 151^3 KP)
  //   WSW – day off for a holiday falling on a Saturday (art. 130 §2 KP)
  const OFF = {
    W: { code: 'W', name: 'wolne' },
    WN: { code: 'WN', name: 'wolne za niedzielę' },
    WS: { code: 'WS', name: 'wolne za sobotę' },
    WSW: { code: 'WŚ', name: 'wolne za święto w sobotę' },
  };
  const isOff = a => !!(a && OFF[a]);
  const offCode = (state, id) => (state.settings && state.settings.offCodes && state.settings.offCodes[id]) || OFF[id].code;
  const reservedCodes = state => ['U', 'L4', ...Object.keys(OFF).map(id => offCode(state, id).toUpperCase())];
  const shiftMap = state => Object.fromEntries(state.shifts.map(s => [s.id, s]));
  const cell = (state, e, d) => (state.cells[e] && state.cells[e][d]) || null;
  const asg = (state, e, d) => { const c = cell(state, e, d); return c ? c.a : null; };
  const req = (state, e, d) => (state.req[e] && state.req[e][d]) || null;
  function setCell(state, e, d, val) {
    if (!state.cells[e]) state.cells[e] = {};
    if (val == null) delete state.cells[e][d]; else state.cells[e][d] = val;
  }
  function setReq(state, e, d, val) {
    if (!state.req[e]) state.req[e] = {};
    if (val == null) delete state.req[e][d]; else state.req[e][d] = val;
  }
  const isWork = (sm, a) => !!(a && sm[a]);
  // Leader hierarchy: 1 kierownik > 2 zastępca > 3 starszy pracownik. Any rank counts as a shift leader.
  const RANKS = { 1: 'kierownik', 2: 'zastępca', 3: 'starszy pracownik' };
  const rankOf = e => +e.rank || 0;
  const isLeader = e => rankOf(e) > 0;
  const allowedShift = (emp, id) => !emp.allowed || !emp.allowed.length || emp.allowed.includes(id);
  const maxConsec = (state, emp) => +emp.maxConsecutive || +state.settings.maxConsecutive || 6;
  // Special protection (art. 178 KP, ustawa o rehabilitacji):
  //   ciaza   – pregnant: no night work, no overtime (absolute)
  //   niepeln – moderate/severe disability: max 7 h/day, 35 h/week, no night work
  //   rodzic8 – parent of a child under 8: night work / overtime only with consent
  const PROTECT = { ciaza: 'w ciąży', niepeln: 'niepełnosprawność (umiarkowana/znaczna)', rodzic8: 'rodzic dziecka do 8 lat' };
  const dayLen = emp => emp.protect === 'niepeln' ? 7 : 8;
  // Minutes of a shift that fall into the night period (8 h starting at settings.nightStart, within 21:00–7:00).
  function nightMinutes(state, sm, d, id) {
    const [s, e] = interval(sm, d, id), ns = toMin(state.settings.nightStart || '22:00');
    let t = 0;
    for (const base of [dayNum(d) - 1, dayNum(d)]) { const a = base * 1440 + ns; t += Math.max(0, Math.min(e, a + 480) - Math.max(s, a)); }
    return t;
  }
  // Weeks for the 35 h rest are counted from the 1st day of the (monthly) settlement period.
  // Days 29–31 form an incomplete week and are not checked.
  function periodWeekStart(d) {
    const day = +d.slice(8), idx = Math.floor((day - 1) / 7);
    return idx >= 4 ? null : d.slice(0, 8) + pad(idx * 7 + 1);
  }
  // Since 2025 a shop employee may work at most 2 of the 3 trading Sundays before Christmas.
  function xmasSundaysWorked(state, sm, e, y) {
    if (y < 2025) return 0;
    return [...yearInfo(y).ts].filter(d => d.slice(5, 7) === '12' && isWork(sm, asg(state, e, d))).length;
  }
  const isXmasSunday = d => +d.slice(0, 4) >= 2025 && d.slice(5, 7) === '12' && yearInfo(+d.slice(0, 4)).ts.has(d);
  // art. 151^12: someone working Sundays needs at least 1 free Sunday in every 4 consecutive weeks.
  function fourSundaysWorked(state, sm, e, sun) {
    for (let w = -3; w <= 0; w++) {
      let all = true;
      for (let k = 0; k < 4 && all; k++) if (!isWork(sm, asg(state, e, addDays(sun, 7 * (w + k))))) all = false;
      if (all) return true;
    }
    return false;
  }

  function patternShift(emp, d) {
    const p = (emp.pattern || []).filter(Boolean);
    if (!p.length) return null;
    return p[mod(weekIndex(d) + (+emp.offset || 0), p.length)];
  }

  function interval(sm, d, id) {
    const s = sm[id], st = dayNum(d) * 1440 + toMin(s.start);
    let dur = mod(toMin(s.end) - toMin(s.start), 1440);
    if (!dur) dur = 1440;
    return [st, st + dur];
  }

  // Rules between two consecutive days of work (d2 = d1 + 1 day).
  function pairIssues(sm, d1, a1, d2, a2) {
    const out = [];
    const [s1, e1] = interval(sm, d1, a1), [s2] = interval(sm, d2, a2);
    if (s2 - e1 < 660) out.push(`mniej niż 11 h odpoczynku między ${dm(d1)} a ${dm(d2)} (jest ${fmtH(Math.max(0, s2 - e1))})`);
    if (s2 < s1 + 1440) out.push(`dwa razy w tej samej dobie pracowniczej: ${dm(d1)} od ${sm[a1].start}, ${dm(d2)} od ${sm[a2].start} (to nadgodziny)`);
    return out;
  }

  // Longest uninterrupted rest inside the calendar week starting at ws (Monday).
  function weeklyRestGap(state, sm, e, ws) {
    const W0 = dayNum(ws) * 1440, W1 = W0 + 7 * 1440, iv = [];
    for (let i = -1; i < 7; i++) {
      const d = addDays(ws, i), a = asg(state, e, d);
      if (!isWork(sm, a)) continue;
      let [s, t] = interval(sm, d, a);
      s = Math.max(s, W0); t = Math.min(t, W1);
      if (t > s) iv.push([s, t]);
    }
    iv.sort((x, y) => x[0] - y[0]);
    let prev = W0, best = 0;
    for (const [s, t] of iv) { best = Math.max(best, s - prev); prev = Math.max(prev, t); }
    return Math.max(best, W1 - prev);
  }

  function runLength(state, sm, e, d) {
    let n = 1;
    for (let x = addDays(d, -1); isWork(sm, asg(state, e, x)) && n < 60; x = addDays(x, -1)) n++;
    for (let x = addDays(d, 1); isWork(sm, asg(state, e, x)) && n < 60; x = addDays(x, 1)) n++;
    return n;
  }

  function absenceHours(state, emp, y, m) {
    let h = 0;
    for (const d of monthDays(y, m)) {
      if (ABSENCE.includes(asg(state, emp.id, d)) && dayInfo(state, d).open) h += dayLen(emp) * (+emp.fte || 1);
    }
    return h;
  }

  function targetHours(state, emp, y, m) { return monthNorm(y, m).days * dayLen(emp) * (+emp.fte || 1); }

  function targetShifts(state, emp, y, m) {
    const h = targetHours(state, emp, y, m) - absenceHours(state, emp, y, m);
    return Math.max(0, Math.floor(h / dayLen(emp) + 1e-9));
  }

  // Rule-of-thumb staffing: spread all employees' shifts evenly over open days and generator shifts.
  function autoStaffing(state, y, m) {
    const open = monthDays(y, m).filter(d => dayInfo(state, d).open).length;
    const n = state.shifts.filter(s => s.auto).length;
    const total = state.employees.reduce((a, e) => a + targetShifts(state, e, y, m), 0);
    // keep ~10% of everyone's hours as slack for days off, requests and rotation
    return open && n ? Math.max(1, Math.floor(0.9 * total / (open * n))) : 1;
  }

  function required(shift, di, autoBase) {
    if (di.closeAt && toMin(shift.start) >= toMin(di.closeAt)) return 0;
    const k = di.wd === 6 ? 'sat' : di.wd === 0 ? 'sun' : 'wd';
    const v = shift.min ? shift.min[k] : '';
    return v === '' || v == null ? autoBase : Math.max(0, +v || 0);
  }

  // art. 151^11: every worked Sunday near d still has a free weekday within ±6 days.
  function sundayCompOk(state, sm, e, d) {
    for (let k = -6; k <= 6; k++) {
      const x = addDays(d, k);
      if (weekday(x) !== 0 || !isWork(sm, asg(state, e, x))) continue;
      let found = false;
      for (let j = -6; j <= 6 && !found; j++) {
        if (!j) continue;
        const z = addDays(x, j), dz = dayInfo(state, z), az = asg(state, e, z);
        if (dz.wd !== 0 && !dz.holiday && (!az || isOff(az))) found = true;
      }
      if (!found) return false;
    }
    return true;
  }

  // Hard check used by the generator: law + employee constraints.
  function canAssign(state, sm, emp, d, id, di) {
    if (!di.open || cell(state, emp.id, d) || !sm[id] || !allowedShift(emp, id)) return false;
    if (emp.noSundays && di.wd === 0) return false;
    if (di.closeAt && toMin(sm[id].start) >= toMin(di.closeAt)) return false;
    if (emp.protect && nightMinutes(state, sm, d, id) > 0) return false;
    if (emp.protect === 'niepeln' && (+sm[id].hours || 0) > 7) return false;
    if (isXmasSunday(d) && xmasSundaysWorked(state, sm, emp.id, +d.slice(0, 4)) >= 2) return false;
    const maxSat = +state.settings.maxSaturdays || 0;
    if (maxSat && di.wd === 6 && monthDays(+d.slice(0, 4), +d.slice(5, 7)).filter(x => weekday(x) === 6 && isWork(sm, asg(state, emp.id, x))).length >= maxSat) return false;
    if ((emp.offWeekdays || []).includes(di.wd)) return false;
    const prev = addDays(d, -1), next = addDays(d, 1);
    const ap = asg(state, emp.id, prev), an = asg(state, emp.id, next);
    if (isWork(sm, ap) && pairIssues(sm, prev, ap, d, id).length) return false;
    if (isWork(sm, an) && pairIssues(sm, d, id, next, an).length) return false;
    setCell(state, emp.id, d, { a: id });
    const ok = runLength(state, sm, emp.id, d) <= maxConsec(state, emp) &&
      (!periodWeekStart(d) || weeklyRestGap(state, sm, emp.id, periodWeekStart(d)) >= 35 * 60) &&
      !(di.wd === 0 && fourSundaysWorked(state, sm, emp.id, d)) &&
      sundayCompOk(state, sm, emp.id, d);
    setCell(state, emp.id, d, null);
    return ok;
  }

  // ---------- generator ----------
  // Priority: law (hard) > staffing minimums > employee constraints (hard) > requests > rotation > fairness.
  // Locked (manual) cells, holidays (U) and sick leave (L4) are kept as they are.
  // Runs the generator several times (it has some randomness) and keeps the best result.
  // Score weights follow the priority: law > staffing > constraints > requests.
  const WEIGHT = { law: 1000, staff: 100, constraint: 10, request: 5 };
  function generate(state, y, m, opts) {
    const tries = (opts && opts.tries) || 12;
    const start = JSON.stringify(state.cells);
    let best = null, bestScore = Infinity, bestRes = null;
    for (let i = 0; i < tries; i++) {
      state.cells = JSON.parse(start);
      const res = generateOnce(state, y, m, opts && opts.rnd);
      const score = validate(state, y, m).issues.reduce((a, it) => a + (WEIGHT[it.lvl] || 1), 0);
      if (score < bestScore) { bestScore = score; best = JSON.stringify(state.cells); bestRes = res; }
      if (!score) break;
    }
    state.cells = JSON.parse(best);
    return bestRes;
  }

  function generateOnce(state, y, m, rnd) {
    rnd = rnd || Math.random;
    const sm = shiftMap(state), days = monthDays(y, m), emps = state.employees;
    const auto = state.shifts.filter(s => s.auto);
    for (const e of emps) for (const d of days) {
      const c = cell(state, e.id, d);
      if (c && !c.lock && !ABSENCE.includes(c.a)) setCell(state, e.id, d, null);
    }
    const info = Object.fromEntries(days.map(d => [d, dayInfo(state, d)]));
    const autoBase = autoStaffing(state, y, m);
    const quota = {}, satCount = {}, sunCount = {};
    for (const e of emps) {
      let q = targetShifts(state, e, y, m);
      for (const d of days) if (isWork(sm, asg(state, e.id, d))) q--;
      quota[e.id] = Math.max(0, q); satCount[e.id] = 0; sunCount[e.id] = 0;
    }
    const wantsOff = (e, d) => { const r = req(state, e.id, d); return !!(r && r.type === 'off'); };
    const softAvail = (e, d) => {
      const di = info[d];
      return di.open && !cell(state, e.id, d) && !(e.noSundays && di.wd === 0) &&
        !(e.offWeekdays || []).includes(di.wd) && !wantsOff(e, d);
    };
    const openDays = days.filter(d => info[d].open);
    const sumQ = () => emps.reduce((a, e) => a + quota[e.id], 0);
    const countOn = (d, id) => emps.filter(e => asg(state, e.id, d) === id).length;

    days.forEach((d, idx) => {
      const di = info[d];
      if (!di.open) return;
      const urg = e => {
        if (quota[e.id] <= 0) return -1;
        let r = 0;
        for (let i = idx; i < days.length; i++) if (softAvail(e, days[i])) r++;
        return r <= 0 ? 5 : quota[e.id] / r;
      };
      const score = (e, id) => {
        let s = urg(e) * 100;
        if (patternShift(e, d) === id) s += 200;
        const r = req(state, e.id, d);
        if (r && r.type === 'shift' && r.shift === id) s += 300;
        if (r && r.type === 'off') s -= 1000;
        if (di.wd === 6) s -= satCount[e.id] * 8;
        if (di.wd === 0) s -= sunCount[e.id] * 30;
        return s + rnd() * 3;
      };
      const pick = (id, filter) => {
        let best = null, bs = -Infinity;
        for (const e of emps) {
          if (quota[e.id] <= 0 || (filter && !filter(e)) || !canAssign(state, sm, e, d, id, di)) continue;
          const sc = score(e, id);
          if (sc > bs) { bs = sc; best = e; }
        }
        return best;
      };
      const put = (e, id) => {
        setCell(state, e.id, d, { a: id });
        quota[e.id]--;
        if (di.wd === 6) satCount[e.id]++;
        if (di.wd === 0) sunCount[e.id]++;
      };
      const qStart = sumQ();
      const remOpen = openDays.filter(x => x >= d).length;

      // 1. a leader on every shift that needs one
      for (const s of auto) {
        if (!s.needLeader || emps.some(e => isLeader(e) && asg(state, e.id, d) === s.id)) continue;
        // prefer the highest rank, and keep kierownik / zastępca on different shifts
        const ranksToday = new Set(emps.filter(x => isLeader(x) && isWork(sm, asg(state, x.id, d))).map(rankOf));
        let best = null, bs = -Infinity;
        for (const x of emps) {
          if (!isLeader(x) || quota[x.id] <= 0 || !canAssign(state, sm, x, d, s.id, di)) continue;
          const top = rankOf(x) < 3, topToday = [...ranksToday].some(r => r < 3);
          const sc = score(x, s.id) + (4 - rankOf(x)) * 40 - (top && topToday ? 60 : 0);
          if (sc > bs) { bs = sc; best = x; }
        }
        if (best) put(best, s.id);
      }
      // 2. minimum staffing, round-robin so any shortage is spread across shifts
      for (let progress = true; progress;) {
        progress = false;
        for (const s of auto) {
          if (countOn(d, s.id) >= required(s, di, autoBase)) continue;
          const e = pick(s.id);
          if (e) { put(e, s.id); progress = true; }
        }
      }
      // 3. extra people to keep pace with everyone's monthly hours
      let need = Math.floor(qStart / remOpen) - (qStart - sumQ());
      const cands = emps.filter(e => quota[e.id] > 0 && !cell(state, e.id, d)).sort((a, b) => urg(b) - urg(a));
      for (const e of cands) {
        const u = urg(e);
        if (u < 1 && (need <= 0 || wantsOff(e, d))) continue;
        let best = null, bs = -Infinity;
        for (const s of auto) {
          if (!canAssign(state, sm, e, d, s.id, di)) continue;
          const sc = score(e, s.id) - (countOn(d, s.id) / Math.max(1, required(s, di, autoBase))) * 150;
          if (sc > bs) { bs = sc; best = s; }
        }
        if (best) { put(e, best.id); need--; }
      }
    });

    // 4. repair: anyone still short of hours gets shifts on the least-staffed days
    for (const e of emps) {
      for (let guard = 0; quota[e.id] > 0 && guard < 40; guard++) {
        let best = null, bs = -Infinity;
        for (const d of days) {
          const di = info[d];
          for (const s of auto) {
            if (!canAssign(state, sm, e, d, s.id, di)) continue;
            const sc = -(countOn(d, s.id) / Math.max(1, required(s, di, autoBase))) * 100 +
              (patternShift(e, d) === s.id ? 50 : 0) - (wantsOff(e, d) ? 500 : 0) + rnd();
            if (sc > bs) { bs = sc; best = [d, s.id]; }
          }
        }
        if (!best) break;
        setCell(state, e.id, best[0], { a: best[1] });
        quota[e.id]--;
      }
    }
    // 5. improve: move a person's shift from an over-staffed day to an under-staffed one
    //    (hours stay the same). Also used to get a leader onto every shift.
    const hasLeaders = emps.some(isLeader);
    const leadersOn = (d, id) => emps.filter(e => isLeader(e) && asg(state, e.id, d) === id).length;
    const surplus = (d, id) => countOn(d, id) - required(sm[id], info[d], autoBase);
    const removable = (e, d2) => {
      const c = cell(state, e.id, d2);
      if (!c || c.lock || !sm[c.a] || surplus(d2, c.a) <= 0) return false;
      return !(isLeader(e) && sm[c.a].needLeader && hasLeaders && leadersOn(d2, c.a) <= 1);
    };
    const tryMove = (needLeaderOnly, allowRequests) => {
      for (const d of days) {
        if (!info[d].open) continue;
        for (const s of auto) {
          const needPeople = surplus(d, s.id) < 0;
          const needLeader = s.needLeader && hasLeaders && !leadersOn(d, s.id);
          if (needLeaderOnly ? !needLeader : !needPeople) continue;
          for (const e of emps) {
            if (needLeaderOnly && !isLeader(e)) continue;
            if (!allowRequests && wantsOff(e, d)) continue;
            const here = cell(state, e.id, d);
            if (here && !removable(e, d)) continue;
            for (const d2 of [d, ...days.filter(x => x !== d)]) {
              if (d2 === d ? !here : (here || !removable(e, d2))) continue;
              const old = cell(state, e.id, d2);
              setCell(state, e.id, d2, null);
              if (canAssign(state, sm, e, d, s.id, info[d])) { setCell(state, e.id, d, { a: s.id }); return true; }
              setCell(state, e.id, d2, old);
            }
          }
        }
      }
      return false;
    };
    for (let i = 0; i < 300; i++) {
      if (!(tryMove(false, false) || tryMove(true, false) || tryMove(false, true) || tryMove(true, true))) break;
    }
    // 6. swap days between two people (hours and staffing stay the same) to fix
    //    broken day-off requests and shifts without a leader.
    const swap = (e, dFrom, x, dTo) => {
      const ca = cell(state, e.id, dFrom), cb = cell(state, x.id, dTo);
      if (!ca || !cb || ca.lock || cb.lock || !sm[ca.a] || !sm[cb.a]) return false;
      if (cell(state, e.id, dTo) || cell(state, x.id, dFrom) || wantsOff(e, dTo) || wantsOff(x, dFrom)) return false;
      const a = ca.a, b = cb.a;
      const leaderOk = (d, id, leaving, coming) => !(sm[id].needLeader && hasLeaders && isLeader(leaving) && !isLeader(coming) && leadersOn(d, id) <= 1);
      if (!leaderOk(dFrom, a, e, x) || !leaderOk(dTo, b, x, e)) return false;
      setCell(state, e.id, dFrom, null); setCell(state, x.id, dTo, null);
      if (canAssign(state, sm, e, dTo, b, info[dTo])) {
        setCell(state, e.id, dTo, { a: b });
        if (canAssign(state, sm, x, dFrom, a, info[dFrom])) { setCell(state, x.id, dFrom, { a }); return true; }
        setCell(state, e.id, dTo, null);
      }
      setCell(state, e.id, dFrom, ca); setCell(state, x.id, dTo, cb);
      return false;
    };
    const fixRequest = (e, d) => {
      for (const x of emps) {
        if (x === e) continue;
        for (const d2 of days) if (d2 !== d && swap(e, d, x, d2)) return true;
      }
      return false;
    };
    const fixLeader = (d, s) => {
      for (const x of emps) {
        if (isLeader(x) || asg(state, x.id, d) !== s.id) continue;
        for (const L of emps) {
          if (!isLeader(L) || cell(state, L.id, d)) continue;
          for (const d2 of days) if (d2 !== d && asg(state, L.id, d2) && swap(x, d, L, d2)) return true;
        }
      }
      return false;
    };
    for (let round = 0; round < 3; round++) {
      let changed = false;
      for (const e of emps) for (const d of days) {
        if (wantsOff(e, d) && isWork(sm, asg(state, e.id, d)) && fixRequest(e, d)) changed = true;
      }
      for (const d of days) {
        if (!info[d].open) continue;
        for (const s of auto) {
          if (s.needLeader && hasLeaders && countOn(d, s.id) && !leadersOn(d, s.id) && fixLeader(d, s)) changed = true;
        }
      }
      if (!changed) break;
    }

    if (state.settings.labelOffDays) labelOffDays(state, y, m);
    return { short: emps.filter(e => quota[e.id] > 0).map(e => ({ name: e.name, shifts: quota[e.id] })) };
  }

  // ---------- day-off labels ----------
  // Fills empty open days with the right day-off type. Manual (locked) cells are kept.
  //  1. each worked Sunday   -> nearest free day within ±6 days = WN
  //  2. each Saturday holiday -> one free day (nearest, Mon–Fri preferred) = WŚ
  //  3. each worked Saturday -> nearest free day, same week preferred = WS
  //  4. every other free open day = W
  function labelOffDays(state, y, m) {
    const sm = shiftMap(state), days = monthDays(y, m);
    const hol = yearInfo(y).hol;
    for (const e of state.employees) {
      for (const d of days) { const c = cell(state, e.id, d); if (c && !c.lock && isOff(c.a)) setCell(state, e.id, d, null); }
      const free = new Set(days.filter(d => dayInfo(state, d).open && !cell(state, e.id, d)));
      const take = (from, maxDist, id, sameWeekFirst) => {
        let best = null, bs = Infinity;
        for (const d of free) {
          const dist = Math.abs(dayNum(d) - dayNum(from));
          if (dist > maxDist) continue;
          let sc = dist * 2 + (dayNum(d) < dayNum(from) ? 1 : 0) + (weekday(d) === 6 ? 5 : 0);
          if (sameWeekFirst && weekStart(d) !== weekStart(from)) sc += 100;
          if (sc < bs) { bs = sc; best = d; }
        }
        if (best) { free.delete(best); setCell(state, e.id, best, { a: id }); }
        return best;
      };
      for (const d of days) if (weekday(d) === 0 && isWork(sm, asg(state, e.id, d))) take(d, 6, 'WN');
      for (const d of days) if (weekday(d) === 6 && hol[d]) take(d, 40, 'WSW', true);
      for (const d of days) if (weekday(d) === 6 && isWork(sm, asg(state, e.id, d))) take(d, 40, 'WS', true);
      for (const d of free) setCell(state, e.id, d, { a: 'W' });
    }
  }

  // ---------- validation ----------
  // Levels: law (Kodeks pracy) > staff (obsada) > constraint (employee settings) > request.
  function validate(state, y, m) {
    const sm = shiftMap(state), days = monthDays(y, m), auto = state.shifts.filter(s => s.auto);
    const autoBase = autoStaffing(state, y, m), norm = monthNorm(y, m);
    const issues = [], byCell = {}, byDay = {}, byEmp = {}, stats = {};
    const add = (lvl, msg, e, d) => {
      const it = { lvl, msg, emp: e ? e.id : null, name: e ? e.name : null, date: d || null };
      issues.push(it);
      const key = e && d ? `${e.id}|${d}` : null;
      if (key) (byCell[key] = byCell[key] || []).push(it);
      else if (d) (byDay[d] = byDay[d] || []).push(it);
      else if (e) (byEmp[e.id] = byEmp[e.id] || []).push(it);
    };
    const WDN = ['niedziele', 'poniedziałki', 'wtorki', 'środy', 'czwartki', 'piątki', 'soboty'];

    for (const e of state.employees) {
      let hours = 0, sat = 0, sun = 0, shifts = 0;
      const mc = maxConsec(state, e);
      for (const d of days) {
        const a = asg(state, e.id, d), di = dayInfo(state, d), r = req(state, e.id, d);
        if (a === 'WN') {
          let sun = false;
          for (let k = -6; k <= 6; k++) { const x = addDays(d, k); if (weekday(x) === 0 && isWork(sm, asg(state, e.id, x))) sun = true; }
          if (!sun) add('constraint', `${offCode(state, 'WN')} (wolne za niedzielę), ale w ciągu 6 dni nie ma przepracowanej niedzieli`, e, d);
        }
        if (!isWork(sm, a)) {
          if (r && r.type === 'shift' && a !== 'U' && a !== 'L4') add('request', `prosił(a) o zmianę ${sm[r.shift] ? sm[r.shift].code : '?'}`, e, d);
          continue;
        }
        const s = sm[a];
        hours += +s.hours || 0; shifts++;
        if (di.wd === 6) sat++;
        if (di.wd === 0) sun++;
        if (di.holiday) add('law', `praca w święto (${di.holiday}) – sklep powinien być zamknięty`, e, d);
        else if (!di.open) add('constraint', 'praca w dniu, gdy sklep jest zamknięty', e, d);
        const p = addDays(d, -1), ap = asg(state, e.id, p);
        if (isWork(sm, ap)) for (const msg of pairIssues(sm, p, ap, d, a)) add('law', msg, e, d);
        if (!allowedShift(e, a)) add('constraint', `zmiana ${s.code} nie jest dozwolona dla tej osoby`, e, d);
        if ((+s.hours || 0) > dayLen(e)) add('law', e.protect === 'niepeln'
          ? `zmiana liczona jako ${s.hours} h – osoba z niepełnosprawnością może pracować maks. 7 h dziennie`
          : `zmiana liczona jako ${s.hours} h – ponad 8 h dziennie to nadgodziny`, e, d);
        const nm = e.protect ? nightMinutes(state, sm, d, a) : 0;
        if (nm > 0) {
          const txt = `${fmtH(nm)} w porze nocnej (od ${state.settings.nightStart || '22:00'})`;
          if (e.protect === 'rodzic8') add('constraint', `${txt} – rodzic dziecka do 8 lat: praca w nocy tylko za jego zgodą`, e, d);
          else add('law', `${txt} – ${e.protect === 'ciaza' ? 'kobiecie w ciąży' : 'osobie z niepełnosprawnością'} nie wolno pracować w nocy`, e, d);
        }
        if (di.closeAt && toMin(s.start) >= toMin(di.closeAt)) add('constraint', `Wielka Sobota – sklep czynny do ${di.closeAt}`, e, d);
        if (isXmasSunday(d) && xmasSundaysWorked(state, sm, e.id, y) > 2) add('law', 'można pracować najwyżej w 2 z 3 grudniowych niedziel handlowych', e, d);
        if (di.wd === 0 && fourSundaysWorked(state, sm, e.id, d)) add('law', '4 niedziele pracy z rzędu – co najmniej 1 niedziela na 4 tygodnie musi być wolna', e, d);
        if (e.noSundays && di.wd === 0) add('constraint', 'ta osoba nie pracuje w niedziele', e, d);
        if ((e.offWeekdays || []).includes(di.wd)) add('constraint', `ta osoba nie pracuje w ${WDN[di.wd]}`, e, d);
        if (r && r.type === 'off') add('request', 'prosił(a) o wolne', e, d);
        if (r && r.type === 'shift' && r.shift !== a) add('request', `prosił(a) o zmianę ${sm[r.shift] ? sm[r.shift].code : '?'}`, e, d);
        if (!isWork(sm, asg(state, e.id, addDays(d, 1)))) {
          const len = runLength(state, sm, e.id, d);
          if (len > mc) add('constraint', `${len} dni pracy z rzędu (limit: ${mc})`, e, d);
        }
        if (di.wd === 0) { // art. 151(11) KP: day off within 6 days before or after a worked Sunday
          let found = false;
          for (let k = -6; k <= 6 && !found; k++) {
            if (!k) continue;
            const x = addDays(d, k), dx = dayInfo(state, x), ax = asg(state, e.id, x);
            if (dx.wd !== 0 && !dx.holiday && (!ax || isOff(ax))) found = true;
          }
          if (!found) add('law', 'brak dnia wolnego za pracę w niedzielę (w ciągu 6 dni przed lub po)', e, d);
        }
      }
      for (let i = 0; i < 4; i++) {
        const ws = addDays(days[0], 7 * i), g = weeklyRestGap(state, sm, e.id, ws);
        if (g < 35 * 60) add('law', `w tygodniu ${dm(ws)}–${dm(addDays(ws, 6))} brak 35 h nieprzerwanego odpoczynku (najdłużej ${fmtH(g)})`, e, null);
      }
      const absH = absenceHours(state, e, y, m), target = targetHours(state, e, y, m), total = hours + absH;
      if (total > target) add('law', `za dużo godzin: ${total} h przy wymiarze ${target} h (nadgodziny)`, e, null);
      else if (total < target) add('constraint', `brakuje ${target - total} h do wymiaru (${total} z ${target} h)`, e, null);
      const maxSat = +state.settings.maxSaturdays || 0;
      if (maxSat && sat > maxSat) add('constraint', `${sat} pracujące soboty (limit: ${maxSat})`, e, null);
      stats[e.id] = { hours, absH, target, sat, sun, shifts };
    }

    const hasLeaders = state.employees.some(isLeader);
    for (const d of days) {
      const di = dayInfo(state, d);
      if (!di.open) continue;
      for (const s of auto) {
        const on = state.employees.filter(e => asg(state, e.id, d) === s.id), rq = required(s, di, autoBase);
        if (on.length < rq) add('staff', `zmiana ${s.code}: ${on.length} z ${rq} os.`, null, d);
        if (s.needLeader && hasLeaders && on.length && !on.some(isLeader)) add('staff', `zmiana ${s.code}: brak lidera`, null, d);
      }
    }
    return { issues, byCell, byDay, byEmp, stats, autoBase, norm };
  }

  // ---------- sample data (fake people, made-up constraints) ----------
  function sampleState(y, m) {
    // sun: smaller team on trading Sundays
    const sh = (id, code, name, start, end, color, auto, sun) =>
      ({ id, code, name, start, end, hours: 8, color, auto, needLeader: auto, min: { wd: '', sat: '', sun: sun || '' } });
    const shifts = [
      sh('sR', 'R', 'Rano', '06:00', '14:15', '#ffd966', true, '2'),
      sh('sP', 'P', 'Popołudnie', '14:00', '22:15', '#8fc1ff', true, '2'),
      sh('sS', 'S', 'Środek', '10:00', '18:15', '#a8e6a1', false),
      sh('sE', 'E', 'Wcześnie', '05:00', '13:15', '#ffb38a', false),
      sh('sN', 'N', 'Noc – inwentaryzacja', '22:00', '06:00', '#c9a8ff', false),
    ];
    const emp = (id, name, o) => Object.assign({
      id, name, fte: 1, rank: 0, allowed: [], pattern: ['sR', 'sP'], offset: 0,
      maxConsecutive: '', noSundays: false, offWeekdays: [], protect: '', note: '',
    }, o || {});
    // Feasible demo team: everyone full-time, 4 people who can lead a shift,
    // a few constraints that the generator can satisfy without warnings.
    const employees = [
      emp('e1', 'Anna Kowalska', { rank: 1, offset: 0, note: 'kierownik' }),
      emp('e2', 'Tomasz Nowak', { rank: 2, offset: 1, note: 'zastępca' }),
      emp('e3', 'Katarzyna Wiśniewska', { rank: 3, offset: 0 }),
      emp('e4', 'Piotr Wójcik', { rank: 3, offset: 1 }),
      emp('e5', 'Magdalena Kamińska', { offset: 0 }),
      emp('e6', 'Michał Lewandowski', { allowed: ['sR'], pattern: ['sR'], note: 'tylko poranne zmiany' }),
      emp('e7', 'Agnieszka Zielińska', { maxConsecutive: 4, offset: 1, note: 'max 4 dni pracy z rzędu' }),
      emp('e8', 'Krzysztof Szymański', { offset: 0 }),
      emp('e9', 'Joanna Woźniak', { offset: 1 }),
      emp('e10', 'Paweł Dąbrowski', { noSundays: true, offset: 1, note: 'nie pracuje w niedziele' }),
    ];
    const state = { version: 1, settings: { maxConsecutive: 6, labelOffDays: false, nightStart: '22:00', maxSaturdays: '', offCodes: {} }, shifts, employees, cells: {}, req: {}, days: {}, ui: {} };
    // demo: Anna on holiday Mon-Fri of the 2nd week, Piotr asks for a day off
    let mon = iso(y, m, 1);
    while (weekday(mon) !== 1) mon = addDays(mon, 1);
    mon = addDays(mon, 7);
    for (let i = 0; i < 5; i++) setCell(state, 'e1', addDays(mon, i), { a: 'U', lock: true });
    setReq(state, 'e4', addDays(mon, 8), { type: 'off' }); // Tuesday of the 3rd week
    return state;
  }

  const api = {
    iso, addDays, weekday, monthDays, weekIndex, weekStart, dayNum, dm, mod,
    easter, holidays, tradingSundays, dayInfo, monthNorm,
    ABSENCE, OFF, PROTECT, isOff, offCode, reservedCodes, labelOffDays, RANKS, rankOf, isLeader, shiftMap, cell, asg, req, setCell, setReq, isWork, patternShift,
    targetHours, targetShifts, absenceHours, autoStaffing, required,
    generate, validate, sampleState,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof window !== 'undefined' ? window : this);
