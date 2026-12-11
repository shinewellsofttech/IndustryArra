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
    FaMapMarkerAlt,
    FaEdit
} from "react-icons/fa";
import { API_WEB_URLS } from "../../constants/constAPI";
import { ThemeContext } from "../../context/ThemeContext";
import usePagePermissions from "../../helpers/usePagePermissions";
import JobCardLineEditorModal from "../NewReportingSystem/JobCardLineEditorModal";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";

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
        // Ignore browser audio policy blocks
    }
};

const STATUS_META = {
    READY_TO_MOVE: { label: "Ready Pickup", color: "#f59e0b", softBg: "#fef3c7", text: "#b45309" },
    RUNNING: { label: "Running", color: "#0ea5e9", softBg: "#e0f2fe", text: "#0369a1" },
    PAUSED: { label: "Paused", color: "#f97316", softBg: "#ffedd5", text: "#c2410c" },
    QUEUED: { label: "Queued", color: "#64748b", softBg: "#f1f5f9", text: "#475569" },
    COMPLETED: { label: "Done", color: "#16a34a", softBg: "#dcfce7", text: "#15803d" }
};

const PRIORITY_META = {
    CRITICAL: { label: "CRITICAL (>=2h)", short: "Critical", color: "#dc2626", bg: "#fee2e2", rowCls: "mfm-row-critical" },
    HIGH: { label: "WAIT (30m–2h)", short: "Wait 30m+", color: "#d97706", bg: "#fef3c7", rowCls: "mfm-row-high" },
    FRESH: { label: "FRESH (<30m)", short: "Fresh", color: "#16a34a", bg: "#dcfce7", rowCls: "mfm-row-fresh" },
    NORMAL: { label: "NORMAL", short: "Normal", color: "#64748b", bg: "#f1f5f9", rowCls: "" }
};

const PRIORITY_RANK = { CRITICAL: 3, HIGH: 2, FRESH: 1, NORMAL: 0 };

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
   Custom ReactFlow Machine Node (Sharp Industrial Styling + Ready Blink Dot)
   ============================================================================ */
const MachineFlowNode = memo(({ data }) => {
    useTranslation(); // subscribe: re-render on EN/HI toggle
    const { lane, isDark, onSelectMachine } = data;
    const incoming = toNum(lane.IncomingReadyCount);
    const running = toNum(lane.RunningCount);
    const paused = toNum(lane.PausedCount);
    const doneToday = toNum(lane.CompletedTodayCount);
    const isBlinking = incoming > 0;

    return (
        <div
            onClick={() => onSelectMachine && onSelectMachine(lane)}
            className={isBlinking ? "mfm-blink-node" : ""}
            style={{
                width: 225,
                borderRadius: 4,
                padding: "8px 10px",
                cursor: "pointer",
                backgroundColor: isDark ? "#1e1e32" : "#ffffff",
                color: isDark ? "#f8fafc" : "#0f172a",
                border: isBlinking
                    ? "2px solid #f59e0b"
                    : running > 0
                        ? "2px solid #0ea5e9"
                        : `1px solid ${isDark ? "#353552" : "#cbd5e1"}`,
                boxShadow: isBlinking
                    ? "0 0 14px rgba(245, 158, 11, 0.35)"
                    : "0 2px 8px rgba(15, 23, 42, 0.12)"
            }}
        >
            <Handle type="target" position={Position.Left} style={{ background: isBlinking ? "#f59e0b" : "#94a3b8", width: 8, height: 8 }} />

            <div className="d-flex justify-content-between align-items-start gap-1 mb-1">
                <div style={{ minWidth: 0 }}>
                    <div className="fw-bold text-truncate" style={{ fontSize: "0.82rem" }}>{lane.MachineName}</div>
                    <div style={{ fontSize: "0.66rem", opacity: 0.72 }}>{lane.MachineType} &bull; #{lane.MachineId}</div>
                </div>
                {isBlinking && (
                    <span className="badge bg-warning text-dark mfm-blink-pill" style={{ fontSize: "0.65rem", fontWeight: 700, borderRadius: 2 }}>
                        {incoming}{tr(" READY\n                    ")}</span>
                )}
            </div>

            <div className="d-flex justify-content-between text-center mt-2 pt-1" style={{ borderTop: `1px dashed ${isDark ? "#33334e" : "#e2e8f0"}`, fontSize: "0.72rem" }}>
                <div>
                    <div className="fw-bold text-info">{running}</div>
                    <div style={{ fontSize: "0.62rem", opacity: 0.75 }}>{tr("Run")}</div>
                </div>
                <div>
                    <div className="fw-bold text-warning">{incoming}</div>
                    <div style={{ fontSize: "0.62rem", opacity: 0.75 }}>{tr("In")}</div>
                </div>
                <div>
                    <div className="fw-bold" style={{ color: "#f97316" }}>{paused}</div>
                    <div style={{ fontSize: "0.62rem", opacity: 0.75 }}>{tr("Hold")}</div>
                </div>
                <div>
                    <div className="fw-bold text-success">{doneToday}</div>
                    <div style={{ fontSize: "0.62rem", opacity: 0.75 }}>{tr("Done")}</div>
                </div>
            </div>

            <Handle type="source" position={Position.Right} style={{ background: "#0ea5e9", width: 8, height: 8 }} />
        </div>
    );
});

const nodeTypes = { machineNode: MachineFlowNode };

/* ============================================================================
   Main Component
   ============================================================================ */
