import { api, useAction, useLibrary } from "./api";
import { ErrorText, Notice } from "./ui";

const KEY = "after-google";

/** Where they were before they went to Google. Asking also forgets it. */
export function whereWeWere(): string {
  try {
    const back = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return back ?? "/";
  } catch {
    return "/";
  }
}

/** What the server adds to the address when somebody comes back from Google without being signed in. */
const WENT_WRONG: Record<string, string> = {
  late: "That took too long, or it started in another window. Press the button once more.",
  cancelled: "You turned around at Google’s door. No hard feelings, the button is still here.",
  failed: "Google and our server didn’t understand each other. Try again, or use a password. If it keeps happening, tell the club.",
  suspended: "This account is suspended. Ask an admin of the club.",
  taken: "That didn’t work: the Google account already opens another account here.",
};

export const WentWrong = ({ result }: { result: string }) =>
  WENT_WRONG[result] ? <Notice kind={result === "cancelled" ? "info" : "error"}>{WENT_WRONG[result]}</Notice> : null;

/** Google's own picture of the button, as its rules ask. Nothing at all when the server has not been registered at Google. */
export function GoogleButton({ back }: { back: string }) {
  const on = useLibrary().data?.google;
  const go = useAction(() => api<{ url: string }>("/auth/google", { method: "POST" }), ({ url }) => {
    try { sessionStorage.setItem(KEY, back); } catch { /* private browsing: they land on the first page */ }
    location.assign(url);
  });
  if (!on) return null;
  return (
    <>
      <button type="button" className="google" aria-label="Sign in with Google" disabled={go.isPending} onClick={() => go.mutate(undefined)} />
      <ErrorText error={go.error} />
    </>
  );
}
