import { useState } from "react";
import {
  Activity,
  ArrowRightFromLine,
  ArrowRightToLine,
  CircleCheck,
  CircleAlert,
  Target,
  Zap,
} from "lucide-react";
import { PuzzleFrame } from "../PuzzleFrame";
import { ROUNDS, createWindow, isMatch, moveWindow, recommendedMove } from "./engine";
import styles from "./signal-window.css?inline";

export default function SignalWindow({ back }: { back: () => void }) {
  const [state, setState] = useState(() => createWindow(ROUNDS[0]));
  const { board, left, right, sum } = state;
  const { values, target } = board;
  const match = isMatch(state);
  const hint = recommendedMove(state);
  const small = sum < target;
  const empty = left === right;
  const selected = values.slice(left, right);
  const FeedbackIcon = match ? CircleCheck : CircleAlert;

  return (
    <PuzzleFrame
      name="Signal Window"
      styles={styles}
      topic={
        <>
          <Activity size={17} aria-hidden="true" /> Sliding window
        </>
      }
      objective="Match the energy target"
      instructions="Extend right to add a number. Shrink left to remove the first one."
      round={ROUNDS.indexOf(board)}
      count={ROUNDS.length}
      onStart={(index) => setState(createWindow(ROUNDS[index]))}
      complete={match}
      back={back}
    >
      <dl className="signal-sums">
        <div>
          <dt className="puzzle-label">
            <Zap size={15} aria-hidden="true" /> Window sum
          </dt>
          <dd>{sum}</dd>
        </div>
        <div>
          <dt className="puzzle-label">
            <Target size={15} aria-hidden="true" /> Target
          </dt>
          <dd>{target}</dd>
        </div>
      </dl>
      <figure className="signal-window">
        <div
          className="signal-array"
          style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))` }}
        >
          {values.map((value, index) => (
            <span key={index} data-selected={index >= left && index < right}>
              {value}{" "}
            </span>
          ))}
          {!empty && <i aria-hidden="true" style={{ gridColumn: `${left + 1} / ${right + 1}` }} />}
        </div>
        <figcaption>
          {empty
            ? right === values.length
              ? "Empty window · End of array"
              : "Empty window · Next position " + (right + 1)
            : "Selected window · " + selected.join(" + ")}
          {!empty && (
            <span className="sr-only">
              , positions {left + 1} through {right}
            </span>
          )}
        </figcaption>
      </figure>
      <div
        className="puzzle-feedback"
        role="status"
        aria-atomic="true"
        data-tone={match ? "success" : small && hint ? "info" : "warning"}
      >
        <FeedbackIcon size={20} aria-hidden="true" />
        <div>
          <strong>
            {match ? "Match" : small ? "Too small" : "Too large"} · {sum}{" "}
            {match ? "=" : small ? "<" : ">"} {target}
          </strong>
          <p>
            {match ? (
              "Round complete. The window matches the target!"
            ) : (
              <>
                {Math.abs(sum - target)} {small ? "short" : "over target"}.{" "}
                {hint === "extend"
                  ? `Extend right to add ${values[right]}.`
                  : hint === "shrink"
                    ? `Shrink left to drop ${values[left]}.`
                    : "No match remains ahead. Restart to try again."}
              </>
            )}
          </p>
        </div>
      </div>
      {!match && (
        <div className="signal-moves">
          <button
            type="button"
            className="puzzle-action"
            data-primary={hint === "shrink"}
            aria-disabled={empty}
            onClick={() => setState((s) => moveWindow(s, "shrink"))}
          >
            <ArrowRightFromLine size={18} aria-hidden="true" /> Shrink left
          </button>
          <button
            type="button"
            className="puzzle-action"
            data-primary={hint === "extend"}
            aria-disabled={right === values.length}
            onClick={() => setState((s) => moveWindow(s, "extend"))}
          >
            Extend right <ArrowRightToLine size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </PuzzleFrame>
  );
}
