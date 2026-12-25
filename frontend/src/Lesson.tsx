import { useState, type ReactNode } from "react";
import type { LessonText, Part, Tutorial } from "./api";
import { Player } from "./Tutorial";
import { Cover, cap } from "./ui";

/** Plain text with a little structure: paragraphs, "- " and "1. " lists, **bold**, `code` and web addresses. Never HTML. */
export function Prose({ children }: { children: string }) {
  const blocks: { is: "p" | "ul" | "ol"; lines: string[] }[] = [];
  let open = false;
  for (const line of children.split("\n")) {
    const item = line.match(/^\s*(?:([-*•])|\d{1,2}[.)])\s+(.*)$/);
    const is = item ? (item[1] ? "ul" : "ol") : "p";
    if (!line.trim()) { open = false; continue; }
    const last = blocks[blocks.length - 1];
    if (last?.is === is && (open || item)) last.lines.push(item ? item[2] : line);
    else blocks.push({ is, lines: [item ? item[2] : line] });
    open = true;
  }
  return (
    <>
      {blocks.map(({ is: Is, lines }, i) => (Is === "p"
        ? <p key={i} className="prose">{inline(lines.join("\n"))}</p>
        : <Is key={i}>{lines.map((x, j) => <li key={j}>{inline(x)}</li>)}</Is>))}
    </>
  );
}

const inline = (text: string): ReactNode[] =>
  text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]}'])/).map((x, i) => {
    if (i % 2 === 0) return x;
    if (x.startsWith("`")) return <code key={i}>{x.slice(1, -1)}</code>;
    if (x.startsWith("**")) return <strong key={i}>{x.slice(2, -2)}</strong>;
    return <a key={i} href={x} target="_blank" rel="noopener noreferrer nofollow ugc">{x}</a>;
  });

/** The name of a picture says how large it is, so the page doesn't jump when it arrives. */
export function Picture({ file, alt }: { file: string; alt: string }) {
  const [width, height] = file.replace(/^.*-|\.jpg$/g, "").split("x").map(Number);
  return <img src={`/api/pictures/${file}`} alt={alt} width={width} height={height} loading="lazy" />;
}

function Code({ text, file }: { text: string; file: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="listing">
      <p><span>{file || "Code"}</span><button type="button" className="link" onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {})}>{copied ? "Copied" : "Copy"}</button></p>
      <pre tabIndex={0}>{text.replace(/^\n+|\s+$/g, "")}</pre>
    </div>
  );
}

/** A YouTube video that is only fetched when somebody wants to see it. */
export function VideoPart({ id, title }: { id: string; title: string }) {
  const [playing, play] = useState(false);
  if (playing) return <Player id={id} title={title} />;
  return <button type="button" className="film" aria-label={`Play the video: ${title}`} onClick={() => play(true)}><Cover t={{ kind: "video", cover: id, url: "https:", length: "", source: "YouTube" } as Tutorial} large /></button>;
}

function Show({ part, title }: { part: Part; title: string }) {
  if (part.type === "text") return <Prose>{part.text}</Prose>;
  if (part.type === "code") return part.text.trim() ? <Code text={part.text} file={part.file} /> : null;
  if (part.type === "video") return part.id ? <VideoPart id={part.id} title={title} /> : null;
  return (
    <figure className="shot">
      <a href={`/api/pictures/${part.file}`} target="_blank" rel="noopener" aria-label={`Open the picture${part.caption && `: ${part.caption}`}`}><Picture file={part.file} alt="" /></a>
      {part.caption && <figcaption>{part.caption}</figcaption>}
    </figure>
  );
}

/** The facts under its title. */
export const lessonFacts = (text: LessonText, by: string) => [`Written by ${by}`, text.length, cap(text.level), text.tools.length > 0 && `Uses ${text.tools.join(", ")}`].filter(Boolean).join(" · ");

export function Steps({ text }: { text: LessonText }) {
  return (
    <>
      {text.steps.length > 4 && (
        <nav className="contents" aria-label="Steps">
          <ol>{text.steps.map((s, i) => <li key={i}><a href={`#step-${i + 1}`}>{s.title || "Untitled step"}</a></li>)}</ol>
        </nav>
      )}
      {text.steps.map((s, i) => (
        <section key={i} id={`step-${i + 1}`} className="step">
          <h2><span className="number">{i + 1}<span className="sr">. </span></span>{s.title || "Untitled step"}</h2>
          {s.parts.map((p, j) => <Show key={j} part={p} title={s.title || text.title} />)}
        </section>
      ))}
    </>
  );
}
