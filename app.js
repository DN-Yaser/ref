/* ============================================================
   app.js — منطق برنامه یخچال‌یار
   ============================================================ */
'use strict';
(function () {

  /* ---------- ابزارهای کوچک ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const FOOD = Object.fromEntries(FOODS.map((f) => [f.id, f]));
  let LOC = Object.fromEntries(LOCATIONS.map((l) => [l.id, l]));
  const fa = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]).replace(/\./g, '٫');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\s]+/g, ' ').trim().toLowerCase();
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const UNITS = ['عدد', 'بسته', 'گرم', 'کیلوگرم', 'لیتر', 'میلی‌لیتر', 'قوطی', 'تکه', 'پرس', 'ظرف', 'شیشه', 'بطری'];

  /* ---------- وضعیت و ذخیره‌سازی ---------- */
  const KEY = 'yakhchalYar.v1';
  let state = { items: [], theme: 'auto', layout: { fridgeShelves: 5, fridgeDrawers: 2, fridgeDoor: 5, freezerRows: 0, freezerDrawers: 5, freezerDoor: 2 } };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = Object.assign(state, JSON.parse(raw));
  } catch (e) { /* ignore */ }

  const DEFAULT_LAYOUT = { fridgeShelves: 5, fridgeDrawers: 2, fridgeDoor: 5, freezerRows: 0, freezerDrawers: 5, freezerDoor: 2 };
  state.layout = Object.assign({}, DEFAULT_LAYOUT, state.layout || {});
  function buildLocations() {
    const l = state.layout;
    const occupiedMin = (prefix) => state.items.reduce((max, it) => {
      const m = String(it.loc || '').match(new RegExp('^' + prefix + '(\\d+)$'));
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    const prefixes = {fridgeShelves:'fr_sh',fridgeDrawers:'fr_dr',fridgeDoor:'fr_door',freezerRows:'fz_row',freezerDrawers:'fz_dr',freezerDoor:'fz_door'};
    Object.keys(prefixes).forEach((key) => { l[key] = Math.max(0, Math.min(12, Number(l[key]) || 0), occupiedMin(prefixes[key])); });
    const out = [];
    const add = (zone, prefix, count, grp, title, sub) => {
      for (let i=1;i<=count;i++) out.push({id:prefix+i,zone,grp,name:`${title} ${i}${i===1?' (بالا)':''}`,sub});
    };
    add('fridge','fr_sh',l.fridgeShelves,'body','طبقه','مواد غذایی یخچالی');
    add('fridge','fr_dr',l.fridgeDrawers,'body','کشو','میوه و سبزیجات');
    add('fridge','fr_door',l.fridgeDoor,'door','در یخچال — ردیف','سس‌ها، بطری‌ها و چاشنی‌ها');
    add('freezer','fz_row',l.freezerRows,'shelf','ردیف','مواد منجمد');
    add('freezer','fz_dr',l.freezerDrawers,'drawer','کشو','مواد منجمد');
    add('freezer','fz_door',l.freezerDoor,'door','در فریزر — ردیف','بسته‌های کوچک منجمد');
    if (l.fridgeShelves + l.fridgeDrawers === 0) { l.fridgeShelves = 1; out.push({id:'fr_sh1',zone:'fridge',grp:'body',name:'طبقه ۱',sub:'مواد غذایی یخچالی'}); }
    if (l.freezerRows + l.freezerDrawers === 0) { l.freezerDrawers = 1; out.push({id:'fz_dr1',zone:'freezer',grp:'drawer',name:'کشو ۱',sub:'مواد منجمد'}); }
    LOCATIONS = out; LOC = Object.fromEntries(LOCATIONS.map((x)=>[x.id,x]));
  }
  buildLocations();
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast('ذخیره‌سازی در مرورگر ناموفق بود'); }
  };

  const filters = { q: '', cat: '', status: '', zone: '' };
  let view = 'showcase';
  let tab = 'home';
  let currentLoc = null;
  let showcaseLevel = 'home';
  let showcaseStack = [];
  let editingId = null;
  let selectedFood = null;
  let dateTouched = false;
  let selectedRecipeType = 'all';
  let recipeSearch = '';
  let selectedReadyRecipeName = '';

  // دسته‌بندی نمایشی دستورها؛ نوع اصلی هر دستور در data.js حفظ می‌شود.
  const RECIPE_TYPES = [
    { id: 'خورش', label: 'خورشت‌ها', icon: '🍲' },
    { id: 'پلو', label: 'پلو و چلو', icon: '🍚' },
    { id: 'کوکو', label: 'کوکو، کتلت و شامی', icon: '🥘' },
    { id: 'کباب', label: 'کباب‌ها', icon: '🍢' },
    { id: 'آش و سوپ', label: 'آش و سوپ', icon: '🥣' },
    { id: 'خوراک', label: 'خوراک‌ها و غذاهای سنتی', icon: '🍛' },
    { id: 'سالاد', label: 'سالاد و مخلفات', icon: '🥗' },
    { id: 'ماکارونی', label: 'ماکارونی و پاستا', icon: '🍝' },
    { id: 'فست‌فود', label: 'فست‌فود و ساندویچ', icon: '🍔' },
    { id: 'صبحانه', label: 'صبحانه', icon: '🍳' },
    { id: 'دسر', label: 'دسر و شیرینی', icon: '🍮' },
    { id: 'پیش‌غذا', label: 'پیش‌غذا', icon: '🧆' }
  ];
  const recipeTypeLabel = (type) => (RECIPE_TYPES.find((x) => x.id === type) || {}).label || type;

  /* ---------- تاریخ ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const addDays = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
  const daysLeft = (iso) => Math.round((parseISO(iso) - today()) / 864e5);
  const fmtJ = (iso) => {
    const d = parseISO(iso);
    const [jy, jm, jd] = gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return `${fa(jd)} ${JMONTHS[jm - 1]} ${fa(jy)}`;
  };
  const statusOf = (it) => {
    const d = daysLeft(it.expiry);
    return d < 0 ? 'expired' : d < 3 ? 'soon' : 'fresh';
  };
  const dayText = (d) => d < 0 ? `${fa(-d)} روز گذشته` : d === 0 ? 'امروز آخرین روز' : `${fa(d)} روز مانده`;

  /* ---------- پیام کوتاه ---------- */
  let toastTimer;
  function toast(msg, actionLabel, fn) {
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button type="button">${esc(actionLabel)}</button>` : ''}`;
    t.hidden = false;
    if (actionLabel) $('button', t).onclick = () => { fn && fn(); t.hidden = true; };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, actionLabel ? 6000 : 3000);
  }

  /* ---------- تم ---------- */
  function applyTheme() {
    const dark = state.theme === 'dark' || (state.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    $('#themeMeta').content = dark ? '#0a1a1d' : '#0f9d94';
    $('#themeBtn').textContent = dark ? '☀️' : '🌙';
  }
  $('#themeBtn').onclick = () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    state.theme = dark ? 'light' : 'dark';
    save(); applyTheme();
  };

  /* ---------- ناوبری ---------- */
  function setTab(t) {
    tab = t;
    $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
    ['home', 'cook', 'backup'].forEach((v) => { $('#view-' + v).hidden = v !== t; });
    $('#addBtn').hidden = t === 'backup';
    if (t === 'cook') renderCook();
    window.scrollTo({ top: 0 });
  }
  $$('.nav-btn').forEach((b) => b.onclick = () => setTab(b.dataset.tab));

  $$('#viewSeg button').forEach((b) => b.onclick = () => {
    view = b.dataset.view;
    if (view === 'showcase') navigateShowcase('home');
    $$('#viewSeg button').forEach((x) => x.classList.toggle('active', x === b));
    renderHome();
  });

  /* ---------- فیلترها ---------- */
  $('#fCat').insertAdjacentHTML('beforeend', Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v}</option>`).join(''));
  $('#fQ').oninput = (e) => { filters.q = e.target.value; renderHome(); };
  $('#fCat').onchange = (e) => { filters.cat = e.target.value; renderHome(); };
  $('#fStatus').onchange = (e) => { filters.status = e.target.value; renderHome(); };
  $('#fZone').onchange = (e) => { filters.zone = e.target.value; renderHome(); };

  function filtered(options = {}) {
    const q = norm(filters.q);
    return state.items.filter((it) => {
      if (q && !norm(it.name).includes(q) && !norm(CATS[it.cat] || '').includes(q)) return false;
      if (filters.cat && it.cat !== filters.cat) return false;
      if (filters.zone && (LOC[it.loc] || {}).zone !== filters.zone) return false;
      if (!options.ignoreStatus && filters.status && statusOf(it) !== filters.status) return false;
      return true;
    }).sort((a, b) => daysLeft(a.expiry) - daysLeft(b.expiry));
  }

  /* ---------- نمایش: خلاصه ---------- */
  function renderSummary() {
    const total = state.items.length;
    const soon = state.items.filter((i) => statusOf(i) === 'soon').length;
    const exp = state.items.filter((i) => statusOf(i) === 'expired').length;
    $('#summary').innerHTML = `
      <div class="stat total"><b>${fa(total)}</b><small>کل اقلام</small></div>
      <div class="stat soon"><b>${fa(soon)}</b><small>در آستانه انقضا</small></div>
      <div class="stat expired"><b>${fa(exp)}</b><small>منقضی‌شده</small></div>`;
  }

  /* ---------- نمایش: کارت ماده ---------- */
  function cardHTML(it) {
    const st = statusOf(it);
    const d = daysLeft(it.expiry);
    const loc = LOC[it.loc] || { name: 'نامشخص', zone: 'fridge' };
    const isFridge = loc.zone === 'fridge';
    return `
    <article class="item ${st}" data-id="${it.id}">
      <div class="item-ico">${CAT_ICON[it.cat] || '🍽️'}</div>
      <div>
        <div class="item-title"><h3>${esc(it.name)}</h3><span class="badge ${st}">${dayText(d)}</span></div>
        <div class="item-meta"><span>${fa(it.qty)} ${esc(it.unit)}</span><span>•</span><span>${isFridge ? '❄️ یخچال' : '🧊 فریزر'} — ${esc(loc.name)}</span></div>
        <div class="item-meta small">انقضا: ${fmtJ(it.expiry)}</div>
        ${it.note ? `<div class="note">📝 ${esc(it.note)}</div>` : ''}
      </div>
      <div class="item-actions">
        <button data-act="dec" aria-label="کاهش مقدار">➖ کاهش</button>
        <button data-act="move">${isFridge ? '🧊 به فریزر' : '❄️ به یخچال'}</button>
        <button data-act="edit">✏️ ویرایش</button>
        <button class="primary" data-act="eat">✅ مصرف شد</button>
      </div>
    </article>`;
  }

  const emptyHTML = (msg) => `<div class="empty"><b>🧺</b>${msg}</div>`;

  function renderList() {
    const list = filtered();
    $('#listView').innerHTML = list.length
      ? list.map(cardHTML).join('')
      : emptyHTML(state.items.length ? 'موردی با این فیلتر پیدا نشد.' : 'هنوز چیزی ثبت نکرده‌اید.<br>با دکمه ＋ اولین ماده را اضافه کنید یا از تب «پشتیبان» داده نمونه بسازید.');
  }

  /* ---------- ویترین پاپ‌آپی و هدایت‌شونده یخچال و فریزر ---------- */
  const zoneEmoji = (zone) => zone === 'fridge' ? '❄️' : '🧊';
  const zoneTitle = (zone) => zone === 'fridge' ? 'یخچال' : 'فریزر';
  const locItems = (id) => state.items.filter((it) => it.loc === id).sort((a, b) => daysLeft(a.expiry) - daysLeft(b.expiry));
  const itemsInLocations = (locations) => {
    const ids = new Set(locations.map((l) => l.id));
    return state.items.filter((it) => ids.has(it.loc));
  };
  const locStatusClass = (items) => items.some((it) => statusOf(it) === 'expired') ? 'expired' : items.some((it) => statusOf(it) === 'soon') ? 'soon' : items.length ? 'has' : '';

  function alertMarkup(items) {
    const soon = items.filter((it) => statusOf(it) === 'soon').length;
    const expired = items.filter((it) => statusOf(it) === 'expired').length;
    if (!soon && !expired) return '';
    return `<span class="showcase-alerts">${soon ? `<span class="showcase-alert soon">⏳ ${fa(soon)} نزدیک انقضا</span>` : ''}${expired ? `<span class="showcase-alert expired">⚠ ${fa(expired)} منقضی</span>` : ''}</span>`;
  }

  function categoryIconsMarkup(items) {
    const categories = [...new Set(items.map((it) => it.cat))];
    if (!categories.length) return '<span class="showcase-no-category">هنوز خالی است</span>';
    return `<span class="showcase-category-icons">${categories.map((cat) => `<i title="${esc(CATS[cat] || cat)}" aria-label="${esc(CATS[cat] || cat)}">${CAT_ICON[cat] || '🍽️'}</i>`).join('')}</span>`;
  }

  function sectionDefinitions(zone) {
    const all = LOCATIONS.filter((loc) => loc.zone === zone);
    const definitions = zone === 'fridge'
      ? [
          { id: 'shelves', title: 'طبقات', icon: '▤', locations: all.filter((loc) => /^fr_sh/.test(loc.id)) },
          { id: 'drawers', title: 'کشوها', icon: '🗄️', locations: all.filter((loc) => /^fr_dr/.test(loc.id)) },
          { id: 'door', title: 'در یخچال', icon: '🚪', locations: all.filter((loc) => loc.grp === 'door') }
        ]
      : [
          { id: 'rows', title: 'ردیف‌ها', icon: '▤', locations: all.filter((loc) => loc.grp === 'shelf') },
          { id: 'drawers', title: 'کشوها', icon: '🗄️', locations: all.filter((loc) => loc.grp === 'drawer') },
          { id: 'door', title: 'در فریزر', icon: '🚪', locations: all.filter((loc) => loc.grp === 'door') }
        ];
    return definitions.filter((section) => section.locations.length);
  }

  function applianceCard(zone) {
    const items = state.items.filter((it) => (LOC[it.loc] || {}).zone === zone);
    const soon = items.filter((it) => statusOf(it) === 'soon').length;
    const expired = items.filter((it) => statusOf(it) === 'expired').length;
    const total = items.length;
    const alertClass = expired ? 'has-expired' : soon ? 'has-soon' : '';
    return `<button type="button" class="appliance-card ${zone} ${alertClass}" data-appliance="${zone}" aria-label="ورود به ${zoneTitle(zone)}">
      <div class="appliance-top"><span class="appliance-emoji">${zoneEmoji(zone)}</span><span class="appliance-open">باز کردن <b>←</b></span></div>
      <div class="appliance-art ${zone === 'freezer' ? 'freezer-art' : ''}" aria-hidden="true">
        <div class="appliance-handle"></div>
        <div class="appliance-compartment c1"><i></i><i></i><i></i></div>
        <div class="appliance-compartment c2"><i></i><i></i></div>
        <div class="appliance-compartment c3"><i></i><i></i></div>
      </div>
      <div class="appliance-info"><strong>${zoneTitle(zone)}</strong><span>${fa(total)} قلم</span></div>
      ${alertMarkup(items) || '<span class="showcase-safe">✓ بدون هشدار انقضا</span>'}
    </button>`;
  }

  function showcaseHomeHTML() {
    const soon = state.items.filter((it) => statusOf(it) === 'soon').length;
    const expired = state.items.filter((it) => statusOf(it) === 'expired').length;
    return `<div class="fridge-home">
      <div class="fridge-home-heading"><div><h2>ویترین موجودی</h2><p>برای مشاهده بخش‌های داخلی، یخچال یا فریزر را انتخاب کنید.</p></div><span class="home-total">${fa(state.items.length)} قلم</span></div>
      <div class="appliance-grid">${applianceCard('fridge')}${applianceCard('freezer')}</div>
      ${(soon || expired) ? `<div class="home-alert-strip">${soon ? `<span class="mini-alert soon">⏳ ${fa(soon)} قلم نزدیک انقضا</span>` : ''}${expired ? `<span class="mini-alert expired">⚠ ${fa(expired)} قلم منقضی‌شده</span>` : ''}</div>` : ''}
      ${!state.items.length ? `<div class="home-empty">هنوز موجودی ثبت نشده است. با دکمه <b>＋</b> اولین ماده غذایی را اضافه کنید.</div>` : ''}
    </div>`;
  }

  function openShowcase(zone) {
    showcaseStack = [{ level: 'appliance', zone }];
    renderShowcaseModal();
    $('#showcaseModal').hidden = false;
    document.body.classList.add('modal-open');
  }

  function closeShowcase() {
    $('#showcaseModal').hidden = true;
    showcaseStack = [];
    document.body.classList.remove('modal-open');
  }

  function currentShowcasePage() { return showcaseStack[showcaseStack.length - 1] || null; }

  function showcaseModalHeader(title, subtitle, items, canBack) {
    return `<div class="showcase-modal-head">
      <button type="button" class="showcase-back" data-showcase-back ${canBack ? '' : 'hidden'} aria-label="بازگشت">→</button>
      <div class="showcase-modal-title"><strong>${title}</strong><small>${subtitle || ''}</small></div>
      <button type="button" class="showcase-close" data-showcase-close aria-label="بستن">✕</button>
    </div>${alertMarkup(items)}`;
  }

  function renderAppliancePopup(page) {
    const sections = sectionDefinitions(page.zone);
    const allItems = itemsInLocations(LOCATIONS.filter((loc) => loc.zone === page.zone));
    return `${showcaseModalHeader(`${zoneEmoji(page.zone)} ${zoneTitle(page.zone)}`, 'یک بخش را برای مشاهده جایگاه‌های داخلی انتخاب کنید.', allItems, false)}
      <div class="showcase-popup-grid section-grid">${sections.map((section) => {
        const items = itemsInLocations(section.locations);
        const status = locStatusClass(items);
        return `<button type="button" class="showcase-tile section-tile ${status}" data-showcase-section="${section.id}">
          <span class="showcase-tile-symbol">${section.icon}</span><strong>${section.title}</strong>
          ${categoryIconsMarkup(items)}${alertMarkup(items)}
        </button>`;
      }).join('')}</div>`;
  }

  function renderSectionPopup(page) {
    const section = sectionDefinitions(page.zone).find((s) => s.id === page.sectionId);
    if (!section) return '';
    const allItems = itemsInLocations(section.locations);
    return `${showcaseModalHeader(`${zoneEmoji(page.zone)} ${section.title}`, 'جایگاه موردنظر را انتخاب کنید.', allItems, true)}
      <div class="showcase-popup-grid slot-grid">${section.locations.map((loc) => {
        const items = locItems(loc.id);
        return `<button type="button" class="showcase-tile slot-tile ${locStatusClass(items)}" data-showcase-slot="${loc.id}">
          <span class="showcase-tile-symbol">${section.icon}</span><strong>${esc(loc.name)}</strong><small>${esc(loc.sub)}</small>
          ${categoryIconsMarkup(items)}${alertMarkup(items)}
        </button>`;
      }).join('')}</div>`;
  }

  function renderSlotPopup(page) {
    const loc = LOC[page.locId];
    if (!loc) return '';
    const items = locItems(loc.id);
    return `${showcaseModalHeader(`${zoneEmoji(page.zone)} ${esc(loc.name)}`, esc(loc.sub), items, true)}
      <div class="showcase-item-list">${items.length ? items.map(cardHTML).join('') : emptyHTML('این قسمت هنوز خالی است.')}</div>
      <button type="button" class="btn primary add-to-slot" data-add-slot="${loc.id}">＋ افزودن ماده به این قسمت</button>`;
  }

  function renderShowcaseModal() {
    const modal = $('#showcaseModal');
    if (!modal) return;
    const page = currentShowcasePage();
    if (!page) { modal.hidden = true; return; }
    let html = '';
    if (page.level === 'appliance') html = renderAppliancePopup(page);
    else if (page.level === 'section') html = renderSectionPopup(page);
    else if (page.level === 'slot') html = renderSlotPopup(page);
    $('#showcaseModalBody').innerHTML = html;
    const panel = $('.showcase-sheet', modal);
    if (panel) panel.scrollTop = 0;
  }

  function renderShowcase() {
    $('#showcaseView').innerHTML = showcaseHomeHTML();
    renderShowcaseModal();
  }

  function navigateShowcase(level) {
    showcaseLevel = 'home';
    showcaseStack = [];
    closeShowcase();
    renderHome();
  }

  /* ---------- نمایش: نقشه ---------- */
  function slotHTML(id) {
    const l = LOC[id];
    const its = state.items.filter((i) => i.loc === id);
    let cls = its.length ? 'has' : '';
    if (its.some((i) => statusOf(i) === 'soon')) cls = 'soon';
    if (its.some((i) => statusOf(i) === 'expired')) cls = 'expired';
    return `<button class="slot ${cls}" data-loc="${id}">
      <div><strong>${esc(l.name)}</strong><small>${esc(l.sub)}</small></div>
      <span class="count">${fa(its.length)}</span></button>`;
  }
  function renderMap() {
    const ids = (zone, grp) => LOCATIONS.filter((l) => l.zone === zone && (!grp || l.grp === grp)).map((l) => l.id);
    const fridgeBody = LOCATIONS.filter((l) => l.zone === 'fridge' && l.grp !== 'door').map((l) => l.id);
    $('#mapView').innerHTML = `
      <div class="zones">
        <div class="zone fridge">
          <h2>❄️ یخچال</h2>
          <div class="zone-cols">
            <div class="zone-col"><h4>طبقات و کشوها</h4><div class="slots">${fridgeBody.map(slotHTML).join('')}</div></div>
            <div class="zone-col"><h4>در یخچال</h4><div class="slots">${ids('fridge', 'door').map(slotHTML).join('')}</div></div>
          </div>
        </div>
        <div class="zone freezer">
          <h2>🧊 فریزر</h2>
          <div class="zone-cols">
            <div class="zone-col"><h4>در فریزر</h4><div class="slots">${ids('freezer', 'door').map(slotHTML).join('')}</div></div>
            <div class="zone-col"><h4>ردیف‌ها</h4><div class="slots">${ids('freezer', 'shelf').map(slotHTML).join('')}</div></div><div class="zone-col"><h4>کشوها</h4><div class="slots">${ids('freezer', 'drawer').map(slotHTML).join('')}</div></div>
          </div>
        </div>
      </div>`;
  }

  function renderHome() {
    const isShowcase = view === 'showcase';
    $('#summary').hidden = isShowcase;
    renderSummary();
    const isList = view === 'list';
    $('#showcaseView').hidden = !isShowcase;
    $('#listView').hidden = !isList;
    $('#mapView').hidden = isShowcase || isList;
    $('.toolbar').hidden = isShowcase || !isList;
    $('#viewSeg').hidden = isShowcase && showcaseLevel !== 'home';
    if (isShowcase) renderShowcase();
    else if (isList) renderList();
    else renderMap();
    if (currentLoc) renderLocModal();
  }

  /* ---------- مودال محتویات جایگاه ---------- */
  function openLoc(id) {
    currentLoc = id;
    renderLocModal();
    $('#locModal').hidden = false;
  }
  function renderLocModal() {
    const l = LOC[currentLoc];
    if (!l) return;
    $('#locTitle').textContent = `${ZONE_NAMES[l.zone]} — ${l.name}`;
    $('#locSub').textContent = l.sub;
    const its = state.items.filter((i) => i.loc === currentLoc).sort((a, b) => daysLeft(a.expiry) - daysLeft(b.expiry));
    $('#locBody').innerHTML = its.length ? its.map(cardHTML).join('') : emptyHTML('این جایگاه خالی است.');
  }
  $('#locAddBtn').onclick = () => { const id = currentLoc; closeModals(); openItemModal(null, id); };

  function closeModals() {
    $('#itemModal').hidden = true;
    $('#locModal').hidden = true;
    $('#layoutModal').hidden = true; $('#recipesModal').hidden = true; $('#shoppingModal').hidden = true;
    closeShowcase();
    currentLoc = null;
    $('#suggest').hidden = true;
  }
  $$('[data-close]').forEach((b) => b.onclick = closeModals);
  $$('.modal').forEach((m) => m.addEventListener('mousedown', (e) => { if (e.target === m) closeModals(); }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModals(); });

  /* ---------- اکشن‌های کارت (event delegation) ---------- */
  $('#layoutBtn').onclick = () => {
    Object.keys(DEFAULT_LAYOUT).forEach((key) => { const el = document.querySelector(`[name="${key}"]`); if (el) el.value = state.layout[key]; });
    $('#layoutModal').hidden = false;
  };
  $('#layoutForm').onsubmit = (e) => {
    e.preventDefault();
    Object.keys(DEFAULT_LAYOUT).forEach((key) => { const el=document.querySelector(`[name="${key}"]`); if(el) state.layout[key]=Number(el.value); });
    buildLocations(); save(); $('#layoutModal').hidden=true; renderHome(); renderCook(); toast('چیدمان ذخیره شد');
  };

  document.addEventListener('click', (e) => {
    const appliance = e.target.closest('[data-appliance]');
    if (appliance) return openShowcase(appliance.dataset.appliance);
    const showcaseClose = e.target.closest('[data-showcase-close]');
    if (showcaseClose) return closeShowcase();
    const showcaseBack = e.target.closest('[data-showcase-back]');
    if (showcaseBack) { showcaseStack.pop(); return renderShowcaseModal(); }
    const section = e.target.closest('[data-showcase-section]');
    if (section) {
      const page = currentShowcasePage();
      if (page) showcaseStack.push({ level: 'section', zone: page.zone, sectionId: section.dataset.showcaseSection });
      return renderShowcaseModal();
    }
    const showcaseSlot = e.target.closest('[data-showcase-slot]');
    if (showcaseSlot) {
      const page = currentShowcasePage();
      if (page) showcaseStack.push({ level: 'slot', zone: page.zone, locId: showcaseSlot.dataset.showcaseSlot });
      return renderShowcaseModal();
    }
    const addSlot = e.target.closest('[data-add-slot]');
    if (addSlot) return openItemModal(null, addSlot.dataset.addSlot);
    const slot = e.target.closest('[data-loc]');
    if (slot) return openLoc(slot.dataset.loc);
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const card = btn.closest('.item');
    const it = state.items.find((i) => i.id === card.dataset.id);
    if (!it) return;
    const act = btn.dataset.act;
    if (act === 'eat') eatItem(it);
    else if (act === 'dec') decItem(it);
    else if (act === 'move') moveItem(it);
    else if (act === 'edit') { closeModals(); openItemModal(it); }
  });

  function removeItem(it, msg) {
    const idx = state.items.findIndex((i) => i.id === it.id);
    const backup = JSON.parse(JSON.stringify(it));
    state.items.splice(idx, 1);
    save(); refresh();
    toast(msg, 'بازگردانی', () => { state.items.push(backup); save(); refresh(); });
  }
  const eatItem = (it) => removeItem(it, `«${it.name}» مصرف شد و از موجودی حذف شد`);

  function decItem(it) {
    const step = ['گرم', 'میلی‌لیتر'].includes(it.unit) ? 100 : ['کیلوگرم', 'لیتر'].includes(it.unit) ? 0.5 : 1;
    const q = Math.round((it.qty - step) * 100) / 100;
    if (q <= 0) return removeItem(it, `«${it.name}» تمام شد و حذف شد`);
    it.qty = q;
    save(); refresh();
  }

  function defaultLocFor(cat, zone, food) {
    if (food) {
      if (LOC[food.loc] && LOC[food.loc].zone === zone) return food.loc;
      if (food.loc2 && LOC[food.loc2] && LOC[food.loc2].zone === zone) return food.loc2;
    }
    return DEFAULT_LOC[zone][cat] || (zone === 'fridge' ? 'fr_sh2' : 'fz_dr2');
  }

  function moveItem(it) {
    const from = (LOC[it.loc] || {}).zone || 'fridge';
    const to = from === 'fridge' ? 'freezer' : 'fridge';
    const food = FOOD[it.foodId] || null;
    let days;
    if (to === 'freezer') {
      days = food ? food.zd : 90;
      if (days == null) return toast(`«${it.name}» برای انجماد مناسب نیست`);
    } else {
      days = food && food.fd != null ? food.fd : 2;
      if (it.cat === 'meat') days = Math.min(days, 2); // مواد یخ‌گشایی‌شده زودتر مصرف شوند
    }
    it.loc = defaultLocFor(it.cat, to, food);
    it.expiry = toISO(addDays(today(), days));
    save(); refresh();
    toast(`«${it.name}» به ${ZONE_NAMES[to]} منتقل شد — انقضای جدید: ${fmtJ(it.expiry)}`);
  }

  function refresh() {
    renderHome();
    if (tab === 'cook') renderCook();
  }

  /* ---------- فرم افزودن / ویرایش ---------- */
  const dSel = $('#dSel'), mSel = $('#mSel'), ySel = $('#ySel');

  function initForm() {
    // جایگاه‌ها
    $('#fItemCat').innerHTML = Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    $('#fUnit').innerHTML = UNITS.map((u) => `<option>${u}</option>`).join('');
    // تاریخ شمسی
    const [jy] = gregorianToJalali(...ymd(today()));
    ySel.innerHTML = Array.from({ length: 9 }, (_, i) => jy - 1 + i).map((y) => `<option value="${y}">${fa(y)}</option>`).join('');
    mSel.innerHTML = JMONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('');
    dSel.innerHTML = Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${fa(i + 1)}</option>`).join('');
  }
  const ymd = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

  function setDateSel(iso) {
    const [gy, gm, gd] = ymd(parseISO(iso));
    const [jy, jm, jd] = gregorianToJalali(gy, gm, gd);
    if (![...ySel.options].some((o) => +o.value === jy)) {
      ySel.insertAdjacentHTML('beforeend', `<option value="${jy}">${fa(jy)}</option>`);
    }
    ySel.value = jy; mSel.value = jm; dSel.value = jd;
  }
  function getDateSel() {
    const jy = +ySel.value, jm = +mSel.value;
    let jd = +dSel.value;
    let g = jalaliToGregorian(jy, jm, jd);
    const back = gregorianToJalali(...g);
    if (back[1] !== jm || back[2] !== jd) { // روز نامعتبر (مثلاً ۳۱ شهریور یا ۳۰ اسفند سال کبیسه‌نشده)
      jd = Math.min(jd, jm <= 6 ? 31 : 30);
      while (jd > 28) {
        g = jalaliToGregorian(jy, jm, jd);
        const b = gregorianToJalali(...g);
        if (b[1] === jm && b[2] === jd) break;
        jd--;
      }
      g = jalaliToGregorian(jy, jm, jd);
    }
    return `${g[0]}-${pad(g[1])}-${pad(g[2])}`;
  }
  [dSel, mSel, ySel].forEach((s) => s.addEventListener('change', () => { dateTouched = true; updateDateHint(); }));
  function updateDateHint() {
    const d = daysLeft(getDateSel());
    let t = d < 0 ? `این تاریخ ${fa(-d)} روز پیش گذشته است` : d === 0 ? 'امروز منقضی می‌شود' : `${fa(d)} روز دیگر`;
    if (selectedFood) {
      const s = suggestedDays();
      t += dateTouched
        ? ` • تاریخ را خودتان تغییر داده‌اید (پیشنهاد استاندارد: ${fa(s.days)} روز)`
        : ` • بر اساس ماندگاری استاندارد در ${ZONE_NAMES[zoneOfSelectedLoc()]}: ${fa(s.days)} روز`;
    }
    $('#dateHint').textContent = t;
    $('#dateReset').hidden = !(selectedFood && dateTouched);
  }
  $('#dateReset').onclick = () => { dateTouched = false; updateExpiry(); };

  function zoneOfSelectedLoc() { return (LOC[$('#fLoc').value] || {}).zone || 'fridge'; }

  /* جایگاه‌های مناسب یک ماده (در یخچال و در صورت امکان فریزر) */
  function recommendedLocs(f) {
    const primary = LOC[f.loc] || LOCATIONS.find((l) => l.zone === 'fridge') || LOCATIONS[0];
    if (!primary) return [];
    const out = [primary.id];
    const other = primary.zone === 'fridge' ? 'freezer' : 'fridge';
    const okOther = other === 'freezer' ? f.zd != null : f.fd != null;
    if (okOther) {
      const id = f.loc2 && LOC[f.loc2] && LOC[f.loc2].zone === other ? f.loc2 : DEFAULT_LOC[other][f.cat];
      if (id && !out.includes(id)) out.push(id);
    }
    return out;
  }

  function renderLocPicker() {
    const cur = $('#fLoc').value;
    const f = selectedFood;
    const rec = f ? recommendedLocs(f) : [];
    const daysOf = (l) => {
      if (!f) return '';
      const v = l.zone === 'fridge' ? f.fd : f.zd;
      return v != null ? `${fa(v)} روز` : '';
    };
    const opt = (l, kind) => `
      <button type="button" class="lp ${kind} ${l.id === cur ? 'sel' : ''}" data-lp="${l.id}" role="radio" aria-checked="${l.id === cur}">
        <span class="lp-ck">${l.id === cur ? '✓' : ''}</span>
        <span class="lp-t"><strong>${esc(l.name)}</strong><small>${esc(l.sub)}</small></span>
        <span class="lp-z">${l.zone === 'fridge' ? '❄️ یخچال' : '🧊 فریزر'}${kind === 'rec' && daysOf(l) ? ' • ' + daysOf(l) : ''}</span>
      </button>`;
    let html = '';
    if (!f) {
      html += `<div class="lp-title">با نوشتن نام ماده، جایگاه‌های مناسب آن بالای لیست می‌آیند.</div>`;
      ['fridge', 'freezer'].forEach((z) => {
        html += `<div class="lp-title">${z === 'fridge' ? '❄️ یخچال' : '🧊 فریزر'}</div>`;
        html += LOCATIONS.filter((l) => l.zone === z).map((l) => opt(l, 'plain')).join('');
      });
    } else {
      html += `<div class="lp-title rec">✨ جایگاه‌های پیشنهادی برای «${esc(f.name)}»</div>`;
      html += rec.map((id) => opt(LOC[id], 'rec')).join('');
      html += `<div class="lp-title">سایر جایگاه‌ها (قابل انتخاب)</div>`;
      html += LOCATIONS.filter((l) => !rec.includes(l.id)).map((l) => opt(l, 'dim')).join('');
    }
    $('#locPicker').innerHTML = html;
    renderLocTrigger(rec);
  }

  /* دکمه منوی کشویی جایگاه: فقط جایگاه انتخاب‌شده را نشان می‌دهد */
  function renderLocTrigger(rec) {
    const l = LOC[$('#fLoc').value];
    const open = !$('#locPicker').hidden;
    const isRec = l && rec && rec.includes(l.id);
    $('#locTrigger').setAttribute('aria-expanded', open);
    $('#locTrigger').innerHTML = l
      ? `<span class="lt-main"><strong>${esc(l.name)}</strong><small>${esc(l.sub)}</small></span>
         <span class="lt-tags">${isRec ? '<em>✨ پیشنهادی</em>' : ''}<em>${l.zone === 'fridge' ? '❄️ یخچال' : '🧊 فریزر'}</em></span>
         <span class="lt-arrow">${open ? '▲' : '▼'}</span>`
      : `<span class="lt-main"><strong class="muted">انتخاب جایگاه…</strong></span><span class="lt-arrow">${open ? '▲' : '▼'}</span>`;
  }
  function toggleLocPicker(show) {
    const p = $('#locPicker');
    p.hidden = show === undefined ? !p.hidden : !show;
    renderLocPicker();
    if (!p.hidden) p.scrollTop = 0;
  }
  $('#locTrigger').addEventListener('click', () => toggleLocPicker());

  function chooseLoc(id) {
    const prevZone = ($('#fLoc').value && LOC[$('#fLoc').value]) ? LOC[$('#fLoc').value].zone : null;
    $('#fLoc').value = id;
    $('#locPicker').hidden = true;
    renderLocPicker();
    if (prevZone !== LOC[id].zone) dateTouched = false; // ماندگاری در یخچال و فریزر فرق دارد
    renderInfo();
    updateExpiry();
    updateDateHint();
  }
  $('#locPicker').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lp]');
    if (b) chooseLoc(b.dataset.lp);
  });

  function suggestedDays() {
    const zone = zoneOfSelectedLoc();
    const f = selectedFood;
    if (!f) return { days: 7, exact: false };
    const v = zone === 'fridge' ? f.fd : f.zd;
    if (v != null) return { days: v, exact: true };
    return { days: f.rd != null ? f.rd : 7, exact: false };
  }

  function updateExpiry() {
    if (dateTouched) return;
    const { days } = suggestedDays();
    setDateSel(toISO(addDays(today(), days)));
    updateDateHint();
  }

  function renderInfo() {
    const box = $('#infoBox');
    const f = selectedFood;
    if (!f) {
      const name = $('#fName').value.trim();
      box.hidden = !name;
      if (name) box.innerHTML = '<p>این ماده در دانش‌نامه نیست؛ دسته، جایگاه و تاریخ انقضا را خودتان تنظیم کنید.</p>';
      return;
    }
    const zone = zoneOfSelectedLoc();
    const dayFmt = (v) => v == null ? 'مناسب نیست' : `${fa(v)} روز`;
    let bad = '';
    if (zone === 'fridge' && f.fd == null) bad = '⛔ این ماده برای نگهداری در یخچال مناسب نیست.';
    if (zone === 'freezer' && f.zd == null) bad = '⛔ این ماده را فریز نکنید.';
    box.hidden = false;
    box.innerHTML = `
      <p>📦 <b>روش اصولی نگهداری:</b> ${esc(f.how)}</p>
      <p>📍 <b>جایگاه پیشنهادی:</b> ${recommendedLocs(f).map((id) => `${esc(LOC[id].name)} (${ZONE_NAMES[LOC[id].zone]})`).join(' یا ')}</p>
      <p>⏳ <b>ماندگاری استاندارد:</b> یخچال: ${dayFmt(f.fd)} | فریزر: ${dayFmt(f.zd)}${f.rd ? ` | بیرون از یخچال: حدود ${fa(f.rd)} روز` : ''}</p>
      ${f.warn ? `<div class="warn-line">${esc(f.warn)}</div>` : ''}
      ${bad ? `<div class="bad-line">${bad}</div>` : ''}`;
  }

  function applyFood(food, setLoc = true) {
    selectedFood = food;
    $('#fName').value = food.name;
    $('#fItemCat').value = food.cat;
    if (setLoc) $('#fLoc').value = food.loc;
    $('#suggest').hidden = true;
    dateTouched = false;
    renderLocPicker();
    renderInfo();
    updateExpiry();
  }

  function openItemModal(it, presetLoc) {
    editingId = it ? it.id : null;
    $('#itemModalTitle').textContent = it ? 'ویرایش ماده غذایی' : 'افزودن ماده غذایی';
    $('#itemForm').reset();
    dateTouched = !!it;
    selectedFood = null;
    if (it) {
      $('#fName').value = it.name;
      $('#fItemCat').value = it.cat;
      $('#fLoc').value = it.loc;
      $('#fQty').value = it.qty;
      $('#fUnit').value = it.unit;
      $('#fNote').value = it.note || '';
      selectedFood = FOOD[it.foodId] || null;
      setDateSel(it.expiry);
      updateDateHint();
      renderInfo();
    } else {
      if (presetLoc) $('#fLoc').value = presetLoc;
      $('#infoBox').hidden = true;
      updateExpiry();
    }
    $('#locPicker').hidden = true;
    renderLocPicker();
    updateDateHint();
    $('#itemModal').hidden = false;
    $('.sheet', $('#itemModal')).scrollTop = 0;
    if (!it) setTimeout(() => $('#fName').focus(), 80);
  }
  $('#addBtn').onclick = () => openItemModal(null, view === 'map' ? null : null);

  /* جستجوی پیشنهادی نام */
  function matches(q) {
    q = norm(q);
    if (!q) return [];
    return FOODS.filter((f) => norm(f.name).includes(q) || norm(CATS[f.cat]).includes(q))
      .sort((a, b) => (norm(a.name).startsWith(q) ? 0 : 1) - (norm(b.name).startsWith(q) ? 0 : 1)).slice(0, 8);
  }
  $('#fName').addEventListener('input', (e) => {
    const v = e.target.value;
    if (selectedFood && norm(v) !== norm(selectedFood.name)) { selectedFood = null; renderInfo(); renderLocPicker(); updateDateHint(); }
    const list = matches(v);
    const box = $('#suggest');
    if (!list.length) { box.hidden = true; return; }
    box.innerHTML = list.map((f) => `<button type="button" data-food="${f.id}"><span>${CAT_ICON[f.cat]} ${esc(f.name)}</span><small>${esc(CATS[f.cat])}</small></button>`).join('');
    box.hidden = false;
  });
  $('#suggest').addEventListener('click', (e) => {
    const b = e.target.closest('[data-food]');
    if (b) applyFood(FOOD[b.dataset.food]);
  });
  $('#fName').addEventListener('blur', () => {
    setTimeout(() => {
      const q = norm($('#fName').value);
      if (!selectedFood && q) {
        const exact = FOODS.find((f) => norm(f.name) === q);
        if (exact) applyFood(exact);
        else renderInfo();
      }
      $('#suggest').hidden = true;
    }, 150);
  });

  $('#itemForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#fName').value.trim();
    if (!name) return;
    if (!selectedFood) { const ex = FOODS.find((f) => norm(f.name) === norm(name)); if (ex) selectedFood = ex; }
    if (!$('#fLoc').value) {
      toast('لطفاً جایگاه را انتخاب کنید');
      toggleLocPicker(true);
      $('#locField').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const qty = parseFloat($('#fQty').value);
    if (!(qty > 0)) return toast('مقدار باید بیشتر از صفر باشد');
    const data = {
      foodId: selectedFood ? selectedFood.id : null,
      name,
      cat: $('#fItemCat').value,
      loc: $('#fLoc').value,
      qty,
      unit: $('#fUnit').value,
      note: $('#fNote').value.trim(),
      expiry: getDateSel()
    };
    if (editingId) {
      const it = state.items.find((i) => i.id === editingId);
      Object.assign(it, data);
    } else {
      state.items.push(Object.assign({ id: uid(), addedAt: toISO(today()) }, data));
    }
    save();
    closeModals();
    refresh();
    toast(editingId ? 'تغییرات ذخیره شد' : `«${name}» اضافه شد`);
  });

  /* ---------- «چی بپزم؟» ---------- */
  function renderCook() {
    const box = $('#cookView');
    const categoriesBox = $('#cookCategories');
    const countBox = $('#cookCount');
    const searchBox = $('#cookSearch');
    if (!box || !categoriesBox) return;

    // کلیدهای موجود: id ماده یا نام. اقلام منقضی حساب نمی‌شوند.
    const have = new Map();
    state.items.forEach((it) => {
      const st = statusOf(it);
      if (st === 'expired') return;
      [it.foodId, 'n:' + norm(it.name)].filter(Boolean).forEach((k) => {
        const prev = have.get(k);
        have.set(k, { soon: st === 'soon' || (prev && prev.soon) });
      });
    });
    const lookup = (id) => have.get(id) || have.get('n:' + norm(FOOD[id].name));

    const allResults = RECIPES.map((r) => {
      let ok = 0; const ings = []; const missing = []; const soonUsed = [];
      r.need.forEach((n) => {
        const alts = Array.isArray(n) ? n : [n];
        const gotIds = alts.filter((id) => lookup(id));
        const label = alts.map((id) => FOOD[id].name).join(' / ');
        if (gotIds.length) {
          ok++;
          const soon = gotIds.some((id) => lookup(id).soon);
          if (soon) soonUsed.push(gotIds.filter((id) => lookup(id).soon).map((id) => FOOD[id].name).join(' / '));
          ings.push({ label: soon ? label : FOOD[gotIds[0]].name, st: soon ? 'soon' : 'ok' });
        } else {
          missing.push(label);
          ings.push({ label, st: 'miss' });
        }
      });
      const pct = Math.round((ok / r.need.length) * 100);
      return { r, pct, ings, missing, soonUsed, special: soonUsed.length > 0 && missing.length <= 2 };
    });

    const normalizedSearch = norm(recipeSearch);
    // در پیشنهادهای اصلی فقط غذاهای کاملاً آماده پخت نمایش داده می‌شوند.
    const eligibleResults = allResults.filter((x) => x.missing.length === 0);
    const filteredResults = eligibleResults.filter((x) => {
      const matchesType = selectedRecipeType === 'all' || x.r.type === selectedRecipeType;
      const matchesSearch = !normalizedSearch || norm(x.r.name).includes(normalizedSearch) || norm(recipeTypeLabel(x.r.type)).includes(normalizedSearch);
      return matchesType && matchesSearch;
    });

    const categoryCounts = Object.fromEntries(RECIPE_TYPES.map((t) => [t.id, eligibleResults.filter((x) => x.r.type === t.id).length]));
    const categoryButtons = [
      { id: 'all', label: 'همه پیشنهادها', icon: '🍽️', count: eligibleResults.length },
      ...RECIPE_TYPES.map((t) => ({ ...t, count: categoryCounts[t.id] || 0 }))
    ].filter((c) => c.count > 0 || c.id === 'all');
    categoriesBox.innerHTML = categoryButtons.map((c) => `
      <button type="button" class="cook-category ${selectedRecipeType === c.id ? 'active' : ''}" data-recipe-type="${esc(c.id)}" aria-pressed="${selectedRecipeType === c.id}">
        <span class="cook-category-icon">${c.icon}</span>
        <span class="cook-category-label">${esc(c.label)}</span>
        <small>${fa(c.count)}</small>
      </button>`).join('');
    if (searchBox && searchBox.value !== recipeSearch) searchBox.value = recipeSearch;
    if (countBox) countBox.textContent = `${fa(filteredResults.length)} غذا`;

    if (!filteredResults.length) {
      box.innerHTML = emptyHTML(normalizedSearch || selectedRecipeType !== 'all'
        ? 'در این جست‌وجو یا دسته‌بندی، غذای کاملاً آماده پخت پیدا نشد.'
        : 'با موجودی فعلی غذای کاملاً آماده پخت پیدا نشد. بخش «نیاز به خرید» را برای غذاهای دارای کمبود بررسی کنید.');
      return;
    }

    const byScore = (a, b) => (b.soonUsed.length - a.soonUsed.length) || (b.pct - a.pct);
    const ready = filteredResults.slice().sort(byScore);
    if (!ready.length) {
      box.innerHTML = emptyHTML(normalizedSearch || selectedRecipeType !== 'all'
        ? 'در این جست‌وجو یا دسته‌بندی، غذای کاملاً آماده پخت پیدا نشد.'
        : 'با موجودی فعلی غذای کاملاً آماده پخت پیدا نشد. بخش «نیاز به خرید» را برای غذاهای دارای کمبود بررسی کنید.');
      return;
    }

    if (!ready.some((x) => norm(x.r.name) === norm(selectedReadyRecipeName))) {
      selectedReadyRecipeName = ready[0].r.name;
    }
    const selected = ready.find((x) => norm(x.r.name) === norm(selectedReadyRecipeName)) || ready[0];
    const detail = `
      <section class="recipe-detail-panel" aria-live="polite">
        <div class="recipe-detail-head">
          <h3>${esc(selected.r.name)}</h3>
          <span class="r-meta">${esc(recipeTypeLabel(selected.r.type))} • ⏱ ${esc(selected.r.t)}</span>
        </div>
        <p class="r-ready">✓ تمام مواد اصلی موجود است؛ آماده پخت</p>
        <div class="chips">${selected.ings.map((i) => `<span class="chip ${i.st === 'soon' ? 'soon' : ''}">${i.st === 'soon' ? '⏰ ' : '✓ '}${esc(i.label)}</span>`).join('')}</div>
        ${selected.special ? `<p class="r-ready recipe-soon-note">در حال انقضا: ${esc(selected.soonUsed.join('، '))}</p>` : ''}
        <p class="r-staples">اقلام پایه: ${esc(selected.r.st || 'ثبت نشده')}</p>
      </section>`;
    const pills = ready.map((x) => `
      <button type="button" class="ready-recipe-pill ${norm(x.r.name) === norm(selected.r.name) ? 'active' : ''}"
        data-ready-recipe="${esc(x.r.name)}" aria-pressed="${norm(x.r.name) === norm(selected.r.name)}">
        ${esc(x.r.name)}
      </button>`).join('');
    box.innerHTML = `${detail}<div class="ready-recipe-list" aria-label="غذاهای آماده پخت">${pills}</div>`;
    if (!state.items.length) {
      const note = document.createElement('p');
      note.className = 'cook-inventory-note';
      note.textContent = 'برای مشاهده پیشنهادهای آماده پخت، موجودی یخچال و فریزر را ثبت کنید. غذاهای دارای کمبود در بخش «نیاز به خرید» قرار می‌گیرند.';
      box.prepend(note);
    }
  }

  function openRecipesModal() {
    const list = RECIPES.map((r) => {
      const need = r.need.map((n) => (Array.isArray(n) ? n : [n]).map((id) => FOOD[id]?.name || id).join(' یا '));
      return `<article class="recipe-directory-item"><div class="r-head"><h3>${esc(r.name)}</h3><span class="r-meta">${esc(recipeTypeLabel(r.type))} • ⏱ ${esc(r.t)}</span></div><p><b>مواد اصلی:</b> ${esc(need.join('، ') || 'ثبت نشده')}</p><p><b>اقلام پایه:</b> ${esc(r.st || 'ثبت نشده')}</p></article>`;
    }).join('');
    $('#recipesModalBody').innerHTML = `<div class="sheet-head"><div><h2>همه غذاها (${fa(RECIPES.length)})</h2><small class="muted">فهرست بانک غذاها</small></div><button class="icon-btn" data-close aria-label="بستن">✕</button></div><p class="muted recipe-data-note">توجه: داده فعلی پروژه برای هر غذا شامل نام، زمان تقریبی، مواد اصلی و اقلام پایه است؛ مراحل گام‌به‌گام پخت و مقادیر دقیق هنوز در فایل داده‌ها ثبت نشده‌اند.</p><div class="recipe-directory">${list}</div>`;
    $$('[data-close]', $('#recipesModalBody')).forEach((b) => b.onclick = closeModals);
    $('#recipesModal').hidden = false;
  }
  function openShoppingModal() {
    const have = new Map();
    state.items.forEach((it) => { if (statusOf(it) !== 'expired') [it.foodId,'n:'+norm(it.name)].filter(Boolean).forEach((k)=>have.set(k,true)); });
    const missingRecipes = RECIPES.map((r) => {
      const missing = r.need.filter((n) => !(Array.isArray(n)?n:[n]).some((id)=>have.has(id)||have.has('n:'+norm(FOOD[id]?.name))));
      return {r,missing};
    }).filter((x)=>x.missing.length>=1 && x.missing.length<=2);
    $('#shoppingModalBody').innerHTML = `<div class="sheet-head"><div><h2>نیاز به خرید</h2><small class="muted">${fa(missingRecipes.length)} غذا با حداکثر دو قلم کمبود</small></div><button class="icon-btn" data-close aria-label="بستن">✕</button></div>${missingRecipes.length ? missingRecipes.map(({r,missing})=>`<article class="recipe-directory-item"><h3>${esc(r.name)}</h3><p><b>مواد موردنیاز:</b> ${esc(missing.map(n=>(Array.isArray(n)?n:[n]).map(id=>FOOD[id]?.name||id).join(' یا ')).join('، '))}</p><small class="muted">${esc(recipeTypeLabel(r.type))} • ${esc(r.t)}</small></article>`).join('') : emptyHTML('در حال حاضر غذایی با یک یا دو قلم کمبود وجود ندارد.')}`;
    $$('[data-close]', $('#shoppingModalBody')).forEach((b) => b.onclick = closeModals);
    $('#shoppingModal').hidden = false;
  }
  $('#allRecipesBtn').onclick = openRecipesModal;
  $('#shoppingBtn').onclick = openShoppingModal;

  $('#cookSearch').oninput = (e) => { recipeSearch = e.target.value; renderCook(); };
  $('#cookCategories').onclick = (e) => {
    const button = e.target.closest('[data-recipe-type]');
    if (!button) return;
    selectedRecipeType = button.dataset.recipeType;
    renderCook();
  };
  $('#cookView').onclick = (e) => {
    const button = e.target.closest('[data-ready-recipe]');
    if (!button) return;
    selectedReadyRecipeName = button.dataset.readyRecipe;
    renderCook();
  };

  /* ---------- پشتیبان‌گیری ---------- */
  $('#exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify({ app: 'yakhchal-yar', version: 1, exportedAt: new Date().toISOString(), items: state.items }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `yakhchal-yar-backup-${toISO(today())}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('فایل پشتیبان ساخته شد');
  };
  $('#importBtn').onclick = () => $('#importFile').click();
  $('#importFile').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const obj = JSON.parse(reader.result);
        const items = Array.isArray(obj) ? obj : obj.items;
        if (!Array.isArray(items)) throw new Error('bad');
        const valid = items.filter((i) => i && i.name && LOC[i.loc] && /^\d{4}-\d{2}-\d{2}$/.test(i.expiry))
          .map((i) => ({ id: i.id || uid(), foodId: i.foodId || null, name: String(i.name), cat: CATS[i.cat] ? i.cat : 'veg', loc: i.loc, qty: Number(i.qty) > 0 ? Number(i.qty) : 1, unit: i.unit || 'عدد', note: i.note || '', expiry: i.expiry, addedAt: i.addedAt || toISO(today()) }));
        if (!valid.length) throw new Error('empty');
        const replace = confirm(`${fa(valid.length)} قلم در فایل پیدا شد.\n\nOK = جایگزین موجودی فعلی\nCancel = افزودن به موجودی فعلی`);
        if (replace) state.items = valid;
        else {
          const ids = new Set(state.items.map((i) => i.id));
          valid.forEach((i) => { if (ids.has(i.id)) i.id = uid(); state.items.push(i); });
        }
        save(); refresh();
        toast('بازیابی انجام شد');
      } catch (err) { toast('فایل پشتیبان معتبر نیست'); }
      e.target.value = '';
    };
    reader.readAsText(file);
  };
  $('#clearBtn').onclick = () => {
    if (!state.items.length) return toast('موجودی خالی است');
    if (confirm('همه اقلام ثبت‌شده پاک شود؟ (بهتر است قبلاً پشتیبان بگیرید)')) {
      state.items = []; save(); refresh(); toast('موجودی پاک شد');
    }
  };
  $('#sampleBtn').onclick = () => {
    const mk = (foodId, qty, unit, offset, note = '') => {
      const f = FOOD[foodId];
      const zone = LOC[f.loc].zone;
      return { id: uid(), foodId, name: f.name, cat: f.cat, loc: f.loc, qty, unit, note, expiry: toISO(addDays(today(), offset)), addedAt: toISO(today()) };
    };
    state.items.push(
      mk('tomato', 6, 'عدد', 2), mk('onion', 4, 'عدد', 30), mk('potato', 1, 'کیلوگرم', 40),
      mk('egg', 12, 'عدد', 15), mk('yogurt', 2, 'ظرف', 1, 'ماست محلی'), mk('chicken', 1, 'بسته', 1),
      mk('herbs_stew', 500, 'گرم', 5), mk('red_meat', 500, 'گرم', 90), mk('minced', 500, 'گرم', 60),
      mk('cucumber', 4, 'عدد', -1), mk('lemon', 5, 'عدد', 12), mk('pizza_cheese', 1, 'بسته', 40),
      mk('milk', 1, 'لیتر', 2), mk('walnut', 200, 'گرم', 120), mk('garlic', 1, 'بسته', 100), mk('carrot', 4, 'عدد', 14)
    );
    save(); refresh(); toast('داده نمونه اضافه شد');
  };

  /* ---------- نصب PWA ---------- */
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    $('#installBtn').hidden = false;
  });
  $('#installBtn').onclick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    $('#installBtn').hidden = true;
  };

  /* ---------- راه‌اندازی ---------- */
  initForm();
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (state.theme === 'auto') applyTheme(); });
  renderHome();
  setTab('home');

  // به‌روزرسانی رنگ‌ها بعد از نیمه‌شب یا بازگشت به برنامه
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js').catch(() => { /* ignore */ });
    });
  }
})();
