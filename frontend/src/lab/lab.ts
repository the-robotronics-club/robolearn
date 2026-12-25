import harness from "./harness.py?raw";
import page from "./sandbox.html?raw";
import worker from "./worker.js?raw";

/** Python for the browser. The version is part of the address, so this never changes under our feet. */
const PYTHON = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
const FILES = ["pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];
const LIMIT = 10; // seconds

export type Shape = [kind: string, ...rest: any[]];
export interface Round { name: string; view: [x0: number, y0: number, x1: number, y1: number]; fps: number; still: Shape[]; frames: Shape[][] }
export interface Goal { ok: boolean; said: string; round: number }
/** A goal is null when the code stopped before it was looked at. */
export interface Result { goals: (Goal | null)[]; rounds: Round[]; error: string; line: number | null; printed: string }
export type Phase = "fetching" | "starting" | "running";

let files: Promise<Record<string, ArrayBuffer>> | null = null;
let fetched = false;

function fetchFiles() {
  files ??= Promise.all(FILES.map(async (name) => {
    const response = await fetch(PYTHON + name);
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return [name, await response.arrayBuffer()] as const;
  })).then((list) => { fetched = true; return Object.fromEntries(list); });
  files.catch(() => { files = null; });
  return files;
}

type Message = { kind: "ready" } | { kind: "goals"; goals: Result["goals"] } | { kind: "result"; result: Result } | { kind: "broken"; message: string };

/** One sealed frame with Python in it. It is kept for the next run, unless the code in it got stuck. */
class Room {
  private frame = document.createElement("iframe");
  hear: (message: Message) => void = () => {};
  ready: Promise<void>;

  constructor() {
    this.frame.setAttribute("sandbox", "allow-scripts");
    this.frame.hidden = true;
    this.frame.title = "Python";
    this.frame.srcdoc = page.replaceAll("%PYTHON%", PYTHON);
    addEventListener("message", this.listen);
    this.ready = new Promise((ok, no) => {
      this.hear = (m) => (m.kind === "ready" ? ok() : m.kind === "broken" && no(new Error(m.message)));
      this.frame.onload = () => fetchFiles().then((found) => this.post({ kind: "start", worker, harness, python: PYTHON, files: found })).catch(no);
    });
    document.body.append(this.frame);
  }
  private listen = (e: MessageEvent) => { if (e.source === this.frame.contentWindow) this.hear(e.data); };
  post(message: unknown) { this.frame.contentWindow?.postMessage(message, "*"); }
  close() { removeEventListener("message", this.listen); this.frame.remove(); }
}

let room: Room | null = null;

/** Gets Python ready ahead of time, so that the first run is quick. */
export function prepare(): Room {
  if (!room) {
    const mine = (room = new Room());
    mine.ready.catch(() => { mine.close(); if (room === mine) room = null; });
  }
  return room;
}

export async function run(source: string, check: string, goals: number, tell: (phase: Phase) => void): Promise<Result> {
  const here = prepare();
  tell(fetched ? "starting" : "fetching");
  if (!fetched) fetchFiles().then(() => tell("starting"), () => {});
  try {
    await here.ready;
  } catch (e) {
    console.error(e);
    throw new Error("Python didn’t arrive. It comes from cdn.jsdelivr.net, so check your connection, and whether your network lets that through. Then try again.");
  }
  tell("running");
  return new Promise((done, fail) => {
    let known: Result["goals"] = Array(goals).fill(null);
    const giveUp = () => { clearTimeout(timer); here.close(); room = null; };
    const timer = setTimeout(() => {
      giveUp();
      prepare();
      done({ goals: known, rounds: [], line: null, printed: "", error: `Your code was still busy after ${LIMIT} seconds, so we pulled the plug. Is there a loop that never ends?` });
    }, LIMIT * 1000);
    here.hear = (m) => {
      if (m.kind === "goals") known = m.goals;
      if (m.kind === "result") { clearTimeout(timer); done(m.result); }
      if (m.kind === "broken") { giveUp(); console.error(m.message); fail(new Error("Our own checker tripped over something. That’s our fault, not yours. Try again, and tell us if it keeps happening.")); }
    };
    here.post({ kind: "run", source, check, goals });
  });
}
