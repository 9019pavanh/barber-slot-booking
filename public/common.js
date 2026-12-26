// Shared by the customer page (index.html) and the shop page (shop.html).
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { CONFIG } from "/config.js";

export const app = initializeApp(CONFIG);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const $ = id => document.getElementById(id);
export const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export async function login(){
  const p = new GoogleAuthProvider();
  try { await signInWithPopup(auth, p); }
  catch (e) { if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") await signInWithRedirect(auth, p); else throw e; }
}
getRedirectResult(auth).catch(() => {});
export const logout = () => signOut(auth);
// Customers book with just name and phone: a silent guest login keeps their bookings on this phone.
export const guest = () => signInAnonymously(auth);
export const onUser = fn => onAuthStateChanged(auth, fn);

// Default services. The owner can change names, minutes and prices.
export const DEFAULT_SERVICES = [
  { id: "hair", name: "Haircut", mins: 30, price: 150 },
  { id: "beard", name: "Beard trim", mins: 15, price: 80 },
  { id: "shave", name: "Shave", mins: 20, price: 80 },
  { id: "colour", name: "Hair colour", mins: 45, price: 400 },
  { id: "facial", name: "Facial / tan removal", mins: 40, price: 500 },
  { id: "massage", name: "Head massage", mins: 15, price: 100 }
];
export const LANGS = ["Kannada", "English", "Hindi", "Tamil", "Telugu", "Malayalam", "Urdu", "Bengali", "Marathi", "Odia"];
export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Time helpers. Times are minutes from midnight, dates are "YYYY-MM-DD" in the phone's own time.
export const toMin = hhmm => { const [h, m] = String(hhmm || "0:0").split(":").map(Number); return h * 60 + (m || 0); };
export const hm = m => { const h = Math.floor(m / 60), mm = String(m % 60).padStart(2, "0"); const ap = h >= 12 ? "pm" : "am"; return `${((h + 11) % 12) + 1}:${mm} ${ap}`; };
export const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const today = () => ymd(new Date());
export const addDays = (s, n) => { const d = new Date(s + "T00:00"); d.setDate(d.getDate() + n); return ymd(d); };
export const nice = s => new Date(s + "T00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const dow = s => new Date(s + "T00:00").getDay();

// Is this barber working on this date? Weekly days, minus days marked off.
export const works = (b, date) => b.active !== false && (b.days || [1, 2, 3, 4, 5, 6]).includes(dow(date)) && !(b.off || []).includes(date);

// Shop defaults. The owner can change every one of these in Settings.
export const SHOP_DEFAULTS = {
  open: "06:00", close: "22:00", buffer: 10, step: 15,
  breaks: [{ label: "Lunch", from: "13:30", to: "14:30" }, { label: "Tea", from: "17:00", to: "17:30" }],
  advance: 100,                                  // normal advance (booking amount), counted in the final bill
  peakFrom: "18:00", peakTo: "21:00", peakDays: [0, 6], peakExtra: 50,   // evenings, and all day on Sat/Sun
  urgentHours: 3, urgentExtra: 30,               // booking for a time less than 3 hours away
  earlyDays: 2, earlyOff: 30,                    // booking 2 or more days ahead
  graceMins: 15, cancelHours: 2, remindDays: 25
};
export const S = shop => ({ ...SHOP_DEFAULTS, ...shop });

export const isPeak = (shop, date, t) => { shop = S(shop); return (shop.peakDays || []).includes(dow(date)) || (t >= toMin(shop.peakFrom) && t < toMin(shop.peakTo)); };

// Advance for a booking at this date and time, with the reasons, e.g. 100 + 50 peak − 30 early.
export function advanceFor(shop, date, t){
  shop = S(shop); let amt = +shop.advance || 0; const why = [`₹${amt} booking amount`];
  if (isPeak(shop, date, t) && shop.peakExtra) { amt += +shop.peakExtra; why.push(`+₹${shop.peakExtra} peak time`); }
  const startsIn = (new Date(date + "T00:00").getTime() + t * 60000 - Date.now()) / 3600000;
  if (startsIn < shop.urgentHours && shop.urgentExtra) { amt += +shop.urgentExtra; why.push(`+₹${shop.urgentExtra} urgent (within ${shop.urgentHours} h)`); }
  const daysAhead = Math.round((new Date(date + "T00:00") - new Date(today() + "T00:00")) / 86400000);
  if (daysAhead >= shop.earlyDays && shop.earlyOff) { amt -= +shop.earlyOff; why.push(`−₹${shop.earlyOff} booked ${shop.earlyDays}+ days early`); }
  return { amount: Math.max(0, amt), why };
}

// Every start time of the day for one barber, each with a state:
//   "free", "booked", "break", "past" or "short" (not enough time before the next booking or break).
// busy = [{start, mins}] for this barber and date. need = minutes the chosen services take.
export function daySlots(shop, barber, busy, date, need){
  shop = S(shop);
  const open = toMin(shop.open), close = toMin(shop.close), gap = +shop.buffer || 0, step = +shop.step || 15;
  const brk = (barber && barber.breaks && barber.breaks.length ? barber.breaks : shop.breaks || []).map(x => ({ start: toMin(x.from), end: toMin(x.to), label: x.label || "Break" }));
  const earliest = date === today() ? nowMin() + 10 : -1;
  const out = [];
  for (let t = open; t + Math.min(need, step) <= close; t += step) {
    const inBreak = brk.find(x => t >= x.start && t < x.end);
    const inBooked = busy.find(x => t >= x.start && t < x.start + x.mins);
    let state = "free", note = "";
    if (t < earliest) state = "past";
    else if (inBooked) { state = "booked"; note = "Booked"; }
    else if (inBreak) { state = "break"; note = inBreak.label; }
    else if (t + need > close || brk.some(x => t < x.end && t + need > x.start) || busy.some(x => t < x.start + x.mins + gap && t + need + gap > x.start)) { state = "short"; note = "Not enough time"; }
    out.push({ t, state, note, peak: isPeak(shop, date, t) });
  }
  return out;
}
export const freeStarts = (shop, barber, busy, date, need) => daySlots(shop, barber, busy, date, need).filter(x => x.state === "free").map(x => x.t);

// UPI links. upi:// shows the app chooser on Android (PhonePe, Google Pay, Paytm…).
export function upiLinks(shop, amount, note){
  const q = `pa=${encodeURIComponent(shop.upi)}&pn=${encodeURIComponent(shop.name)}&am=${amount}&cu=INR&tn=${encodeURIComponent(note)}`;
  return { any: "upi://pay?" + q, phonepe: "phonepe://pay?" + q, gpay: "tez://upi/pay?" + q, paytm: "paytmmp://pay?" + q };
}
export const waLink = (phone, text) => `https://wa.me/${String(phone || "").replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}?text=${encodeURIComponent(text)}`;
export const stars = (sum, n) => n ? `★ ${(sum / n).toFixed(1)} (${n})` : "New";

// Shrink a photo to a small square JPEG (stored in the database, about 15 KB).
// Wide cover photo for the shop (about 60 KB).
export function shrinkCover(file, w = 900, h = 420){
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; const r = Math.max(w / img.width, h / img.height), sw = w / r, sh = h / r;
      c.getContext("2d").drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.72)); };
    img.onerror = rej; img.src = url;
  });
}
export function shrinkPhoto(file, size = 240){
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { const c = document.createElement("canvas"); c.width = c.height = size; const s = Math.min(img.width, img.height);
      c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.75)); };
    img.onerror = rej; img.src = url;
  });
}
// A drawn person when there is no photo. Looks differ by name, so each barber is easy to tell apart.
const hash = t => [...String(t || "")].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export function drawnFace(name, barber = true){
  const h = hash(name), pick = a => a[h % a.length], pick2 = a => a[(h >> 4) % a.length], pick3 = a => a[(h >> 8) % a.length];
  const skin = pick(["#8d5524", "#a86b3c", "#c68642", "#e0ac69", "#7a4a2a"]), hair = pick2(["#1b1b1b", "#2e1d12", "#3b2a1a", "#111"]);
  const bg = pick3(["#cfe6db", "#f3e2c4", "#d8e2f3", "#f1d7d7", "#e3dcf0"]), shirt = barber ? pick2(["#7a1f2b", "#2c3e64", "#6b2c2c", "#3a3a3a"]) : pick3(["#4a6fa5", "#a5694a", "#5c8a5c"]);
  const style = (h >> 12) % 3, beard = (h >> 14) % 2;
  const hairPath = ["M30 38 Q30 18 50 17 Q70 18 70 38 Q66 27 50 27 Q36 27 30 38Z", "M29 40 Q28 14 50 15 Q73 15 71 40 L67 30 Q60 24 50 25 Q38 24 33 31Z", "M31 36 Q33 19 50 18 Q67 19 69 36 Q62 22 46 24 Q37 26 31 36Z"][style];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/>
    <path d="M18 100 Q20 70 50 68 Q80 70 82 100Z" fill="${shirt}"/>${barber ? `<path d="M36 72 L50 100 L64 72 Q58 69 50 69 Q42 69 36 72Z" fill="#fff" opacity=".9"/><g transform="translate(66 80) rotate(-35)" stroke="#d9d9d9" stroke-width="2.4" fill="none"><circle cx="0" cy="8" r="3.2"/><circle cx="7" cy="8" r="3.2"/><path d="M1.5 5.5 L8 -9 M5.5 5.5 L-1 -9"/></g>` : ""}
    <rect x="44" y="56" width="12" height="14" rx="5" fill="${skin}"/><ellipse cx="50" cy="42" rx="19" ry="22" fill="${skin}"/>
    <path d="${hairPath}" fill="${hair}"/>${beard ? `<path d="M33 46 Q35 64 50 66 Q65 64 67 46 Q62 56 50 57 Q38 56 33 46Z" fill="${hair}" opacity=".85"/>` : `<path d="M42 54 Q50 58 58 54" stroke="${hair}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`}
    <circle cx="43" cy="42" r="2.2" fill="#1b1b1b"/><circle cx="57" cy="42" r="2.2" fill="#1b1b1b"/><path d="M38 36 Q43 33 47 35 M53 35 Q57 33 62 36" stroke="${hair}" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}
