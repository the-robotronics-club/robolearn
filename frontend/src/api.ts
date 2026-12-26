import { useMutation, useQuery, useQueryClient, hashKey, type QueryKey } from "@tanstack/react-query";

export type Kind = "video" | "playlist" | "course" | "guide" | "exercise" | "book";
export type Level = "beginner" | "intermediate" | "advanced";
export type Cost = "free" | "signup" | "trial" | "paid";
export interface Tutorial {
  title: string; url: string; source: string; kind: Kind; level: Level; length: string; cost: Cost; tools: string[];
  cover: string; note: string;
}
export interface Project { slug: string; title: string; brief: string; goals: string[]; tip: string; tools: string[]; helps: string[] }
/** challenge is the slug of one, or empty. */
export interface Stage { title: string; summary: string; tutorials: Tutorial[]; project: Project | null; challenge: string }
/** A robot problem that checks itself, in the browser. Its code comes from useChallenge. */
export interface Challenge { slug: string; title: string; level: Level; brief: string; task: string; goals: string[]; hints: string[]; helps: string[] }
/** A shelf is a list to choose from, such as books, instead of a path to follow. */
export interface Path { slug: string; title: string; summary: string; position: number; shelf: boolean; stages: Stage[] }
/** One video of a playlist. embed is false when its owner only lets it play on YouTube. */
export interface Video { id: string; title: string; seconds: number; embed: boolean }
export interface Library { site_name: string; google: boolean; paths: Path[]; playlists: Record<string, Video[]>; challenges: Challenge[] }
export interface User { username: string; display_name: string; role: "student" | "instructor" | "admin" }
/** Who is signed in, and how they can sign in. */
export interface Me extends User { google: boolean; password: boolean }
export interface Person extends User { is_active: boolean; last_active: string | null; finished: Record<string, { tutorials: number; projects: number }>; solved: number }

/** How many people each tutorial helped, and which ones helped you. */
interface Helped { counts: Record<string, number>; mine: string[] }

/** Something a member built, on another site. project is a tick key, or empty. */
export interface Build {
  id: number; url: string; site: string; title: string; author: string; image: string; project: string; note: string; by: string; at: string; mine: boolean;
}

/** by is null, and the text empty, once its author has taken a question back. */
export interface Post { id: number; body: string; by: string | null; at: string; staff: boolean; mine: boolean }
export interface Question extends Post { answers: Post[] }

/** What the server did by itself. */
interface Upkeep {
  backup: { at: string; kept: number } | null;
  links: { at: string; working: number; broken: number; unsure: { title: string; url: string; why: string }[] } | null;
}

/** A few people who take one path together. stage counts from 0; until is the last day for it, if there is a plan. */
export interface GroupSummary {
  code: string; name: string; path: string; open: boolean; pace: 0 | 7 | 14; stage: number; until: string | null; count: number; full: boolean; member: boolean; removed: boolean;
}
export interface GroupMember { id: number; name: string; you: boolean; keeper: boolean; done: string[] }
/** The rest is only there for members. */
export interface Group extends GroupSummary { keeper?: boolean; members?: GroupMember[]; recent?: { id: number; key: string; on: string }[] }

/** How often things were opened. The keys of counts are listed in backend/robolearn/api/visits.py. */
export interface Visits { since: string | null; days: { day: string; visits: number; again: number }[]; counts: Record<string, number>; accounts: number }

/** A tutorial that a member writes on this site: steps, and what is in them. */
export type Part =
  | { type: "text"; text: string } | { type: "picture"; file: string; caption: string }
  | { type: "code"; text: string; file: string } | { type: "video"; id: string };
export interface Step { title: string; parts: Part[] }
/** path is empty when its author is not sure; stage counts from 0. */
export interface LessonText { title: string; note: string; path: string; stage: number; level: Level; length: string; tools: string[]; steps: Step[] }
/** What readers see. */
export interface Lesson { code: string; text: LessonText; by: string; at: string; mine: boolean; version: number }
/** draft: being written; waiting: with the instructors; back: sent back with a remark; live: nothing newer than what readers see. */
export type LessonState = "draft" | "waiting" | "back" | "live";
export interface Draft { code: string; version: number; state: LessonState; remark: string; live: boolean; text: LessonText; by: string; mine: boolean }
export interface MyLesson { code: string; title: string; state: LessonState; live: boolean; remark: string; changed_at: string; questions: number }
export interface SentLesson { code: string; title: string; note: string; by: string; at: string; live: boolean }

