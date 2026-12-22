import { describe, expect, it } from "vitest";
import {
  axisForDirection,
  createSimulationPair,
  SCENARIO_PRESETS,
  stepSimulation,
  type TrafficSettings,
} from "@/lib/traffic-simulation";

describe("traffic simulation", () => {
  it("never gives both crossing direction groups green at once", () => {
    const settings: TrafficSettings = { scenario: "heavy", density: SCENARIO_PRESETS.heavy };
    let state = createSimulationPair(settings).adaptive;

    for (let second = 0; second < 300; second += 1) {
      const northSouthGreen = state.phase !== "clearance" && state.phase === axisForDirection("north");
      const eastWestGreen = state.phase !== "clearance" && state.phase === axisForDirection("east");
      expect(northSouthGreen && eastWestGreen).toBe(false);
      if (state.phase === "clearance") expect(state.phaseRemaining).toBeGreaterThan(0);
      state = stepSimulation(state, settings, []);
    }
  });

  it("grants a longer adaptive green window when the same axis has higher demand", () => {
    const lowSettings: TrafficSettings = { scenario: "low", density: SCENARIO_PRESETS.low };
    const heavySettings: TrafficSettings = { scenario: "heavy", density: SCENARIO_PRESETS.heavy };
    const lowDuration = createSimulationPair(lowSettings).adaptive.phaseRemaining;
    const heavyDuration = createSimulationPair(heavySettings).adaptive.phaseRemaining;

    expect(heavyDuration).toBeGreaterThan(lowDuration);
  });

  it("uses an all-red clearance between opposing green phases", () => {
    const settings: TrafficSettings = { scenario: "medium", density: SCENARIO_PRESETS.medium };
    let state = createSimulationPair(settings).fixed;
    let previousPhase = state.phase;

    for (let second = 0; second < 80; second += 1) {
      state = stepSimulation(state, settings, []);
      if (previousPhase !== state.phase) {
        expect([previousPhase, state.phase]).not.toEqual(["north-south", "east-west"]);
        expect([previousPhase, state.phase]).not.toEqual(["east-west", "north-south"]);
      }
      previousPhase = state.phase;
    }
  });
});