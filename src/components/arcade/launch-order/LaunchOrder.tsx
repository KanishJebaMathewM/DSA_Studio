import { useRef, useState } from "react";
import {
  Check,
  CircleAlert,
  CircleCheck,
  Lightbulb,
  LockKeyhole,
  Play,
  Rocket,
} from "lucide-react";
import { PuzzleFrame } from "../PuzzleFrame";
import { createLaunch, missingPrerequisites, ROUNDS, selectTask, type LaunchState } from "./engine";
import styles from "./launch-order.css?inline";

function feedback(state: LaunchState) {
  const { tasks, completed, blocked } = state;
  const task = tasks.find((item) => item.id === blocked);
  if (task) {
    const missing = missingPrerequisites(state, task).map(
      (id) => `${id} (${tasks.find((item) => item.id === id)!.name})`,
    );
    return `${task.name} is blocked. Missing prerequisite${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}.`;
  }
  if (completed.length === tasks.length) return "Round complete. Every prerequisite came first!";
  const ready = tasks.filter(
    (item) => !completed.includes(item.id) && !missingPrerequisites(state, item).length,
  );
  if (!completed.length && tasks === ROUNDS[0])
    return "Start with A (Blueprint). It has no prerequisites.";
  return ready.length === 1
    ? `Next up: ${ready[0].id} (${ready[0].name}).`
    : "Choose any ready task. More than one order works.";
}

export default function LaunchOrder({ back }: { back: () => void }) {
  const [state, setState] = useState(() => createLaunch(ROUNDS[0]));
  const list = useRef<HTMLDivElement>(null);
  const { tasks, completed, blocked } = state;
  const complete = completed.length === tasks.length;
  const FeedbackIcon = complete ? CircleCheck : blocked ? CircleAlert : Lightbulb;
  return (
    <PuzzleFrame
      name="Launch Order"
      styles={styles}
      topic={
        <>
          <Rocket size={16} aria-hidden="true" /> Topological sort
        </>
      }
      objective="Prepare a launch"
      instructions="Complete prerequisites first."
      round={ROUNDS.indexOf(tasks)}
      count={ROUNDS.length}
      onStart={(index) => {
        setState(createLaunch(ROUNDS[index]));
        if (list.current) list.current.scrollTop = 0;
      }}
      complete={complete}
      back={back}
    >
      <div>
        <p className="puzzle-label launch-progress">
          Completed order{" "}
          <strong>
            {completed.length} / {tasks.length}
          </strong>
        </p>
        <ol className="launch-order" aria-label="Completed order">
          {tasks.map(({ id }, index) => (
            <li key={id} aria-hidden={!completed[index]} data-filled={!!completed[index]}>
              {completed[index] ?? index + 1}
            </li>
          ))}
        </ol>
      </div>
      <div className="launch-tasks" ref={list}>
        <p className="puzzle-label">Tasks &amp; direct prerequisites</p>
        {tasks.map((task) => {
          const { id, name, requires } = task;
          const done = completed.includes(id);
          const locked = missingPrerequisites(state, task).length > 0;
          const status = done ? "Done" : locked ? "Blocked" : "Ready";
          const Icon = done ? Check : locked ? LockKeyhole : Play;
          return (
            <button
              type="button"
              key={id}
              aria-disabled={done}
              data-status={status}
              data-inspected={blocked === id}
              onClick={() => setState((current) => selectTask(current, id))}
            >
              <b>{id}</b>
              <span>
                <strong>{name}</strong>
                <span>
                  {requires.length
                    ? "Requires " +
                      requires
                        .map((parent) => (completed.includes(parent) ? parent + " ✓" : parent))
                        .join(", ")
                    : "No prerequisites"}
                </span>
              </span>
              <span className="launch-status">
                <Icon size={14} aria-hidden="true" /> {status}
              </span>
            </button>
          );
        })}
      </div>
      <div
        className="puzzle-feedback"
        role="status"
        aria-atomic="true"
        data-tone={complete ? "success" : blocked ? "warning" : "info"}
      >
        <FeedbackIcon size={20} aria-hidden="true" />
        <p>
          {!blocked && completed.length > 0 && (
            <span className="sr-only">
              {completed.at(-1)} completed. {completed.length} of {tasks.length}.{" "}
            </span>
          )}
          {feedback(state)}
        </p>
      </div>
    </PuzzleFrame>
  );
}
