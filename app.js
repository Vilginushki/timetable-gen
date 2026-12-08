/* GrafikGen UI. Everything stays in this browser (localStorage). No network calls. */
(function () {
  'use strict';
  const E = window.Engine;
  const KEY = 'grafikgen.v1';
  const WD = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So'];
  const WD_LONG = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
  const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
  const MONTHS_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  const FTE = [[1, 'pełny etat'], [0.875, '7/8 etatu'], [0.75, '3/4 etatu'], [0.5, '1/2 etatu'], [0.25, '1/4 etatu']];
  const LV = {
    law: ['Prawo pracy', 'Te rzeczy trzeba poprawić.'],
    staff: ['Obsada zmian', 'Za mało osób albo brak lidera.'],
    constraint: ['Ustawienia pracowników i godziny', ''],
    request: ['Prośby pracowników', 'Nie udało się spełnić tych próśb.'],
  };
  const $ = s => document.querySelector(s);
  // One small icon set: 24px grid, 2px round stroke, currentColor.
  const ICONS = {
    chevL: 'M15 18l-6-6 6-6', chevR: 'M9 18l6-6-6-6',
    spark: 'M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6zM19 16v4M17 18h4',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1', download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
    print: 'M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z', tag: 'M3 4v7l9.5 9.5 8-8L11 3H4zM7.5 7.5h.01',
    up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M18 13l-6 6-6-6',
    alert: 'M12 4L2.5 20h19zM12 10v4M12 17h.01', check: 'M5 12.5l4.5 4.5L19 7',
    save: 'M5 4h11l3 3v13H5zM8 4v5h7M8 20v-6h8v6', folder: 'M3 6h6l2 2h10v11H3z',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5V12l3 2',
    undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11', hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5v-6a1.5 1.5 0 0 1 3 0v6M14 10.5v-4a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-.5a6 6 0 0 1-5.2-3l-1.8-3.2a1.5 1.5 0 0 1 2.6-1.5L8 14',
    cal: 'M4 6h16v14H4zM4 10h16M9 3.5v4M15 3.5v4', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14',
  };
  const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${ICONS[n]}"/></svg>`;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => p + Math.random().toString(36).slice(2, 9);
  const offIds = () => state.settings.labelOffDays ? Object.keys(E.OFF) : ['W'];
  const fmtDay = d => `${+d.slice(8)} ${MONTHS_GEN[+d.slice(5, 7) - 1]} (${WD_LONG[E.weekday(d)]})`;

  // ---------- state ----------
  const now = new Date();
  let cur = { y: now.getFullYear(), m: now.getMonth() + 2 };
  if (cur.m > 12) { cur.m = 1; cur.y++; }
  let state = null, firstRun = false;
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* ignore */ }
  if (!state || !Array.isArray(state.shifts)) { state = E.sampleState(cur.y, cur.m); firstRun = true; }
  normalize();
  if (state.ui && state.ui.cur) cur = state.ui.cur;
  let view = (state.ui && state.ui.view) || 'grafik';
  let popCtx = null;
  let drawerEmp = null; // id of the employee shown in the side panel (Grafik view)

  function normalize() {
    state.cells = state.cells || {}; state.req = state.req || {}; state.days = state.days || {};
    state.settings = Object.assign({ maxConsecutive: 6, labelOffDays: false, nightStart: '22:00', maxSaturdays: '', offCodes: {} }, state.settings || {});
    state.ui = state.ui || {};
    for (const e of state.employees || []) if (e.rank == null) { e.rank = e.leader ? 2 : 0; delete e.leader; }
  }
  function save() {
    state.ui = Object.assign(state.ui || {}, { cur, view });
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast('Nie udało się zapisać danych w przeglądarce.'); }
  }
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3500);
  }

  // ---------- rendering ----------
  // Attributes that identify a form control inside the side panel, used to keep focus across re-renders.
  const FOCUS_KEYS = ['data-f', 'data-pat', 'data-allowed', 'data-offwd', 'data-act'];
  function focusKey(el) {
    if (!el || !el.closest || !el.closest('#drawer')) return null;
    for (const k of FOCUS_KEYS) if (el.hasAttribute(k)) return `[${k}="${el.getAttribute(k)}"]`;
    return null;
  }

  function render() {
    document.querySelectorAll('.top nav button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
    closePop();
    const fk = focusKey(document.activeElement);
    const main = $('#main');
    if (view === 'grafik') main.innerHTML = viewGrafik();
    else if (view === 'pracownicy') main.innerHTML = viewEmployees();
    else if (view === 'zmiany') main.innerHTML = viewShifts();
    else main.innerHTML = viewSettings();
    renderDrawer(fk);
  }

  function renderDrawer(fk) {
    const dr = $('#drawer'), e = state.employees.find(x => x.id === drawerEmp);
    if (view !== 'grafik' || !e) {
      drawerEmp = null; dr.hidden = true; dr.innerHTML = ''; document.body.classList.remove('has-drawer');
      return;
    }
    const scroll = dr.scrollTop;
    dr.innerHTML = drawerView(e);
    dr.hidden = false; document.body.classList.add('has-drawer');
    dr.scrollTop = scroll;
    if (fk) { const el = dr.querySelector(fk); if (el) el.focus({ preventScroll: true }); }
  }

  function openDrawer(id, selectName) {
    const first = !drawerEmp;
    drawerEmp = id; closePop(); render();
    const dr = $('#drawer');
    if (first) dr.classList.add('enter'), setTimeout(() => dr.classList.remove('enter'), 250);
    const name = dr.querySelector('[data-f="name"]');
    if (name) { name.focus({ preventScroll: true }); if (selectName) name.select(); }
  }

  function closeDrawer() {
    const id = drawerEmp;
    drawerEmp = null; render();
    const btn = id && document.querySelector(`[data-open-emp="${id}"]`);
    if (btn) btn.focus({ preventScroll: true });
  }

  function drawerView(e) {
    const { y, m } = cur, v = E.validate(state, y, m), st = v.stats[e.id];
    const days = E.monthDays(y, m), sm = E.shiftMap(state);
    const planned = days.some(d => E.isWork(sm, E.asg(state, e.id, d)));
    const iss = [...(v.byEmp[e.id] || []), ...days.flatMap(d => v.byCell[`${e.id}|${d}`] || [])];
    const i = state.employees.indexOf(e), total = st.hours + st.absH;
    let h = `<div class="drawer-in" data-emp="${e.id}">
      <div class="drawer-head">
        <input type="text" class="big" data-f="name" value="${esc(e.name)}" aria-label="Imię i nazwisko">
        <button class="btn icon" data-act="drawerClose" aria-label="Zamknij panel">${icon('x')}</button>
      </div>
      <p class="drawer-sum">${MONTHS[m - 1]} ${y}: <b>${total} z ${st.target} h</b> · pracujące soboty: <b>${st.sat}</b></p>`;
    if (planned && iss.length) {
      h += `<ul class="drawer-iss">${iss.map(it => `<li><button class="link" data-goto="${esc(e.id + '|' + (it.date || ''))}">${it.date ? `<b>${esc(fmtDay(it.date))}</b>: ` : ''}${esc(it.msg)}</button></li>`).join('')}</ul>`;
    } else if (planned) {
      h += `<p class="ok">${icon('check')} Bez uwag w tym miesiącu.</p>`;
    }
    h += empFields(e);
    h += `<div class="drawer-foot">
        <button class="btn small" data-act="empUp" ${i ? '' : 'disabled'}>${icon('up')}Wyżej</button>
        <button class="btn small" data-act="empDown" ${i < state.employees.length - 1 ? '' : 'disabled'}>${icon('down')}Niżej</button>
        <button class="btn small danger" data-act="empDel">Usuń pracownika</button>
      </div>
    </div>`;
    return h;
  }

  function cellView(e, d, di, sm, v) {
    const c = E.cell(state, e.id, d), r = E.req(state, e.id, d), iss = v.byCell[`${e.id}|${d}`] || [];
    const cls = ['c']; let txt = '', style = '';
    if (c) {
      if (sm[c.a]) { txt = sm[c.a].code; style = `background:${sm[c.a].color}`; }
      else if (E.isOff(c.a)) { txt = E.offCode(state, c.a); cls.push('off'); }
      else if (c.a === 'U' || c.a === 'L4') { txt = c.a; cls.push('abs'); }
      else txt = '?';
      if (c.lock && c.a !== 'U' && c.a !== 'L4') cls.push('lock');
    }
    if (!di.open && !style) cls.push('closed');
    if (iss.length) cls.push(iss.some(i => i.lvl === 'law') ? 'wlaw' : 'wother');
    let rq = '';
    if (r) rq = r.type === 'off' ? '<span class="rq-off" aria-hidden="true"></span>' : `<span class="rq">→${esc(sm[r.shift] ? sm[r.shift].code : '?')}</span>`;
    const title = [
      c && E.isOff(c.a) ? E.OFF[c.a].name : '',
      c && c.lock && sm[c.a] ? 'Ustawione ręcznie' : '',
      r ? (r.type === 'off' ? 'Prośba: wolne' : 'Prośba: zmiana ' + (sm[r.shift] ? sm[r.shift].code : '')) : '',
      ...iss.map(i => '• ' + i.msg),
    ].filter(Boolean).join('\n');
    return `<td class="${cls.join(' ')}" style="${style}" data-e="${e.id}" data-d="${d}" title="${esc(title)}">${esc(txt)}${rq}</td>`;
  }

  function viewGrafik() {
    const { y, m } = cur, days = E.monthDays(y, m), sm = E.shiftMap(state);
    const v = E.validate(state, y, m), auto = state.shifts.filter(s => s.auto);
    // Empty month: staffing/hours warnings are just noise until something is planned.
    const empty = !state.employees.some(e => days.some(d => E.isWork(sm, E.asg(state, e.id, d))));
    const exp = state.ui.exp || 'code';
    let h = '';
    if (firstRun) h += `<div class="banner">To są <b>przykładowe dane</b> (wymyśleni pracownicy), żeby było widać, jak to działa. Kliknij <b>Generuj grafik</b>. Własnych pracowników wpiszesz w zakładce <b>Pracownicy</b>, a przykładowe dane usuniesz w <b>Ustawieniach</b>.</div>`;
    h += `<section class="toolbar">
      <div class="monthnav">
        <button class="btn icon" data-act="prev" aria-label="Poprzedni miesiąc">${icon('chevL')}</button>
        <h2>${MONTHS[m - 1]} ${y}</h2>
        <button class="btn icon" data-act="next" aria-label="Następny miesiąc">${icon('chevR')}</button>
      </div>
      <div class="actions">
        <button class="btn primary" data-act="generate">${icon('spark')}Generuj grafik</button>
        <button class="btn" data-act="copy" title="Skopiuj tabelę i wklej w Excelu (Ctrl+V)">${icon('copy')}Kopiuj do Excela</button>
        <button class="btn" data-act="csv">${icon('download')}Pobierz plik</button>
        <select id="expMode" aria-label="Co wpisać w komórkach przy kopiowaniu">
          <option value="code" ${exp === 'code' ? 'selected' : ''}>kody zmian (R, P…)</option>
          <option value="hours" ${exp === 'hours' ? 'selected' : ''}>godziny (06:00-14:15)</option>
        </select>
        <button class="btn" data-act="print">${icon('print')}Drukuj</button>
        ${state.settings.labelOffDays ? '<button class="btn" data-act="labelOff" title="Wpisz w puste dni rodzaj dnia wolnego: za niedzielę, za sobotę, za święto w sobotę">' + icon('tag') + 'Oznacz dni wolne</button>' : ''}
        <button class="btn danger" data-act="clearMonth">Wyczyść</button>
      </div>
    </section>
    <p class="info">Wymiar czasu pracy w tym miesiącu: <b>${v.norm.hours} h</b> (${v.norm.days} dni po 8 h) na pełny etat ·
      obsada automatyczna: <b>${v.autoBase}</b> os. na zmianę (zmienisz w zakładce Zmiany)</p>
    ${deadlineNote()}
    <h2 class="print-title">Grafik – ${MONTHS[m - 1]} ${y}</h2>`;

    h += `<div class="gridwrap"><table class="grid"><thead><tr><th class="name">Pracownik</th>`;
    const infos = {};
    for (const d of days) {
      const di = infos[d] = E.dayInfo(state, d), dIss = empty ? [] : v.byDay[d] || [];
      const cls = ['day'];
      if (!di.open) cls.push('closed');
      if (di.holiday) cls.push('hol');
      if (di.wd === 6) cls.push('sat');
      if (di.wd === 0) cls.push('sun');
      const title = [di.holiday, di.trading ? 'Niedziela handlowa' : '', di.open ? '' : 'Sklep zamknięty',
        di.overridden ? '(zmienione ręcznie)' : '', ...dIss.map(i => '• ' + i.msg), 'Kliknij, aby otworzyć/zamknąć sklep w tym dniu'].filter(Boolean).join('\n');
      h += `<th class="${cls.join(' ')}" data-day="${d}" title="${esc(title)}"><div class="dn">${+d.slice(8)}</div><div class="dw">${WD[di.wd]}</div>${di.trading ? '<div class="tag">handl.</div>' : ''}${dIss.length ? `<div class="tag w">${icon('alert')}</div>` : ''}</th>`;
    }
    h += `<th class="sum" title="Przepracowane godziny (z urlopem) / wymiar">Godz.</th><th class="sum" title="Liczba pracujących sobót">Sob.</th></tr></thead><tbody>`;
    for (const e of state.employees) {
      const st = v.stats[e.id], eIss = v.byEmp[e.id] || [];
      const sub = [E.isLeader(e) ? E.RANKS[E.rankOf(e)] : '', e.protect ? E.PROTECT[e.protect] : '', +e.fte !== 1 ? (FTE.find(f => f[0] === +e.fte) || [0, e.fte + ' etatu'])[1] : ''].filter(Boolean).join(' · ');
      h += `<tr class="${!empty && eIss.some(i => i.lvl === 'law') ? 'empwarn' : ''}"><th class="name${e.id === drawerEmp ? ' sel' : ''}" title="${esc(eIss.map(i => '• ' + i.msg).join('\n'))}"><button class="nm-link" data-open-emp="${e.id}">${esc(e.name)}${sub ? `<span class="nm-sub">${esc(sub)}</span>` : ''}</button></th>`;
      for (const d of days) h += cellView(e, d, infos[d], sm, v);
      const total = st.hours + st.absH;
      h += `<td class="sum ${total !== st.target && !empty ? 'bad' : ''}">${total}/${st.target}</td><td class="sum">${st.sat}</td></tr>`;
    }
    h += `<tr class="addrow"><th class="name"><button class="btn small" data-act="addEmp">${icon('plus')}Dodaj pracownika</button></th><td colspan="${days.length + 2}">${state.employees.length ? '' : 'Brak pracowników – dodaj pierwszą osobę.'}</td></tr>`;
    h += `</tbody><tfoot>`;
    for (const s of auto) {
      h += `<tr><th class="name">obsada ${esc(s.code)}</th>`;
      for (const d of days) {
        const di = infos[d];
        if (!di.open) { h += '<td></td>'; continue; }
        const n = state.employees.filter(e => E.asg(state, e.id, d) === s.id).length, rq = E.required(s, di, v.autoBase);
        h += `<td class="${n < rq && !empty ? 'short' : ''}" title="${n} z ${rq} wymaganych">${n}</td>`;
      }
      h += `<td colspan="2"></td></tr>`;
    }
    h += `</tfoot></table></div>`;

    h += `<div class="legend">${state.shifts.map(s => `<span><span class="sw" style="background:${s.color}">${esc(s.code)}</span>${esc(s.name)} ${s.start}–${s.end}</span>`).join('')}
      ${offIds().map(id => `<span><span class="sw">${esc(E.offCode(state, id))}</span>${E.OFF[id].name}</span>`).join('')}<span><span class="sw" style="background:#e9e4f5">U</span>urlop</span><span><span class="sw" style="background:#e9e4f5">L4</span>chorobowe</span>
      <span class="hint"><span class="mk-lock"></span> zmienione ręcznie (generator tego nie ruszy) · <span class="mk-req"></span> prośba o wolne · czerwona ramka = problem</span></div>`;
    h += empty
      ? `<div class="warns"><p>Grafik na ten miesiąc jest jeszcze pusty. Najpierw wpisz urlopy (U), L4 i prośby, klikając w komórki, a potem kliknij <b>Generuj grafik</b>.</p></div>`
      : warningsView(v);
    return h;
  }

  // art. 129 §3 KP: the timetable must reach employees at least a week before the period starts
  function deadlineNote() {
    const first = E.iso(cur.y, cur.m, 1), dl = E.addDays(first, -7);
    const t = new Date(), today = E.iso(t.getFullYear(), t.getMonth() + 1, t.getDate());
    if (today > first) return '';
    const late = today > dl;
    return `<p class="info" style="${late ? 'color:var(--law)' : ''}">${icon('clock')} Grafik trzeba przekazać pracownikom najpóźniej <b>${fmtDay(dl)}</b> (tydzień przed początkiem miesiąca)${late ? ' – ten termin już minął' : ''}.</p>`;
  }

  function warningsView(v) {
    if (!v.issues.length) return `<div class="warns"><p class="ok">${icon('check')} Brak uwag – grafik spełnia wszystkie zasady.</p></div>`;
    let h = `<div class="warns"><h3>Uwagi do grafiku</h3>`;
    for (const lvl of ['law', 'staff', 'constraint', 'request']) {
      const items = v.issues.filter(i => i.lvl === lvl);
      if (!items.length) continue;
      h += `<details class="lv-${lvl}" ${lvl === 'law' || items.length < 15 ? 'open' : ''}><summary>${LV[lvl][0]} <span class="cnt">${items.length}</span> <span class="hint">${LV[lvl][1]}</span></summary><ul>`;
      for (const i of items) {
        const where = [i.date ? fmtDay(i.date) : '', i.name || ''].filter(Boolean).join(' · ');
        h += `<li><button class="link" data-goto="${esc((i.emp || '') + '|' + (i.date || ''))}">${where ? `<b>${esc(where)}</b>: ` : ''}${esc(i.msg)}</button></li>`;
      }
      h += `</ul></details>`;
    }
    return h + `</div>`;
  }

  // Form fields for one employee – shared by the Pracownicy tab and the side panel.
  function empFields(e) {
    const ws = E.weekStart(E.iso(cur.y, cur.m, 1));
    const opts = (sel) => state.shifts.map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.code)} – ${esc(s.name)}</option>`).join('');
    const pat = e.pattern && e.pattern.length ? e.pattern : [];
    const curIdx = pat.length ? E.mod(E.weekIndex(ws) + (+e.offset || 0), pat.length) : 0;
    const preview = pat.length ? Array.from({ length: 5 }, (_, k) => {
      const d = E.addDays(ws, 7 * k), s = state.shifts.find(x => x.id === E.patternShift(e, d));
      return `od ${E.dm(d)}: <b>${s ? esc(s.code) : '?'}</b>`;
    }).join(' · ') : 'brak rotacji – generator dobierze zmiany sam';
    return `<div class="fields">
          <label>Etat <select data-f="fte">${FTE.map(f => `<option value="${f[0]}" ${+e.fte === f[0] ? 'selected' : ''}>${f[1]}</option>`).join('')}</select></label>
          <label title="Każda z tych ról może prowadzić zmianę. Generator najpierw wybiera kierownika i zastępcę.">Rola <select data-f="rank">${[[0, 'pracownik'], [1, 'kierownik'], [2, 'zastępca'], [3, 'starszy pracownik (może prowadzić zmianę)']].map(r => `<option value="${r[0]}" ${E.rankOf(e) === r[0] ? 'selected' : ''}>${r[1]}</option>`).join('')}</select></label>
          <fieldset><legend>Może pracować na zmianach</legend>
            ${state.shifts.map(s => `<label><input type="checkbox" data-allowed="${s.id}" ${!e.allowed.length || e.allowed.includes(s.id) ? 'checked' : ''}> ${esc(s.code)}</label>`).join('')}
          </fieldset>
          <fieldset><legend>Rotacja (powtarza się co ${pat.length || '–'} tyg.)</legend>
            ${pat.map((p, j) => `<label>tydz. ${j + 1} <select data-pat="${j}">${opts(p)}</select></label>`).join('')}
            <button class="btn small" data-act="patAdd">+ tydzień</button>
            ${pat.length ? '<button class="btn small" data-act="patDel">− tydzień</button>' : ''}
            ${pat.length > 1 ? `<label>tydzień od ${E.dm(ws)} to: <select data-f="offsetSel">${pat.map((_, j) => `<option value="${j}" ${j === curIdx ? 'selected' : ''}>tydz. ${j + 1}</option>`).join('')}</select></label>` : ''}
            <div class="preview">${preview}</div>
          </fieldset>
          <fieldset><legend>Ograniczenia</legend>
            <label>max dni pracy z rzędu <input type="number" min="1" max="14" data-f="maxConsecutive" value="${esc(e.maxConsecutive)}" placeholder="${state.settings.maxConsecutive}"></label>
            <label><input type="checkbox" data-f="noSundays" ${e.noSundays ? 'checked' : ''}> nie pracuje w niedziele</label>
            <div class="preview">nie pracuje w dni:</div>
            ${[1, 2, 3, 4, 5, 6].map(w => `<label><input type="checkbox" data-offwd="${w}" ${(e.offWeekdays || []).includes(w) ? 'checked' : ''}> ${WD[w]}</label>`).join('')}
          </fieldset>
          <label title="Szczególna ochrona z Kodeksu pracy – generator jej przestrzega">Ochrona <select data-f="protect">
            <option value="">brak</option>
            ${Object.keys(E.PROTECT).map(k => `<option value="${k}" ${e.protect === k ? 'selected' : ''}>${E.PROTECT[k]}</option>`).join('')}
          </select></label>
          <label>Notatka <input type="text" data-f="note" value="${esc(e.note)}"></label>
        </div>`;
  }

  function viewEmployees() {
    let h = `<section class="toolbar"><h2 style="text-align:left">Pracownicy (${state.employees.length})</h2>
      <button class="btn primary" data-act="addEmp">+ Dodaj pracownika</button></section>
      <p class="info">Wszystko zapisuje się samo. Dane osoby możesz też zmienić w grafiku – wystarczy kliknąć jej nazwisko. <b>Rotacja</b> to kolejność zmian tydzień po tygodniu, np. tydzień rano, tydzień popołudnie. Generator stara się jej trzymać.</p>`;
    state.employees.forEach((e, i) => {
      h += `<div class="card" data-emp="${e.id}">
        <div class="row">
          <input type="text" class="big" data-f="name" value="${esc(e.name)}" aria-label="Imię i nazwisko">
          <button class="btn small" data-act="empUp" ${i ? '' : 'disabled'} aria-label="Przesuń wyżej">${icon('up')}</button>
          <button class="btn small" data-act="empDown" ${i < state.employees.length - 1 ? '' : 'disabled'} aria-label="Przesuń niżej">${icon('down')}</button>
          <button class="btn small danger" data-act="empDel">Usuń</button>
        </div>
        ${empFields(e)}
      </div>`;
    });
    return h;
  }

  function viewShifts() {
    const base = E.autoStaffing(state, cur.y, cur.m);
    let h = `<section class="toolbar"><h2 style="text-align:left">Zmiany</h2><button class="btn primary" data-act="addShift">+ Dodaj zmianę</button></section>
      <p class="info"><b>Generator</b>: zaznaczone zmiany są układane automatycznie. Pozostałe (np. inwentaryzację) wstawiasz ręcznie, klikając w grafik.<br>
      <b>Minimalna obsada</b>: puste pole = automatycznie (teraz ${base} os., wyliczone z liczby pracowników). <b>Godz.</b> = ile godzin liczy się do wymiaru (np. 8, gdy zmiana trwa 8 h 15 min).</p>
      <div class="tablewrap"><table class="form"><thead><tr>
        <th>Kod</th><th>Nazwa</th><th>Od</th><th>Do</th><th>Godz.</th><th>Kolor</th><th>Generator</th><th>Wymaga lidera</th><th>Min. Pn–Pt</th><th>Min. Sob</th><th>Min. Nd</th><th></th>
      </tr></thead><tbody>`;
    for (const s of state.shifts) {
      h += `<tr data-shift="${s.id}">
        <td><input type="text" class="code" maxlength="3" data-sf="code" value="${esc(s.code)}"></td>
        <td><input type="text" data-sf="name" value="${esc(s.name)}"></td>
        <td><input type="time" data-sf="start" value="${esc(s.start)}"></td>
        <td><input type="time" data-sf="end" value="${esc(s.end)}"></td>
        <td><input type="number" step="0.25" min="0" max="24" data-sf="hours" value="${esc(s.hours)}"></td>
        <td><input type="color" data-sf="color" value="${esc(s.color)}"></td>
        <td><input type="checkbox" data-sf="auto" ${s.auto ? 'checked' : ''}></td>
        <td><input type="checkbox" data-sf="needLeader" ${s.needLeader ? 'checked' : ''}></td>
        ${['wd', 'sat', 'sun'].map(k => `<td><input type="number" min="0" max="50" data-min="${k}" value="${esc(s.min[k])}" placeholder="auto (${base})" ${s.auto ? '' : 'disabled'}></td>`).join('')}
        <td><button class="btn small danger" data-act="shiftDel">Usuń</button></td>
      </tr>`;
    }
    return h + `</tbody></table></div>`;
  }

  function viewSettings() {
    return `<div class="settings">
      <section><h3>Ogólne</h3>
        <p><label>Max dni pracy z rzędu (domyślnie dla wszystkich): <input type="number" min="1" max="14" id="setMaxC" value="${state.settings.maxConsecutive}"></label><br>
        <span class="hint">Prawo nie podaje takiego limitu wprost – wynika on z 35 h odpoczynku w tygodniu. To ustawienie sklepu.</span></p>
        <p><label>Max pracujących sobót w miesiącu na osobę: <input type="number" min="0" max="5" style="width:7rem" id="setMaxSat" value="${esc(state.settings.maxSaturdays)}" placeholder="bez limitu"></label><br>
        <span class="hint">Też nie wynika z prawa – puste pole = bez limitu.</span></p>
        <p><label>Pora nocna zaczyna się o: <input type="time" id="setNight" value="${esc(state.settings.nightStart)}"></label> (trwa 8 h)<br>
        <span class="hint">Wpisz godzinę z regulaminu pracy sklepu (między 21:00 a 23:00). Ważne dla osób w ciąży i z niepełnosprawnością.</span></p>
      </section>
      <section><h3>Dni wolne</h3>
        <label><input type="checkbox" id="setLabelOff" ${state.settings.labelOffDays ? 'checked' : ''}> Rozróżniaj rodzaje dni wolnych (jeśli wasz system tego wymaga)</label>
        <p class="hint">Wyłączone: dni wolne zostają puste, a do wyboru jest tylko „W”. Przepisy są sprawdzane tak samo.</p>
        <div ${state.settings.labelOffDays ? '' : 'hidden'}>
        <ul class="hint">
          <li><b>wolne za niedzielę</b> – za każdą przepracowaną niedzielę, w ciągu 6 dni przed lub po niej</li>
          <li><b>wolne za sobotę</b> – za każdą przepracowaną sobotę (5-dniowy tydzień pracy), najlepiej w tym samym tygodniu</li>
          <li><b>wolne za święto w sobotę</b> – gdy święto wypada w sobotę, każdy dostaje jeden dodatkowy dzień wolny</li>
          <li><b>wolne</b> – pozostałe dni wolne</li>
        </ul>
        <p>Skróty (wpisz takie, jakich używacie w systemie):</p>
        ${Object.keys(E.OFF).map(id => `<label style="display:inline-flex;gap:.4rem;align-items:center;margin:0 1rem .4rem 0">${E.OFF[id].name} <input type="text" class="code" maxlength="4" style="width:4rem;text-align:center;font-weight:700" data-offcode="${id}" value="${esc(E.offCode(state, id))}"></label>`).join('')}
        </div>
      </section>
      <section><h3>Gdzie są dane?</h3>
        <p>Wszystko jest zapisane <b>tylko w tej przeglądarce, na tym komputerze</b>. Nic nie jest wysyłane do internetu.
        Jeśli wyczyścisz dane przeglądarki albo zmienisz komputer, dane znikną. Dlatego co jakiś czas zrób kopię zapasową.</p>
        <button class="btn primary" data-act="backup">${icon('save')}Zapisz kopię zapasową do pliku</button>
        <button class="btn" data-act="restore">${icon('folder')}Wczytaj kopię z pliku</button>
      </section>
      <section><h3>Dane przykładowe</h3>
        <button class="btn" data-act="sample">Wczytaj przykładowe dane</button>
        <button class="btn danger" data-act="wipe">Usuń wszystko i zacznij od zera</button>
      </section>
      <section><h3>Co sprawdza program</h3>
        <ul>
          <li>wymiar czasu pracy w miesiącu (8 h × dni robocze, minus święta; za święto w sobotę też minus 8 h); dla części etatu proporcjonalnie</li>
          <li>11 godzin odpoczynku między zmianami</li>
          <li>doba pracownicza: nie wolno zacząć pracy wcześniej niż dzień wcześniej (np. popołudnie, a następnego dnia rano)</li>
          <li>35 godzin nieprzerwanego odpoczynku w każdym tygodniu (tygodnie liczone od 1. dnia miesiąca)</li>
          <li>zmiana dłuższa niż 8 h (to już nadgodziny)</li>
          <li>co najmniej 1 wolna niedziela na 4 tygodnie</li>
          <li>najwyżej 2 z 3 grudniowych niedziel handlowych na osobę</li>
          <li>Wielka Sobota – sklep czynny do 14:00</li>
          <li>kobieta w ciąży: bez pracy w nocy i nadgodzin · niepełnosprawność: maks. 7 h dziennie, bez pracy w nocy · rodzic dziecka do 8 lat: praca w nocy tylko za zgodą</li>
          <li>grafik trzeba przekazać pracownikom tydzień przed początkiem miesiąca</li>
          <li>święta (sklep zamknięty, od 2025 także Wigilia) i niedziele handlowe</li>
          <li>dzień wolny za pracę w niedzielę (w ciągu 6 dni przed lub po)</li>
          <li>dni wolne za soboty i za święto w sobotę (gdy włączone rozróżnianie dni wolnych)</li>
          <li>obsada każdej zmiany i lider na zmianie</li>
          <li>ustawienia pracowników: dozwolone zmiany, dni bez pracy, max dni z rzędu, prośby</li>
        </ul>
        <p class="hint">Okres rozliczeniowy: 1 miesiąc. Urlop i L4 liczą się jako 8 h × etat (7 h przy niepełnosprawności) w dniu otwarcia sklepu. Program pomaga, ale nie zastępuje kadr. W razie wątpliwości warto sprawdzić z działem kadr.</p>
      </section>
    </div>`;
  }

  // ---------- popover ----------
  function openPop(anchor, html, ctx) {
    const pop = $('#pop');
    pop.innerHTML = html; pop.hidden = false; popCtx = ctx;
    const r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left = Math.min(r.left, window.innerWidth - pw - 8), top = r.bottom + 4;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 4);
    pop.style.left = Math.max(8, left) + 'px'; pop.style.top = top + 'px';
    const first = pop.querySelector('button'); if (first) first.focus({ preventScroll: true });
  }
  function closePop() { const p = $('#pop'); if (p) { p.hidden = true; p.innerHTML = ''; } popCtx = null; }

  function openCellPop(td) {
    const e = state.employees.find(x => x.id === td.dataset.e), d = td.dataset.d;
    const c = E.cell(state, e.id, d), r = E.req(state, e.id, d), di = E.dayInfo(state, d);
    const v = E.validate(state, cur.y, cur.m), iss = v.byCell[`${e.id}|${d}`] || [];
    const curA = c ? c.a : null;
    let h = `<div class="pophead"><b>${esc(e.name)}</b><br>${fmtDay(d)}${di.holiday ? ` – <b>${esc(di.holiday)}</b>` : ''}${!di.open ? ' – sklep zamknięty' : ''}</div>`;
    if (iss.length) h += `<ul class="issues">${iss.map(i => `<li>${esc(i.msg)}</li>`).join('')}</ul>`;
    h += `<div class="popsec">Wstaw</div><div class="popgrid">`;
    for (const s of state.shifts) h += `<button class="pbtn ${curA === s.id ? 'cur' : ''}" style="background:${s.color}" data-set="${s.id}"><b>${esc(s.code)}</b><small>${s.start}–${s.end}</small></button>`;
    for (const id of offIds()) h += `<button class="pbtn ${curA === id ? 'cur' : ''}" data-set="${id}"><b>${esc(E.offCode(state, id))}</b><small>${E.OFF[id].name}</small></button>`;
    h += `
      <button class="pbtn ${curA === 'U' ? 'cur' : ''}" data-set="U" style="background:#e9e4f5"><b>U</b><small>urlop</small></button>
      <button class="pbtn ${curA === 'L4' ? 'cur' : ''}" data-set="L4" style="background:#e9e4f5"><b>L4</b><small>chorobowe</small></button></div>`;
    h += `<div class="popsec">Prośba pracownika (przed generowaniem)</div><div class="popgrid">
      <button class="pbtn ${r && r.type === 'off' ? 'cur' : ''}" data-req="off"><b>${icon('hand')}</b><small>chce wolne</small></button>`;
    for (const s of state.shifts.filter(x => x.auto)) h += `<button class="pbtn ${r && r.shift === s.id ? 'cur' : ''}" data-req="${s.id}"><b>→ ${esc(s.code)}</b><small>chce tę zmianę</small></button>`;
    h += `</div><div class="popfoot">`;
    if (c) h += `<button class="btn small" data-set="">${icon('undo')}Puste (oddaj generatorowi)</button>`;
    if (r) h += `<button class="btn small" data-req="">Usuń prośbę</button>`;
    h += `<button class="btn small" data-act="closePop">Zamknij</button></div>`;
    openPop(td, h, { e: e.id, d });
  }

  function openDayPop(th) {
    const d = th.dataset.day, di = E.dayInfo(state, d);
    const h = `<div class="pophead"><b>${fmtDay(d)}</b><br>${di.holiday ? `Święto: ${esc(di.holiday)}<br>` : ''}${di.trading ? 'Niedziela handlowa<br>' : ''}
      Teraz: <b>${di.open ? 'sklep otwarty' : 'sklep zamknięty'}</b>${di.overridden ? ' (zmienione ręcznie)' : ''}</div>
      <div class="popfoot">
        <button class="btn small" data-dayset="open">Otwarte</button>
        <button class="btn small" data-dayset="closed">Zamknięte</button>
        ${di.overridden ? `<button class="btn small" data-dayset="">${icon('undo')}Domyślnie</button>` : ''}
        <button class="btn small" data-act="closePop">Zamknij</button>
      </div>`;
    openPop(th, h, { day: d });
  }

  // ---------- export ----------
  function tableRows() {
    const days = E.monthDays(cur.y, cur.m), sm = E.shiftMap(state), mode = state.ui.exp || 'code';
    const rows = [['Pracownik', ...days.map(d => `${d.slice(8)}.${d.slice(5, 7)}`)]];
    for (const e of state.employees) {
      rows.push([e.name, ...days.map(d => {
        const a = E.asg(state, e.id, d);
        if (sm[a]) return mode === 'hours' ? `${sm[a].start}-${sm[a].end}` : sm[a].code;
        if (E.isOff(a)) return E.offCode(state, a);
        return a === 'U' || a === 'L4' ? a : '';
      })]);
    }
    return rows;
  }
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    }
  }

  // ---------- actions ----------
  const emp = el => state.employees.find(x => x.id === el.closest('[data-emp]').dataset.emp);
  const shift = el => state.shifts.find(x => x.id === el.closest('[data-shift]').dataset.shift);

  const actions = {
    prev() { cur.m--; if (cur.m < 1) { cur.m = 12; cur.y--; } save(); render(); },
    next() { cur.m++; if (cur.m > 12) { cur.m = 1; cur.y++; } save(); render(); },
    generate() {
      const days = E.monthDays(cur.y, cur.m), sm = E.shiftMap(state);
      const has = state.employees.some(e => days.some(d => { const c = E.cell(state, e.id, d); return c && !c.lock && sm[c.a]; }));
      if (has && !confirm('Ułożyć grafik na ten miesiąc od nowa?\n\nZostaną zachowane: urlopy, L4, prośby i wszystko, co zmieniłaś ręcznie (kropka w rogu komórki).')) return;
      const r = E.generate(state, cur.y, cur.m);
      firstRun = false; save(); render();
      const n = E.validate(state, cur.y, cur.m).issues.length;
      toast(r.short.length ? `Gotowe, ale nie każdemu udało się dać pełny wymiar (${r.short.map(s => s.name).join(', ')}). Zobacz uwagi pod grafikiem.`
        : n ? `Grafik gotowy. Uwagi: ${n} (lista pod grafikiem).` : 'Grafik gotowy, bez uwag.');
    },
    clearMonth() {
      if (!confirm('Wyczyścić grafik na ten miesiąc?\n\nUrlopy, L4 i prośby zostaną. Zmiany (także ręczne) zostaną usunięte.')) return;
      for (const e of state.employees) for (const d of E.monthDays(cur.y, cur.m)) {
        const c = E.cell(state, e.id, d);
        if (c && c.a !== 'U' && c.a !== 'L4') E.setCell(state, e.id, d, null);
      }
      save(); render();
    },
    async copy() {
      const ok = await copyText(tableRows().map(r => r.join('\t')).join('\n'));
      toast(ok ? 'Skopiowano. Otwórz Excela i wklej (Ctrl+V).' : 'Nie udało się skopiować – użyj „Pobierz plik”.');
    },
    csv() {
      const q = v => /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
      download(`grafik-${cur.y}-${String(cur.m).padStart(2, '0')}.csv`, '﻿' + tableRows().map(r => r.map(q).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
    },
    print() { window.print(); },
    labelOff() {
      E.labelOffDays(state, cur.y, cur.m); save(); render();
      toast('Oznaczono dni wolne. Dni wstawione ręcznie (z kropką) nie zostały zmienione.');
    },
    closePop,
    drawerClose() { closeDrawer(); },
    addEmp() {
      const id = uid('e');
      state.employees.push({ id, name: 'Nowy pracownik', fte: 1, rank: 0, protect: '', allowed: [], pattern: state.shifts.filter(s => s.auto).map(s => s.id), offset: state.employees.length % 2, maxConsecutive: '', noSundays: false, offWeekdays: [], note: '' });
      save();
      if (view === 'grafik') { openDrawer(id, true); return; }
      render();
      const inputs = document.querySelectorAll('[data-f="name"]'); const last = inputs[inputs.length - 1];
      if (last) { last.scrollIntoView({ block: 'center' }); last.select(); }
    },
    empDel(el) {
      const e = emp(el);
      if (!confirm(`Usunąć pracownika „${e.name}” razem z jego grafikiem?`)) return;
      state.employees = state.employees.filter(x => x !== e); delete state.cells[e.id]; delete state.req[e.id];
      if (drawerEmp === e.id) drawerEmp = null;
      save(); render();
    },
    empUp(el) { move(state.employees, emp(el), -1); },
    empDown(el) { move(state.employees, emp(el), 1); },
    patAdd(el) { const e = emp(el); e.pattern = (e.pattern || []).concat(state.shifts[0] ? state.shifts[0].id : []); save(); render(); },
    patDel(el) { const e = emp(el); e.pattern = (e.pattern || []).slice(0, -1); save(); render(); },
    addShift() {
      state.shifts.push({ id: uid('s'), code: 'X', name: 'Nowa zmiana', start: '08:00', end: '16:15', hours: 8, color: '#dddddd', auto: false, needLeader: false, min: { wd: '', sat: '', sun: '' } });
      save(); render();
    },
    shiftDel(el) {
      const s = shift(el);
      if (!confirm(`Usunąć zmianę „${s.code} – ${s.name}”? Zniknie też z grafików.`)) return;
      state.shifts = state.shifts.filter(x => x !== s);
      for (const id in state.cells) for (const d in state.cells[id]) if (state.cells[id][d].a === s.id) delete state.cells[id][d];
      for (const id in state.req) for (const d in state.req[id]) if (state.req[id][d].shift === s.id) delete state.req[id][d];
      for (const e of state.employees) { e.pattern = (e.pattern || []).filter(p => p !== s.id); e.allowed = (e.allowed || []).filter(p => p !== s.id); }
      save(); render();
    },
    backup() {
      download(`grafik-kopia-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(Object.assign({}, state, { ui: {} }), null, 1), 'application/json');
    },
    restore() { $('#fileIn').click(); },
    sample() {
      if (!confirm('Zastąpić obecne dane przykładowymi? (Najpierw możesz zrobić kopię zapasową.)')) return;
      state = E.sampleState(cur.y, cur.m); normalize(); firstRun = true; view = 'grafik'; save(); render();
    },
    wipe() {
      if (!confirm('Usunąć WSZYSTKICH pracowników i grafiki? Zostaną tylko zmiany (R, P…).')) return;
      state.employees = []; state.cells = {}; state.req = {}; state.days = {}; firstRun = false; save(); render();
    },
  };
  function move(arr, item, dir) {
    const i = arr.indexOf(item), j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]]; save(); render();
  }

  // ---------- events ----------
  document.addEventListener('click', ev => {
    const t = ev.target;
    const nav = t.closest('.top nav button');
    if (nav) { view = nav.dataset.view; save(); render(); window.scrollTo(0, 0); return; }

    const pop = t.closest('#pop');
    if (pop && popCtx) {
      const b = t.closest('button'); if (!b) return;
      if (b.dataset.set !== undefined && popCtx.e) {
        const v = b.dataset.set;
        E.setCell(state, popCtx.e, popCtx.d, v ? { a: v, lock: true } : null);
        save(); render(); return;
      }
      if (b.dataset.req !== undefined && popCtx.e) {
        const v = b.dataset.req;
        E.setReq(state, popCtx.e, popCtx.d, !v ? null : v === 'off' ? { type: 'off' } : { type: 'shift', shift: v });
        save(); render(); return;
      }
      if (b.dataset.dayset !== undefined && popCtx.day) {
        const v = b.dataset.dayset;
        if (v) state.days[popCtx.day] = { open: v === 'open' }; else delete state.days[popCtx.day];
        save(); render(); return;
      }
    } else if (!pop && popCtx) { closePop(); }

    const oe = t.closest('[data-open-emp]'); if (oe) { openDrawer(oe.dataset.openEmp); return; }
    const td = t.closest('td.c'); if (td) { openCellPop(td); return; }
    const th = t.closest('th.day'); if (th) { openDayPop(th); return; }
    const go = t.closest('[data-goto]');
    if (go) {
      const [e, d] = go.dataset.goto.split('|');
      const el = e && d ? document.querySelector(`td[data-e="${e}"][data-d="${d}"]`) : d ? document.querySelector(`th[data-day="${d}"]`) : document.querySelector(`td[data-e="${e}"]`);
      if (el) { el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
      return;
    }
    const act = t.closest('[data-act]');
    if (act && actions[act.dataset.act]) actions[act.dataset.act](act);
  });

  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape') return;
    if (popCtx) closePop(); else if (drawerEmp) closeDrawer();
  });

  document.addEventListener('change', ev => {
    const t = ev.target;
    if (t.id === 'expMode') { state.ui.exp = t.value; save(); return; }
    if (t.id === 'setLabelOff') {
      state.settings.labelOffDays = t.checked;
      if (!t.checked) { // back to simple mode: drop automatic labels
        for (const id in state.cells) for (const d in state.cells[id]) { const c = state.cells[id][d]; if (!c.lock && E.isOff(c.a)) delete state.cells[id][d]; }
      }
      save(); render(); return;
    }
    if (t.id === 'setMaxSat') { state.settings.maxSaturdays = t.value === '' ? '' : Math.max(0, +t.value); save(); return; }
    if (t.id === 'setNight') {
      const mm = (+t.value.slice(0, 2)) * 60 + (+t.value.slice(3, 5));
      if (!t.value || mm < 21 * 60 || mm > 23 * 60) { toast('Pora nocna musi zaczynać się między 21:00 a 23:00.'); t.value = state.settings.nightStart; return; }
      state.settings.nightStart = t.value; save(); return;
    }
    if (t.dataset.offcode) {
      const id = t.dataset.offcode, v = t.value.trim().toUpperCase();
      const taken = ['U', 'L4', ...state.shifts.map(x => x.code.toUpperCase()),
        ...Object.keys(E.OFF).filter(k => k !== id).map(k => E.offCode(state, k).toUpperCase())];
      if (!v || taken.includes(v)) { toast('Ten skrót jest już zajęty.'); t.value = E.offCode(state, id); return; }
      state.settings.offCodes = Object.assign({}, state.settings.offCodes, { [id]: v }); save(); return;
    }
    if (t.id === 'setMaxC') { state.settings.maxConsecutive = Math.max(1, +t.value || 6); save(); return; }
    if (t.closest('[data-emp]')) {
      const e = emp(t), f = t.dataset.f;
      if (f === 'name' || f === 'note') e[f] = t.value;
      else if (f === 'fte') e.fte = +t.value;
      else if (f === 'rank') e.rank = +t.value;
      else if (f === 'protect') e.protect = t.value;
      else if (f === 'noSundays') e[f] = t.checked;
      else if (f === 'maxConsecutive') e.maxConsecutive = t.value ? Math.max(1, +t.value) : '';
      else if (f === 'offsetSel') {
        const ws = E.weekStart(E.iso(cur.y, cur.m, 1));
        e.offset = E.mod(+t.value - E.weekIndex(ws), e.pattern.length);
      } else if (t.dataset.pat !== undefined) e.pattern[+t.dataset.pat] = t.value;
      else if (t.dataset.allowed) {
        const ids = [...t.closest('fieldset').querySelectorAll('[data-allowed]')].filter(x => x.checked).map(x => x.dataset.allowed);
        e.allowed = ids.length === state.shifts.length ? [] : ids;
        if (!ids.length) toast('Uwaga: ta osoba nie może teraz pracować na żadnej zmianie.');
      } else if (t.dataset.offwd) {
        const w = +t.dataset.offwd;
        e.offWeekdays = t.checked ? [...new Set([...(e.offWeekdays || []), w])] : (e.offWeekdays || []).filter(x => x !== w);
      }
      save();
      if (view === 'grafik' || (f !== 'name' && f !== 'note')) render();
      return;
    }
    if (t.closest('[data-shift]')) {
      const s = shift(t), f = t.dataset.sf;
      if (f === 'code') {
        const v = t.value.trim().toUpperCase();
        if (!v || E.reservedCodes(state).includes(v) || state.shifts.some(x => x !== s && x.code === v)) {
          toast('Ten kod jest zajęty (U, L4 i skróty dni wolnych są zarezerwowane).'); t.value = s.code; return;
        }
        s.code = v;
      } else if (f === 'auto' || f === 'needLeader') s[f] = t.checked;
      else if (f === 'hours') s.hours = Math.max(0, +t.value || 0);
      else if (f) s[f] = t.value;
      else if (t.dataset.min) s.min[t.dataset.min] = t.value === '' ? '' : Math.max(0, +t.value);
      save();
      if (f === 'auto') render();
    }
  });

  $('#fileIn').addEventListener('change', ev => {
    const file = ev.target.files[0]; if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const s = JSON.parse(rd.result);
        if (!Array.isArray(s.shifts) || !Array.isArray(s.employees)) throw new Error('bad');
        if (!confirm('Zastąpić obecne dane danymi z pliku?')) return;
        state = s; normalize(); firstRun = false; save(); render(); toast('Wczytano kopię zapasową.');
      } catch (e) { toast('To nie jest poprawny plik kopii zapasowej.'); }
      ev.target.value = '';
    };
    rd.readAsText(file);
  });

  window.addEventListener('resize', closePop);
  render();
})();
