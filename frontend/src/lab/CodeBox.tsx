import { indentWithTab } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { Prec, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, keymap, type DecorationSet } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import { useEffect, useRef } from "react";

const colours = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword], color: "var(--code-word)", fontWeight: "600" },
  { tag: [t.string, t.special(t.string)], color: "var(--code-text)" },
  { tag: [t.number, t.bool, t.null], color: "var(--code-number)" },
  { tag: t.comment, color: "var(--ink-2)", fontStyle: "italic" },
  { tag: [t.function(t.variableName), t.function(t.definition(t.variableName))], color: "var(--link)" },
]);

/** The line that an error message is about. It is marked until the code changes. */
const mark = StateEffect.define<number | null>();
const marked = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(now, change) {
    for (const e of change.effects) {
      if (e.is(mark)) return e.value === null || e.value > change.state.doc.lines ? Decoration.none : Decoration.set([Decoration.line({ class: "wrong" }).range(change.state.doc.line(e.value).from)]);
    }
    return change.docChanged ? Decoration.none : now;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export default function CodeBox({ value, line, set, run, touch }: { value: string; line: number | null; set: (code: string) => void; run: () => void; touch: () => void }) {
  const place = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const now = useRef({ set, run, touch });
  now.current = { set, run, touch };
  useEffect(() => {
    const editor = new EditorView({
      doc: value,
      parent: place.current!,
      extensions: [
        Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => { now.current.run(); return true; } }])),
        basicSetup, keymap.of([indentWithTab]), python(), indentUnit.of("    "), syntaxHighlighting(colours), marked, EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": "Your code" }),
        EditorView.updateListener.of((u) => { if (u.docChanged) now.current.set(u.state.doc.toString()); }),
        EditorView.domEventHandlers({ focus: () => now.current.touch() }),
      ],
    });
    view.current = editor;
    return () => editor.destroy();
  }, []);
  useEffect(() => {
    const editor = view.current!;
    if (editor.state.doc.toString() !== value) editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
  }, [value]);
  useEffect(() => { view.current!.dispatch({ effects: mark.of(line) }); }, [line]);
  return <div className="code" ref={place} />;
}
