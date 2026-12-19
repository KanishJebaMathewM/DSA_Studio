import { formatSortingInput } from "./sorting.ts";
import {
  generateHouseRobberSteps,
  generateTwoPointerSteps,
  parseHouseRobberInput,
  parseTwoPointerInput,
  ROBBER_INPUT,
  TWO_POINTER_INPUT,
} from "./patterns.ts";
import type { VisualizationDefinition } from "./types.ts";

export const PATTERN_VISUALIZATIONS: VisualizationDefinition[] = [
  {
    id: "two-pointer-sum",
    topicSlug: "two-pointers",
    kind: "search",
    name: "Two Sum with Two Pointers",
    algorithm: "Two Sum II",
    description:
      "Find a pair in a sorted array by comparing the sum at the left and right pointers.",
    inputHint: "Enter target | sorted values, for example 7 | -3, 0, 2, 5, 9, 12.",
    defaultInput: TWO_POINTER_INPUT,
    defaultValueText: `7 | ${formatSortingInput(TWO_POINTER_INPUT)}`,
    parseInput: parseTwoPointerInput,
    generateSteps: generateTwoPointerSteps,
    theory: {
      overview:
        "Two pointers start at opposite ends of a sorted array. Each comparison rules out one endpoint for the remaining search.",
      principles: [
        "The values must be sorted in ascending order.",
        "A pair must use two different indices. Equal values can form a pair when they occupy different positions.",
      ],
      workingProcess: [
        "Start at the first and last indices.",
        "Compare their sum with the target.",
        "Move the left pointer right if the sum is too small. Move the right pointer left if it is too large.",
      ],
      pseudocode: `left = 0
right = array.length - 1
while left < right:
    sum = array[left] + array[right]
    if sum == target: return [left, right]
    if sum < target: left += 1
    else: right -= 1
return no pair`,
      exampleWalkthrough: {
        title: "Find a pair summing to 7",
        description: "Search the sorted array [-3, 0, 2, 5, 9, 12].",
        steps: [
          "The endpoints add up to 9. Move the right pointer left.",
          "The sum becomes 6. Move the left pointer right.",
          "Continue until 2 and 5 add up to 7.",
        ],
      },
      complexity: { timeBest: "O(1)", timeAverage: "O(n)", timeWorst: "O(n)", space: "O(1)" },
      resources: [
        {
          title: "Two Sum II",
          source: "LeetCode",
          url: "https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/",
        },
      ],
    },
  },
  {
    id: "house-robber",
    topicSlug: "dynamic-programming",
    kind: "dynamic",
    name: "House Robber",
    algorithm: "House Robber",
    description:
      "Build the best total house by house, comparing the choices to take or skip each one.",
    inputHint: "Enter 1–20 non-negative amounts up to 999, separated by commas.",
    defaultInput: ROBBER_INPUT,
    defaultValueText: formatSortingInput(ROBBER_INPUT),
    parseInput: parseHouseRobberInput,
    generateSteps: generateHouseRobberSteps,
    theory: {
      overview:
        "The best total through each house is the larger of skipping the current house or adding its amount to the best total two positions back.",
      principles: [
        "Taking a house excludes its immediate neighbor.",
        "The best total for an earlier prefix can be reused when evaluating later choices.",
      ],
      workingProcess: [
        "Start with a total of zero before the first house.",
        "Compute the take and skip totals for the current house.",
        "Record the larger total and repeat until the last house.",
      ],
      pseudocode: `for i in 0 .. houses.length - 1:
    take = houses[i] + previousBest(i - 2, default = 0)
    skip = previousBest(i - 1, default = 0)
    best[i] = max(take, skip)
return best[last]`,
      exampleWalkthrough: {
        title: "House amounts [2, 7, 9, 3, 1]",
        description: "Track the best total for each prefix.",
        steps: [
          "The first two prefixes give 2 and 7.",
          "Taking the third house gives 2 + 9 = 11. The next prefix still gives 11.",
          "Take the last house with the best through the third for a total of 12.",
        ],
      },
      complexity: {
        timeBest: "O(n)",
        timeAverage: "O(n)",
        timeWorst: "O(n)",
        space: "O(n)",
        notes:
          "This version keeps the full table for inspection. An implementation that returns only the total needs the two latest entries.",
      },
      resources: [
        {
          title: "House Robber",
          source: "LeetCode",
          url: "https://leetcode.com/problems/house-robber/",
        },
      ],
    },
  },
];
