
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import {
  Activity,
  AlertCircle,
  ArrowDownToLine,
  ArrowUpRight,
  CarFront,
  CheckCircle2,
  Clock3,
  LayoutDashboard,
  LoaderCircle,
  MapPin,
  ParkingCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import "./App.css";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

const PARKING_LOT_ID = "cmwv6f4ft0000ysflit3z61hy";

type SlotStatus =
  | "AVAILABLE"
  | "OCCUPIED"
  | "MAINTENANCE"
  | "INACTIVE";

interface ParkingSlot {
  id: string;
  parkingLotId: string;
  slotNumber: string;
  status: SlotStatus;
  createdAt: string;
  updatedAt: string;
}

interface OccupancyEvent {
  id: string;
  parkingSlotId: string;
  previousStatus: SlotStatus | null;
  newStatus: SlotStatus;
  source: "SENSOR" | "MANUAL" | "SYSTEM";
  createdAt: string;
}

interface SlotsResponse {
  success: boolean;
  count: number;
  data: ParkingSlot[];
}

interface EventsResponse {
  success: boolean;
  count: number;
  data: OccupancyEvent[];
}

const statusLabels: Record<SlotStatus, string> = {
  AVAILABLE: "Available",
  OCCUPIED: "Occupied",
  MAINTENANCE: "Maintenance",
  INACTIVE: "Inactive",
};

function formatTime(date: string) {
  return new Date(date).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(date: string) {
  return new Date(date).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function App() {
  const [slots, setSlots] = useState<ParkingSlot[]>([]);
  const [events, setEvents] = useState<OccupancyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [updatingSlots, setUpdatingSlots] = useState<string[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const isLoadingDashboard = useRef(false);

  const loadDashboard = useCallback(async (showLoading = false) => {
    // Prevent automatic polling and manual refreshes from overlapping.
    if (isLoadingDashboard.current) {
      return;
    }

    isLoadingDashboard.current = true;
    if (showLoading) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }

    try {
      setError("");

      const response = await axios.get<SlotsResponse>(
        `${API_BASE_URL}/api/parking-slots`,
        {
          params: { parkingLotId: PARKING_LOT_ID },
          timeout: 8000,
        }
      );

      const parkingSlots = response.data.data;

      setSlots(parkingSlots);

      // Fetch event history for all available slots.
      const eventResponses = await Promise.allSettled(
        parkingSlots.map((slot) =>
          axios.get<EventsResponse>(
            `${API_BASE_URL}/api/parking-slots/${slot.id}/events`,
            { timeout: 8000 }
          )
        )
      );

      const allEvents: OccupancyEvent[] = [];

      eventResponses.forEach((result) => {
        if (result.status === "fulfilled") {
          allEvents.push(...result.value.data.data);
        }
      });

      allEvents.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() -
          new Date(a.createdAt).getTime()
      );

      setEvents(allEvents);
      setLastUpdated(new Date());
    } catch (err) {
      console.error("Dashboard loading failed:", err);

      if (axios.isAxiosError(err)) {
        setError(
          err.code === "ECONNABORTED"
            ? "The server took too long to respond."
            : err.response?.data?.message ||
                "Cannot connect to SmartPark API. Check whether the backend is running."
        );
      } else {
        setError("Something went wrong while loading the dashboard.");
      }
    } finally {
      isLoadingDashboard.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(true);

    const interval = window.setInterval(() => {
      loadDashboard(false);
    }, 1000);

    return () => window.clearInterval(interval);
  }, [loadDashboard]);

  const updateSlot = async (slot: ParkingSlot) => {
    if (
      slot.status !== "AVAILABLE" &&
      slot.status !== "OCCUPIED"
    ) {
      return;
    }

    const newStatus: SlotStatus =
      slot.status === "AVAILABLE" ? "OCCUPIED" : "AVAILABLE";

    setUpdatingSlots((previous) => [...previous, slot.id]);

    try {
      await axios.patch(
        `${API_BASE_URL}/api/parking-slots/${slot.id}/status`,
        { status: newStatus },
        {
          headers: { "Content-Type": "application/json" },
          timeout: 8000,
        }
      );

      await loadDashboard(false);
    } catch (err) {
      console.error("Slot update failed:", err);

      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message ||
            "Could not update parking slot."
        );
      } else {
        setError("Could not update parking slot.");
      }
    } finally {
      setUpdatingSlots((previous) =>
        previous.filter((id) => id !== slot.id)
      );
    }
  };

  const occupied = slots.filter(
    (slot) => slot.status === "OCCUPIED"
  ).length;

  const available = slots.filter(
    (slot) => slot.status === "AVAILABLE"
  ).length;

  const maintenance = slots.filter(
    (slot) => slot.status === "MAINTENANCE"
  ).length;

  const inactive = slots.filter(
    (slot) => slot.status === "INACTIVE"
  ).length;

  const total = slots.length;
  const occupancyRate =
    total > 0 ? Math.round((occupied / total) * 100) : 0;

  const chartData = [
    { name: "Occupied", value: occupied, color: "#ef5757" },
    { name: "Available", value: available, color: "#16a67a" },
    { name: "Maintenance", value: maintenance, color: "#e5a53b" },
    { name: "Inactive", value: inactive, color: "#94a3b8" },
  ].filter((item) => item.value > 0);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <ParkingCircle size={25} />
          </div>
          <div>
            <h2>SmartPark</h2>
            <span>SMART PARKING SYSTEM</span>
          </div>
        </div>

        <div className="sidebar-section">
          <span className="sidebar-label">WORKSPACE</span>

          <a href="#overview" className="nav-link active">
            <LayoutDashboard size={19} />
            Overview
          </a>

          <a href="#parking" className="nav-link">
            <CarFront size={19} />
            Parking slots
          </a>

          <a href="#activity" className="nav-link">
            <Activity size={19} />
            Activity history
          </a>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-facility">
            <MapPin size={17} />
            <div>
              <strong>KIIT University</strong>
              <span>Bhubaneswar, Odisha</span>
            </div>
          </div>

          <div className="sidebar-version">
            <ShieldCheck size={15} />
            SmartPark Prototype v1.0
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span>/</span>
            <strong>Overview</strong>
          </div>

          <div className="topbar-right">
            <div className={`connection-status ${error ? "disconnected" : ""}`}>
              <span className={`connection-dot ${error ? "offline" : ""}`} />
              {loading ? "Connecting..." : error ? "API unavailable" : "API connected"}
            </div>

            <button
              className="icon-button"
              onClick={() => loadDashboard(false)}
              title="Refresh dashboard"
              disabled={refreshing}
            >
              <RefreshCw
                size={18}
                className={refreshing ? "spinning" : ""}
              />
            </button>

            <div className="profile-avatar">SP</div>
          </div>
        </header>

        <div className="page-content">
          <section className="welcome-section" id="overview">
            <div>
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                PARKING MANAGEMENT
              </div>
              <h1>Parking Overview</h1>
              <p>
                Monitor your parking facility and occupancy in real time.
              </p>
            </div>

            <div className="date-card">
              <Clock3 size={17} />
              <div>
                <strong>
                  {lastUpdated
                    ? formatTime(lastUpdated.toISOString())
                    : "--:--"}
                </strong>
                <span>Last synchronized</span>
              </div>
            </div>
          </section>

          {error && (
            <div className="error-banner">
              <AlertCircle size={19} />
              <span>{error}</span>
              <button onClick={() => loadDashboard(false)}>
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="loading-state">
              <LoaderCircle size={32} className="spinning" />
              <strong>Loading SmartPark data...</strong>
              <span>Connecting to your parking database</span>
            </div>
          ) : (
            <>
              <section className="stats-grid">
                <div className="stat-card">
                  <div className="stat-top">
                    <span>Total slots</span>
                    <div className="stat-icon blue">
                      <ParkingCircle size={20} />
                    </div>
                  </div>
                  <strong className="stat-value">{total}</strong>
                  <span className="stat-description">
                    Registered parking spaces
                  </span>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span>Occupied</span>
                    <div className="stat-icon red">
                      <CarFront size={20} />
                    </div>
                  </div>
                  <strong className="stat-value">{occupied}</strong>
                  <span className="stat-description">
                    Currently occupied
                  </span>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span>Available</span>
                    <div className="stat-icon green">
                      <CheckCircle2 size={20} />
                    </div>
                  </div>
                  <strong className="stat-value">{available}</strong>
                  <span className="stat-description">
                    Ready for parking
                  </span>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span>Occupancy rate</span>
                    <div className="stat-icon purple">
                      <Activity size={20} />
                    </div>
                  </div>
                  <strong className="stat-value">
                    {occupancyRate}%
                  </strong>
                  <span className="stat-description">
                    Of total parking capacity
                  </span>
                </div>
              </section>

              <section className="content-grid">
                <div className="panel parking-panel" id="parking">
                  <div className="panel-heading">
                    <div>
                      <h2>Parking spaces</h2>
                      <p>Live status of individual parking slots</p>
                    </div>
                    <span className="live-badge">
                      <span />
                      LIVE
                    </span>
                  </div>

                  <div className="slot-grid">
                    {slots.length === 0 ? (
                      <div className="empty-state">
                        <ParkingCircle size={32} />
                        <strong>No parking slots found</strong>
                        <span>
                          Create parking slots using the backend API.
                        </span>
                      </div>
                    ) : (
                      slots.map((slot) => {
                        const isUpdating = updatingSlots.includes(slot.id);

                        return (
                          <div
                            className={`slot-card ${slot.status.toLowerCase()}`}
                            key={slot.id}
                          >
                            <div className="slot-card-top">
                              <div className="slot-number">
                                <CarFront size={21} />
                                <strong>{slot.slotNumber}</strong>
                              </div>

                              <span
                                className={`status-badge ${slot.status.toLowerCase()}`}
                              >
                                {statusLabels[slot.status]}
                              </span>
                            </div>

                            <div className="slot-visual">
                              <div className="parking-line left" />
                              <CarFront
                                size={47}
                                strokeWidth={1.4}
                              />
                              <div className="parking-line right" />
                            </div>

                            <div className="slot-card-footer">
                              <span>
                                Updated {formatTime(slot.updatedAt)}
                              </span>

                              <button
                                className="slot-action"
                                disabled={
                                  isUpdating ||
                                  (slot.status !== "AVAILABLE" &&
                                    slot.status !== "OCCUPIED")
                                }
                                onClick={() => updateSlot(slot)}
                              >
                                {isUpdating ? (
                                  <LoaderCircle
                                    size={15}
                                    className="spinning"
                                  />
                                ) : slot.status === "AVAILABLE" ? (
                                  <>
                                    Mark occupied
                                    <ArrowUpRight size={15} />
                                  </>
                                ) : slot.status === "OCCUPIED" ? (
                                  <>
                                    Mark available
                                    <ArrowDownToLine size={15} />
                                  </>
                                ) : (
                                  "Unavailable"
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="panel analytics-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Occupancy analytics</h2>
                      <p>Current parking distribution</p>
                    </div>
                  </div>

                  <div className="chart-container">
                    {total === 0 ? (
                      <div className="chart-empty">
                        No parking data available
                      </div>
                    ) : (
                      <>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={chartData}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={68}
                              outerRadius={91}
                              paddingAngle={4}
                              stroke="none"
                              isAnimationActive={true}
                              animationBegin={0}
                              animationDuration={450}
                              animationEasing="ease-out"
                            >
                              {chartData.map((entry) => (
                                <Cell
                                  key={entry.name}
                                  fill={entry.color}
                                />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>

                        <div className="chart-center">
                          <strong>{occupancyRate}%</strong>
                          <span>Occupied</span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="chart-legend">
                    {chartData.map((item) => (
                      <div className="legend-row" key={item.name}>
                        <span>
                          <i style={{ background: item.color }} />
                          {item.name}
                        </span>
                        <strong>{item.value}</strong>
                      </div>
                    ))}
                    {chartData.length === 0 && (
                      <span className="muted">
                        No status distribution yet
                      </span>
                    )}
                  </div>
                </div>
              </section>

              <section className="panel activity-panel" id="activity">
                <div className="panel-heading">
                  <div>
                    <h2>Recent activity</h2>
                    <p>Latest recorded parking status changes</p>
                  </div>
                  <span className="event-count">
                    {events.length} events
                  </span>
                </div>

                {events.length === 0 ? (
                  <div className="empty-activity">
                    <Activity size={25} />
                    <strong>No activity recorded yet</strong>
                    <span>
                      Status changes will appear here automatically.
                    </span>
                  </div>
                ) : (
                  <div className="activity-table-wrapper">
                    <table className="activity-table">
                      <thead>
                        <tr>
                          <th>Parking slot</th>
                          <th>Previous status</th>
                          <th>New status</th>
                          <th>Source</th>
                          <th>Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {events.slice(0, 10).map((event) => {
                          const slot = slots.find(
                            (item) => item.id === event.parkingSlotId
                          );

                          return (
                            <tr key={event.id}>
                              <td>
                                <strong>
                                  {slot?.slotNumber || "Unknown"}
                                </strong>
                              </td>
                              <td>
                                {event.previousStatus
                                  ? statusLabels[event.previousStatus]
                                  : "Initial"}
                              </td>
                              <td>
                                <span
                                  className={`table-status ${event.newStatus.toLowerCase()}`}
                                >
                                  {statusLabels[event.newStatus]}
                                </span>
                              </td>
                              <td>
                                <span className="source-label">
                                  {event.source}
                                </span>
                              </td>
                              <td>{formatDate(event.createdAt)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <footer className="dashboard-footer">
                <span>Â© 2026 SmartPark Â· KIIT University</span>
                <span>
                  <ShieldCheck size={14} />
                  Data retrieved from SmartPark API
                </span>
              </footer>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
