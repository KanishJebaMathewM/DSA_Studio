import { describe, expect, it } from "vitest";
import {
  ROUNDS,
  createLaunch,
  missingPrerequisites,
  selectTask,
  type LaunchState,
  type Task,
} from "@/components/arcade/launch-order/engine";

describe("Launch Order", () => {
  it("reports only missing direct prerequisites without changing the completed order", () => {
    const start = Object.freeze(createLaunch(ROUNDS[0]));
    const launch = start.tasks[3];
    expect(missingPrerequisites(start, launch)).toEqual(["B", "C"]);
    const power = selectTask(selectTask(start, "A"), "B");
    const blocked = selectTask(power, "D");
    expect(blocked.blocked).toBe("D");
    expect(blocked.completed).toBe(power.completed);
    expect(blocked.completed).toEqual(["A", "B"]);
    expect(missingPrerequisites(blocked, launch)).toEqual(["C"]);
    expect(selectTask(blocked, "B")).toBe(blocked);
    expect(selectTask(blocked, "?")).toBe(blocked);
    expect(selectTask(blocked, "C").blocked).toBeNull();
    expect(createLaunch(ROUNDS[0])).toEqual(start);
  });

  it("accepts both tutorial orders", () => {
    for (const order of ["ABCD", "ACBD"]) {
      const state = [...order].reduce(selectTask, createLaunch(ROUNDS[0]));
      expect(state.completed).toEqual([...order]);
      expect(selectTask(state, "D")).toBe(state);
    }
  });

  it("rejects empty, malformed, ambiguous and cyclic graphs", () => {
    const [a, b] = ROUNDS[0];
    const boards = [
      [],
      [null],
      [{ ...a, id: " " }],
      [{ ...a, name: "" }],
      [{ ...a, requires: null }],
      [{ ...a, requires: new Array(1) }],
      [a, a],
      [b],
      [a, { ...b, requires: ["A", "A"] }],
      [{ ...a, requires: ["A"] }],
      [{ ...a, requires: ["B"] }, b],
      [a, { ...b, requires: ["C"] }, { ...a, id: "C", requires: ["B"] }],
    ];
    for (const board of boards) expect(() => createLaunch(board as Task[])).toThrow();
  });

  it("accepts exactly the legal extensions of every playable prefix on every board", () => {
    function explore(state: LaunchState): number {
      const { tasks, completed } = state;
      if (completed.length === tasks.length) {
        for (const { id, requires } of tasks) {
          for (const parent of requires) {
            expect(completed.indexOf(parent)).toBeLessThan(completed.indexOf(id));
          }
        }
        return 1;
      }

      let solutions = 0;
      for (const { id, requires } of tasks) {
        const next = selectTask(state, id);
        if (completed.includes(id) || requires.some((parent) => !completed.includes(parent))) {
          expect(next.completed).toBe(completed);
        } else {
          expect(next.completed).toEqual([...completed, id]);
          solutions += explore(next);
        }
      }
      expect(solutions).toBeGreaterThan(0);
      return solutions;
    }
    for (const board of ROUNDS) expect(explore(createLaunch(board))).toBeGreaterThan(1);
  });
});
