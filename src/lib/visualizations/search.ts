import { parseSortingInput } from "./sorting.ts";
import type { ParseResult, SortingInput, SortingStep } from "./types.ts";

export const BINARY_SEARCH_INPUT: SortingInput = { values: [-8, -3, 0, 4, 7, 14, 19], target: 7 };

export function parseBinarySearchInput(raw: string): ParseResult<SortingInput> {
  return parseSortedTargetInput(raw, 999);
}

export function parseSortedTargetInput(raw: string, maxTarget: number): ParseResult<SortingInput> {
  const [targetText, valuesText, ...extra] = raw.split("|");
  const trimmed = targetText.trim();
  const target = Number(trimmed);
  if (
    valuesText === undefined ||
    extra.length ||
    !/^-?\d+$/.test(trimmed) ||
    Math.abs(target) > maxTarget
  )
    return { ok: false, error: "Use target | sorted values, for example 4 | -2, 0, 4, 9." };
  const parsed = parseSortingInput(valuesText);
  if (!parsed.ok) return parsed;
  const { values } = parsed.input;
  if (values.some((value, index) => index > 0 && value < values[index - 1]))
    return { ok: false, error: "Enter values in ascending order." };
  return { ok: true, input: { values, target } };
}

export function generateBinarySearchSteps({ values, target = 0 }: SortingInput): SortingStep[] {
  const steps: SortingStep[] = [];
  let left = 0;
  let right = values.length - 1;
  let comparisons = 0;
  const record = (
    title: string,
    line: number,
    message: string,
    mid: number | null = null,
    found = false,
  ) => {
    steps.push({
      array: values,
      comparing: null,
      swapped: false,
      sortedIndices: [],
      message,
      search: { left, right, mid, target, found },
      lesson: { title, line, comparisons },
    });
  };
  record("Open the search range", 1, `Search for ${target} in the full array.`);
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    comparisons++;
    record(
      "Compare the midpoint",
      2,
      `Compare target ${target} with ${values[mid]} at index ${mid}.`,
      mid,
    );
    if (values[mid] === target) {
      record("Return the matching index", 3, `Found ${target} at index ${mid}.`, mid, true);
      return steps;
    }
    if (values[mid] < target) {
      left = mid + 1;
      record(
        "Discard the left half",
        4,
        `${values[mid]} is smaller than ${target}. Move the left bound past index ${mid}.`,
      );
    } else {
      right = mid - 1;
      record(
        "Discard the right half",
        5,
        `${values[mid]} is larger than ${target}. Move the right bound before index ${mid}.`,
      );
    }
  }
  record("Report no match", 6, `The search range is empty. ${target} is absent.`);
  return steps;
}

export function generateNextGreaterSteps({ values }: SortingInput): SortingStep[] {
  const steps: SortingStep[] = [];
  const stack: number[] = [];
  const next: Array<number | null> = values.map(() => null);
  const record = (message: string, current: number | null = null) => {
    steps.push({
      array: values,
      comparing: null,
      swapped: false,
      sortedIndices: [],
      message,
      monotonic: { current, stack: [...stack], next: [...next] },
    });
  };
  record("Start with an empty stack of unresolved indices.");
  values.forEach((value, index) => {
    while (stack.length && value > values[stack[stack.length - 1]]) {
      const resolved = stack.pop()!;
      next[resolved] = value;
      record(`${value} is the next greater value for index ${resolved}. Pop ${resolved}.`, index);
    }
    stack.push(index);
    record(`Push index ${index} onto the stack.`, index);
  });
  record("The remaining stack entries have no greater value to their right.");
  return steps;
}
