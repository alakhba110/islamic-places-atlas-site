// The atlas: globe, card, journeys, search, time ribbon. Look and reasons: DESIGN.md. Data: data/phases.json and
// data/<phase>/*.json, built by scripts/build_geojson.py; the drawn ground (land, rivers) by scripts/build_basemap.py.
// If MapLibre did not load or WebGL is unavailable, search, journeys, cards and the ribbon still work:
// `map` becomes an inert stand-in that accepts every call, and the map area shows a short note.
// Older phones (iPhone 7 stays on iOS 15): the newer built-ins used below. No lookbehind in regular expressions:
// before iOS 16.4 one of them stops the whole file.
if (!Array.prototype.at) Object.defineProperty(Array.prototype, "at", { value(i) { return this[i < 0 ? this.length + i : i]; }, configurable: true, writable: true });
if (!Object.hasOwn) Object.hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const inert = new Proxy(function () {}, { get: (t, k) => k === "then" ? undefined : k === Symbol.toPrimitive ? () => 0 : inert,
  apply: () => inert, construct: () => inert });
let noMap = false;
function mapUnavailable(why) {
  console.warn("map unavailable:", why);
  noMap = true;
  const p = document.createElement("p");
  p.className = "nomap"; p.textContent = "نقشه در این مرورگر بارگیری نشد. جست‌وجو، سفرها و شرح‌ها همچنان کار می‌کنند.";
  document.getElementById("map").replaceChildren(p);
  return inert;
}
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
// A title whose «(ع)» never starts a line, and whose «از» or «به» never ends one.
const TIED = /(^|\s)((?:(?:از|به|در|تا|و|با|بر|برای) )?[^\s()]+ \((?:ع|ص|س|عج)\)\S*|(?:از|به|در|تا|و|با|بر|برای) [^\s()]+)/g;
function heading(text, tag = "h3") {
  const h = el(tag);
  let last = 0;
  for (const m of text.matchAll(TIED)) { h.append(text.slice(last, m.index) + m[1], el("span", "nb", m[2])); last = m.index + m[0].length; }
  h.append(text.slice(last));
  return h;
}
const NAME = document.title;                         // set by scripts/build_public.js
const CONTACT = document.querySelector('meta[name="atlas-mail"]')?.content || "", ISSUES = document.querySelector('meta[name="atlas-issues"]')?.content || "";
const [TELEGRAM, ...ASK] = (document.querySelector('meta[name="atlas-telegram"]')?.content || "").split(" ");      // id, then the name
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const svg = (tag, attrs) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const icon = name => { const s = svg("svg", { class: "i", "aria-hidden": "true" }); s.append(svg("use", { href: "#i-" + name })); return s; };
function button(text, fn, cls = "btn", ic) { const b = el("button", cls); b.type = "button"; if (ic) b.append(icon(ic)); b.append(el("span", null, text)); b.onclick = fn; return b; }
// One formatter for all Persian digits: toLocaleString builds a new one on every call, and layout() calls fa() per marker per frame.
const FA_NUM = new Intl.NumberFormat("fa-IR", { useGrouping: false, maximumFractionDigits: 20 });
const fa = n => FA_NUM.format(Number(n));
const faDigits = s => String(s).replace(/[0-9]/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
const getJSON = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); });
// The events before the hijra have no hijri date; they are told by the common year.
const when = e => e.date ? faDigits(e.date) : eraById(e.per)?.from ? "" : e.date_ce ? `پیش از هجرت، حدود ${fa(parseInt(e.date_ce, 10))} م` : "پیش از هجرت";
const yearText = y => y > 0 ? `${fa(y)}ق` : `${fa(-y)} سال پیش از هجرت`;   // sourced years only (year < 0 = before the hijra)
const wide = () => innerWidth > 720;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Periods (data/periods.json, through data/phases.json) carry colour, the ribbon and the grouping of long lists. Every event
// names its own; the data files (phases) are only how the texts are stored and are never shown to the reader.
let ERAS = [], GOVS = [], GOVS_NOTE = "";
function readPeriods(idx) {
  ERAS = idx.periods.map(p => ({ ...p, color: css("--era-" + p.id) }));
  GOVS = idx.governments; GOVS_NOTE = idx.governments_note;
}
const eraById = id => ERAS.find(e => e.id === id);
const eraOf = id => eraById(A.events[id].per);         // of an event
const eraOfJourney = j => eraOf(j.ids[0]);
// A place takes the colour of the period most of its events are in, or of the period shown.
function eraOfPlace(p) {
  const n = new Map();
  for (const id of p.event_ids) if (!period || A.events[id].per === period) n.set(A.events[id].per, (n.get(A.events[id].per) || 0) + 1);
  return eraById([...n].sort((a, b) => b[1] - a[1])[0]?.[0]) || ERAS.at(-1);
}

