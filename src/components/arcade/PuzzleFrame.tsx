import { useEffect, useId, useRef, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, RotateCcw } from "lucide-react";
import frameStyles from "./puzzle-frame.css?inline";

interface PuzzleFrameProps {
  name: string;
  styles: string;
  topic: ReactNode;
  objective: string;
  instructions: string;
  round: number;
  count: number;
  onStart: (round: number) => void;
  back: () => void;
  complete: boolean;
  children: ReactNode;
}

// Only imported by the two lazy puzzles. Native controls keep input inside
// the Arcade dialog without adding window-level shortcuts.
export function PuzzleFrame({
  name,
  styles,
  topic,
  objective,
  instructions,
  round,
  count,
  onStart,
  back,
  complete,
  children,
}: PuzzleFrameProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const description = useId();
  const last = round === count - 1;
  useEffect(() => {
    heading.current?.focus();
  }, []);

  function start(index: number, focus = true) {
    onStart(index);
    if (body.current) body.current.scrollTop = 0;
    if (focus) heading.current?.focus();
  }

  return (
    <>
      {/* Keep styles in the lazy chunks so retry also recovers from a failed stylesheet preload. */}
      <style>{frameStyles + styles}</style>
      <div className="arcade-toolbar puzzle-toolbar">
        <button
          type="button"
          className="arcade-icon"
          aria-label="All games"
          title="All games"
          onClick={back}
        >
          <ArrowLeft aria-hidden="true" />
        </button>
        <strong>{name}</strong>
        <label className="puzzle-selector">
          <select
            aria-label="Choose round"
            value={round}
            onChange={(event) => start(Number(event.target.value), false)}
          >
            {Array.from({ length: count }, (_, index) => (
              <option key={index} value={index}>
                {index ? "Round " + index : "Tutorial"}
              </option>
            ))}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </label>
      </div>
      <div className="puzzle-body" ref={body}>
        <header>
          <p className="puzzle-label">{topic} · Untimed</p>
          <h2 ref={heading} tabIndex={-1} aria-describedby={description}>
            {objective}
          </h2>
          <p id={description}>{instructions}</p>
        </header>
        {children}
        <div className="puzzle-footer">
          <button type="button" className="puzzle-action" onClick={() => start(round)}>
            <RotateCcw size={16} aria-hidden="true" /> Restart
          </button>
          {complete ? (
            <button
              type="button"
              autoFocus
              className="puzzle-action"
              data-primary="true"
              onClick={() => start(last ? 0 : round + 1)}
            >
              {last ? "Back to tutorial" : "Next round"} <ArrowRight size={16} aria-hidden="true" />
            </button>
          ) : (
            <span>Tab + Enter or tap</span>
          )}
        </div>
      </div>
    </>
  );
}
