import { Link } from "react-router-dom";
import { itemsOf, questionLink, useLibrary, useUnanswered } from "../api";
import { Load, day } from "../ui";

export default function Unanswered() {
  const items = useLibrary().data?.paths.flatMap(itemsOf) ?? [];
  return (
    <>
      <h1>Questions</h1>
      <p>Questions about projects and members’ tutorials that nobody has answered yet.</p>
      <Load query={useUnanswered()}>
        {(questions) => questions.length ? (
          <ul className="tutorials">
            {questions.map((q) => {
              const x = items.find((i) => i.key === q.project);
              return x && (
                <li key={q.id} className="tutorial">
                  <p className="said">{q.body}</p>
                  <p className="facts">{q.by}, {day(q.at)}, about {(x.tutorial ?? x.project!).title}</p>
                  <div className="actions"><Link className="button" to={questionLink(x, q.id)}>Open it</Link></div>
                </li>
              );
            })}
          </ul>
        ) : <p className="muted">Every question has an answer. Enjoy the silence while it lasts.</p>}
      </Load>
    </>
  );
}