/** What visitors sent in about one link. */
export interface Suggestion { kind: "tutorial" | "problem"; url: string; path: string; messages: { note: string; by: string | null; at: string }[] }

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function describe(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => {
        const where = (d.loc ?? []).filter((p: unknown) => p !== "body").map((p: unknown) => (typeof p === "number" ? p + 1 : p)).join(" › ");
        const what = String(d.msg ?? "").replace(/^Value error, /, "");
        return where ? `${where}: ${what}` : what;
      })
      .join("\n");
  }
  return "Something went wrong. Try again.";
}

export async function api<T>(path: string, init: { method?: string; json?: unknown; picture?: Blob } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: init.method ?? (init.json !== undefined || init.picture ? "POST" : "GET"),
      headers: init.picture ? { "Content-Type": "image/jpeg" } : init.json !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init.picture ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined),
    });
  } catch {
    throw new ApiError(0, "We can’t reach the server. Check your connection and try again. If that looks fine, it’s us, not you.");
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, describe(body?.detail));
  return body as T;
}

export const useMe = () => useQuery<Me | null, ApiError>({ queryKey: ["me"], queryFn: () => api("/auth/me") });
export const usePeople = () => useQuery<Person[], ApiError>({ queryKey: ["people"], queryFn: () => api("/manage/people") });
export const useSuggestions = (enabled = true) => useQuery<Suggestion[], ApiError>({ queryKey: ["suggestions"], queryFn: () => api("/manage/suggestions"), enabled });
export const useBuilds = () => useQuery<{ sites: string[]; builds: Build[] }, ApiError>({ queryKey: ["builds"], queryFn: () => api("/builds") });
export const useQuestions = (path: string) => useQuery<Record<string, Question[]>, ApiError>({ queryKey: ["questions", path], queryFn: () => api(`/questions?path=${path}`) });
export const useMyQuestions = (enabled: boolean) => useQuery<{ id: number; project: string; body: string; at: string; answers: number }[], ApiError>({ queryKey: ["my-questions"], queryFn: () => api("/questions/mine"), enabled });
export const useUnanswered = (enabled = true) => useQuery<{ id: number; project: string; body: string; at: string; by: string }[], ApiError>({ queryKey: ["unanswered"], queryFn: () => api("/manage/questions"), enabled });
export const useUpkeep = () => useQuery<Upkeep, ApiError>({ queryKey: ["upkeep"], queryFn: () => api("/manage/upkeep") });
export const useChallenge = (slug: string) => useQuery<{ starter: string; check: string }, ApiError>({ queryKey: ["challenge", slug], queryFn: () => api(`/challenges/${slug}`) });
export const useGroups = () => useQuery<{ mine: GroupSummary[]; others: GroupSummary[] }, ApiError>({ queryKey: ["groups"], queryFn: () => api("/groups") });
export const useGroup = (code: string) => useQuery<Group, ApiError>({ queryKey: ["group", code], queryFn: () => api(`/groups/${encodeURIComponent(code)}`), staleTime: 0, refetchInterval: 60_000 });
export const useVisits = (days: number) => useQuery<Visits, ApiError>({ queryKey: ["visits", days], queryFn: () => api(`/manage/visits?days=${days}`) });
export const useLesson = (code: string) => useQuery<Lesson, ApiError>({ queryKey: ["lesson", code], queryFn: () => api(`/lessons/${encodeURIComponent(code)}`) });
export const useMyLessons = (enabled = true) => useQuery<MyLesson[], ApiError>({ queryKey: ["my-lessons"], queryFn: () => saving.then(() => api("/lessons")), enabled, staleTime: 0 });
export const useSentLessons = (enabled = true) => useQuery<SentLesson[], ApiError>({ queryKey: ["sent-lessons"], queryFn: () => api("/manage/lessons"), enabled });
/** Not kept after leaving the page, so that writing never goes on from an old copy. */
export const useDraft = (code: string) => useQuery<Draft, ApiError>({ queryKey: ["draft", code], queryFn: () => saving.then(() => api(`/lessons/${encodeURIComponent(code)}/draft`)), gcTime: 0, staleTime: 0 });
/** A draft that is still being saved while its page is closing. Whoever asks for it next has to wait for that. */
let saving: Promise<unknown> = Promise.resolve();
export const waitFor = (save: Promise<unknown>) => { saving = save.catch(() => {}); };

export const useLibrary = () => useQuery<Library, ApiError>({ queryKey: ["library"], queryFn: () => api("/library") });

