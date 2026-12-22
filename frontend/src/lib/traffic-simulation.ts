export const DIRECTIONS = ["north", "south", "east", "west"] as const;

export type Direction = (typeof DIRECTIONS)[number];
export type Axis = "north-south" | "east-west";
export type Phase = Axis | "clearance";
export type Strategy = "adaptive" | "fixed";
export type Scenario = "low" | "medium" | "heavy" | "custom";
export type DensityByDirection = Record<Direction, number>;

export type TrafficSettings = {
  scenario: Scenario;
  density: DensityByDirection;
};

export type Vehicle = {
  id: string;
  direction: Direction;
  progress: number;
  waitSeconds: number;
};

export type TrafficSample = {
  second: number;
  activeVehicles: number;
  queuedVehicles: number;
  averageWait: number;
};

export type SimulationState = {
  strategy: Strategy;
  phase: Phase;
  nextAxis: Axis;
  phaseRemaining: number;
  backendGreenDurations?: BackendGreenDurations;
  seconds: number;
  vehicles: Vehicle[];
  vehiclesGenerated: number;
  vehiclesServed: number;
  totalWaitSeconds: number;
  samples: TrafficSample[];
};

export type SimulationPair = Record<Strategy, SimulationState>;

export type BackendGreenDurations = Record<Axis, number>;

const STOP_LINE = 0.72;
const CLEARANCE_SECONDS = 2;
const FIXED_GREEN_SECONDS = 14;

export const SCENARIO_PRESETS: Record<Exclude<Scenario, "custom">, DensityByDirection> = {
  low: { north: 2, south: 2, east: 1, west: 2 },
  medium: { north: 5, south: 4, east: 4, west: 5 },
  heavy: { north: 9, south: 8, east: 10, west: 9 },
};

export const DEFAULT_SETTINGS: TrafficSettings = {
  scenario: "medium",
  density: SCENARIO_PRESETS.medium,
};

export function axisForDirection(direction: Direction): Axis {
  return direction === "north" || direction === "south" ? "north-south" : "east-west";
}

export function oppositeAxis(axis: Axis): Axis {
  return axis === "north-south" ? "east-west" : "north-south";
}

export function createSimulationPair(settings: TrafficSettings): SimulationPair {
  return {
    adaptive: createSimulation("adaptive", settings),
    fixed: createSimulation("fixed", settings),
  };
}

function createSimulation(strategy: Strategy, settings: TrafficSettings): SimulationState {
  const vehicles = DIRECTIONS.flatMap((direction) => {
    const count = Math.min(8, Math.round((settings.density[direction] ?? 0) * 0.7));
    return Array.from({ length: count }, (_, index) => ({
      id: `seed-${direction}-${index}`,
      direction,
      progress: Math.min(STOP_LINE, 0.16 + index * 0.095),
      waitSeconds: 0,
    }));
  });
  const initial: SimulationState = {
    strategy,
    phase: "north-south",
    nextAxis: "east-west",
    phaseRemaining: 0,
    seconds: 0,
    vehicles,
    vehiclesGenerated: vehicles.length,
    vehiclesServed: 0,
    totalWaitSeconds: 0,
    samples: [],
  };
  return {
    ...initial,
    phaseRemaining: greenDuration("north-south", strategy, initial, settings),
    samples: [makeSample(initial)],
  };
}

export function generateArrivals(
  settings: TrafficSettings,
  random: () => number = Math.random,
): Direction[] {
  return DIRECTIONS.filter((direction) => random() < (settings.density[direction] ?? 0) * 0.035);
}