export const avatar = (b, barber = true) => `<img class="av" src="${b.photo ? esc(b.photo) : drawnFace(b.name, barber)}" alt="">`;
export function toast(msg){ let t = $("toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.append(t); } t.textContent = msg; t.className = "on"; clearTimeout(t._h); t._h = setTimeout(() => t.className = "", 2600); }

// Install as an app on the phone (Android Chrome shows the prompt; iPhone: Share → Add to Home Screen).
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(() => {});
let installEvt = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; document.getElementById("install")?.classList.remove("hide"); });
addEventListener("DOMContentLoaded", () => { const b = document.getElementById("install"); if (b) b.onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; b.classList.add("hide"); }; });

// Owner's records: one row for every day from `from` to `to`, newest first, also the days with no appointments.
// "open" = the day has passed but nobody marked it Done or Did not come. "coming" = today or later, not finished yet.
export const outcome = (b, now = today()) => b.status === "done" ? "done" : b.status === "noshow" ? "missed" : b.status === "cancelled" ? "cancelled" : b.date < now ? "open" : "coming";
export function dayRecords(list, from, to, now = today()){
  const row = date => ({ date, all: 0, done: 0, missed: 0, cancelled: 0, open: 0, coming: 0, money: 0, list: [] });
  const days = {}, total = row(""), per = {}; for (let d = from; d <= to; d = addDays(d, 1)) days[d] = row(d);
  [...list].sort((a, b) => a.start - b.start).forEach(b => { const r = days[b.date]; if (!r) return; const o = outcome(b, now); [r, total, per[b.barber] ||= { ...row(""), name: b.barberName }].forEach(x => { x.all++; x[o]++; if (o === "done") x.money += +b.total || 0; }); r.list.push(b); });
  return { days: Object.values(days).reverse(), total, per };
}