const BOUNDS = { w: -18, e: 80, s: 5, n: 50 };       // camera stays over the Islamic world
// Cities the reader knows: named first at every zoom, in this order of importance.
const KEYS = ["mecca", "medina", "baghdad", "kufa", "karbala", "damascus", "basra", "nishapur", "cairo", "rayy", "samarra", "isfahan", "aleppo", "merv", "qom", "tus", "mosul", "hamadan", "shiraz", "bayt-al-maqdis"];
const KEY = new Map(KEYS.map((id, i) => [id, KEYS.length - i]));
const famous = id => (KEY.get(id) || 0) > KEYS.length - 12;
const START_CITIES = ["mecca", "medina", "kufa", "karbala", "baghdad", "nishapur"];
const START_JOURNEY = "husayn-journey-60-61";
const NEXT_JOURNEY = { "husayn-journey-60-61": "captives-journey-61", "muslim-journey-60": "husayn-journey-60-61" };
const CERT = { certain: "قطعی", probable: "محتمل", disputed: "مورد اختلاف", approximate: "تقریبی", unknown: "نامعلوم" };
const STATUS = { standing: "برپاست", rebuilt: "بازسازی‌شده", ruins: "ویرانه", destroyed: "از میان رفته", unknown: "وضع امروز نامعلوم", not_applicable: "" };
const PERSP = { shia: "شیعی", sunni: "اهل‌سنت", other: "دیگر" };
// P2-14c: zooming into cities. Raster tiles fade in from BASE_Z (fully shown at BASE_Z + 1.5); places that share one
// coordinate fan out from EXPAND_Z; markers whose dots would overlap merge below that (CLUSTER_PX apart on screen).
const EDGE = 160, BASE_Z = 8, EXPAND_Z = 12, CLUSTER_PX = 17, LABEL_Z = 5.2;
// Tile hosts: no API key, attribution shown in the basemap box while tiles are visible. If a host is blocked the
// land outline stays underneath and the box says so. Each basemap is one or more raster layers drawn in order
// (`max`: the host's deepest zoom; MapLibre over-zooms beyond it up to the map's maxZoom).
// Both hosts allow a free public site without an account: OpenStreetMap's own tiles (light use, visible credit, a Referer) and
// EOX's Sentinel-2 mosaic (non-commercial). Esri's, used until 2026-12-24, ask for an account; CARTO's for a key.
const ext = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
const BASEMAPS = {
  streets: { name: "خیابان", layers: [{ tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], max: 19, paint: { "raster-saturation": -0.65, "raster-brightness-min": 0.12 } }],
    attr: `© ${ext("https://www.openstreetmap.org/copyright", "مشارکت‌کنندگان OpenStreetMap")}` },
  satellite: { name: "ماهواره", layers: [{ tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg"], max: 14 }],
    attr: `<bdi dir="ltr">${ext("https://cloudless.eox.at", "EOxCloudless")} by ${ext("https://eox.at", "EOX IT Services GmbH")} (Contains modified Copernicus Sentinel data 2025)</bdi>` },
};
// P2-14d: a phase flagged `draft` in phases.json (built by scripts/build_geojson.py) is labelled on every item.
const DRAFT = "پیش‌نویس، راستی‌آزمایی‌نشده";
const DRAFT_WHY = "داده‌ی این دوره ادغام ماشینی برش‌های پژوهش است: هنوز بازبینی مستقل نشده و کسی آن را تأیید نکرده است.";

// v1.0 (lead decision 2026-11-16: publication is decoupled from approval). The lead approves in site/admin/, which
// writes data/pilot/review/approvals.json ({"narration:<id>": {approved, note, by, at}}, docs/schema.md). That repo is
// private, so the site reads the copy the deploy step puts beside it. Any failure leaves every narration
// «در انتظار تأیید انسانی» with no error shown. In public the word is «انسانی», not «رهبر», which readers take for someone else.
let APPROVALS = {};
const PENDING_WHY = "هنوز کسی این روایت را با کتاب نسنجیده و تأیید نکرده است. نقل و ترجمه با هوش مصنوعی فراهم شده و تنها بازبینی ماشینی دیده است.";
function approvalOf(nid) {
  const a = nid && Object.prototype.hasOwnProperty.call(APPROVALS, "narration:" + nid) ? APPROVALS["narration:" + nid] : null;
  if (!a || typeof a !== "object") return { state: "pending" };
  const note = typeof a.note === "string" ? a.note.trim() : "", at = typeof a.at === "string" ? a.at : "";
  if (a.approved === true) return { state: "ok", note, at };
  return note ? { state: "note", note, at } : { state: "pending" };
}
const APPROVALS_URL = "data/approvals.json";
async function loadApprovals() {
  try {
    const j = await getJSON(APPROVALS_URL);
    if (j && typeof j === "object" && !Array.isArray(j)) { APPROVALS = j; refreshApprovals(); }
  } catch (e) { console.info("no approvals.json; all narrations shown as awaiting human approval"); }
}
// The badge (and the lead's note, if any) for one narration; rebuilt in place when approvals.json arrives.
function approvalNodes(nid) {
  const a = approvalOf(nid);
  const b = el("span", "appr " + a.state, a.state === "ok" ? "تأییدشده" : a.state === "note" ? "یادداشت بازبین" : "در انتظار تأیید انسانی");
  b.title = a.state === "ok" ? `بازبین این روایت را خوانده و تأیید کرده است${a.at ? ` (${faDigits(a.at)})` : ""}.`
    : a.state === "note" ? "بازبین برای این روایت اصلاحی خواسته است؛ تا اعمال آن، روایت تأییدشده نیست." : PENDING_WHY;
  const out = [b];
  if (a.note) { const n = el("div", "lnote"); n.append(el("b", null, "یادداشت بازبین: "), document.createTextNode(a.note)); out.push(n); }
  return out;
}
function refreshApprovals() {
  for (const box of document.querySelectorAll(".nar[data-nid]")) {
    box.querySelectorAll(".appr, .lnote").forEach(x => x.remove());
    const [b, note] = approvalNodes(box.dataset.nid);
    box.querySelector(".marks").append(b);
    if (note) box.querySelector(".src").after(note);
  }
  if (A) countLine();
}

// ---- map ----
const ML = window.maplibregl || inert;
let map;
try { if (!window.maplibregl) throw new Error("maplibre-gl did not load");
map = new maplibregl.Map({
  container: "map",
  style: { version: 8, projection: { type: "globe" }, sources: {},
    layers: [{ id: "bg", type: "background", paint: { "background-color": css("--sea") } }],
    sky: { "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.5, 5, 0.15, 7, 0] } },
  center: [44, 28], zoom: 3, minZoom: 2.2, maxZoom: 18, attributionControl: false, fadeDuration: 0
});
} catch (e) { map = mapUnavailable(e.message); }
map.addControl(new ML.NavigationControl({ showCompass: false }), "bottom-left");
map.on("moveend", () => {
  const c = map.getCenter();
  const lng = Math.min(BOUNDS.e, Math.max(BOUNDS.w, c.lng)), lat = Math.min(BOUNDS.n, Math.max(BOUNDS.s, c.lat));
  if (lng !== c.lng || lat !== c.lat) map.easeTo({ center: [lng, lat], duration: 400 });
});
// The free part of the screen: what the bar, the ribbon, the opening words or the card leave. Every camera move uses it.
// A card tied to a point stands right beside it, so the pair is kept at the reading side and the map stays open on the other.
const startZoom = () => !wide() ? 3 : innerWidth < 1200 ? 2.7 : innerWidth < 1700 ? 3.02 : 3.25;
const START = () => ({ center: [44, 28], zoom: startZoom() });
function padding() {
  const top = VIEW.bar, tl = VIEW.tl, intro = !$("intro").hidden, open = !card.hidden;
  if (!wide()) return { top, left: 0, right: 0, bottom: open ? (card.classList.contains("brief") ? card.offsetHeight : card.classList.contains("atop") ? Math.round(tl + innerHeight * .4) : Math.round(innerHeight * ($("detail").querySelector(".narrs") ? 0.6 : 0.52))) : intro ? tl + $("intro").offsetHeight : tl };
  const pair = 2 * (innerWidth - CARD_W() - 26 - Math.min(80, innerWidth * .04)) - innerWidth;
  return { top, bottom: tl, left: open && anchor ? Math.max(0, prefer === "left" ? -pair : pair) : 0, right: intro ? Math.max(0, 2 * ($("intro").offsetWidth + 24 + 490 * 2 ** (startZoom() - 2.95)) - innerWidth) : !open ? 0 : anchor ? Math.max(0, prefer === "left" ? pair : -pair) : CARD_W() + 26 };
}
const CARD_W = () => parseFloat(css("--card-w"));
function camera(cam, ms = 900) {
  const c = { padding: padding(), ...cam };
  if (reduced || !ms) map.jumpTo(c); else if (ms === "fly") map.flyTo({ ...c, speed: 0.9, maxDuration: 2600 }); else map.easeTo({ ...c, duration: ms });
}

// ---- phases (P2-14a): data/phases.json lists them; a phase's own files are fetched when it is first shown ----
let IDX = null;                       // phases.json
const PH = new Map();                 // phase id -> { meta, atlas, places, legs, extents } once loaded
const loading = new Map();            // phase id -> pending fetch
const active = new Set();             // phases shown
// A: the union of the shown phases (an id in two phases: the first phase in index order wins).
let A = null, PLACES = new Map(), EPH = new Map(), markers = new Map(), markerObjs = [], mapReady = false, quiet = false;
// What the menu shows by itself. `cat`: events of that kind; `types`: places of that kind, with what happened there.
const THEMES = {
  battle: { name: "جنگ‌ها", cat: "battle" },
  grave: { name: "قبور", types: ["grave"] },
  sacred: { name: "مسجدها و زیارتگاه‌ها", types: ["mosque", "shrine"] },
  city: { name: "شهرها", types: ["city"] },
  political: { name: "رویدادهای سیاسی", cat: "political" },
};
const COUNTRIES = { SA: "عربستان", IQ: "عراق", IR: "ایران", SY: "سوریه", EG: "مصر", PS: "فلسطین", IL: "فلسطین", JO: "اردن", LB: "لبنان", TR: "ترکیه", YE: "یمن", AF: "افغانستان", TM: "ترکمنستان", UZ: "ازبکستان",
  KZ: "قزاقستان", PK: "پاکستان", IN: "هند", AZ: "آذربایجان", TN: "تونس", DZ: "الجزایر", MA: "مراکش", ES: "اسپانیا", GI: "جبل طارق", IT: "ایتالیا", CY: "قبرس", ET: "اتیوپی" };
const MONTHS = ["محرم", "صفر", "ربیع‌الاول", "ربیع‌الثانی", "جمادی‌الاول", "جمادی‌الثانی", "رجب", "شعبان", "رمضان", "شوال", "ذی‌القعده", "ذی‌الحجه"];
let theme = null, period = null;       // ids of THEMES and ERAS: the only two filters, both off at start
const TL = { n: 0, step: 0, idx: new Map(), list: [], timer: null, fast: false };
// One journey shown alone (#journey=<id>): the map, the ribbon and the player are limited to its events, in its own order.
let solo = null, soloIds = null;
const inSolo = id => !solo || soloIds.has(id);
const journey = id => A?.journeys.find(j => j.id === id);
function setSolo(id) {
  const j = id && journey(id);
  if (!j || j.id !== solo) prefer = null;
  solo = j ? j.id : null; soloIds = j ? new Set(j.ids) : null;
  TL.list = j ? j.ids : period ? A.timeline.filter(perOk) : A.timeline;
  TL.n = TL.list.length; TL.step = TL.n; TL.idx = new Map(TL.list.map((id, i) => [id, i]));
}
function changeSolo(id) { if ((id || null) === solo) return; stop(); setSolo(id); refreshTimeline(); applyFilters(); }
const meta = id => IDX.phases.find(p => p.id === id);
const isDraft = id => !!meta(id)?.draft;
const sname = m => m.short_fa || m.title_fa.split(":")[0];
// «راه علی (ع) از کوفه به صفین: نخیله ← … (۳۶–۳۷ق)» -> name «راه علی (ع) از کوفه به صفین», years «۳۶–۳۷ق»
const jname = t => t.split(":")[0].replace(/\s*\([^)]*[۰-۹][^)]*\)\s*$/, "").trim() || t;
const jyears = t => (t.match(/\(([^()]*[۰-۹][^()]*)\)\s*$/) || [])[1] || "";
const dtag = () => { const t = el("span", "dtag", "پیش‌نویس"); t.title = `${DRAFT}. ${DRAFT_WHY}`; return t; };
const draftBadge = text => { const b = el("span", "badge draftb", text || DRAFT); b.title = DRAFT_WHY; return b; };

getJSON("data/phases.json").then(async idx => {
  IDX = idx;
  if (!IDX.phases.length) throw new Error("no phases built");
  readPeriods(IDX); initTimeline(); initSearch();
  const first = IDX.phases.filter(p => p.default).map(p => p.id);
  if (!first.length) first.push(IDX.phases[0].id);
  const got = await Promise.allSettled(first.map(loadPhase)), lost = first.filter((_, i) => got[i].status === "rejected");
  if (lost.length === first.length) throw got[0].reason;
  first.forEach(id => { if (!lost.includes(id)) active.add(id); });
  rebuild(true);
  loadNames();
  if (lost.length) lostPhases(lost);
}).catch(err => fail("بارگذاری داده‌ها ناموفق بود. پیوند اینترنت را بررسی و صفحه را دوباره باز کنید. (" + err.message + ")"));
function fail(text, ...more) { showIntro(false); $("detail").replaceChildren(el("h3", null, "چیزی درست پیش نرفت"), el("p", "plain", text), ...more); openCard(null, true); }
// The message stands above an open text that did load (a link into another period), else it is the card itself.
function lostPhases(ids, again = () => setPhases(ids)) {
  const [kind, id] = target(), shown = !card.hidden && id && inAtlas(kind, id);
  const text = `بخشی از رویدادها بارگذاری نشد: ${ids.map(id => `«${sname(meta(id))}»`).join("، ")}. بقیه کار می‌کند.`;
  const retry = button("دوباره تلاش کنید", async () => { if (!await again()) return; note.remove(); if (!location.hash) closeCard(); else if (!shown) route(); }), note = el("div", "lost");
  if (!shown) return fail(text, retry);
  $("detail").querySelector(".lost")?.remove();
  note.append(el("p", "plain", text), retry); $("detail").prepend(note);
}
loadApprovals();
// names.json: event titles and person names of every phase, so search and links also reach phases that are off (C-1).
// Without it (still loading, or failed) search covers the shown phases only and links look inside the phases' files.
let NAMES = null;
const loadNames = () => getJSON("data/names.json").then(n => { NAMES = n; namedOf = null; if ($("q").value) showHits($("q").value); else if (A) setTimeout(warm, 0); }).catch(err => console.warn(err));

function loadPhase(id) {
  if (PH.has(id)) return Promise.resolve(PH.get(id));
  if (!loading.has(id)) loading.set(id, Promise.all(["atlas.json", "places.geojson", "journeys.geojson", "extents.geojson"]
      .map(f => getJSON(`data/${encodeURIComponent(id)}/${f}`)))
    .then(([atlas, places, legs, extents]) => { const p = { meta: meta(id), atlas, places, legs, extents }; PH.set(id, p); return p; })
    .finally(() => loading.delete(id)));
  return loading.get(id);
}
async function setPhases(show, hide = []) {
  const got = await Promise.allSettled(show.map(loadPhase)), lost = show.filter((_, i) => got[i].status === "rejected");
  if (lost.length) { lostPhases(lost, () => setPhases(show, hide)); return false; }
  show.forEach(id => active.add(id)); hide.forEach(id => active.delete(id));
  rebuild();
  return true;
}
const setPhase = (id, show) => setPhases(show ? [id] : [], show ? [] : [id]);
const shownPhases = () => IDX.phases.filter(p => active.has(p.id) && PH.has(p.id)).map(p => PH.get(p.id));
const onlyEra = era => era.id === period;
// The two filters. A period also limits the ribbon; both stay when a card is closed, until «همه» or the same button again.
function setFilters(t, p) {
  if (t === theme && p === period) return;
  const newPeriod = p !== period;
  stop(); theme = t; period = p;
  markMenu();
  if (newPeriod) { setSolo(solo); tintJourneys(shownPhases()); renderLegend(); refreshTimeline(); syncMap(); }
  else { refreshTimeline(); applyFilters(); }
}
function markMenu() { for (const b of document.querySelectorAll(".nav [data-theme]")) b.setAttribute("aria-pressed", String(b.dataset.theme === theme)); }
// One tap on a period shows it alone, with its text; a second tap brings everything back.
function pickEra(era) {
  closeSheets(); showIntro(false);
  if (onlyEra(era)) { setFilters(theme, null); if (/^#period=/.test(location.hash)) closeCard(); return; }
  go("period", era.id);
}
function showAll() {
  setFilters(null, null);
  if (/^#(period|theme)=/.test(location.hash)) closeCard();
  setStep(TL.n);
}

function rebuild(first) {
  stop();
  const list = shownPhases();
  A = { events: {}, places: {}, sources: {}, persons: {}, journeys: [], timeline: [], undated: [] };
  EPH = new Map(); PLACES = new Map();
  for (const { meta: m, atlas } of list) {
    for (const [id, e] of Object.entries(atlas.events)) if (!(id in A.events)) { A.events[id] = e; EPH.set(id, m.id); }
    for (const k of ["places", "sources", "persons"]) for (const [id, v] of Object.entries(atlas[k])) if (!(id in A[k])) A[k][id] = v;
    const mine = id => EPH.get(id) === m.id;
    for (const j of atlas.journeys) A.journeys.push({ id: j.id, title: jname(j.title_fa), years: jyears(j.title_fa), full: j.title_fa, ids: j.event_ids.filter(mine),
                                                      phase: m.id, color: "" });
    A.timeline.push(...atlas.timeline.filter(([id]) => mine(id)));
    A.undated.push(...atlas.undated_event_ids.filter(mine));
  }
  A.timeline.sort((a, b) => a[1] - b[1]);              // stable: keeps each phase's own order for equal keys
  A.timeline = A.timeline.map(([id]) => id);
  A.at = new Map(A.timeline.map((id, i) => [id, i]));
  for (const { meta: m, places } of list) for (const f of places.features) {
    const p = f.properties, ids = p.event_ids.filter(id => EPH.has(id));
    if (!PLACES.has(p.id)) PLACES.set(p.id, { ...f, properties: { ...p, event_ids: ids, phases: [m.id] } });
    else { const q = PLACES.get(p.id).properties; q.phases.push(m.id); for (const id of ids) if (!q.event_ids.includes(id)) q.event_ids.push(id); }
  }
  for (const j of A.journeys) j.color = eraOfJourney(j).color;
  tintJourneys(list);
  setSolo(solo);
  countLine();
  const drafts = list.filter(p => p.meta.draft), bar = $("draftbar");
  bar.classList.toggle("on", drafts.length > 0);
  bar.replaceChildren(...(drafts.length ? [el("b", null, DRAFT), document.createTextNode(` · لایه‌ی ${drafts.map(p => `«${sname(p.meta)}»`).join("، ")} روشن است.`)] : []));
  renderJourneys(); renderLegend(); renderCities(); refreshTimeline(); syncMap();
  quiet = !first; try { route(!first); } finally { quiet = false; }
  setTimeout(warm, 0);              // ready before the first keystroke
}

// With one era alone its colour no longer tells anything apart, so its journeys take inks of their own; the same ink goes
// only to journeys far from each other. With all periods shown, a line has one of the tones of its era.
const TRIP_INKS = ["#7b3a8c", "#b85c00", "#00757a", "#b3204d", "#3346a8", "#5c6b00", "#6b4636"];
const TONES = { prophet: ["#1f7a4d", "#5d7a12", "#0f7d78"], rashidun: ["#1c5f9e", "#0f7489", "#4a55b0"], umayyad: ["#b8321f", "#c9660a", "#8a1f44", "#a8434f"], abbasid: ["#6b3a8c", "#a83a78", "#4a47a0", "#94559f"] };
function tintJourneys(list) {
  if (A.journeys.length < 2) return;
  const legs = list.flatMap(p => p.legs.features), mid = new Map(), lone = !!period, tones = era => lone ? TRIP_INKS : TONES[era.id] || [era.color], inks = new Map(ERAS.map(e => [e, tones(e).map(() => [])]));
  for (const j of A.journeys) { const c = legs.filter(f => f.properties.journey_id === j.id).flatMap(f => [f.geometry.coordinates[0], f.geometry.coordinates.at(-1)]);
    mid.set(j, c.length ? [0, 1].map(k => c.reduce((s, p) => s + p[k], 0) / c.length) : [0, 0]); }
  for (const j of A.journeys) {
    const era = eraOfJourney(j), used = inks.get(lone ? ERAS[0] : era);
    const near = used.map(js => Math.min(1e3, ...js.map(o => Math.hypot(mid.get(o)[0] - mid.get(j)[0], mid.get(o)[1] - mid.get(j)[1]))));
    const k = near.indexOf(Math.max(...near));
    used[k].push(j); j.color = tones(era)[k];
  }
}
function countLine() {
  const narr = Object.values(A.events).flatMap(e => e.narrations);
  const ok = narr.filter(n => approvalOf(n.id).state === "ok").length;
  $("draft").replaceChildren(el("span", null, "گردآوری و ترجمه با هوش مصنوعی"), " ", el("span", null, `تأیید\u00a0انسانی:\u00a0${ok ? `${fa(ok)}\u00a0از\u00a0${fa(narr.length)}` : "هنوز\u00a0هیچ"}`));
}

// ---- search by place name, over every phase (also those not shown) ----
const norm = s => (s || "").normalize("NFKD").toLowerCase()
  .replace(/[̀-ًͯ-ٰٟۖ-ۭـ‌‏‎]/g, "")
  .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[ةۀ]/g, "ه").replace(/[ٱأإآ]/g, "ا").replace(/ؤ/g, "و").replace(/ئ/g, "ی")
  .replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776).replace(/[^\p{L}\p{N}]+/gu, " ").trim()
  .replace(/(^| )(دار|باب|بیت|ذات|وادی|راس|عین|بیر|دیر|قصر|مسجد)ال(?=\p{L}{3})/gu, "$1$2 ال");      // «دارالندوه» is «دار الندوه»
// Everyday phrases (customer round 2): titles of respect are not needed for a match, and one word stands for its
// neighbours in meaning. This only widens what search finds; no text of the atlas is changed by it.
const POLITE = new Set(["حضرت", "امام", "ع", "ص", "س", "عج", "ره", "و", "در", "به", "از", "تا", "را", "که", "کجا", "کجاست", "کی", "چه", "چرا", "چگونه", "چطور", "کیست", "چیست", "شد", "شده", "شدند", "بود", "است", "کرد", "کردند", "imam", "the", "of"]);
const ALIKE = ["شهادت درگذشت وفات رحلت مرگ کشته قتل ضربت شهید", "سقوط فتح محاصره گرفتن تصرف کشتار غارت", "ولادت تولد میلاد زادروز", "جنگ نبرد غزوه وقعه",
  "قبر گور آرامگاه مزار حرم مرقد", "قیام خروج شورش", "غیبت نیابت توقیع"].map(l => l.split(" "));
// Names people use that no title has: a person's by-names, and today's name of a place.
const BYNAMES = [[/(^| )(امام زمان|امام مهدی|حضرت مهدی|صاحب الزمان|ولی عصر|امام عصر)( |$)/, " محمد بن حسن مهدی "], [/(^| )(حضرت محمد|رسول الله|رسول خدا|پیغمبر)( |$)/, " پیامبر "], [/(^| )(سید الشهدا|سیدالشهدا)( |$)/, " امام حسین "],
  [/^(حضرت عباس|(حضرت )?(ابوالفضل|ابا ?الفضل|ابالفضل)( العباس| عباس)?)( ع)?$/, "عباس بن علی"]];
const TODAY = { "shrine-imam-rida": ["مشهد"], samarra: ["سامره"], nishapur: ["نیشاپور"], "bayt-al-maqdis": ["اورشلیم", "قدس"], jurjan: ["گرگان"], damascus: ["شام"], kaba: ["Kaaba"] };
const asked = text => BYNAMES.reduce((q, [re, name]) => q.replace(re, name), norm(text)).trim();
let titled = [];                       // «حضرت علی» asks for «امام علی», not for everyone named علی
const words = q => { const all = q.split(" "), w = all.filter(t => !POLITE.has(t)); return (w.length ? w : all).map(t => [t, ...ALIKE.filter(g => g.includes(t)).flat().filter(x => x !== t)]); };
// How well a name answers the words: lower is better, null when more than `miss` of them are not in it. `extra` = the
// event's places, persons and date: they count, but a word in the title counts more.
function score(name, extra, q, ws, miss, place) {
  if (name.startsWith(" " + q)) return 0;
  let sum = 0, first = 1e3, end = 0, lost = 0;
  const number = t => t >= "0" && t < ":" && new RegExp(`(^|\\D)${t}(?!\\d)`);      // «۶۱» is not in «۶۱۷»
  for (const alts of ws) {
    let best = 9, spot = -1;
    alts.forEach((t, k) => {
      const n = number(t);
      if (n && !n.test(name)) { if (best > 2 && extra && n.test(extra)) best = 2; return; }
      const any = name.indexOf(t), at = any < 0 ? -1 : any && name[any - 1] === " " ? any - 1 : name.indexOf(" " + t);
      const v = at >= 0 ? (k ? 0.4 : 0) : !k && any >= 0 && t.length > 1 ? 1 : best > 2 && extra && extra.includes(" " + t) ? (k ? 2.5 : 2) : 9;
      if (at >= 0 && v < best) spot = at;
      if (v < best) best = v;
    });
    if (spot >= 0) { first = Math.min(first, spot); end = Math.max(end, spot); }
    if (best === 9) { if (++lost > miss) return null; best = 5; }
    sum += best;
  }
  if (lost === ws.length) return null;
  // words that stand together near the start of the title say what the event is about
  return 0.2 + sum / ws.length + (place ? 0 : first < 1e3 ? Math.min(1, first / 40) + Math.min(1, (end - first) / 80) + (titled.length && !titled.some(t => name.includes(t)) ? 0.5 : 0) : 1);
}
let INDEX = [];
function initSearch() {
  const by = new Map();
  for (const p of IDX.phases) for (const [id, name, ar, alt] of p.places) {
    if (!by.has(id)) by.set(id, { id, name, ar, words: [], phases: [] });
    const h = by.get(id); h.phases.push(p.id);
    for (const w of [name, ar, alt, ...(TODAY[id] || [])]) { const n = " " + norm(w); if (n !== " " && !h.words.includes(n)) h.words.push(n); }
  }
  INDEX = [...by.values()];
  const q = $("q"), hits = $("hits");
  q.oninput = () => showHits(q.value);
  q.onkeydown = e => {
    if (e.key === "Enter") { hits.querySelector("button")?.click(); e.preventDefault(); }
    else if (e.key === "ArrowDown") { hits.querySelector("button")?.focus(); e.preventDefault(); }
    else if (e.key === "Escape") { q.value = ""; showHits(""); }
  };
  hits.onkeydown = e => {
    const bs = [...hits.querySelectorAll("button")], i = bs.indexOf(document.activeElement);
    if (e.key === "ArrowDown" && i < bs.length - 1) { bs[i + 1].focus(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { (i > 0 ? bs[i - 1] : q).focus(); e.preventDefault(); }
    else if (e.key === "Escape") { q.focus(); }
  };
}
// «سال ۶۱», «۶۱ق»: the events of that year, not every title with these digits.
const YEAR = /^(?:(?:سال|سنه) )?(\d{1,3})(?: ?(?:ق|ه|هق|ه ق|هجری|هجری قمری|قمری))?$/;
// A title may name more than the date does: «(۱۵۷–۱۵۸ق)», «(۶۵ یا ۶۶ق)».
const inTitle = (title, year) => [...title.replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776).matchAll(/(\d+)(?:\s*(–|-|تا|یا|و)\s*(?:پس از )?(\d+))?ق/g)]
  .some(([, a, how, b]) => +a === year || b && (+b === year || /[–\-ت]/.test(how) && +a < year && year < +b));
// One word that nothing has: the nearest word of the lists, one letter away (two for a long word) with the same ends: «بیروت» is no «بیرون».
function nearest(q) {
  const seen = new Set(), max = q.length > 7 ? 2 : 1; let best = null;
  const near = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
    return row[b.length];
  };
  const { persons, events } = named();
  for (const name of [...INDEX.flatMap(h => h.words), ...persons.map(r => r[2]), ...events.map(r => r[2])]) for (const w of name.split(" ")) {
    if (w.length < 3 || w[0] !== q[0] || w.at(-1) !== q.at(-1) || Math.abs(w.length - q.length) > max || seen.has(w)) continue;
    seen.add(w); const d = near(q, w);
    if (d <= max && (!best || d < best[0])) best = [d, w];
  }
  return best?.[1];
}
function showHits(text, instead) {
  const q = instead || asked(text), hits = $("hits");
  if (!q || !A) return hits.replaceChildren();
  const year = Number(YEAR.exec(q)?.[1]);
  if (year) {
    const rows = named().events.filter(r => new RegExp(`(^|\\D)${year}ق`).test(norm(r[3])) || inTitle(r[1], year)).sort((a, b) => (A.at.get(a[0]) ?? 1e9) - (A.at.get(b[0]) ?? 1e9));
    return hits.replaceChildren(...(rows.length ? group(`رویدادهای سال ${fa(year)}ق`, rows, "event") : [el("li", "none", `رویدادی با تاریخ سال ${fa(year)}ق نیافتیم.`)]));
  }
  titled = [...q.matchAll(/(?:^| )(?:امام|حضرت) (\p{L}{3,})/gu)].map(m => " امام " + m[1]);
  const ws = words(q), { persons: P, events: E } = named(), size = h => (KEY.has(h.id) ? 1000 : 0) + (PLACES.get(h.id)?.properties.event_ids.length || 0);
  const rank = (h, miss) => { let best = null; for (const w of h.words) { const v = w === " " + q ? -1 : score(w, "", q, ws, miss, true); if (v != null && (best == null || v < best)) best = v; } return best; };
  const find = miss => [INDEX.map(h => [rank(h, miss), h]).filter(([r]) => r != null).map(([r, h]) => [r < 0 ? r : Math.floor(r), h, size(h)]).sort((a, b) => a[0] - b[0] || b[2] - a[2]).slice(0, 10),
    pick(P, q, ws, 4, miss), pick(E, q, ws, 8, miss)];
  let [found, persons, events] = find(0);
  const trips = A.journeys.map(j => [score(normed(j.title), "", q, ws, 0), j]).filter(([r]) => r != null).sort((a, b) => a[0] - b[0]).slice(0, 4).map(([, j]) => [j.id, j.title]);
  const near = !found.length && !persons.length && !events.length && !trips.length && ws.length > 1;
  if (near) [found, persons, events] = find(Math.floor(ws.length / 2));
  const other = !found.length && !persons.length && !events.length && !trips.length && !instead && ws.length === 1 && q.length > 3 && nearest(q);
  if (other) { showHits(text, other); return hits.prepend(el("li", "none", `«${text.trim()}» پیدا نشد؛ نزدیک‌ترین واژه: «${other}»`)); }
  if (!found.length && !persons.length && !events.length && !trips.length)
    return hits.replaceChildren(el("li", "none", "مکان، رویداد یا شخصی با این نام پیدا نشد."));
  // The kind with the best match comes first («زینب»: the person, not every event she is part of).
  const best = rows => Math.min(...rows.map(x => Math.round(4 * (score(normed(x[1]), "", q, ws, miss) ?? 9)))), miss = near ? 9 : 0;
  const groups = [["رویدادها", events, "event"], ["سفرها", trips, "journey"], ["اشخاص", persons, "person"]].filter(g => g[1].length).sort((a, b) => best(a[1]) - best(b[1]));
  hits.replaceChildren(...found.map(([, h]) => {
    const li = el("li"), b = el("button", null, h.name);
    if (h.ar) { const a = el("span", "ar sub", "  " + h.ar); a.lang = "ar"; b.append(a); }
    const n = PLACES.get(h.id)?.properties.event_ids.length;
    if (n) b.append(el("span", "ph", `${fa(n)} رویداد`));
    b.onclick = () => { location.hash === `#place=${encodeURIComponent(h.id)}` ? route() : go("place", h.id); };
    li.append(b); return li;
  }), ...groups.flatMap(([title, rows, kind]) => group(title, rows, kind)));
  if (near) hits.prepend(el("li", "none", "درست با همین عبارت چیزی نیافتیم؛ نزدیک‌ترین‌ها:"));
}
// The first keystroke would otherwise pay for the lists, the names of the journeys and cold code.
function warm() {
  const { persons: P, events: E } = named(), q = "کو", ws = words(q);
  A.journeys.forEach(j => normed(j.title));
  for (const h of INDEX) for (const w of h.words) score(w, "", q, ws, 0, true);
  pick(P, q, ws, 4, 0); pick(E, q, ws, 8, 0);
}
// Events and persons: those of the shown phases first, then those only a phase that is off has.
let namedOf = null, NAMED = { persons: [], events: [] };
function named() {                    // [id, name, " normalized name", date, phase if off], built once per set of shown phases
  if (A && namedOf !== A) {
    namedOf = A;
    const has = new Set(Object.values(A.events).flatMap(e => e.person_ids || []));
    const row = (id, name, date, off, extra) => [id, name, normed(name), date, off, extra || " " + norm(date)];
    const around = e => normed(e.date || "") + [...e.place_ids.map(p => A.places[p]?.name_fa), ...(e.person_ids || []).map(p => A.persons[p])].filter(Boolean).map(normed).join("");
    const events = Object.entries(A.events).map(([id, e]) => row(id, e.title_fa, e.date, null, around(e)));
    const persons = Object.entries(A.persons).filter(([id, name]) => name && has.has(id)).map(([id, name]) => row(id, name));
    const seen = new Set([...Object.keys(A.events), ...has]);
    for (const p of IDX.phases) if (NAMES?.[p.id] && !active.has(p.id)) {
      for (const [id, name, date] of NAMES[p.id].events) if (!seen.has(id)) { seen.add(id); events.push(row(id, name, date, p.id)); }
      for (const [id, name] of NAMES[p.id].persons) if (!seen.has(id)) { seen.add(id); persons.push(row(id, name, "", p.id)); }
    }
    NAMED = { events, persons };
  }
  return NAMED;
}
const NORMED = new Map();             // names do not change: normalized once, not at every layer toggle
function normed(name) {
  if (!NORMED.has(name)) NORMED.set(name, " " + norm(name));
  return NORMED.get(name);
}
function pick(rows, q, ws, max, miss) {
  const out = [];
  for (const r of rows) { const v = score(r[2], r[5], q, ws, miss); if (v != null) out.push([v + (r[4] ? 0.5 : 0), r]); }
  // Equally good events come in the order they happened; other names, shortest first.
  const at = r => A.at.get(r[0]) ?? 1e9, q4 = v => Math.round(v * 4);
  return out.sort((a, b) => q4(a[0]) - q4(b[0]) || at(a[1]) - at(b[1]) || a[1][1].length - b[1][1].length).slice(0, max).map(x => x[1]);
}
function group(title, rows, kind) {
  return rows.length ? [el("li", "grp", title), ...rows.map(([id, name, , date, off]) => {
    const li = el("li"), b = el("button", null, name), ph = off || (kind === "event" && EPH.get(id));
    if (date) b.append(el("span", "sub", "  " + faDigits(date)));
    if (ph && isDraft(ph)) b.append(dtag());
    b.onclick = () => open(kind, id);
    li.append(b); return li;
  })] : [];
}

// ---- map layers ----
const EMPTY = () => ({ type: "FeatureCollection", features: [] });
map.on("load", async () => {
  const [land, water, roads, names] = await Promise.all([...[["data/base/land.json", EMPTY()], ["data/base/water.json", EMPTY()], ["quickwin/routes.json", []], ["data/base/names.json", []]]
    .map(([u, none]) => getJSON(u).catch(err => { console.warn(err); return none; })), document.fonts.load('700 40px "Parastoo"', "ایران").catch(() => {})]);
  map.addSource("land", { type: "geojson", data: land });
  map.addSource("water", { type: "geojson", data: water });
  // a pale line of shallow water outside the coast, as on the hand-drawn maps
  map.addLayer({ id: "shore", type: "line", source: "land", paint: { "line-color": css("--shore"), "line-opacity": 0.45,
    "line-width": ["interpolate", ["linear"], ["zoom"], 2, 4, 6, 12], "line-blur": ["interpolate", ["linear"], ["zoom"], 2, 3, 6, 8] } });
  map.addLayer({ id: "land", type: "fill", source: "land", paint: { "fill-color": css("--land") } });
  map.addLayer({ id: "coast", type: "line", source: "land", paint: { "line-color": css("--coast"), "line-width": 0.8 } });
  map.addLayer({ id: "lakes", type: "fill", source: "water", filter: ["==", ["get", "kind"], "lake"], paint: { "fill-color": css("--sea"), "fill-outline-color": css("--coast") } });
  map.addLayer({ id: "rivers", type: "line", source: "water", filter: ["==", ["get", "kind"], "river"], layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": css("--river"), "line-width": ["interpolate", ["linear"], ["zoom"], 2, ["-", 1.3, ["*", 0.17, ["get", "rank"]]], 7, ["-", 3.6, ["*", 0.4, ["get", "rank"]]]] } });
  addBasemaps();
  letter(names);
  map.addSource("roads", { type: "geojson", data: { type: "FeatureCollection",
    features: roads.map(c => ({ type: "Feature", geometry: { type: "LineString", coordinates: c } })) } });
  map.addLayer({ id: "roads", type: "line", source: "roads",
    paint: { "line-color": css("--road"), "line-opacity": ["interpolate", ["linear"], ["zoom"], 3, 0.45, 5, 1, 10, 1, 12, 0], "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.5, 8, 1.3] } });
  // Extents: `area` = soft fill, `approximate` = dashed outline (where the place may be).
  map.addSource("extents", { type: "geojson", data: EMPTY() });
  map.addLayer({ id: "extent-fill", type: "fill", source: "extents", minzoom: 5,
    paint: { "fill-color": css("--ink"), "fill-opacity": ["interpolate", ["linear"], ["zoom"], 9, ["case", ["==", ["get", "resolution"], "area"], 0.07, 0.03], 11.5, 0] } });
  map.addLayer({ id: "extent-line", type: "line", source: "extents", minzoom: 5,
    paint: { "line-color": css("--ink-2"), "line-width": 1, "line-dasharray": [2, 2], "line-opacity": ["interpolate", ["linear"], ["zoom"], 9, 0.7, 11, 0] } });
  // Inside a city dozens of these circles lie on each other: there only the open place keeps its own.
  map.addLayer({ id: "extent-open", type: "line", source: "extents", minzoom: 9, filter: ["==", ["get", "id"], ""],
    paint: { "line-color": css("--ink"), "line-width": 1.5, "line-dasharray": [3, 2] } });
  // Journey legs: solid on al-Thurayya roads, dashed when straight (no road claimed). In a journey the part still ahead is faint.
  map.addSource("legs", { type: "geojson", data: EMPTY() });
  const round = { "line-cap": "round", "line-join": "round" }, ROAD = ["==", ["get", "via"], "thurayya"], STRAIGHT = ["==", ["get", "via"], "straight"];
  map.addLayer({ id: "legs-rest", type: "line", source: "legs", filter: ["literal", false], layout: round, paint: { "line-color": ["get", "c"], "line-width": 3, "line-opacity": legFade(0.28) } });
  map.addLayer({ id: "legs-case", type: "line", source: "legs", filter: ["literal", false], layout: round, paint: { "line-color": css("--paper"), "line-width": 8, "line-opacity": legFade(1) } });
  map.addLayer({ id: "legs-road", type: "line", source: "legs", filter: ROAD, layout: round, paint: { "line-color": ["get", "c"], "line-width": 2.2, "line-opacity": legFade(1) } });
  map.addLayer({ id: "legs-straight", type: "line", source: "legs", filter: STRAIGHT, paint: { "line-color": ["get", "c"], "line-width": 2.2, "line-dasharray": [2, 1.6], "line-opacity": legFade(1) } });
  map.addLayer({ id: "legs-hit", type: "line", source: "legs", paint: { "line-color": "#000", "line-opacity": 0, "line-width": 16 } });
  legHover();
  map.on("move", () => { queueLayout(); hideTip(); });
  map.on("movestart", () => closePicker());
  // The opening words stand on the open sea: once the reader moves the map themselves, the words leave.
  for (const t of ["dragstart", "wheel", "dblclick", "touchmove"]) map.on(t, () => showIntro(false));
  document.querySelectorAll(".maplibregl-ctrl-zoom-in, .maplibregl-ctrl-zoom-out").forEach(b => b.addEventListener("click", () => showIntro(false)));
  addEventListener("resize", queueLayout);
  mapReady = true;
  if (A) syncMap();
});
// Names of lands and seas, written on the ground itself, under roads and routes. Drawn to images: map text would need a
// glyph server and a plugin for right-to-left script.
function letter(names) {
  try {
    const features = names.map((n, i) => {
      const c = document.createElement("canvas"), g = c.getContext("2d"), px = n.kind === "land" ? 40 : 33, font = `700 ${px}px ${css("--title")}`;
      g.font = font; c.width = Math.ceil(g.measureText(n.name).width) + 16; c.height = Math.ceil(px * 1.5);
      g.font = font; g.direction = "rtl"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = css(n.kind === "land" ? "--land-name" : "--sea-name"); g.fillText(n.name, c.width / 2, c.height / 2);
      map.addImage("name-" + i, g.getImageData(0, 0, c.width, c.height), { pixelRatio: 2 });
      return { type: "Feature", properties: { ...n, i: "name-" + i }, geometry: { type: "Point", coordinates: n.at } };
    });
    map.addSource("names", { type: "geojson", data: { type: "FeatureCollection", features } });
    for (const rank of [1, 2]) map.addLayer({ id: "names-" + rank, type: "symbol", source: "names", minzoom: rank === 1 ? 0 : 4.3, maxzoom: 8, filter: ["==", ["get", "rank"], rank],
      layout: { "icon-image": ["get", "i"], "icon-rotate": ["get", "turn"], "icon-rotation-alignment": "map", "icon-allow-overlap": true, "icon-ignore-placement": true,
        "icon-size": ["interpolate", ["linear"], ["zoom"], 2.5, 0.62, 5, 1.1, 8, 1.9] },
      paint: { "icon-opacity": ["interpolate", ["linear"], ["zoom"], 3.2, ["case", ["==", ["get", "kind"], "sea"], 1, 0], 3.7, 1, 7, 1, 8, 0] } });
  } catch (err) { console.warn(err); }        // the map is complete without them
}
// A route on the overview says its name under the pointer and opens on click.
let tip = null;
// Routes are drawn for the scale of a region; inside a city their straight pieces would read as streets.
const legFade = v => ["interpolate", ["linear"], ["zoom"], 9.5, v, 12, ["*", 0.18, v]];
const lift = id => { for (const l of ["legs-road", "legs-straight"]) { map.setPaintProperty(l, "line-width", solo ? 4.5 : id ? ["case", ["==", ["get", "journey_id"], id], 5, 2.2] : 2.2);
  map.setPaintProperty(l, "line-opacity", legFade(id ? ["case", ["==", ["get", "journey_id"], id], 1, 0.35] : 1)); } };
const hideTip = () => { if (tip) { tip.remove(); tip = null; lift(); } map.getCanvas().style.cursor = ""; };
function legHover() {
  const at = e => !solo && !e.originalEvent.target.closest?.(".mk") && journey(map.queryRenderedFeatures(e.point, { layers: ["legs-hit"] })[0]?.properties.journey_id);
  map.on("mousemove", e => {
    if (map.isMoving() || !matchMedia("(hover: hover)").matches) return;
    const j = at(e);
    if (!j) return hideTip();
    if (!tip) { tip = el("div", "legtip"); document.body.append(tip); }
    if (tip.dataset.id !== j.id) { tip.dataset.id = j.id; lift(j.id); }
    tip.textContent = j.title; tip.style.left = e.originalEvent.clientX + "px"; tip.style.top = e.originalEvent.clientY + "px";
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseout", hideTip);
  map.on("click", e => {
    if (e.originalEvent.target.closest?.(".mk")) return;
    if (closeSheets()) return;
    const j = at(e);
    hideTip();
    if (j) return go("journey", j.id);
    if (!card.hidden && !solo) closeCard();
  });
}

// ---- detailed basemap (P2-14c) ----
let basemap = "streets";
try { if (localStorage.getItem("atlas.basemap") in BASEMAPS) basemap = localStorage.getItem("atlas.basemap"); } catch (e) {}
function addBasemaps() {
  const layerIds = id => BASEMAPS[id].layers.map((_, i) => "base-" + id + "-" + i);
  for (const [id, b] of Object.entries(BASEMAPS)) b.layers.forEach((l, i) => {
    const lid = layerIds(id)[i];
    map.addSource(lid, { type: "raster", tiles: l.tiles, tileSize: 256, maxzoom: l.max });
    map.addLayer({ id: lid, type: "raster", source: lid, minzoom: BASE_Z,
      layout: { visibility: id === basemap ? "visible" : "none" },
      paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], BASE_Z, 0, BASE_Z + 1.5, id === "satellite" ? 0.9 : 1],
               "raster-fade-duration": reduced ? 0 : 300, ...l.paint } });
  });
  const box = el("div", "maplibregl-ctrl basemap"), seg = el("div", "seg"), attr = el("div", "attr"), note = el("div", "note");
  box.setAttribute("role", "group"); box.setAttribute("aria-label", "نقشه‌ی زمینه در بزرگ‌نمایی زیاد");
  const failed = new Set();
  const sync = () => {
    seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === basemap)));
    attr.innerHTML = BASEMAPS[basemap].attr;
    note.textContent = failed.has(basemap) ? "کاشی‌های این نقشه بارگیری نشد؛ راه‌ها و نشانه‌ها همچنان کار می‌کنند." : "";
    note.hidden = !failed.has(basemap);
  };
  for (const [id, b] of Object.entries(BASEMAPS)) {
    const btn = el("button", null, b.name);
    btn.type = "button"; btn.dataset.id = id;
    btn.onclick = () => {
      basemap = id;
      try { localStorage.setItem("atlas.basemap", id); } catch (e) {}
      for (const k of Object.keys(BASEMAPS)) for (const lid of layerIds(k)) map.setLayoutProperty(lid, "visibility", k === id ? "visible" : "none");
      sync();
    };
    seg.append(btn);
  }
  box.append(seg, note, attr);
  map.addControl({ onAdd: () => box, onRemove: () => box.remove() }, "bottom-left");
  map.on("error", e => {           // a blocked or failing tile host: keep the globe, say so in the box
    const id = (e.sourceId || "").replace(/^base-/, "").replace(/-\d+$/, "");
    if (id in BASEMAPS) { if (!failed.has(id)) { failed.add(id); sync(); } }
    else console.warn(e.error || e);
  });
  const show = () => { box.hidden = map.getZoom() < BASE_Z; };
  map.on("zoom", show);
  sync(); show();
}

function syncMap() {
  markerObjs.forEach(m => m.remove()); markerObjs = []; markers.clear();
  if (!mapReady) return;
  const list = shownPhases(), all = k => ({ type: "FeatureCollection", features: list.flatMap(p => p[k].features) });
  const legs = EMPTY();
  legs.features = list.flatMap(p => p.legs.features.map(f => ({ ...f, properties: { ...f.properties, c: journey(f.properties.journey_id).color } })));
  map.getSource("legs").setData(legs);
  map.getSource("extents").setData(all("extents"));
  // One marker per place; places that share a coordinate form a group (layout() decides what is drawn).
  const at = new Map();
  for (const f of PLACES.values()) {
    const k = f.geometry.coordinates.join(",");
    if (!at.has(k)) at.set(k, []);
    at.get(k).push(f.properties);
  }
  GROUPS = [];
  for (const group of at.values()) {
    // The group's anchor is the place the coordinate belongs to (a city: resolution area/point); the others only
    // borrowed it because their own spot is not recorded ("shared": never drawn as if they were at a precise spot).
    const own = p => p.resolution === "area" || p.resolution === "point";
    group.sort((a, b) => (own(b) - own(a)) || (KEY.has(b.id) - KEY.has(a.id)) || (b.event_ids.length - a.event_ids.length));
    const ll = PLACES.get(group[0].id).geometry.coordinates;
    const recs = group.map((p, k) => {
      const b = el("button", "mk" + (KEY.has(p.id) ? " key" : "")), label = el("b");
      b.type = "button"; b.hidden = true; b.dataset.id = p.id;
      b.style.setProperty("--jc", eraOfPlace(p).color);
      b.append(el("i"), label);
      const marker = new ML.Marker({ element: b, anchor: "center" }).setLngLat(ll).addTo(map);
      const anchor = group.length > 1 && k === 0 && own(p), shared = group.length > 1 && !anchor;
      const r = { id: p.id, p, el: b, label, marker, group, ll, anchor, shared, prio: (KEY.get(p.id) || 0) * 1000 + p.event_ids.length, item: null };
      b.onclick = () => clickMarker(r);
      markerObjs.push(marker); markers.set(p.id, r);
      return r;
    });
    GROUPS.push({ ll, recs });
  }
  applyFilters();
}

// Marker layout (P2-14c), run on every map move (once per frame) and after filters change:
//  1. below EXPAND_Z a coordinate group is drawn as its first place, labelled "+n"; from EXPAND_Z its places fan out
//     in a column west of the shared point, each with a dashed leader line to it (their exact spots are not recorded);
//  2. markers whose dots would overlap on screen merge into the one with the highest priority (current place, key
//     cities, most events) - clicking a merged marker zooms in; places that stay stacked even at the map's maxZoom
//     (P2-14b: the Ka'ba and al-Masjid al-Haram are ~1 m apart) open a picker list instead (openPicker);
//  3. labels are placed by priority and hidden where they would cover a label or dot already placed; below
//     LABEL_Z only key cities and the current place keep a label.
const measure = () => ({ w: innerWidth, h: innerHeight, bar: document.querySelector(".bar").offsetHeight, tl: $("tl").offsetHeight });
const VIEW = measure();       // kept, not read per frame: reading it makes the browser lay the page out
addEventListener("resize", () => Object.assign(VIEW, measure()));
let GROUPS = [], currentPlace = null, zoomOnFocus = null, layoutQueued = false;
function queueLayout() {
  if (layoutQueued) return;
  layoutQueued = true;
  requestAnimationFrame(() => { layoutQueued = false; layout(); });
}
function layout() {
  if (!mapReady || !A) return;
  const z = map.getZoom(), expand = z >= EXPAND_Z, cur = currentPlace;
  if (layout.cur !== cur) { layout.cur = cur; map.setFilter("extent-open", ["==", ["get", "id"], cur || ""]); }
  const passes = r => ofTheme(r.p) && ((!r.p.event_ids.length && !solo && !period) || r.p.event_ids.some(id => catOk(id) && perOk(id) && inSolo(id)));
  // Only what is on the screen (and a label's width around it) is laid out; the rest is hidden until it comes near.
  const items = [];
  for (const g of GROUPS) {
    const pt = map.project(g.ll);
    if (pt.x < -EDGE || pt.y < -EDGE || pt.x > VIEW.w + EDGE || pt.y > VIEW.h + EDGE) continue;
    const rs = g.recs.filter(passes);
    if (!rs.length) continue;
    if (expand && rs.length > 1) {
      const fan = rs.filter(r => !r.anchor);
      if (fan.length < rs.length) items.push({ rep: rs[0], recs: [rs[0]], x: pt.x, y: pt.y, off: [0, 0], side: false, hub: true });
      const east = pt.x < 280;           // too close to the left edge (or the map controls): fan out to the right
      fan.forEach((r, k) => {
        const off = [east ? 38 : -38, Math.round((k - (fan.length - 1) / 2) * 24)];
        items.push({ rep: r, recs: [r], x: pt.x + off[0], y: pt.y + off[1], off, side: true, east });
      });
    }
    else items.push({ rep: rs.find(r => r.id === cur) || rs[0], recs: rs, x: pt.x, y: pt.y, off: [0, 0], side: false });
  }
  for (const it of items) it.prio = it.recs.reduce((m, r) => Math.max(m, r.prio + (r.id === cur ? 1e6 : 0)), 0);
  items.sort((a, b) => b.prio - a.prio);
  // Placed markers by screen cell of CLUSTER_PX: only the 3 x 3 cells around a marker can hold one that overlaps it.
  const placed = [], cells = new Map(), cell = (x, y) => Math.floor(x / CLUSTER_PX) * 1e4 + Math.floor(y / CLUSTER_PX);
  const nearest = it => {
    let best = null;
    for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++)
      for (const q of cells.get(cell(it.x + dx * CLUSTER_PX, it.y + dy * CLUSTER_PX)) || [])
      {
        const px = famous(q.rep.id) && famous(it.rep.id) ? 13 : CLUSTER_PX;      // two great cities stay two, even when they touch
        if (Math.abs(q.x - it.x) < px && Math.abs(q.y - it.y) < px && (!best || q.n < best.n)) best = q;
      }
    return best;
  };
  for (const it of items) {
    // A group's hub merges too: a marker of another group drawn on it would hide it or be hidden (P2-14b)
    const near = !it.side && nearest(it);
    if (near) { near.merged.push(it); continue; }
    it.merged = [it]; it.n = placed.length; placed.push(it);
    if (!it.side) { const k = cell(it.x, it.y); if (cells.has(k)) cells.get(k).push(it); else cells.set(k, [it]); }
  }
  const far = z < LABEL_Z && !solo && !theme;
  const dots = placed.map(it => [it.x - 8, it.y - 8, it.x + 8, it.y + 8]), labels = [];
  const kept = placed.map(it => !far || famous(it.rep.id) || it.rep.id === cur);      // from afar a known city may write over nameless dots
  const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const shownRecs = new Set();
  placed.forEach((it, i) => {
    const all = it.merged.flatMap(m => m.recs), ids = all.flatMap(r => r.p.event_ids), r = it.rep, b = r.el;
    const isCur = all.some(x => x.id === cur), more = all.length - 1;
    const known = famous(r.id), text = r.p.name_fa.replace(/\s*\([^)]*\)\s*$/, "") || r.p.name_fa;
    const dim = !ids.some(shown);
    const big = KEY.has(r.id), w = text.length * (big ? 8.4 : 6.8) + 6, h = big ? 24 : 20;
    const y = it.y, x = it.x, spots = it.side ? [["", it.east ? [x + 6, y - h / 2, x + 12 + w, y + h / 2] : [x - 12 - w, y - h / 2, x - 6, y + h / 2]]]
      : [["", [x - w / 2, y - 9 - h, x + w / 2, y - 9]], ["lb-b", [x - w / 2, y + 9, x + w / 2, y + 9 + h]], ["lb-l", [x - 12 - w, y - h / 2, x - 11, y + h / 2]], ["lb-r", [x + 11, y - h / 2, x + 12 + w, y + h / 2]]];
    let spot = isCur ? (it.side ? spots[0] : spots[cardSide === "right" ? 2 : cardSide === "left" ? 3 : 0]) : null;
    if (!spot && !dim && (!far || known))
      for (const all of far ? [true, false] : [true]) spot ||= spots.find(([, b]) => !dots.some((d, j) => j !== i && (all || kept[j]) && hit(d, b)) && !labels.some(l => hit(l, b)));
    const lab = !!spot, box = spot?.[1], where = spot?.[0] || "", minor = far && !known && !isCur;
    if (lab) labels.push(box);
    it.mergedPlaces = it.merged.length > 1;
    shownRecs.add(r); r.item = it;
    // P3-24: layout() runs once per frame while the map moves; with ~300 markers over three layers, writing every
    // attribute every frame cost more than the rest of layout(). Only what changed is written (r.st: last written).
    const st = r.st || (r.st = {});
    const offKey = it.off.join(",");
    if (st.off !== offKey) { r.marker.setOffset(it.off); st.off = offKey; }
    if (st.text !== text) { r.label.textContent = text; st.text = text; }
    if (b.hidden) b.hidden = false;
    // (classList.toggle, not className: MapLibre's own classes stay on the element)
    const cls = [it.side, !!it.east, it.side && r.shared, more > 0, dim, !lab, minor, where === "lb-b", where === "lb-l", where === "lb-r"], key = cls.join();
    if (st.cls !== key) { st.cls = key; ["side", "east", "nocoord", "clu", "dim", "nolabel", "minor", "lb-b", "lb-l", "lb-r"].forEach((c, k) => b.classList.toggle(c, cls[k])); }
    if (st.cur !== isCur) { if (isCur) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); st.cur = isCur; }
    const names = all.map(x => x.p.name_fa).join("، ");
    const hub = it.side ? r.group.find(g => g.id !== r.id && (g.resolution === "area" || g.resolution === "point")) : null;
    const noSpot = it.side ? `جای دقیق ${r.p.name_fa} ثبت نشده${hub ? ` (فقط می‌دانیم در ${hub.name_fa} است)` : ""}؛ نشانه‌ی توخالی کنار نقطه‌ی مشترک چیده شده و خط‌چین به آن می‌رسد` : "";
    const aria = it.mergedPlaces ? `${fa(all.length)} مکان نزدیک هم: ${names}. ${(big || lab) && !isCur ? `باز کردن ${r.p.name_fa}` : "بزرگ‌نمایی"}` : it.side ? `${names}. ${noSpot}` : names;
    if (st.aria !== aria) { b.setAttribute("aria-label", aria); st.aria = aria; }
    const title = it.side ? noSpot + "." : more ? `${r.p.name_fa} و ${fa(more)} مکان دیگر در همین نقطه` : text !== r.p.name_fa ? r.p.name_fa : "";
    if (st.title !== title) { b.title = title; st.title = title; }
    let lead = it.side || st.lead ? b.querySelector("s") : null;
    if (it.side) {
      if (!lead) { lead = el("s"); lead.setAttribute("aria-hidden", "true"); b.prepend(lead); st.lead = null; }
      if (st.lead !== offKey) {
        lead.style.width = Math.hypot(...it.off) + "px";
        lead.style.transform = `rotate(${Math.atan2(-it.off[1], -it.off[0])}rad)`;
        st.lead = offKey;
      }
    } else if (lead) { lead.remove(); st.lead = null; }
  });
  for (const r of markers.values()) if (!shownRecs.has(r) && (r.item || !r.el.hidden)) {
    r.el.hidden = true; r.item = null; r.el.removeAttribute("aria-current"); if (r.st) r.st.cur = false;
  }
}
function clickMarker(r) {
  const it = r.item;
  if (!it) return;
  // A dot with a name opens its text at once; a second click goes into the place and what lies around it.
  const again = r.id === currentPlace && !card.hidden, city = KEY.has(r.id);
  if (city && !again) return go("place", r.id);
  if (city && it.recs.length > 1 && map.getZoom() < EXPAND_Z) return insideCity(r.id);
  if (it.mergedPlaces) {          // several places too close to tell apart at this zoom: zoom in until they part
    // ...unless no zoom can part them: every pair would still overlap at maxZoom, or the map is already there.
    const z = map.getZoom(), k = 2 ** (map.getMaxZoom() - z);
    const apart = it.merged.some(a => it.merged.some(b => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * k >= CLUSTER_PX));
    if (!apart || z >= map.getMaxZoom() - 0.05) return openPicker(it);
    if (!again && !r.el.classList.contains("nolabel")) return go("place", r.id);
    const lls = it.merged.flatMap(m => m.recs.map(x => x.ll));
    const bounds = lls.reduce((b, ll) => b.extend(ll), new ML.LngLatBounds(lls[0], lls[0]));
    const fit = map.cameraForBounds(bounds, { padding: 70 }) || {};
    showIntro(false); closeSheets();
    const cam = { center: fit.center || map.unproject([it.x, it.y]),
                  zoom: Math.min(18, Math.max(map.getZoom() + 1.5, fit.zoom ?? 0)) };
    return camera(cam, 700);
  }
  if (it.recs.length > 1 && map.getZoom() < EXPAND_Z) zoomOnFocus = EXPAND_Z + 1;   // a place with others at its spot: open it
  go("place", r.id);
}
function insideCity(id) { zoomOnFocus = EXPAND_Z + 1; go("place", id); }

