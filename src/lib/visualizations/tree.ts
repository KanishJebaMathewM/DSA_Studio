import type { GraphInput, GraphStep, ParseResult } from "./types.ts";

export const TREE_INPUT = "A, B, C, D, E, -, F";

export function parseTreeInput(raw: string): ParseResult<GraphInput> {
  const slots = raw
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((value) => (value === "-" ? null : value));
  if (!slots[0] || slots.length > 15)
    return {
      ok: false,
      error: "Enter a root and up to 15 level-order slots. Use - for missing nodes.",
    };
  const labels = slots.filter((label): label is string => label !== null);
  if (
    new Set(labels).size !== labels.length ||
    labels.some((label) => !/^[a-zA-Z0-9_]{1,8}$/.test(label))
  )
    return {
      ok: false,
      error: "Node labels must be unique and use 1 to 8 letters, digits, or underscores.",
    };
  const edges: GraphInput["edges"] = [];
  for (let index = 1; index < slots.length; index++) {
    const label = slots[index];
    if (label === null) continue;
    const parent = slots[Math.floor((index - 1) / 2)];
    if (!parent) return { ok: false, error: "Every node needs a parent in the previous level." };
    edges.push([parent, label]);
  }
  return { ok: true, input: { start: slots[0], edges, treeSlots: slots } };
}

export function treeLevel(index: number) {
  const level = Math.floor(Math.log2(index + 1));
  const count = 2 ** level;
  return { level, fraction: (index + 1 - count + 0.5) / count };
}

export type TreeOrder = "preorder" | "inorder" | "postorder";

export function generateTreeSteps(input: GraphInput, order: TreeOrder): GraphStep[] {
  const slots = input.treeSlots ?? [input.start];
  const sequence: string[] = [];
  const stack: string[] = [];
  const steps: GraphStep[] = [];
  const record = (
    message: string,
    current: string | null,
    activeEdge: GraphStep["activeEdge"] = null,
  ) => {
    steps.push({
      visited: [...sequence],
      frontier: [...stack],
      order: [...sequence],
      current,
      activeEdge,
      frontierLabel: "Stack",
      message,
    });
  };
  record(`Start ${order} traversal at ${input.start}.`, null);
  const visit = (index: number, parent: string | null) => {
    const node = slots[index];
    if (!node) return;
    stack.push(node);
    record(`Enter ${node}.`, node, parent ? [parent, node] : null);
    const output = () => {
      sequence.push(node);
      record(`Visit ${node}. Add it to the traversal order.`, node);
    };
    if (order === "preorder") output();
    visit(index * 2 + 1, node);
    if (order === "inorder") output();
    visit(index * 2 + 2, node);
    if (order === "postorder") output();
    stack.pop();
    record(`Return from ${node}.`, stack.at(-1) ?? null);
  };
  visit(0, null);
  return steps;
}
