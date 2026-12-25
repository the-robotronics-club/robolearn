// Python itself, on a thread of its own. The page fetches its files, because a sealed frame has no cache.
let files = {}, python;
const fetchFromOutside = self.fetch.bind(self);
self.fetch = (what, how) => {
  const name = String(what?.url ?? what).split("/").pop();
  if (!files[name]) return fetchFromOutside(what, how);
  return Promise.resolve(new Response(files[name], { headers: { "Content-Type": name.endsWith(".wasm") ? "application/wasm" : "application/octet-stream" } }));
};

async function work(data) {
  if (data.kind === "start") {
    files = data.files;
    const { loadPyodide } = await import(data.python + "pyodide.mjs");
    python = await loadPyodide({ indexURL: data.python });
    python.runPython(data.harness);
    postMessage({ kind: "ready" });
  } else {
    const run = python.globals.get("run");
    const result = run(data.source, data.check, data.goals, (goals) => postMessage({ kind: "goals", goals: JSON.parse(goals) }));
    postMessage({ kind: "result", result: JSON.parse(result) });
  }
}

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(() => work(data)).catch((e) => postMessage({ kind: "broken", message: String(e?.message ?? e) }));
};
