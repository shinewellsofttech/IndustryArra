import React, { useState, useEffect, useMemo, useCallback, useRef, useContext, memo } from "react";
import {
    Row,
    Col,
    Card,
    Table,
    Button,
    Form,
    Badge,
    ProgressBar,
    Spinner,
    Modal,
    Nav
} from "react-bootstrap";
import ReactFlow, { MiniMap, Controls, Background, MarkerType, Handle, Position } from "reactflow";
import "reactflow/dist/style.css";
import { motion, AnimatePresence } from "framer-motion";
import ReactApexChart from "react-apexcharts";
import { HubConnectionBuilder } from "@microsoft/signalr";
import axios from "axios";
import * as XLSX from "xlsx";
import {
    FaSync,
    FaSearch,
    FaFileExcel,
    FaCogs,
    FaBolt,
    FaPlayCircle,
    FaPauseCircle,
    FaCheckCircle,
    FaClock,
    FaArrowRight,
    FaProjectDiagram,
    FaChartBar,
    FaIndustry,
    FaListUl,
    FaVolumeUp,
    FaVolumeMute,
    FaExclamationTriangle,
    FaRoute,
    FaForward,
    FaMapMarkerAlt
} from "react-icons/fa";
import { API_WEB_URLS } from "../../constants/constAPI";
import { ThemeContext } from "../../context/ThemeContext";
import usePagePermissions from "../../helpers/usePagePermissions";

/* ============================================================================
   Helpers
   ============================================================================ */
const toNum = (v, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
};

const formatDateTime = (val) => {
    if (!val) return "-";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val).replace("T", " ").slice(0, 16);
    const day = String(d.getDate()).padStart(2, "0");
    const mon = String(d.getMonth() + 1).padStart(2, "0");
    const tm = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return `${day}-${mon}-${d.getFullYear()} ${tm}`;
};

const formatMins = (minsVal) => {
    const m = Math.max(0, Math.round(toNum(minsVal)));
    if (m < 60) return `${m}m`;
    const d = Math.floor(m / 1440);
    const h = Math.floor((m % 1440) / 60);
    const rem = m % 60;
    const parts = [];
    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    if (rem > 0) parts.push(`${rem}m`);
    return parts.join(" ");
};

const playReadyChime = () => {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.14);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.26);
    } catch {
        // Ignore audio policy errors
    }
};

const STATUS_META = {
    READY_TO_MOVE: { label: "Ready For Next Machine", color: "#f59e0b", softBg: "#fef3c7", text: "#b45309", badge: "warning" },
    RUNNING: { label: "Running Now", color: "#0ea5e9", softBg: "#e0f2fe", text: "#0369a1", badge: "info" },
    PAUSED: { label: "Paused / Hold", color: "#f97316", softBg: "#ffedd5", text: "#c2410c", badge: "warning" },
    QUEUED: { label: "Queued (Not Started)", color: "#64748b", softBg: "#f1f5f9", text: "#475569", badge: "secondary" },
    COMPLETED: { label: "All Machines Done", color: "#16a34a", softBg: "#dcfce7", text: "#15803d", badge: "success" }
};

const PRIORITY_META = {
    CRITICAL: { label: "CRITICAL WAIT (>=2h)", cls: "mfm-blink-critical", color: "#ef4444" },
    HIGH: { label: "READY PICKUP (30m-2h)", cls: "mfm-blink-high", color: "#f59e0b" },
    FRESH: { label: "JUST READY (<30m)", cls: "mfm-blink-fresh", color: "#10b981" },
    NORMAL: { label: "", cls: "", color: "#64748b" }
};

const getAuth = () => {
    try {
        const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
        const userId = authUser?.id || authUser?.ID || authUser?.Id || "0";
        const token = authUser?.jwtToken || authUser?.token || authUser?.UserToken || authUser?.UserTokenNew || "token";
        return { userId, token };
    } catch {
        return { userId: "0", token: "token" };
    }
};

/* ============================================================================
   Custom ReactFlow Machine Node (With Blinking Incoming Ready Beacon)
   ============================================================================ */
const MachineFlowNode = memo(({ data }) => {
    const { lane, isDark, onSelectMachine } = data;
    const incoming = toNum(lane.IncomingReadyCount);
    const running = toNum(lane.RunningCount);
    const paused = toNum(lane.PausedCount);
    const doneToday = toNum(lane.CompletedTodayCount);
    const isBlinking = incoming > 0;

    return (
        <div
            onClick={() => onSelectMachine && onSelectMachine(lane)}
            className={`mfm-rf-node ${isBlinking ? "mfm-blink-node" : ""}`}
            style={{
                width: 235,
                borderRadius: 12,
                padding: "10px 12px",
                cursor: "pointer",
                backgroundColor: isDark ? "#1e1e32" : "#ffffff",
                color: isDark ? "#f8fafc" : "#0f172a",
                border: isBlinking
                    ? "2px solid #f59e0b"
                    : running > 0
                        ? "2px solid #0ea5e9"
                        : `1px solid ${isDark ? "#353552" : "#cbd5e1"}`,
                boxShadow: isBlinking
                    ? "0 0 18px rgba(245, 158, 11, 0.45)"
                    : "0 4px 12px rgba(15, 23, 42, 0.14)"
            }}
        >
            <Handle type="target" position={Position.Left} style={{ background: isBlinking ? "#f59e0b" : "#94a3b8", width: 9, height: 9 }} />

            <div className="d-flex justify-content-between align-items-start gap-1 mb-1">
                <div>
                    <div className="fw-bold" style={{ fontSize: "0.82rem", lineHeight: 1.2 }}>{lane.MachineName}</div>
                    <div style={{ fontSize: "0.68rem", opacity: 0.7 }}>{lane.MachineType} &bull; #{lane.MachineId}</div>
                </div>
                {isBlinking && (
                    <span className="badge bg-warning text-dark mfm-blink-pill" style={{ fontSize: "0.68rem", fontWeight: 700 }}>
                        <FaBolt className="me-1" />{incoming} READY
                    </span>
                )}
            </div>

            <div className="d-flex justify-content-between text-center mt-2 pt-2" style={{ borderTop: `1px dashed ${isDark ? "#33334e" : "#e2e8f0"}`, fontSize: "0.72rem" }}>
                <div>
                    <div className="fw-bold text-info">{running}</div>
                    <div style={{ fontSize: "0.64rem", opacity: 0.75 }}>Running</div>
                </div>
                <div>
                    <div className="fw-bold text-warning">{incoming}</div>
                    <div style={{ fontSize: "0.64rem", opacity: 0.75 }}>Incoming</div>
                </div>
                <div>
                    <div className="fw-bold" style={{ color: "#f97316" }}>{paused}</div>
                    <div style={{ fontSize: "0.64rem", opacity: 0.75 }}>Paused</div>
                </div>
                <div>
                    <div className="fw-bold text-success">{doneToday}</div>
                    <div style={{ fontSize: "0.64rem", opacity: 0.75 }}>Done Today</div>
                </div>
            </div>

            {lane.IncomingReadyJobCardsCsv && (
                <div className="mt-2 px-2 py-1 rounded text-truncate" style={{ fontSize: "0.68rem", background: isDark ? "rgba(245, 158, 11, 0.16)" : "#fef3c7", color: isDark ? "#fcd34d" : "#92400e" }} title={lane.IncomingReadyJobCardsCsv}>
                    Wait: {lane.IncomingReadyJobCardsCsv}
                </div>
            )}

            <Handle type="source" position={Position.Right} style={{ background: "#0ea5e9", width: 9, height: 9 }} />
        </div>
    );
});

const nodeTypes = { machineNode: MachineFlowNode };

/* ============================================================================
   Main Component
   ============================================================================ */