// Picker for markers that stay on top of each other at every zoom (P2-14b): a small list next to the marker, one
// button per place. Keyboard: focus moves to the first place; arrows move, Escape closes and returns to the marker.
let picker = null;
function closePicker(focusBack) {
  if (!picker) return;
  const { box, from } = picker;
  picker = null; box.remove();
  if (focusBack && from && !from.hidden) from.focus();
}
function openPicker(it) {
  closePicker();
  const recs = it.merged.flatMap(m => m.recs), from = it.rep.el;
  const box = el("div", "picker"), list = el("ul"), close = el("button", "x icon");
  close.append(icon("close"));
  box.id = "picker"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", `${fa(recs.length)} مکان روی هم`);
  close.type = "button"; close.setAttribute("aria-label", "بستن فهرست"); close.onclick = () => closePicker(true);
  for (const r of recs) {
    const li = el("li"), b = el("button", null, r.p.name_fa);
    b.type = "button"; b.dataset.id = r.id;
    b.append(el("span", "sub", resText(r.p) + (r.p.certainty ? " · جای " + (CERT[r.p.certainty] || r.p.certainty) : "")));
    if (r.id === currentPlace) b.setAttribute("aria-current", "true");
    b.onclick = () => { closePicker(); from.focus({ preventScroll: true }); go("place", r.id); };
    li.append(b); list.append(li);
  }
  box.append(el("p", null, `${fa(recs.length)} مکان در این بزرگ‌نمایی روی هم افتاده‌اند؛ یکی را انتخاب کنید:`), close, list);
  box.onkeydown = e => {
    const bs = [...box.querySelectorAll("li button")], i = bs.indexOf(document.activeElement);
    if (e.key === "Escape") { closePicker(true); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === "ArrowDown") { bs[(i + 1) % bs.length].focus(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { bs[(i - 1 + bs.length) % bs.length].focus(); e.preventDefault(); }
  };
  document.body.append(box);
  const m = $("map").getBoundingClientRect(), pt = { x: m.left + it.x, y: m.top + it.y }, w = box.offsetWidth, h = box.offsetHeight;
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  box.style.left = Math.max(8, Math.min(vw - w - 8, pt.x - w / 2)) + "px";
  box.style.top = Math.max(8, Math.min(vh - h - 8, pt.y + 14 + h > vh - 8 ? pt.y - 14 - h : pt.y + 14)) + "px";
  picker = { box, from };
  box.querySelector("li button").focus({ preventScroll: true });
}
addEventListener("pointerdown", e => { if (picker && !picker.box.contains(e.target) && e.target !== picker.from && !picker.from.contains(e.target)) closePicker(); }, true);

// ---- filters and time ribbon ----
const ofTheme = p => !THEMES[theme]?.types || THEMES[theme].types.some(t => p.types.includes(t));      // a place
const catOk = id => !theme || (THEMES[theme].cat ? A.events[id].categories.includes(THEMES[theme].cat) : A.events[id].place_ids.some(p => PLACES.has(p) && ofTheme(PLACES.get(p).properties)));
const perOk = id => !period || A.events[id].per === period;
const timeOk = id => TL.step >= TL.n || (TL.idx.has(id) && TL.idx.get(id) <= TL.step);
let onlyPerson = null;                 // a person's page: the places and routes without them step back
function setPerson(id) { if (onlyPerson === id) return; onlyPerson = id; applyFilters(); }
const shown = id => inSolo(id) && catOk(id) && perOk(id) && timeOk(id) && (!onlyPerson || !!A.events[id].person_ids?.includes(onlyPerson));

function initTimeline() {
  const r = $("tlr");
  r.max = 10000;
  r.oninput = () => { stop(); showIntro(false); setStep(stepAt(+r.value / r.max), true); };
  r.onkeydown = e => {               // the track is finer than its events: a key moves one event
    const d = { ArrowLeft: 1, ArrowDown: -1, ArrowRight: -1, ArrowUp: 1 }[e.key];
    if (d) { e.preventDefault(); stop(); showIntro(false); setStep(TL.step + d, true); r.onchange(); }
  };
  r.onchange = () => { if (!solo && TL.step < TL.n) brief(TL.list[TL.step]); };
  $("tlall").onclick = () => {
    if (solo) return leaveJourney();
    stop(); showAll();
  };
  $("play").onclick = () => TL.timer ? stop() : play();
  addEventListener("resize", () => { if (A) { measureBands(); drawTicks(); $("tlr").value = placeOf(TL.step) * $("tlr").max; } });
}
function refreshTimeline() {
  const r = $("tlr"), j = journey(solo);
  r.value = r.max; r.disabled = TL.n === 0; $("play").disabled = TL.n === 0;
  $("tl").classList.toggle("journey", !!j);
  $("tl").style.setProperty("--jc", j ? j.color : "");
  const part = !j && !!(period || theme);
  $("tlall").textContent = j ? "بستن سفر" : part ? "نمایش همه" : "همه";
  $("tlall").classList.toggle("wayback", part);
  $("tlall").title = j ? "بیرون آمدن از این سفر و دیدن همه‌ی نقشه" : "نمایش همه‌ی رویدادها، از جمله آن‌ها که جایشان در سال روشن نیست";
  drawEras(); measureBands(); drawTicks(); renderStations(); caption();
}
// A band for each period over the ribbon, as wide as its share of the events (but never too narrow for its name); a tap
// shows one alone, a second tap brings the others back.
function drawEras() {
  const n = new Map(ERAS.map(e => [e, 0]));
  for (const id of A.timeline) n.set(eraOf(id), n.get(eraOf(id)) + 1);
  $("eras").replaceChildren(...ERAS.map(e => {
    const b = button(innerWidth > 1240 ? e.name : e.short, () => pickEra(e), "");
    b.dataset.era = e.id; b.dataset.n = n.get(e);
    b.style.setProperty("--jc", e.color);
    if (wide()) { b.style.minWidth = "max-content"; b.style.flexGrow = Math.max(n.get(e), A.timeline.length * .1); b.style.flexBasis = "0"; }
    b.setAttribute("aria-pressed", String(onlyEra(e)));
    b.title = onlyEra(e) ? "نمایش همه‌ی دوره‌ها" : `تنها «${e.name}»، ${e.years}`;
    return b;
  }));
  $("eras").classList.toggle("one", !!period);
}
// Where a step stands on the track (0..1), and back: with all periods shown, each period's events lie under its own band.
let BANDS = [];
function measureBands() {
  BANDS = [];
  const box = $("eras").getBoundingClientRect();
  if (solo || period || !box.width) return;
  let from = 0;
  for (const b of $("eras").children) { const r = b.getBoundingClientRect(), n = +b.dataset.n; BANDS.push({ from, to: from += n, a: (box.right - r.right) / box.width, b: (box.right - r.left) / box.width }); }
}
function placeOf(step) {
  if (step >= TL.n) return 1;
  const g = BANDS.find(g => step < g.to);
  return g ? g.a + (g.b - g.a) * (Math.max(step, 0) - g.from + .5) / (g.to - g.from) : Math.max(step, 0) / Math.max(TL.n, 1);
}
function stepAt(x) {
  if (x >= .998) return TL.n;
  const g = BANDS.find(g => x < g.b);
  return g ? g.from + Math.max(0, Math.min(g.to - g.from - 1, Math.floor((x - g.a) / (g.b - g.a) * (g.to - g.from)))) : Math.round(x * TL.n);
}
// Steps are events, not equal times. Ticks sit where the sourced month changes (one or two years shown) or the
// sourced year changes (longer spans, e.g. up to 656), preferring round years where labels would collide.
function drawTicks() {
  if (solo) return;
  const width = $("tlr").clientWidth || 300, gap = 100 * 64 / width;   // keep labels ~64px apart
  const years = new Set(TL.list.map(id => A.events[id].y).filter(y => y != null));
  const byYear = years.size > 4, cands = [], era = eraById(period), scope = era?.from && [era.from, era.to];
  const scopeEnds = new Set(ERAS.map(e => e.to).filter(Boolean));
  let last = null;
  TL.list.forEach((id, i) => {
    const e = A.events[id];
    if (e.y == null || (!byYear && !e.m) || (byYear && scope && (e.y < scope[0] || e.y > scope[1]))) return;                   // month view: year-only dates get no tick
    const k = byYear ? `${e.y}` : `${e.y}/${e.m}`;
    if (k === last) return;
    const newYear = !last || last.split("/")[0] !== String(e.y);
    last = k;
    const round = [100, 50, 10, 5].find(r => e.y % r === 0) || 1;
    // a sourced year that ends a period is labelled first
    cands.push({ i, e, score: (cands.length ? 0 : 1e6) + (newYear ? 1000 + round + (scopeEnds.has(e.y) ? 1e4 : 0) : 0) });
  });
  if (cands.length > 1) cands.at(-1).score += 1e5;                 // both ends of the span get a label
  const picked = [];
  for (const c of [...cands].sort((a, b) => b.score - a.score || a.i - b.i)) {
    const pos = 100 * placeOf(c.i);
    if (picked.every(p => Math.abs(p.pos - pos) >= gap)) picked.push({ ...c, pos });
  }
  picked.sort((a, b) => a.pos - b.pos);
  $("tlticks").replaceChildren(...picked.map((c, k) => {
    const y = c.e.y, label = byYear ? (y > 0 ? `${fa(y)}ق` : `${fa(-y)} پ.ه`) : `${MONTHS[c.e.m - 1]} ${y > 0 ? fa(y) : fa(-y) + " پ.ه"}`;
    const s = el("span", k === 0 && c.pos < 1 ? "first" : c.pos > 98 ? "last" : null, label);
    s.style.right = c.pos + "%"; return s;
  }));
}

function setStep(step, follow, keep) {
  TL.step = Math.max(0, Math.min(TL.n, step));
  $("tlr").value = placeOf(TL.step) * $("tlr").max;
  if (follow && TL.step < TL.n) {
    const id = TL.list[TL.step], p = A.events[id].place_ids.find(q => PLACES.has(q));
    currentPlace = p || null;
    if (!card.hidden && !solo && !keep) closeCard();
    if (p && mapReady && !quiet) camera({ center: PLACES.get(p).geometry.coordinates, zoom: Math.max(map.getZoom(), 4.2) }, 800);
  }
  applyFilters(); caption(); markStation();
}
// Playing a journey opens the card of each station and waits as long as its text takes to read; playing the
// ribbon tells each event in a sentence or two beside its place.
let ended = false;                    // the journey has just been played to its end
function play() {
  if (!TL.n) return;
  showIntro(false); closeSheets();
  if (TL.step >= TL.n - (solo ? 1 : 0)) TL.step = -1;
  playing(true);
  const tick = () => {
    let s = TL.step + 1;
    while (s < TL.n && !catOk(TL.list[s])) s++;       // skip events hidden by the category filter
    if (s >= TL.n) { stop(); if (solo) { ended = true; go("journey", solo); } else { closeCard(); setStep(TL.n); } return; }
    if (!solo) { const text = brief(TL.list[s], true); setStep(s, true, true); TL.timer = setTimeout(tick, briefTime(text)); return; }
    const id = TL.list[s];
    station(id, true);
    TL.timer = setTimeout(tick, readingTime(A.events[id]));
  };
  tick();
}
const readingTime = e => { const words = `${e.title_fa} ${e.plain_fa || e.summary_fa || ""}`.split(/\s+/).length, ms = 3500 + words * 260; return Math.max(6000, Math.min(24000, ms)) / (TL.fast ? 2.5 : 1); };
const briefTime = text => Math.max(4500, 2200 + text.split(/\s+/).length * 230) / (TL.fast ? 2.5 : 1);
const speedButton = () => { const f = button(TL.fast ? "پخش آرام" : "پخش تند", () => { TL.fast = !TL.fast; f.lastChild.textContent = TL.fast ? "پخش آرام" : "پخش تند"; }); return f; };
// The short card of the time ribbon: what happened, in the first sentence or two of the event's plain text.
function brief(id, moving) {
  const e = A.events[id], parts = (e.plain_fa || e.summary_fa || "").replace(/([.؟!])\s+/g, "$1\0").split("\0"), text = parts[1] && parts[0].length + parts[1].length < 220 ? parts[0] + " " + parts[1] : parts[0];
  const acts = el("div", "acts"), place = A.places[e.place_ids[0]]?.name_fa;
  acts.append(button("شرح کامل و منابع", () => { stop(); go("event", id); }));
  if (moving) acts.append(speedButton());
  $("detail").replaceChildren(heading(e.title_fa), el("p", "meta", [when(e) || "بی‌تاریخ", place].filter(Boolean).join(" · ")), el("p", "plain", text), acts);
  history.replaceState(null, "", `#event=${encodeURIComponent(id)}`);
  const x = PLACES.get(at(id))?.geometry.coordinates[0];        // the text stands at the outer side, the middle of the map stays open
  if (x != null && (!prefer || x < 42 || x > 50)) prefer = x < 46 ? "left" : "right";
  openCard(at(id), true); showBack(); queueLayout();
  return `${e.title_fa} ${text}`;
}
function playing(yes) {
  $("play").querySelector("use").setAttribute("href", yes ? "#i-pause" : "#i-play");
  $("play").setAttribute("aria-label", yes ? "توقف" : solo ? "پخش سفر" : "پخش در زمان");
  const b = $("detail").querySelector(".playjourney");
  if (b) { b.querySelector("use").setAttribute("href", yes ? "#i-pause" : "#i-play"); b.querySelector("span").textContent = yes ? "توقف" : "پخش سفر"; }
}
function stop() { clearTimeout(TL.timer); TL.timer = null; playing(false); }
function caption() {
  const c = $("tlcap"), text = t => document.createTextNode(t);
  if (!TL.n) return c.replaceChildren(el("b", null, "نوار زمان خالی است"), text(" · یک دوره را روشن کنید."));
  const j = journey(solo);
  if (j) return c.replaceChildren(el("b", null, j.title), text(` · ${[j.years, TL.step < TL.n ? `منزل ${fa(TL.step + 1)} از ${fa(TL.n)}` : `${fa(TL.n)} منزل`].filter(Boolean).join(" · ")}`));
  if (TL.step >= TL.n) {
    const era = eraById(period), t = THEMES[theme], all = Object.keys(A.events).filter(id => catOk(id) && perOk(id)), u = all.filter(id => !A.at.has(id)).length;
    return c.replaceChildren(el("b", null, [t?.name, era?.name].filter(Boolean).join("، ") || "همه‌ی رویدادها"),
      text(` · ${fa(all.length)} رویداد${u && wide() ? `؛ ${fa(u)} رویداد که جایشان در سال روشن نیست فقط در این حالت دیده می‌شود` : ""}`));
  }
  const id = TL.list[TL.step], e = A.events[id];
  c.replaceChildren(el("b", null, when(e) || "بی‌تاریخ"), text(" · "), button(e.title_fa, () => { stop(); open("event", id); }, ""));
  if (isDraft(EPH.get(id))) c.append(dtag());
  if (e.date_inferred) {
    const s = el("span", null, " · جایگاه برآوردی");
    s.title = "منبع روز دقیق را نمی‌گوید؛ جای این رویداد روی نوار از ترتیبش در سفر و ماه یا سال آن برآورد شده است.";
    c.append(s);
  }
}
function applyFilters() {
  if (!A) return;
  layout();              // markers: hidden if no event is in a selected category; faint if none has happened yet
  if (!mapReady) return;
  const near = solo ? ["in", ["get", "id"], ["literal", [...soloIds].flatMap(id => A.events[id].place_ids)]] : null;
  for (const l of ["extent-fill", "extent-line"]) map.setFilter(l, near);
  const ok = !theme ? Object.keys(A.events).filter(shown) : [], mine = solo ? [["==", ["get", "journey_id"], solo]] : [];
  const done = ["in", ["get", "to_event"], ["literal", ok]];
  map.setFilter("legs-road", ["all", ["==", ["get", "via"], "thurayya"], done, ...mine]);
  map.setFilter("legs-straight", ["all", ["==", ["get", "via"], "straight"], done, ...mine]);
  map.setFilter("legs-hit", solo ? ["literal", false] : ["all", done]);
  map.setFilter("legs-rest", solo ? mine[0] : ["literal", !!onlyPerson]);
  map.setFilter("legs-case", solo ? ["all", ["==", ["get", "via"], "thurayya"], done, ...mine] : ["literal", false]);
  for (const l of ["legs-road", "legs-straight"]) map.setPaintProperty(l, "line-width", solo ? 4.5 : 2.2);
}

// ---- the card: one card, tied by its pointer to the place it speaks about; a bottom sheet on the phone ----
const card = $("card");
let prefer = null;                     // in a journey: the side away from the road ahead
let anchor = null, cardSide = null, cardSize = { w: 408, h: 300 }, side = null;
new ResizeObserver(() => { cardSize = { w: card.offsetWidth, h: card.offsetHeight }; placeCard(); }).observe(card);
addEventListener("resize", () => { side = null; if (!wide() && card.classList.contains("wide")) widen(false); placeCard(); });
map.on("move", () => placeCard());

function openCard(placeId, short, atop) {
  if (!$("detail").querySelector(".pcols")) $("detail").classList.remove("twopane");
  const was = card.hidden;
  card.classList.toggle("brief", !!short); card.classList.toggle("atop", !!atop);
  if (!short && !solo) prefer = null;
  showIntro(false); closeSheets(); closePicker();
  anchor = placeId && PLACES.has(placeId) ? placeId : null;
  card.hidden = false; document.body.classList.add("has-card");
  $("detail").scrollTop = 0;
  const h = $("detail").querySelector("h3"); document.title = h ? `${h.textContent}؛ ${NAME}` : NAME;      // for tabs, history and shared links
  if (was) { side = null; card.classList.remove("full"); }
  cardSize = { w: card.offsetWidth, h: card.offsetHeight };
  placeCard();
}
function closeCard() {
  widen(false);
  card.hidden = true; document.title = NAME; anchor = null; cardSide = null; setPerson(null); currentPlace = null; trail.length = 0;
  document.body.classList.remove("has-card", "card-left");
  stop();
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  if (solo) changeSolo(null); else { queueLayout(); caption(); }
  if (mapReady) map.easeTo({ padding: padding(), duration: reduced ? 0 : 300 });
}
function placeCard() {
  if (card.hidden || !wide() || card.classList.contains("wide")) return;
  const { w, h } = cardSize, top = VIEW.bar + 14, bottom = VIEW.h - VIEW.tl - 14, gap = 26;
  const pt = anchor && mapReady ? map.project(PLACES.get(anchor)?.geometry.coordinates || [0, 0]) : null;
  const fits = { right: pt && pt.x + gap + w <= VIEW.w - 12 && pt.x > 0, left: pt && pt.x - gap - w >= 12 && pt.x < VIEW.w };
  if (prefer && fits[prefer]) side = prefer;
  else if (!fits[side]) side = fits.right ? "right" : fits.left ? "left" : null;
  let x, y, s = side;
  if (s && (pt.y < top + 12 || pt.y > bottom - 12)) s = null;      // its place is off the screen: no pointer
  if (side) { x = side === "right" ? pt.x + gap : pt.x - gap - w; y = pt.y - Math.min(h * .35, 130); }
  else { x = VIEW.w - w - 20; y = top; }
  y = Math.max(top, Math.min(bottom - h, y));
  card.style.left = Math.round(x) + "px"; card.style.top = Math.round(y) + "px";
  card.dataset.side = s || "free";
  document.body.classList.toggle("card-left", x < 60);      // the zoom buttons change sides with it
  if (cardSide !== s) { cardSide = s; queueLayout(); }
  if (s) card.querySelector(".tip").style.top = Math.max(16, Math.min(h - 16, pt.y - y)) + "px";
}
function widen(yes) {
  card.classList.toggle("wide", yes); $("scrim").hidden = !yes; $("scrim").classList.remove("under");
  const b = $("widen"), t = yes ? "بازگشت کنار نقشه" : "خواندن در صفحه‌ی پهن";
  b.querySelector("use").setAttribute("href", yes ? "#i-narrow" : "#i-wide"); b.title = t; b.setAttribute("aria-label", t);
  if (yes) stop();
  if (!card.hidden && currentPlace && location.hash.startsWith("#place=") && $("detail").querySelector(".narrs")) drawPlace(currentPlace);
  if (!card.hidden) placeCard();
}
$("widen").onclick = () => widen(!card.classList.contains("wide"));
$("scrim").onclick = () => { widen(false); closeSheets(); };
$("close").onclick = closeCard;
// Share: the phone's own share sheet where there is one, else the link is copied.
$("share").onclick = async () => {
  const b = $("share"), say = (t, ic) => { b.title = t; b.setAttribute("aria-label", t); b.querySelector("use").setAttribute("href", "#i-" + ic); };
  $("cardhead").querySelector(".sharemsg")?.remove();
  try {
    if (!wide() && navigator.share) { await navigator.share({ title: document.title, url: location.href }); return; }
    await navigator.clipboard.writeText(location.href);
    say("پیوند کپی شد", "check"); b.before(el("span", "sharemsg", "پیوند کپی شد"));
  } catch (e) { if (e.name === "AbortError") return; b.before(el("span", "sharemsg vno", "کپی نشد؛ نشانی بالای مرورگر را بردارید")); }
  setTimeout(() => { say("فرستادن پیوند", "share"); $("cardhead").querySelector(".sharemsg")?.remove(); }, 2600);
};
// Phone: drag the head up for the whole screen, down to halve or close.
{
  const head = $("cardhead");
  let y0 = null, dy = 0;
  head.onpointerdown = e => { if (wide() || e.target.closest("button")) return; y0 = e.clientY; dy = 0; head.setPointerCapture(e.pointerId); card.classList.add("dragging"); };
  head.onpointermove = e => { if (y0 == null) return; dy = e.clientY - y0; card.style.setProperty("--drag", Math.max(dy, card.classList.contains("full") ? 0 : -60) + "px"); };
  const end = () => {
    if (y0 == null) return;
    y0 = null; card.classList.remove("dragging"); card.style.removeProperty("--drag");
    const full = card.classList.contains("full");
    if (Math.abs(dy) < 6) card.classList.toggle("full");
    else if (dy < -40) card.classList.add("full");
    else if (dy > 70) full ? card.classList.remove("full") : closeCard();
  };
  head.onpointerup = end; head.onpointercancel = end;
}
// Going deeper from inside the card leaves a way back.
const trail = [];
let deeper = false;
function dig(kind, id) { const h = $("detail").querySelector("h3")?.textContent; if (location.hash && h) trail.push({ hash: location.hash, label: h }); deeper = true; stop(); open(kind, id); }
function showBack() {
  const b = $("back"), j = journey(solo), last = trail.at(-1);
  const inJourney = !last && j && !location.hash.startsWith("#journey=");
  b.hidden = !last && !inJourney;
  if (b.hidden) return;
  b.lastElementChild.textContent = last ? last.label : "همه‌ی سفر";
  b.setAttribute("aria-label", last ? `بازگشت به ${last.label}` : "بازگشت به نمای همه‌ی سفر");
  b.onclick = () => { stop(); if (last) { trail.pop(); deeper = true; location.hash = last.hash; } else go("journey", j.id); };
}

// ---- panels opened from the bar ----
const SHEETS = ["journeys", "layers", "about"];
function closeSheets(except) {
  let any = false;
  for (const id of SHEETS) if (id !== except && !$(id).hidden) { $(id).hidden = true; $("btn-" + id).setAttribute("aria-expanded", "false"); any = true; }
  if (any && !card.classList.contains("wide")) $("scrim").hidden = true;
  return any;
}
function toggleSheet(id) {
  const open = $(id).hidden;
  closeSheets(id); closePicker(); widen(false);
  $("scrim").hidden = !(open && id === "journeys"); $("scrim").classList.toggle("under", open);
  $(id).hidden = !open; $("btn-" + id).setAttribute("aria-expanded", String(open));
  if (open) { if (id === "journeys") renderJourneys(); if (id === "about") loadBooks(); $(id).scrollTop = 0; $(id).querySelector("button:not([data-close])")?.focus({ preventScroll: true }); }
}
for (const b of document.querySelectorAll(".nav [data-theme]")) b.onclick = () => {
  closeSheets(); showIntro(false);
  if (theme === b.dataset.theme) { setFilters(null, period); if (/^#theme=/.test(location.hash)) closeCard(); } else go("theme", b.dataset.theme);
};
for (const id of SHEETS) {
  $("btn-" + id).onclick = () => toggleSheet(id);
  $(id).querySelector("[data-close]").onclick = () => { closeSheets(); $("btn-" + id).focus(); };
}
addEventListener("keydown", e => {
  if (e.key !== "Escape" || e.defaultPrevented) return;
  const openId = SHEETS.find(id => !$(id).hidden);
  if (openId) { closeSheets(); $("btn-" + openId).focus(); }
  else if (card.classList.contains("wide")) widen(false);
  else if (!card.hidden) closeCard();
});

// ---- opening ----
function showIntro(yes) {
  if ($("intro").hidden === !yes) return;
  $("intro").hidden = !yes;
}
function renderCities() {
  $("cities").replaceChildren($("cities").firstElementChild, ...START_CITIES.filter(id => PLACES.has(id)).map(id => button(PLACES.get(id).properties.name_fa, () => go("place", id), "")));
}
function home() {
  closeSheets(); stop();
  if (!card.hidden) closeCard();
  history.replaceState(null, "", location.pathname + location.search);
  showIntro(true); setStep(TL.n);
  setFilters(null, null);
  const lost = IDX.phases.filter(p => p.default && !active.has(p.id)).map(p => p.id);
  if (lost.length) setPhases(lost);
  if (mapReady) camera(START());
}
$("home").onclick = e => { e.preventDefault(); home(); };
$("tostart").onclick = home;
$("start").onclick = () => open("journey", START_JOURNEY);
$("why").onclick = () => { toggleSheet("about"); if (!$("about").hidden) { $("how").open = true; $("how").scrollIntoView({ block: "start" }); } };

// ---- journeys: chosen by the shape of their route ----
function sketch(id, legs) {
  const W = 92, H = 62, P = 7, s = svg("svg", { class: "route", viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" });
  const lines = legs.filter(f => f.properties.journey_id === id).map(f => f.geometry.coordinates).filter(c => c.length > 1);
  if (!lines.length) return s;
  const pts = lines.flat(), k = Math.cos(pts[0][1] * Math.PI / 180), X = pts.map(p => p[0] * k), Y = pts.map(p => -p[1]);
  const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  const z = Math.min((W - 2 * P) / Math.max(x1 - x0, .01), (H - 2 * P) / Math.max(y1 - y0, .01));
  const at = p => [(W - (x1 - x0) * z) / 2 + (p[0] * k - x0) * z, (H - (y1 - y0) * z) / 2 + (-p[1] - y0) * z].map(v => v.toFixed(1));
  const step = Math.max(1, Math.floor(pts.length / 160));
  s.append(svg("path", { d: lines.map(l => "M" + l.filter((_, i) => i % step === 0 || i === l.length - 1).map(p => at(p).join(" ")).join("L")).join("") }));
  const dot = (p, cls) => { const [cx, cy] = at(p); s.append(svg("circle", { cx, cy, r: 3.6, class: cls })); };
  dot(lines[0][0], "from"); dot(lines.at(-1).at(-1), "end");
  return s;
}
function renderJourneys() {
  if (!A) return;                   // the panel already says they are on their way
  const all = IDX.phases.filter(p => PH.has(p.id)).flatMap(p => PH.get(p.id).atlas.journeys.map(j => ({ ...j, phase: p.id })));
  $("tabs").replaceChildren(...ERAS.map(era => {
    const js = all.filter(j => PH.get(j.phase).atlas.events[j.event_ids[0]].per === era.id);
    if (!js.length) return "";
    const g = el("div", "jgroup"), ul = el("ul"), h = el("h3", null, era.name);
    g.style.setProperty("--jc", era.color); h.append(el("small", null, `${fa(js.length)} سفر`));
    for (const j of js) {
      const li = el("li"), b = el("button"), t = el("span"), full = j.title_fa;
      b.type = "button"; b.dataset.id = j.id; b.setAttribute("aria-pressed", String(j.id === solo));
      li.style.setProperty("--jc", journey(j.id)?.color || era.color);
      t.append(heading(jname(full), "b"), el("small", null, [jyears(full), `${fa(j.event_ids.length)}\u00a0منزل`].filter(Boolean).join(" · ")));
      if (isDraft(j.phase)) t.append(dtag());
      b.append(sketch(j.id, PH.get(j.phase).legs.features), t);
      b.onclick = () => { closeSheets(); open("journey", j.id); };
      li.append(b); ul.append(li);
    }
    g.append(h, ul); return g;
  }));
}
function renderStations() {
  const j = journey(solo);
  $("stations").replaceChildren(...(j ? j.ids.map((id, k) => {
    const e = A.events[id], li = el("li"), b = button(A.places[e.place_ids[0]]?.name_fa?.replace(/\s*\(.*$/, "") || e.title_fa, () => { stop(); go("event", id); }, "");
    // several events in one place stand close together under one name
    if (k && at(id) && at(id) === at(j.ids[k - 1])) li.className = "same";
    b.dataset.id = id; b.title = e.title_fa; b.setAttribute("aria-label", `منزل ${fa(k + 1)}، ${b.textContent}: ${e.title_fa}`);
    li.append(b); return li;
  }) : []));
  markStation();
}
function markStation() {
  if (!solo) return;
  let head;
  [...$("stations").children].forEach((li, k) => {
    const cur = k === TL.step;
    if (!li.matches(".same")) head = li;
    li.classList.toggle("mute", li !== head);
    if (cur && li !== head) { li.classList.remove("mute"); head.classList.add("mute"); }
    li.classList.toggle("done", k <= TL.step);
    if (cur) { li.firstChild.setAttribute("aria-current", "true"); const s = $("stations"), a = li.getBoundingClientRect(), b = s.getBoundingClientRect(); s.scrollBy({ left: a.left + a.width / 2 - b.left - b.width / 2 }); }
    else li.firstChild.removeAttribute("aria-current");
  });
}
function leaveJourney() { closeCard(); if (mapReady) camera({ zoom: Math.min(map.getZoom(), 4.6) }); }
// The part of a period where most of it happened: a few far places must not make the whole map small.
function heart(fs) {
  const w = fs.map(f => f.properties.event_ids.length), all = w.reduce((a, b) => a + b, 0);
  const span = k => { const s = fs.map((f, i) => [f.geometry.coordinates[k], w[i]]).sort((a, b) => a[0] - b[0]); let n = 0, lo = null, hi = null;
    for (const [v, c] of s) { n += c; if (lo == null && n > all * .05) lo = v; if (hi == null && n >= all * .95) hi = v; } return [lo, hi]; };
  const [w0, e0] = span(0), [s0, n0] = span(1);
  return fs.filter(({ geometry: { coordinates: [x, y] } }) => x >= w0 && x <= e0 && y >= s0 && y <= n0);
}
const at = id => A.events[id].place_ids.find(p => PLACES.has(p));
function fitPlaces(fs) {
  if (!mapReady || !fs.length) return;
  // Not fitBounds: on the globe it leaves the ends of a long journey under the card and the ribbon. At zoom z the globe
  // draws 512 * 2^z px per 360 degrees of longitude at the centre's latitude, and 1 / cos(latitude) of that per degree of latitude.
  const c = fs.map(f => f.geometry.coordinates), lng = c.map(p => p[0]), lat = c.map(p => p[1]);
  const W = Math.min(...lng), E = Math.max(...lng), S = Math.min(...lat), N = Math.max(...lat), p = padding(), room = wide() ? 90 : 50;
  const w = Math.max(80, innerWidth - p.right - p.left - 2 * room), h = Math.max(80, innerHeight - p.top - p.bottom - 2 * room);
  const need = Math.max((E - W) / w, (N - S) / Math.cos((S + N) / 2 * Math.PI / 180) / h, 1e-6);
  camera({ center: [(W + E) / 2, (S + N) / 2], zoom: Math.max(map.getMinZoom(), Math.min(9, Math.log2(360 / (512 * need)))) });
}
function showJourney(id) {
  setFilters(null, null);
  const j = journey(id), d = $("detail"), next = journey(NEXT_JOURNEY[id]);
  currentPlace = null;
  changeSolo(id); setStep(TL.n);
  const first = A.events[j.ids[0]], end = A.events[j.ids.at(-1)], acts = el("div", "acts");
  if (ended) acts.append(el("p", "plain fin", "پایان این سفر."));
  const playB = button("پخش سفر", () => TL.timer ? stop() : play(), ended && next ? "btn playjourney" : "btn main playjourney", "play");
  acts.append(...(ended && next ? [button(`دنباله: ${next.title}`, () => go("journey", next.id), "btn main")] : []), playB, ...(ended ? [] : [button("منزل نخست", () => go("event", j.ids[0]))]));
  d.replaceChildren(heading(j.title), el("p", "meta", [j.years, `${fa(j.ids.length)} منزل`, eraOfJourney(j).name].filter(Boolean).join(" · ")));
  if (isDraft(j.phase)) d.append(draftBadge());
  if (j.full.includes(":")) d.append(el("p", "desc", j.full.slice(j.full.indexOf(":") + 1).replace(/\s*\([^()]*[۰-۹][^()]*\)\s*$/, "").trim()));
  d.append(acts, el("h4", null, "منزل‌ها"), eventList(j.ids, true));
  if (next && !ended) { const n = el("div", "acts"); n.append(button(`دنباله: ${next.title}`, () => dig("journey", next.id))); d.append(n); }
  ended = false;
  openCard(null); showBack();
  if (!quiet) fitPlaces(j.ids.flatMap(id => A.events[id].place_ids).filter(p => PLACES.has(p)).map(p => PLACES.get(p)));
}
function station(id) { history.replaceState(null, "", `#event=${encodeURIComponent(id)}`); showEvent(id, true); playing(true); }

function renderLegend() {
  const row = (cls, text, color) => { const d = el("div"), s = el("span", cls); if (color) s.style.setProperty("--jc", color); d.append(s, el("div", null, text)); return d; };
  const eras = period ? [eraById(period)] : ERAS, lone = period && A.journeys.some(j => eraOfJourney(j).id === period);
  $("legend").replaceChildren(...eras.map(e => row("sw", `جاهای «${e.name}»`, e.color)),
    ...(period ? [] : [row("sw-more", "رنگ هر جا رنگ دوره‌ای است که بیشتر رویدادهایش در آن است؛ سفرهای هر دوره سایه‌هایی از رنگ همان دوره دارند.")]),
    ...(lone ? [row("sw", "هر سفر رنگ خودش را دارد؛ همان رنگ در فهرست «سفرها» آمده است.", A.journeys.find(j => eraOfJourney(j).id === period).color)] : []),
    row("sw-dash", "خط‌چین: راه مشخص نیست و خط مستقیم میان دو منزل کشیده شده است؛ راه کاروان اسیران همه خط‌چین است، چون منابع درباره‌اش اختلاف دارند."),
    row("sw-road", "راه‌های کهن (الثریا). خط پیوسته‌ی سفر کوتاه‌ترین راه میان دو منزل است، نه راهی که منبع نام برده باشد."),
    row("sw-area", "محدوده‌ی جای مکان: پر برای شهر، خط‌چین برای جای حدودی."),
    row("sw-more", "حلقه دور نقطه: چند مکان در همین نقطه است؛ با نزدیک شدن از هم جدا می‌شوند."),
    row("sw-name", "نام‌های کم‌رنگ روی زمین: سرزمین‌ها به نام کهن (الثریا)، بی مرز؛ نام دریاها امروزی است."),
    row("sw-nocoord", "نشانه‌ی توخالی: جای دقیق در شهر ثبت نشده است؛ جای خود نشانه معنایی ندارد."),
    row("sw-appr", "کنار هر روایت نوشته شده است که انسانی آن را تأیید کرده است یا نه."));
}
{
  const h = (t, ...ps) => [el("h3", null, t), ...ps.map(p => el("p", null, p))], box = $("method");
  const src = el("p"), a = el("a", null, "al-Thurayya Gazetteer");
  a.href = "https://althurayya.github.io/"; a.target = "_blank"; a.rel = "noopener";
  src.append("جای شهرها و راه‌های کهن از ", a, " (Romanov و Seydi، بر پایه‌ی اطلس Cornu، پروانه‌ی CC BY 4.0) است و خشکی و رودها از Natural Earth. مرزهای امروزی کشیده نشده است، چون بخشی از این تاریخ نیست. رودها و ساحل‌ها امروزی‌اند.");
  const how = el("ul");
  for (const [t, x] of [
    ["نقل در متن منبع یافت شد", "برنامه عبارت عربی را در نسخه‌ی دیجیتال همان کتاب پیدا کرده است. این همان «راستی‌آزمایی ماشینی» است و درستی خودِ خبر را ثابت نمی‌کند."],
    ["درجه‌ی ۱", "کتاب کهن، تا نزدیک سقوط بغداد (۶۵۶ق)."],
    ["درجه‌ی ۲", "کتابی که پس از آن نوشته شده و بیشتر از کتاب‌های پیش از خود نقل می‌کند."],
    ["تأیید انسانی", "یعنی کسی روایت را با کتاب سنجیده و پذیرفته است. تا آن زمان کنار روایت نوشته شده است «در انتظار تأیید انسانی»."]]) {
    const li = el("li"); li.append(el("b", null, t + ": "), x); how.append(li);
  }
  const gaps = el("p", null, "جای دقیق بسیاری از بناهای درون شهرها (مساجد، خانه‌ها و قبرهای کوفه، مدینه، مکه و…) ثبت نشده است. نقشه برای آن‌ها جای حدودی یا مختصات شهرشان را نشان می‌دهد و همین را کنارشان می‌نویسد."),
    count = el("p"), books = el("div");
  gaps.id = "gaps"; books.id = "books"; count.id = "counts";
  const link = (text, href) => { const x = el("a", null, text); x.href = href; x.target = "_blank"; x.rel = "noopener"; return x; };
  const texts = el("p"), made = el("p", null, "گردآوری روایت‌ها، ترجمه‌ی فارسی و نوشتن شرح‌ها با هوش مصنوعی انجام شده است. هر نقل از متن خود کتاب برداشته شده و نشانی دارد، ولی ترجمه یا برداشت ممکن است خطا داشته باشد. پس این سایت را راهی به سوی منابع بدانید، نه جای آن‌ها، و پیش از نقل به خود کتاب نگاه کنید.");
  made.id = "made";
  texts.append("متن عربی کتاب‌ها از پیکره‌ی ", link("OpenITI", "https://doi.org/10.5281/zenodo.17767721"), " است (پروانه‌ی CC BY-NC-SA 4.0، برای کار غیرتجاری).");
  $("tellus").append(reportBox());
  box.append(count, el("h3", null, "چگونه ساخته شده است"), made, el("h3", null, "نشانه‌های کنار هر روایت"), how,
    ...h("اگر منابع هم‌سخن نباشند", "محور کار منابع شیعی است و روایت‌های اهل‌سنت با همین نام در کنارشان آمده است. روایت‌های ناهم‌سخن در هم آمیخته نمی‌شوند: هر کدام با نام کتاب خود می‌آید و اختلافشان زیر همان رویداد نوشته شده است."),
    el("h3", null, "چه کم است"), gaps, el("h3", null, "کتاب‌ها"), books,
    el("h3", null, "منابع متن و نقشه"), texts, src,
    ...h("بی ردیابی", "سایت کوکی نمی‌گذارد و آمار بازدیدکننده جمع نمی‌کند. تنها هنگام نزدیک شدن به شهرها، نقشه‌ی زمینه از سرویسی بیرونی می‌آید که نامش پای نقشه نوشته شده است."));
}
// The list of books and the counts (data/sources.json) are fetched when the reader first opens the box.
let booksAsked = false;
function loadBooks() {
  if (booksAsked) return;
  booksAsked = true;
  $("books").replaceChildren(el("p", "sub", "فهرست کتاب‌ها در حال بارگذاری است…"));
  getJSON("data/sources.json").then(({ totals: t, sources }) => {
    $("counts").textContent = `اکنون ${fa(t.places.all)} مکان، ${fa(t.events)} رویداد و ${fa(t.narrations)} روایت از ${fa(sources.length)} کتاب در نقشه است. نقل عربی ${fa(t.verified)} روایت در متن منبع یافت شده است.`;
    $("gaps").append(` از ${fa(t.places.all)} مکان، ${fa(t.places.point)} مکان نقطه‌ی مشخص، ${fa(t.places.area)} مکان محدوده و ${fa(t.places.approximate)} مکان جای حدودی دارد؛ ${fa(t.places.borrowed)} مکان از این دسته‌ی آخر روی مختصات مکان دیگری نشسته است.${t.places.none ? ` ${fa(t.places.none)} مکان هم جایی روی نقشه ندارد.` : ""}`);
    $("books").replaceChildren(...["shia", "sunni", "other"].map(k => {
      const list = sources.filter(s => s.perspective === k), ul = el("ul", "books");
      for (const s of list) {
        const li = el("li");
        li.append(el("b", null, s.title), `، ${s.author}${s.death ? ` (د. ${fa(s.death)}ق)` : ""} `, el("span", "sub", `${fa(s.narrations)} روایت · درجه‌ی ${fa(s.tier)}`));
        ul.append(li);
      }
      return fold(`منابع ${PERSP[k]} (${fa(list.length)} کتاب)`, ul, "books");
    }));
  }).catch(err => {
    booksAsked = false; console.warn(err);
    $("books").replaceChildren(el("p", "sub", "فهرست کتاب‌ها بارگذاری نشد. این پنجره را ببندید و دوباره باز کنید."));
  });
}

const resText = p => p.resolution === "point" ? "نقطه‌ی مشخص"
  : p.resolution === "area" ? `محدوده${p.radius_km ? `، شعاع ${fa(p.radius_km)} کیلومتر` : ""}`
  : p.resolution === "approximate" ? `جای حدودی${p.radius_km ? ` ± ${fa(p.radius_km)} کیلومتر` : ""}` : "بی‌مختصات";
function placeBadges(p) {
  const box = el("div", "badges"), sh = markers.get(p.id);
  if (p.certainty) box.append(el("span", "badge " + p.certainty, "جای مکان: " + (CERT[p.certainty] || p.certainty)));
  if (sh?.shared) { const hub = sh.group.find(g => g.id !== p.id && (g.resolution === "area" || g.resolution === "point"));
    box.append(el("span", "badge approximate", hub ? `جای دقیق در ${hub.name_fa} ثبت نشده؛ مختصات همان شهر` : "جای دقیق ثبت نشده؛ مختصات با مکان‌های دیگر یکی است")); }
  else box.append(el("span", "badge", resText(p)));
  if (STATUS[p.present_status]) box.append(el("span", "badge", STATUS[p.present_status]));
  const dr = (p.phases || []).filter(isDraft);
  if (dr.length && dr.length === p.phases.length) box.append(draftBadge());
  else if (dr.length) box.append(draftBadge(`${DRAFT}: رویدادهای ${dr.map(x => sname(meta(x))).join("، ")} در این مکان`));
  return box;
}
function fold(title, body, cls) { const x = el("details", cls); x.append(el("summary", null, title), typeof body === "string" ? el("div", null, body) : body); return x; }
function whereBox(id) {
  const f = PLACES.get(id), box = el("div", "wherebox");
  if (!f) { box.append(el("span", "sub", (A.places[id]?.name_fa || id) + " (بی‌مختصات)")); return box; }
  const p = f.properties, ar = el("span", "ar", p.name_ar);
  ar.lang = "ar";
  box.append(button(p.name_fa, () => dig("place", id), "pl"), ar, placeBadges(p));
  return box;
}
// A reader's correction: a ready text that names the event and its link. The address comes from data/site-name.json.
function reportBox(what) {
  const box = el("div", "report"), acts = el("div", "acts");
  const text = () => (what ? `${what}\n${location.href}\n\n` : "") + "چه چیزی نادرست یا ناقص است:\n\n\nنشانی کتاب و صفحه، اگر می‌دانید:\n";
  const subject = what ? `نادرستی در «${what}»` : `درباره‌ی «${NAME}»`;
  const out = (label, href) => { const a = el("a", "btn", label); a.target = "_blank"; a.rel = "noopener"; a.href = "#"; a.onclick = () => { a.href = href(); }; return a; };
  if (TELEGRAM) {
    const p = el("p", null, what ? `اگر نادرستی یا کاستی دیدید یا سؤالی داشتید، به ${ASK.join(" ")} در تلگرام پیام دهید: ` : `هر جا سؤالی داشتید، به ${ASK.join(" ")} در تلگرام مراجعه کنید: `), a = el("a", "tg", `@${TELEGRAM}`);
    a.href = `https://t.me/${TELEGRAM}`; a.target = "_blank"; a.rel = "noopener"; a.dir = "ltr"; p.append(a); box.append(p);
  } else box.append(el("p", null, "بنویسید چه چیزی نادرست یا ناقص است؛ نشانی کتاب و صفحه بررسی را آسان می‌کند."));
  if (CONTACT) acts.append(out("نوشتن ایمیل", () => `mailto:${CONTACT}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text())}`));
  if (ISSUES) acts.append(out("نوشتن در GitHub", () => `${ISSUES}?title=${encodeURIComponent(subject)}&body=${encodeURIComponent(text())}`));
  if (acts.childElementCount) box.append(acts);
  if (ISSUES) box.append(el("p", "sub", "GitHub حساب رایگان می‌خواهد و نوشته‌ی شما آن‌جا برای همه دیده می‌شود."));
  return box;
}
// One narration and its source: whose book, where in it, which edition, and what has been checked.
const bookPage = n => n.locator.split("(")[0].trim();
const editionOf = n => (n.locator.match(/\((.*)\)\s*$/s)?.[1] || "").replace(/؛ صفحه بر پایه‌ی نشانگر صفحه‌ی متن OpenITI/, "").trim();
const schoolOf = n => `منبع ${PERSP[n.perspective] || n.perspective}`;
function narration(n, draft) {
  const s = A.sources[n.source_id], box = el("div", "nar"), src = el("div", "src"), marks = el("div", "marks"), ed = editionOf(n);
  if (n.id) box.dataset.nid = n.id;
  src.append(el("b", null, s ? s.title_fa : "منبع ناشناخته"), el("span", "loc", bookPage(n)));
  const by = el("div", "by", s ? `${s.author}${s.author_death_hijri ? `، درگذشته‌ی ${fa(s.author_death_hijri)}ق` : ""}` : "");
  by.append(el("span", "school", schoolOf(n)));
  if (draft) by.append(dtag());
  src.append(by);
  box.append(src);
  if (n.text_ar) { const q = el("blockquote", "text", n.text_ar); q.lang = "ar"; box.append(q); }
  if (n.translation_fa) box.append(el("div", "fa", n.translation_fa));
  const [ab, note] = approvalNodes(n.id);
  if (ed) marks.append(el("span", "ed", ed));
  marks.append(el("span", n.verified ? "vok" : "vno", n.verified ? "نقل در متن منبع یافت شد" : "هنوز راستی‌آزمایی نشده"), el("span", null, `درجه‌ی ${fa(n.tier)}`));
  if (n.url) { const a = el("a", null, "متن کامل کتاب"); a.title = "پرونده‌ی خام و بزرگ در پیکره‌ی OpenITI"; a.href = n.url; a.target = "_blank"; a.rel = "noopener"; marks.append(a); }
  marks.append(ab);
  if (note) src.after(note);
  box.append(marks);
  return box;
}
// A text cut to a few lines keeps its button only if something was really cut.
const clamped = (t, b) => requestAnimationFrame(() => { if (t.scrollHeight <= t.clientHeight + 4) { t.classList.remove("short"); b.remove(); } });
// Beside the map a long Arabic text is cut, so that its translation is in sight too.
function shortArabic(box) {
  const q = box.querySelector(".text"), b = el("button", "more-desc more-ar", "ادامه‌ی متن عربی");
  if (!q) return box;
  b.type = "button"; b.onclick = () => { q.classList.remove("short"); b.remove(); };
  q.classList.add("short"); q.after(b); clamped(q, b);
  return box;
}
const countOf = (n, what) => `${n === 1 ? "یک" : fa(n)} ${what}`;
// The narrations of one event, one at a time: a tab for each book, the text, and a way on to the next book.
function witnesses(id) {
  const list = A.events[id].narrations, draft = isDraft(EPH.get(id)), box = el("div", "wit"), page = el("div", "leaf");
  if (list.length < 2) { box.append(...list.map(n => shortArabic(narration(n, draft)))); return box; }
  const tabs = el("div", "books-row"), foot = el("div", "turn"), count = el("span", "sub");
  tabs.setAttribute("role", "tablist"); tabs.setAttribute("aria-label", "کتاب‌هایی که این رویداد را آورده‌اند");
  page.setAttribute("role", "tabpanel"); page.id = "leaf";
  const pick = (k, focus) => {
    READ.leaf.set(id, k);
    [...tabs.children].forEach((t, i) => { t.setAttribute("aria-selected", String(i === k)); t.tabIndex = i === k ? 0 : -1; });
    const t = tabs.children[k];
    page.setAttribute("aria-labelledby", t.id);
    page.replaceChildren(shortArabic(narration(list[k], draft)));
    count.textContent = `روایت ${fa(k + 1)} از ${fa(list.length)}`;
    prev.disabled = k === 0; next.disabled = k === list.length - 1;
    if (tabs.isConnected) tabs.scrollTo({ left: t.offsetLeft - (tabs.clientWidth - t.offsetWidth) / 2, behavior: reduced ? "auto" : "smooth" });
    if (focus) t.focus({ preventScroll: true });
  };
  const cur = () => READ.leaf.get(id) || 0;
  list.forEach((n, i) => {
    const t = el("button"), s = A.sources[n.source_id];
    t.type = "button"; t.id = "wit-" + i; t.setAttribute("role", "tab"); t.setAttribute("aria-controls", "leaf");
    t.append(el("b", null, s ? s.title_fa.split(/[(،]/)[0].trim() : "منبع ناشناخته"), el("small", null, bookPage(n)));
    t.onclick = () => pick(i);
    tabs.append(t);
  });
  tabs.onkeydown = e => {
    const k = { ArrowLeft: cur() + 1, ArrowRight: cur() - 1, Home: 0, End: list.length - 1 }[e.key];
    if (k == null) return;
    e.preventDefault(); if (list[k]) pick(k, true);
  };
  const turn = d => { pick(cur() + d); const top = tabs.getBoundingClientRect().top - $("detail").getBoundingClientRect().top; if (top < 0) $("detail").scrollTop += top - 8; };
  const prev = button("پیشین", () => turn(-1), "btn"), next = button("روایت بعدی", () => turn(1), "btn");
  foot.append(next, prev, count);
  box.append(tabs, page, foot);
  pick(Math.min(cur(), list.length - 1));
  return box;
}

function showEvent(id, fromPlayer) {
  const e = A.events[id], d = $("detail");
  if (!e) return;
  if (!inSolo(id)) changeSolo(null);
  if (!solo) setFilters(catOk(id) ? theme : null, perOk(id) ? period : null);
  if (solo) setStep(TL.idx.get(id));
  else if (TL.step < TL.n && !TL.timer) setStep(TL.idx.has(id) ? TL.idx.get(id) : TL.n);
  const story = el("div", "story"), proof = el("div", "proof"), more = el("div", "more"), cols = el("div", "cols"), draft = isDraft(EPH.get(id));
  const j = journey(solo) || A.journeys.find(j => j.ids.includes(id));
  story.append(heading(e.title_fa), el("p", "meta", [when(e), e.date && e.date_ce && `${fa(parseInt(e.date_ce, 10))} م`, !solo && eraOf(id).name].filter(Boolean).join(" · ")));
  if (draft) { const bx = el("div", "badges"); bx.append(draftBadge()); story.append(bx); }
  // What happened comes first, in plain words; the full account and the scholarly notes are folded under lines that name them.
  if (e.plain_fa || e.summary_fa) story.append(el("p", "plain", e.plain_fa || e.summary_fa));
  if (solo) {
    const k = j.ids.indexOf(id), last = k === j.ids.length - 1, nav = el("div", "acts"), next = journey(NEXT_JOURNEY[j.id]);
    const prev = button("پیشین", () => { stop(); go("event", j.ids[k - 1]); }); prev.disabled = k === 0;
    nav.append(last && next ? button(`دنباله: ${next.title}`, () => go("journey", next.id), "btn main") : button("منزل بعدی", () => { stop(); go("event", j.ids[k + 1]); }, "btn main"), prev);
    if (last && !next) nav.firstChild.disabled = true;
    if (!last) nav.append(button("پخش سفر", () => TL.timer ? stop() : play(), "btn playjourney", "play"));
    if (fromPlayer) nav.append(speedButton());
    story.append(nav);
  } else if (j) {
    const nav = el("div", "acts"), b = button(`منزل ${fa(j.ids.indexOf(id) + 1)} از ${fa(j.ids.length)} در «${j.title}»`, () => { changeSolo(j.id); route(); }, "btn", "route");
    nav.append(b); story.append(nav);
  }
  if (e.plain_fa && e.summary_fa) story.append(fold("شرح کامل‌تر با نام منابع", e.summary_fa, "full"));
  if (e.disputes_fa) { const x = fold(e.plain_fa ? "نکته‌ها و اختلاف منابع" : "منابع در این باره اختلاف دارند", e.disputes_fa, "disp"); x.open = !e.plain_fa && e.disputes_fa.length < 200; story.append(x); }
  if (e.date_note) story.append(fold("تاریخ این رویداد از کجا آمده است", e.date_note, "datenote"));
  for (const p of e.place_ids) more.append(whereBox(p));
  const who = (e.person_ids || []).filter(p => A.persons[p]);
  if (who.length) {
    const c = el("div", "chips");
    c.append(...who.map(p => button(A.persons[p], () => dig("person", p), "")));
    more.append(el("h4", null, "کسانی که در این رویدادند"), c);
  }
  proof.append(el("h4", null, `متن منابع (${fa(e.narrations.length)} روایت)`), ...e.narrations.map(n => narration(n, draft)));
  more.append(fold("نادرستی یا کاستی دیدید؟", reportBox(e.title_fa), "wrong"));
  cols.append(story, proof, more); d.replaceChildren(cols);
  const p = at(id);
  if (solo && p) {
    const end = j.ids.map(at).filter(Boolean).at(-1), d = PLACES.get(end).geometry.coordinates[0] - PLACES.get(p).geometry.coordinates[0];
    if (Math.abs(d) > .3 || !prefer) prefer = d >= 0 ? "left" : "right";
  }
  openCard(p); showBack(); focusPlace(p);
}
function showPlace(id) {
  const f = PLACES.get(id), d = $("detail");
  if (!f) return;
  const p = f.properties;
  if (solo) changeSolo(null);
  setFilters(ofTheme(p) && (!theme || p.event_ids.some(catOk)) ? theme : null, p.event_ids.some(perOk) ? period : null);
  if (TL.step < TL.n && !p.event_ids.some(timeOk)) setStep(TL.n);
  currentPlace = id;
  drawPlace(id);
  const kept = READ.event.has(id);
  openCard(id); if (kept && !card.classList.contains("wide")) $("detail").scrollTop = Math.max(0, ($("detail").querySelector("li.on")?.offsetTop || 0) - 6); showBack(); focusPlace(id);
}
// A place opens on its narrations. Beside the map one event is unfolded at a time, one book at a time; in wide reading the
// events stand in a column of their own and every narration of the chosen one is laid out beside it.
const READ = { event: new Map(), leaf: new Map(), era: new Map() };      // where the reader was, for the way back
function drawPlace(id) {
  const p = PLACES.get(id).properties, d = $("detail"), isWide = card.classList.contains("wide");
  const head = el("div", "phead"), title = el("div", "ptitle"), body = el("div", "narrs"), rows = byTime(p.event_ids);
  title.append(el("h3", null, p.name_fa));
  const marks = placeBadges(p);
  if (p.name_ar && p.name_ar !== p.name_fa) { const a = el("span", "title-ar", p.name_ar); a.lang = "ar"; marks.prepend(a); }
  head.append(title, marks);
  $("cardname").textContent = p.name_fa;           // beside the map the name stands in the card's head and stays while the text scrolls
  if (p.description_fa) {
    const t = el("p", "desc", p.description_fa), b = el("button", "more-desc", "ادامه");
    b.type = "button"; b.onclick = () => { t.classList.remove("short"); b.remove(); };
    const box = el("div", "descbox"); box.append(t); head.append(box);
    if (!isWide && rows.length) { t.classList.add("short"); box.append(b); clamped(t, b); }
  }
  // What else is known of the place itself comes after its narrations.
  const after = el("div", "pafter");
  const others = (markers.get(id)?.group || []).filter(g => g.id !== id);
  if (KEY.has(id) && zoomOnFocus == null && map.getZoom() < EXPAND_Z && others.length) after.append(button("دیدن درون شهر روی نقشه", () => { widen(false); insideCity(id); }));
  if (others.length) {
    const ul = el("ul", "events places"), box = el("div");
    for (const g of others) { const li = el("li"); li.append(button(g.name_fa, () => dig("place", g.id), "")); ul.append(li); }
    box.append(ul, el("p", "sub", "جای دقیق هر یک هنوز ثبت نشده است، پس روی نقشه با نشانه‌ی توخالی کنار همین نقطه چیده می‌شوند؛ جای خود نشانه معنایی ندارد."));
    after.append(fold(markers.get(id)?.anchor ? `مکان‌های درون ${p.name_fa} (${fa(others.length)})` : `مکان‌های هم‌جا روی نقشه (${fa(others.length)})`, box, "inside"));
  }
  if (p.coord_basis) after.append(fold("جای این مکان از کجا آمده است", p.coord_basis, "basis"));
  after.append(fold("نادرستی یا کاستی دیدید؟", reportBox(p.name_fa), "wrong"));

  const all = rows.flatMap(e => A.events[e].narrations), books = new Set(all.map(n => n.source_id)).size;
  const sum = el("h4", "count", countOf(all.length, "روایت"));
  sum.append(el("small", null, `${rows.length > 1 ? `در ${fa(rows.length)} رویداد، ` : ""}از ${countOf(books, "کتاب")}`));
  const eras = ERAS.filter(era => rows.some(e => eraOf(e) === era)), parts = eras.flatMap(era => partsOf(era, rows.filter(e => eraOf(e) === era), eras.length > 1)), split = rows.length > 10 && parts.length > 1;
  const pills = el("div", "erapick"), list = el("ol", "evs"), page = el("div", "opened");
  const kept = READ.event.get(id), start = rows.includes(kept) ? kept : null;
  let part = split ? (start && parts.find(x => x.ids.includes(start))) || parts.find(x => x.id === READ.era.get(id) && (!period || x.era.id === period)) || parts.find(x => x.era.id === period) || parts[0] : null;
  if (rows.length) body.append(sum);
  if (split) {
    pills.setAttribute("role", "group"); pills.setAttribute("aria-label", "دوره‌ها در این مکان");
    for (const x of parts) {
      const b = button(x.short, () => { part = x; READ.era.set(id, x.id); READ.event.delete(id); fill(); }, "");
      b.dataset.era = x.id; b.style.setProperty("--jc", x.era.color); const mine = x.ids;
      b.append(el("small", null, fa(mine.reduce((n, e) => n + A.events[e].narrations.length, 0))));
      b.setAttribute("aria-label", `${x.name}، ${b.lastChild.textContent} روایت در ${fa(mine.length)} رویداد`);
      pills.append(b);
    }
    body.append(pills);
  }
  body.append(list);

  const whole = e => button("شرح کامل این رویداد", () => dig("event", e), "whole");
  const unfold = (li, e) => {
    const box = el("div", "unf");
    box.id = "unf"; box.append(witnesses(e), whole(e)); li.append(box);
  };
  const lay = e => {                      // wide reading: the chosen event's whole set
    const x = A.events[e], draft = isDraft(EPH.get(e));
    page.replaceChildren(heading(x.title_fa, "h4"), el("p", "meta", [when(x), countOf(x.narrations.length, "روایت")].filter(Boolean).join(" · ")));
    if (x.plain_fa || x.summary_fa) page.append(el("p", "plain", x.plain_fa || x.summary_fa));
    page.append(whole(e), ...x.narrations.map(n => narration(n, draft)));
    page.scrollTop = 0;
  };
  const choose = (li, e, byHand) => {
    const was = list.querySelector("li.on"), same = was === li;
    if (isWide && same) return;
    if (was) { was.classList.remove("on"); was.querySelector(".unf")?.remove(); was.firstChild.setAttribute(isWide ? "aria-current" : "aria-expanded", "false"); }
    if (same) { READ.event.delete(id); return; }
    li.classList.add("on"); li.firstChild.setAttribute(isWide ? "aria-current" : "aria-expanded", "true");
    if (byHand) READ.event.set(id, e);
    if (isWide) lay(e);
    else { unfold(li, e); if (byHand) { const top = li.getBoundingClientRect().top - d.getBoundingClientRect().top; d.scrollBy({ top: top - 6, behavior: reduced ? "auto" : "smooth" }); } }
  };
  function fill() {
    for (const b of pills.children) b.setAttribute("aria-pressed", String(b.dataset.era === part?.id));
    list.replaceChildren();
    const mine = part ? part.ids : rows;
    for (const e of mine) {
      const x = A.events[e], li = el("li"), b = button(x.title_fa, () => choose(li, e, true), "ev");
      b.dataset.id = e; b.setAttribute(isWide ? "aria-current" : "aria-expanded", "false");
      if (isDraft(EPH.get(e))) b.firstChild.append(dtag());
      b.append(el("span", "sub", [x.y != null ? yearText(x.y) : "", rows.length > 1 && countOf(x.narrations.length, "روایت")].filter(Boolean).join(" · ")));
      li.append(b); list.append(li);
    }
    const first = mine.includes(READ.event.get(id)) ? READ.event.get(id) : mine[0];
    if (first) choose(list.children[mine.indexOf(first)], first);
  }
  fill();
  if (isWide) {
    const cols = el("div", "cols pcols"), side = el("div", "pside scroll");
    page.classList.add("scroll"); page.tabIndex = 0; page.setAttribute("aria-label", "روایات رویداد"); page.setAttribute("role", "region");
    side.append(head, body, after); cols.append(side, page); d.replaceChildren(cols);
    list.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  } else {
    d.replaceChildren(head, body, after);
  }
  d.classList.toggle("twopane", isWide);
}
// By sourced year, then the timeline's order; events the data marks as before the hijra first, other undated ones last.
function byTime(ids) {
  const order = A.at, year = id => A.events[id].y ?? (A.events[id].date_note?.startsWith("پیش از هجرت") ? -1e4 : 1e4);
  return [...ids].sort((a, b) => year(a) - year(b) || (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9));
}
function eventList(ids, asIs) {
  const ul = el("ul", "events");
  for (const id of asIs ? ids : byTime(ids)) {
    const e = A.events[id], li = el("li"), b = button(e.title_fa, () => asIs ? go("event", id) : dig("event", id), "");
    b.dataset.id = id;
    b.append(el("span", "sub", e.y != null ? yearText(e.y) : ""));
    if (isDraft(EPH.get(id))) b.firstChild.append(dtag());
    li.append(b); ul.append(li);
  }
  return ul;
}
// A long list is folded by period, and a period of many events by century; the first fold stays open.
function partsOf(era, ids, named) {
  const whole = [{ id: era.id, era, ids, name: era.name, short: era.short }];
  if (ids.length <= (named ? 40 : 20)) return whole;
  const by = new Map();
  for (const id of ids) { const y = A.events[id].y, c = y ? Math.floor((y - 1) / 100) : 99; by.set(c, [...(by.get(c) || []), id]); }
  if (by.size < 2) return whole;
  return [...by].sort((a, b) => a[0] - b[0]).map(([c, mine]) => {
    const name = c === 99 ? "بی‌سال" : `سده‌ی ${CENTURY[c]}`;
    return { id: `${era.id}-${c}`, era, ids: mine, name: named ? `${era.name}، ${name}` : name, short: named ? `${era.short}، ${name}` : name };
  });
}
const CENTURY = ["نخست", "دوم", "سوم", "چهارم", "پنجم", "ششم", "هفتم"];
function eventsByEra(ids, open = true) {
  if (ids.length <= 10) return eventList(ids);
  const box = el("div"), add = (name, mine) => {
    const x = fold(name, eventList(mine), "era");
    x.firstChild.append(el("small", null, `${fa(mine.length)} رویداد`)); x.open = open && !box.children.length;
    box.append(x);
  };
  const eras = ERAS.filter(era => ids.some(id => eraOf(id) === era));
  for (const era of eras) {
    const mine = ids.filter(id => eraOf(id) === era);
    if (mine.length <= 60) { add(era.name, mine); continue; }
    for (let c = 0; c < 7; c++) { const part = mine.filter(id => { const y = A.events[id].y; return y && Math.floor((y - 1) / 100) === c; }); if (part.length) add(`${eras.length > 1 ? era.name + "، " : ""}سده‌ی ${CENTURY[c]}`, part); }
    const rest = mine.filter(id => !A.events[id].y);
    if (rest.length) add(`${eras.length > 1 ? era.name + "، " : ""}بی‌سال`, rest);
  }
  return box;
}
// ---- one kind of thing alone (the menu), and one period alone (the ribbon) ----
const placesOfTheme = () => [...PLACES.values()].map(f => f.properties).filter(p => ofTheme(p) && p.event_ids.some(perOk));
function showTheme(id) {
  const t = THEMES[id], d = $("detail");
  if (!t) return fail("این پیوند به چیزی نمی‌رسد. از فهرست بالای صفحه یکی را برگزینید.");
  changeSolo(null); setFilters(id, period);
  const era = eraById(period), ids = Object.keys(A.events).filter(e => catOk(e) && perOk(e)), rows = t.types ? placesOfTheme() : ids;
  d.replaceChildren(el("h3", null, t.name), el("p", "meta", [`${fa(rows.length)} ${t.types ? "مکان" : "رویداد"}`, era ? `تنها در دوره‌ی ${era.name}` : "در همه‌ی دوره‌ها"].join(" · ")));
  if (era) { const acts = el("div", "acts"); acts.append(button("در همه‌ی دوره‌ها", () => { setFilters(id, null); showTheme(id); })); d.append(acts); }
  if (!rows.length) d.append(el("p", "plain", "در این دوره چیزی از این دست در نقشه نیست."));
  else if (!t.types) d.append(eventsByEra(ids));
  else d.append(placesByCountry(rows));
  currentPlace = null; openCard(null, false, true); showBack(); queueLayout();
  if (!quiet) fitPlaces(heart([...PLACES.values()].filter(f => t.types ? rows.includes(f.properties) : f.properties.event_ids.some(e => catOk(e) && perOk(e)))));
}
function placesByCountry(rows) {
  const by = new Map(), box = el("div");
  for (const p of rows) { const c = COUNTRIES[p.country] || "جاهای دیگر"; if (!by.has(c)) by.set(c, []); by.get(c).push(p); }
  for (const [name, ps] of [...by].sort((a, b) => b[1].length - a[1].length)) {
    const ul = el("ul", "events");
    for (const p of ps.sort((a, b) => a.name_fa.localeCompare(b.name_fa, "fa"))) {
      const li = el("li"), b = button(p.name_fa, () => dig("place", p.id), "");
      b.dataset.id = p.id; b.append(el("span", "sub", countOf(p.event_ids.filter(perOk).length, "رویداد"))); li.append(b); ul.append(li);
    }
    const x = fold(`${name} امروز`, ul, "era");
    x.firstChild.append(el("small", null, `${fa(ps.length)} مکان`)); x.open = !box.children.length; box.append(x);
  }
  return box;
}
function showPeriod(id) {
  const era = eraById(id), d = $("detail");
  if (!era) return fail("این پیوند به چیزی نمی‌رسد. دوره‌ها را در نوار پایین صفحه می‌بینید.");
  changeSolo(null); setFilters(theme, id);
  const ids = Object.keys(A.events).filter(perOk), acts = el("div", "acts"), govs = GOVS.filter(g => era.from && g.from < era.to && g.to > era.from);
  d.replaceChildren(el("h3", null, era.name), el("p", "meta", [era.years, `${fa(ids.length)} رویداد`].join(" · ")), el("p", "plain", era.about));
  for (const [t, { name, cat, types }] of Object.entries(THEMES)) {
    const n = cat ? ids.filter(e => A.events[e].categories.includes(cat)).length : [...PLACES.values()].filter(({ properties: p }) => types.some(x => p.types.includes(x)) && p.event_ids.some(perOk)).length;
    if (n) { const b = button(name, () => dig("theme", t)); b.append(el("small", null, fa(n))); acts.append(b); }
  }
  d.append(acts);
  if (govs.length) d.append(el("h4", null, `حکومت‌های هم‌زمان با ${era.name}`), govChart(era, govs), el("p", "sub", GOVS_NOTE));
  d.append(el("h4", null, "رویدادها"), eventsByEra(ids, !govs.length));
  currentPlace = null; openCard(null, false, true); showBack(); queueLayout();
  if (!quiet) fitPlaces([...new Set([...heart([...PLACES.values()].filter(f => f.properties.event_ids.some(perOk)))])]);
}
// The other governments of the time, each as a bar on the years of the caliphate shown; the earliest at the right.
function govChart(era, govs) {
  const ul = el("ul", "govs"), span = era.to - era.from, at = y => 100 * (Math.max(era.from, Math.min(era.to, y)) - era.from) / span;
  const axis = el("li", "axis"); axis.append(el("span", null, `${fa(era.from)}ق`), el("span", null, `${fa(era.to)}ق`));
  for (const g of govs) {
    const li = el("li"), has = g.event && A.events[g.event], row = has ? button(g.name, () => dig("event", g.event), "") : el("div"), bar = el("i"), track = el("span", "track");
    if (!has) row.append(el("span", null, g.name));
    if (has) row.title = A.events[g.event].title_fa;
    row.append(el("small", null, `${g.land} · ${g.open ? `از ${fa(g.from)}ق` : `${fa(g.from)} تا ${fa(g.to)}ق`}`), track);
    bar.style.right = at(g.from) + "%"; bar.style.width = Math.max(1.5, at(g.to) - at(g.from)) + "%"; track.append(bar);
    li.append(row); ul.append(li);
  }
  ul.append(axis);
  return ul;
}
function showPerson(id) {
  const d = $("detail"), ids = Object.keys(A.events).filter(e => A.events[e].person_ids?.includes(id));
  if (!ids.length) return;
  changeSolo(null); setFilters(null, null);
  d.replaceChildren(heading(A.persons[id]), el("h4", null, `رویدادها (${fa(ids.length)})`), eventsByEra(ids));
  currentPlace = null; openCard(null); showBack(); queueLayout();
  if (!quiet) fitPlaces(ids.flatMap(e => A.events[e].place_ids).filter(p => PLACES.has(p)).map(p => PLACES.get(p)));
}
// The zoom at which a place stands apart from a better known one beside it: a building inside a city opens inside the city.
function apartZoom(id) {
  if (KEY.has(id)) return 6;
  const me = PLACES.get(id), [x, y] = me.geometry.coordinates, k = Math.cos(y * Math.PI / 180);
  let d = 15;
  for (const [o, f] of PLACES) if (o !== id && (KEY.has(o) || f.properties.event_ids.length > me.properties.event_ids.length))
    d = Math.min(d, 111 * Math.hypot((f.geometry.coordinates[0] - x) * k, f.geometry.coordinates[1] - y));
  return d === 15 ? 6 : Math.max(6, Math.min(EXPAND_Z + 2, Math.log2(80 * 40075 * k / (512 * Math.max(d, .1)))));
}
function focusPlace(id) {
  currentPlace = id || null;
  const z = map.getZoom(), zoom = zoomOnFocus ?? Math.max(z, solo ? 5.6 : id ? apartZoom(id) : 6);
  zoomOnFocus = null;
  queueLayout();
  if (!id || quiet) return;
  camera({ center: PLACES.get(id).geometry.coordinates, zoom }, solo ? 1400 : "fly");
}

// Linkable state: #event=, #place=, #journey=, #person=<id>. A link into a phase that is not shown turns that phase on.
function go(kind, id) { if (!A) waiting(); const h = `#${kind}=${encodeURIComponent(id)}`; if (location.hash === h) route(); else location.hash = h; }
const open = go;
function target() {
  const [kind, raw] = location.hash.slice(1).split("=");       // «&…» or «?fbclid=…» may be stuck to a shared link
  let id = raw?.split(/[&?]/)[0];
  try { id = id && decodeURIComponent(id); } catch { /* a broken %: an unknown id */ }
  return [kind, id];
}
const inAtlas = (kind, id) => kind === "event" ? Object.hasOwn(A.events, id) : kind === "place" ? PLACES.has(id) : kind === "journey" ? !!journey(id)
  : kind === "person" && Object.values(A.events).some(e => e.person_ids?.includes(id));
function route(afterToggle) {
  if (!deeper) trail.length = 0;
  deeper = false;
  const [kind, id] = target();
  if (["event", "place", "journey", "person"].includes(kind) && !inAtlas(kind, id)) {
    // After the reader turned a phase off, its selection goes away; otherwise (a link, a search hit) turn it on.
    if (afterToggle) closeCard(); else reveal(kind, id);
    return;
  }
  if (kind === "theme" || kind === "period") { setPerson(null); return kind === "theme" ? showTheme(id) : showPeriod(id); }
  setPerson(kind === "person" ? id : null);
  if (kind === "event") showEvent(id);
  else if (kind === "place") showPlace(id);
  else if (kind === "journey") showJourney(id);
  else if (kind === "person") showPerson(id);
  else if (!card.hidden) closeCard();
  else if (!$("intro").hidden && mapReady) camera(START(), 0);
}
const holds = (a, kind, id) => kind === "journey" ? a.journeys.some(j => j.id === id)
  : kind === "person" ? Object.values(a.events).some(e => e.person_ids?.includes(id)) : Object.hasOwn(a.events, id);
const lists = (n, kind, id) => kind === "journey" ? n.journeys.includes(id) : (kind === "person" ? n.persons : n.events).some(r => r[0] === id);
async function reveal(kind, id) {
  // Phases not shown that hold the place or the name (from the index), or the event (fetching those phases to look).
  let want = [], lost = [];
  try {
    if (kind === "place") want = IDX.phases.filter(p => !active.has(p.id) && p.places.some(r => r[0] === id)).map(p => p.id);
    else if (NAMES) want = IDX.phases.filter(p => !active.has(p.id) && NAMES[p.id] && lists(NAMES[p.id], kind, id)).slice(0, 1).map(p => p.id);
    else for (const p of IDX.phases.filter(p => !active.has(p.id))) {
      const got = await loadPhase(p.id).catch(() => { lost.push(p.id); });
      if (got && holds(got.atlas, kind, id)) { want = [p.id]; break; }
    }
    if (want.length) lost = want;
    await Promise.all(want.map(loadPhase));
  } catch (err) { console.warn(err); return lostPhases(want); }
  if (!want.length && lost.length) return lostPhases(lost);
  if (!want.length) return fail("این پیوند به چیزی در این سایت نمی‌رسد. نامش را در جست‌وجوی بالای صفحه بنویسید.");
  want.forEach(p => active.add(p));
  rebuild();
  ({ event: showEvent, place: showPlace, journey: showJourney, person: showPerson })[kind](id);      // not quiet: this was the reader's choice
}
addEventListener("hashchange", () => A && route());
// On a slow line the texts take a while: a shared link, or a tap before they arrive, says so and opens when they do.
function waiting() { $("detail").replaceChildren(el("p", "plain loading", "نقشه و متن‌ها در راه است…")); openCard(null, true); }
if (location.hash) A ? showIntro(false) : waiting(); else if (!noMap) camera(START(), 0);
{ // the results list closes when the reader leaves it or picks something
  const box = document.querySelector(".search"), shut = () => $("hits").replaceChildren();
  $("hits").addEventListener("click", e => { if (e.target.closest("button")) { shut(); $("q").value = ""; closeSheets(); widen(false); if (!wide()) document.activeElement.blur(); } });
  box.addEventListener("focusout", e => { if (!box.contains(e.relatedTarget)) setTimeout(() => { if (!box.contains(document.activeElement)) shut(); }, 150); });
  $("q").addEventListener("focus", () => { if ($("q").value) showHits($("q").value); });
}
