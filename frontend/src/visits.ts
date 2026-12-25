/**
 * Counts what gets opened, not who opens it. This browser remembers what it has already reported, so the server only has to
 * add one to a total, and is never told that two reports came from the same person. See backend/robolearn/api/visits.py.
 */
const KEY = "counted";
interface Counted { day: string; today: string[]; ever: string[] }

const browser = navigator as Navigator & { globalPrivacyControl?: boolean };
/** Robots don't count, however much we like them, and neither does anyone who asked their browser not to be tracked. */
const quiet = browser.webdriver || browser.globalPrivacyControl === true || browser.doNotTrack === "1";

let memory: Counted = { day: "", today: [], ever: [] };
let waiting: string[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

function read(): Counted {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved && typeof saved.day === "string" && Array.isArray(saved.today) && Array.isArray(saved.ever)) return saved;
  } catch { /* private browsing: remembered until the page is closed */ }
  return memory;
}

function send() {
  clearTimeout(timer);
  timer = undefined;
  if (!waiting.length) return;
  const what = waiting.splice(0, 50);
  // Nobody should have to wait for this, or notice when it fails.
  fetch("/api/visits", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ what }) }).catch(() => {});
}

export function count(what: string, once: "a day" | "ever" = "a day") {
  if (quiet) return;
  const counted = read(), today = new Date().toDateString();
  if (counted.day !== today) {
    waiting.push("visit", ...(counted.day ? ["again"] : []));
    counted.day = today;
    counted.today = [];
  }
  const list = once === "ever" ? counted.ever : counted.today;
  if (!list.includes(what)) {
    list.push(what);
    waiting.push(what);
  }
  memory = counted;
  try { localStorage.setItem(KEY, JSON.stringify(counted)); } catch { /* see above */ }
  if (waiting.length) timer ??= setTimeout(send, 1500);
}
addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(); });

const PAGES = ["start", "tutorials", "challenges", "gallery", "progress", "together"];

export function countPage(pathname: string) {
  const [page, slug] = pathname.slice(1).split("/");
  if (!page) count("page:home");
  else if (page === "paths" && slug) {
    count(`path:${slug}`);
    count(`stage:${slug}/0`, "ever");
  } else if (page === "challenges" && slug) count(`challenge:${slug}`);
  else if (page === "tutorials" && slug) count(`open:/tutorials/${slug}`);
  else if (PAGES.includes(page)) count(`page:${page}`);
}
