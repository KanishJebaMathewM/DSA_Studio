export interface Task {
  readonly id: string;
  readonly name: string;
  readonly requires: readonly string[];
}

export const ROUNDS: readonly (readonly Task[])[] = [
  [
    { id: "A", name: "Blueprint", requires: [] },
    { id: "B", name: "Power", requires: ["A"] },
    { id: "C", name: "Controls", requires: ["A"] },
    { id: "D", name: "Launch", requires: ["B", "C"] },
  ],
  [
    { id: "A", name: "Solar panels", requires: [] },
    { id: "B", name: "Uplink", requires: ["A", "C"] },
    { id: "C", name: "Antenna", requires: [] },
    { id: "D", name: "Transmit", requires: ["B"] },
  ],
  [
    { id: "A", name: "Sensors", requires: ["C"] },
    { id: "B", name: "Orbit map", requires: [] },
    { id: "C", name: "Battery", requires: [] },
    { id: "D", name: "Navigate", requires: ["A", "E"] },
    { id: "E", name: "Route", requires: ["B", "C"] },
  ],
  [
    { id: "A", name: "Thrusters", requires: ["D"] },
    { id: "B", name: "Beacon", requires: [] },
    { id: "C", name: "Approach", requires: ["A", "B", "E"] },
    { id: "D", name: "Fuel", requires: [] },
    { id: "E", name: "Radar", requires: ["B"] },
    { id: "F", name: "Dock", requires: ["C"] },
  ],
  [
    { id: "A", name: "Heat shield", requires: ["E"] },
    { id: "B", name: "Touchdown", requires: ["D", "F"] },
    { id: "C", name: "Telemetry", requires: [] },
    { id: "D", name: "Reentry", requires: ["A", "C"] },
    { id: "E", name: "Hull", requires: [] },
    { id: "F", name: "Landing gear", requires: ["C", "E"] },
  ],
];

export interface LaunchState {
  readonly tasks: readonly Task[];
  readonly completed: readonly string[];
  readonly blocked: string | null;
}

export function createLaunch(tasks: readonly Task[]): LaunchState {
  if (!Array.isArray(tasks) || !tasks.length) throw new Error("Expected a nonempty task list");
  const ids = new Set<string>();
  for (const task of tasks) {
    if (
      typeof task?.id !== "string" ||
      !task.id.trim() ||
      ids.has(task.id) ||
      typeof task.name !== "string" ||
      !task.name.trim() ||
      !Array.isArray(task.requires) ||
      new Set(task.requires).size !== task.requires.length
    ) {
      throw new Error("Invalid or duplicate task or prerequisite");
    }
    ids.add(task.id);
  }
  for (const task of tasks) {
    if ([...task.requires].some((id) => id === task.id || !ids.has(id))) {
      throw new Error("Invalid dependency");
    }
  }

  // Kahn's algorithm: remove each ready layer. Any remainder with no
  // ready tasks contains a cycle. Never impose this order on the player.
  const remaining = new Set(ids);
  while (remaining.size) {
    const ready = tasks.filter(
      (task) => remaining.has(task.id) && task.requires.every((id: string) => !remaining.has(id)),
    );
    if (!ready.length) throw new Error("Circular dependencies");
    for (const task of ready) remaining.delete(task.id);
  }
  return { tasks, completed: [], blocked: null };
}

export function missingPrerequisites(state: LaunchState, task: Task) {
  return task.requires.filter((id) => !state.completed.includes(id));
}

export function selectTask(state: LaunchState, id: string): LaunchState {
  const task = state.tasks.find((item) => item.id === id);
  if (!task || state.completed.includes(id)) return state;
  if (missingPrerequisites(state, task).length) return { ...state, blocked: id };
  return { ...state, completed: [...state.completed, id], blocked: null };
}