/**
 * A write that refreshes everything on screen afterwards. `gone` is what the page shows, if the write takes it away and `done` leaves the page:
 * it is only asked for after that, or the page would end by saying that there is no such thing.
 */
export function useAction<V, T = unknown>(run: (input: V) => Promise<T>, done?: (result: T) => void, gone?: QueryKey) {
  const client = useQueryClient();
  return useMutation<T, ApiError, V>({
    mutationFn: run,
    onSuccess: async (result) => {
      const last = gone && hashKey(gone);
      await client.invalidateQueries({ predicate: (query) => query.queryHash !== last });
      done?.(result);
      if (gone) setTimeout(() => client.invalidateQueries({ queryKey: gone, exact: true }));
    },
  });
}

// ---------------------------------------------------------------- progress

const KEY = "finished";

function readLocal(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function writeLocal(urls: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(urls));
  } catch { /* private browsing: ticks last until the page is closed */ }
}

/** Moves ticks made before signing in to the account. */
export async function claimLocalProgress() {
  const urls = readLocal();
  if (!urls.length) return;
  await api("/progress", { method: "PUT", json: { done: urls } });
  localStorage.removeItem(KEY);
}

export const youtubeId = (t: Tutorial) => new URL(t.url).searchParams.get(t.kind === "playlist" ? "list" : "v") ?? "";
export const videoUrl = (v: Video) => `https://www.youtube.com/watch?v=${v.id}`;
export const videosOf = (library: Library, t: Tutorial) => (t.kind === "playlist" && library.playlists[youtubeId(t)]) || [];
export const projectKey = (path: Path, project: Project) => `project:${path.slug}/${project.slug}`;
export const challengeKey = (challenge: Challenge) => `challenge:${challenge.slug}`;
export const tutorialsOf = (path: Path) => path.stages.flatMap((s) => s.tutorials);
export const projectsOf = (path: Path) => path.stages.flatMap((s) => (s.project ? [s.project] : []));

const LEVELS: Level[] = ["beginner", "intermediate", "advanced"];
/** Every challenge with the stage it belongs to: the easy ones first, then in the order of the paths. */
export function challengesOf(library: Library): { challenge: Challenge; path?: Path; stage: number }[] {
  const placed = library.paths.flatMap((path) => path.stages.flatMap((s, stage) => library.challenges.filter((c) => c.slug === s.challenge).map((challenge) => ({ challenge, path, stage }))));
  const all = [...placed, ...library.challenges.filter((c) => !placed.some((x) => x.challenge === c)).map((challenge) => ({ challenge, stage: 0 }))];
  return all.sort((a, b) => LEVELS.indexOf(a.challenge.level) - LEVELS.indexOf(b.challenge.level));
}

/** Things worth a celebration: "tick" when something is ticked, "hello" when someone signs in. */
export const events = new EventTarget();
export interface Tick { library: Library; before: Set<string>; after: Set<string> }

type Change = { done: string[]; undone: string[] };

/** What a tick means for the rest: finishing the last video finishes its playlist, and the other way round. */
export function changeFor(library: Library, done: Set<string>, key: string, on: boolean): Change {
  const change: Change = { done: on ? [key] : [], undone: on ? [] : [key] };
  const seen = new Set<string>();
  for (const t of library.paths.flatMap(tutorialsOf)) {
    const videos = videosOf(library, t).map(videoUrl);
    if (!videos.length || seen.has(t.url)) continue;
    seen.add(t.url);
    if (t.url === key) {
      // Ticking a whole playlist leaves its videos alone, so a slip of the mouse can be undone.
      if (!on && videos.every((v) => done.has(v))) change.undone.push(...videos);
    } else if (videos.includes(key)) {
      const others = videos.filter((v) => v !== key);
      if (on && others.every((v) => done.has(v))) change.done.push(t.url);
      if (!on && done.has(t.url)) {
        change.undone.push(t.url);
        change.done.push(...others.filter((v) => !done.has(v)));
      }
    }
  }
  return change;
}

const apply = (list: string[], { done, undone }: Change) =>
  list.filter((k) => !undone.includes(k)).concat(done.filter((k) => !list.includes(k) || undone.includes(k)));

