import type { ParseResult, SortingInput, SortingStep, SortingStepMetrics } from "./types";

export const DEFAULT_SORTING_INPUT: SortingInput = {
  values: [42, 17, 68, 5, 33, 91, 24],
};

export function parseSortingInput(raw: string): ParseResult<SortingInput> {
  const tokens = raw
    .split(/[,\s]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  if (tokens.length < 2) {
    return { ok: false, error: "Enter at least two numbers separated by commas." };
  }
  if (tokens.length > 20) {
    return { ok: false, error: "Keep the array to 20 numbers or fewer." };
  }

  const values: number[] = [];
  for (const token of tokens) {
    const value = Number(token);
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      return { ok: false, error: `"${token}" is not a whole number.` };
    }
    if (Math.abs(value) > 999) {
      return { ok: false, error: "Use numbers between -999 and 999." };
    }
    values.push(value);
  }

  return { ok: true, input: { values } };
}

export function formatSortingInput(input: SortingInput): string {
  return input.values.join(", ");
}

export function generateBubbleSortSteps(input: SortingInput): SortingStep[] {
  const array = [...input.values];
  const sorted = new Set<number>();
  let comparisons = 0;
  let writes = 0;
  const metrics = (): SortingStepMetrics => ({ comparisons, writes });
  const steps: SortingStep[] = [
    {
      array: [...array],
      comparing: null,
      swapped: false,
      sortedIndices: [],
      metrics: metrics(),
      message: "Start bubble sort. Compare adjacent values from left to right.",
    },
  ];

  for (let pass = 0; pass < array.length - 1; pass++) {
    let swappedThisPass = false;
    for (let i = 0; i < array.length - 1 - pass; i++) {
      const left = array[i];
      const right = array[i + 1];
      comparisons++;
      if (left > right) {
        array[i] = right;
        array[i + 1] = left;
        writes += 2;
        swappedThisPass = true;
        steps.push({
          array: [...array],
          comparing: [i, i + 1],
          swapped: true,
          sortedIndices: [...sorted],
          metrics: metrics(),
          message: `${left} > ${right}, swap positions ${i} and ${i + 1}.`,
        });
      } else {
        steps.push({
          array: [...array],
          comparing: [i, i + 1],
          swapped: false,
          sortedIndices: [...sorted],
          metrics: metrics(),
          message: `${left} ≤ ${right}, keep the order.`,
        });
      }
    }

    sorted.add(array.length - 1 - pass);
    steps.push({
      array: [...array],
      comparing: null,
      swapped: false,
      sortedIndices: [...sorted],
      metrics: metrics(),
      message: `Position ${array.length - 1 - pass} is now sorted.`,
    });

    if (!swappedThisPass) {
      for (let i = 0; i < array.length; i++) sorted.add(i);
      break;
    }
  }

  for (let i = 0; i < array.length; i++) sorted.add(i);
  steps.push({
    array: [...array],
    comparing: null,
    swapped: false,
    sortedIndices: [...sorted],
    metrics: metrics(),
    message: "Array sorted.",
  });

  return steps;
}

export function generateSelectionSortSteps(input: SortingInput): SortingStep[] {
  const array = [...input.values];
  const sorted = new Set<number>();
  let comparisons = 0;
  let writes = 0;
  const metrics = (): SortingStepMetrics => ({ comparisons, writes });
  const steps: SortingStep[] = [
    {
      array: [...array],
      comparing: null,
      swapped: false,
      sortedIndices: [],
      metrics: metrics(),
      message: "Start selection sort. Find the smallest value in the unsorted part.",
    },
  ];

  for (let i = 0; i < array.length - 1; i++) {
    let minIndex = i;
    for (let j = i + 1; j < array.length; j++) {
      comparisons++;
      steps.push({
        array: [...array],
        comparing: [minIndex, j],
        swapped: false,
        sortedIndices: [...sorted],
        metrics: metrics(),
        message: `Compare current minimum ${array[minIndex]} with ${array[j]}.`,
      });
      if (array[j] < array[minIndex]) minIndex = j;
    }

    if (minIndex !== i) {
      const temp = array[i];
      array[i] = array[minIndex];
      array[minIndex] = temp;
      writes += 2;
      steps.push({
        array: [...array],
        comparing: [i, minIndex],
        swapped: true,
        sortedIndices: [...sorted],
        metrics: metrics(),
        message: `Swap ${array[minIndex]} and ${array[i]} to place the minimum at position ${i}.`,
      });
    } else {
      steps.push({
        array: [...array],
        comparing: null,
        swapped: false,
        sortedIndices: [...sorted],
        metrics: metrics(),
        message: `${array[i]} is already the minimum for position ${i}.`,
      });
    }

    sorted.add(i);
  }

  for (let i = 0; i < array.length; i++) sorted.add(i);
  steps.push({
    array: [...array],
    comparing: null,
    swapped: false,
    sortedIndices: [...sorted],
    metrics: metrics(),
    message: "Array sorted.",
  });

  return steps;
}