const MachineFlowMonitor = () => {
    const { canView } = usePagePermissions("MachineFlowMonitor");
    const themeCtx = useContext(ThemeContext);
    const isDark =
        (themeCtx?.background?.value ||
            (typeof document !== "undefined" ? document.body?.getAttribute("data-theme-version") : "dark") ||
            "dark") === "dark";

    const chartFore = isDark ? "#e2e8f0" : "#334155";
    const chartGrid = isDark ? "#2e2e4a" : "#e2e8f0";

    // Board State
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [activeTab, setActiveTab] = useState("dispatch"); // dispatch | graph | bays | charts
    const [bayPickupFilter, setBayPickupFilter] = useState({}); // { [machineId]: fromMachineName }
    const [searchText, setSearchText] = useState("");
    const [containerId, setContainerId] = useState("");
    const [categoryId, setCategoryId] = useState("");
    const [machineId, setMachineId] = useState("");
    const [stateFilter, setStateFilter] = useState("ACTIVE_OR_READY");
    const [lookbackDays, setLookbackDays] = useState("45");
    const [priorityFilter, setPriorityFilter] = useState("ALL"); // ALL | CRITICAL | HIGH | FRESH
    const [soundEnabled, setSoundEnabled] = useState(false);

    const [jobCards, setJobCards] = useState([]);
    const [machineLanes, setMachineLanes] = useState([]);
    const [transitionEdges, setTransitionEdges] = useState([]);
    const [filterContainers, setFilterContainers] = useState([]);
    const [filterCategories, setFilterCategories] = useState([]);
    const [kpis, setKpis] = useState({
        TotalCards: 0,
        ReadyToMoveCount: 0,
        CriticalReadyCount: 0,
        HighReadyCount: 0,
        FreshReadyCount: 0,
        RunningCount: 0,
        PausedCount: 0,
        QueuedCount: 0,
        CompletedCount: 0,
        BlinkingMachinesCount: 0
    });
    const [serverTime, setServerTime] = useState("");
    const [signalRStatus, setSignalRStatus] = useState("Connecting...");

    // Level 2 Job Card Machine Route Modal
    const [routeModalOpen, setRouteModalOpen] = useState(false);
    const [routeLoading, setRouteLoading] = useState(false);
    const [routeHeader, setRouteHeader] = useState(null);
    const [routeOps, setRouteOps] = useState([]);

    const prevReadyCountRef = useRef(0);
    const soundEnabledRef = useRef(soundEnabled);
    soundEnabledRef.current = soundEnabled;

    /* ------------------------------------------------------------------------
       Fetch Board Data
       ------------------------------------------------------------------------ */
    const fetchBoard = useCallback(async (isSilent = false) => {
        if (!canView) {
            setLoading(false);
            return;
        }
        if (!isSilent) setLoading(true);
        setError("");
        try {
            const { userId, token } = getAuth();
            const params = new URLSearchParams();
            if (containerId) params.set("containerId", containerId);
            if (categoryId) params.set("categoryId", categoryId);
            if (machineId) params.set("machineId", machineId);
            if (stateFilter) params.set("stateFilter", stateFilter);
            if (searchText.trim()) params.set("search", searchText.trim());
            if (lookbackDays) params.set("lookbackDays", lookbackDays);

            const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.MACHINE_FLOW_BOARD}/${userId}/token?${params.toString()}`;
            const res = await axios.get(url, {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            const ok = res.data?.success || res.data?.Success;
            const data = res.data?.data || res.data?.Data || {};
            if (!ok) {
                setError(res.data?.message || res.data?.Message || "Failed to load machine flow monitor.");
                return;
            }
            const nextKpis = data.kpis || data.Kpis || {};
            const newReadyCnt = toNum(nextKpis.ReadyToMoveCount ?? nextKpis.readyToMoveCount);
            if (isSilent && soundEnabledRef.current && newReadyCnt > prevReadyCountRef.current) {
                playReadyChime();
            }
            prevReadyCountRef.current = newReadyCnt;

            setJobCards(data.jobCards || data.JobCards || []);
            setMachineLanes(data.machineLanes || data.MachineLanes || []);
            setTransitionEdges(data.transitionEdges || data.TransitionEdges || []);
            const flt = data.filters || data.Filters || {};
            setFilterContainers(flt.containers || flt.Containers || []);
            setFilterCategories(flt.categories || flt.Categories || []);
            setKpis(nextKpis);
            setServerTime(data.serverTime || data.ServerTime || "");
        } catch (err) {
            setError(err?.response?.data?.message || err?.message || "Unable to load machine flow board.");
        } finally {
            if (!isSilent) setLoading(false);
        }
    }, [canView, containerId, categoryId, machineId, stateFilter, searchText, lookbackDays]);

    useEffect(() => {
        fetchBoard(false);
    }, [fetchBoard]);

    const openRouteModal = useCallback(async (card) => {
        const jcId = card?.JobCardId ?? card?.jobCardId;
        if (!jcId) return;
        setRouteModalOpen(true);
        setRouteLoading(true);
        setRouteHeader(null);
        setRouteOps([]);
        try {
            const { userId, token } = getAuth();
            const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.MACHINE_FLOW_ROUTE}/${userId}/token/${jcId}`;
            const res = await axios.get(url, {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            const data = res.data?.data || res.data?.Data || {};
            setRouteHeader(data.header || data.Header || null);
            setRouteOps(data.operations || data.Operations || []);
        } catch (err) {
            setError(err?.message || "Failed to load job card machine route.");
        } finally {
            setRouteLoading(false);
        }
    }, []);

    /* ------------------------------------------------------------------------
       Live SignalR Connection (qrScannerHub + periodic 30s wait-timer refresh)
       ------------------------------------------------------------------------ */
    const fetchBoardRef = useRef(fetchBoard);
    fetchBoardRef.current = fetchBoard;

    useEffect(() => {
        if (!canView) return undefined;
        let connection = null;
        let debounceTimer = null;

        const scheduleRefresh = () => {
            if (debounceTimer) clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                fetchBoardRef.current(true);
            }, 500);
        };

        const connectHub = async () => {
            try {
                const hubUrl = API_WEB_URLS.BASE.replace("/api/V1/", "/qrScannerHub").replace("/api/v1/", "/qrScannerHub");
                connection = new HubConnectionBuilder()
                    .withUrl(hubUrl)
                    .withAutomaticReconnect()
                    .build();

                connection.on("ReceiveUpdate", scheduleRefresh);
                connection.on("MachinePaused", scheduleRefresh);
                connection.on("MachineResumed", scheduleRefresh);
                connection.onreconnecting(() => setSignalRStatus("Reconnecting..."));
                connection.onreconnected(() => {
                    setSignalRStatus("LIVE");
                    scheduleRefresh();
                });

                await connection.start();
                setSignalRStatus("LIVE");
            } catch {
                setSignalRStatus("Polling (30s)");
            }
        };

        connectHub();
        const interval = setInterval(() => fetchBoardRef.current(true), 30000);

        return () => {
            clearInterval(interval);
            if (debounceTimer) clearTimeout(debounceTimer);
            if (connection) {
                connection.stop().catch(() => {});
            }
        };
    }, [canView]);

    /* ------------------------------------------------------------------------
       Classified Buckets
       ------------------------------------------------------------------------ */
    const readyCards = useMemo(() => {
        return jobCards.filter((c) => {
            if (c.FlowStatus !== "READY_TO_MOVE") return false;
            if (priorityFilter !== "ALL" && c.PriorityLevel !== priorityFilter) return false;
            return true;
        });
    }, [jobCards, priorityFilter]);

    const otherCards = useMemo(() => {
        return jobCards.filter((c) => c.FlowStatus !== "READY_TO_MOVE");
    }, [jobCards]);

    const handleMachineNodeSelect = useCallback((lane) => {
        setMachineId((prev) => (String(prev) === String(lane.MachineId) ? "" : String(lane.MachineId)));
        setActiveTab("dispatch");
    }, []);

    /* ------------------------------------------------------------------------
       ReactFlow Graph Layout (Auto-Tiered Left -> Right)
       ------------------------------------------------------------------------ */
    const flowGraph = useMemo(() => {
        const activeLaneIds = new Set();
        transitionEdges.forEach((e) => {
            activeLaneIds.add(String(e.FromMachineId));
            activeLaneIds.add(String(e.ToMachineId));
        });
        machineLanes.forEach((l) => {
            if (toNum(l.RunningCount) > 0 || toNum(l.IncomingReadyCount) > 0 || toNum(l.PausedCount) > 0) {
                activeLaneIds.add(String(l.MachineId));
            }
        });

        const visibleLanes = machineLanes.filter((l) =>
            activeLaneIds.size === 0 ? true : activeLaneIds.has(String(l.MachineId))
        );

        // Compute longest-path topological column so edges flow naturally left -> right
        const colDepth = {};
        visibleLanes.forEach((l) => { colDepth[String(l.MachineId)] = 0; });
        for (let iter = 0; iter < 12; iter++) {
            let changed = false;
            transitionEdges.forEach((e) => {
                const u = String(e.FromMachineId);
                const v = String(e.ToMachineId);
                if (colDepth[v] !== undefined && colDepth[u] !== undefined && colDepth[v] <= colDepth[u]) {
                    colDepth[v] = Math.min(8, colDepth[u] + 1);
                    changed = true;
                }
            });
            if (!changed) break;
        }

        const lanesByCol = {};
        visibleLanes.forEach((l) => {
            const col = colDepth[String(l.MachineId)] || 0;
            if (!lanesByCol[col]) lanesByCol[col] = [];
            lanesByCol[col].push(l);
        });

        const nodes = [];
        Object.keys(lanesByCol).sort((a, b) => Number(a) - Number(b)).forEach((colStr) => {
            const col = Number(colStr);
            const list = lanesByCol[col];
            list.forEach((lane, rowIdx) => {
                nodes.push({
                    id: String(lane.MachineId),
                    type: "machineNode",
                    position: { x: col * 310 + 30, y: rowIdx * 155 + 30 },
                    data: { lane, isDark, onSelectMachine: handleMachineNodeSelect }
                });
            });
        });

        const edges = transitionEdges.map((e, idx) => {
            const cnt = toNum(e.ReadyWaitingCount);
            const isCritical = toNum(e.MaxWaitMins) >= 120;
            const strokeColor = isCritical ? "#ef4444" : "#f59e0b";
            return {
                id: `edge-${e.FromMachineId}-${e.ToMachineId}-${idx}`,
                source: String(e.FromMachineId),
                target: String(e.ToMachineId),
                animated: true,
                label: `${cnt} Ready (${formatMins(e.MaxWaitMins)} wait)`,
                labelStyle: { fill: "#ffffff", fontWeight: 700, fontSize: 11 },
                labelBgStyle: { fill: strokeColor, fillOpacity: 0.95 },
                labelBgPadding: [6, 4],
                labelBgBorderRadius: 6,
                style: { stroke: strokeColor, strokeWidth: Math.min(5, 2 + Math.floor(cnt / 2)) },
                markerEnd: { type: MarkerType.ArrowClosed, color: strokeColor }
            };
        });

        return { nodes, edges };
    }, [machineLanes, transitionEdges, isDark, handleMachineNodeSelect]);

    /* ------------------------------------------------------------------------
       ApexCharts (Classified & Machine Load Analytics)
       ------------------------------------------------------------------------ */
    const machineLoadChart = useMemo(() => {
        const top = machineLanes.filter((m) =>
            toNum(m.IncomingReadyCount) + toNum(m.RunningCount) + toNum(m.PausedCount) + toNum(m.QueuedStartCount) > 0
        ).slice(0, 14);

        return {
            series: [
                { name: "Ready To Load (Blinking)", data: top.map((m) => toNum(m.IncomingReadyCount)) },
                { name: "Running Now", data: top.map((m) => toNum(m.RunningCount)) },
                { name: "Paused", data: top.map((m) => toNum(m.PausedCount)) },
                { name: "Queued Start", data: top.map((m) => toNum(m.QueuedStartCount)) }
            ],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: { type: "bar", stacked: true, height: 320, background: "transparent", foreColor: chartFore, toolbar: { show: false } },
                grid: { borderColor: chartGrid },
                colors: ["#f59e0b", "#0ea5e9", "#f97316", "#64748b"],
                plotOptions: { bar: { borderRadius: 3, columnWidth: "56%" } },
                xaxis: { categories: top.map((m) => m.MachineName), labels: { rotate: -35, style: { fontSize: "11px", colors: chartFore } } },
                yaxis: { labels: { style: { colors: chartFore } }, title: { text: "Job Cards", style: { color: chartFore } } },
                legend: { position: "top", labels: { colors: chartFore } },
                tooltip: { theme: isDark ? "dark" : "light" }
            }
        };
    }, [machineLanes, isDark, chartFore, chartGrid]);

    const classificationDonut = useMemo(() => {
        const keys = ["READY_TO_MOVE", "RUNNING", "PAUSED", "QUEUED", "COMPLETED"];
        const vals = [
            toNum(kpis.ReadyToMoveCount ?? kpis.readyToMoveCount),
            toNum(kpis.RunningCount ?? kpis.runningCount),
            toNum(kpis.PausedCount ?? kpis.pausedCount),
            toNum(kpis.QueuedCount ?? kpis.queuedCount),
            toNum(kpis.CompletedCount ?? kpis.completedCount)
        ];
        return {
            series: vals,
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: { type: "donut", background: "transparent", foreColor: chartFore },
                labels: keys.map((k) => STATUS_META[k].label),
                colors: keys.map((k) => STATUS_META[k].color),
                legend: { position: "bottom", labels: { colors: chartFore } },
                tooltip: { theme: isDark ? "dark" : "light" },
                plotOptions: {
                    pie: {
                        donut: {
                            size: "62%",
                            labels: {
                                show: true,
                                name: { color: chartFore },
                                value: { color: isDark ? "#ffffff" : "#0f172a" },
                                total: { show: true, label: "Job Cards", color: chartFore }
                            }
                        }
                    }
                }
            }
        };
    }, [kpis, isDark, chartFore]);

    /* ------------------------------------------------------------------------
       Excel Export
       ------------------------------------------------------------------------ */
    const exportExcel = () => {
        const rows = jobCards.map((c) => ({
            JobCardNo: c.JobCardNo,
            Category: c.CategoryCode,
            Container: c.ContainerNumber,
            ItemCode: c.ItemCode,
            ItemName: c.ItemName,
            Component: c.ComponentName,
            ComponentQty: toNum(c.ComponentQty),
            FlowStatus: STATUS_META[c.FlowStatus]?.label || c.FlowStatus,
            Priority: c.PriorityLevel,
            FinishedOnMachine: c.FromMachineName || "-",
            FinishedAt: formatDateTime(c.FromCompletedAt),
            WaitingTime: c.FlowStatus === "READY_TO_MOVE" ? formatMins(c.WaitingMinutes) : "-",
            CurrentMachine: c.CurrentMachineName || "-",
            NextReadyMachine: c.NextMachineName || "-",
            NextMachineStatus: c.NextMachineIsBusy ? `Busy (${c.NextMachineBusyByJobCard})` : "Free",
            CompletedOps: `${c.CompletedOps}/${c.TotalOps}`,
            ProgressPct: toNum(c.ProgressPct)
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "MachineFlow");
        XLSX.writeFile(wb, `Machine_Flow_Handoff_${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    /* ------------------------------------------------------------------------
       Access Guard
       ------------------------------------------------------------------------ */
    if (!canView) {
        return (
            <div className="container-fluid py-5">
                <Card className="border-0 shadow-sm text-center p-5">
                    <Card.Body>
                        <FaExclamationTriangle size={40} className="text-danger mb-3" />
                        <h5 className="fw-bold">Access Denied</h5>
                        <p className="text-muted mb-0">
                            You do not have permission to view Machine Flow &amp; Blink Monitor. Please contact Administrator via Permission Matrix.
                        </p>
                    </Card.Body>
                </Card>
            </div>
        );
    }

    /* ========================================================================
       Render
       ======================================================================== */
    return (
        <div className={`container-fluid py-3 mfm-wrap ${isDark ? "mfm-dark" : "mfm-light"}`} style={{ minHeight: "100vh" }}>
            <style>{`
                .mfm-light { background-color: #f8fafc; color: #0f172a; }
                .mfm-dark { background-color: #12121f; color: #e2e8f0; }
                .mfm-dark .mfm-title, .mfm-dark .text-dark, .mfm-dark-modal .text-dark { color: #f8fafc !important; }
                .mfm-dark .text-muted, .mfm-dark .text-secondary, .mfm-dark-modal .text-muted { color: #94a3b8 !important; }
                .mfm-dark .card, .mfm-dark-modal .card { background-color: #1e1e30 !important; color: #e2e8f0; border-color: #2f2f48 !important; }
                .mfm-dark .card-header, .mfm-dark .bg-white, .mfm-dark-modal .card-header { background-color: #24243a !important; color: #f1f5f9 !important; border-color: #2f2f48 !important; }
                .mfm-dark-modal .modal-body { background-color: #151524 !important; color: #e2e8f0 !important; }
                .mfm-dark-modal .modal-footer { background-color: #1e1e30 !important; border-top-color: #2f2f48 !important; }
                .mfm-dark table, .mfm-dark-modal table { color: #e2e8f0 !important; border-color: #2f2f48 !important; }
                .mfm-dark thead.table-light th { background-color: #2a2a44 !important; color: #f8fafc !important; border-color: #3a3a5c !important; }
                .mfm-light thead.table-light th { background-color: #f1f5f9 !important; color: #0f172a !important; }
                .mfm-dark .form-control, .mfm-dark .form-select, .mfm-dark .input-group-text { background-color: #26263d !important; color: #f8fafc !important; border-color: #3a3a5c !important; }
                .mfm-dark .nav-pills { background-color: #1e1e30 !important; }
                .mfm-dark .nav-pills .nav-link:not(.active) { color: #cbd5e1 !important; }
                .mfm-dark .apexcharts-text, .mfm-dark .apexcharts-legend-text { fill: #e2e8f0 !important; color: #e2e8f0 !important; }
                .mfm-wide-modal { max-width: 92vw !important; width: 92vw !important; }

                @keyframes mfmPulseAmber {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.55); border-color: #f59e0b; }
                    50% { box-shadow: 0 0 18px 4px rgba(245, 158, 11, 0.78); border-color: #fbbf24; }
                }
                @keyframes mfmPulseRed {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.55); border-color: #ef4444; }
                    50% { box-shadow: 0 0 20px 5px rgba(239, 68, 68, 0.85); border-color: #f87171; }
                }
                @keyframes mfmPulseEmerald {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.45); border-color: #10b981; }
                    50% { box-shadow: 0 0 16px 3px rgba(16, 185, 129, 0.75); border-color: #34d399; }
                }
                @keyframes mfmPillBlink {
                    0%, 100% { opacity: 1; transform: scale(1); }
                    50% { opacity: 0.45; transform: scale(1.04); }
                }
                .mfm-blink-critical { animation: mfmPulseRed 1.15s ease-in-out infinite; border-width: 2px !important; border-style: solid !important; }
                .mfm-blink-high { animation: mfmPulseAmber 1.35s ease-in-out infinite; border-width: 2px !important; border-style: solid !important; }
                .mfm-blink-fresh { animation: mfmPulseEmerald 1.4s ease-in-out infinite; border-width: 2px !important; border-style: solid !important; }
                .mfm-blink-node { animation: mfmPulseAmber 1.5s ease-in-out infinite; }
                .mfm-blink-pill { animation: mfmPillBlink 1.1s ease-in-out infinite; }
                .mfm-live-dot { width: 9px; height: 9px; border-radius: 50%; background: #22c55e; display: inline-block; animation: mfmPillBlink 1.2s ease-in-out infinite; }
            `}</style>

            {/* Header & Live Controls */}
            <Card className="border-0 shadow-sm mb-3">
                <Card.Body className="py-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                        <div>
                            <h4 className="mb-1 fw-bold d-flex align-items-center gap-2 mfm-title">
                                <FaCogs className="text-warning" />
                                Live Machine Flow &amp; Next-Machine Ready Monitor
                                <span className="badge bg-success-subtle text-success border d-inline-flex align-items-center gap-1" style={{ fontSize: "0.72rem", background: "#dcfce7", color: "#15803d" }}>
                                    <span className="mfm-live-dot" /> {signalRStatus}
                                </span>
                            </h4>
                            <div className="small text-muted">
                                Ek machine ka kaam khatam hote hi agle machine ke liye ready maal <strong>auto-blink</strong> hota hai &bull; All Categories (W, SA, SSA, M, MD, J) {serverTime ? `• Synced: ${serverTime}` : ""}
                            </div>
                        </div>
                        <div className="d-flex flex-wrap gap-2">
                            <Button
                                variant={soundEnabled ? "warning" : "outline-secondary"}
                                size="sm"
                                onClick={() => setSoundEnabled((prev) => !prev)}
                                title="Sound beep when a new card finishes & becomes Ready-to-Move"
                            >
                                {soundEnabled ? <FaVolumeUp className="me-1" /> : <FaVolumeMute className="me-1" />}
                                {soundEnabled ? "Alert Beep ON" : "Alert Muted"}
                            </Button>
                            <Button variant="outline-success" size="sm" onClick={exportExcel} disabled={jobCards.length === 0}>
                                <FaFileExcel className="me-1" /> Export Excel
                            </Button>
                            <Button variant="primary" size="sm" onClick={() => fetchBoard(false)} disabled={loading}>
                                <FaSync className={`me-1 ${loading ? "fa-spin" : ""}`} /> Refresh
                            </Button>
                        </div>
                    </div>

                    <Row className="g-2 align-items-end">
                        <Col lg={3} md={4} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">Search Job Card / Container / Machine</Form.Label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text"><FaSearch className="text-muted" /></span>
                                <Form.Control
                                    type="text"
                                    placeholder="e.g. B713/J1, N567, Panel Saw..."
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter") fetchBoard(false); }}
                                />
                            </div>
                        </Col>
                        <Col lg={2} md={4} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">Container</Form.Label>
                            <Form.Select size="sm" value={containerId} onChange={(e) => setContainerId(e.target.value)}>
                                <option value="">All Containers</option>
                                {filterContainers.map((c) => (
                                    <option key={c.Id} value={c.Id}>{c.ContainerNumber}</option>
                                ))}
                            </Form.Select>
                        </Col>
                        <Col lg={2} md={4} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">Department / Category</Form.Label>
                            <Form.Select size="sm" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                                <option value="">All Categories</option>
                                {filterCategories.map((c) => (
                                    <option key={c.Id} value={c.Id}>{c.Name}</option>
                                ))}
                            </Form.Select>
                        </Col>
                        <Col lg={2} md={4} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">Classification</Form.Label>
                            <Form.Select size="sm" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
                                <option value="ACTIVE_OR_READY">Active + Ready + Queued</option>
                                <option value="READY_TO_MOVE">Ready To Move (Blinking)</option>
                                <option value="RUNNING">Running Now</option>
                                <option value="PAUSED">Paused Only</option>
                                <option value="QUEUED">Not Started (Queued)</option>
                                <option value="COMPLETED">All Machines Done</option>
                                <option value="ALL">All Classifications</option>
                            </Form.Select>
                        </Col>
                        <Col lg={1} md={4} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">Window</Form.Label>
                            <Form.Select size="sm" value={lookbackDays} onChange={(e) => setLookbackDays(e.target.value)}>
                                <option value="7">7d</option>
                                <option value="14">14d</option>
                                <option value="45">45d</option>
                                <option value="90">90d</option>
                            </Form.Select>
                        </Col>
                        <Col lg={2} md={4} className="d-flex gap-2">
                            <Button variant="dark" size="sm" className="w-100" onClick={() => fetchBoard(false)}>
                                Apply
                            </Button>
                            {machineId && (
                                <Button variant="outline-warning" size="sm" onClick={() => setMachineId("")} title="Clear machine filter">
                                    Clear M/C
                                </Button>
                            )}
                        </Col>
                    </Row>
                </Card.Body>
            </Card>

            {error && (
                <div className="alert alert-danger py-2 d-flex align-items-center gap-2">
                    <FaExclamationTriangle /> <span>{error}</span>
                </div>
            )}

            {/* Classified KPI Cards */}
            <Row className="g-3 mb-3">
                <Col xl={3} md={6}>
                    <Card
                        className={`border-0 shadow-sm h-100 ${toNum(kpis.ReadyToMoveCount ?? kpis.readyToMoveCount) > 0 ? "mfm-blink-high" : ""}`}
                        style={{ cursor: "pointer", borderLeft: "5px solid #f59e0b" }}
                        onClick={() => setStateFilter((prev) => (prev === "READY_TO_MOVE" ? "ACTIVE_OR_READY" : "READY_TO_MOVE"))}
                    >
                        <Card.Body className="py-3">
                            <div className="d-flex justify-content-between align-items-center">
                                <span className="small fw-bold text-warning d-flex align-items-center gap-1">
                                    <FaBolt className="mfm-blink-pill" /> BLINKING: READY FOR NEXT M/C
                                </span>
                                <Badge bg="warning" text="dark">{toNum(kpis.BlinkingMachinesCount ?? kpis.blinkingMachinesCount)} machines</Badge>
                            </div>
                            <div className="fs-3 fw-bold mt-1">{toNum(kpis.ReadyToMoveCount ?? kpis.readyToMoveCount)} <span className="fs-6 fw-normal text-muted">cards waiting pickup</span></div>
                            <div className="d-flex gap-2 mt-1" style={{ fontSize: "0.72rem" }}>
                                <span className="text-danger fw-bold">Critical (&gt;=2h): {toNum(kpis.CriticalReadyCount ?? kpis.criticalReadyCount)}</span>
                                <span className="text-warning fw-bold">High: {toNum(kpis.HighReadyCount ?? kpis.highReadyCount)}</span>
                                <span className="text-success fw-bold">Fresh: {toNum(kpis.FreshReadyCount ?? kpis.freshReadyCount)}</span>
                            </div>
                        </Card.Body>
                    </Card>
                </Col>

                <Col xl={2} md={6} sm={6}>
                    <Card
                        className="border-0 shadow-sm h-100"
                        style={{ borderLeft: "4px solid #0ea5e9", cursor: "pointer" }}
                        onClick={() => setStateFilter((prev) => (prev === "RUNNING" ? "ACTIVE_OR_READY" : "RUNNING"))}
                    >
                        <Card.Body className="py-3">
                            <div className="small fw-semibold text-info"><FaPlayCircle className="me-1" />Running Now</div>
                            <div className="fs-3 fw-bold mt-1">{toNum(kpis.RunningCount ?? kpis.runningCount)}</div>
                            <div className="small text-muted">Active scans</div>
                        </Card.Body>
                    </Card>
                </Col>

                <Col xl={2} md={4} sm={6}>
                    <Card
                        className="border-0 shadow-sm h-100"
                        style={{ borderLeft: "4px solid #f97316", cursor: "pointer" }}
                        onClick={() => setStateFilter((prev) => (prev === "PAUSED" ? "ACTIVE_OR_READY" : "PAUSED"))}
                    >
                        <Card.Body className="py-3">
                            <div className="small fw-semibold" style={{ color: "#f97316" }}><FaPauseCircle className="me-1" />Paused / Hold</div>
                            <div className="fs-3 fw-bold mt-1">{toNum(kpis.PausedCount ?? kpis.pausedCount)}</div>
                            <div className="small text-muted">Temporarily held</div>
                        </Card.Body>
                    </Card>
                </Col>

                <Col xl={2} md={4} sm={6}>
                    <Card
                        className="border-0 shadow-sm h-100"
                        style={{ borderLeft: "4px solid #64748b", cursor: "pointer" }}
                        onClick={() => setStateFilter((prev) => (prev === "QUEUED" ? "ACTIVE_OR_READY" : "QUEUED"))}
                    >
                        <Card.Body className="py-3">
                            <div className="small fw-semibold text-muted"><FaClock className="me-1" />Queued Start</div>
                            <div className="fs-3 fw-bold mt-1">{toNum(kpis.QueuedCount ?? kpis.queuedCount)}</div>
                            <div className="small text-muted">Pending 1st machine</div>
                        </Card.Body>
                    </Card>
                </Col>

                <Col xl={3} md={4} sm={6}>
                    <Card
                        className="border-0 shadow-sm h-100"
                        style={{ borderLeft: "4px solid #16a34a", cursor: "pointer" }}
                        onClick={() => setStateFilter((prev) => (prev === "COMPLETED" ? "ACTIVE_OR_READY" : "COMPLETED"))}
                    >
                        <Card.Body className="py-3">
                            <div className="small fw-semibold text-success"><FaCheckCircle className="me-1" />All Machines Done</div>
                            <div className="fs-3 fw-bold mt-1">{toNum(kpis.CompletedCount ?? kpis.completedCount)}</div>
                            <div className="small text-muted">Ready for Component Store</div>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            {/* Navigation View Switcher */}
            <Nav variant="pills" activeKey={activeTab} onSelect={(k) => setActiveTab(k || "dispatch")} className="mb-3 bg-white p-2 rounded shadow-sm gap-2">
                <Nav.Item>
                    <Nav.Link eventKey="dispatch" className="py-1 px-3 small fw-semibold">
                        <FaBolt className="me-1" /> Live Blinking Handoff Board ({readyCards.length} Ready)
                    </Nav.Link>
                </Nav.Item>
                <Nav.Item>
                    <Nav.Link eventKey="graph" className="py-1 px-3 small fw-semibold">
                        <FaProjectDiagram className="me-1" /> Interactive Factory Flow Graph ({transitionEdges.length} Live Links)
                    </Nav.Link>
                </Nav.Item>
                <Nav.Item>
                    <Nav.Link eventKey="bays" className="py-1 px-3 small fw-semibold">
                        <FaIndustry className="me-1" /> Machine Bay Queue ({machineLanes.length})
                    </Nav.Link>
                </Nav.Item>
                <Nav.Item>
                    <Nav.Link eventKey="charts" className="py-1 px-3 small fw-semibold">
                        <FaChartBar className="me-1" /> Graphical Load &amp; Classification
                    </Nav.Link>
                </Nav.Item>
            </Nav>

            {loading ? (
                <div className="text-center py-5">
                    <Spinner animation="border" variant="warning" />
                    <div className="mt-2 small text-muted">Scanning machine operations &amp; next-machine handoffs...</div>
                </div>
            ) : (
                <>
                    {/* =========================================================
                        TAB 1: LIVE BLINKING DISPATCH BOARD & CLASSIFIED TABLE
                        ========================================================= */}
                    {activeTab === "dispatch" && (
                        <>
                            <Card className="border-0 shadow-sm mb-3">
                                <Card.Header className="py-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
                                    <div className="fw-bold small d-flex align-items-center gap-2">
                                        <FaBolt className="text-warning mfm-blink-pill" />
                                        BLINKING READY-TO-MOVE MATERIAL ({readyCards.length}) — Ek Machine Khatam, Dusri Machine Ke Liye Ready
                                    </div>
                                    <div className="d-flex gap-1 flex-wrap">
                                        {["ALL", "CRITICAL", "HIGH", "FRESH"].map((lvl) => (
                                            <Button
                                                key={lvl}
                                                size="sm"
                                                variant={priorityFilter === lvl ? "warning" : "outline-secondary"}
                                                onClick={() => setPriorityFilter(lvl)}
                                                style={{ fontSize: "0.72rem", padding: "2px 8px" }}
                                            >
                                                {lvl === "ALL" ? "All Urgency" : lvl}
                                            </Button>
                                        ))}
                                    </div>
                                </Card.Header>
                                <Card.Body>
                                    {readyCards.length === 0 ? (
                                        <div className="text-center py-4 text-muted small">
                                            Abhi koi job card beech mein waiting nahi hai (ya filter change karein).
                                        </div>
                                    ) : (
                                        <Row className="g-3">
                                            <AnimatePresence>
                                                {readyCards.slice(0, 60).map((c) => {
                                                    const pMeta = PRIORITY_META[c.PriorityLevel] || PRIORITY_META.FRESH;
                                                    return (
                                                        <Col xl={4} lg={6} md={6} key={c.JobCardId}>
                                                            <motion.div
                                                                initial={{ opacity: 0, y: 8 }}
                                                                animate={{ opacity: 1, y: 0 }}
                                                                exit={{ opacity: 0 }}
                                                                transition={{ duration: 0.2 }}
                                                            >
                                                                <Card
                                                                    className={`h-100 shadow-sm ${pMeta.cls}`}
                                                                    style={{ cursor: "pointer" }}
                                                                    onClick={() => openRouteModal(c)}
                                                                >
                                                                    <Card.Body className="p-3">
                                                                        <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                                                                            <div>
                                                                                <div className="d-flex align-items-center gap-2">
                                                                                    <span className="fw-bold fs-6 text-primary">{c.JobCardNo}</span>
                                                                                    <Badge bg="dark">{c.CategoryCode}</Badge>
                                                                                    <Badge bg="secondary">{c.ContainerNumber}</Badge>
                                                                                </div>
                                                                                <div className="small fw-semibold mt-1">{c.ComponentName} <span className="text-muted">({toNum(c.ComponentQty)} pcs)</span></div>
                                                                                <div className="small text-muted text-truncate" style={{ maxWidth: 260 }} title={c.ItemName}>
                                                                                    {c.ItemCode} &mdash; {c.ItemName}
                                                                                </div>
                                                                            </div>
                                                                            <div className="text-end">
                                                                                <span className="badge bg-warning text-dark mfm-blink-pill" style={{ fontSize: "0.7rem" }}>
                                                                                    <FaClock className="me-1" />{formatMins(c.WaitingMinutes)} wait
                                                                                </span>
                                                                                <div className="small text-muted mt-1" style={{ fontSize: "0.7rem" }}>
                                                                                    {c.CompletedOps}/{c.TotalOps} steps ({toNum(c.ProgressPct)}%)
                                                                                </div>
                                                                            </div>
                                                                        </div>

                                                                        {/* Visual Machine -> Blinking Next Machine Handoff Box */}
                                                                        <div
                                                                            className="p-2 rounded d-flex align-items-center justify-content-between gap-2"
                                                                            style={{
                                                                                background: isDark ? "rgba(245, 158, 11, 0.12)" : "#fffbeb",
                                                                                border: `1px dashed ${pMeta.color}`
                                                                            }}
                                                                        >
                                                                            <div style={{ minWidth: 0, flex: 1 }}>
                                                                                <div className="text-success fw-bold" style={{ fontSize: "0.68rem" }}>FINISHED ON</div>
                                                                                <div className="fw-semibold small text-truncate">{c.FromMachineName}</div>
                                                                                <div className="text-muted" style={{ fontSize: "0.66rem" }}>{formatDateTime(c.FromCompletedAt)}</div>
                                                                            </div>

                                                                            <div className="px-1 text-warning mfm-blink-pill">
                                                                                <FaArrowRight size={18} />
                                                                            </div>

                                                                            <div className="text-end" style={{ minWidth: 0, flex: 1 }}>
                                                                                <div className="fw-bold text-warning mfm-blink-pill" style={{ fontSize: "0.68rem" }}>
                                                                                    READY FOR NEXT M/C
                                                                                </div>
                                                                                <div className="fw-bold small text-truncate">{c.NextMachineName}</div>
                                                                                <div>
                                                                                    {c.NextMachineIsBusy ? (
                                                                                        <span className="badge bg-danger" style={{ fontSize: "0.65rem" }}>Busy ({c.NextMachineBusyByJobCard})</span>
                                                                                    ) : (
                                                                                        <span className="badge bg-success" style={{ fontSize: "0.65rem" }}>Free Now &mdash; Move!</span>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    </Card.Body>
                                                                </Card>
                                                            </motion.div>
                                                        </Col>
                                                    );
                                                })}
                                            </AnimatePresence>
                                        </Row>
                                    )}
                                </Card.Body>
                            </Card>

                            {/* Classified Table for Running / Paused / Queued / Completed Cards */}
                            <Card className="border-0 shadow-sm">
                                <Card.Header className="py-2 d-flex justify-content-between align-items-center">
                                    <span className="fw-bold small"><FaListUl className="me-1" /> Classified Active / Queued / Completed Cards ({otherCards.length})</span>
                                    <span className="small text-muted">Click any row for step-by-step Machine Route Modal</span>
                                </Card.Header>
                                <Card.Body className="p-0">
                                    {otherCards.length === 0 ? (
                                        <div className="text-center py-4 text-muted small">No cards in other states for this filter.</div>
                                    ) : (
                                        <div className="table-responsive">
                                            <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem" }}>
                                                <thead className="table-light">
                                                    <tr>
                                                        <th>Classification</th>
                                                        <th>Job Card #</th>
                                                        <th>Container / Item</th>
                                                        <th>Component &amp; Qty</th>
                                                        <th>Current / Last Machine</th>
                                                        <th>Next Machine</th>
                                                        <th style={{ minWidth: 130 }}>Route Progress</th>
                                                        <th className="text-center">Inspect</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {otherCards.slice(0, 120).map((c) => {
                                                        const sMeta = STATUS_META[c.FlowStatus] || STATUS_META.QUEUED;
                                                        return (
                                                            <tr key={c.JobCardId} onClick={() => openRouteModal(c)} style={{ cursor: "pointer" }}>
                                                                <td>
                                                                    <span className="badge" style={{ backgroundColor: sMeta.softBg, color: sMeta.text, border: `1px solid ${sMeta.color}40` }}>
                                                                        {sMeta.label}
                                                                    </span>
                                                                </td>
                                                                <td>
                                                                    <span className="fw-bold text-primary">{c.JobCardNo}</span>{" "}
                                                                    <Badge bg="dark" style={{ fontSize: "0.66rem" }}>{c.CategoryCode}</Badge>
                                                                </td>
                                                                <td>
                                                                    <div className="fw-semibold">{c.ContainerNumber} &bull; {c.ItemCode}</div>
                                                                    <div className="small text-muted text-truncate" style={{ maxWidth: 200 }}>{c.ItemName}</div>
                                                                </td>
                                                                <td>
                                                                    <div>{c.ComponentName}</div>
                                                                    <div className="small text-muted">{toNum(c.ComponentQty)} pcs</div>
                                                                </td>
                                                                <td className="small">
                                                                    {c.CurrentMachineName ? (
                                                                        <span className="fw-semibold text-info">
                                                                            {c.CurrentMachineName} ({formatMins(c.RunningElapsedMins)})
                                                                        </span>
                                                                    ) : c.FromMachineName ? (
                                                                        <span>{c.FromMachineName}</span>
                                                                    ) : (
                                                                        <span className="text-muted">Not started</span>
                                                                    )}
                                                                </td>
                                                                <td className="small fw-semibold">
                                                                    {c.NextMachineName || <span className="text-success">Completed</span>}
                                                                </td>
                                                                <td>
                                                                    <div className="small fw-semibold mb-1">{c.CompletedOps}/{c.TotalOps} ({toNum(c.ProgressPct)}%)</div>
                                                                    <ProgressBar now={toNum(c.ProgressPct)} variant={c.FlowStatus === "COMPLETED" ? "success" : "info"} style={{ height: 6 }} />
                                                                </td>
                                                                <td className="text-center">
                                                                    <Button size="sm" variant="outline-primary" style={{ fontSize: "0.72rem" }}>
                                                                        <FaRoute className="me-1" /> Route
                                                                    </Button>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </Table>
                                        </div>
                                    )}
                                </Card.Body>
                            </Card>
                        </>
                    )}

                    {/* =========================================================
                        TAB 2: INTERACTIVE REACTFLOW MACHINE-TO-MACHINE GRAPH
                        ========================================================= */}
                    {activeTab === "graph" && (
                        <Card className="border-0 shadow-sm">
                            <Card.Header className="py-2 d-flex justify-content-between align-items-center flex-wrap gap-2">
                                <span className="fw-bold small">
                                    Live Machine Network — Blinking Nodes &amp; Animated Orange/Red Edges Show Ready Material Movement
                                </span>
                                <span className="small text-muted">Click any machine node to filter its Ready Queue</span>
                            </Card.Header>
                            <Card.Body className="p-0" style={{ height: 620 }}>
                                {flowGraph.nodes.length === 0 ? (
                                    <div className="text-center py-5 text-muted">No active machine nodes or transitions for current filter.</div>
                                ) : (
                                    <ReactFlow
                                        nodes={flowGraph.nodes}
                                        edges={flowGraph.edges}
                                        nodeTypes={nodeTypes}
                                        fitView
                                        fitViewOptions={{ padding: 0.25 }}
                                        attributionPosition="bottom-right"
                                    >
                                        <Background color={isDark ? "#2d2d46" : "#cbd5e1"} gap={20} />
                                        <Controls />
                                        <MiniMap
                                            nodeColor={(n) => (toNum(n?.data?.lane?.IncomingReadyCount) > 0 ? "#f59e0b" : "#0ea5e9")}
                                            style={{ background: isDark ? "#1a1a2c" : "#ffffff" }}
                                        />
                                    </ReactFlow>
                                )}
                            </Card.Body>
                        </Card>
                    )}

                    {/* =========================================================
                        TAB 3: MACHINE-WISE CLASSIFIED BAY QUEUE
                        ========================================================= */}
                    {activeTab === "bays" && (
                        <Row className="g-3">
                            {machineLanes.map((lane) => {
                                const incoming = toNum(lane.IncomingReadyCount);
                                const outgoing = toNum(lane.OutgoingReadyCount);
                                const running = toNum(lane.RunningCount);
                                const paused = toNum(lane.PausedCount);
                                const queuedStart = toNum(lane.QueuedStartCount);
                                const incomingList = jobCards.filter(
                                    (c) => c.FlowStatus === "READY_TO_MOVE" && String(c.NextMachineId) === String(lane.MachineId)
                                );
                                const outgoingList = jobCards.filter(
                                    (c) => c.FlowStatus === "READY_TO_MOVE" && String(c.FromMachineId) === String(lane.MachineId)
                                );
                                const runningList = jobCards.filter(
                                    (c) => (c.FlowStatus === "RUNNING" || c.FlowStatus === "PAUSED") && String(c.CurrentMachineId) === String(lane.MachineId)
                                );
                                const pickupCounts = incomingList.reduce((acc, jc) => {
                                    const src = jc.FromMachineName || "Prev M/C";
                                    acc[src] = (acc[src] || 0) + 1;
                                    return acc;
                                }, {});
                                const pickupEntries = Object.entries(pickupCounts).sort((a, b) => b[1] - a[1]);
                                const activePickupSrc = bayPickupFilter[lane.MachineId] || "";
                                const visibleIncoming = activePickupSrc
                                    ? incomingList.filter((jc) => (jc.FromMachineName || "Prev M/C") === activePickupSrc)
                                    : incomingList;
                                const destCounts = outgoingList.reduce((acc, jc) => {
                                    const dst = jc.NextMachineName || "Next M/C";
                                    acc[dst] = (acc[dst] || 0) + 1;
                                    return acc;
                                }, {});
                                const destEntries = Object.entries(destCounts).sort((a, b) => b[1] - a[1]);

                                return (
                                    <Col xl={4} lg={6} md={6} key={lane.MachineId}>
                                        <Card className={`h-100 shadow-sm ${incoming > 0 ? "mfm-blink-high" : outgoing > 0 ? "mfm-blink-fresh" : "border-0"}`}>
                                            <Card.Header className="py-2 d-flex justify-content-between align-items-start gap-2">
                                                <div style={{ minWidth: 0 }}>
                                                    <div className="fw-bold mfm-title" style={{ fontSize: "0.9rem" }}>{lane.MachineName}</div>
                                                    <div className="text-muted" style={{ fontSize: "0.7rem" }}>
                                                        {lane.MachineType} &bull; Done Today: {lane.CompletedTodayCount}
                                                        {queuedStart > 0 ? ` • Queued Start: ${queuedStart}` : ""}
                                                    </div>
                                                </div>
                                                <div className="d-flex flex-wrap justify-content-end gap-1">
                                                    {incoming > 0 && (
                                                        <Badge bg="warning" text="dark" className="mfm-blink-pill">
                                                            {incoming} Ready In
                                                        </Badge>
                                                    )}
                                                    {outgoing > 0 && (
                                                        <Badge bg="success" className="mfm-blink-pill">
                                                            {outgoing} Lying Here
                                                        </Badge>
                                                    )}
                                                    {running > 0 && <Badge bg="info">{running} Run</Badge>}
                                                    {paused > 0 && <Badge bg="secondary">{paused} Pause</Badge>}
                                                </div>
                                            </Card.Header>
                                            <Card.Body className="p-2" style={{ fontSize: "0.78rem" }}>
                                                <div className="mb-2">
                                                    <div className="fw-bold text-warning mb-1 d-flex justify-content-between align-items-center" style={{ fontSize: "0.7rem" }}>
                                                        <span><FaBolt className="me-1" />READY AT INPUT ({incoming || incomingList.length})</span>
                                                        {activePickupSrc && (
                                                            <span
                                                                className="text-primary"
                                                                style={{ cursor: "pointer", textDecoration: "underline" }}
                                                                onClick={() => setBayPickupFilter((p) => ({ ...p, [lane.MachineId]: "" }))}
                                                            >
                                                                Show All ({incomingList.length})
                                                            </span>
                                                        )}
                                                    </div>

                                                    {pickupEntries.length > 0 && (
                                                        <div className="d-flex flex-wrap gap-1 mb-1">
                                                            {pickupEntries.map(([srcName, cnt]) => {
                                                                const selected = activePickupSrc === srcName;
                                                                return (
                                                                    <Badge
                                                                        key={srcName}
                                                                        bg={selected ? "primary" : "light"}
                                                                        text={selected ? "light" : "dark"}
                                                                        className="border"
                                                                        style={{ cursor: "pointer", fontSize: "0.66rem", fontWeight: 600 }}
                                                                        onClick={() => setBayPickupFilter((p) => ({ ...p, [lane.MachineId]: selected ? "" : srcName }))}
                                                                        title={`Click to filter items lying at ${srcName}`}
                                                                    >
                                                                        <FaMapMarkerAlt className="me-1 text-danger" />
                                                                        {srcName} ({cnt})
                                                                    </Badge>
                                                                );
                                                            })}
                                                        </div>
                                                    )}

                                                    {visibleIncoming.length === 0 ? (
                                                        <div className="text-muted small">None waiting</div>
                                                    ) : (
                                                        <div className="d-flex flex-column gap-1" style={{ maxHeight: 220, overflowY: "auto" }}>
                                                            {visibleIncoming.map((jc) => (
                                                                <div
                                                                    key={`in-${jc.JobCardId}`}
                                                                    onClick={() => openRouteModal(jc)}
                                                                    className="px-2 py-1 rounded"
                                                                    style={{
                                                                        cursor: "pointer",
                                                                        background: isDark ? "rgba(245, 158, 11, 0.16)" : "#fef3c7",
                                                                        border: "1px solid rgba(245, 158, 11, 0.45)",
                                                                        fontSize: "0.72rem"
                                                                    }}
                                                                    title={`Click for full route • Lying on ${jc.FromMachineName || "-"} (${formatMins(jc.WaitingMinutes)} ago)`}
                                                                >
                                                                    <div className="d-flex justify-content-between align-items-center gap-2">
                                                                        <div style={{ minWidth: 0 }} className="text-truncate">
                                                                            <strong className="text-primary">{jc.JobCardNo}</strong>{" "}
                                                                            <span className="text-muted">({jc.ContainerNumber})</span>{" "}
                                                                            <span className="text-muted">&bull; {jc.ComponentName} ({toNum(jc.ComponentQty)})</span>
                                                                        </div>
                                                                        <Badge bg="warning" text="dark" style={{ fontSize: "0.64rem", flexShrink: 0 }}>
                                                                            {formatMins(jc.WaitingMinutes)}
                                                                        </Badge>
                                                                    </div>
                                                                    <div className="d-flex align-items-center justify-content-between mt-1" style={{ fontSize: "0.68rem" }}>
                                                                        <span className="fw-bold text-danger">
                                                                            <FaMapMarkerAlt className="me-1" />Abhi Hai: {jc.FromMachineName || "Prev M/C"}
                                                                        </span>
                                                                        <span className="text-muted">&rarr; {lane.MachineName}</span>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="pt-2 mb-2 border-top">
                                                    <div className="fw-bold text-success mb-1" style={{ fontSize: "0.7rem" }}>
                                                        <FaArrowRight className="me-1" />LYING AT THIS MACHINE &mdash; MOVE TO NEXT ({outgoing || outgoingList.length}):
                                                    </div>
                                                    {destEntries.length > 0 && (
                                                        <div className="d-flex flex-wrap gap-1 mb-1">
                                                            {destEntries.map(([dstName, cnt]) => (
                                                                <Badge key={dstName} bg="success" style={{ fontSize: "0.65rem" }}>
                                                                    &rarr; {dstName} ({cnt})
                                                                </Badge>
                                                            ))}
                                                        </div>
                                                    )}
                                                    {outgoingList.length === 0 ? (
                                                        <div className="text-muted small">No finished stock waiting pickup here</div>
                                                    ) : (
                                                        <div className="d-flex flex-column gap-1" style={{ maxHeight: 200, overflowY: "auto" }}>
                                                            {outgoingList.map((jc) => (
                                                                <div
                                                                    key={`out-${jc.JobCardId}`}
                                                                    onClick={() => openRouteModal(jc)}
                                                                    className="px-2 py-1 rounded"
                                                                    style={{
                                                                        cursor: "pointer",
                                                                        background: isDark ? "rgba(16, 185, 129, 0.16)" : "#dcfce7",
                                                                        border: "1px solid rgba(16, 185, 129, 0.45)",
                                                                        fontSize: "0.72rem"
                                                                    }}
                                                                    title={`Lying on ${lane.MachineName} • Move to ${jc.NextMachineName || "-"}`}
                                                                >
                                                                    <div className="d-flex justify-content-between align-items-center gap-2">
                                                                        <div style={{ minWidth: 0 }} className="text-truncate">
                                                                            <strong className="text-primary">{jc.JobCardNo}</strong>{" "}
                                                                            <span className="text-muted">({jc.ContainerNumber})</span>{" "}
                                                                            <span className="text-muted">&bull; {jc.ComponentName} ({toNum(jc.ComponentQty)})</span>
                                                                        </div>
                                                                        <Badge bg="success" style={{ fontSize: "0.64rem", flexShrink: 0 }}>
                                                                            {formatMins(jc.WaitingMinutes)}
                                                                        </Badge>
                                                                    </div>
                                                                    <div className="d-flex align-items-center justify-content-between mt-1" style={{ fontSize: "0.68rem" }}>
                                                                        <span className="fw-bold text-success">
                                                                            <FaMapMarkerAlt className="me-1" />Yahan Hai: {lane.MachineName}
                                                                        </span>
                                                                        <span className="fw-semibold">&rarr; Next: {jc.NextMachineName || "-"}</span>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="pt-2 border-top">
                                                    <div className="fw-bold text-info mb-1" style={{ fontSize: "0.7rem" }}>
                                                        <FaPlayCircle className="me-1" />CURRENTLY ON MACHINE ({runningList.length}):
                                                    </div>
                                                    {runningList.length === 0 ? (
                                                        <div className="text-muted small">Machine Idle / Free</div>
                                                    ) : (
                                                        <div className="d-flex flex-column gap-1">
                                                            {runningList.map((jc) => (
                                                                <div
                                                                    key={`run-${jc.JobCardId}`}
                                                                    onClick={() => openRouteModal(jc)}
                                                                    className="px-2 py-1 rounded d-flex justify-content-between align-items-center gap-2"
                                                                    style={{
                                                                        cursor: "pointer",
                                                                        background: isDark ? "rgba(14, 165, 233, 0.16)" : "#e0f2fe",
                                                                        border: "1px solid rgba(14, 165, 233, 0.4)",
                                                                        fontSize: "0.72rem"
                                                                    }}
                                                                >
                                                                    <div style={{ minWidth: 0 }} className="text-truncate">
                                                                        <strong>{jc.JobCardNo}</strong> ({jc.ContainerNumber}) &bull;{" "}
                                                                        <span className="text-info fw-semibold">On: {lane.MachineName}</span> &rarr;{" "}
                                                                        <span className="text-muted">Next: {jc.NextMachineName || "Last Step"}</span>
                                                                    </div>
                                                                    <Badge bg={jc.FlowStatus === "PAUSED" ? "secondary" : "info"} style={{ fontSize: "0.65rem", flexShrink: 0 }}>
                                                                        {jc.FlowStatus === "PAUSED" ? "Paused" : formatMins(jc.RunningElapsedMins)}
                                                                    </Badge>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                );
                            })}
                        </Row>
                    )}

                    {/* =========================================================
                        TAB 4: GRAPHICAL APEXCHARTS ANALYTICS
                        ========================================================= */}
                    {activeTab === "charts" && (
                        <Row className="g-3">
                            <Col lg={8}>
                                <Card className="border-0 shadow-sm h-100">
                                    <Card.Header className="py-2 fw-bold small">
                                        Machine-Wise Load vs. Blinking Ready Queue
                                    </Card.Header>
                                    <Card.Body className="p-2">
                                        <ReactApexChart
                                            options={machineLoadChart.options}
                                            series={machineLoadChart.series}
                                            type="bar"
                                            height={320}
                                        />
                                    </Card.Body>
                                </Card>
                            </Col>
                            <Col lg={4}>
                                <Card className="border-0 shadow-sm h-100">
                                    <Card.Header className="py-2 fw-bold small">
                                        Classified Job Card Lifecycle Split
                                    </Card.Header>
                                    <Card.Body className="p-2 d-flex align-items-center justify-content-center">
                                        <ReactApexChart
                                            options={classificationDonut.options}
                                            series={classificationDonut.series}
                                            type="donut"
                                            height={300}
                                        />
                                    </Card.Body>
                                </Card>
                            </Col>
                        </Row>
                    )}
                </>
            )}

            {/* =================================================================
                MODAL LEVEL 2: JOB CARD MACHINE ROUTE (STEP-BY-STEP WITH BLINK)
                ================================================================= */}
            <Modal
                show={routeModalOpen}
                onHide={() => setRouteModalOpen(false)}
                size="xl"
                dialogClassName="mfm-wide-modal"
                contentClassName={isDark ? "mfm-dark-modal" : ""}
                centered
                scrollable
            >
                <Modal.Header closeButton className="bg-dark text-white py-2 px-3">
                    <div>
                        <div className="small text-warning fw-semibold">
                            Machine Sequencing &amp; Handoff Route
                        </div>
                        <h5 className="mb-0 fw-bold text-white">
                            {routeHeader?.JobCardNo || "Job Card"}{" "}
                            {routeHeader && (
                                <Badge bg="info" text="dark" className="ms-2">
                                    {routeHeader.ContainerNumber} &bull; {routeHeader.CategoryCode}
                                </Badge>
                            )}
                        </h5>
                    </div>
                </Modal.Header>
                <Modal.Body>
                    {routeLoading ? (
                        <div className="text-center py-5"><Spinner animation="border" variant="warning" /></div>
                    ) : (
                        <>
                            {routeHeader && (
                                <Row className="g-2 mb-3">
                                    <Col md={4}>
                                        <Card className="border-0 shadow-sm h-100">
                                            <Card.Body className="py-2 px-3 small">
                                                <div className="text-muted">Item &amp; Component</div>
                                                <div className="fw-bold">{routeHeader.ItemCode} &mdash; {routeHeader.ItemName}</div>
                                                <div className="text-primary fw-semibold">{routeHeader.ComponentName} ({toNum(routeHeader.ComponentQty)} pcs)</div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col md={4}>
                                        <Card className="border-0 shadow-sm h-100">
                                            <Card.Body className="py-2 px-3 small">
                                                <div className="text-muted">Last Finished Machine</div>
                                                <div className="fw-bold">{formatDateTime(routeHeader.LastCompletedAt)}</div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col md={4}>
                                        <Card className="border-0 shadow-sm h-100">
                                            <Card.Body className="py-2 px-3 small">
                                                <div className="text-muted">Waiting Since Last Stop</div>
                                                <div className="fw-bold text-warning fs-6">{formatMins(routeHeader.WaitingMinutes)}</div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                </Row>
                            )}

                            <Row className="g-2">
                                {routeOps.map((op) => {
                                    const isReadyNext = op.StepState === "READY_NEXT";
                                    const isRunning = op.StepState === "RUNNING";
                                    const isDone = op.StepState === "DONE";
                                    const isBypassed = op.StepState === "BYPASSED";
                                    const isPaused = op.StepState === "PAUSED";
                                    return (
                                        <Col xl={3} lg={4} md={6} key={op.JCMLId}>
                                            <Card
                                                className={`h-100 shadow-sm ${isReadyNext ? "mfm-blink-high" : ""}`}
                                                style={{
                                                    borderTop: `4px solid ${
                                                        isReadyNext ? "#f59e0b"
                                                            : isRunning ? "#0ea5e9"
                                                                : isDone ? "#16a34a"
                                                                    : isPaused ? "#f97316"
                                                                        : isBypassed ? "#94a3b8" : "#475569"
                                                    }`
                                                }}
                                            >
                                                <Card.Body className="p-2">
                                                    <div className="d-flex justify-content-between align-items-start gap-1 mb-1">
                                                        <div className="fw-bold small">
                                                            <span className="badge bg-dark me-1">#{op.Series}</span>
                                                            {op.MachineName}
                                                        </div>
                                                        {isReadyNext && (
                                                            <Badge bg="warning" text="dark" className="mfm-blink-pill">
                                                                <FaBolt className="me-1" />READY NEXT
                                                            </Badge>
                                                        )}
                                                        {isRunning && <Badge bg="info"><FaPlayCircle className="me-1" />RUNNING</Badge>}
                                                        {isDone && <Badge bg="success"><FaCheckCircle className="me-1" />DONE</Badge>}
                                                        {isPaused && <Badge bg="warning" text="dark"><FaPauseCircle className="me-1" />PAUSED</Badge>}
                                                        {isBypassed && <Badge bg="secondary"><FaForward className="me-1" />BYPASSED</Badge>}
                                                        {op.StepState === "PENDING" && <Badge bg="light" text="dark">PENDING</Badge>}
                                                    </div>

                                                    <div className="small text-muted" style={{ fontSize: "0.74rem" }}>
                                                        <div>Start: {formatDateTime(op.StartTime)}</div>
                                                        <div>End: {formatDateTime(op.EndTime)}</div>
                                                        {toNum(op.ElapsedMinutes) > 0 && (
                                                            <div className="fw-semibold text-primary">Duration: {formatMins(op.ElapsedMinutes)}</div>
                                                        )}
                                                        {op.UserName && <div>Operator: {op.UserName}</div>}
                                                        {isBypassed && op.BypassReason && <div className="text-warning">Reason: {op.BypassReason}</div>}
                                                        {isPaused && op.CurrentPauseReason && <div className="text-warning">Paused: {op.CurrentPauseReason}</div>}
                                                        {isReadyNext && (
                                                            <div className="mt-1 fw-bold">
                                                                {op.EngagedByJobCardNo ? (
                                                                    <span className="text-danger">M/C Busy by {op.EngagedByJobCardNo}</span>
                                                                ) : (
                                                                    <span className="text-success">M/C Free &mdash; Scan &amp; Start Now!</span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </Card.Body>
                                            </Card>
                                        </Col>
                                    );
                                })}
                            </Row>
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer className="py-2">
                    <Button variant="secondary" size="sm" onClick={() => setRouteModalOpen(false)}>Close</Button>
                </Modal.Footer>
            </Modal>
        </div>
    );
};

export default MachineFlowMonitor;
