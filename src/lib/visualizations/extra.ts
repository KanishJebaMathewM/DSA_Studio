import { DEFAULT_SORTING_INPUT, formatSortingInput, parseSortingInput } from "./sorting.ts";
import {
  BINARY_SEARCH_INPUT,
  generateBinarySearchSteps,
  generateNextGreaterSteps,
  parseBinarySearchInput,
} from "./search.ts";
import { generateTreeSteps, parseTreeInput, TREE_INPUT, type TreeOrder } from "./tree.ts";
import type { GraphVisualizationDefinition, VisualizationDefinition } from "./types.ts";

const treeResult = parseTreeInput(TREE_INPUT);
if (!treeResult.ok) throw new Error(treeResult.error);
const defaultTree = treeResult.input;

function treeTraversal(
  order: TreeOrder,
  name: string,
  sequence: string[],
  output: string,
): GraphVisualizationDefinition {
  return {
    id: `tree-${order}`,
    topicSlug: "trees",
    kind: "graph",
    name: `${name} Traversal`,
    algorithm: `${name} Traversal`,
    description: `Traverse a binary tree in ${order} while following the recursive call stack.`,
    inputHint: "Enter heap-style level-order slots separated by commas. Use - for an empty slot.",
    defaultInput: defaultTree,
    defaultValueText: TREE_INPUT,
    parseInput: parseTreeInput,
    generateSteps: (input) => generateTreeSteps(input, order),
    theory: {
      overview: `Binary tree ${order} traversal visits each node once. At every node, the order is ${sequence.join(", ").toLowerCase()}.`,
      principles: [
        "Visit the entire left subtree before the right subtree.",
        "The position of the visit relative to the recursive calls determines the order.",
      ],
      workingProcess: sequence,
      pseudocode: `function traverse(node):
    if node is null: return
${sequence.map((operation) => (operation === "Visit the node" ? "    visit(node)" : operation.includes("left") ? "    traverse(node.left)" : "    traverse(node.right)")).join("\n")}`,
      exampleWalkthrough: {
        title: "Sparse binary tree",
        description: "The default tree has one missing child.",
        steps: [
          "Enter the root A.",
          "Follow the calls on the left and right subtrees.",
          `The output is ${output}.`,
        ],
      },
      complexity: {
        timeBest: "O(n)",
        timeAverage: "O(n)",
        timeWorst: "O(n)",
        space: "O(h)",
        notes: "h is the tree height and bounds the call stack.",
      },
      resources: [
        {
          title: `Binary Tree ${name} Traversal`,
          source: "LeetCode",
          url: `https://leetcode.com/problems/binary-tree-${order}-traversal/`,
        },
      ],
    },
  };
}

export const EXTRA_VISUALIZATIONS: VisualizationDefinition[] = [
  treeTraversal(
    "preorder",
    "Preorder",
    ["Visit the node", "Recurse left", "Recurse right"],
    "A, B, D, E, C, F",
  ),
  treeTraversal(
    "inorder",
    "Inorder",
    ["Recurse left", "Visit the node", "Recurse right"],
    "D, B, E, A, C, F",
  ),
  treeTraversal(
    "postorder",
    "Postorder",
    ["Recurse left", "Recurse right", "Visit the node"],
    "D, E, B, F, C, A",
  ),
  {
    id: "binary-search",
    topicSlug: "binary-search",
    kind: "search",
    name: "Binary Search",
    algorithm: "Binary Search",
    description: "Find a target in a sorted array by halving the remaining search range.",
    inputHint: "Enter target | sorted values, for example 4 | -2, 0, 4, 9.",
    defaultInput: BINARY_SEARCH_INPUT,
    defaultValueText: `7 | ${formatSortingInput(BINARY_SEARCH_INPUT)}`,
    parseInput: parseBinarySearchInput,
    generateSteps: generateBinarySearchSteps,
    theory: {
      overview:
        "Binary search compares a target with the midpoint of a sorted array and discards the half that cannot contain it.",
      principles: [
        "The array must be sorted in ascending order.",
        "The target can only be inside the current search range.",
      ],
      workingProcess: [
        "Start with both ends of the array.",
        "Compare the middle value with the target.",
        "Discard the impossible half or return the matching index.",
      ],
      pseudocode: `while left <= right:
    mid = floor((left + right) / 2)
    if array[mid] == target: return mid
    if array[mid] < target: left = mid + 1
    else: right = mid - 1
return -1`,
      exampleWalkthrough: {
        title: "Find 7 in [-8, -3, 0, 4, 7, 14, 19]",
        description: "The highlighted range shrinks at each decision.",
        steps: [
          "Compare with 4 and continue on the right.",
          "Compare with 14 and continue on the left.",
          "Return index 4, where the value equals 7.",
        ],
      },
      complexity: {
        timeBest: "O(1)",
        timeAverage: "O(log n)",
        timeWorst: "O(log n)",
        space: "O(1)",
      },
      resources: [
        {
          title: "Binary Search",
          source: "LeetCode",
          url: "https://leetcode.com/problems/binary-search/",
        },
      ],
    },
  },
  {
    id: "next-greater",
    topicSlug: "stack-queue",
    kind: "stack",
    name: "Next Greater Element",
    algorithm: "Next Greater Element",
    description:
      "Use a monotonic stack to find the first greater value to the right of every element.",
    inputHint: "Enter 2–20 whole numbers between -999 and 999, separated by commas.",
    defaultInput: DEFAULT_SORTING_INPUT,
    defaultValueText: formatSortingInput(DEFAULT_SORTING_INPUT),
    parseInput: parseSortingInput,
    generateSteps: generateNextGreaterSteps,
    theory: {
      overview:
        "The stack keeps unresolved indices in non-increasing value order. A greater value resolves one or more entries at the top.",
      principles: [
        "Store indices so you can write each answer to its original position.",
        "Only a strictly greater value resolves a stack entry.",
      ],
      workingProcess: [
        "Read values from left to right.",
        "Pop every smaller value on top and record the current value as its answer.",
        "Push the current index. Entries left at the end have no answer.",
      ],
      pseudocode: `for each index i:
    while stack is nonempty and array[stack.top] < array[i]:
        next[stack.pop()] = array[i]
    stack.push(i)`,
      exampleWalkthrough: {
        title: "Array [4, 2, 5]",
        description: "Resolve two indices when 5 arrives.",
        steps: [
          "Push index 0 (value 4).",
          "Push index 1 (value 2).",
          "Value 5 resolves both indices. Index 2 has no greater successor.",
        ],
      },
      complexity: {
        timeBest: "O(n)",
        timeAverage: "O(n)",
        timeWorst: "O(n)",
        space: "O(n)",
        notes: "Each index is pushed once and popped at most once.",
      },
      resources: [
        {
          title: "Next Greater Element I",
          source: "LeetCode",
          url: "https://leetcode.com/problems/next-greater-element-i/",
        },
      ],
    },
  },
];
