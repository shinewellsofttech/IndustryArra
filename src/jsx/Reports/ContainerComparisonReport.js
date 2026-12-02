import React, { useState, useEffect, useMemo, useCallback, useRef, useContext } from "react";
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
import ReactApexChart from "react-apexcharts";
import axios from "axios";
import * as XLSX from "xlsx";
import {
    FaSync,
    FaSearch,
    FaFileExcel,
    FaBoxes,
    FaCheckCircle,
    FaExclamationTriangle,
    FaClock,
    FaChartBar,
    FaProjectDiagram,
    FaArrowRight,
    FaArrowLeft,
    FaCogs,
    FaListUl,
    FaCalendarAlt,
    FaEye,
    FaCodeBranch,
    FaCompressArrowsAlt,
    FaInfoCircle
} from "react-icons/fa";
import { API_WEB_URLS } from "../../constants/constAPI";
import { ThemeContext } from "../../context/ThemeContext";
import usePagePermissions from "../../helpers/usePagePermissions";

/* ============================================================================
   Shared Formatting & Status Helpers
   ============================================================================ */
const formatDate = (val) => {
    if (!val) return "-";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
    const day = String(d.getDate()).padStart(2, "0");
    const mon = String(d.getMonth() + 1).padStart(2, "0");
    return `${day}-${mon}-${d.getFullYear()}`;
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

const formatDurationMins = (minsVal) => {
    if (minsVal === null || minsVal === undefined || Number.isNaN(Number(minsVal))) return "-";
    const m = Math.max(0, Math.round(Number(minsVal)));
    if (m === 0) return "0m";
    const d = Math.floor(m / 1440);
    const h = Math.floor((m % 1440) / 60);
    const remM = m % 60;
    const parts = [];
    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    if (remM > 0 || parts.length === 0) parts.push(`${remM}m`);
    return parts.join(" ");
};

const toNum = (v, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
};

const HEALTH_META = {
    COMPLETED: { label: "Completed", bg: "#16a34a", softBg: "#dcfce7", text: "#15803d", variant: "success" },
    COMPLETED_ON_TIME: { label: "Done On Time", bg: "#16a34a", softBg: "#dcfce7", text: "#15803d", variant: "success" },
    COMPLETED_DELAYED: { label: "Done (Late)", bg: "#ca8a04", softBg: "#fef9c3", text: "#a16207", variant: "warning" },
    ON_TRACK: { label: "On Track", bg: "#0284c7", softBg: "#e0f2fe", text: "#0369a1", variant: "info" },
    IN_PROGRESS: { label: "In Progress", bg: "#0284c7", softBg: "#e0f2fe", text: "#0369a1", variant: "info" },
    AT_RISK: { label: "At Risk", bg: "#d97706", softBg: "#fef3c7", text: "#b45309", variant: "warning" },
    DELAYED: { label: "Delayed", bg: "#dc2626", softBg: "#fee2e2", text: "#b91c1c", variant: "danger" },
    NOT_STARTED: { label: "Not Started", bg: "#64748b", softBg: "#f1f5f9", text: "#475569", variant: "secondary" },
    NO_PLAN: { label: "No Target Plan", bg: "#94a3b8", softBg: "#f8fafc", text: "#64748b", variant: "light" }
};

const getHealthBadge = (status) => {
    const meta = HEALTH_META[status] || HEALTH_META.NOT_STARTED;
    return (
        <span
            className="badge"
            style={{
                backgroundColor: meta.softBg,
                color: meta.text,
                border: `1px solid ${meta.bg}40`,
                fontWeight: 600,
                padding: "4px 8px",
                fontSize: "0.73rem"
            }}
        >
            {meta.label}
        </span>
    );
};

const getVariancePill = (days, prefix = "") => {
    if (days === null || days === undefined) {
        return <span className="text-muted small">No Plan</span>;
    }
    const d = Math.round(Number(days));
    if (d > 0) {
        return (
            <span className="badge bg-danger-subtle text-danger border border-danger-subtle" style={{ fontSize: "0.72rem", background: "#fee2e2", color: "#b91c1c" }}>
                {prefix}+{d}d Late
            </span>
        );
    }
    if (d < 0) {
        return (
            <span className="badge" style={{ fontSize: "0.72rem", background: "#dcfce7", color: "#15803d" }}>
                {prefix}{Math.abs(d)}d Early
            </span>
        );
    }
    return (
        <span className="badge" style={{ fontSize: "0.72rem", background: "#e0f2fe", color: "#0369a1" }}>
            {prefix}On Time
        </span>
    );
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
   Main Component
   ============================================================================ */
const ContainerComparisonReport = () => {
    const { canView } = usePagePermissions("ContainerComparisonReport");
    const themeCtx = useContext(ThemeContext);
    const isDark =
        (themeCtx?.background?.value ||
            (typeof document !== "undefined" ? document.body?.getAttribute("data-theme-version") : "dark") ||
            "dark") === "dark";

    const chartFore = isDark ? "#e2e8f0" : "#334155";
    const chartGrid = isDark ? "#2e2e4a" : "#e2e8f0";

    // Level 1 Overview State
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [searchText, setSearchText] = useState("");
    const [filterMode, setFilterMode] = useState("PLANNED_OR_ACTIVE");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [healthSliceFilter, setHealthSliceFilter] = useState("");
    const [stageBottleneckFilter, setStageBottleneckFilter] = useState("");

    const [containers, setContainers] = useState([]);
    const [stageAnalytics, setStageAnalytics] = useState([]);
    const [kpis, setKpis] = useState({
        TotalContainers: 0,
        PlannedContainers: 0,
        DelayedContainers: 0,
        OnTrackContainers: 0,
        CompletedContainers: 0,
        AvgCompletionPct: 0,
        TotalBacklogQty: 0,
        TotalPlannedQty: 0
    });
    const [generatedAt, setGeneratedAt] = useState("");

    // Level 2 Modal: Container Start -> End Lifecycle
    const [containerModalOpen, setContainerModalOpen] = useState(false);
    const [containerLoading, setContainerLoading] = useState(false);
    const [selectedContainer, setSelectedContainer] = useState(null);
    const [containerHeader, setContainerHeader] = useState(null);
    const [containerStages, setContainerStages] = useState([]);
    const [containerItems, setContainerItems] = useState([]);
    const [containerActiveTab, setContainerActiveTab] = useState("pipeline");

    // Level 2B Modal: Single Item 13-Stage Timeline (inside Container Modal)
    const [itemModalOpen, setItemModalOpen] = useState(false);
    const [itemLoading, setItemLoading] = useState(false);
    const [selectedItem, setSelectedItem] = useState(null);
    const [itemStages, setItemStages] = useState([]);

    // Level 3 Modal: Stage Breakdown (inside Container / Item Modal)
    const [stageModalOpen, setStageModalOpen] = useState(false);
    const [stageLoading, setStageLoading] = useState(false);
    const [selectedStage, setSelectedStage] = useState(null);
    const [stageItemBreakdown, setStageItemBreakdown] = useState([]);
    const [stageFloorLogs, setStageFloorLogs] = useState([]);
    const [stageFilterItemId, setStageFilterItemId] = useState(null);

    // Level 4 Modal: Granular Machine / Component / Batch Floor Logs
    const [logsModalOpen, setLogsModalOpen] = useState(false);
    const [logsFilterItem, setLogsFilterItem] = useState(null);
    const [logsSearch, setLogsSearch] = useState("");

    /* ------------------------------------------------------------------------
       API Calls
       ------------------------------------------------------------------------ */
    const fetchSummary = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const { userId, token } = getAuth();
            const params = new URLSearchParams();
            if (searchText.trim()) params.set("search", searchText.trim());
            if (filterMode) params.set("filterMode", filterMode);
            if (fromDate) params.set("fromDate", fromDate);
            if (toDate) params.set("toDate", toDate);
            params.set("topN", "200");

            const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.CONTAINER_COMPARISON_SUMMARY}/${userId}/token?${params.toString()}`;
            const res = await axios.get(url, {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });

            const ok = res.data?.success || res.data?.Success;
            const data = res.data?.data || res.data?.Data || {};
            if (!ok) {
                setError(res.data?.message || res.data?.Message || "Failed to load report.");
                return;
            }
            setContainers(data.containers || data.Containers || []);
            setStageAnalytics(data.stageAnalytics || data.StageAnalytics || []);
            setKpis(data.kpis || data.Kpis || {});
            setGeneratedAt(data.generatedAt || data.GeneratedAt || "");
        } catch (err) {
            setError(err?.response?.data?.message || err?.message || "Unable to load comparison report.");
        } finally {
            setLoading(false);
        }
    }, [searchText, filterMode, fromDate, toDate]);

    useEffect(() => {
        if (canView) {
            fetchSummary();
        } else {
            setLoading(false);
        }
    }, [fetchSummary, canView]);

    const openContainerModal = async (containerRow) => {
        if (!containerRow) return;
        const cId = containerRow.ContainerId ?? containerRow.containerId;
        setSelectedContainer(containerRow);
        setContainerModalOpen(true);
        setContainerActiveTab("pipeline");
        setContainerLoading(true);
        setContainerHeader(null);
        setContainerStages([]);
        setContainerItems([]);
        try {
            const { userId, token } = getAuth();
            const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.CONTAINER_COMPARISON_TIMELINE}/${userId}/token/${cId}`;
            const res = await axios.get(url, {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            const data = res.data?.data || res.data?.Data || {};
            setContainerHeader(data.header || data.Header || null);
            setContainerStages(data.stages || data.Stages || []);
            setContainerItems(data.items || data.Items || []);
        } catch (err) {
            setError(err?.message || "Error loading container lifecycle timeline.");
        } finally {
            setContainerLoading(false);
        }
    };

    const openItemModal = async (itemRow) => {
        const cId = containerHeader?.ContainerId || selectedContainer?.ContainerId;
        const cLId = itemRow?.ContainerLId ?? itemRow?.containerLId;
        if (!cId || !cLId) return;
        setSelectedItem(itemRow);
        setItemModalOpen(true);
        setItemLoading(true);
        setItemStages([]);
        try {
            const { userId, token } = getAuth();
            const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.CONTAINER_COMPARISON_ITEM_TIMELINE}/${userId}/token/${cId}/${cLId}`;
            const res = await axios.get(url, {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            const data = res.data?.data || res.data?.Data || {};
            setItemStages(data.stages || data.Stages || []);
        } catch (err) {
            setError(err?.message || "Error loading item timeline.");
        } finally {
            setItemLoading(false);
        }
    };

    const openStageModal = async (stageRow, optionalContainerLId = null) => {
        const cId = containerHeader?.ContainerId || selectedContainer?.ContainerId;
        const deptId = stageRow?.DepartmentId ?? stageRow?.departmentId;
        if (!cId || !deptId) return;
        setSelectedStage(stageRow);
        setStageFilterItemId(optionalContainerLId);
        setStageModalOpen(true);
        setStageLoading(true);
        setStageItemBreakdown([]);
        setStageFloorLogs([]);
        try {
            const { userId, token } = getAuth();
            const qs = optionalContainerLId ? `?containerLId=${optionalContainerLId}` : "";
            const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.CONTAINER_COMPARISON_STAGE_DETAIL}/${userId}/token/${cId}/${deptId}${qs}`;
            const res = await axios.get(url, {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            const data = res.data?.data || res.data?.Data || {};
            setStageItemBreakdown(data.itemBreakdown || data.ItemBreakdown || []);
            setStageFloorLogs(data.floorLogs || data.FloorLogs || []);
        } catch (err) {
            setError(err?.message || "Error loading stage detail.");
        } finally {
            setStageLoading(false);
        }
    };

    const openLogsModal = (itemRowOrNull) => {
        setLogsFilterItem(itemRowOrNull);
        setLogsSearch("");
        setLogsModalOpen(true);
    };

    const openStageModalRef = useRef(openStageModal);
    openStageModalRef.current = openStageModal;

    const openContainerModalRef = useRef(openContainerModal);
    openContainerModalRef.current = openContainerModal;

    /* ------------------------------------------------------------------------
       Filtered Containers (Client-side interactive slice/bottleneck filtering)
       ------------------------------------------------------------------------ */
    const visibleContainers = useMemo(() => {
        return containers.filter((c) => {
            if (healthSliceFilter && c.HealthStatus !== healthSliceFilter) {
                return false;
            }
            if (stageBottleneckFilter && c.BottleneckStageName !== stageBottleneckFilter && c.CurrentStageName !== stageBottleneckFilter) {
                return false;
            }
            return true;
        });
    }, [containers, healthSliceFilter, stageBottleneckFilter]);

    /* ------------------------------------------------------------------------
       Level 1 Charts Configuration
       ------------------------------------------------------------------------ */
    const stageBottleneckChart = useMemo(() => {
        const cats = stageAnalytics.map((s) => `${s.DepartmentSequence}. ${s.DepartmentName}`);
        const avgPctSeries = stageAnalytics.map((s) => toNum(s.AvgCompletionPct));
        const delayedCntSeries = stageAnalytics.map((s) => toNum(s.DelayedContainersCount));

        return {
            series: [
                { name: "Avg Completion %", type: "column", data: avgPctSeries },
                { name: "Delayed Containers", type: "line", data: delayedCntSeries }
            ],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: {
                    height: 290,
                    type: "line",
                    background: "transparent",
                    foreColor: chartFore,
                    toolbar: { show: false },
                    events: {
                        dataPointSelection: (_evt, _ctx, cfg) => {
                            const st = stageAnalytics[cfg.dataPointIndex];
                            if (st) {
                                setStageBottleneckFilter((prev) =>
                                    prev === st.DepartmentName ? "" : st.DepartmentName
                                );
                            }
                        }
                    }
                },
                grid: { borderColor: chartGrid },
                stroke: { width: [0, 3], curve: "smooth" },
                colors: ["#0ea5e9", "#ef4444"],
                plotOptions: {
                    bar: { borderRadius: 4, columnWidth: "56%" }
                },
                dataLabels: { enabled: false },
                xaxis: {
                    categories: cats,
                    labels: { rotate: -35, style: { fontSize: "11px", colors: chartFore } }
                },
                yaxis: [
                    {
                        title: { text: "Avg Completion %", style: { color: chartFore } },
                        labels: { style: { colors: chartFore } },
                        min: 0,
                        max: 100
                    },
                    {
                        opposite: true,
                        title: { text: "Delayed Containers", style: { color: chartFore } },
                        labels: { style: { colors: chartFore } },
                        min: 0,
                        forceNiceScale: true
                    }
                ],
                tooltip: { theme: isDark ? "dark" : "light", shared: true, intersect: false },
                legend: { position: "top", labels: { colors: chartFore } }
            }
        };
    }, [stageAnalytics, isDark, chartFore, chartGrid]);

    const healthDonutChart = useMemo(() => {
        const order = ["DELAYED", "AT_RISK", "ON_TRACK", "COMPLETED", "COMPLETED_DELAYED", "NOT_STARTED", "NO_PLAN"];
        const counts = {};
        containers.forEach((c) => {
            const st = c.HealthStatus || "NOT_STARTED";
            counts[st] = (counts[st] || 0) + 1;
        });
        const keys = order.filter((k) => counts[k] > 0);
        return {
            keys,
            series: keys.map((k) => counts[k]),
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: {
                    type: "donut",
                    background: "transparent",
                    foreColor: chartFore,
                    events: {
                        dataPointSelection: (_evt, _ctx, cfg) => {
                            const key = keys[cfg.dataPointIndex];
                            if (key) {
                                setHealthSliceFilter((prev) => (prev === key ? "" : key));
                            }
                        }
                    }
                },
                labels: keys.map((k) => (HEALTH_META[k]?.label || k)),
                colors: keys.map((k) => (HEALTH_META[k]?.bg || "#94a3b8")),
                legend: { position: "bottom", fontSize: "12px", labels: { colors: chartFore } },
                dataLabels: { enabled: true },
                tooltip: { theme: isDark ? "dark" : "light" },
                plotOptions: {
                    pie: {
                        donut: {
                            size: "62%",
                            labels: {
                                show: true,
                                name: { show: true, color: chartFore },
                                value: { show: true, color: isDark ? "#ffffff" : "#0f172a" },
                                total: {
                                    show: true,
                                    label: "Containers",
                                    color: chartFore,
                                    formatter: () => String(containers.length)
                                }
                            }
                        }
                    }
                }
            }
        };
    }, [containers, isDark, chartFore]);

    const containerRankingChart = useMemo(() => {
        const top = visibleContainers.slice(0, 12);
        return {
            series: [
                {
                    name: "Overall Progress %",
                    data: top.map((c) => toNum(c.OverallCompletionPct))
                }
            ],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: {
                    type: "bar",
                    height: 290,
                    background: "transparent",
                    foreColor: chartFore,
                    toolbar: { show: false },
                    events: {
                        dataPointSelection: (_evt, _ctx, cfg) => {
                            const row = top[cfg.dataPointIndex];
                            if (row) openContainerModalRef.current(row);
                        }
                    }
                },
                grid: { borderColor: chartGrid },
                plotOptions: {
                    bar: {
                        horizontal: true,
                        borderRadius: 4,
                        distributed: true,
                        barHeight: "62%"
                    }
                },
                colors: top.map((c) => HEALTH_META[c.HealthStatus]?.bg || "#3b82f6"),
                dataLabels: {
                    enabled: true,
                    formatter: (val) => `${val}%`,
                    style: { fontSize: "11px" }
                },
                xaxis: {
                    categories: top.map((c) => `${c.ContainerNumber}${c.DelayedStagesCount > 0 ? ` (${c.DelayedStagesCount} delayed)` : ""}`),
                    min: 0,
                    max: 100,
                    labels: { style: { colors: chartFore } }
                },
                yaxis: {
                    labels: { style: { colors: chartFore } }
                },
                legend: { show: false },
                tooltip: {
                    theme: isDark ? "dark" : "light",
                    y: {
                        formatter: (val, opts) => {
                            const row = top[opts.dataPointIndex];
                            return `${val}% | Backlog: ${toNum(row?.TotalBacklogQty)} pcs`;
                        }
                    }
                }
            }
        };
    }, [visibleContainers, isDark, chartFore, chartGrid]);

    /* ------------------------------------------------------------------------
       Level 2 Container Modal Gantt & Variance Charts
       ------------------------------------------------------------------------ */
    const containerGanttChart = useMemo(() => {
        const plannedPoints = [];
        const actualPoints = [];
        const nowMs = Date.now();

        containerStages.forEach((st) => {
            const label = `${st.DepartmentSequence}. ${st.DepartmentName}`;
            if (st.PlanStart) {
                const pStart = new Date(st.PlanStart).getTime();
                const pEndRaw = st.PlanEnd ? new Date(st.PlanEnd).getTime() : pStart;
                const pEnd = pEndRaw <= pStart ? pStart + 86400000 : pEndRaw + 86400000;
                plannedPoints.push({
                    x: label,
                    y: [pStart, pEnd],
                    fillColor: "#6366f1"
                });
            }
            if (st.ActualStart) {
                const aStart = new Date(st.ActualStart).getTime();
                const aEndRaw = st.ActualEnd
                    ? new Date(st.ActualEnd).getTime()
                    : (st.LastActivityDate ? new Date(st.LastActivityDate).getTime() : nowMs);
                const aEnd = aEndRaw <= aStart ? aStart + 43200000 : aEndRaw;
                const aColor =
                    st.StageStatus === "COMPLETED_ON_TIME"
                        ? "#16a34a"
                        : st.StageStatus === "DELAYED" || st.StageStatus === "COMPLETED_DELAYED"
                            ? "#ef4444"
                            : "#f59e0b";
                actualPoints.push({
                    x: label,
                    y: [aStart, aEnd],
                    fillColor: aColor
                });
            }
        });

        return {
            hasDates: plannedPoints.length > 0 || actualPoints.length > 0,
            series: [
                { name: "Planned Window", data: plannedPoints },
                { name: "Actual Window", data: actualPoints }
            ],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: {
                    type: "rangeBar",
                    height: 430,
                    background: "transparent",
                    foreColor: chartFore,
                    toolbar: { show: true },
                    events: {
                        dataPointSelection: (_evt, _ctx, cfg) => {
                            const sSeries = cfg.w.config.series[cfg.seriesIndex];
                            const pt = sSeries?.data?.[cfg.dataPointIndex];
                            if (pt?.x) {
                                const seqNum = parseInt(String(pt.x).split(".")[0], 10);
                                const found = containerStages.find((s) => s.DepartmentSequence === seqNum);
                                if (found) openStageModalRef.current(found);
                            }
                        }
                    }
                },
                grid: { borderColor: chartGrid },
                plotOptions: {
                    bar: {
                        horizontal: true,
                        rangeBarGroupRows: false,
                        barHeight: "72%"
                    }
                },
                colors: ["#6366f1", "#10b981"],
                fill: { type: "solid", opacity: 0.88 },
                xaxis: { type: "datetime", labels: { style: { colors: chartFore } } },
                yaxis: { labels: { style: { colors: chartFore } } },
                legend: { position: "top", labels: { colors: chartFore } },
                tooltip: {
                    theme: isDark ? "dark" : "light",
                    custom: ({ seriesIndex, dataPointIndex, w }) => {
                        const pt = w.config.series[seriesIndex]?.data?.[dataPointIndex];
                        if (!pt) return "";
                        const sName = w.config.series[seriesIndex].name;
                        const d1 = formatDate(pt.y[0]);
                        const d2 = formatDate(pt.y[1]);
                        return `<div style="padding:8px 10px;font-size:12px;"><strong>${pt.x}</strong><br/>${sName}: ${d1} &rarr; ${d2}<br/><span style="opacity:0.75">Click bar for Item Breakdown</span></div>`;
                    }
                }
            }
        };
    }, [containerStages, isDark, chartFore, chartGrid]);

    const containerDaysBarChart = useMemo(() => {
        const cats = containerStages.map((s) => `${s.DepartmentSequence}. ${s.DepartmentName}`);
        return {
            series: [
                { name: "Planned Days", type: "column", data: containerStages.map((s) => toNum(s.PlannedDays)) },
                { name: "Actual Days", type: "column", data: containerStages.map((s) => toNum(s.ActualDurationDays)) },
                { name: "Completion %", type: "line", data: containerStages.map((s) => toNum(s.CompletionPct)) }
            ],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: {
                    height: 330,
                    type: "line",
                    background: "transparent",
                    foreColor: chartFore,
                    toolbar: { show: false },
                    events: {
                        dataPointSelection: (_evt, _ctx, cfg) => {
                            const st = containerStages[cfg.dataPointIndex];
                            if (st) openStageModalRef.current(st);
                        }
                    }
                },
                grid: { borderColor: chartGrid },
                colors: ["#64748b", "#0ea5e9", "#16a34a"],
                stroke: { width: [0, 0, 3], curve: "smooth" },
                plotOptions: { bar: { columnWidth: "56%", borderRadius: 3 } },
                xaxis: { categories: cats, labels: { rotate: -35, style: { fontSize: "11px", colors: chartFore } } },
                yaxis: [
                    { title: { text: "Days", style: { color: chartFore } }, labels: { style: { colors: chartFore } }, min: 0 },
                    { opposite: true, title: { text: "Completion %", style: { color: chartFore } }, labels: { style: { colors: chartFore } }, min: 0, max: 100 }
                ],
                legend: { position: "top", labels: { colors: chartFore } },
                tooltip: { theme: isDark ? "dark" : "light", shared: true, intersect: false }
            }
        };
    }, [containerStages, isDark, chartFore, chartGrid]);

    /* ------------------------------------------------------------------------
       Level 3 Stage Modal Item Chart
       ------------------------------------------------------------------------ */
    const stageItemsBarChart = useMemo(() => {
        return {
            series: [
                { name: "Completion %", data: stageItemBreakdown.map((r) => toNum(r.CompletionPct)) }
            ],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: {
                    type: "bar",
                    height: Math.max(200, Math.min(340, stageItemBreakdown.length * 42 + 60)),
                    background: "transparent",
                    foreColor: chartFore,
                    toolbar: { show: false },
                    events: {
                        dataPointSelection: (_evt, _ctx, cfg) => {
                            const item = stageItemBreakdown[cfg.dataPointIndex];
                            if (item) openLogsModal(item);
                        }
                    }
                },
                grid: { borderColor: chartGrid },
                plotOptions: { bar: { horizontal: true, borderRadius: 4, barHeight: "55%" } },
                colors: ["#0284c7"],
                dataLabels: { enabled: true, formatter: (val) => `${val}%` },
                xaxis: {
                    categories: stageItemBreakdown.map((r) => `${r.ItemCode || r.ContainerLId} — ${(r.ItemName || "").slice(0, 22)}`),
                    min: 0,
                    max: 100,
                    labels: { style: { colors: chartFore } }
                },
                yaxis: { labels: { style: { colors: chartFore } } },
                tooltip: { theme: isDark ? "dark" : "light" }
            }
        };
    }, [stageItemBreakdown, isDark, chartFore, chartGrid]);

    /* ------------------------------------------------------------------------
       Level 4 Floor Logs Filtered List
       ------------------------------------------------------------------------ */
    const filteredFloorLogs = useMemo(() => {
        const q = logsSearch.trim().toLowerCase();
        return stageFloorLogs.filter((log) => {
            if (logsFilterItem && Number(log.ContainerLId) !== Number(logsFilterItem.ContainerLId)) {
                return false;
            }
            if (!q) return true;
            return (
                String(log.ItemCode || "").toLowerCase().includes(q) ||
                String(log.ItemName || "").toLowerCase().includes(q) ||
                String(log.ComponentName || "").toLowerCase().includes(q) ||
                String(log.MachineName || "").toLowerCase().includes(q) ||
                String(log.EnteredByUser || "").toLowerCase().includes(q)
            );
        });
    }, [stageFloorLogs, logsFilterItem, logsSearch]);

    /* ------------------------------------------------------------------------
       Excel Exports
       ------------------------------------------------------------------------ */
    const exportSummaryExcel = () => {
        const rows = visibleContainers.map((c) => ({
            ContainerNumber: c.ContainerNumber,
            Items: c.ItemCount,
            PlannedQty: toNum(c.TotalPlannedQty),
            InspectionDate: formatDate(c.InspectionDate),
            PlanStart: formatDate(c.PlanStartDate),
            PlanEnd: formatDate(c.PlanEndDate),
            ActualStart: formatDateTime(c.ActualStartDate),
            LastOrActualEnd: formatDateTime(c.ActualEndDate),
            ScheduleVarianceDays: c.ScheduleVarianceDays ?? "No Plan",
            CompletedStages: `${c.CompletedStagesCount}/${c.TotalStagesCount}`,
            DelayedStages: c.DelayedStagesCount,
            OverallPct: toNum(c.OverallCompletionPct),
            PendingBacklogQty: toNum(c.TotalBacklogQty),
            BottleneckStage: c.BottleneckStageName || c.CurrentStageName || "-",
            OutSourceInfoDays: toNum(c.OutSourceDaysInfo),
            Health: HEALTH_META[c.HealthStatus]?.label || c.HealthStatus
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "ContainerComparison");
        XLSX.writeFile(wb, `Container_Planned_Vs_Actual_${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    const exportLogsExcel = () => {
        const rows = filteredFloorLogs.map((l) => ({
            LogType: l.LogCategory,
            ItemCode: l.ItemCode,
            ItemName: l.ItemName,
            ComponentName: l.ComponentName || "-",
            MachineName: l.MachineName || "-",
            Sequence: l.MachineSequence ?? "-",
            Qty: toNum(l.BatchQty),
            StartDate: formatDateTime(l.StartDate),
            EndDate: formatDateTime(l.EndDate),
            Duration: formatDurationMins(l.DurationMinutes),
            Completed: l.IsCompleted ? "Yes" : "In Progress",
            User: l.EnteredByUser || "-"
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "StageLogs");
        XLSX.writeFile(wb, `${selectedContainer?.ContainerNumber || "Container"}_${selectedStage?.DepartmentName || "Stage"}_Logs.xlsx`);
    };

    /* ========================================================================
       Render
       ======================================================================== */
    if (!canView) {
        return (
            <div className="container-fluid py-5">
                <Card className="border-0 shadow-sm text-center p-5">
                    <Card.Body>
                        <FaExclamationTriangle size={40} className="text-danger mb-3" />
                        <h5 className="fw-bold">Access Denied</h5>
                        <p className="text-muted mb-0">
                            You do not have permission to view Container Comparison Report. Please contact Administrator via Permission Matrix.
                        </p>
                    </Card.Body>
                </Card>
            </div>
        );
    }

    return (
        <div className={`container-fluid py-3 ccr-wrap ${isDark ? "ccr-dark" : "ccr-light"}`} style={{ minHeight: "100vh" }}>
            <style>{`
                .ccr-wide-modal { max-width: 94vw !important; width: 94vw !important; }
                @media (max-width: 991px) { .ccr-wide-modal { max-width: 98vw !important; width: 98vw !important; } }
                .ccr-light { background-color: #f8fafc; color: #0f172a; }
                .ccr-dark { background-color: #13131f; color: #e2e8f0; }
                .ccr-dark .ccr-title, .ccr-dark .text-dark, .ccr-dark-modal .text-dark { color: #f1f5f9 !important; }
                .ccr-dark .text-muted, .ccr-dark .text-secondary, .ccr-dark-modal .text-muted { color: #94a3b8 !important; }
                .ccr-dark .card, .ccr-dark-modal .card { background-color: #1e1e2f !important; color: #e2e8f0; border-color: #2f2f46 !important; }
                .ccr-dark .card-header, .ccr-dark .bg-white, .ccr-dark-modal .card-header, .ccr-dark-modal .bg-white { background-color: #232338 !important; color: #f1f5f9 !important; border-color: #2f2f46 !important; }
                .ccr-dark-modal .modal-body { background-color: #151523 !important; color: #e2e8f0 !important; }
                .ccr-dark-modal .modal-footer { background-color: #1e1e2f !important; border-top-color: #2f2f46 !important; }
                .ccr-light-modal .modal-body { background-color: #f8fafc !important; }
                .ccr-dark table, .ccr-dark-modal table { color: #e2e8f0 !important; border-color: #2f2f46 !important; }
                .ccr-dark thead.table-light th, .ccr-dark-modal thead.table-light th { background-color: #2a2a44 !important; color: #f8fafc !important; border-color: #3a3a5c !important; }
                .ccr-light thead.table-light th, .ccr-light-modal thead.table-light th { background-color: #f1f5f9 !important; color: #0f172a !important; }
                .ccr-dark tbody tr:hover td, .ccr-dark-modal tbody tr:hover td { background-color: rgba(59, 130, 246, 0.14) !important; color: #ffffff !important; }
                .ccr-dark .form-control, .ccr-dark .form-select, .ccr-dark .input-group-text,
                .ccr-dark-modal .form-control, .ccr-dark-modal .form-select, .ccr-dark-modal .input-group-text { background-color: #26263b !important; color: #f1f5f9 !important; border-color: #3a3a5c !important; }
                .ccr-dark .nav-pills, .ccr-dark-modal .nav-pills { background-color: #1e1e2f !important; }
                .ccr-dark-modal .nav-pills .nav-link:not(.active) { color: #cbd5e1 !important; }
                .ccr-dark .bg-light, .ccr-dark-modal .bg-light { background-color: #2a2a44 !important; color: #cbd5e1 !important; border-color: #3f3f60 !important; }
                .ccr-dark .apexcharts-text, .ccr-dark .apexcharts-legend-text, .ccr-dark-modal .apexcharts-text, .ccr-dark-modal .apexcharts-legend-text { fill: #e2e8f0 !important; color: #e2e8f0 !important; }
            `}</style>
            {/* Top Header & Filter Controls */}
            <Card className="border-0 shadow-sm mb-3">
                <Card.Body className="py-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                        <div>
                            <h4 className="mb-1 fw-bold d-flex align-items-center gap-2 ccr-title">
                                <FaChartBar className="text-primary" />
                                Container Lifecycle &amp; Planned vs. Actual Comparison
                            </h4>
                            <div className="text-muted small d-flex flex-wrap align-items-center gap-2">
                                <span>Start (Wood Issue) &rarr; End (Packing) across all <strong>13 reportable stages</strong></span>
                                <span className="badge bg-light text-secondary border">Outsource: Info-Only in Target Plan (No Floor Entry)</span>
                                {generatedAt && <span className="text-secondary">Updated: {generatedAt}</span>}
                            </div>
                        </div>
                        <div className="d-flex flex-wrap gap-2">
                            <Button variant="outline-success" size="sm" onClick={exportSummaryExcel} disabled={visibleContainers.length === 0}>
                                <FaFileExcel className="me-1" /> Export Excel
                            </Button>
                            <Button variant="primary" size="sm" onClick={fetchSummary} disabled={loading}>
                                <FaSync className={`me-1 ${loading ? "fa-spin" : ""}`} /> Refresh
                            </Button>
                        </div>
                    </div>

                    <Row className="g-2 align-items-end">
                        <Col md={3} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">Search Container / Item / Contract</Form.Label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-white"><FaSearch className="text-muted" /></span>
                                <Form.Control
                                    type="text"
                                    placeholder="e.g. N567, T-89, IP84..."
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter") fetchSummary(); }}
                                />
                            </div>
                        </Col>
                        <Col md={3} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">Container Scope</Form.Label>
                            <Form.Select size="sm" value={filterMode} onChange={(e) => setFilterMode(e.target.value)}>
                                <option value="PLANNED_OR_ACTIVE">Planned or Floor Active</option>
                                <option value="PLANNED">Target Plan Exists Only</option>
                                <option value="DELAYED">Delayed / Overdue Only</option>
                                <option value="RUNNING">In Progress (Running)</option>
                                <option value="COMPLETED">All 13 Stages Completed</option>
                                <option value="ALL">All Containers</option>
                            </Form.Select>
                        </Col>
                        <Col md={2} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">Plan/Activity From</Form.Label>
                            <Form.Control size="sm" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                        </Col>
                        <Col md={2} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">Plan/Activity To</Form.Label>
                            <Form.Control size="sm" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                        </Col>
                        <Col md={2} className="d-flex gap-2">
                            <Button variant="dark" size="sm" className="w-100" onClick={fetchSummary} disabled={loading}>
                                Apply Filter
                            </Button>
                            {(healthSliceFilter || stageBottleneckFilter) && (
                                <Button
                                    variant="outline-secondary"
                                    size="sm"
                                    onClick={() => {
                                        setHealthSliceFilter("");
                                        setStageBottleneckFilter("");
                                    }}
                                >
                                    Reset Chart Filter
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

            {/* Executive KPI Strip */}
            <Row className="g-3 mb-3">
                <Col xl={2} md={4} sm={6}>
                    <Card className="border-0 shadow-sm h-100" style={{ borderLeft: "4px solid #3b82f6" }}>
                        <Card.Body className="py-3">
                            <div className="text-muted small fw-semibold">Containers Tracked</div>
                            <div className="fs-4 fw-bold text-dark">{toNum(kpis.TotalContainers ?? kpis.totalContainers)}</div>
                            <div className="small text-primary">{toNum(kpis.PlannedContainers ?? kpis.plannedContainers)} with Target Plan</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xl={2} md={4} sm={6}>
                    <Card className="border-0 shadow-sm h-100" style={{ borderLeft: "4px solid #0ea5e9" }}>
                        <Card.Body className="py-3">
                            <div className="text-muted small fw-semibold">Avg 13-Stage Progress</div>
                            <div className="fs-4 fw-bold text-info">{toNum(kpis.AvgCompletionPct ?? kpis.avgCompletionPct)}%</div>
                            <ProgressBar now={toNum(kpis.AvgCompletionPct ?? kpis.avgCompletionPct)} style={{ height: 6 }} className="mt-1" variant="info" />
                        </Card.Body>
                    </Card>
                </Col>
                <Col xl={2} md={4} sm={6}>
                    <Card
                        className="border-0 shadow-sm h-100"
                        style={{ borderLeft: "4px solid #ef4444", cursor: "pointer" }}
                        onClick={() => setFilterMode((prev) => (prev === "DELAYED" ? "PLANNED_OR_ACTIVE" : "DELAYED"))}
                        title="Click to filter delayed containers"
                    >
                        <Card.Body className="py-3">
                            <div className="text-muted small fw-semibold">Delayed Containers</div>
                            <div className="fs-4 fw-bold text-danger">{toNum(kpis.DelayedContainers ?? kpis.delayedContainers)}</div>
                            <div className="small text-danger">Click to filter delayed</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xl={2} md={4} sm={6}>
                    <Card className="border-0 shadow-sm h-100" style={{ borderLeft: "4px solid #16a34a" }}>
                        <Card.Body className="py-3">
                            <div className="text-muted small fw-semibold">On Track / Running</div>
                            <div className="fs-4 fw-bold text-success">{toNum(kpis.OnTrackContainers ?? kpis.onTrackContainers)}</div>
                            <div className="small text-muted">{toNum(kpis.CompletedContainers ?? kpis.completedContainers)} fully completed</div>
                        </Card.Body>
                    </Card>
                </Col>
                <Col xl={4} md={8} sm={12}>
                    <Card className="border-0 shadow-sm h-100" style={{ borderLeft: "4px solid #f97316" }}>
                        <Card.Body className="py-3 d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-semibold">Pending Stage-Units Backlog (PCS Stages)</div>
                                <div className="fs-4 fw-bold text-warning">{toNum(kpis.TotalBacklogQty ?? kpis.totalBacklogQty).toLocaleString()} <span className="fs-6 fw-normal text-muted">pcs across active stages</span></div>
                                <div className="small text-muted">Order Qty Total: {toNum(kpis.TotalPlannedQty ?? kpis.totalPlannedQty).toLocaleString()} pcs</div>
                            </div>
                            <FaBoxes size={28} className="text-warning opacity-50" />
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            {/* Level 1 Graphical Analytics Charts */}
            <Row className="g-3 mb-3">
                <Col lg={5}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Header className="bg-white border-bottom py-2 d-flex justify-content-between align-items-center">
                            <span className="fw-bold small text-dark">13-Stage Progress &amp; Bottleneck Delays (Click Bar to Filter)</span>
                            {stageBottleneckFilter && (
                                <Badge bg="primary" style={{ cursor: "pointer" }} onClick={() => setStageBottleneckFilter("")}>
                                    {stageBottleneckFilter} &times;
                                </Badge>
                            )}
                        </Card.Header>
                        <Card.Body className="p-2">
                            {loading ? (
                                <div className="text-center py-5"><Spinner animation="border" size="sm" /></div>
                            ) : (
                                <ReactApexChart
                                    options={stageBottleneckChart.options}
                                    series={stageBottleneckChart.series}
                                    type="line"
                                    height={290}
                                />
                            )}
                        </Card.Body>
                    </Card>
                </Col>

                <Col lg={3}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Header className="bg-white border-bottom py-2 d-flex justify-content-between align-items-center">
                            <span className="fw-bold small text-dark">Schedule Health Split</span>
                            {healthSliceFilter && (
                                <Badge bg="dark" style={{ cursor: "pointer" }} onClick={() => setHealthSliceFilter("")}>
                                    {HEALTH_META[healthSliceFilter]?.label || healthSliceFilter} &times;
                                </Badge>
                            )}
                        </Card.Header>
                        <Card.Body className="p-2 d-flex align-items-center justify-content-center">
                            {loading ? (
                                <div className="text-center py-5"><Spinner animation="border" size="sm" /></div>
                            ) : healthDonutChart.series.length > 0 ? (
                                <ReactApexChart
                                    options={healthDonutChart.options}
                                    series={healthDonutChart.series}
                                    type="donut"
                                    height={280}
                                />
                            ) : (
                                <span className="text-muted small">No data</span>
                            )}
                        </Card.Body>
                    </Card>
                </Col>

                <Col lg={4}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Header className="bg-white border-bottom py-2 d-flex justify-content-between align-items-center">
                            <span className="fw-bold small text-dark">Container Progress Ranking (Click Bar to Drill-Down)</span>
                            <span className="small text-muted">Top {Math.min(12, visibleContainers.length)}</span>
                        </Card.Header>
                        <Card.Body className="p-2">
                            {loading ? (
                                <div className="text-center py-5"><Spinner animation="border" size="sm" /></div>
                            ) : visibleContainers.length > 0 ? (
                                <ReactApexChart
                                    options={containerRankingChart.options}
                                    series={containerRankingChart.series}
                                    type="bar"
                                    height={290}
                                />
                            ) : (
                                <div className="text-center py-5 text-muted small">No matching containers</div>
                            )}
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            {/* Level 1 Clickable Container Start-to-End Table */}
            <Card className="border-0 shadow-sm">
                <Card.Header className="bg-white border-bottom py-2 d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <div className="fw-bold text-dark d-flex align-items-center gap-2">
                        <FaProjectDiagram className="text-primary" />
                        Containers Planned vs. Actual Matrix ({visibleContainers.length})
                    </div>
                    <span className="small text-muted">
                        Tip: Kisi bhi Container row par click karein &rarr; 13-Stage Modal &rarr; Stage Breakdown &rarr; Floor Logs open honge
                    </span>
                </Card.Header>
                <Card.Body className="p-0">
                    {loading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" variant="primary" />
                            <div className="mt-2 text-muted small">Comparing Target Plans vs Floor Entries across 13 stages...</div>
                        </div>
                    ) : visibleContainers.length === 0 ? (
                        <div className="text-center py-5 text-muted">No containers match the current filters.</div>
                    ) : (
                        <div className="table-responsive">
                            <Table hover className="mb-0 align-middle" style={{ fontSize: "0.84rem" }}>
                                <thead className="table-light">
                                    <tr>
                                        <th>Container #</th>
                                        <th className="text-center">Items / Qty</th>
                                        <th>Insp. Date</th>
                                        <th>Planned Start &rarr; End</th>
                                        <th>Actual Start &rarr; Last Activity</th>
                                        <th className="text-center">Variance</th>
                                        <th className="text-center">Stages (13)</th>
                                        <th>Current / Bottleneck</th>
                                        <th style={{ minWidth: 140 }}>Overall %</th>
                                        <th className="text-center">Health</th>
                                        <th className="text-center">Drill-Down</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visibleContainers.map((c) => (
                                        <tr
                                            key={c.ContainerId}
                                            onClick={() => openContainerModal(c)}
                                            style={{ cursor: "pointer" }}
                                        >
                                            <td>
                                                <div className="fw-bold text-primary d-flex align-items-center gap-1">
                                                    {c.ContainerNumber}
                                                </div>
                                                <div className="d-flex gap-1 flex-wrap mt-1">
                                                    {c.HasProductionPlan ? (
                                                        <span className="badge bg-light text-primary border" style={{ fontSize: "0.68rem" }}>Planned</span>
                                                    ) : (
                                                        <span className="badge bg-light text-secondary border" style={{ fontSize: "0.68rem" }}>Unplanned</span>
                                                    )}
                                                    {toNum(c.OutSourceDaysInfo) > 0 && (
                                                        <span className="badge bg-light text-muted border" style={{ fontSize: "0.68rem" }} title="Informational only in Target Plan; no floor entry">
                                                            OutSrc Info: {c.OutSourceDaysInfo}d
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="text-center">
                                                <div className="fw-semibold">{c.ItemCount} items</div>
                                                <div className="text-muted small">{toNum(c.TotalPlannedQty)} pcs</div>
                                            </td>
                                            <td className="small">{formatDate(c.InspectionDate)}</td>
                                            <td className="small">
                                                {c.PlanStartDate ? (
                                                    <span>{formatDate(c.PlanStartDate)} <FaArrowRight className="mx-1 text-muted" size={10} /> {formatDate(c.PlanEndDate)}</span>
                                                ) : (
                                                    <span className="text-muted">Not Planned</span>
                                                )}
                                            </td>
                                            <td className="small">
                                                {c.ActualStartDate ? (
                                                    <span>{formatDate(c.ActualStartDate)} <FaArrowRight className="mx-1 text-muted" size={10} /> {formatDate(c.ActualEndDate)}</span>
                                                ) : (
                                                    <span className="text-muted">No Activity Yet</span>
                                                )}
                                            </td>
                                            <td className="text-center">{getVariancePill(c.ScheduleVarianceDays)}</td>
                                            <td className="text-center">
                                                <span className="fw-bold">{c.CompletedStagesCount}</span> / {c.TotalStagesCount}
                                                {toNum(c.DelayedStagesCount) > 0 && (
                                                    <div className="text-danger" style={{ fontSize: "0.71rem" }}>{c.DelayedStagesCount} delayed</div>
                                                )}
                                            </td>
                                            <td>
                                                {c.BottleneckStageName ? (
                                                    <span className="badge" style={{ background: "#fee2e2", color: "#b91c1c" }}>
                                                        {c.BottleneckStageName}
                                                    </span>
                                                ) : c.CurrentStageName ? (
                                                    <span className="badge" style={{ background: "#e0f2fe", color: "#0369a1" }}>
                                                        {c.CurrentStageName}
                                                    </span>
                                                ) : (
                                                    <span className="text-muted small">-</span>
                                                )}
                                            </td>
                                            <td>
                                                <div className="d-flex justify-content-between small fw-semibold mb-1">
                                                    <span>{toNum(c.OverallCompletionPct)}%</span>
                                                    <span className="text-muted">{toNum(c.TotalBacklogQty)} left</span>
                                                </div>
                                                <ProgressBar
                                                    now={toNum(c.OverallCompletionPct)}
                                                    variant={c.HealthStatus === "DELAYED" ? "danger" : c.HealthStatus === "COMPLETED" ? "success" : "info"}
                                                    style={{ height: 7 }}
                                                />
                                            </td>
                                            <td className="text-center">{getHealthBadge(c.HealthStatus)}</td>
                                            <td className="text-center" onClick={(e) => { e.stopPropagation(); openContainerModal(c); }}>
                                                <Button variant="outline-primary" size="sm" style={{ fontSize: "0.75rem" }}>
                                                    <FaEye className="me-1" /> Open Flow
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </div>
                    )}
                </Card.Body>
            </Card>

            {/* =================================================================
                MODAL LEVEL 2: CONTAINER START -> END LIFECYCLE (13 STAGES + ITEMS)
                ================================================================= */}
            <Modal
                show={containerModalOpen}
                onHide={() => setContainerModalOpen(false)}
                size="xl"
                dialogClassName="ccr-wide-modal"
                contentClassName={isDark ? "ccr-dark-modal" : "ccr-light-modal"}
                centered
                scrollable
            >
                <Modal.Header closeButton className="bg-dark text-white py-2 px-3">
                    <div className="w-100 d-flex justify-content-between align-items-center flex-wrap gap-2 pe-2">
                        <div>
                            <div className="small text-info fw-semibold">
                                Level 2 &bull; Container Start-to-End Lifecycle
                            </div>
                            <h5 className="mb-0 fw-bold text-white d-flex align-items-center gap-2">
                                <span>Container {selectedContainer?.ContainerNumber || containerHeader?.ContainerNumber}</span>
                                {containerHeader && (
                                    <Badge bg="info" text="dark" className="fs-6">
                                        {toNum(containerHeader.OverallCompletionPct)}% Complete
                                    </Badge>
                                )}
                                {toNum(containerHeader?.OutSourceDaysInfo) > 0 && (
                                    <Badge bg="secondary" title="Informational only in Target Plan; zero floor reporting">
                                        Outsource Plan Info: {containerHeader.OutSourceDaysInfo}d
                                    </Badge>
                                )}
                            </h5>
                        </div>
                        {containerHeader && (
                            <div className="d-flex flex-wrap gap-3 small text-light">
                                <span><FaCalendarAlt className="me-1" />Insp: <strong>{formatDate(containerHeader.InspectionDate)}</strong></span>
                                <span>Plan: <strong>{formatDate(containerHeader.PlanStartDate)} &rarr; {formatDate(containerHeader.PlanEndDate)}</strong></span>
                                <span>Actual: <strong>{formatDate(containerHeader.ActualStartDate)} &rarr; {formatDate(containerHeader.ActualEndDate)}</strong></span>
                            </div>
                        )}
                    </div>
                </Modal.Header>

                <Modal.Body>
                    {containerLoading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" variant="primary" />
                            <div className="mt-2 text-muted small">Loading 13-stage timeline &amp; item breakdown...</div>
                        </div>
                    ) : (
                        <>
                            {/* Container Summary Banner Cards */}
                            {containerHeader && (
                                <Row className="g-2 mb-3">
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm h-100">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">Items &amp; Total Order</div>
                                                <div className="fw-bold fs-6">{containerHeader.ItemCount} items / {toNum(containerHeader.TotalQty)} pcs</div>
                                                <div className="text-muted text-truncate" style={{ fontSize: "0.72rem" }} title={containerHeader.ContractNos || ""}>
                                                    Contracts: {containerHeader.ContractNos || "-"}
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm h-100">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">Completed Stages</div>
                                                <div className="fw-bold fs-6 text-success">
                                                    {containerHeader.CompletedStagesCount} / {containerHeader.TotalStagesCount}
                                                </div>
                                                <div className="small text-danger">{toNum(containerHeader.DelayedStagesCount)} stages delayed</div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm h-100">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">Overall Schedule Variance</div>
                                                <div className="mt-1">{getVariancePill(containerHeader.ScheduleVarianceDays)}</div>
                                                <div className="small text-muted mt-1">
                                                    {containerHeader.IsDeadlineExceeded ? "Plan exceeds Insp. Date" : "Within Insp. Window"}
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm h-100">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">Drill-Down Tip</div>
                                                <div className="small fw-semibold text-primary">
                                                    Click any Stage Card, Gantt Bar, or Item row below to inspect deeper!
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                </Row>
                            )}

                            {/* Sub-Tabs Inside Container Modal */}
                            <Nav variant="pills" activeKey={containerActiveTab} onSelect={(k) => setContainerActiveTab(k || "pipeline")} className="mb-3 bg-white p-2 rounded shadow-sm gap-2">
                                <Nav.Item>
                                    <Nav.Link eventKey="pipeline" className="py-1 px-3 small fw-semibold">
                                        <FaProjectDiagram className="me-1" /> 13-Stage Clickable Pipeline
                                    </Nav.Link>
                                </Nav.Item>
                                <Nav.Item>
                                    <Nav.Link eventKey="charts" className="py-1 px-3 small fw-semibold">
                                        <FaChartBar className="me-1" /> Gantt Timeline &amp; Variance Charts
                                    </Nav.Link>
                                </Nav.Item>
                                <Nav.Item>
                                    <Nav.Link eventKey="table" className="py-1 px-3 small fw-semibold">
                                        <FaListUl className="me-1" /> 13-Stage Comparison Table
                                    </Nav.Link>
                                </Nav.Item>
                                <Nav.Item>
                                    <Nav.Link eventKey="items" className="py-1 px-3 small fw-semibold">
                                        <FaBoxes className="me-1" /> Item-Wise Start &rarr; End ({containerItems.length})
                                    </Nav.Link>
                                </Nav.Item>
                            </Nav>

                            {/* TAB 1: Interactive 13-Stage Clickable Cards */}
                            {containerActiveTab === "pipeline" && (
                                <Row className="g-2">
                                    {containerStages.map((st) => {
                                        const pct = toNum(st.CompletionPct);
                                        const statusMeta = HEALTH_META[st.StageStatus] || HEALTH_META.NOT_STARTED;
                                        return (
                                            <Col xl={3} lg={4} md={6} key={st.DepartmentId}>
                                                <Card
                                                    className="h-100 border shadow-sm"
                                                    style={{
                                                        cursor: "pointer",
                                                        borderTop: `4px solid ${st.ColorCode || statusMeta.bg}`,
                                                        transition: "transform 0.12s ease"
                                                    }}
                                                    onClick={() => openStageModal(st)}
                                                >
                                                    <Card.Body className="p-2 d-flex flex-column justify-content-between">
                                                        <div>
                                                            <div className="d-flex justify-content-between align-items-start gap-1 mb-1">
                                                                <div className="fw-bold text-dark small">
                                                                    <span className="badge bg-dark me-1">#{st.DepartmentSequence}</span>
                                                                    {st.DepartmentName}
                                                                </div>
                                                                {getHealthBadge(st.StageStatus)}
                                                            </div>
                                                            <div className="d-flex flex-wrap gap-1 mb-2">
                                                                {st.IsParallel && (
                                                                    <span className="badge bg-info-subtle text-info border" style={{ fontSize: "0.66rem", background: "#fdf2f8", color: "#be185d" }}>
                                                                        <FaCodeBranch className="me-1" />Parallel
                                                                    </span>
                                                                )}
                                                                {st.RequiresConvergence && (
                                                                    <span className="badge" style={{ fontSize: "0.66rem", background: "#ccfbf1", color: "#0f766e" }}>
                                                                        <FaCompressArrowsAlt className="me-1" />Convergence
                                                                    </span>
                                                                )}
                                                                {st.IsMachineTracking && (
                                                                    <span className="badge bg-light text-secondary border" style={{ fontSize: "0.66rem" }}>
                                                                        <FaCogs className="me-1" />Machine/Comp
                                                                    </span>
                                                                )}
                                                            </div>

                                                            <div className="small mb-2" style={{ fontSize: "0.75rem" }}>
                                                                <div className="d-flex justify-content-between text-muted">
                                                                    <span>Plan ({toNum(st.PlannedDays)}d):</span>
                                                                    <span className="fw-semibold text-dark">
                                                                        {st.PlanStart ? `${formatDate(st.PlanStart)} → ${formatDate(st.PlanEnd)}` : "No Plan"}
                                                                    </span>
                                                                </div>
                                                                <div className="d-flex justify-content-between text-muted">
                                                                    <span>Actual ({toNum(st.ActualDurationDays)}d):</span>
                                                                    <span className="fw-semibold text-primary">
                                                                        {st.ActualStart ? `${formatDate(st.ActualStart)} → ${formatDate(st.ActualEnd || st.LastActivityDate)}` : "-"}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div>
                                                            <div className="d-flex justify-content-between align-items-center small mb-1" style={{ fontSize: "0.74rem" }}>
                                                                <span className="fw-bold">{toNum(st.CompletedUnits)} / {toNum(st.TargetUnits)} {st.UnitLabel}</span>
                                                                <span className="fw-bold">{pct}%</span>
                                                            </div>
                                                            <ProgressBar
                                                                now={pct}
                                                                variant={st.StageStatus === "DELAYED" ? "danger" : pct >= 100 ? "success" : "info"}
                                                                style={{ height: 6 }}
                                                            />
                                                            <div className="d-flex justify-content-between align-items-center mt-2 pt-1 border-top" style={{ fontSize: "0.72rem" }}>
                                                                <span>{getVariancePill(st.EndVarianceDays)}</span>
                                                                <span className="text-primary fw-semibold">
                                                                    Backlog: {toNum(st.PendingBacklog)} &rarr;
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </Card.Body>
                                                </Card>
                                            </Col>
                                        );
                                    })}
                                </Row>
                            )}

                            {/* TAB 2: Gantt & Days Variance Charts */}
                            {containerActiveTab === "charts" && (
                                <Row className="g-3">
                                    <Col xs={12}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Header className="bg-white py-2 d-flex justify-content-between align-items-center">
                                                <span className="fw-bold small">Planned vs. Actual Timeline Gantt Chart (Click Any Bar to Drill Into Stage Items &amp; Logs)</span>
                                                <span className="small text-muted">Purple: Planned Window | Green/Amber/Red: Actual Window</span>
                                            </Card.Header>
                                            <Card.Body className="p-2">
                                                {containerGanttChart.hasDates ? (
                                                    <ReactApexChart
                                                        options={containerGanttChart.options}
                                                        series={containerGanttChart.series}
                                                        type="rangeBar"
                                                        height={430}
                                                    />
                                                ) : (
                                                    <div className="text-center py-5 text-muted small">
                                                        No Planned dates or Actual timestamps recorded yet for this container.
                                                    </div>
                                                )}
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col xs={12}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Header className="bg-white py-2">
                                                <span className="fw-bold small">Planned Days vs. Actual Duration Days &amp; Stage Completion %</span>
                                            </Card.Header>
                                            <Card.Body className="p-2">
                                                <ReactApexChart
                                                    options={containerDaysBarChart.options}
                                                    series={containerDaysBarChart.series}
                                                    type="line"
                                                    height={330}
                                                />
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                </Row>
                            )}

                            {/* TAB 3: Full 13-Stage Comparison Table */}
                            {containerActiveTab === "table" && (
                                <Card className="border-0 shadow-sm">
                                    <Card.Body className="p-0">
                                        <div className="table-responsive">
                                            <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem" }}>
                                                <thead className="table-light">
                                                    <tr>
                                                        <th>Seq</th>
                                                        <th>Department Stage</th>
                                                        <th className="text-center">Plan Days</th>
                                                        <th>Plan Window</th>
                                                        <th className="text-center">Actual Days</th>
                                                        <th>Actual Start &rarr; End/Last</th>
                                                        <th className="text-center">Start Var</th>
                                                        <th className="text-center">End Var</th>
                                                        <th className="text-end">Done / Target</th>
                                                        <th className="text-end">Backlog</th>
                                                        <th className="text-center">%</th>
                                                        <th className="text-center">Status</th>
                                                        <th className="text-center">Logs</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {containerStages.map((st) => (
                                                        <tr key={st.DepartmentId} onClick={() => openStageModal(st)} style={{ cursor: "pointer" }}>
                                                            <td className="fw-bold">#{st.DepartmentSequence}</td>
                                                            <td>
                                                                <span className="fw-semibold text-primary">{st.DepartmentName}</span>
                                                                <div className="small text-muted" style={{ fontSize: "0.7rem" }}>{st.PlanningStageKey} &bull; {st.DataSource}</div>
                                                            </td>
                                                            <td className="text-center">{toNum(st.PlannedDays)}d</td>
                                                            <td className="small">{st.PlanStart ? `${formatDate(st.PlanStart)} → ${formatDate(st.PlanEnd)}` : "-"}</td>
                                                            <td className="text-center">{toNum(st.ActualDurationDays)}d</td>
                                                            <td className="small">{st.ActualStart ? `${formatDate(st.ActualStart)} → ${formatDate(st.ActualEnd || st.LastActivityDate)}` : "-"}</td>
                                                            <td className="text-center">{getVariancePill(st.StartVarianceDays)}</td>
                                                            <td className="text-center">{getVariancePill(st.EndVarianceDays)}</td>
                                                            <td className="text-end">{toNum(st.CompletedUnits)} / {toNum(st.TargetUnits)} {st.UnitLabel}</td>
                                                            <td className="text-end fw-semibold text-danger">{toNum(st.PendingBacklog)}</td>
                                                            <td className="text-center fw-bold">{toNum(st.CompletionPct)}%</td>
                                                            <td className="text-center">{getHealthBadge(st.StageStatus)}</td>
                                                            <td className="text-center">
                                                                <Button size="sm" variant="outline-primary" style={{ fontSize: "0.72rem" }}>
                                                                    Drill ({toNum(st.EntryLogsCount)})
                                                                </Button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </Table>
                                        </div>
                                    </Card.Body>
                                </Card>
                            )}

                            {/* TAB 4: Item-Wise End-to-End Matrix */}
                            {containerActiveTab === "items" && (
                                <Card className="border-0 shadow-sm">
                                    <Card.Header className="bg-white py-2 small text-muted">
                                        Kisi bhi Item par click karke us Item ki Start (Wood Issue) &rarr; End (Packing) 13-stage history dekhein:
                                    </Card.Header>
                                    <Card.Body className="p-0">
                                        <div className="table-responsive">
                                            <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem" }}>
                                                <thead className="table-light">
                                                    <tr>
                                                        <th>Item Code &amp; Name</th>
                                                        <th>Contract #</th>
                                                        <th className="text-center">Order Qty</th>
                                                        <th>Plan Window</th>
                                                        <th>Actual Window</th>
                                                        <th className="text-center">Stages Done</th>
                                                        <th className="text-center">Delayed</th>
                                                        <th>Current Stage</th>
                                                        <th style={{ minWidth: 120 }}>Item %</th>
                                                        <th className="text-center">Inspect</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {containerItems.map((it) => (
                                                        <tr key={it.ContainerLId} onClick={() => openItemModal(it)} style={{ cursor: "pointer" }}>
                                                            <td>
                                                                <div className="fw-bold text-primary">{it.ItemCode || "-"}</div>
                                                                <div className="small text-muted">{it.ItemName}</div>
                                                            </td>
                                                            <td className="small">{it.ContractNo || "-"}</td>
                                                            <td className="text-center fw-semibold">{toNum(it.OrderQty)}</td>
                                                            <td className="small">{it.PlanStart ? `${formatDate(it.PlanStart)} → ${formatDate(it.PlanEnd)}` : "-"}</td>
                                                            <td className="small">{it.ActualStart ? `${formatDate(it.ActualStart)} → ${formatDate(it.ActualEnd)}` : "-"}</td>
                                                            <td className="text-center">{it.CompletedStagesCount} / {it.TotalStagesCount}</td>
                                                            <td className="text-center">
                                                                {toNum(it.DelayedStagesCount) > 0 ? (
                                                                    <Badge bg="danger">{it.DelayedStagesCount}</Badge>
                                                                ) : (
                                                                    <Badge bg="success">0</Badge>
                                                                )}
                                                            </td>
                                                            <td className="small fw-semibold">{it.CurrentStageName || "Completed"}</td>
                                                            <td>
                                                                <div className="small fw-bold mb-1">{toNum(it.OverallItemPct)}%</div>
                                                                <ProgressBar now={toNum(it.OverallItemPct)} variant="info" style={{ height: 6 }} />
                                                            </td>
                                                            <td className="text-center">
                                                                <Button size="sm" variant="outline-dark" style={{ fontSize: "0.72rem" }}>
                                                                    13-Stage View &rarr;
                                                                </Button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </Table>
                                        </div>
                                    </Card.Body>
                                </Card>
                            )}
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer className="py-2 bg-white">
                    <Button variant="secondary" size="sm" onClick={() => setContainerModalOpen(false)}>Close</Button>
                </Modal.Footer>
            </Modal>

            {/* =================================================================
                MODAL LEVEL 2B: ITEM START -> END 13-STAGE MODAL (Nested Drill)
                ================================================================= */}
            <Modal
                show={itemModalOpen}
                onHide={() => setItemModalOpen(false)}
                size="lg"
                contentClassName={isDark ? "ccr-dark-modal" : "ccr-light-modal"}
                centered
                scrollable
            >
                <Modal.Header closeButton className="bg-primary text-white py-2 px-3">
                    <div>
                        <div className="small text-white-50">
                            Container {selectedContainer?.ContainerNumber} &rarr; Item Start-to-End Flow
                        </div>
                        <h6 className="mb-0 fw-bold text-white">
                            {selectedItem?.ItemCode} — {selectedItem?.ItemName} (Qty: {toNum(selectedItem?.OrderQty)})
                        </h6>
                    </div>
                </Modal.Header>
                <Modal.Body>
                    {itemLoading ? (
                        <div className="text-center py-4"><Spinner animation="border" size="sm" /></div>
                    ) : (
                        <div className="table-responsive bg-white rounded shadow-sm">
                            <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem" }}>
                                <thead className="table-light">
                                    <tr>
                                        <th>Seq</th>
                                        <th>Stage</th>
                                        <th>Plan ({selectedItem?.ItemCode})</th>
                                        <th>Actual Start &rarr; End</th>
                                        <th className="text-end">Done / Target</th>
                                        <th className="text-center">End Var</th>
                                        <th className="text-center">%</th>
                                        <th className="text-center">Status</th>
                                        <th className="text-center">Logs</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {itemStages.map((st) => (
                                        <tr
                                            key={st.DepartmentId}
                                            onClick={() => openStageModal(st, selectedItem?.ContainerLId)}
                                            style={{ cursor: "pointer" }}
                                        >
                                            <td className="fw-bold">#{st.DepartmentSequence}</td>
                                            <td className="fw-semibold text-primary">{st.DepartmentName}</td>
                                            <td className="small">{st.PlanStart ? `${formatDate(st.PlanStart)} → ${formatDate(st.PlanEnd)} (${toNum(st.PlannedDays)}d)` : "-"}</td>
                                            <td className="small">{st.ActualStart ? `${formatDateTime(st.ActualStart)} → ${formatDateTime(st.ActualEnd || st.LastActivityDate)}` : "-"}</td>
                                            <td className="text-end">{toNum(st.CompletedUnits)} / {toNum(st.TargetUnits)} {st.UnitLabel}</td>
                                            <td className="text-center">{getVariancePill(st.EndVarianceDays)}</td>
                                            <td className="text-center fw-bold">{toNum(st.CompletionPct)}%</td>
                                            <td className="text-center">{getHealthBadge(st.StageStatus)}</td>
                                            <td className="text-center">
                                                <Button size="sm" variant="outline-primary" style={{ fontSize: "0.72rem" }}>
                                                    Open ({toNum(st.EntryLogsCount)})
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </div>
                    )}
                </Modal.Body>
                <Modal.Footer className="py-2">
                    <Button variant="outline-secondary" size="sm" onClick={() => setItemModalOpen(false)}>
                        <FaArrowLeft className="me-1" /> Back to Container
                    </Button>
                </Modal.Footer>
            </Modal>

            {/* =================================================================
                MODAL LEVEL 3: STAGE BREAKDOWN & ITEM VARIANCE (Inside Stage)
                ================================================================= */}
            <Modal
                show={stageModalOpen}
                onHide={() => setStageModalOpen(false)}
                size="xl"
                dialogClassName="ccr-wide-modal"
                contentClassName={isDark ? "ccr-dark-modal" : "ccr-light-modal"}
                centered
                scrollable
            >
                <Modal.Header closeButton className="bg-secondary text-white py-2 px-3">
                    <div className="w-100 d-flex justify-content-between align-items-center flex-wrap gap-2 pe-2">
                        <div>
                            <div className="small text-light opacity-75">
                                Level 3 &bull; Container {selectedContainer?.ContainerNumber} &rarr; Stage #{selectedStage?.DepartmentSequence} {selectedStage?.DepartmentName}
                                {stageFilterItemId ? " (Single Item Filter Active)" : ""}
                            </div>
                            <h5 className="mb-0 fw-bold text-white">
                                {selectedStage?.DepartmentName} — Item-by-Item Planned vs. Actual &amp; Backlog
                            </h5>
                        </div>
                        <Button variant="light" size="sm" onClick={() => openLogsModal(null)} disabled={stageFloorLogs.length === 0}>
                            <FaCogs className="me-1" /> View All Floor Logs ({stageFloorLogs.length})
                        </Button>
                    </div>
                </Modal.Header>
                <Modal.Body>
                    {stageLoading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" variant="primary" />
                            <div className="mt-2 small text-muted">Fetching item breakdown &amp; machine/batch floor logs...</div>
                        </div>
                    ) : (
                        <>
                            {selectedStage && (
                                <Row className="g-2 mb-3">
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">Planned Window</div>
                                                <div className="fw-bold small">
                                                    {selectedStage.PlanStart ? `${formatDate(selectedStage.PlanStart)} → ${formatDate(selectedStage.PlanEnd)} (${toNum(selectedStage.PlannedDays)}d)` : "No Plan"}
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">Actual Window</div>
                                                <div className="fw-bold small text-primary">
                                                    {selectedStage.ActualStart ? `${formatDate(selectedStage.ActualStart)} → ${formatDate(selectedStage.ActualEnd || selectedStage.LastActivityDate)}` : "Not Started"}
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">Done vs Target / Backlog</div>
                                                <div className="fw-bold small">
                                                    {toNum(selectedStage.CompletedUnits)} / {toNum(selectedStage.TargetUnits)} {selectedStage.UnitLabel}{" "}
                                                    <span className="text-danger">({toNum(selectedStage.PendingBacklog)} left)</span>
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">Schedule Variance &amp; Source</div>
                                                <div className="d-flex align-items-center gap-2 mt-1">
                                                    {getVariancePill(selectedStage.EndVarianceDays)}
                                                    <span className="badge bg-light text-dark border" style={{ fontSize: "0.7rem" }}>{selectedStage.DataSource}</span>
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                </Row>
                            )}

                            {/* Mini Graphical Bar Chart per Item in this Stage */}
                            {stageItemBreakdown.length > 0 && (
                                <Card className="border-0 shadow-sm mb-3">
                                    <Card.Header className="bg-white py-2 small fw-bold d-flex justify-content-between">
                                        <span>Item Completion % inside {selectedStage?.DepartmentName} (Click Bar for Floor Logs)</span>
                                        <span className="text-muted fw-normal">{stageItemBreakdown.length} items</span>
                                    </Card.Header>
                                    <Card.Body className="p-2">
                                        <ReactApexChart
                                            options={stageItemsBarChart.options}
                                            series={stageItemsBarChart.series}
                                            type="bar"
                                            height={stageItemsBarChart.options.chart.height}
                                        />
                                    </Card.Body>
                                </Card>
                            )}

                            <Card className="border-0 shadow-sm">
                                <Card.Header className="bg-white py-2 small fw-bold d-flex justify-content-between align-items-center">
                                    <span>Items in {selectedStage?.DepartmentName} (Click Item / View Logs for Granular Timestamps)</span>
                                    <span className="text-muted fw-normal">{stageFloorLogs.length} floor log entries found</span>
                                </Card.Header>
                                <Card.Body className="p-0">
                                    <div className="table-responsive">
                                        <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem" }}>
                                            <thead className="table-light">
                                                <tr>
                                                    <th>Item Code &amp; Name</th>
                                                    <th>Contract #</th>
                                                    <th>Plan Window</th>
                                                    <th>Actual Start &rarr; End</th>
                                                    <th className="text-end">Done / Target</th>
                                                    <th className="text-end">Backlog</th>
                                                    <th className="text-center">End Var</th>
                                                    <th className="text-center">%</th>
                                                    <th className="text-center">Source</th>
                                                    <th className="text-center">Audit Logs</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {stageItemBreakdown.map((item) => {
                                                    const itemLogCount = stageFloorLogs.filter((l) => Number(l.ContainerLId) === Number(item.ContainerLId)).length;
                                                    return (
                                                        <tr key={item.ContainerLId} onClick={() => openLogsModal(item)} style={{ cursor: "pointer" }}>
                                                            <td>
                                                                <div className="fw-bold text-primary">{item.ItemCode || "-"}</div>
                                                                <div className="small text-muted">{item.ItemName}</div>
                                                            </td>
                                                            <td className="small">{item.ContractNo || "-"}</td>
                                                            <td className="small">
                                                                {item.PlanStart ? `${formatDate(item.PlanStart)} → ${formatDate(item.PlanEnd)} (${toNum(item.PlannedDays)}d)` : "-"}
                                                            </td>
                                                            <td className="small">
                                                                {item.ActualStart ? `${formatDateTime(item.ActualStart)} → ${formatDateTime(item.ActualEnd || item.LastActivityDate)}` : "-"}
                                                            </td>
                                                            <td className="text-end">{toNum(item.CompletedUnits)} / {toNum(item.TargetUnits)} {item.UnitLabel}</td>
                                                            <td className="text-end text-danger fw-semibold">{toNum(item.PendingBacklog)}</td>
                                                            <td className="text-center">{getVariancePill(item.EndVarianceDays)}</td>
                                                            <td className="text-center fw-bold">{toNum(item.CompletionPct)}%</td>
                                                            <td className="text-center">
                                                                <span className="badge bg-light text-dark border" style={{ fontSize: "0.7rem" }}>{item.DataSource}</span>
                                                            </td>
                                                            <td className="text-center">
                                                                <Button size="sm" variant="outline-dark" style={{ fontSize: "0.72rem" }}>
                                                                    Logs ({itemLogCount}) &rarr;
                                                                </Button>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </Table>
                                    </div>
                                </Card.Body>
                            </Card>
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer className="py-2">
                    <Button variant="outline-secondary" size="sm" onClick={() => setStageModalOpen(false)}>
                        <FaArrowLeft className="me-1" /> Back
                    </Button>
                </Modal.Footer>
            </Modal>

            {/* =================================================================
                MODAL LEVEL 4: GRANULAR FLOOR ACTIVITY / MACHINE / BATCH LOGS
                ================================================================= */}
            <Modal
                show={logsModalOpen}
                onHide={() => setLogsModalOpen(false)}
                size="xl"
                dialogClassName="ccr-wide-modal"
                contentClassName={isDark ? "ccr-dark-modal" : "ccr-light-modal"}
                centered
                scrollable
            >
                <Modal.Header closeButton className="bg-dark text-white py-2 px-3">
                    <div className="w-100 d-flex justify-content-between align-items-center flex-wrap gap-2 pe-2">
                        <div>
                            <div className="small text-info">
                                Level 4 &bull; Container {selectedContainer?.ContainerNumber} &rarr; {selectedStage?.DepartmentName}
                                {logsFilterItem ? ` → ${logsFilterItem.ItemCode}` : ""}
                            </div>
                            <h6 className="mb-0 fw-bold text-white">
                                Granular Machine, Component &amp; Batch Floor Entry Audit Logs ({filteredFloorLogs.length})
                            </h6>
                        </div>
                        <Button variant="outline-success" size="sm" onClick={exportLogsExcel} disabled={filteredFloorLogs.length === 0}>
                            <FaFileExcel className="me-1" /> Export Logs
                        </Button>
                    </div>
                </Modal.Header>
                <Modal.Body>
                    <Row className="g-2 mb-3 align-items-center">
                        <Col md={5}>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-white"><FaSearch className="text-muted" /></span>
                                <Form.Control
                                    type="text"
                                    placeholder="Filter component, machine, item code, user..."
                                    value={logsSearch}
                                    onChange={(e) => setLogsSearch(e.target.value)}
                                />
                            </div>
                        </Col>
                        <Col md={7} className="d-flex justify-content-end gap-2">
                            {logsFilterItem && (
                                <Button variant="outline-primary" size="sm" onClick={() => setLogsFilterItem(null)}>
                                    Show All Items in {selectedStage?.DepartmentName}
                                </Button>
                            )}
                            <span className="small text-muted align-self-center">
                                <FaInfoCircle className="me-1" /> Shows live QR machine scans, component dates, &amp; batch transfer logs
                            </span>
                        </Col>
                    </Row>

                    {filteredFloorLogs.length === 0 ? (
                        <div className="text-center py-5 text-muted bg-white rounded shadow-sm">
                            No floor entry logs recorded yet for this selection.
                        </div>
                    ) : (
                        <div className="table-responsive bg-white rounded shadow-sm">
                            <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.8rem" }}>
                                <thead className="table-light">
                                    <tr>
                                        <th>Log Type</th>
                                        <th>Item</th>
                                        <th>Component</th>
                                        <th>Machine / Source</th>
                                        <th className="text-center">Seq</th>
                                        <th className="text-end">Qty / Batch</th>
                                        <th>Start DateTime</th>
                                        <th>End DateTime</th>
                                        <th className="text-center">Duration</th>
                                        <th className="text-center">Status</th>
                                        <th>User</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredFloorLogs.map((log, idx) => (
                                        <tr key={`${log.LogCategory}-${log.LogId}-${idx}`}>
                                            <td>
                                                <span className="badge bg-light text-dark border" style={{ fontSize: "0.68rem" }}>
                                                    {log.LogCategory}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="fw-semibold">{log.ItemCode || "-"}</div>
                                                <div className="small text-muted text-truncate" style={{ maxWidth: 160 }}>{log.ItemName}</div>
                                            </td>
                                            <td>{log.ComponentName || <span className="text-muted">Batch Level</span>}</td>
                                            <td className="fw-semibold">{log.MachineName || selectedStage?.DepartmentName}</td>
                                            <td className="text-center">{log.MachineSequence ?? "-"}</td>
                                            <td className="text-end fw-bold">{toNum(log.BatchQty)}</td>
                                            <td>{formatDateTime(log.StartDate)}</td>
                                            <td>{formatDateTime(log.EndDate)}</td>
                                            <td className="text-center">{formatDurationMins(log.DurationMinutes)}</td>
                                            <td className="text-center">
                                                {log.IsCompleted ? (
                                                    <span className="badge bg-success"><FaCheckCircle className="me-1" />Done</span>
                                                ) : log.StartDate ? (
                                                    <span className="badge bg-warning text-dark"><FaClock className="me-1" />Running</span>
                                                ) : (
                                                    <span className="badge bg-secondary">Pending</span>
                                                )}
                                            </td>
                                            <td className="small">{log.EnteredByUser || "-"}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </div>
                    )}
                </Modal.Body>
                <Modal.Footer className="py-2">
                    <Button variant="outline-secondary" size="sm" onClick={() => setLogsModalOpen(false)}>
                        <FaArrowLeft className="me-1" /> Back to Stage Breakdown
                    </Button>
                </Modal.Footer>
            </Modal>
        </div>
    );
};

export default ContainerComparisonReport;
