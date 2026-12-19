import type { SortingStep } from "./types";

export type ArrayMark = "ordinary" | "compared" | "swapped" | "complete" | "outside" | "pending";

export function arrayMark(step: SortingStep, index: number): ArrayMark {
  if (step.pointers) {
    const { left, right, found } = step.pointers;
    if (left < right && (index === left || index === right)) return found ? "complete" : "compared";
    return left >= right || index < left || index > right ? "outside" : "ordinary";
  }
  if (step.dynamic) {
    if (index === step.dynamic.current) return "compared";
    return index < step.dynamic.best.length ? "complete" : "ordinary";
  }
  if (step.search) {
    if (step.search.mid === index) return step.search.found ? "complete" : "compared";
    return index < step.search.left || index > step.search.right ? "outside" : "ordinary";
  }
  if (step.monotonic) {
    if (step.monotonic.current === index) return "compared";
    if (step.monotonic.next[index] !== null) return "complete";
    return step.monotonic.stack.includes(index) ? "pending" : "ordinary";
  }
  if (step.comparing?.includes(index)) return step.swapped ? "swapped" : "compared";
  return step.sortedIndices.includes(index) ? "complete" : "ordinary";
}

export function arrayLegend(step: SortingStep): Array<[ArrayMark, string]> {
  if (step.pointers)
    return [
      ["ordinary", "Between pointers"],
      ["outside", "Discarded"],
      ["compared", "Pointers"],
      ["complete", "Match"],
    ];
  if (step.dynamic)
    return [
      ["ordinary", "Upcoming"],
      ["compared", "Current house"],
      ["complete", "Total recorded"],
    ];
  if (step.search)
    return [
      ["ordinary", "In range"],
      ["outside", "Outside range"],
      ["compared", "Midpoint"],
      ["complete", "Found"],
    ];
  if (step.monotonic)
    return [
      ["pending", "Stack"],
      ["compared", "Current"],
      ["complete", "Resolved"],
    ];
  return [
    ["ordinary", "Unsorted"],
    ["compared", "Comparing"],
    ["swapped", "Swapped"],
    ["complete", "Sorted"],
  ];
}
