import { parseSortedTargetInput } from "./search.ts";
import type { ParseResult, SortingInput, SortingStep } from "./types.ts";

export const TWO_POINTER_INPUT: SortingInput = { values: [-3, 0, 2, 5, 9, 12], target: 7 };
export const ROBBER_INPUT: SortingInput = { values: [2, 7, 9, 3, 1] };

export function parseTwoPointerInput(raw: string): ParseResult<SortingInput> {
  return parseSortedTargetInput(raw, 1998);
}

export function generateTwoPointerSteps({ values, target = 0 }: SortingInput): SortingStep[] {
  const steps: SortingStep[] = [];
  let left = 0;
  let right = values.length - 1;
  const record = (message: string, sum: number | null = null, found = false) => {
    steps.push({
      array: values,
      comparing: null,
      swapped: false,
      sortedIndices: [],
      message,
      pointers: { left, right, target, sum, found },
    });
  };
  record(`Find two distinct positions that add up to ${target}.`);
  while (left < right) {
    const sum = values[left] + values[right];
    record(`Indices ${left} and ${right} give ${values[left]} + ${values[right]} = ${sum}.`, sum);
    if (sum === target) {
      record(`Found the pair at indices ${left} and ${right} (zero-based).`, sum, true);
      return steps;
    }
    if (sum < target) {
      left++;
      record("The sum is too small. Move the left pointer to a larger or equal value.");
    } else {
      right--;
      record("The sum is too large. Move the right pointer to a smaller or equal value.");
    }
  }
  record("The pointers met. No pair of distinct indices adds up to the target.");
  return steps;
}

export function parseHouseRobberInput(raw: string): ParseResult<SortingInput> {
  const tokens = raw
    .trim()
    .split(/[,\s]+/)
    .filter(Boolean);
  const values = tokens.map(Number);
  if (!tokens.length || tokens.length > 20 || tokens.some((token) => !/^\d{1,3}$/.test(token))) {
    return {
      ok: false,
      error: "Enter 1–20 non-negative whole numbers up to 999, separated by commas.",
    };
  }
  return { ok: true, input: { values } };
}

export function generateHouseRobberSteps({ values }: SortingInput): SortingStep[] {
  const best: number[] = [];
  const steps: SortingStep[] = [];
  const record = (message: string, current: number | null, take?: number, skip?: number) => {
    steps.push({
      array: values,
      comparing: null,
      swapped: false,
      sortedIndices: [],
      message,
      dynamic: { current, best: [...best], take, skip },
    });
  };
  record("Start with no houses considered. The best total is 0.", null);
  values.forEach((value, index) => {
    const take = value + (best[index - 2] ?? 0);
    const skip = best[index - 1] ?? 0;
    record(`House ${index}: take it for ${take}, or skip it to keep ${skip}.`, index, take, skip);
    best.push(Math.max(take, skip));
    record(`The best total through house ${index} is ${best[index]}.`, index, take, skip);
  });
  record(`The maximum total without choosing neighboring houses is ${best.at(-1) ?? 0}.`, null);
  return steps;
}
