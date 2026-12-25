import { useState } from "react";
import { api, projectsOf, tutorialsOf, useAction, useLibrary, useMe, usePeople, type Person } from "../api";
import { ErrorText, Load, Notice, plural } from "../ui";

export default function People() {
  const me = useMe();
  const library = useLibrary();
  const patch = useAction(({ username, ...json }: { username: string; role?: string; is_active?: boolean }) =>
    api(`/manage/people/${username}`, { method: "PATCH", json }));
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const reset = useAction(async ({ username, display_name }: Person) => {
    const { token } = await api<{ token: string }>(`/manage/people/${username}/reset`, { method: "POST" });
    return { name: display_name, url: `${location.origin}/reset#${token}` };
  }, setLink);
  const admin = me.data?.role === "admin";
  const path = (slug: string) => library.data?.paths.find((p) => p.slug === slug);
  return (
    <>
      <h1>People</h1>
      <ErrorText error={patch.error ?? reset.error} />
      {link && <ResetLink key={link.url} {...link} />}
      <Load query={usePeople()}>
        {(people) => (
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Name</th><th>Finished</th><th>Last tick</th><th>Role</th>{admin && <th>Access</th>}</tr></thead>
              <tbody>
                {people.map((p) => {
                  const self = p.username === me.data?.username;
                  return (
                    <tr key={p.username}>
                      <td><span className="strong">{p.display_name}</span>{p.display_name !== p.username && <span className="muted"> {p.username}</span>}</td>
                      <td>
                        {Object.entries(p.finished).map(([slug, n]) => {
                          const of = path(slug);
                          return of && (
                            <div key={slug}>
                              {of.title}: {n.tutorials} of {tutorialsOf(of).length}{!of.shelf && " tutorials"}
                              {projectsOf(of).length > 0 && `, ${n.projects} of ${projectsOf(of).length} projects`}
                            </div>
                          );
                        })}
                        {p.solved > 0 && <div>{p.solved} of {plural(library.data?.challenges.length ?? 0, "challenge")} solved</div>}
                        {Object.keys(p.finished).length === 0 && !p.solved && <span className="muted">Nothing yet</span>}
                      </td>
                      <td className="nowrap">{p.last_active ? new Date(p.last_active).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : <span className="muted">Never</span>}</td>
                      <td>
                        {admin && !self ? (
                          <select aria-label={`Role of ${p.username}`} value={p.role} onChange={(e) => patch.mutate({ username: p.username, role: e.target.value })}>
                            <option value="student">Student</option><option value="instructor">Instructor</option><option value="admin">Admin</option>
                          </select>
                        ) : p.role}
                      </td>
                      {admin && <td>{self ? "This is you" : <div className="access"><button disabled={!p.is_active || reset.isPending} onClick={() => reset.mutate(p)}>New password link<span className="sr"> for {p.username}</span></button><button onClick={() => patch.mutate({ username: p.username, is_active: !p.is_active })}>{p.is_active ? "Suspend" : "Restore"}</button></div>}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Load>
    </>
  );
}

/** Shown once: the server only keeps a fingerprint of it. */
function ResetLink({ name, url }: { name: string; url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Notice>
      Send this link to {name} yourself, in a private message. It sets a new password, works once, and ends after 24 hours.
      <span className="copy">
        <input readOnly aria-label={`Link for ${name}`} value={url} onFocus={(e) => e.target.select()} />
        <button onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy"}</button>
      </span>
    </Notice>
  );
}
