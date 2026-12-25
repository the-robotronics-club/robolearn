/** Pieces of the forms in which paths and tutorials are written. */

export const swap = <T,>(list: T[], i: number, j: number) => list.map((x, k) => (k === i ? list[j] : k === j ? list[i] : x));

export function Moves({ what, i, n, move, remove }: { what: string; i: number; n: number; move: (to: number) => void; remove: () => void }) {
  return (
    <span className="moves">
      <button type="button" className="ghost" disabled={i === 0} aria-label={`Move ${what} up`} onClick={() => move(i - 1)}>↑</button>
      <button type="button" className="ghost" disabled={i === n - 1} aria-label={`Move ${what} down`} onClick={() => move(i + 1)}>↓</button>
      <button type="button" className="ghost" aria-label={`Remove ${what}`} onClick={remove}>✕</button>
    </span>
  );
}

export function Field({ label, value, set, hint, area, ...rest }: {
  label: string; value: string; set: (v: string) => void; hint?: string; area?: boolean; required?: boolean; maxLength?: number;
}) {
  return (
    <label className="field">
      {label}
      {area ? <textarea rows={2} value={value} onChange={(e) => set(e.target.value)} {...rest} /> : <input value={value} onChange={(e) => set(e.target.value)} {...rest} />}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Choice<K extends string>({ label, value, set, options }: { label: string; value: K; set: (v: K) => void; options: Record<K, string> }) {
  return (
    <label className="field">{label}
      <select value={value} onChange={(e) => set(e.target.value as K)}>
        {(Object.entries(options) as [K, string][]).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
  );
}