export function stepSimulation(
  state: SimulationState,
  settings: TrafficSettings,
  arrivals: Direction[],
): SimulationState {
  let servedThisSecond = 0;
  let waitedThisSecond = 0;
  const movingVehicles: Vehicle[] = [];

  for (const vehicle of state.vehicles) {
    const canMove = state.phase !== "clearance" && axisForDirection(vehicle.direction) === state.phase;
    const nextProgress = canMove
      ? vehicle.progress + 0.12
      : Math.min(STOP_LINE, vehicle.progress + 0.075);
    const isWaiting = !canMove && nextProgress >= STOP_LINE;
    const updatedVehicle: Vehicle = {
      ...vehicle,
      progress: nextProgress,
      waitSeconds: vehicle.waitSeconds + (isWaiting ? 1 : 0),
    };

    if (updatedVehicle.waitSeconds > vehicle.waitSeconds) waitedThisSecond += 1;
    if (updatedVehicle.progress >= 1) {
      servedThisSecond += 1;
    } else {
      movingVehicles.push(updatedVehicle);
    }
  }

  const newVehicles = arrivals.map((direction, index) => ({
    id: `${state.strategy}-${state.seconds + 1}-${direction}-${index}`,
    direction,
    progress: 0.06,
    waitSeconds: 0,
  }));
  const advanced: SimulationState = {
    ...state,
    seconds: state.seconds + 1,
    vehicles: [...movingVehicles, ...newVehicles],
    vehiclesGenerated: state.vehiclesGenerated + newVehicles.length,
    vehiclesServed: state.vehiclesServed + servedThisSecond,
    totalWaitSeconds: state.totalWaitSeconds + waitedThisSecond,
  };
  const withPhase = advancePhase(advanced, settings);
  const samples = [...state.samples, makeSample(withPhase)].slice(-30);
  return { ...withPhase, samples };
}

function advancePhase(state: SimulationState, settings: TrafficSettings): SimulationState {
  if (state.phaseRemaining > 1) {
    return { ...state, phaseRemaining: state.phaseRemaining - 1 };
  }

  if (state.phase === "clearance") {
    const nextPhase = state.nextAxis;
    return {
      ...state,
      phase: nextPhase,
      nextAxis: oppositeAxis(nextPhase),
      phaseRemaining: greenDuration(nextPhase, state.strategy, state, settings),
    };
  }

  return {
    ...state,
    phase: "clearance",
    nextAxis: oppositeAxis(state.phase),
    phaseRemaining: CLEARANCE_SECONDS,
  };
}

function greenDuration(
  axis: Axis,
  strategy: Strategy,
  state: SimulationState,
  settings: TrafficSettings,
): number {
  // Fixed strategy continues using its original timing.
  if (strategy === "fixed") return FIXED_GREEN_SECONDS;

  // Use backend-provided timing when available.
  const backendDuration = state.backendGreenDurations?.[axis];

  if (
    typeof backendDuration === "number" &&
    Number.isFinite(backendDuration) &&
    backendDuration > 0
  ) {
    return Math.round(backendDuration);
  }

  // Otherwise, retain the original local adaptive calculation.
  const directions =
    axis === "north-south"
      ? ["north", "south"] as const
      : ["east", "west"] as const;

  const queued = state.vehicles.filter((vehicle) =>
    directions.includes(vehicle.direction)
  ).length;

  const incomingDemand = directions.reduce(
    (sum, direction) => sum + (settings.density[direction] ?? 0),
    0
  );

  return Math.round(
    Math.max(8, Math.min(24, 8 + queued * 1.25 + incomingDemand * 0.45))
  );
}

export function queuedCount(state: SimulationState, direction?: Direction): number {
  return state.vehicles.filter(
    (vehicle) => vehicle.progress >= STOP_LINE && (!direction || vehicle.direction === direction),
  ).length;
}

export function averageWaitSeconds(state: SimulationState): number {
  return state.totalWaitSeconds / Math.max(1, state.vehiclesGenerated);
}

export function congestionLevel(state: SimulationState): "Clear" | "Building" | "Congested" {
  const queue = queuedCount(state);
  if (queue >= 12) return "Congested";
  if (queue >= 5) return "Building";
  return "Clear";
}

function makeSample(state: SimulationState): TrafficSample {
  return {
    second: state.seconds,
    activeVehicles: state.vehicles.length,
    queuedVehicles: queuedCount(state),
    averageWait: averageWaitSeconds(state),
  };
}