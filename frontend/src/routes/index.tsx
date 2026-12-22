import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  BarChart3,
  CarFront,
  CheckCircle2,
  Clock3,
  Gauge,
  LayoutDashboard,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrafficCone,
  TrendingUp,
  Zap,
} from "lucide-react";
import { Intersection } from "@/components/smartflow/Intersection";
import { StatCard } from "@/components/smartflow/StatCard";
import { TrendChart } from "@/components/smartflow/TrendChart";
import {
  averageWaitSeconds,
  congestionLevel,
  createSimulationPair,
  DEFAULT_SETTINGS,
  type BackendGreenDurations,
  DIRECTIONS,
  generateArrivals,
  queuedCount,
  SCENARIO_PRESETS,
  stepSimulation,
  type Direction,
  type Scenario,
  type SimulationState,
  type Strategy,
  type TrafficSettings,
} from "@/lib/traffic-simulation";

const scenarioNames: Record<Scenario, string> = {
  low: "Low traffic",
  medium: "Medium traffic",
  heavy: "Heavy traffic",
  custom: "Custom traffic",
};

const directionNames: Record<Direction, string> = {
  north: "North",
  south: "South",
  east: "East",
  west: "West",
};

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SmartFlow — Adaptive Traffic Signal Simulation" },
      { name: "description", content: "Explore a live four-way traffic simulation with adaptive signals, scenario controls, and measured strategy comparisons." },
      { property: "og:title", content: "SmartFlow — Adaptive Traffic Signal Simulation" },
      { property: "og:description", content: "A software-only traffic signal dashboard for exploring simulated demand and signal timing." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [settings, setSettings] = useState<TrafficSettings>(DEFAULT_SETTINGS);
  const [models, setModels] = useState(() => createSimulationPair(DEFAULT_SETTINGS));
  const [strategy, setStrategy] = useState<Strategy>("adaptive");
  const [running, setRunning] = useState(false);
  const [backendStatus, setBackendStatus] = useState<
  "idle" | "connecting" | "connected" | "error"
>("idle");
  const activeState = models[strategy];
  async function requestBackendTimings(state: SimulationState) {
  setBackendStatus("connecting");

  const vehicleCounts = {
    north: state.vehicles.filter((v) => v.direction === "north").length,
    south: state.vehicles.filter((v) => v.direction === "south").length,
    east: state.vehicles.filter((v) => v.direction === "east").length,
    west: state.vehicles.filter((v) => v.direction === "west").length,
  };

  try {
    const response = await fetch("https://smartflow-backend-y8ed.onrender.com/predict", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        hour: new Date().getHours(),
        day: new Date().getDay(),
        ...vehicleCounts,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Backend prediction failed");
    }

    const plan = data.signal_plan;

    if (!plan?.North || !plan?.South || !plan?.East || !plan?.West) {
      throw new Error("Invalid signal plan received from backend");
    }

    const backendGreenDurations: BackendGreenDurations = {
      "north-south": Math.max(
        Number(plan.North.green_sec),
        Number(plan.South.green_sec)
      ),
      "east-west": Math.max(
        Number(plan.East.green_sec),
        Number(plan.West.green_sec)
      ),
    };

    setModels((current) => ({
      ...current,
      adaptive: {
        ...current.adaptive,
        backendGreenDurations,
      },
    }));

    setBackendStatus("connected");

    console.log("Backend prediction:", data);
    console.log("Applied green timings:", backendGreenDurations);

  } catch (error) {
    console.error("Backend connection error:", error);
    setBackendStatus("error");
  }
}
  const axisName = activeState.phase === "north-south" ? "North + South" : "East + West";
  const activeSignal = activeState.phase === "clearance" ? "All red" : axisName;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const arrivals = generateArrivals(settings);
      setModels((current) => ({
        adaptive: stepSimulation(current.adaptive, settings, arrivals),
        fixed: stepSimulation(current.fixed, settings, arrivals),
      }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, settings]);

  function chooseScenario(scenario: Exclude<Scenario, "custom">) {
    const nextSettings: TrafficSettings = {
      scenario,
      density: SCENARIO_PRESETS[scenario],
    };
    setSettings(nextSettings);
    setModels(createSimulationPair(nextSettings));
  }

  function updateDensity(direction: Direction, value: number) {
    const nextSettings: TrafficSettings = {
      scenario: "custom",
      density: { ...settings.density, [direction]: value },
    };
    setSettings(nextSettings);
    setModels(createSimulationPair(nextSettings));
  }

  function resetSimulation() {
    setRunning(false);
    setModels(createSimulationPair(settings));
  }

  const densityBars = DIRECTIONS.map((direction) => ({
    direction,
    count: activeState.vehicles.filter((vehicle) => vehicle.direction === direction).length,
    queue: queuedCount(activeState, direction),
  }));
  const averageWait = averageWaitSeconds(activeState);
  const congestion = congestionLevel(activeState);
  const phaseProgress = activeState.phase === "clearance"
    ? 100
    : Math.max(0, Math.min(100, ((activeState.phaseRemaining / (strategy === "adaptive" ? 24 : 14)) * 100)));

  return (
    <div className="app-shell" id="dashboard">
      <aside className="sidebar">
        <a className="wordmark" href="#dashboard" aria-label="SmartFlow dashboard home">
          <span className="wordmark-name">Smart<span>Flow</span></span>
          <span className="wordmark-caption">TRAFFIC SYSTEMS LAB</span>
        </a>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          <a className="nav-item nav-item-active" href="#dashboard"><LayoutDashboard size={17} />Dashboard</a>
          <a className="nav-item" href="#simulation"><Radio size={17} />Live simulation</a>
          <a className="nav-item" href="#control"><Zap size={17} />Traffic control</a>
          <a className="nav-item" href="#scenarios"><SlidersHorizontal size={17} />Scenarios</a>
          <a className="nav-item" href="#analytics"><BarChart3 size={17} />Analytics</a>
        </nav>

        <div className="sidebar-divider" />
        <div className="sidebar-label">SYSTEM</div>
        <div className="system-status"><span className="status-dot" />Simulation engine ready</div>
        <div className="sidebar-note">
          <ShieldCheck size={16} />
          <span>Software simulation only<br /><strong>No live infrastructure</strong></span>
        </div>

        <div className="sidebar-footer">
          <span className="avatar-mark">SF</span>
          <span className="sidebar-footer-copy"><strong>SmartFlow Lab</strong><small>Research workspace</small></span>
          <span className="footer-menu" aria-hidden="true">•••</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>Overview</strong></div>
          <div className="topbar-right">
            <span className="demo-chip"><span className="demo-chip-dot" />SIMULATION MODE</span>
            <span className="topbar-date">Intersection 04 <span>·</span> Urban Grid</span>
          </div>
        </header>

        <section className="page-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-line" />SMART MOBILITY / CONTROL CENTER</div>
            <h1>Traffic overview</h1>
            <p>Monitor intersection flow and test adaptive signal timing against the same simulated demand.</p>
          </div>
          <div className={`run-state ${running ? "run-state-live" : ""}`}>
            <span className="run-state-light" />{running ? "Simulation running" : "Simulation paused"}
          </div>
        </section>

        <section className="stats-grid" aria-label="Live traffic metrics">
          <StatCard label="Vehicles in system" value={String(activeState.vehicles.length)} detail={`${activeState.vehiclesServed} served this run`} icon={<CarFront size={18} />} tone="blue" />
          <StatCard label="Active signal" value={activeSignal} detail={activeState.phase === "clearance" ? "2-second safety clearance" : "Opposing approaches held red"} icon={<Radio size={18} />} tone="mint" />
          <StatCard label="Average waiting" value={`${averageWait.toFixed(0)}s`} detail="Per generated vehicle, this run" icon={<Clock3 size={18} />} tone="amber" />
          <StatCard label="Congestion status" value={congestion} detail={`${queuedCount(activeState)} vehicles at stop lines`} icon={<Gauge size={18} />} tone={congestion === "Congested" ? "red" : "mint"} />
        </section>

        <section className="content-grid" id="simulation">
          <article className="panel simulation-panel">
            <div className="panel-header">
              <div>
                <div className="section-kicker"><span className="live-dot" />LIVE INTERSECTION</div>
                <h2>Four-way traffic simulation</h2>
                <p>Vehicle movement responds to the active signal phase.</p>
              </div>
              <div className="simulation-timer"><span>SIM TIME</span><strong>{formatTime(activeState.seconds)}</strong></div>
            </div>
            <div className="intersection-wrap"><Intersection state={activeState} /></div>
            <div className="simulation-footer">
              <div className="simulation-legend"><span><i className="legend-car" />Vehicle</span><span><i className="legend-green" />Green signal</span><span><i className="legend-red" />Red signal</span></div>
              <div className="simulation-actions">
                {!running ? (
                  <button
  className="button button-primary"
  type="button"
  onClick={() => {
    setRunning(true);
    requestBackendTimings(models.adaptive);
  }}
><Play size={15} fill="currentColor" />Start simulation</button>
                ) : (
                  <button className="button button-secondary" type="button" onClick={() => setRunning(false)}><Pause size={15} fill="currentColor" />Pause simulation</button>
                )}
                <button className="button button-quiet" type="button" onClick={resetSimulation}><RotateCcw size={15} />Reset</button>
              </div>
            </div>
          </article>

          <article className="panel controller-panel" id="control">
            <div className="panel-header compact-header">
              <div>
                <div className="section-kicker">SIGNAL CONTROLLER</div>
                <h2>Adaptive control</h2>
              </div>
              <span className="controller-icon"><Zap size={17} /></span>
            </div>

            <div className="strategy-switch" role="group" aria-label="Signal strategy">
              <button type="button" className={strategy === "adaptive" ? "strategy-option selected" : "strategy-option"} onClick={() => setStrategy("adaptive")} aria-pressed={strategy === "adaptive"}>Adaptive</button>
              <button type="button" className={strategy === "fixed" ? "strategy-option selected" : "strategy-option"} onClick={() => setStrategy("fixed")} aria-pressed={strategy === "fixed"}>Fixed-time</button>
            </div>
            <p className="controller-copy">{strategy === "adaptive" ? "Green time adjusts to the queue and incoming demand on each approach." : "Each direction group receives a constant 14-second green phase."}</p>

            <div className={`signal-readout ${activeState.phase === "clearance" ? "signal-readout-clearance" : ""}`}>
              <div className="signal-readout-top"><span>CURRENT PHASE</span><span className="phase-chip">{activeState.phase === "clearance" ? "CLEARANCE" : "GREEN"}</span></div>
              <div className="phase-name">{activeSignal}</div>
              <div className="phase-meter"><span style={{ width: `${phaseProgress}%` }} /></div>
              <div className="phase-meta"><span>{activeState.phase === "clearance" ? "All approaches held red" : "Opposing approaches held red"}</span><strong>{activeState.phaseRemaining}s remaining</strong></div>
            </div>

            <div className="next-phase-row">
              <span className="next-phase-icon"><TrendingUp size={15} /></span>
              <span>Next phase</span>
              <strong>{activeState.phase === "clearance" ? (activeState.nextAxis === "north-south" ? "North + South" : "East + West") : "Safety clearance"}</strong>
            </div>

            <div className="safety-callout"><CheckCircle2 size={16} /><span><strong>Conflict-safe phases</strong><small>Green is never assigned to crossing directions.</small></span></div>

            <div className="controller-stats">
              <div><span>Strategy</span><strong>{strategy === "adaptive" ? "Queue-responsive" : "Fixed 14s / 14s"}</strong></div>
              <div><span>Safety clearance</span><strong>2 seconds · all red</strong></div>
            </div>
          </article>
        </section>

        <section className="panel scenario-panel" id="scenarios">
          <div className="panel-header scenario-header">
            <div>
              <div className="section-kicker">DEMAND CONFIGURATION</div>
              <h2>Traffic scenarios</h2>
              <p>Change the incoming vehicle demand and observe both strategies under shared arrivals.</p>
            </div>
            <span className="scenario-current"><TrafficCone size={15} />{scenarioNames[settings.scenario]}</span>
          </div>

          <div className="scenario-options" role="group" aria-label="Traffic scenario">
            {(["low", "medium", "heavy"] as const).map((scenario) => (
              <button key={scenario} type="button" className={`scenario-option ${settings.scenario === scenario ? "scenario-option-active" : ""}`} onClick={() => chooseScenario(scenario)} aria-pressed={settings.scenario === scenario}>
                <span className={`scenario-mark scenario-mark-${scenario}`} />
                <span className="scenario-option-copy"><strong>{scenarioNames[scenario]}</strong><small>{scenarioDescription(scenario)}</small></span>
                {settings.scenario === scenario ? <CheckCircle2 className="scenario-check" size={17} /> : null}
              </button>
            ))}
          </div>

          <div className="custom-density">
            <div className="custom-density-heading"><span><SlidersHorizontal size={15} />Custom approach density</span><small>0–10 demand units per approach</small></div>
            <div className="density-controls">
              {DIRECTIONS.map((direction) => (
                <label className="density-control" key={direction}>
                  <span className="density-label"><span>{directionNames[direction]}</span><strong>{settings.density[direction]}</strong></span>
                  <input aria-label={`Custom ${directionNames[direction]} traffic density`} type="range" min="0" max="10" step="1" value={settings.density[direction]} onChange={(event) => updateDensity(direction, Number(event.currentTarget.value))} />
                </label>
              ))}
            </div>
          </div>
        </section>

        <section className="analytics-section" id="analytics">
          <div className="analytics-heading">
            <div>
              <div className="section-kicker">PERFORMANCE / LIVE RUN</div>
              <h2>Analytics & comparison</h2>
              <p>Observed simulation results only — no preset improvement claims.</p>
            </div>
            <span className="analytics-run-label"><Activity size={15} />{running ? "Updating live" : "Ready to run"}</span>
          </div>

          <div className="charts-grid">
            <TrendChart title="Vehicles in system" description="Active vehicles · last 30 seconds" values={activeState.samples.map((sample) => sample.activeVehicles)} color="blue" />
            <TrendChart title="Average waiting time" description="Seconds per vehicle · run average" values={activeState.samples.map((sample) => sample.averageWait)} color="amber" suffix="s" />
            <TrendChart title="Queue length" description="Vehicles at stop lines · all approaches" values={activeState.samples.map((sample) => sample.queuedVehicles)} color="mint" />
            <article className="chart-card density-chart-card">
              <div className="chart-heading"><div><h3>Traffic density comparison</h3><p>Vehicles currently on each approach</p></div><span className="density-unit">VEHICLES</span></div>
              <div className="density-chart-list">
                {densityBars.map(({ direction, count, queue }) => (
                  <div className="density-chart-row" key={direction}>
                    <span>{directionNames[direction]}</span>
                    <div className="density-track"><i style={{ width: `${Math.min(100, (count / Math.max(1, ...densityBars.map((bar) => bar.count))) * 100)}%` }} /></div>
                    <strong>{count}</strong><small>{queue} queued</small>
                  </div>
                ))}
              </div>
            </article>
          </div>

          <article className="panel comparison-panel">
            <div className="comparison-heading">
              <div className="comparison-icon"><Scale size={18} /></div>
              <div><h3>Adaptive vs fixed-time</h3><p>Parallel simulations share the same starting queues and incoming vehicle arrivals.</p></div>
              <span className="shared-inputs"><span />SHARED INPUTS</span>
            </div>
            <div className="comparison-table" role="table" aria-label="Measured strategy comparison">
              <div className="comparison-row comparison-head" role="row"><span role="columnheader">Strategy</span><span role="columnheader">Vehicles served</span><span role="columnheader">Average wait</span><span role="columnheader">Current queue</span></div>
              <ComparisonRow label="Adaptive" state={models.adaptive} active={strategy === "adaptive"} />
              <ComparisonRow label="Fixed-time" state={models.fixed} active={strategy === "fixed"} />
            </div>
            <div className="comparison-footnote"><ShieldCheck size={14} />Both strategies process identical generated arrivals; results depend on the simulation run.</div>
          </article>
        </section>

        <footer className="page-footer">
          <span><Sparkles size={14} />SmartFlow <i>·</i> Dynamic Traffic Signal Optimization</span>
          <span>Simulated conditions only <i>·</i> No real-world traffic connection</span>
        </footer>
      </main>
    </div>
  );
}

function ComparisonRow({ label, state, active }: { label: string; state: SimulationState; active: boolean }) {
  return (
    <div className={`comparison-row ${active ? "comparison-row-active" : ""}`} role="row">
      <span className="comparison-strategy" role="cell"><span className={`comparison-strategy-dot ${active ? "comparison-strategy-dot-active" : ""}`} />{label}{active ? <small>VIEWING</small> : null}</span>
      <strong role="cell">{state.vehiclesServed}</strong>
      <strong role="cell">{averageWaitSeconds(state).toFixed(0)}s</strong>
      <strong role="cell">{queuedCount(state)}</strong>
    </div>
  );
}

function scenarioDescription(scenario: Exclude<Scenario, "custom">): string {
  if (scenario === "low") return "Light flow · fewer arrivals";
  if (scenario === "heavy") return "Peak flow · high demand";
  return "Typical flow · balanced demand";
}

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}