export function generateInsertionSortSteps(input: SortingInput): SortingStep[] {
  const array = [...input.values];
  const steps: SortingStep[] = [];
  let comparisons = 0;
  let writes = 0;
  const record = (
    message: string,
    sortedLength: number,
    comparing: SortingStep["comparing"] = null,
    swapped = false,
  ) => {
    steps.push({
      array: [...array],
      comparing,
      swapped,
      sortedIndices: Array.from({ length: sortedLength }, (_, index) => index),
      metrics: { comparisons, writes },
      message,
    });
  };

  record("Start with the first value as a sorted prefix.", 1);
  for (let index = 1; index < array.length; index++) {
    const value = array[index];
    let position = index;
    while (position > 0) {
      const left = array[position - 1];
      const pair: [number, number] = [position - 1, position];
      comparisons++;
      record(`Compare ${left} with ${value}.`, 0, pair);
      if (left <= value) break;
      array[position - 1] = value;
      array[position] = left;
      writes += 2;
      record(`Swap ${left} and ${value} to move ${value} one position left.`, 0, pair, true);
      position--;
    }
    record(
      `Place ${value} at index ${position}. Indices 0 through ${index} are in order.`,
      index + 1,
    );
  }
  return steps;
}

export function generateMergeSortSteps(input: SortingInput): SortingStep[] {
  const values = [...input.values];
  const steps: SortingStep[] = [];
  let comparisons = 0;
  let writes = 0;

  const record = (
    array: number[],
    message: string,
    comparing: [number, number] | null = null,
    mergeOutput?: number[],
    complete = false,
  ) => {
    steps.push({
      array: [...array],
      comparing,
      swapped: false,
      sortedIndices: complete ? array.map((_, index) => index) : [],
      ...(mergeOutput ? { mergeOutput: [...mergeOutput] } : {}),
      metrics: { comparisons, writes },
      message,
    });
  };

  record(values, "Start merge sort. Split the array into smaller ranges.");

  function sortRange(left: number, right: number): number[] {
    if (left >= right) {
      record(values, `Single-element range [${left}, ${right}] is already sorted.`);
      return [values[left]];
    }

    const middle = Math.floor((left + right) / 2);
    record(
      values,
      `Split range [${left}, ${right}] into [${left}, ${middle}] and [${middle + 1}, ${right}].`,
    );

    const leftValues = sortRange(left, middle);
    const rightValues = sortRange(middle + 1, right);
    const merged: number[] = [];
    let i = 0;
    let j = 0;

    record(values, `Merge sorted ranges [${left}, ${middle}] and [${middle + 1}, ${right}].`);

    while (i < leftValues.length && j < rightValues.length) {
      comparisons++;
      const leftIndex = left + i;
      const rightIndex = middle + 1 + j;
      if (leftValues[i] <= rightValues[j]) merged.push(leftValues[i++]);
      else merged.push(rightValues[j++]);

      // Keep the source array unchanged while showing the temporary output.
      // This ensures the highlighted comparison still points at source values.
      record(
        values,
        `Merge output for range [${left}, ${right}]: [${merged.join(", ")}].`,
        [leftIndex, rightIndex],
        merged,
      );
    }

    while (i < leftValues.length) {
      merged.push(leftValues[i++]);
      record(values, `Copy remaining value into merge output for range [${left}, ${right}].`, null, merged);
    }
    while (j < rightValues.length) {
      merged.push(rightValues[j++]);
      record(values, `Copy remaining value into merge output for range [${left}, ${right}].`, null, merged);
    }

    for (let index = 0; index < merged.length; index++) {
      values[left + index] = merged[index];
      writes++;
    }
    record(values, `Write merged range [${left}, ${right}]: [${merged.join(", ")}].`);
    return merged;
  }

  if (values.length > 0) sortRange(0, values.length - 1);
  record(values, "Array sorted with merge sort.", null, undefined, true);
  return steps;
}
