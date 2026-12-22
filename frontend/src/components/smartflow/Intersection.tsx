import type { CSSProperties } from "react";
import {
  DIRECTIONS,
  type Direction,
  type SimulationState,
  axisForDirection,
} from "@/lib/traffic-simulation";

type IntersectionProps = {
  state: SimulationState;
};

export function Intersection({ state }: IntersectionProps) {
  const counts: Record<Direction, number> = {
    north: state.vehicles.filter((vehicle) => vehicle.direction === "north").length,
    south: state.vehicles.filter((vehicle) => vehicle.direction === "south").length,
    east: state.vehicles.filter((vehicle) => vehicle.direction === "east").length,
    west: state.vehicles.filter((vehicle) => vehicle.direction === "west").length,
  };
  const seen: Record<Direction, number> = { north: 0, south: 0, east: 0, west: 0 };

  return (
    <div
      className="intersection-stage"
      role="img"
      aria-label={`Four-way intersection. North ${counts.north}, South ${counts.south}, East ${counts.east}, West ${counts.west} vehicles. ${state.phase === "clearance" ? "All directions are red during clearance." : `${state.phase === "north-south" ? "North and South" : "East and West"} have green.`}`}
    >
      <div className="road road-vertical" />
      <div className="road road-horizontal" />
      <div className="road-center" />
      <div className="road-line road-line-vertical" />
      <div className="road-line road-line-horizontal" />

      <div className="direction-label direction-north">
        <span>NORTH</span><strong>{counts.north}</strong>
      </div>
      <div className="direction-label direction-south">
        <span>SOUTH</span><strong>{counts.south}</strong>
      </div>
      <div className="direction-label direction-east">
        <span>EAST</span><strong>{counts.east}</strong>
      </div>
      <div className="direction-label direction-west">
        <span>WEST</span><strong>{counts.west}</strong>
      </div>

      {DIRECTIONS.map((direction) => {
        const green = state.phase !== "clearance" && axisForDirection(direction) === state.phase;
        return (
          <div className={`signal-post signal-${direction}`} key={direction} aria-hidden="true">
            <span className={`signal-dot ${green ? "signal-green" : "signal-red"}`} />
          </div>
        );
      })}

      {state.vehicles.map((vehicle) => {
        const directionIndex = seen[vehicle.direction];
        seen[vehicle.direction] = directionIndex + 1;
        const lane = directionIndex % 2 === 0 ? 48 : 52;
        const travel = 2 + (Math.min(vehicle.progress, 0.72) / 0.72) * 32
          + (Math.max(0, vehicle.progress - 0.72) / 0.28) * 64;
        const position = vehiclePosition(vehicle.direction, travel, lane);
        return (
          <span
            className={`vehicle vehicle-${vehicle.direction}`}
            key={vehicle.id}
            style={position}
            title={`${vehicle.direction} vehicle`}
            aria-hidden="true"
          />
        );
      })}
    </div>
  );
}

function vehiclePosition(direction: Direction, travel: number, lane: number): CSSProperties {
  if (direction === "north") return { left: `${lane}%`, top: `${travel}%` };
  if (direction === "south") return { left: `${lane}%`, top: `${100 - travel}%` };
  if (direction === "west") return { left: `${travel}%`, top: `${lane}%` };
  return { left: `${100 - travel}%`, top: `${lane}%` };
}