/** What has been finished: kept in the account when signed in, otherwise in this browser. */
export function useProgress() {
  const client = useQueryClient();
  const library = useLibrary().data;
  const me = useMe();
  const user = me.data;
  const queryKey = ["progress", user?.username ?? null];
  const query = useQuery<string[], ApiError>({
    queryKey, enabled: me.isSuccess, queryFn: () => (user ? api("/progress") : Promise.resolve(readLocal())),
  });
  const send = useMutation<string[], ApiError, Change, { before?: string[] }>({
    mutationFn: async (change) => {
      if (user) return api("/progress", { method: "PUT", json: change });
      const next = apply(readLocal(), change);
      writeLocal(next);
      return next;
    },
    onMutate: async (change) => {
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData<string[]>(queryKey);
      client.setQueryData<string[]>(queryKey, (now = []) => apply(now, change));
      return { before };
    },
    onError: (_error, _input, context) => client.setQueryData(queryKey, context?.before),
  });
  const list = query.data ?? [];
  const toggle = (key: string, on: boolean) => {
    if (!library) return;
    const now = client.getQueryData<string[]>(queryKey) ?? [];
    const change = changeFor(library, new Set(now), key, on);
    send.mutate(change);
    if (on) events.dispatchEvent(new CustomEvent<Tick>("tick", { detail: { library, before: new Set(now), after: new Set(apply(now, change)) } }));
  };
  return { list, done: new Set(list), toggle, error: send.error, ready: query.isSuccess, signedIn: !!user };
}
export type Progress = ReturnType<typeof useProgress>;

/** The "Helped me" button. It needs an account, so that everyone counts once. */
export function useHelped() {
  const client = useQueryClient();
  const user = useMe().data;
  const queryKey = ["helped", user?.username ?? null];
  const query = useQuery<Helped, ApiError>({ queryKey, queryFn: () => api("/helped") });
  const send = useMutation<Helped, ApiError, { url: string; on: boolean }, { before?: Helped }>({
    mutationFn: (json) => api("/helped", { method: "PUT", json }),
    onMutate: async ({ url, on }) => {
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData<Helped>(queryKey);
      if (before) {
        client.setQueryData<Helped>(queryKey, {
          counts: { ...before.counts, [url]: (before.counts[url] ?? 0) + (on ? 1 : -1) },
          mine: on ? [...before.mine, url] : before.mine.filter((u) => u !== url),
        });
      }
      return { before };
    },
    onSuccess: (now) => client.setQueryData(queryKey, now),
    onError: (_error, _input, context) => client.setQueryData(queryKey, context?.before),
  });
  return { counts: query.data?.counts ?? {}, mine: query.data?.mine ?? [], press: send.mutate, error: send.error, signedIn: !!user };
}

/** The tutorial in a list that helped most people. One or two votes say little, and neither does a draw. */
export function favourite(tutorials: Tutorial[], counts: Record<string, number>): string | undefined {
  const [first, second] = tutorials.map((t) => ({ url: t.url, n: counts[t.url] ?? 0 })).sort((a, b) => b.n - a.n);
  return first && first.n >= 3 && first.n > (second?.n ?? 0) ? first.url : undefined;
}

/** A tutorial or project, and where it is. The place doubles as its id on the page: 2-3, or 2-project. */
export interface Item { path: Path; place: string; key: string; tutorial?: Tutorial; project?: Project }

export const itemsOf = (path: Path): Item[] =>
  path.stages.flatMap((s, i) => [
    ...s.tutorials.map((t, j) => ({ path, place: `${i + 1}-${j + 1}`, key: t.url, tutorial: t })),
    ...(s.project ? [{ path, place: `${i + 1}-project`, key: projectKey(path, s.project), project: s.project }] : []),
  ]);

/** Written by a member on this site. Its address is the page that shows it. */
export const isOurs = (t: Tutorial) => t.url.startsWith("/");

/** Where a question can be read: under the project, or on the page of the tutorial. */
export const questionLink = (x: Item, id: number) => (x.tutorial ? `${x.key}?question=${id}` : `/paths/${x.path.slug}?question=${id}#${x.place}`);

/** Where to go on: the playlist they are in the middle of, or else the first thing after their latest tick. */
export function nextUp(library: Library, path: Path, list: string[]): Item | undefined {
  const done = new Set(list);
  const items = itemsOf(path);
  for (const key of [...list].reverse()) {
    const at = items.findIndex((x) => x.key === key || (x.tutorial && videosOf(library, x.tutorial).some((v) => videoUrl(v) === key)));
    if (at >= 0) return items.slice(at).find((x) => !done.has(x.key)) ?? items.find((x) => !done.has(x.key));
  }
  return items[0];
}