const MachineFlowMonitor = () => {
  const { i18n: _i18nLang } = useTranslation(); const _uiLang = _i18nLang.language;
    const { canView, canEdit } = usePagePermissions("MachineFlowMonitor");
    const [lineEditor, setLineEditor] = useState({ open: false, jobCardId: 0, title: "" });
    const themeCtx = useContext(ThemeContext);
    const isDark =
        (themeCtx?.background?.value ||
            (typeof document !== "undefined" ? document.body?.getAttribute("data-theme-version") : "dark") ||
            "dark") === "dark";

    const chartFore = isDark ? "#e2e8f0" : "#0f172a";
    const chartMuted = isDark ? "#94a3b8" : "#475569";
    const chartGrid = isDark ? "#2e2e4a" : "#e2e8f0";
    const axisLineColor = isDark ? "#64748b" : "#475569";

    // Server Filters & Data State
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [activeTab, setActiveTab] = useState("dispatch"); // dispatch | bays | graph | charts
    const [searchText, setSearchText] = useState("");
    const [containerId, setContainerId] = useState("");
    const [categoryId, setCategoryId] = useState("");
    const [machineId, setMachineId] = useState("");
    const [stateFilter, setStateFilter] = useState("ACTIVE_OR_READY");
    const [lookbackDays, setLookbackDays] = useState("45");

    // Client-Side Sorting & Quick Filtering (Sorted & Simplified UX)
    const [priorityFilter, setPriorityFilter] = useState("ALL"); // ALL | CRITICAL | HIGH | FRESH
    const [targetAvailFilter, setTargetAvailFilter] = useState("ALL"); // ALL | FREE | BUSY
    const [sortBy, setSortBy] = useState("URGENT_DESC"); // URGENT_DESC | FREE_FIRST | QTY_DESC | CARD_ASC
    const [dispatchScope, setDispatchScope] = useState("BOTH"); // BOTH | READY_ONLY | OTHER_ONLY
    const [selectedBayId, setSelectedBayId] = useState("");
    const [bayPickupFilter, setBayPickupFilter] = useState("");
    const [baySearch, setBaySearch] = useState("");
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

    // Level 2 Job Card Route Modal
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
       Live SignalR Connection (qrScannerHub + 30s wait-timer sync)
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
       Sorted & Filtered Dispatch Buckets + Machine Lanes
       ------------------------------------------------------------------------ */
    const hasAnyFilters = Boolean(
        searchText.trim() ||
        containerId ||
        categoryId ||
        machineId ||
        stateFilter !== "ACTIVE_OR_READY" ||
        lookbackDays !== "45" ||
        priorityFilter !== "ALL" ||
        targetAvailFilter !== "ALL" ||
        sortBy !== "URGENT_DESC"
    );

    const resetFilters = () => {
        setSearchText("");
        setContainerId("");
        setCategoryId("");
        setMachineId("");
        setStateFilter("ACTIVE_OR_READY");
        setLookbackDays("45");
        setPriorityFilter("ALL");
        setTargetAvailFilter("ALL");
        setSortBy("URGENT_DESC");
    };

    const readyCards = useMemo(() => {
        const filtered = jobCards.filter((c) => {
            if (c.FlowStatus !== "READY_TO_MOVE") return false;
            if (priorityFilter !== "ALL" && c.PriorityLevel !== priorityFilter) return false;
            if (targetAvailFilter === "FREE" && c.NextMachineIsBusy) return false;
            if (targetAvailFilter === "BUSY" && !c.NextMachineIsBusy) return false;
            return true;
        });

        return [...filtered].sort((a, b) => {
            if (sortBy === "FREE_FIRST") {
                const freeDiff = Number(Boolean(a.NextMachineIsBusy)) - Number(Boolean(b.NextMachineIsBusy));
                if (freeDiff !== 0) return freeDiff;
                return toNum(b.WaitingMinutes) - toNum(a.WaitingMinutes);
            }
            if (sortBy === "QTY_DESC") {
                return toNum(b.ComponentQty) - toNum(a.ComponentQty);
            }
            if (sortBy === "CARD_ASC") {
                return String(a.JobCardNo || "").localeCompare(String(b.JobCardNo || ""));
            }
            // URGENT_DESC (Default): Priority tier -> Wait time descending -> Free machine first
            const pDiff = (PRIORITY_RANK[b.PriorityLevel] || 0) - (PRIORITY_RANK[a.PriorityLevel] || 0);
            if (pDiff !== 0) return pDiff;
            const wDiff = toNum(b.WaitingMinutes) - toNum(a.WaitingMinutes);
            if (wDiff !== 0) return wDiff;
            return Number(Boolean(a.NextMachineIsBusy)) - Number(Boolean(b.NextMachineIsBusy));
        });
    }, [jobCards, priorityFilter, targetAvailFilter, sortBy]);

    const otherCards = useMemo(() => {
        const filtered = jobCards.filter((c) => c.FlowStatus !== "READY_TO_MOVE");
        const flowOrder = { RUNNING: 1, PAUSED: 2, QUEUED: 3, COMPLETED: 4 };
        return [...filtered].sort((a, b) => {
            if (sortBy === "QTY_DESC") return toNum(b.ComponentQty) - toNum(a.ComponentQty);
            if (sortBy === "CARD_ASC") return String(a.JobCardNo || "").localeCompare(String(b.JobCardNo || ""));
            const fDiff = (flowOrder[a.FlowStatus] || 9) - (flowOrder[b.FlowStatus] || 9);
            if (fDiff !== 0) return fDiff;
            return toNum(b.RunningElapsedMins) - toNum(a.RunningElapsedMins);
        });
    }, [jobCards, sortBy]);

    // Sorted Machine Bays: Blinking incoming first -> Outgoing waiting -> Running -> Idle
    const sortedMachineLanes = useMemo(() => {
        const q = baySearch.trim().toLowerCase();
        const list = machineLanes.filter((l) => {
            if (!q) return true;
            return (
                String(l.MachineName || "").toLowerCase().includes(q) ||
                String(l.MachineType || "").toLowerCase().includes(q)
            );
        });
        return [...list].sort((a, b) => {
            const inDiff = toNum(b.IncomingReadyCount) - toNum(a.IncomingReadyCount);
            if (inDiff !== 0) return inDiff;
            const outDiff = toNum(b.OutgoingReadyCount) - toNum(a.OutgoingReadyCount);
            if (outDiff !== 0) return outDiff;
            const runDiff = toNum(b.RunningCount) - toNum(a.RunningCount);
            if (runDiff !== 0) return runDiff;
            return String(a.MachineName || "").localeCompare(String(b.MachineName || ""));
        });
    }, [machineLanes, baySearch]);

    // Auto-select top active machine in Bay Master-Detail view
    useEffect(() => {
        if (sortedMachineLanes.length === 0) {
            setSelectedBayId("");
            return;
        }
        const exists = sortedMachineLanes.some((l) => String(l.MachineId) === String(selectedBayId));
        if (!exists) {
            setSelectedBayId(String(sortedMachineLanes[0].MachineId));
            setBayPickupFilter("");
        }
    }, [sortedMachineLanes, selectedBayId]);

    const activeBayLane = useMemo(
        () => sortedMachineLanes.find((l) => String(l.MachineId) === String(selectedBayId)) || null,
        [sortedMachineLanes, selectedBayId]
    );

    const bayTotals = useMemo(() => {
        return sortedMachineLanes.reduce(
            (acc, lane) => {
                acc.incoming += toNum(lane.IncomingReadyCount);
                acc.outgoing += toNum(lane.OutgoingReadyCount);
                acc.running += toNum(lane.RunningCount);
                acc.paused += toNum(lane.PausedCount);
                acc.done += toNum(lane.CompletedTodayCount);
                return acc;
            },
            { incoming: 0, outgoing: 0, running: 0, paused: 0, done: 0 }
        );
    }, [sortedMachineLanes]);

    const activeBayDetails = useMemo(() => {
        if (!activeBayLane) return { incomingList: [], outgoingList: [], runningList: [], pickupEntries: [] };
        const mId = String(activeBayLane.MachineId);
        const incomingList = jobCards
            .filter((c) => c.FlowStatus === "READY_TO_MOVE" && String(c.NextMachineId) === mId)
            .sort((a, b) => toNum(b.WaitingMinutes) - toNum(a.WaitingMinutes));
        const outgoingList = jobCards
            .filter((c) => c.FlowStatus === "READY_TO_MOVE" && String(c.FromMachineId) === mId)
            .sort((a, b) => toNum(b.WaitingMinutes) - toNum(a.WaitingMinutes));
        const runningList = jobCards.filter(
            (c) => (c.FlowStatus === "RUNNING" || c.FlowStatus === "PAUSED") && String(c.CurrentMachineId) === mId
        );
        const pickupCounts = incomingList.reduce((acc, jc) => {
            const src = jc.FromMachineName || "Prev M/C";
            acc[src] = (acc[src] || 0) + 1;
            return acc;
        }, {});
        const pickupEntries = Object.entries(pickupCounts).sort((a, b) => b[1] - a[1]);
        return { incomingList, outgoingList, runningList, pickupEntries };
    }, [activeBayLane, jobCards]);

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
                    position: { x: col * 290 + 25, y: rowIdx * 135 + 25 },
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
                label: `${cnt} Ready (${formatMins(e.MaxWaitMins)})`,
                labelStyle: { fill: "#ffffff", fontWeight: 700, fontSize: 11 },
                labelBgStyle: { fill: strokeColor, fillOpacity: 0.95 },
                labelBgPadding: [6, 3],
                labelBgBorderRadius: 2,
                style: { stroke: strokeColor, strokeWidth: Math.min(5, 2 + Math.floor(cnt / 2)) },
                markerEnd: { type: MarkerType.ArrowClosed, color: strokeColor }
            };
        });

        return { nodes, edges };
    }, [machineLanes, transitionEdges, isDark, handleMachineNodeSelect]);

    /* ------------------------------------------------------------------------
       Sharp Theme-Aware ApexCharts (Zero-Hover Counts, Full X/Y Axis Lines)
       ------------------------------------------------------------------------ */
    const machineLoadChart = useMemo(() => {
        const top = sortedMachineLanes.filter((m) =>
            toNum(m.IncomingReadyCount) + toNum(m.RunningCount) + toNum(m.PausedCount) + toNum(m.QueuedStartCount) > 0
        ).slice(0, 14);

        return {
            series: [
                { name: "Ready To Load (Blinking)", data: top.map((m) => toNum(m.IncomingReadyCount)) },
                { name: "Running Now", data: top.map((m) => toNum(m.RunningCount)) },
                { name: "Paused", data: top.map((m) => toNum(m.PausedCount)) },
                { name: "Queued", data: top.map((m) => toNum(m.QueuedStartCount)) }
            ],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: { type: "bar", stacked: true, height: 340, background: "transparent", foreColor: chartFore, toolbar: { show: false } },
                grid: { borderColor: chartGrid, strokeDashArray: 3 },
                colors: ["#f59e0b", "#0ea5e9", "#f97316", "#64748b"],
                stroke: { width: 1, colors: [isDark ? "#1e1e30" : "#ffffff"] },
                plotOptions: {
                    bar: {
                        borderRadius: 0,
                        columnWidth: "62%",
                        dataLabels: {
                            total: {
                                enabled: true,
                                offsetY: -4,
                                style: { fontSize: "10px", fontWeight: 700, color: chartFore }
                            }
                        }
                    }
                },
                dataLabels: {
                    enabled: true,
                    formatter: (v) => (toNum(v) > 0 ? String(v) : ""),
                    style: { fontSize: "10px", fontWeight: 700, colors: ["#ffffff"] }
                },
                xaxis: {
                    categories: top.map((m) => m.MachineName),
                    title: { text: tr("Machines", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, height: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, height: 6 },
                    labels: { rotate: -30, style: { fontSize: "11px", colors: chartFore, fontWeight: 600 } }
                },
                yaxis: {
                    title: { text: tr("Job Cards (Count)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, width: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, width: 6 },
                    labels: { style: { colors: chartFore }, formatter: (v) => Math.round(toNum(v)).toString() }
                },
                legend: { position: "top", labels: { colors: chartFore } },
                tooltip: { theme: isDark ? "dark" : "light", shared: true, intersect: false }
            }
        };
    }, [sortedMachineLanes, isDark, chartFore, chartMuted, chartGrid, axisLineColor, _uiLang]);

    const lifecycleSummaryChart = useMemo(() => {
        const categories = ["Ready (>=2h)", "Ready (<2h)", "Running", "Paused", "Queued", "Completed"];
        const crit = toNum(kpis.CriticalReadyCount ?? kpis.criticalReadyCount);
        const readyRest = Math.max(0, toNum(kpis.ReadyToMoveCount ?? kpis.readyToMoveCount) - crit);
        const vals = [
            crit,
            readyRest,
            toNum(kpis.RunningCount ?? kpis.runningCount),
            toNum(kpis.PausedCount ?? kpis.pausedCount),
            toNum(kpis.QueuedCount ?? kpis.queuedCount),
            toNum(kpis.CompletedCount ?? kpis.completedCount)
        ];
        const barColors = ["#dc2626", "#f59e0b", "#0ea5e9", "#f97316", "#64748b", "#16a34a"];

        return {
            series: [{ name: "Job Cards", data: vals }],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: { type: "bar", height: 340, background: "transparent", foreColor: chartFore, toolbar: { show: false } },
                grid: { borderColor: chartGrid, strokeDashArray: 3 },
                colors: barColors,
                plotOptions: {
                    bar: {
                        horizontal: true,
                        distributed: true,
                        borderRadius: 0,
                        barHeight: "64%",
                        dataLabels: { position: "top" }
                    }
                },
                dataLabels: {
                    enabled: true,
                    offsetX: 6,
                    formatter: (v) => `${toNum(v)} cards`,
                    style: { fontSize: "11px", fontWeight: 700, colors: [chartFore] }
                },
                xaxis: {
                    categories,
                    title: { text: tr("Job Cards (Count)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, height: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, height: 6 },
                    labels: { style: { colors: chartFore }, formatter: (v) => Math.round(toNum(v)).toString() }
                },
                yaxis: {
                    title: { text: tr("Flow State", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, width: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, width: 6 },
                    labels: { style: { colors: chartFore, fontWeight: 600 } }
                },
                legend: { show: false },
                tooltip: { theme: isDark ? "dark" : "light" }
            }
        };
    }, [kpis, isDark, chartFore, chartMuted, chartGrid, axisLineColor, _uiLang]);

    /* ------------------------------------------------------------------------
       Excel Export
       ------------------------------------------------------------------------ */
    const exportExcel = () => {
        const rows = [...readyCards, ...otherCards].map((c) => ({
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
            CompletedOps: `${c.CompletedOps}/${c.TotalOps}`
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "MachineFlow");
        XLSX.writeFile(wb, `Machine_Flow_Monitor_${new Date().toISOString().slice(0, 10)}.xlsx`);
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
                        <h5 className="fw-bold">{tr("Access Denied")}</h5>
                        <p className="text-muted mb-0">{tr("\n                            You do not have permission to view Machine Flow & Blink Monitor. Please contact Administrator via Permission Matrix.\n                        ")}</p>
                    </Card.Body>
                </Card>
            </div>
        );
    }

    const readyTotalCount = toNum(kpis.ReadyToMoveCount ?? kpis.readyToMoveCount);
    const critCount = toNum(kpis.CriticalReadyCount ?? kpis.criticalReadyCount);
    const blinkingMcCount = toNum(kpis.BlinkingMachinesCount ?? kpis.blinkingMachinesCount);

    /* ========================================================================
       Render
       ======================================================================== */
    return (
        <div className={`container-fluid py-2 mfm-wrap ${isDark ? "mfm-dark" : "mfm-light"}`} style={{ minHeight: "100vh" }}>
            <style>{`
                .mfm-light { background-color: #f8fafc; color: #0f172a; }
                .mfm-dark { background-color: #12121f; color: #e2e8f0; }
                .mfm-dark .mfm-title, .mfm-dark .text-dark, .mfm-dark-modal .text-dark { color: #f8fafc !important; }
                .mfm-dark .text-muted, .mfm-dark .text-secondary, .mfm-dark-modal .text-muted { color: #94a3b8 !important; }
                .mfm-dark .card, .mfm-dark-modal .card { background-color: #1e1e30 !important; color: #e2e8f0; border-color: #2f2f48 !important; }
                .mfm-dark .card-header, .mfm-dark .bg-white, .mfm-dark-modal .card-header { background-color: #24243a !important; color: #f1f5f9 !important; border-color: #2f2f48 !important; }
                .mfm-dark .mfm-strip-item { background-color: #1e1e30 !important; border-color: #2f2f48 !important; color: #e2e8f0 !important; }
                .mfm-dark-modal .modal-body { background-color: #151524 !important; color: #e2e8f0 !important; }
                .mfm-dark-modal .modal-footer { background-color: #1e1e30 !important; border-top-color: #2f2f48 !important; }
                .mfm-dark table, .mfm-dark-modal table { color: #e2e8f0 !important; border-color: #2f2f48 !important; }
                .mfm-dark thead.table-light th, .mfm-dark-modal thead.table-light th { background-color: #24243a !important; color: #f8fafc !important; border-color: #3a3a5c !important; }
                .mfm-light thead.table-light th, .mfm-light-modal thead.table-light th { background-color: #f1f5f9 !important; color: #0f172a !important; }
                .mfm-dark .form-control, .mfm-dark .form-select, .mfm-dark .input-group-text { background-color: #26263d !important; color: #f8fafc !important; border-color: #3a3a5c !important; }
                .mfm-dark .nav-pills { background-color: #1e1e30 !important; }
                .mfm-dark .nav-pills .nav-link:not(.active) { color: #cbd5e1 !important; }
                .mfm-dark .apexcharts-text, .mfm-dark .apexcharts-legend-text { fill: #e2e8f0 !important; color: #e2e8f0 !important; }
                .mfm-wide-modal { max-width: 92vw !important; width: 92vw !important; }

                @keyframes mfmPillBlink {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0.35; }
                }
                @keyframes mfmNodeBorder {
                    0%, 100% { border-color: #f59e0b; box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.45); }
                    50% { border-color: #fbbf24; box-shadow: 0 0 12px 2px rgba(245, 158, 11, 0.65); }
                }
                .mfm-blink-pill { animation: mfmPillBlink 1.2s ease-in-out infinite; }
                .mfm-blink-node { animation: mfmNodeBorder 1.5s ease-in-out infinite; }
                .mfm-live-dot { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; display: inline-block; animation: mfmPillBlink 1.2s ease-in-out infinite; }
                .mfm-dot-blink { width: 9px; height: 9px; border-radius: 50%; display: inline-block; animation: mfmPillBlink 1.1s ease-in-out infinite; flex-shrink: 0; }
                .mfm-row-critical { border-left: 4px solid #dc2626 !important; }
                .mfm-row-high { border-left: 4px solid #f59e0b !important; }
                .mfm-row-fresh { border-left: 4px solid #16a34a !important; }
            `}</style>

            {/* Compact Header & Unified Filter Bar */}
            <Card className="border-0 shadow-sm mb-2">
                <Card.Body className="py-2 px-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                            <FaCogs className="text-warning" />
                            <h5 className="mb-0 fw-bold mfm-title">{tr("Machine Flow & Handoff Monitor")}</h5>
                            <span
                                className="badge d-inline-flex align-items-center gap-1"
                                style={{ fontSize: "0.7rem", background: isDark ? "#14532d" : "#dcfce7", color: isDark ? "#86efac" : "#15803d" }}
                            >
                                <span className="mfm-live-dot" /> {signalRStatus}
                            </span>
                            {serverTime && <span className="text-muted" style={{ fontSize: "0.72rem" }}>{tr("Synced ")}{serverTime}</span>}
                        </div>
                        <div className="d-flex flex-wrap gap-2">
                            {hasAnyFilters && (
                                <Button variant="outline-danger" size="sm" onClick={resetFilters}>{tr("\n                                    Reset\n                                ")}</Button>
                            )}
                            <Button
                                variant={soundEnabled ? "warning" : "outline-secondary"}
                                size="sm"
                                onClick={() => setSoundEnabled((prev) => !prev)}
                                title={tr("Play sound alert when a new job card becomes ready for next machine")}
                            >
                                {soundEnabled ? <FaVolumeUp className="me-1" /> : <FaVolumeMute className="me-1" />}
                                {soundEnabled ? "Beep ON" : "Beep OFF"}
                            </Button>
                            <Button variant="outline-success" size="sm" onClick={exportExcel} disabled={jobCards.length === 0}>
                                <FaFileExcel className="me-1" />{tr(" Excel\n                            ")}</Button>
                            <Button variant="primary" size="sm" onClick={() => fetchBoard(false)} disabled={loading}>
                                <FaSync className={`me-1 ${loading ? "fa-spin" : ""}`} />{tr(" Refresh\n                            ")}</Button>
                        </div>
                    </div>

                    <Row className="g-2 align-items-end">
                        <Col xl={2} lg={3} sm={6}>
                            <Form.Label className="small fw-semibold text-muted mb-1">{tr("Search")}</Form.Label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text"><FaSearch className="text-muted" /></span>
                                <Form.Control
                                    type="text"
                                    placeholder={tr("Card, Container, M/C...")}
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter") fetchBoard(false); }}
                                />
                            </div>
                        </Col>
                        <Col xl={2} lg={3} sm={6}>
                            <Form.Label className="small fw-semibold text-muted mb-1">{tr("Container")}</Form.Label>
                            <Form.Select size="sm" value={containerId} onChange={(e) => setContainerId(e.target.value)}>
                                <option value="">{tr("All Containers")}</option>
                                {filterContainers.map((c) => (
                                    <option key={c.Id} value={c.Id}>{c.ContainerNumber}</option>
                                ))}
                            </Form.Select>
                        </Col>
                        <Col xl={1} lg={2} sm={6}>
                            <Form.Label className="small fw-semibold text-muted mb-1">{tr("Category")}</Form.Label>
                            <Form.Select size="sm" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                                <option value="">{tr("All")}</option>
                                {filterCategories.map((c) => (
                                    <option key={c.Id} value={c.Id}>{c.Name}</option>
                                ))}
                            </Form.Select>
                        </Col>
                        <Col xl={2} lg={3} sm={6}>
                            <Form.Label className="small fw-semibold text-muted mb-1">{tr("Machine")}</Form.Label>
                            <Form.Select size="sm" value={machineId} onChange={(e) => setMachineId(e.target.value)}>
                                <option value="">{tr("All Machines (")}{machineLanes.length})</option>
                                {sortedMachineLanes.map((m) => (
                                    <option key={m.MachineId} value={m.MachineId}>
                                        {m.MachineName} {toNum(m.IncomingReadyCount) > 0 ? `(${m.IncomingReadyCount} ready)` : ""}
                                    </option>
                                ))}
                            </Form.Select>
                        </Col>
                        <Col xl={2} lg={3} sm={6}>
                            <Form.Label className="small fw-semibold text-muted mb-1">{tr("State Filter")}</Form.Label>
                            <Form.Select size="sm" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
                                <option value="ACTIVE_OR_READY">{tr("Ready + Active + Queued")}</option>
                                <option value="READY_TO_MOVE">{tr("Ready Pickup Only")}</option>
                                <option value="RUNNING">{tr("Running Now")}</option>
                                <option value="PAUSED">{tr("Paused Only")}</option>
                                <option value="QUEUED">{tr("Queued Start")}</option>
                                <option value="COMPLETED">{tr("All Done")}</option>
                                <option value="ALL">{tr("All States")}</option>
                            </Form.Select>
                        </Col>
                        <Col xl={1} lg={2} sm={4}>
                            <Form.Label className="small fw-semibold text-muted mb-1">{tr("Target M/C")}</Form.Label>
                            <Form.Select size="sm" value={targetAvailFilter} onChange={(e) => setTargetAvailFilter(e.target.value)}>
                                <option value="ALL">{tr("All")}</option>
                                <option value="FREE">{tr("Free Only")}</option>
                                <option value="BUSY">{tr("Busy Only")}</option>
                            </Form.Select>
                        </Col>
                        <Col xl={1} lg={2} sm={4}>
                            <Form.Label className="small fw-semibold text-muted mb-1">{tr("Sort By")}</Form.Label>
                            <Form.Select size="sm" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                                <option value="URGENT_DESC">{tr("Most Urgent")}</option>
                                <option value="FREE_FIRST">{tr("Free M/C First")}</option>
                                <option value="QTY_DESC">{tr("Highest PCS")}</option>
                                <option value="CARD_ASC">{tr("Card A → Z")}</option>
                            </Form.Select>
                        </Col>
                        <Col xl={1} lg={2} sm={4}>
                            <Form.Label className="small fw-semibold text-muted mb-1">{tr("Lookback")}</Form.Label>
                            <Form.Select size="sm" value={lookbackDays} onChange={(e) => setLookbackDays(e.target.value)}>
                                <option value="7">7d</option>
                                <option value="14">14d</option>
                                <option value="45">45d</option>
                                <option value="90">90d</option>
                            </Form.Select>
                        </Col>
                    </Row>
                </Card.Body>
            </Card>

            {error && (
                <div className="alert alert-danger py-2 d-flex align-items-center gap-2 mb-2">
                    <FaExclamationTriangle /> <span>{error}</span>
                </div>
            )}

            {/* Slim Single-Row Interactive Status Strip */}
            <div className="d-flex flex-wrap gap-2 mb-2">
                <div
                    onClick={() => setStateFilter((p) => (p === "READY_TO_MOVE" ? "ACTIVE_OR_READY" : "READY_TO_MOVE"))}
                    className={`mfm-strip-item flex-fill px-3 py-2 border rounded shadow-sm bg-white d-flex justify-content-between align-items-center`}
                    style={{
                        cursor: "pointer",
                        borderLeft: "4px solid #f59e0b",
                        minWidth: 230,
                        outline: stateFilter === "READY_TO_MOVE" ? "2px solid #f59e0b" : "none"
                    }}
                >
                    <div className="d-flex align-items-center gap-2">
                        {readyTotalCount > 0 && <span className="mfm-dot-blink" style={{ backgroundColor: "#f59e0b" }} />}
                        <span className="small fw-bold text-warning">{tr("Ready For Next M/C")}</span>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                        <strong className="fs-6">{readyTotalCount}</strong>
                        <span className="small text-muted">({blinkingMcCount}{tr(" M/Cs")}{critCount > 0 ? ` • ${critCount} ≥2h` : ""})</span>
                    </div>
                </div>

                {[
                    { key: "RUNNING", label: "Running", val: toNum(kpis.RunningCount ?? kpis.runningCount), color: "#0ea5e9", icon: FaPlayCircle },
                    { key: "PAUSED", label: "Paused", val: toNum(kpis.PausedCount ?? kpis.pausedCount), color: "#f97316", icon: FaPauseCircle },
                    { key: "QUEUED", label: "Queued", val: toNum(kpis.QueuedCount ?? kpis.queuedCount), color: "#64748b", icon: FaClock },
                    { key: "COMPLETED", label: "Done", val: toNum(kpis.CompletedCount ?? kpis.completedCount), color: "#16a34a", icon: FaCheckCircle }
                ].map((item) => {
                    const IconComp = item.icon;
                    const active = stateFilter === item.key;
                    return (
                        <div
                            key={item.key}
                            onClick={() => setStateFilter((p) => (p === item.key ? "ACTIVE_OR_READY" : item.key))}
                            className="mfm-strip-item px-3 py-2 border rounded shadow-sm bg-white d-flex align-items-center gap-2"
                            style={{
                                cursor: "pointer",
                                borderLeft: `4px solid ${item.color}`,
                                outline: active ? `2px solid ${item.color}` : "none"
                            }}
                        >
                            <IconComp style={{ color: item.color }} />
                            <span className="small fw-semibold text-muted">{item.label}</span>
                            <strong className="fs-6" style={{ color: item.color }}>{item.val}</strong>
                        </div>
                    );
                })}
            </div>

            {/* Clean View Switcher */}
            <Nav variant="pills" activeKey={activeTab} onSelect={(k) => setActiveTab(k || "dispatch")} className="mb-2 bg-white p-2 rounded shadow-sm gap-2">
                <Nav.Item>
                    <Nav.Link eventKey="dispatch" className="py-1 px-3 small fw-semibold">
                        <FaBolt className="me-1" />{tr(" Handoff Dispatch (")}{readyCards.length}{tr(" Ready / ")}{otherCards.length}{tr(" Other)\n                    ")}</Nav.Link>
                </Nav.Item>
                <Nav.Item>
                    <Nav.Link eventKey="bays" className="py-1 px-3 small fw-semibold">
                        <FaIndustry className="me-1" />{tr(" Machine Bays (")}{sortedMachineLanes.length})
                    </Nav.Link>
                </Nav.Item>
                <Nav.Item>
                    <Nav.Link eventKey="graph" className="py-1 px-3 small fw-semibold">
                        <FaProjectDiagram className="me-1" />{tr(" Flow Network (")}{transitionEdges.length}{tr(" Links)\n                    ")}</Nav.Link>
                </Nav.Item>
                <Nav.Item>
                    <Nav.Link eventKey="charts" className="py-1 px-3 small fw-semibold">
                        <FaChartBar className="me-1" />{tr(" Load Charts\n                    ")}</Nav.Link>
                </Nav.Item>
            </Nav>

            {loading ? (
                <div className="text-center py-5">
                    <Spinner animation="border" variant="warning" />
                    <div className="mt-2 small text-muted">{tr("Loading machine handoff queues...")}</div>
                </div>
            ) : (
                <>
                    {/* =========================================================
                        TAB 1: SORTED & SIMPLIFIED HANDOFF DISPATCH TABLES
                        ========================================================= */}
                    {activeTab === "dispatch" && (
                        <>
                            {/* Table Scope & Urgency Filter Sub-Bar */}
                            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                                <div className="d-flex flex-wrap gap-1 align-items-center">
                                    {[
                                        { id: "BOTH", label: `All (${readyCards.length + otherCards.length})` },
                                        { id: "READY_ONLY", label: `Ready Pickup (${readyCards.length})` },
                                        { id: "OTHER_ONLY", label: `Active / Queued / Done (${otherCards.length})` }
                                    ].map((s) => (
                                        <Button
                                            key={s.id}
                                            size="sm"
                                            variant={dispatchScope === s.id ? "primary" : "outline-secondary"}
                                            style={{ fontSize: "0.75rem", padding: "2px 10px" }}
                                            onClick={() => setDispatchScope(s.id)}
                                        >
                                            {s.label}
                                        </Button>
                                    ))}
                                </div>

                                <div className="d-flex flex-wrap gap-1 align-items-center">
                                    <span className="small text-muted me-1">{tr("Urgency:")}</span>
                                    {[
                                        { id: "ALL", label: "All" },
                                        { id: "CRITICAL", label: `Critical ≥2h (${toNum(kpis.CriticalReadyCount ?? kpis.criticalReadyCount)})` },
                                        { id: "HIGH", label: `30m–2h (${toNum(kpis.HighReadyCount ?? kpis.highReadyCount)})` },
                                        { id: "FRESH", label: `Fresh <30m (${toNum(kpis.FreshReadyCount ?? kpis.freshReadyCount)})` }
                                    ].map((lvl) => (
                                        <Button
                                            key={lvl.id}
                                            size="sm"
                                            variant={priorityFilter === lvl.id ? "warning" : "outline-secondary"}
                                            style={{ fontSize: "0.72rem", padding: "2px 8px" }}
                                            onClick={() => setPriorityFilter(lvl.id)}
                                        >
                                            {lvl.label}
                                        </Button>
                                    ))}
                                </div>
                            </div>

                            {/* Ready-For-Next-Machine Priority Queue (Clean Sorted Table) */}
                            {dispatchScope !== "OTHER_ONLY" && (
                                <Card className="border-0 shadow-sm mb-3">
                                    <Card.Header className="py-2 d-flex justify-content-between align-items-center flex-wrap gap-2">
                                        <div className="fw-bold small d-flex align-items-center gap-2">
                                            {readyCards.length > 0 && <span className="mfm-dot-blink" style={{ backgroundColor: "#f59e0b" }} />}
                                            <span>{tr("Ready For Next Machine — Pickup Queue (")}{readyCards.length})</span>
                                        </div>
                                        <span className="small text-muted">{tr("Click any row to open step-by-step Machine Route")}</span>
                                    </Card.Header>
                                    <Card.Body className="p-0">
                                        {readyCards.length === 0 ? (
                                            <div className="text-center py-4 text-muted small">{tr("\n                                                No cards waiting between machines for the current filters.\n                                            ")}</div>
                                        ) : (
                                            <div className="table-responsive" style={{ maxHeight: dispatchScope === "READY_ONLY" ? 560 : 400, overflowY: "auto" }}>
                                                <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem" }}>
                                                    <thead className="table-light" style={{ position: "sticky", top: 0, zIndex: 2 }}>
                                                        <tr>
                                                            <th>{tr("Wait / Urgency")}</th>
                                                            <th>{tr("Job Card")}</th>
                                                            <th>{tr("Container & Item")}</th>
                                                            <th>{tr("Component")}</th>
                                                            <th className="text-end">{tr("Qty")}</th>
                                                            <th>{tr("Finished On")}</th>
                                                            <th>{tr("Move To (Next M/C)")}</th>
                                                            <th className="text-center">{tr("Target Status")}</th>
                                                            <th className="text-center">{tr("Steps")}</th>
                                                            <th className="text-center">{tr("Route")}</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {readyCards.map((c) => {
                                                            const pMeta = PRIORITY_META[c.PriorityLevel] || PRIORITY_META.FRESH;
                                                            return (
                                                                <tr
                                                                    key={c.JobCardId}
                                                                    onClick={() => openRouteModal(c)}
                                                                    className={pMeta.rowCls}
                                                                    style={{ cursor: "pointer" }}
                                                                >
                                                                    <td>
                                                                        <div className="d-flex align-items-center gap-2">
                                                                            <span className="mfm-dot-blink" style={{ backgroundColor: pMeta.color }} />
                                                                            <div>
                                                                                <div className="fw-bold" style={{ color: pMeta.color }}>{formatMins(c.WaitingMinutes)}</div>
                                                                                <div style={{ fontSize: "0.68rem" }} className="text-muted">{pMeta.short}</div>
                                                                            </div>
                                                                        </div>
                                                                    </td>
                                                                    <td>
                                                                        <span className="fw-bold text-primary">{c.JobCardNo}</span>{" "}
                                                                        <Badge bg="dark" style={{ fontSize: "0.65rem" }}>{c.CategoryCode}</Badge>
                                                                    </td>
                                                                    <td>
                                                                        <div className="fw-semibold">{c.ContainerNumber} &bull; {c.ItemCode}</div>
                                                                        <div className="small text-muted text-truncate" style={{ maxWidth: 190 }} title={c.ItemName}>{c.ItemName}</div>
                                                                    </td>
                                                                    <td>{c.ComponentName}</td>
                                                                    <td className="text-end fw-bold">{toNum(c.ComponentQty).toLocaleString()}{tr(" pcs")}</td>
                                                                    <td>
                                                                        <div className="fw-semibold small">{c.FromMachineName || "-"}</div>
                                                                        <div className="text-muted" style={{ fontSize: "0.68rem" }}>{formatDateTime(c.FromCompletedAt)}</div>
                                                                    </td>
                                                                    <td>
                                                                        <div className="d-flex align-items-center gap-1 fw-bold text-warning">
                                                                            <FaArrowRight size={11} />
                                                                            <span>{c.NextMachineName || "-"}</span>
                                                                        </div>
                                                                    </td>
                                                                    <td className="text-center">
                                                                        {c.NextMachineIsBusy ? (
                                                                            <Badge bg="danger" style={{ fontSize: "0.68rem" }}>{tr("\n                                                                                Busy (")}{c.NextMachineBusyByJobCard})
                                                                            </Badge>
                                                                        ) : (
                                                                            <Badge bg="success" style={{ fontSize: "0.68rem" }}>{tr("\n                                                                                Free — Move Now\n                                                                            ")}</Badge>
                                                                        )}
                                                                    </td>
                                                                    <td className="text-center fw-semibold">
                                                                        {c.CompletedOps}/{c.TotalOps}
                                                                    </td>
                                                                    <td className="text-center">
                                                                        <Button size="sm" variant="outline-primary" style={{ fontSize: "0.7rem", padding: "2px 8px" }}>
                                                                            <FaRoute className="me-1" />{tr(" Route\n                                                                        ")}</Button>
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
                            )}

                            {/* Active / Paused / Queued / Done Table */}
                            {dispatchScope !== "READY_ONLY" && (
                                <Card className="border-0 shadow-sm">
                                    <Card.Header className="py-2 d-flex justify-content-between align-items-center">
                                        <span className="fw-bold small">
                                            <FaListUl className="me-1" />{tr(" Active, Paused, Queued & Done Cards (")}{otherCards.length})
                                        </span>
                                        <span className="small text-muted">{tr("Showing up to 150 rows")}</span>
                                    </Card.Header>
                                    <Card.Body className="p-0">
                                        {otherCards.length === 0 ? (
                                            <div className="text-center py-4 text-muted small">{tr("No cards in Running, Paused, Queued, or Done states.")}</div>
                                        ) : (
                                            <div className="table-responsive" style={{ maxHeight: dispatchScope === "OTHER_ONLY" ? 560 : 360, overflowY: "auto" }}>
                                                <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem" }}>
                                                    <thead className="table-light" style={{ position: "sticky", top: 0, zIndex: 2 }}>
                                                        <tr>
                                                            <th>{tr("State")}</th>
                                                            <th>{tr("Job Card")}</th>
                                                            <th>{tr("Container / Item")}</th>
                                                            <th>{tr("Component")}</th>
                                                            <th className="text-end">{tr("Qty")}</th>
                                                            <th>{tr("Current / Last M/C")}</th>
                                                            <th>{tr("Next M/C")}</th>
                                                            <th style={{ minWidth: 120 }}>{tr("Ops Progress")}</th>
                                                            <th className="text-center">{tr("Route")}</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {otherCards.slice(0, 150).map((c) => {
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
                                                                        <Badge bg="dark" style={{ fontSize: "0.65rem" }}>{c.CategoryCode}</Badge>
                                                                    </td>
                                                                    <td>
                                                                        <div className="fw-semibold">{c.ContainerNumber} &bull; {c.ItemCode}</div>
                                                                        <div className="small text-muted text-truncate" style={{ maxWidth: 190 }}>{c.ItemName}</div>
                                                                    </td>
                                                                    <td>{c.ComponentName}</td>
                                                                    <td className="text-end fw-semibold">{toNum(c.ComponentQty).toLocaleString()}{tr(" pcs")}</td>
                                                                    <td className="small">
                                                                        {c.CurrentMachineName ? (
                                                                            <span className="fw-semibold text-info">
                                                                                {c.CurrentMachineName} ({formatMins(c.RunningElapsedMins)})
                                                                            </span>
                                                                        ) : c.FromMachineName ? (
                                                                            <span>{c.FromMachineName}</span>
                                                                        ) : (
                                                                            <span className="text-muted">{tr("Not started")}</span>
                                                                        )}
                                                                    </td>
                                                                    <td className="small fw-semibold">
                                                                        {c.NextMachineName || <span className="text-success">{tr("Completed")}</span>}
                                                                    </td>
                                                                    <td>
                                                                        <div className="small fw-semibold mb-1">{c.CompletedOps}/{c.TotalOps}{tr(" ops")}</div>
                                                                        <ProgressBar now={toNum(c.ProgressPct)} variant={c.FlowStatus === "COMPLETED" ? "success" : "info"} style={{ height: 5 }} />
                                                                    </td>
                                                                    <td className="text-center">
                                                                        <Button size="sm" variant="outline-primary" style={{ fontSize: "0.7rem", padding: "2px 8px" }}>
                                                                            <FaRoute className="me-1" />{tr(" Route\n                                                                        ")}</Button>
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
                            )}
                        </>
                    )}

                    {/* =========================================================
                        TAB 2: MASTER-DETAIL MACHINE BAY QUEUE (NO HUGE CARD WALLS)
                        ========================================================= */}
                    {activeTab === "bays" && (
                        <Row className="g-3">
                            {/* Left: Sorted Machine List */}
                            <Col lg={5}>
                                <Card className="border-0 shadow-sm h-100">
                                    <Card.Header className="py-2 d-flex justify-content-between align-items-center gap-2">
                                        <span className="fw-bold small">{tr("Machines (")}{sortedMachineLanes.length})</span>
                                        <Form.Control
                                            size="sm"
                                            type="text"
                                            placeholder={tr("Filter machine...")}
                                            value={baySearch}
                                            onChange={(e) => setBaySearch(e.target.value)}
                                            style={{ maxWidth: 180 }}
                                        />
                                    </Card.Header>
                                    <Card.Body className="p-0">
                                        <div className="table-responsive" style={{ maxHeight: 560, overflowY: "auto" }}>
                                            <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.8rem" }}>
                                                <thead className="table-light" style={{ position: "sticky", top: 0, zIndex: 2 }}>
                                                    <tr>
                                                        <th>{tr("Machine")}</th>
                                                        <th className="text-center">{tr("In (Ready)")}</th>
                                                        <th className="text-center">{tr("Out")}</th>
                                                        <th className="text-center">{tr("Run")}</th>
                                                        <th className="text-center">{tr("Pause")}</th>
                                                        <th className="text-center">{tr("Done")}</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {sortedMachineLanes.map((lane) => {
                                                        const isSel = String(lane.MachineId) === String(selectedBayId);
                                                        const incoming = toNum(lane.IncomingReadyCount);
                                                        const outgoing = toNum(lane.OutgoingReadyCount);
                                                        const running = toNum(lane.RunningCount);
                                                        const paused = toNum(lane.PausedCount);
                                                        return (
                                                            <tr
                                                                key={lane.MachineId}
                                                                onClick={() => {
                                                                    setSelectedBayId(String(lane.MachineId));
                                                                    setBayPickupFilter("");
                                                                }}
                                                                style={{
                                                                    cursor: "pointer",
                                                                    backgroundColor: isSel ? (isDark ? "#2a2a44" : "#eff6ff") : undefined,
                                                                    borderLeft: incoming > 0 ? "4px solid #f59e0b" : running > 0 ? "4px solid #0ea5e9" : "4px solid transparent"
                                                                }}
                                                            >
                                                                <td>
                                                                    <div className="fw-bold">{lane.MachineName}</div>
                                                                    <div className="text-muted" style={{ fontSize: "0.68rem" }}>{lane.MachineType}</div>
                                                                </td>
                                                                <td className="text-center">
                                                                    {incoming > 0 ? (
                                                                        <Badge bg="warning" text="dark" className="mfm-blink-pill">{incoming}</Badge>
                                                                    ) : (
                                                                        <span className="text-muted">0</span>
                                                                    )}
                                                                </td>
                                                                <td className="text-center">
                                                                    {outgoing > 0 ? <Badge bg="success">{outgoing}</Badge> : <span className="text-muted">0</span>}
                                                                </td>
                                                                <td className="text-center">
                                                                    {running > 0 ? <Badge bg="info">{running}</Badge> : <span className="text-muted">0</span>}
                                                                </td>
                                                                <td className="text-center">
                                                                    {paused > 0 ? <Badge bg="secondary">{paused}</Badge> : <span className="text-muted">0</span>}
                                                                </td>
                                                                <td className="text-center fw-semibold text-success">{toNum(lane.CompletedTodayCount)}</td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                                {sortedMachineLanes.length > 0 && (
                                                    <tfoot
                                                        style={{
                                                            position: "sticky",
                                                            bottom: 0,
                                                            zIndex: 2,
                                                            backgroundColor: isDark ? "#1e293b" : "#f1f5f9",
                                                            borderTop: `2px solid ${isDark ? "#475569" : "#cbd5e1"}`
                                                        }}
                                                    >
                                                        <tr>
                                                            <td className="fw-bold">
                                                                {tr("Total")} ({sortedMachineLanes.length})
                                                            </td>
                                                            <td className="text-center fw-bold">
                                                                {bayTotals.incoming > 0 ? (
                                                                    <Badge bg="warning" text="dark" className="mfm-blink-pill">{bayTotals.incoming}</Badge>
                                                                ) : (
                                                                    <span className="text-muted">0</span>
                                                                )}
                                                            </td>
                                                            <td className="text-center fw-bold">
                                                                {bayTotals.outgoing > 0 ? <Badge bg="success">{bayTotals.outgoing}</Badge> : <span className="text-muted">0</span>}
                                                            </td>
                                                            <td className="text-center fw-bold">
                                                                {bayTotals.running > 0 ? <Badge bg="info">{bayTotals.running}</Badge> : <span className="text-muted">0</span>}
                                                            </td>
                                                            <td className="text-center fw-bold">
                                                                {bayTotals.paused > 0 ? <Badge bg="secondary">{bayTotals.paused}</Badge> : <span className="text-muted">0</span>}
                                                            </td>
                                                            <td className="text-center fw-bold text-success">
                                                                {bayTotals.done}
                                                            </td>
                                                        </tr>
                                                    </tfoot>
                                                )}
                                            </Table>
                                        </div>
                                    </Card.Body>
                                </Card>
                            </Col>

                            {/* Right: Selected Machine Live Detail Panel */}
                            <Col lg={7}>
                                <Card className="border-0 shadow-sm h-100">
                                    <Card.Header className="py-2 d-flex justify-content-between align-items-center flex-wrap gap-2">
                                        <div>
                                            <span className="fw-bold">
                                                {activeBayLane ? `${activeBayLane.MachineName} (${activeBayLane.MachineType})` : "Select a machine"}
                                            </span>
                                            {activeBayLane && (
                                                <span className="ms-2 small text-muted">{tr("\n                                                    Done Today: ")}{toNum(activeBayLane.CompletedTodayCount)}{tr(" • Queued: ")}{toNum(activeBayLane.QueuedStartCount)}
                                                </span>
                                            )}
                                        </div>
                                        {activeBayLane && (
                                            <div className="d-flex gap-1">
                                                <Badge bg="warning" text="dark">{activeBayDetails.incomingList.length}{tr(" Ready Input")}</Badge>
                                                <Badge bg="success">{activeBayDetails.outgoingList.length}{tr(" Finished Here")}</Badge>
                                                <Badge bg="info">{activeBayDetails.runningList.length}{tr(" Active")}</Badge>
                                            </div>
                                        )}
                                    </Card.Header>
                                    <Card.Body className="p-3" style={{ maxHeight: 560, overflowY: "auto" }}>
                                        {!activeBayLane ? (
                                            <div className="text-center py-5 text-muted small">{tr("Click any machine on the left to view its input, output, and active queue.")}</div>
                                        ) : (
                                            <>
                                                {/* Section 1: Incoming Ready */}
                                                <div className="mb-3">
                                                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-1 mb-2">
                                                        <span className="fw-bold small text-warning">
                                                            <FaBolt className="me-1" />{tr(" READY TO LOAD HERE (")}{activeBayDetails.incomingList.length})
                                                        </span>
                                                        {activeBayDetails.pickupEntries.length > 0 && (
                                                            <div className="d-flex flex-wrap gap-1">
                                                                {bayPickupFilter && (
                                                                    <Button size="sm" variant="link" className="p-0 me-1" style={{ fontSize: "0.72rem" }} onClick={() => setBayPickupFilter("")}>{tr("\n                                                                        Show All\n                                                                    ")}</Button>
                                                                )}
                                                                {activeBayDetails.pickupEntries.map(([src, cnt]) => (
                                                                    <Badge
                                                                        key={src}
                                                                        bg={bayPickupFilter === src ? "primary" : "light"}
                                                                        text={bayPickupFilter === src ? "light" : "dark"}
                                                                        className="border"
                                                                        style={{ cursor: "pointer", fontSize: "0.68rem" }}
                                                                        onClick={() => setBayPickupFilter((p) => (p === src ? "" : src))}
                                                                    >
                                                                        <FaMapMarkerAlt className="me-1 text-danger" />{tr("From ")}{src} ({cnt})
                                                                    </Badge>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                    {activeBayDetails.incomingList.length === 0 ? (
                                                        <div className="small text-muted border rounded p-2">{tr("No material waiting to load on this machine.")}</div>
                                                    ) : (
                                                        <Table hover size="sm" className="mb-0 align-middle border" style={{ fontSize: "0.78rem" }}>
                                                            <thead className="table-light">
                                                                <tr>
                                                                    <th>{tr("Job Card")}</th>
                                                                    <th>{tr("Container / Component")}</th>
                                                                    <th className="text-end">{tr("Qty")}</th>
                                                                    <th>{tr("Currently At")}</th>
                                                                    <th className="text-end">{tr("Wait")}</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {activeBayDetails.incomingList
                                                                    .filter((jc) => !bayPickupFilter || (jc.FromMachineName || "Prev M/C") === bayPickupFilter)
                                                                    .map((jc) => (
                                                                        <tr key={`bay-in-${jc.JobCardId}`} onClick={() => openRouteModal(jc)} style={{ cursor: "pointer" }}>
                                                                            <td className="fw-bold text-primary">{jc.JobCardNo}</td>
                                                                            <td>{jc.ContainerNumber} &bull; {jc.ComponentName}</td>
                                                                            <td className="text-end fw-semibold">{toNum(jc.ComponentQty)}{tr(" pcs")}</td>
                                                                            <td className="text-danger fw-semibold">{jc.FromMachineName || "Prev M/C"}</td>
                                                                            <td className="text-end"><Badge bg="warning" text="dark">{formatMins(jc.WaitingMinutes)}</Badge></td>
                                                                        </tr>
                                                                    ))}
                                                            </tbody>
                                                        </Table>
                                                    )}
                                                </div>

                                                {/* Section 2: Outgoing Ready */}
                                                <div className="mb-3">
                                                    <div className="fw-bold small text-success mb-2">
                                                        <FaArrowRight className="me-1" />{tr(" FINISHED HERE → MOVE TO NEXT (")}{activeBayDetails.outgoingList.length})
                                                    </div>
                                                    {activeBayDetails.outgoingList.length === 0 ? (
                                                        <div className="small text-muted border rounded p-2">{tr("No finished stock waiting pickup at this machine.")}</div>
                                                    ) : (
                                                        <Table hover size="sm" className="mb-0 align-middle border" style={{ fontSize: "0.78rem" }}>
                                                            <thead className="table-light">
                                                                <tr>
                                                                    <th>{tr("Job Card")}</th>
                                                                    <th>{tr("Container / Component")}</th>
                                                                    <th className="text-end">{tr("Qty")}</th>
                                                                    <th>{tr("Next Machine")}</th>
                                                                    <th className="text-end">{tr("Wait")}</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {activeBayDetails.outgoingList.map((jc) => (
                                                                    <tr key={`bay-out-${jc.JobCardId}`} onClick={() => openRouteModal(jc)} style={{ cursor: "pointer" }}>
                                                                        <td className="fw-bold text-primary">{jc.JobCardNo}</td>
                                                                        <td>{jc.ContainerNumber} &bull; {jc.ComponentName}</td>
                                                                        <td className="text-end fw-semibold">{toNum(jc.ComponentQty)}{tr(" pcs")}</td>
                                                                        <td className="fw-semibold">&rarr; {jc.NextMachineName || "-"}</td>
                                                                        <td className="text-end"><Badge bg="success">{formatMins(jc.WaitingMinutes)}</Badge></td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </Table>
                                                    )}
                                                </div>

                                                {/* Section 3: Currently On Machine */}
                                                <div>
                                                    <div className="fw-bold small text-info mb-2">
                                                        <FaPlayCircle className="me-1" />{tr(" CURRENTLY ON MACHINE (")}{activeBayDetails.runningList.length})
                                                    </div>
                                                    {activeBayDetails.runningList.length === 0 ? (
                                                        <div className="small text-muted border rounded p-2">{tr("Machine Idle / Free")}</div>
                                                    ) : (
                                                        <Table hover size="sm" className="mb-0 align-middle border" style={{ fontSize: "0.78rem" }}>
                                                            <thead className="table-light">
                                                                <tr>
                                                                    <th>{tr("Job Card")}</th>
                                                                    <th>{tr("Container / Component")}</th>
                                                                    <th>{tr("Next Machine")}</th>
                                                                    <th className="text-end">{tr("Elapsed")}</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {activeBayDetails.runningList.map((jc) => (
                                                                    <tr key={`bay-run-${jc.JobCardId}`} onClick={() => openRouteModal(jc)} style={{ cursor: "pointer" }}>
                                                                        <td className="fw-bold text-primary">{jc.JobCardNo}</td>
                                                                        <td>{jc.ContainerNumber} &bull; {jc.ComponentName} ({toNum(jc.ComponentQty)})</td>
                                                                        <td className="text-muted">{jc.NextMachineName || "Last Step"}</td>
                                                                        <td className="text-end">
                                                                            <Badge bg={jc.FlowStatus === "PAUSED" ? "secondary" : "info"}>
                                                                                {jc.FlowStatus === "PAUSED" ? tr("Paused") : formatMins(jc.RunningElapsedMins)}
                                                                            </Badge>
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </Table>
                                                    )}
                                                </div>
                                            </>
                                        )}
                                    </Card.Body>
                                </Card>
                            </Col>
                        </Row>
                    )}

                    {/* =========================================================
                        TAB 3: INTERACTIVE REACTFLOW MACHINE-TO-MACHINE GRAPH
                        ========================================================= */}
                    {activeTab === "graph" && (
                        <Card className="border-0 shadow-sm">
                            <Card.Header className="py-2 d-flex justify-content-between align-items-center flex-wrap gap-2">
                                <span className="fw-bold small">{tr("\n                                    Machine-to-Machine Flow — Orange/Red Animated Links Show Waiting Material\n                                ")}</span>
                                <span className="small text-muted">{tr("Click a machine node to filter Dispatch")}</span>
                            </Card.Header>
                            <Card.Body className="p-0" style={{ height: 600 }}>
                                {flowGraph.nodes.length === 0 ? (
                                    <div className="text-center py-5 text-muted">{tr("No active machine links for current filter.")}</div>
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
                        TAB 4: SHARP THEME-AWARE LOAD & LIFECYCLE CHARTS
                        ========================================================= */}
                    {activeTab === "charts" && (
                        <Row className="g-3">
                            <Col lg={7}>
                                <Card className="border-0 shadow-sm h-100">
                                    <Card.Header className="py-2 d-flex justify-content-between align-items-center">
                                        <span className="fw-bold small">{tr("Machine-Wise Queue (Ready / Running / Paused / Queued)")}</span>
                                        <span className="small text-muted">{tr("Top 14 active machines")}</span>
                                    </Card.Header>
                                    <Card.Body className="p-2">
                                        <ReactApexChart
                                            options={machineLoadChart.options}
                                            series={machineLoadChart.series}
                                            type="bar"
                                            height={340}
                                        />
                                    </Card.Body>
                                </Card>
                            </Col>
                            <Col lg={5}>
                                <Card className="border-0 shadow-sm h-100">
                                    <Card.Header className="py-2 fw-bold small">{tr("\n                                        Job Cards by Urgency & Flow State\n                                    ")}</Card.Header>
                                    <Card.Body className="p-2">
                                        <ReactApexChart
                                            options={lifecycleSummaryChart.options}
                                            series={lifecycleSummaryChart.series}
                                            type="bar"
                                            height={340}
                                        />
                                    </Card.Body>
                                </Card>
                            </Col>
                        </Row>
                    )}
                </>
            )}

            {/* =================================================================
                MODAL LEVEL 2: SEQUENTIAL JOB CARD ROUTE TIMELINE TABLE
                ================================================================= */}
            <Modal
                show={routeModalOpen}
                onHide={() => setRouteModalOpen(false)}
                size="xl"
                dialogClassName="mfm-wide-modal"
                contentClassName={isDark ? "mfm-dark-modal" : "mfm-light-modal"}
                centered
                scrollable
            >
                <Modal.Header closeButton className="bg-dark text-white py-2 px-3">
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                        <h5 className="mb-0 fw-bold text-white">{routeHeader?.JobCardNo || "Job Card Route"}</h5>
                        {routeHeader && (
                            <Badge bg="info" text="dark">
                                {routeHeader.ContainerNumber} &bull; {routeHeader.CategoryCode}
                            </Badge>
                        )}
                    </div>
                </Modal.Header>
                <Modal.Body>
                    {routeLoading ? (
                        <div className="text-center py-5"><Spinner animation="border" variant="warning" /></div>
                    ) : (
                        <>
                            {routeHeader && (
                                <div className="d-flex flex-wrap gap-2 mb-3">
                                    <div className="px-3 py-1 border rounded small">
                                        <span className="text-muted">{tr("Item:")}</span> <strong>{routeHeader.ItemCode} &mdash; {routeHeader.ItemName}</strong>
                                    </div>
                                    <div className="px-3 py-1 border rounded small">
                                        <span className="text-muted">{tr("Component:")}</span> <strong className="text-primary">{routeHeader.ComponentName} ({toNum(routeHeader.ComponentQty)}{tr(" pcs)")}</strong>
                                    </div>
                                    <div className="px-3 py-1 border rounded small">
                                        <span className="text-muted">{tr("Last Stop:")}</span> <strong>{formatDateTime(routeHeader.LastCompletedAt)}</strong>
                                    </div>
                                    <div className="px-3 py-1 border rounded small">
                                        <span className="text-muted">{tr("Wait Since Stop:")}</span> <strong className="text-warning">{formatMins(routeHeader.WaitingMinutes)}</strong>
                                    </div>
                                </div>
                            )}

                            <div className="table-responsive border rounded">
                                <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem" }}>
                                    <thead className="table-light">
                                        <tr>
                                            <th>{tr("Step #")}</th>
                                            <th>{tr("Machine")}</th>
                                            <th>{tr("Status")}</th>
                                            <th>{tr("Start Time")}</th>
                                            <th>{tr("End Time")}</th>
                                            <th className="text-end">{tr("Duration")}</th>
                                            <th>{tr("Operator")}</th>
                                            <th>{tr("Notes / Availability")}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {routeOps.map((op) => {
                                            const isReadyNext = op.StepState === "READY_NEXT";
                                            const isRunning = op.StepState === "RUNNING";
                                            const isDone = op.StepState === "DONE";
                                            const isBypassed = op.StepState === "BYPASSED";
                                            const isPaused = op.StepState === "PAUSED";
                                            return (
                                                <tr
                                                    key={op.JCMLId}
                                                    style={{
                                                        borderLeft: `4px solid ${
                                                            isReadyNext ? "#f59e0b"
                                                                : isRunning ? "#0ea5e9"
                                                                    : isDone ? "#16a34a"
                                                                        : isPaused ? "#f97316"
                                                                            : isBypassed ? "#94a3b8" : "#475569"
                                                        }`
                                                    }}
                                                >
                                                    <td><Badge bg="dark">#{op.Series}</Badge></td>
                                                    <td className="fw-bold">{op.MachineName}</td>
                                                    <td>
                                                        {isReadyNext && (
                                                            <Badge bg="warning" text="dark" className="mfm-blink-pill">
                                                                <FaBolt className="me-1" />{tr("READY NEXT\n                                                            ")}</Badge>
                                                        )}
                                                        {isRunning && <Badge bg="info"><FaPlayCircle className="me-1" />{tr("RUNNING")}</Badge>}
                                                        {isDone && <Badge bg="success"><FaCheckCircle className="me-1" />{tr("DONE")}</Badge>}
                                                        {isPaused && <Badge bg="warning" text="dark"><FaPauseCircle className="me-1" />{tr("PAUSED")}</Badge>}
                                                        {isBypassed && <Badge bg="secondary"><FaForward className="me-1" />{tr("BYPASSED")}</Badge>}
                                                        {op.StepState === "PENDING" && <Badge bg="light" text="dark" className="border">{tr("PENDING")}</Badge>}
                                                    </td>
                                                    <td className="small">{formatDateTime(op.StartTime)}</td>
                                                    <td className="small">{formatDateTime(op.EndTime)}</td>
                                                    <td className="text-end fw-semibold text-primary">
                                                        {toNum(op.ElapsedMinutes) > 0 ? formatMins(op.ElapsedMinutes) : "-"}
                                                    </td>
                                                    <td className="small">{op.UserName || "-"}</td>
                                                    <td className="small">
                                                        {isReadyNext ? (
                                                            op.EngagedByJobCardNo ? (
                                                                <span className="text-danger fw-bold">{tr("Busy by ")}{op.EngagedByJobCardNo}</span>
                                                            ) : (
                                                                <span className="text-success fw-bold">{tr("Free — Ready to Scan & Start")}</span>
                                                            )
                                                        ) : isBypassed && op.BypassReason ? (
                                                            <span className="text-warning">{op.BypassReason}</span>
                                                        ) : isPaused && op.CurrentPauseReason ? (
                                                            <span className="text-warning">{op.CurrentPauseReason}</span>
                                                        ) : (
                                                            <span className="text-muted">-</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </Table>
                            </div>
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer className="py-2">
                    {canEdit && routeHeader?.JobCardId && (
                        <Button
                            variant="primary"
                            size="sm"
                            onClick={() => setLineEditor({ open: true, jobCardId: routeHeader.JobCardId, title: `${routeHeader.JobCardNo || ""} — Edit Quantities & Scans` })}
                        >
                            <FaEdit className="me-1" />{tr("Edit Quantities / Dates / Steps")}
                        </Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => setRouteModalOpen(false)}>{tr("Close")}</Button>
                </Modal.Footer>
            </Modal>

            <JobCardLineEditorModal
                isOpen={lineEditor.open}
                toggle={() => setLineEditor((p) => ({ ...p, open: false }))}
                jobCardId={lineEditor.jobCardId}
                title={lineEditor.title}
                canEdit={canEdit}
                onSaved={async () => {
                    await fetchBoard(true);
                    if (routeModalOpen && routeHeader?.JobCardId) {
                        await openRouteModal({ JobCardId: routeHeader.JobCardId });
                    }
                }}
            />
        </div>
    );
};

export default MachineFlowMonitor;
