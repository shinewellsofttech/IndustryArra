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
    FaInfoCircle
} from "react-icons/fa";
import { API_WEB_URLS } from "../../constants/constAPI";
import { ThemeContext } from "../../context/ThemeContext";
import usePagePermissions from "../../helpers/usePagePermissions";
import { getDynamicOneMonthWindow, shiftMonthsLocalISO, extractDateKey } from "../../helpers/dateRangeUtils";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";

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
        return <span className="text-muted small">{tr("No Plan")}</span>;
    }
    const d = Math.round(Number(days));
    if (d > 0) {
        return (
            <span className="badge bg-danger-subtle text-danger border border-danger-subtle" style={{ fontSize: "0.72rem", background: "#fee2e2", color: "#b91c1c" }}>
                {prefix}+{d}{tr("d Late\n            ")}</span>
        );
    }
    if (d < 0) {
        return (
            <span className="badge" style={{ fontSize: "0.72rem", background: "#dcfce7", color: "#15803d" }}>
                {prefix}{Math.abs(d)}{tr("d Early\n            ")}</span>
        );
    }
    return (
        <span className="badge" style={{ fontSize: "0.72rem", background: "#e0f2fe", color: "#0369a1" }}>
            {prefix}{tr("On Time\n        ")}</span>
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
  const { i18n: _i18nLang } = useTranslation(); const _uiLang = _i18nLang.language;
    const { canView } = usePagePermissions("ContainerComparisonReport");
    const themeCtx = useContext(ThemeContext);
    const isDark =
        (themeCtx?.background?.value ||
            (typeof document !== "undefined" ? document.body?.getAttribute("data-theme-version") : "dark") ||
            "dark") === "dark";

    const chartFore = isDark ? "#e2e8f0" : "#0f172a";
    const chartMuted = isDark ? "#94a3b8" : "#475569";
    const chartGrid = isDark ? "#2e2e4a" : "#e2e8f0";
    const axisLineColor = isDark ? "#64748b" : "#475569";

    // Level 1 Overview State
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [searchText, setSearchText] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [filterMode, setFilterMode] = useState("PLANNED_OR_ACTIVE");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [inspFromDate, setInspFromDate] = useState(() => getDynamicOneMonthWindow("NEXT_1M").from);
    const [inspToDate, setInspToDate] = useState(() => getDynamicOneMonthWindow("NEXT_1M").to);
    const [inspGapLocked, setInspGapLocked] = useState(true);
    const [inspPreset, setInspPreset] = useState("NEXT_1M");
    const [healthSliceFilter, setHealthSliceFilter] = useState("");
    const [stageBottleneckFilter, setStageBottleneckFilter] = useState("");
    const [planFilter, setPlanFilter] = useState("ALL");
    const [backlogFilter, setBacklogFilter] = useState("ALL");
    const [qtySizeFilter, setQtySizeFilter] = useState("ALL");
    const [sortMode, setSortMode] = useState("DEFAULT");
    const [chartLimit, setChartLimit] = useState(12);
    const [stageStatusFilter, setStageStatusFilter] = useState("ALL");
    const abortControllerRef = useRef(null);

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
        TotalPlannedQty: 0,
        TotalCompletedUnits: 0,
        TotalTargetUnits: 0,
        TotalPendingUnits: 0,
        TotalPackedQty: 0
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

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchText);
        }, 450);
        return () => clearTimeout(timer);
    }, [searchText]);

    /* ------------------------------------------------------------------------
       API Calls
       ------------------------------------------------------------------------ */
    const fetchSummary = useCallback(async (overrideSearch) => {
        const activeSearch = typeof overrideSearch === "string" ? overrideSearch : debouncedSearch;
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
        const controller = new AbortController();
        abortControllerRef.current = controller;

        setLoading(true);
        setError("");
        try {
            const { userId, token } = getAuth();
            const params = new URLSearchParams();
            if (activeSearch.trim()) params.set("search", activeSearch.trim());
            if (filterMode) params.set("filterMode", filterMode);
            if (fromDate) params.set("fromDate", fromDate);
            if (toDate) params.set("toDate", toDate);
            params.set("topN", "200");

            const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.CONTAINER_COMPARISON_SUMMARY}/${userId}/token?${params.toString()}`;
            const res = await axios.get(url, {
                signal: controller.signal,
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
            if (axios.isCancel(err) || err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
                return;
            }
            setError(err?.response?.data?.message || err?.message || "Unable to load comparison report.");
        } finally {
            if (abortControllerRef.current === controller) {
                setLoading(false);
            }
        }
    }, [debouncedSearch, filterMode, fromDate, toDate]);

    useEffect(() => {
        if (canView) {
            fetchSummary();
        } else {
            setLoading(false);
        }
        return () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [fetchSummary, canView]);

    const applySearchNow = useCallback(() => {
        if (debouncedSearch !== searchText) {
            setDebouncedSearch(searchText);
        } else {
            fetchSummary(searchText);
        }
    }, [debouncedSearch, searchText, fetchSummary]);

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
       Filtered & Sorted Containers (Client-side multi-criteria filtering)
       ------------------------------------------------------------------------ */
    const hasActiveClientFilters = Boolean(
        healthSliceFilter ||
        stageBottleneckFilter ||
        planFilter !== "ALL" ||
        backlogFilter !== "ALL" ||
        qtySizeFilter !== "ALL" ||
        sortMode !== "DEFAULT" ||
        searchText ||
        fromDate ||
        toDate ||
        inspPreset !== "NEXT_1M" ||
        filterMode !== "PLANNED_OR_ACTIVE"
    );

    const handleInspFromChange = (val) => {
        setInspFromDate(val);
        if (!val) {
            if (inspGapLocked) setInspToDate("");
            setInspPreset("ALL");
            return;
        }
        setInspPreset("CUSTOM");
        if (inspGapLocked || !inspToDate || inspToDate < val) {
            setInspToDate(shiftMonthsLocalISO(val, 1));
        }
    };

    const handleInspToChange = (val) => {
        setInspToDate(val);
        if (!val) {
            if (inspGapLocked) setInspFromDate("");
            setInspPreset("ALL");
            return;
        }
        setInspPreset("CUSTOM");
        if (inspGapLocked || !inspFromDate || inspFromDate > val) {
            setInspFromDate(shiftMonthsLocalISO(val, -1));
        }
    };

    const applyInspPreset = (preset) => {
        setInspPreset(preset);
        const win = getDynamicOneMonthWindow(preset);
        setInspFromDate(win.from);
        setInspToDate(win.to);
    };

    const resetAllFilters = () => {
        setSearchText("");
        setDebouncedSearch("");
        setFilterMode("PLANNED_OR_ACTIVE");
        setFromDate("");
        setToDate("");
        const win = getDynamicOneMonthWindow("NEXT_1M");
        setInspFromDate(win.from);
        setInspToDate(win.to);
        setInspPreset("NEXT_1M");
        setInspGapLocked(true);
        setHealthSliceFilter("");
        setStageBottleneckFilter("");
        setPlanFilter("ALL");
        setBacklogFilter("ALL");
        setQtySizeFilter("ALL");
        setSortMode("DEFAULT");
        setChartLimit(12);
    };

    const visibleContainers = useMemo(() => {
        const list = containers.filter((c) => {
            if (healthSliceFilter && c.HealthStatus !== healthSliceFilter) {
                return false;
            }
            if (stageBottleneckFilter && c.BottleneckStageName !== stageBottleneckFilter && c.CurrentStageName !== stageBottleneckFilter) {
                return false;
            }
            if (planFilter === "PLANNED" && !c.HasProductionPlan) return false;
            if (planFilter === "UNPLANNED" && c.HasProductionPlan) return false;
            const pending = toNum(c.TotalPendingUnits ?? c.TotalBacklogQty);
            if (backlogFilter === "HAS_BACKLOG" && pending <= 0) return false;
            if (backlogFilter === "NO_BACKLOG" && pending > 0) return false;
            if (backlogFilter === "DEADLINE_EXCEEDED" && !c.IsDeadlineExceeded) return false;
            const qty = toNum(c.TotalPlannedQty);
            if (qtySizeFilter === "SMALL" && qty >= 100) return false;
            if (qtySizeFilter === "MEDIUM" && (qty < 100 || qty > 500)) return false;
            if (qtySizeFilter === "LARGE" && qty <= 500) return false;
            if (inspFromDate || inspToDate) {
                const inspKey = extractDateKey(c.InspectionDate);
                if (!inspKey) return false;
                if (inspFromDate && inspKey < inspFromDate) return false;
                if (inspToDate && inspKey > inspToDate) return false;
            }
            return true;
        });
        if (sortMode === "DEFAULT") return list;
        return [...list].sort((a, b) => {
            if (sortMode === "DONE_DESC") return toNum(b.TotalCompletedUnits) - toNum(a.TotalCompletedUnits);
            if (sortMode === "BACKLOG_DESC") return toNum(b.TotalPendingUnits ?? b.TotalBacklogQty) - toNum(a.TotalPendingUnits ?? a.TotalBacklogQty);
            if (sortMode === "ORDER_DESC") return toNum(b.TotalPlannedQty) - toNum(a.TotalPlannedQty);
            if (sortMode === "DELAY_DESC") return toNum(b.ScheduleVarianceDays) - toNum(a.ScheduleVarianceDays);
            if (sortMode === "INSP_ASC") {
                const da = a.InspectionDate ? new Date(a.InspectionDate).getTime() : Number.MAX_SAFE_INTEGER;
                const db = b.InspectionDate ? new Date(b.InspectionDate).getTime() : Number.MAX_SAFE_INTEGER;
                return da - db;
            }
            if (sortMode === "NAME_ASC") return String(a.ContainerNumber || "").localeCompare(String(b.ContainerNumber || ""));
            return 0;
        });
    }, [containers, healthSliceFilter, stageBottleneckFilter, planFilter, backlogFilter, qtySizeFilter, inspFromDate, inspToDate, sortMode]);

    /* ------------------------------------------------------------------------
       Level 1 Charts Configuration
       ------------------------------------------------------------------------ */
    const stageBottleneckChart = useMemo(() => {
        const cats = stageAnalytics.map((s) => `${s.DepartmentSequence}. ${s.DepartmentName}`);
        const completedQtySeries = stageAnalytics.map((s) => toNum(s.TotalCompletedUnits));
        const pendingQtySeries = stageAnalytics.map((s) => toNum(s.TotalBacklogUnits));
        const delayedCntSeries = stageAnalytics.map((s) => toNum(s.DelayedContainersCount));
        const maxQty = Math.max(10, ...completedQtySeries, ...pendingQtySeries);
        const yMax = Math.ceil(maxQty * 1.15);

        const topBottleneck = [...stageAnalytics]
            .sort((a, b) => (toNum(b.DelayedContainersCount) - toNum(a.DelayedContainersCount)) || (toNum(b.TotalBacklogUnits) - toNum(a.TotalBacklogUnits)))[0] || null;

        return {
            topBottleneck,
            series: [
                { name: "Completed Qty", type: "column", data: completedQtySeries },
                { name: "Pending Backlog", type: "column", data: pendingQtySeries },
                { name: "Delayed Containers", type: "line", data: delayedCntSeries }
            ],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: {
                    height: 320,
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
                grid: { borderColor: chartGrid, strokeDashArray: 3, xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
                stroke: { width: [0, 0, 3], curve: "straight" },
                markers: { size: [0, 0, 5], strokeWidth: 2, hover: { size: 7 } },
                colors: ["#16a34a", "#f59e0b", "#dc2626"],
                plotOptions: {
                    bar: { borderRadius: 0, columnWidth: "78%", dataLabels: { position: "top" } }
                },
                dataLabels: {
                    enabled: true,
                    enabledOnSeries: [2],
                    formatter: (val) => (toNum(val) > 0 ? `${toNum(val)}` : ""),
                    style: { fontSize: "10px", fontWeight: 700, colors: ["#dc2626"] },
                    background: { enabled: true, foreColor: "#ffffff", borderRadius: 2, padding: 2, borderWidth: 0 }
                },
                xaxis: {
                    categories: cats,
                    title: { text: tr("Production Stages (1 → 13)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, height: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, height: 6 },
                    labels: { rotate: -35, style: { fontSize: "11px", colors: chartFore } }
                },
                yaxis: [
                    {
                        seriesName: "Completed Qty",
                        title: { text: tr("Stage Quantity (Units)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                        axisBorder: { show: true, color: axisLineColor, width: 1.5 },
                        axisTicks: { show: true, color: axisLineColor, width: 6 },
                        labels: { style: { colors: chartFore }, formatter: (v) => Math.round(toNum(v)).toLocaleString() },
                        min: 0,
                        max: yMax
                    },
                    {
                        seriesName: "Completed Qty",
                        show: false,
                        min: 0,
                        max: yMax
                    },
                    {
                        opposite: true,
                        seriesName: "Delayed Containers",
                        title: { text: tr("Delayed Containers (Count)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                        axisBorder: { show: true, color: "#ef4444", width: 1.5 },
                        axisTicks: { show: true, color: "#ef4444", width: 6 },
                        labels: { style: { colors: "#ef4444", fontWeight: 600 }, formatter: (v) => Math.round(toNum(v)) },
                        min: 0,
                        forceNiceScale: true
                    }
                ],
                tooltip: {
                    theme: isDark ? "dark" : "light",
                    shared: true,
                    intersect: false,
                    y: {
                        formatter: (val, opts) => {
                            if (opts.seriesIndex === 2) return `${toNum(val)} containers delayed`;
                            const st = stageAnalytics[opts.dataPointIndex];
                            return `${toNum(val).toLocaleString()} units (Target: ${toNum(st?.TotalTargetUnits).toLocaleString()})`;
                        }
                    }
                },
                legend: { position: "top", labels: { colors: chartFore } }
            }
        };
    }, [stageAnalytics, isDark, chartFore, chartMuted, chartGrid, axisLineColor, _uiLang]);

    const healthDonutChart = useMemo(() => {
        const order = ["DELAYED", "AT_RISK", "ON_TRACK", "COMPLETED", "COMPLETED_DELAYED", "NOT_STARTED", "NO_PLAN"];
        const counts = {};
        const pcsMap = {};
        containers.forEach((c) => {
            const st = c.HealthStatus || "NOT_STARTED";
            counts[st] = (counts[st] || 0) + 1;
            pcsMap[st] = (pcsMap[st] || 0) + toNum(c.TotalPlannedQty);
        });
        const keys = order.filter((k) => counts[k] > 0);
        return {
            keys,
            counts,
            pcsMap,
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
                dataLabels: {
                    enabled: true,
                    formatter: (_val, opts) => String(opts.w.config.series[opts.seriesIndex] || 0)
                },
                tooltip: {
                    theme: isDark ? "dark" : "light",
                    y: { formatter: (val) => `${val} containers` }
                },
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
                                    label: tr("Containers", _uiLang),
                                    color: chartFore,
                                    formatter: () => String(containers.length)
                                }
                            }
                        }
                    }
                }
            }
        };
    }, [containers, isDark, chartFore, _uiLang]);

    const containerRankingChart = useMemo(() => {
        const top = chartLimit > 0 ? visibleContainers.slice(0, chartLimit) : visibleContainers.slice(0, 40);
        const chartHeight = Math.max(330, top.length * 34 + 65);
        return {
            height: chartHeight,
            series: [
                {
                    name: "Completed Qty",
                    data: top.map((c) => toNum(c.TotalCompletedUnits))
                },
                {
                    name: "Pending Qty",
                    data: top.map((c) => toNum(c.TotalPendingUnits ?? c.TotalBacklogQty))
                }
            ],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: {
                    type: "bar",
                    stacked: true,
                    height: chartHeight,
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
                grid: { borderColor: chartGrid, strokeDashArray: 3, xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
                stroke: { width: 1, colors: [isDark ? "#1e1e2f" : "#ffffff"] },
                plotOptions: {
                    bar: {
                        horizontal: true,
                        borderRadius: 0,
                        barHeight: "78%",
                        dataLabels: {
                            total: {
                                enabled: true,
                                offsetX: 6,
                                formatter: (_val, opts) => {
                                    const row = top[opts?.dataPointIndex];
                                    return row ? `${toNum(row.TotalCompletedUnits).toLocaleString()}/${toNum(row.TotalTargetUnits).toLocaleString()}` : "";
                                },
                                style: { fontSize: "10px", fontWeight: 700, color: chartFore }
                            }
                        }
                    }
                },
                colors: ["#16a34a", "#f59e0b"],
                dataLabels: {
                    enabled: true,
                    formatter: (val) => (toNum(val) > 0 ? toNum(val).toLocaleString() : ""),
                    style: { fontSize: "10px", fontWeight: 700, colors: ["#ffffff"] }
                },
                xaxis: {
                    categories: top.map((c) => `${c.ContainerNumber} (${toNum(c.TotalPlannedQty).toLocaleString()} pcs)`),
                    title: { text: tr("Quantity (Units)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, height: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, height: 6 },
                    labels: { style: { colors: chartFore }, formatter: (v) => Math.round(toNum(v)).toLocaleString() }
                },
                yaxis: {
                    title: { text: tr("Containers (Order PCS)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, width: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, width: 6 },
                    labels: { style: { colors: chartFore, fontWeight: 600 }, maxWidth: 165 }
                },
                legend: { position: "top", labels: { colors: chartFore } },
                tooltip: {
                    theme: isDark ? "dark" : "light",
                    shared: true,
                    intersect: false,
                    y: {
                        formatter: (val, opts) => {
                            const row = top[opts.dataPointIndex];
                            return `${toNum(val).toLocaleString()} units (Order: ${toNum(row?.TotalPlannedQty).toLocaleString()} pcs)`;
                        }
                    }
                }
            }
        };
    }, [visibleContainers, chartLimit, isDark, chartFore, chartMuted, chartGrid, axisLineColor, _uiLang]);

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
                    height: 460,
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
                grid: { borderColor: chartGrid, strokeDashArray: 3, xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
                plotOptions: {
                    bar: {
                        horizontal: true,
                        rangeBarGroupRows: false,
                        barHeight: "78%",
                        borderRadius: 0
                    }
                },
                colors: ["#2563eb", "#16a34a"],
                fill: { type: "solid", opacity: 0.9 },
                dataLabels: {
                    enabled: true,
                    formatter: (val) => {
                        if (!Array.isArray(val) || val.length < 2) return "";
                        const days = Math.max(1, Math.round((val[1] - val[0]) / 86400000));
                        return `${days}d`;
                    },
                    style: { fontSize: "10px", fontWeight: 700, colors: ["#ffffff"] }
                },
                xaxis: {
                    type: "datetime",
                    title: { text: tr("Timeline Date", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, height: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, height: 6 },
                    labels: { style: { colors: chartFore } }
                },
                yaxis: {
                    title: { text: tr("Production Stages (1 → 13)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, width: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, width: 6 },
                    labels: { style: { colors: chartFore } }
                },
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
    }, [containerStages, isDark, chartFore, chartMuted, chartGrid, axisLineColor, _uiLang]);

    const containerDaysBarChart = useMemo(() => {
        const cats = containerStages.map((s) => `${s.DepartmentSequence}. ${s.DepartmentName}`);
        return {
            series: [
                { name: "Planned Days", type: "column", data: containerStages.map((s) => toNum(s.PlannedDays)) },
                { name: "Actual Days", type: "column", data: containerStages.map((s) => toNum(s.ActualDurationDays)) },
                { name: "Completed Qty", type: "line", data: containerStages.map((s) => toNum(s.CompletedUnits)) }
            ],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: {
                    height: 360,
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
                grid: { borderColor: chartGrid, strokeDashArray: 3, xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
                colors: ["#2563eb", "#f59e0b", "#16a34a"],
                stroke: { width: [0, 0, 3], curve: "straight" },
                markers: { size: [0, 0, 5], strokeWidth: 2, hover: { size: 7 } },
                plotOptions: { bar: { columnWidth: "72%", borderRadius: 0, dataLabels: { position: "top" } } },
                dataLabels: {
                    enabled: true,
                    enabledOnSeries: [0, 1],
                    offsetY: -16,
                    formatter: (val) => (toNum(val) > 0 ? `${toNum(val)}d` : ""),
                    style: { fontSize: "10px", fontWeight: 700, colors: [chartFore] },
                    background: { enabled: false }
                },
                xaxis: {
                    categories: cats,
                    title: { text: tr("Production Stages (1 → 13)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, height: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, height: 6 },
                    labels: { rotate: -35, style: { fontSize: "11px", colors: chartFore } }
                },
                yaxis: [
                    {
                        title: { text: tr("Duration (Days)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                        axisBorder: { show: true, color: axisLineColor, width: 1.5 },
                        axisTicks: { show: true, color: axisLineColor, width: 6 },
                        labels: { style: { colors: chartFore } },
                        min: 0
                    },
                    {
                        opposite: true,
                        title: { text: tr("Completed Qty (Units)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                        axisBorder: { show: true, color: "#16a34a", width: 1.5 },
                        axisTicks: { show: true, color: "#16a34a", width: 6 },
                        labels: { style: { colors: chartFore }, formatter: (v) => Math.round(toNum(v)).toLocaleString() },
                        min: 0,
                        forceNiceScale: true
                    }
                ],
                legend: { position: "top", labels: { colors: chartFore } },
                tooltip: {
                    theme: isDark ? "dark" : "light",
                    shared: true,
                    intersect: false,
                    y: {
                        formatter: (val, opts) => {
                            if (opts.seriesIndex === 2) {
                                const st = containerStages[opts.dataPointIndex];
                                return `${toNum(val).toLocaleString()} / ${toNum(st?.TargetUnits).toLocaleString()} ${st?.UnitLabel || "units"}`;
                            }
                            return `${toNum(val)} days`;
                        }
                    }
                }
            }
        };
    }, [containerStages, isDark, chartFore, chartMuted, chartGrid, axisLineColor, _uiLang]);

    /* ------------------------------------------------------------------------
       Level 3 Stage Modal Item Chart
       ------------------------------------------------------------------------ */
    const stageItemsBarChart = useMemo(() => {
        return {
            series: [
                { name: "Completed Qty", data: stageItemBreakdown.map((r) => toNum(r.CompletedUnits)) },
                { name: "Pending Backlog", data: stageItemBreakdown.map((r) => toNum(r.PendingBacklog)) }
            ],
            options: {
                theme: { mode: isDark ? "dark" : "light" },
                chart: {
                    type: "bar",
                    stacked: true,
                    height: Math.max(260, Math.min(460, stageItemBreakdown.length * 42 + 70)),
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
                grid: { borderColor: chartGrid, strokeDashArray: 3, xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
                stroke: { width: 1, colors: [isDark ? "#1e1e2f" : "#ffffff"] },
                plotOptions: {
                    bar: {
                        horizontal: true,
                        borderRadius: 0,
                        barHeight: "76%",
                        dataLabels: {
                            total: {
                                enabled: true,
                                offsetX: 6,
                                formatter: (_val, opts) => {
                                    const it = stageItemBreakdown[opts?.dataPointIndex];
                                    return it ? `${toNum(it.CompletedUnits).toLocaleString()}/${toNum(it.TargetUnits).toLocaleString()}` : "";
                                },
                                style: { fontSize: "10px", fontWeight: 700, color: chartFore }
                            }
                        }
                    }
                },
                colors: ["#16a34a", "#f59e0b"],
                dataLabels: {
                    enabled: true,
                    formatter: (val) => (toNum(val) > 0 ? toNum(val).toLocaleString() : ""),
                    style: { fontSize: "10px", fontWeight: 700, colors: ["#ffffff"] }
                },
                xaxis: {
                    categories: stageItemBreakdown.map((r) => `${r.ItemCode || r.ContainerLId} — ${(r.ItemName || "").slice(0, 22)}`),
                    title: { text: tr("Quantity (Units)", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, height: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, height: 6 },
                    labels: { style: { colors: chartFore }, formatter: (v) => Math.round(toNum(v)).toLocaleString() }
                },
                yaxis: {
                    title: { text: tr("Items", _uiLang), style: { color: chartMuted, fontSize: "12px", fontWeight: 600 } },
                    axisBorder: { show: true, color: axisLineColor, width: 1.5 },
                    axisTicks: { show: true, color: axisLineColor, width: 6 },
                    labels: { style: { colors: chartFore } }
                },
                legend: { position: "top", labels: { colors: chartFore } },
                tooltip: {
                    theme: isDark ? "dark" : "light",
                    shared: true,
                    intersect: false,
                    y: {
                        formatter: (val, opts) => {
                            const item = stageItemBreakdown[opts.dataPointIndex];
                            return `${toNum(val).toLocaleString()} ${item?.UnitLabel || "units"}`;
                        }
                    }
                }
            }
        };
    }, [stageItemBreakdown, isDark, chartFore, chartMuted, chartGrid, axisLineColor, _uiLang]);

    /* ------------------------------------------------------------------------
       Level 4 Floor Logs Filtered List
       ------------------------------------------------------------------------ */
    const stageLogCountMap = useMemo(() => {
        const map = new Map();
        stageFloorLogs.forEach((l) => {
            const key = Number(l.ContainerLId);
            map.set(key, (map.get(key) || 0) + 1);
        });
        return map;
    }, [stageFloorLogs]);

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
            CompletedUnits: toNum(c.TotalCompletedUnits),
            TargetUnits: toNum(c.TotalTargetUnits),
            PendingUnits: toNum(c.TotalPendingUnits ?? c.TotalBacklogQty),
            PackedQty: toNum(c.PackingDoneQty),
            DispatchedQty: toNum(c.DispatchDoneQty),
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
                        <h5 className="fw-bold">{tr("Access Denied")}</h5>
                        <p className="text-muted mb-0">{tr("\n                            You do not have permission to view Container Comparison Report. Please contact Administrator via Permission Matrix.\n                        ")}</p>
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
                .ccr-dark .apexcharts-xaxis-label, .ccr-dark .apexcharts-yaxis-label, .ccr-dark .apexcharts-xaxis-title-text, .ccr-dark .apexcharts-yaxis-title-text, .ccr-dark .apexcharts-legend-text,
                .ccr-dark-modal .apexcharts-xaxis-label, .ccr-dark-modal .apexcharts-yaxis-label, .ccr-dark-modal .apexcharts-xaxis-title-text, .ccr-dark-modal .apexcharts-yaxis-title-text, .ccr-dark-modal .apexcharts-legend-text { fill: #e2e8f0 !important; color: #e2e8f0 !important; }
                .ccr-light .apexcharts-xaxis-label, .ccr-light .apexcharts-yaxis-label, .ccr-light .apexcharts-xaxis-title-text, .ccr-light .apexcharts-yaxis-title-text, .ccr-light .apexcharts-legend-text,
                .ccr-light-modal .apexcharts-xaxis-label, .ccr-light-modal .apexcharts-yaxis-label, .ccr-light-modal .apexcharts-xaxis-title-text, .ccr-light-modal .apexcharts-yaxis-title-text, .ccr-light-modal .apexcharts-legend-text { fill: #0f172a !important; color: #0f172a !important; }
            `}</style>
            {/* Top Header & Comprehensive Filters */}
            <Card className="border-0 shadow-sm mb-2">
                <Card.Body className="py-2 px-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                            <FaChartBar className="text-primary" />
                            <h5 className="mb-0 fw-bold ccr-title">{tr("Container Comparison (13-Stage Plan vs Actual)")}</h5>
                            {generatedAt && <span className="badge bg-light text-secondary border" style={{ fontSize: "0.7rem" }}>{tr("Synced ")}{generatedAt}</span>}
                        </div>
                        <div className="d-flex flex-wrap gap-2">
                            {hasActiveClientFilters && (
                                <Button variant="outline-secondary" size="sm" onClick={resetAllFilters}>{tr("\n                                    Reset Filters\n                                ")}</Button>
                            )}
                            <Button variant="outline-success" size="sm" onClick={exportSummaryExcel} disabled={visibleContainers.length === 0}>
                                <FaFileExcel className="me-1" />{tr(" Excel (")}{visibleContainers.length})
                            </Button>
                            <Button variant="primary" size="sm" onClick={() => fetchSummary(searchText)} disabled={loading}>
                                <FaSync className={`me-1 ${loading ? "fa-spin" : ""}`} />{tr(" Refresh\n                            ")}</Button>
                        </div>
                    </div>

                    <Row className="g-2 align-items-end">
                        <Col xl={2} md={4} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">{tr("Search")}</Form.Label>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-white"><FaSearch className="text-muted" /></span>
                                <Form.Control
                                    type="text"
                                    placeholder={tr("Container / Item / Contract")}
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter") applySearchNow(); }}
                                />
                            </div>
                        </Col>
                        <Col xl={2} md={4} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">{tr("Scope")}</Form.Label>
                            <Form.Select size="sm" value={filterMode} onChange={(e) => setFilterMode(e.target.value)}>
                                <option value="PLANNED_OR_ACTIVE">{tr("Planned or Active")}</option>
                                <option value="PLANNED">{tr("Target Plan Only")}</option>
                                <option value="DELAYED">{tr("Delayed Only")}</option>
                                <option value="RUNNING">{tr("Running")}</option>
                                <option value="COMPLETED">{tr("All 13 Done")}</option>
                                <option value="ALL">{tr("All Containers")}</option>
                            </Form.Select>
                        </Col>
                        <Col xl={2} md={4} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">{tr("Health Status")}</Form.Label>
                            <Form.Select size="sm" value={healthSliceFilter} onChange={(e) => setHealthSliceFilter(e.target.value)}>
                                <option value="">{tr("All Health")}</option>
                                <option value="ON_TRACK">{tr("On Track")}</option>
                                <option value="DELAYED">{tr("Delayed")}</option>
                                <option value="COMPLETED">{tr("Completed")}</option>
                                <option value="NOT_STARTED">{tr("Not Started")}</option>
                            </Form.Select>
                        </Col>
                        <Col xl={2} md={4} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">{tr("Stage / Bottleneck")}</Form.Label>
                            <Form.Select size="sm" value={stageBottleneckFilter} onChange={(e) => setStageBottleneckFilter(e.target.value)}>
                                <option value="">{tr("All 13 Stages")}</option>
                                {stageAnalytics.map((s) => (
                                    <option key={s.DepartmentId || s.DepartmentName} value={s.DepartmentName}>
                                        {s.DepartmentSequence}. {s.DepartmentName} ({toNum(s.TotalBacklogUnits).toLocaleString()}{tr(" left)\n                                    ")}</option>
                                ))}
                            </Form.Select>
                        </Col>
                        <Col xl={2} md={4} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">{tr("Plan / Backlog")}</Form.Label>
                            <Form.Select size="sm" value={`${planFilter}|${backlogFilter}`} onChange={(e) => {
                                const [p, b] = e.target.value.split("|");
                                setPlanFilter(p);
                                setBacklogFilter(b);
                            }}>
                                <option value="ALL|ALL">{tr("All Plan & Backlog")}</option>
                                <option value="PLANNED|ALL">{tr("Planned Only")}</option>
                                <option value="UNPLANNED|ALL">{tr("Unplanned Only")}</option>
                                <option value="ALL|HAS_BACKLOG">{tr("Has Pending Backlog")}</option>
                                <option value="ALL|NO_BACKLOG">{tr("Zero Backlog (Done)")}</option>
                                <option value="ALL|DEADLINE_EXCEEDED">{tr("Insp. Deadline Exceeded")}</option>
                            </Form.Select>
                        </Col>
                        <Col xl={2} md={4} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">{tr("Order Size (PCS)")}</Form.Label>
                            <Form.Select size="sm" value={qtySizeFilter} onChange={(e) => setQtySizeFilter(e.target.value)}>
                                <option value="ALL">{tr("All Sizes")}</option>
                                <option value="SMALL">{tr("< 100 pcs")}</option>
                                <option value="MEDIUM">{tr("100 – 500 pcs")}</option>
                                <option value="LARGE">{tr("> 500 pcs")}</option>
                            </Form.Select>
                        </Col>
                        <Col xl={2} md={3} sm={6}>
                            <div className="d-flex justify-content-between align-items-center mb-1">
                                <Form.Label className="small fw-semibold mb-0">{tr("Insp. From")}</Form.Label>
                                <div className="d-flex gap-1">
                                    <button
                                        type="button"
                                        className={`btn btn-sm py-0 px-1 ${inspGapLocked ? "btn-primary" : "btn-outline-secondary"}`}
                                        style={{ fontSize: "10px", lineHeight: 1.3 }}
                                        onClick={() => setInspGapLocked((v) => !v)}
                                        title={tr("Auto-keep 1-month dynamic gap between Insp. From and Insp. To")}
                                    >{tr("\n                                        1M Lock\n                                    ")}</button>
                                    <button
                                        type="button"
                                        className={`btn btn-sm py-0 px-1 ${inspPreset === "ALL" ? "btn-dark" : "btn-outline-secondary"}`}
                                        style={{ fontSize: "10px", lineHeight: 1.3 }}
                                        onClick={() => applyInspPreset("ALL")}
                                        title={tr("Clear Inspection Date filter")}
                                    >{tr("\n                                        All Dates\n                                    ")}</button>
                                </div>
                            </div>
                            <Form.Control size="sm" type="date" value={inspFromDate} onChange={(e) => handleInspFromChange(e.target.value)} />
                        </Col>
                        <Col xl={2} md={3} sm={6}>
                            <div className="d-flex justify-content-between align-items-center mb-1">
                                <Form.Label className="small fw-semibold mb-0">{tr("Insp. To (+1M)")}</Form.Label>
                                <select
                                    className="form-select form-select-sm py-0"
                                    style={{ width: "auto", fontSize: "10px", height: "18px" }}
                                    value={inspPreset}
                                    onChange={(e) => applyInspPreset(e.target.value)}
                                >
                                    <option value="NEXT_1M">{tr("Next 1M")}</option>
                                    <option value="LAST_1M">{tr("Last 1M")}</option>
                                    <option value="ROLLING_1M">±15D (1M)</option>
                                    <option value="ALL">{tr("All Dates")}</option>
                                    {inspPreset === "CUSTOM" && <option value="CUSTOM">{tr("Custom 1M")}</option>}
                                </select>
                            </div>
                            <Form.Control size="sm" type="date" value={inspToDate} onChange={(e) => handleInspToChange(e.target.value)} />
                        </Col>
                        <Col xl={2} md={3} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">{tr("Plan From")}</Form.Label>
                            <Form.Control size="sm" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                        </Col>
                        <Col xl={2} md={3} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">{tr("Plan To")}</Form.Label>
                            <Form.Control size="sm" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                        </Col>
                        <Col xl={2} md={3} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">{tr("Sort By")}</Form.Label>
                            <Form.Select size="sm" value={sortMode} onChange={(e) => setSortMode(e.target.value)}>
                                <option value="DEFAULT">{tr("Default Order")}</option>
                                <option value="BACKLOG_DESC">{tr("Pending Qty (High → Low)")}</option>
                                <option value="DONE_DESC">{tr("Done Qty (High → Low)")}</option>
                                <option value="ORDER_DESC">{tr("Order PCS (High → Low)")}</option>
                                <option value="DELAY_DESC">{tr("Delay Days (High → Low)")}</option>
                                <option value="INSP_ASC">{tr("Inspection Date (Earliest)")}</option>
                                <option value="NAME_ASC">{tr("Container # (A → Z)")}</option>
                            </Form.Select>
                        </Col>
                        <Col xl={2} md={3} sm={6}>
                            <Form.Label className="small fw-semibold mb-1">{tr("Chart Containers")}</Form.Label>
                            <Form.Select size="sm" value={chartLimit} onChange={(e) => setChartLimit(Number(e.target.value))}>
                                <option value={12}>{tr("Top 12")}</option>
                                <option value={20}>{tr("Top 20")}</option>
                                <option value={30}>{tr("Top 30")}</option>
                                <option value={0}>{tr("All (up to 40)")}</option>
                            </Form.Select>
                        </Col>
                        <Col xl={2} md={3} sm={6}>
                            <Button variant="dark" size="sm" className="w-100" onClick={applySearchNow} disabled={loading}>{tr("\n                                Apply Server Filter\n                            ")}</Button>
                        </Col>
                    </Row>
                </Card.Body>
            </Card>

            {error && (
                <div className="alert alert-danger py-2 d-flex align-items-center gap-2 mb-2">
                    <FaExclamationTriangle /> <span>{error}</span>
                </div>
            )}

            {/* Slim Single-Row Executive Metric Strip */}
            <div className="d-flex flex-wrap gap-2 mb-3">
                <div
                    className="flex-fill px-3 py-2 border rounded shadow-sm bg-white d-flex justify-content-between align-items-center"
                    style={{ borderLeft: "4px solid #3b82f6", minWidth: 165 }}
                >
                    <span className="small fw-semibold text-muted">{tr("Tracked / Showing")}</span>
                    <span className="fw-bold text-dark">
                        {visibleContainers.length}
                        <span className="text-muted fw-normal small"> / {toNum(kpis.TotalContainers ?? kpis.totalContainers)} ({toNum(kpis.PlannedContainers ?? kpis.plannedContainers)}{tr(" planned)")}</span>
                    </span>
                </div>
                <div
                    className="flex-fill px-3 py-2 border rounded shadow-sm bg-white d-flex justify-content-between align-items-center"
                    style={{ borderLeft: "4px solid #0ea5e9", minWidth: 210 }}
                >
                    <span className="small fw-semibold text-muted">{tr("Stage Units")}</span>
                    <span className="fw-bold text-info">
                        {toNum(kpis.TotalCompletedUnits ?? kpis.totalCompletedUnits).toLocaleString()}
                        <span className="text-muted fw-normal small"> / {toNum(kpis.TotalTargetUnits ?? kpis.totalTargetUnits).toLocaleString()}{tr(" • Packed ")}{toNum(kpis.TotalPackedQty ?? kpis.totalPackedQty).toLocaleString()}</span>
                    </span>
                </div>
                <div
                    className="px-3 py-2 border rounded shadow-sm bg-white d-flex align-items-center gap-2"
                    style={{ borderLeft: "4px solid #ef4444", cursor: "pointer" }}
                    onClick={() => setFilterMode((prev) => (prev === "DELAYED" ? "PLANNED_OR_ACTIVE" : "DELAYED"))}
                    title={tr("Click to toggle Delayed Only scope")}
                >
                    <span className="small fw-semibold text-muted">{tr("Delayed")}</span>
                    <span className="fw-bold text-danger fs-6">{toNum(kpis.DelayedContainers ?? kpis.delayedContainers)}</span>
                </div>
                <div
                    className="px-3 py-2 border rounded shadow-sm bg-white d-flex align-items-center gap-2"
                    style={{ borderLeft: "4px solid #16a34a", cursor: "pointer" }}
                    onClick={() => setHealthSliceFilter((prev) => (prev === "ON_TRACK" ? "" : "ON_TRACK"))}
                    title={tr("Click to filter On Track")}
                >
                    <span className="small fw-semibold text-muted">{tr("On Track / Done")}</span>
                    <span className="fw-bold text-success fs-6">
                        {toNum(kpis.OnTrackContainers ?? kpis.onTrackContainers)} <span className="small text-muted fw-normal">({toNum(kpis.CompletedContainers ?? kpis.completedContainers)}{tr(" done)")}</span>
                    </span>
                </div>
                <div
                    className="flex-fill px-3 py-2 border rounded shadow-sm bg-white d-flex justify-content-between align-items-center"
                    style={{ borderLeft: "4px solid #f59e0b", minWidth: 200 }}
                >
                    <span className="small fw-semibold text-muted">{tr("Pending Backlog")}</span>
                    <span className="fw-bold text-warning">
                        {toNum(kpis.TotalBacklogQty ?? kpis.totalBacklogQty).toLocaleString()}{tr(" pcs\n                        ")}<span className="text-muted fw-normal small">{tr(" (Order ")}{toNum(kpis.TotalPlannedQty ?? kpis.totalPlannedQty).toLocaleString()})</span>
                    </span>
                </div>
            </div>

            {/* Level 1 Graphical Analytics Charts */}
            <Row className="g-3 mb-3">
                <Col lg={5}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Header className="bg-white border-bottom py-2 d-flex justify-content-between align-items-center flex-wrap gap-1">
                            <div>
                                <span className="fw-bold small text-dark">{tr("13-Stage Done vs. Pending Qty & Delays")}</span>
                                <div className="text-muted" style={{ fontSize: "0.7rem" }}>
                                    <span style={{ color: "#16a34a", fontWeight: 700 }}>{tr("Green = Done")}</span> &bull;{" "}
                                    <span style={{ color: "#d97706", fontWeight: 700 }}>{tr("Amber = Pending")}</span> &bull;{" "}
                                    <span style={{ color: "#dc2626", fontWeight: 700 }}>{tr("Red Line = Delayed Containers")}</span>
                                </div>
                            </div>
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
                                <>
                                    <ReactApexChart
                                        options={stageBottleneckChart.options}
                                        series={stageBottleneckChart.series}
                                        type="line"
                                        height={310}
                                    />
                                    {stageBottleneckChart.topBottleneck && (
                                        <div className="mt-1 px-2 py-1 rounded small d-flex flex-wrap justify-content-between align-items-center bg-light border">
                                            <span>
                                                <strong className="text-danger">{tr("Top Bottleneck:")}</strong>{" "}
                                                <strong>{stageBottleneckChart.topBottleneck.DepartmentName}</strong>
                                            </span>
                                            <span>
                                                <strong>{toNum(stageBottleneckChart.topBottleneck.TotalBacklogUnits).toLocaleString()}</strong>{tr(" pending •")}{" "}
                                                <strong className="text-danger">{toNum(stageBottleneckChart.topBottleneck.DelayedContainersCount)}</strong>{tr(" delayed\n                                            ")}</span>
                                        </div>
                                    )}
                                </>
                            )}
                        </Card.Body>
                    </Card>
                </Col>

                <Col lg={3}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Header className="bg-white border-bottom py-2 d-flex justify-content-between align-items-center">
                            <span className="fw-bold small text-dark">{tr("Schedule Health Split")}</span>
                            {healthSliceFilter && (
                                <Badge bg="dark" style={{ cursor: "pointer" }} onClick={() => setHealthSliceFilter("")}>
                                    {HEALTH_META[healthSliceFilter]?.label || healthSliceFilter} &times;
                                </Badge>
                            )}
                        </Card.Header>
                        <Card.Body className="p-2 d-flex flex-column justify-content-between">
                            {loading ? (
                                <div className="text-center py-5"><Spinner animation="border" size="sm" /></div>
                            ) : healthDonutChart.series.length > 0 ? (
                                <>
                                    <ReactApexChart
                                        options={healthDonutChart.options}
                                        series={healthDonutChart.series}
                                        type="donut"
                                        height={220}
                                    />
                                    <div className="d-flex flex-column gap-1 mt-1 pt-2 border-top" style={{ fontSize: "0.75rem" }}>
                                        {healthDonutChart.keys.map((k) => {
                                            const meta = HEALTH_META[k] || { label: k, bg: "#94a3b8" };
                                            return (
                                                <div
                                                    key={k}
                                                    onClick={() => setHealthSliceFilter((prev) => (prev === k ? "" : k))}
                                                    className="d-flex justify-content-between align-items-center px-2 py-1 rounded"
                                                    style={{
                                                        cursor: "pointer",
                                                        backgroundColor: healthSliceFilter === k ? (isDark ? "#2a2a44" : "#e2e8f0") : "transparent"
                                                    }}
                                                >
                                                    <span className="d-flex align-items-center gap-2">
                                                        <span style={{ width: 9, height: 9, backgroundColor: meta.bg, display: "inline-block" }} />
                                                        <strong>{meta.label}</strong>
                                                    </span>
                                                    <span>
                                                        <strong>{healthDonutChart.counts[k]}</strong> ({toNum(healthDonutChart.pcsMap[k]).toLocaleString()}{tr(" pcs)\n                                                    ")}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </>
                            ) : (
                                <span className="text-muted small text-center py-5">{tr("No data")}</span>
                            )}
                        </Card.Body>
                    </Card>
                </Col>

                <Col lg={4}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Header className="bg-white border-bottom py-2 d-flex justify-content-between align-items-center flex-wrap gap-1">
                            <div>
                                <span className="fw-bold small text-dark">{tr("Container Done vs. Pending Qty")}</span>
                                <div className="text-muted" style={{ fontSize: "0.7rem" }}>
                                    <span style={{ color: "#16a34a", fontWeight: 700 }}>{tr("Green = Done")}</span> &bull;{" "}
                                    <span style={{ color: "#d97706", fontWeight: 700 }}>{tr("Amber = Pending")}</span>{tr(" • Right = Done/Target\n                                ")}</div>
                            </div>
                            <span className="small text-muted">{tr("Showing ")}{Math.min(chartLimit > 0 ? chartLimit : 40, visibleContainers.length)}{tr(" of ")}{visibleContainers.length}</span>
                        </Card.Header>
                        <Card.Body className="p-2">
                            {loading ? (
                                <div className="text-center py-5"><Spinner animation="border" size="sm" /></div>
                            ) : visibleContainers.length > 0 ? (
                                <ReactApexChart
                                    options={containerRankingChart.options}
                                    series={containerRankingChart.series}
                                    type="bar"
                                    height={containerRankingChart.height}
                                />
                            ) : (
                                <div className="text-center py-5 text-muted small">{tr("No matching containers")}</div>
                            )}
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            {/* Level 1 Clickable Container Start-to-End Table */}
            <Card className="border-0 shadow-sm">
                <Card.Header className="bg-white border-bottom py-2 d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <div className="fw-bold text-dark d-flex align-items-center gap-2">
                        <FaProjectDiagram className="text-primary" />{tr("\n                        Containers Plan vs. Actual Matrix (")}{visibleContainers.length})
                    </div>
                    <span className="small text-muted">{tr("Click any row for 13-stage breakdown")}</span>
                </Card.Header>
                <Card.Body className="p-0">
                    {loading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" variant="primary" />
                            <div className="mt-2 text-muted small">{tr("Comparing Target Plans vs Floor Entries across 13 stages...")}</div>
                        </div>
                    ) : visibleContainers.length === 0 ? (
                        <div className="text-center py-5 text-muted">{tr("\n                            No containers match the current filters.\n                            ")}{(inspFromDate || inspToDate) && (
                                <Button variant="link" size="sm" className="ms-2 p-0" onClick={() => applyInspPreset("ALL")}>{tr("\n                                    Show All Dates\n                                ")}</Button>
                            )}
                        </div>
                    ) : (
                        <div className="table-responsive">
                            <Table hover className="mb-0 align-middle" style={{ fontSize: "0.84rem" }}>
                                <thead className="table-light">
                                    <tr>
                                        <th>{tr("Container #")}</th>
                                        <th className="text-center">{tr("Items / Order Qty")}</th>
                                        <th>{tr("Inspection Date")}</th>
                                        <th>{tr("Planned Window")}</th>
                                        <th>{tr("Actual Activity")}</th>
                                        <th className="text-center">{tr("Schedule Status")}</th>
                                        <th className="text-center">{tr("Stages Done (13)")}</th>
                                        <th>{tr("Current / Bottleneck")}</th>
                                        <th style={{ minWidth: 175 }}>{tr("Stage Units (Done / Target)")}</th>
                                        <th className="text-center">{tr("Health")}</th>
                                        <th className="text-center">{tr("Drill-Down")}</th>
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
                                                        <span className="badge bg-light text-primary border" style={{ fontSize: "0.68rem" }}>{tr("Planned")}</span>
                                                    ) : (
                                                        <span className="badge bg-light text-secondary border" style={{ fontSize: "0.68rem" }}>{tr("Unplanned")}</span>
                                                    )}
                                                    {toNum(c.OutSourceDaysInfo) > 0 && (
                                                        <span className="badge bg-light text-muted border" style={{ fontSize: "0.68rem" }} title={tr("Informational only in Target Plan; no floor entry")}>{tr("\n                                                            OutSrc Info: ")}{c.OutSourceDaysInfo}d
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="text-center">
                                                <div className="fw-semibold">{c.ItemCount}{tr(" items")}</div>
                                                <div className="text-muted small">{toNum(c.TotalPlannedQty)}{tr(" pcs")}</div>
                                            </td>
                                            <td className="small">{formatDate(c.InspectionDate)}</td>
                                            <td className="small">
                                                {c.PlanStartDate ? (
                                                    <span>{formatDate(c.PlanStartDate)} <FaArrowRight className="mx-1 text-muted" size={10} /> {formatDate(c.PlanEndDate)}</span>
                                                ) : (
                                                    <span className="text-muted">{tr("Not Planned")}</span>
                                                )}
                                            </td>
                                            <td className="small">
                                                {c.ActualStartDate ? (
                                                    <span>{formatDate(c.ActualStartDate)} <FaArrowRight className="mx-1 text-muted" size={10} /> {formatDate(c.ActualEndDate)}</span>
                                                ) : (
                                                    <span className="text-muted">{tr("No Activity Yet")}</span>
                                                )}
                                            </td>
                                            <td className="text-center">{getVariancePill(c.ScheduleVarianceDays)}</td>
                                            <td className="text-center">
                                                <span className="fw-bold">{c.CompletedStagesCount}</span> / {c.TotalStagesCount}
                                                {toNum(c.DelayedStagesCount) > 0 && (
                                                    <div className="text-danger" style={{ fontSize: "0.71rem" }}>{c.DelayedStagesCount}{tr(" delayed")}</div>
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
                                                    <span>{toNum(c.TotalCompletedUnits).toLocaleString()} / {toNum(c.TotalTargetUnits).toLocaleString()}</span>
                                                    <span className="text-muted">{toNum(c.TotalPendingUnits ?? c.TotalBacklogQty).toLocaleString()}{tr(" left")}</span>
                                                </div>
                                                <ProgressBar
                                                    now={toNum(c.TotalTargetUnits) > 0 ? (toNum(c.TotalCompletedUnits) * 100) / toNum(c.TotalTargetUnits) : 0}
                                                    variant={c.HealthStatus === "DELAYED" ? "danger" : c.HealthStatus === "COMPLETED" ? "success" : "info"}
                                                    style={{ height: 7 }}
                                                />
                                            </td>
                                            <td className="text-center">{getHealthBadge(c.HealthStatus)}</td>
                                            <td className="text-center" onClick={(e) => { e.stopPropagation(); openContainerModal(c); }}>
                                                <Button variant="outline-primary" size="sm" style={{ fontSize: "0.75rem" }}>
                                                    <FaEye className="me-1" />{tr(" Open Flow\n                                                ")}</Button>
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
                            <div className="small text-info fw-semibold">{tr("\n                                Level 2 • Container Start-to-End Lifecycle\n                            ")}</div>
                            <h5 className="mb-0 fw-bold text-white d-flex align-items-center gap-2">
                                <span>{tr("Container ")}{selectedContainer?.ContainerNumber || containerHeader?.ContainerNumber}</span>
                                {containerHeader && (
                                    <Badge bg="info" text="dark" className="fs-6">
                                        {toNum(containerHeader.TotalCompletedUnits).toLocaleString()} / {toNum(containerHeader.TotalTargetUnits).toLocaleString()}{tr(" Units Done\n                                    ")}</Badge>
                                )}
                                {toNum(containerHeader?.OutSourceDaysInfo) > 0 && (
                                    <Badge bg="secondary" title={tr("Informational only in Target Plan; zero floor reporting")}>{tr("\n                                        Outsource Plan Info: ")}{containerHeader.OutSourceDaysInfo}d
                                    </Badge>
                                )}
                            </h5>
                        </div>
                        {containerHeader && (
                            <div className="d-flex flex-wrap gap-3 small text-light">
                                <span><FaCalendarAlt className="me-1" />{tr("Insp: ")}<strong>{formatDate(containerHeader.InspectionDate)}</strong></span>
                                <span>{tr("Plan: ")}<strong>{formatDate(containerHeader.PlanStartDate)} &rarr; {formatDate(containerHeader.PlanEndDate)}</strong></span>
                                <span>{tr("Actual: ")}<strong>{formatDate(containerHeader.ActualStartDate)} &rarr; {formatDate(containerHeader.ActualEndDate)}</strong></span>
                            </div>
                        )}
                    </div>
                </Modal.Header>

                <Modal.Body>
                    {containerLoading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" variant="primary" />
                            <div className="mt-2 text-muted small">{tr("Loading 13-stage timeline & item breakdown...")}</div>
                        </div>
                    ) : (
                        <>
                            {/* Compact Summary Metric Bar */}
                            {containerHeader && (
                                <div className="d-flex flex-wrap gap-2 mb-3">
                                    <div className="px-3 py-1 border rounded bg-white d-flex align-items-center gap-2 small">
                                        <span className="text-muted">{tr("Order:")}</span>
                                        <strong>{containerHeader.ItemCount}{tr(" items / ")}{toNum(containerHeader.TotalQty)}{tr(" pcs")}</strong>
                                        {containerHeader.ContractNos && <span className="text-muted">({containerHeader.ContractNos})</span>}
                                    </div>
                                    <div className="px-3 py-1 border rounded bg-white d-flex align-items-center gap-2 small">
                                        <span className="text-muted">{tr("Stages:")}</span>
                                        <strong className="text-success">{containerHeader.CompletedStagesCount} / {containerHeader.TotalStagesCount}</strong>
                                        {toNum(containerHeader.DelayedStagesCount) > 0 && (
                                            <span className="text-danger fw-bold">({containerHeader.DelayedStagesCount}{tr(" delayed)")}</span>
                                        )}
                                    </div>
                                    <div className="px-3 py-1 border rounded bg-white d-flex align-items-center gap-2 small">
                                        <span className="text-muted">{tr("Variance:")}</span>
                                        {getVariancePill(containerHeader.ScheduleVarianceDays)}
                                        <span className="text-muted">{containerHeader.IsDeadlineExceeded ? "Exceeds Insp." : "Within Insp."}</span>
                                    </div>
                                </div>
                            )}

                            {/* Sub-Tabs Inside Container Modal */}
                            <Nav variant="pills" activeKey={containerActiveTab} onSelect={(k) => setContainerActiveTab(k || "pipeline")} className="mb-2 bg-white p-2 rounded shadow-sm gap-2">
                                <Nav.Item>
                                    <Nav.Link eventKey="pipeline" className="py-1 px-3 small fw-semibold">
                                        <FaProjectDiagram className="me-1" />{tr(" 13-Stage Pipeline\n                                    ")}</Nav.Link>
                                </Nav.Item>
                                <Nav.Item>
                                    <Nav.Link eventKey="charts" className="py-1 px-3 small fw-semibold">
                                        <FaChartBar className="me-1" />{tr(" Gantt & Variance\n                                    ")}</Nav.Link>
                                </Nav.Item>
                                <Nav.Item>
                                    <Nav.Link eventKey="table" className="py-1 px-3 small fw-semibold">
                                        <FaListUl className="me-1" />{tr(" Comparison Table\n                                    ")}</Nav.Link>
                                </Nav.Item>
                                <Nav.Item>
                                    <Nav.Link eventKey="items" className="py-1 px-3 small fw-semibold">
                                        <FaBoxes className="me-1" />{tr(" Items (")}{containerItems.length})
                                    </Nav.Link>
                                </Nav.Item>
                            </Nav>

                            {/* TAB 1: High-Density Filterable 13-Stage Pipeline Strip Table */}
                            {containerActiveTab === "pipeline" && (
                                <div>
                                    <div className="d-flex flex-wrap gap-1 mb-2">
                                        {[
                                            { id: "ALL", label: `All (${containerStages.length})` },
                                            { id: "DELAYED", label: `Delayed (${containerStages.filter((s) => s.StageStatus === "DELAYED").length})` },
                                            { id: "IN_PROGRESS", label: `Running (${containerStages.filter((s) => s.StageStatus === "IN_PROGRESS" || s.StageStatus === "ON_TRACK").length})` },
                                            { id: "COMPLETED", label: `Done (${containerStages.filter((s) => s.StageStatus === "COMPLETED").length})` },
                                            { id: "NOT_STARTED", label: `Not Started (${containerStages.filter((s) => s.StageStatus === "NOT_STARTED").length})` },
                                        ].map((f) => (
                                            <Button
                                                key={f.id}
                                                size="sm"
                                                variant={stageStatusFilter === f.id ? "primary" : "outline-secondary"}
                                                style={{ fontSize: "0.75rem", padding: "2px 10px" }}
                                                onClick={() => setStageStatusFilter(f.id)}
                                            >
                                                {f.label}
                                            </Button>
                                        ))}
                                    </div>
                                    <div className="table-responsive border rounded bg-white">
                                        <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem" }}>
                                            <thead className="table-light">
                                                <tr>
                                                    <th># / Stage</th>
                                                    <th>{tr("Plan Window")}</th>
                                                    <th>{tr("Actual Window")}</th>
                                                    <th className="text-end">{tr("Done / Target")}</th>
                                                    <th className="text-end">{tr("Pending")}</th>
                                                    <th style={{ minWidth: 110 }}>{tr("Progress")}</th>
                                                    <th className="text-center">{tr("Variance")}</th>
                                                    <th className="text-center">{tr("Status")}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {containerStages
                                                    .filter((st) => {
                                                        if (stageStatusFilter === "ALL") return true;
                                                        if (stageStatusFilter === "IN_PROGRESS") return st.StageStatus === "IN_PROGRESS" || st.StageStatus === "ON_TRACK";
                                                        return st.StageStatus === stageStatusFilter;
                                                    })
                                                    .map((st) => {
                                                        const tgt = toNum(st.TargetUnits);
                                                        const done = toNum(st.CompletedUnits);
                                                        const pct = tgt > 0 ? Math.min(100, (done * 100) / tgt) : toNum(st.CompletionPct);
                                                        return (
                                                            <tr key={st.DepartmentId} onClick={() => openStageModal(st)} style={{ cursor: "pointer" }}>
                                                                <td>
                                                                    <div className="d-flex align-items-center gap-1 fw-bold">
                                                                        <span className="badge bg-dark">#{st.DepartmentSequence}</span>
                                                                        <span>{st.DepartmentName}</span>
                                                                        {st.IsParallel && <span className="badge" style={{ fontSize: "0.62rem", background: "#fdf2f8", color: "#be185d" }}>{tr("Parallel")}</span>}
                                                                        {st.IsMachineTracking && <span className="badge bg-light text-secondary border" style={{ fontSize: "0.62rem" }}>{tr("Machine")}</span>}
                                                                    </div>
                                                                </td>
                                                                <td className="small text-muted">
                                                                    {st.PlanStart ? `${formatDate(st.PlanStart)} → ${formatDate(st.PlanEnd)} (${toNum(st.PlannedDays)}d)` : "-"}
                                                                </td>
                                                                <td className="small">
                                                                    {st.ActualStart ? `${formatDate(st.ActualStart)} → ${formatDate(st.ActualEnd || st.LastActivityDate)} (${toNum(st.ActualDurationDays)}d)` : "-"}
                                                                </td>
                                                                <td className="text-end fw-bold">{done.toLocaleString()} / {tgt.toLocaleString()} {st.UnitLabel}</td>
                                                                <td className="text-end fw-semibold text-warning">{toNum(st.PendingBacklog).toLocaleString()}</td>
                                                                <td>
                                                                    <ProgressBar
                                                                        now={pct}
                                                                        variant={st.StageStatus === "DELAYED" ? "danger" : done >= tgt && tgt > 0 ? "success" : "info"}
                                                                        style={{ height: 6 }}
                                                                    />
                                                                </td>
                                                                <td className="text-center">{getVariancePill(st.EndVarianceDays)}</td>
                                                                <td className="text-center">{getHealthBadge(st.StageStatus)}</td>
                                                            </tr>
                                                        );
                                                    })}
                                            </tbody>
                                        </Table>
                                    </div>
                                </div>
                            )}

                            {/* TAB 2: Gantt & Days Variance Charts */}
                            {containerActiveTab === "charts" && (
                                <Row className="g-3">
                                    <Col xs={12}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Header className="bg-white py-2 d-flex justify-content-between align-items-center">
                                                <span className="fw-bold small">{tr("Planned vs. Actual Timeline Gantt Chart (Click Any Bar to Drill Into Stage Items & Logs)")}</span>
                                                <span className="small text-muted">{tr("Purple: Planned Window | Green/Amber/Red: Actual Window")}</span>
                                            </Card.Header>
                                            <Card.Body className="p-2">
                                                {containerGanttChart.hasDates ? (
                                                    <ReactApexChart
                                                        options={containerGanttChart.options}
                                                        series={containerGanttChart.series}
                                                        type="rangeBar"
                                                        height={460}
                                                    />
                                                ) : (
                                                    <div className="text-center py-5 text-muted small">{tr("\n                                                        No Planned dates or Actual timestamps recorded yet for this container.\n                                                    ")}</div>
                                                )}
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col xs={12}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Header className="bg-white py-2">
                                                <span className="fw-bold small">{tr("Planned Days vs. Actual Duration Days & Stage Completed Qty")}</span>
                                            </Card.Header>
                                            <Card.Body className="p-2">
                                                <ReactApexChart
                                                    options={containerDaysBarChart.options}
                                                    series={containerDaysBarChart.series}
                                                    type="line"
                                                    height={360}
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
                                                        <th>{tr("Seq")}</th>
                                                        <th>{tr("Department Stage")}</th>
                                                        <th className="text-center">{tr("Plan Days")}</th>
                                                        <th>{tr("Plan Window")}</th>
                                                        <th className="text-center">{tr("Actual Days")}</th>
                                                        <th>{tr("Actual Start → End/Last")}</th>
                                                        <th className="text-center">{tr("Start Var")}</th>
                                                        <th className="text-center">{tr("End Var")}</th>
                                                        <th className="text-end">{tr("Done / Target")}</th>
                                                        <th className="text-end">{tr("Backlog")}</th>
                                                        <th className="text-center">{tr("Status")}</th>
                                                        <th className="text-center">{tr("Logs")}</th>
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
                                                            <td className="text-center">{getHealthBadge(st.StageStatus)}</td>
                                                            <td className="text-center">
                                                                <Button size="sm" variant="outline-primary" style={{ fontSize: "0.72rem" }}>{tr("\n                                                                    Drill (")}{toNum(st.EntryLogsCount)})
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
                                    <Card.Header className="bg-white py-2 small text-muted">{tr("\n                                        Kisi bhi Item par click karke us Item ki Start (Wood Issue) → End (Dispatch) stage history dekhein:\n                                    ")}</Card.Header>
                                    <Card.Body className="p-0">
                                        <div className="table-responsive">
                                            <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem" }}>
                                                <thead className="table-light">
                                                    <tr>
                                                        <th>{tr("Item Code & Name")}</th>
                                                        <th>{tr("Contract #")}</th>
                                                        <th className="text-center">{tr("Order Qty")}</th>
                                                        <th>{tr("Plan Window")}</th>
                                                        <th>{tr("Actual Window")}</th>
                                                        <th className="text-center">{tr("Stages Done")}</th>
                                                        <th className="text-center">{tr("Delayed")}</th>
                                                        <th>{tr("Current Stage")}</th>
                                                        <th style={{ minWidth: 150 }}>{tr("Done / Target Qty")}</th>
                                                        <th className="text-center">{tr("Inspect")}</th>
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
                                                                <div className="small fw-bold mb-1">
                                                                    {toNum(it.TotalCompletedUnits).toLocaleString()} / {toNum(it.TotalTargetUnits).toLocaleString()}
                                                                </div>
                                                                <div className="text-muted" style={{ fontSize: "0.7rem" }}>{tr("\n                                                                    Packed: ")}{toNum(it.PackingDoneQty)} | {tr("Dispatched: ")}{toNum(it.DispatchDoneQty)} / {toNum(it.OrderQty)}{tr(" pcs\n                                                                ")}</div>
                                                                <ProgressBar
                                                                    now={toNum(it.TotalTargetUnits) > 0 ? (toNum(it.TotalCompletedUnits) * 100) / toNum(it.TotalTargetUnits) : 0}
                                                                    variant="info"
                                                                    style={{ height: 5 }}
                                                                    className="mt-1"
                                                                />
                                                            </td>
                                                            <td className="text-center">
                                                                <Button size="sm" variant="outline-dark" style={{ fontSize: "0.72rem" }}>{tr("\n                                                                    Stage View →\n                                                                ")}</Button>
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
                    <Button variant="secondary" size="sm" onClick={() => setContainerModalOpen(false)}>{tr("Close")}</Button>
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
                        <div className="small text-white-50">{tr("\n                            Container ")}{selectedContainer?.ContainerNumber}{tr(" → Item Start-to-End Flow\n                        ")}</div>
                        <h6 className="mb-0 fw-bold text-white">
                            {selectedItem?.ItemCode} — {selectedItem?.ItemName}{tr(" (Qty: ")}{toNum(selectedItem?.OrderQty)})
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
                                        <th>{tr("Seq")}</th>
                                        <th>{tr("Stage")}</th>
                                        <th>{tr("Plan (")}{selectedItem?.ItemCode})</th>
                                        <th>{tr("Actual Start → End")}</th>
                                        <th className="text-end">{tr("Done / Target")}</th>
                                        <th className="text-center">{tr("End Var")}</th>
                                        <th className="text-end">{tr("Backlog")}</th>
                                        <th className="text-center">{tr("Status")}</th>
                                        <th className="text-center">{tr("Logs")}</th>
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
                                            <td className="text-end fw-bold text-danger">{toNum(st.PendingBacklog)} {st.UnitLabel}</td>
                                            <td className="text-center">{getHealthBadge(st.StageStatus)}</td>
                                            <td className="text-center">
                                                <Button size="sm" variant="outline-primary" style={{ fontSize: "0.72rem" }}>{tr("\n                                                    Open (")}{toNum(st.EntryLogsCount)})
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
                        <FaArrowLeft className="me-1" />{tr(" Back to Container\n                    ")}</Button>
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
                            <div className="small text-light opacity-75">{tr("\n                                Level 3 • Container ")}{selectedContainer?.ContainerNumber}{tr(" → Stage #")}{selectedStage?.DepartmentSequence} {selectedStage?.DepartmentName}
                                {stageFilterItemId ? " (Single Item Filter Active)" : ""}
                            </div>
                            <h5 className="mb-0 fw-bold text-white">
                                {selectedStage?.DepartmentName}{tr(" — Item-by-Item Planned vs. Actual & Backlog\n                            ")}</h5>
                        </div>
                        <Button variant="light" size="sm" onClick={() => openLogsModal(null)} disabled={stageFloorLogs.length === 0}>
                            <FaCogs className="me-1" />{tr(" View All Floor Logs (")}{stageFloorLogs.length})
                        </Button>
                    </div>
                </Modal.Header>
                <Modal.Body>
                    {stageLoading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" variant="primary" />
                            <div className="mt-2 small text-muted">{tr("Fetching item breakdown & machine/batch floor logs...")}</div>
                        </div>
                    ) : (
                        <>
                            {selectedStage && (
                                <Row className="g-2 mb-3">
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">{tr("Planned Window")}</div>
                                                <div className="fw-bold small">
                                                    {selectedStage.PlanStart ? `${formatDate(selectedStage.PlanStart)} → ${formatDate(selectedStage.PlanEnd)} (${toNum(selectedStage.PlannedDays)}d)` : tr("No Plan")}
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">{tr("Actual Window")}</div>
                                                <div className="fw-bold small text-primary">
                                                    {selectedStage.ActualStart ? `${formatDate(selectedStage.ActualStart)} → ${formatDate(selectedStage.ActualEnd || selectedStage.LastActivityDate)}` : tr("Not Started")}
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">{tr("Done vs Target / Backlog")}</div>
                                                <div className="fw-bold small">
                                                    {toNum(selectedStage.CompletedUnits)} / {toNum(selectedStage.TargetUnits)} {selectedStage.UnitLabel}{" "}
                                                    <span className="text-danger">({toNum(selectedStage.PendingBacklog)}{tr(" left)")}</span>
                                                </div>
                                            </Card.Body>
                                        </Card>
                                    </Col>
                                    <Col md={3} sm={6}>
                                        <Card className="border-0 shadow-sm">
                                            <Card.Body className="py-2 px-3">
                                                <div className="small text-muted">{tr("Schedule Variance & Source")}</div>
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
                                        <span>{tr("Item Completed vs. Pending Qty inside ")}{selectedStage?.DepartmentName}{tr(" (Click Bar for Floor Logs)")}</span>
                                        <span className="text-muted fw-normal">{stageItemBreakdown.length}{tr(" items")}</span>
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
                                    <span>{tr("Items in ")}{selectedStage?.DepartmentName}{tr(" (Click Item / View Logs for Granular Timestamps)")}</span>
                                    <span className="text-muted fw-normal">{stageFloorLogs.length}{tr(" floor log entries found")}</span>
                                </Card.Header>
                                <Card.Body className="p-0">
                                    <div className="table-responsive">
                                        <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem" }}>
                                            <thead className="table-light">
                                                <tr>
                                                    <th>{tr("Item Code & Name")}</th>
                                                    <th>{tr("Contract #")}</th>
                                                    <th>{tr("Plan Window")}</th>
                                                    <th>{tr("Actual Start → End")}</th>
                                                    <th className="text-end">{tr("Done / Target")}</th>
                                                    <th className="text-end">{tr("Backlog")}</th>
                                                    <th className="text-center">{tr("End Var")}</th>
                                                    <th className="text-center">{tr("Source")}</th>
                                                    <th className="text-center">{tr("Audit Logs")}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {stageItemBreakdown.map((item) => {
                                                    const itemLogCount = stageLogCountMap.get(Number(item.ContainerLId)) || 0;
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
                                                            <td className="text-center">
                                                                <span className="badge bg-light text-dark border" style={{ fontSize: "0.7rem" }}>{item.DataSource}</span>
                                                            </td>
                                                            <td className="text-center">
                                                                <Button size="sm" variant="outline-dark" style={{ fontSize: "0.72rem" }}>{tr("\n                                                                    Logs (")}{itemLogCount}) &rarr;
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
                        <FaArrowLeft className="me-1" />{tr(" Back\n                    ")}</Button>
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
                            <div className="small text-info">{tr("\n                                Level 4 • Container ")}{selectedContainer?.ContainerNumber} &rarr; {selectedStage?.DepartmentName}
                                {logsFilterItem ? ` → ${logsFilterItem.ItemCode}` : ""}
                            </div>
                            <h6 className="mb-0 fw-bold text-white">{tr("\n                                Granular Machine, Component & Batch Floor Entry Audit Logs (")}{filteredFloorLogs.length})
                            </h6>
                        </div>
                        <Button variant="outline-success" size="sm" onClick={exportLogsExcel} disabled={filteredFloorLogs.length === 0}>
                            <FaFileExcel className="me-1" />{tr(" Export Logs\n                        ")}</Button>
                    </div>
                </Modal.Header>
                <Modal.Body>
                    <Row className="g-2 mb-3 align-items-center">
                        <Col md={5}>
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-white"><FaSearch className="text-muted" /></span>
                                <Form.Control
                                    type="text"
                                    placeholder={tr("Filter component, machine, item code, user...")}
                                    value={logsSearch}
                                    onChange={(e) => setLogsSearch(e.target.value)}
                                />
                            </div>
                        </Col>
                        <Col md={7} className="d-flex justify-content-end gap-2">
                            {logsFilterItem && (
                                <Button variant="outline-primary" size="sm" onClick={() => setLogsFilterItem(null)}>{tr("\n                                    Show All Items in ")}{selectedStage?.DepartmentName}
                                </Button>
                            )}
                            <span className="small text-muted align-self-center">
                                <FaInfoCircle className="me-1" />{tr(" Shows live QR machine scans, component dates, & batch transfer logs\n                            ")}</span>
                        </Col>
                    </Row>

                    {filteredFloorLogs.length === 0 ? (
                        <div className="text-center py-5 text-muted bg-white rounded shadow-sm">{tr("\n                            No floor entry logs recorded yet for this selection.\n                        ")}</div>
                    ) : (
                        <div className="table-responsive bg-white rounded shadow-sm">
                            <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.8rem" }}>
                                <thead className="table-light">
                                    <tr>
                                        <th>{tr("Log Type")}</th>
                                        <th>{tr("Item")}</th>
                                        <th>{tr("Component")}</th>
                                        <th>{tr("Machine / Source")}</th>
                                        <th className="text-center">{tr("Seq")}</th>
                                        <th className="text-end">{tr("Qty / Batch")}</th>
                                        <th>{tr("Start DateTime")}</th>
                                        <th>{tr("End DateTime")}</th>
                                        <th className="text-center">{tr("Duration")}</th>
                                        <th className="text-center">{tr("Status")}</th>
                                        <th>{tr("User")}</th>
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
                                            <td>{log.ComponentName || <span className="text-muted">{tr("Batch Level")}</span>}</td>
                                            <td className="fw-semibold">{log.MachineName || selectedStage?.DepartmentName}</td>
                                            <td className="text-center">{log.MachineSequence ?? "-"}</td>
                                            <td className="text-end fw-bold">{toNum(log.BatchQty)}</td>
                                            <td>{formatDateTime(log.StartDate)}</td>
                                            <td>{formatDateTime(log.EndDate)}</td>
                                            <td className="text-center">{formatDurationMins(log.DurationMinutes)}</td>
                                            <td className="text-center">
                                                {log.IsCompleted ? (
                                                    <span className="badge bg-success"><FaCheckCircle className="me-1" />{tr("Done")}</span>
                                                ) : log.StartDate ? (
                                                    <span className="badge bg-warning text-dark"><FaClock className="me-1" />{tr("Running")}</span>
                                                ) : (
                                                    <span className="badge bg-secondary">{tr("Pending")}</span>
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
                        <FaArrowLeft className="me-1" />{tr(" Back to Stage Breakdown\n                    ")}</Button>
                </Modal.Footer>
            </Modal>
        </div>
    );
};

export default ContainerComparisonReport;
