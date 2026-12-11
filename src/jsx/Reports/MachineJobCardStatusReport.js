import React, { useState, useEffect, useMemo, useCallback, useContext } from "react";
import { Card, Table, Form, Button, Spinner, Badge, Modal, Row, Col } from "react-bootstrap";
import ReactApexChart from "react-apexcharts";
import axios from "axios";
import * as XLSX from "xlsx";
import swal from "sweetalert";
import {
  FaIndustry,
  FaSync,
  FaFileExcel,
  FaSearch,
  FaUndo,
  FaPlayCircle,
  FaClock,
  FaArrowRight,
  FaBolt,
  FaRoute,
  FaForward,
  FaLayerGroup,
  FaChartBar,
  FaStopCircle,
  FaCheckCircle,
  FaEdit
} from "react-icons/fa";
import { API_WEB_URLS } from "../../constants/constAPI";
import { ThemeContext } from "../../context/ThemeContext";
import usePagePermissions from "../../helpers/usePagePermissions";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";
import { translateMachineName, translateCategory } from "../../i18n/dynamicTranslator";
import JobCardLineEditorModal from "../NewReportingSystem/JobCardLineEditorModal";

const getAuthHeaders = () => {
  try {
    const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
    const token =
      authUser?.token ||
      authUser?.Token ||
      localStorage.getItem("token") ||
      localStorage.getItem("jwtToken");
    if (token) {
      const clean = String(token).trim();
      return { Authorization: clean.startsWith("Bearer ") ? clean : `Bearer ${clean}` };
    }
  } catch {}
  return {};
};

const getExportPermission = (modulePath) => {
  try {
    const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
    const permissions = authUser?.permissions;
    const isAdmin =
      authUser?.role === 1 ||
      authUser?.roleId === 1 ||
      authUser?.Role === 1 ||
      authUser?.userType === 1 ||
      authUser?.UserType === 1 ||
      authUser?.userName?.toLowerCase() === "admin" ||
      authUser?.username?.toLowerCase() === "admin" ||
      authUser?.Name?.toLowerCase() === "admin" ||
      authUser?.roleNames?.toLowerCase().includes("admin");
    if (isAdmin || !permissions || permissions.length === 0) return true;
    const norm = (modulePath || "").toLowerCase().replace(/^\//, "");
    const perm = permissions.find(
      (p) => (p.ModulePath || p.Path)?.toLowerCase().replace(/^\//, "") === norm
    );
    return perm ? !!perm.IsExport : false;
  } catch {
    return true;
  }
};

const toNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const formatDateTime = (dt) => {
  if (!dt) return "-";
  try {
    const d = new Date(dt);
    if (isNaN(d.getTime())) return String(dt);
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    });
  } catch {
    return String(dt);
  }
};

const formatMins = (mins) => {
  const m = Math.max(0, Math.round(toNum(mins)));
  if (m === 0) return "-";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h >= 24) {
    const d = Math.floor(h / 24);
    const rh = h % 24;
    return rh > 0 ? `${d}d ${rh}h` : `${d}d`;
  }
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
};

// URL of the Job Card print page (JobCardForm) prefilled for this job card's shipment / item / category
const getJobCardPrintUrl = (r) => {
  const q = new URLSearchParams();
  if (r?.ContainerId) q.set("containerId", String(r.ContainerId));
  if (r?.ItemCode) q.set("itemCode", String(r.ItemCode));
  if (r?.ItemName) q.set("itemName", String(r.ItemName));
  if (r?.CategoryId) q.set("category", String(r.CategoryId));
  if (r?.JobCardNo) q.set("jobCardNo", String(r.JobCardNo));
  return `${process.env.PUBLIC_URL || ""}/JobCardForm?${q.toString()}`;
};

const JobCardLink = ({ r, className = "fw-bold text-primary" }) => (
  <a
    href={getJobCardPrintUrl(r)}
    target="_blank"
    rel="noopener noreferrer"
    className={className}
    style={{ textDecoration: "underline", textUnderlineOffset: 2 }}
    title={tr("Open Job Card in new tab")}
    onClick={(e) => e.stopPropagation()}
  >
    {r.JobCardNo}
  </a>
);

const BUCKET_META = {
  RUNNING_OR_ENDED_FROM_LAST: { label: "Running + Ended From Last M/C", bg: "dark" },
  RUNNING: { label: "Running Now", bg: "primary" },
  ENDED_FROM_LAST: { label: "Ended From Last M/C", bg: "warning", text: "dark" }
};

const MachineJobCardStatusReport = () => {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const { background } = useContext(ThemeContext) || {};
  const isDark =
    background?.value === "dark" ||
    document.body?.getAttribute("data-theme-version") === "dark";

  const { canView, canEdit } = usePagePermissions("MachineJobCardStatusReport");
  const canExport = useMemo(() => getExportPermission("MachineJobCardStatusReport"), []);

  // Filters (live only — no historical scope)
  const [lookbackDays, setLookbackDays] = useState("3");
  const [containerId, setContainerId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [machineTypeId, setMachineTypeId] = useState("");
  const [searchText, setSearchText] = useState("");
  const [hideZeroRows, setHideZeroRows] = useState(true);

  // Data
  const [loading, setLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState({});
  const [machines, setMachines] = useState([]);
  const [filterOptions, setFilterOptions] = useState({
    Containers: [],
    Categories: [],
    MachineTypes: []
  });

  // Sort state
  const [sortCol, setSortCol] = useState("RunningPlusEndedCount");
  const [sortAsc, setSortAsc] = useState(false);

  // Job Card – Machine list (same filters as the summary)
  const [jcRows, setJcRows] = useState([]);
  const [jcLoading, setJcLoading] = useState(false);
  const [jcSearch, setJcSearch] = useState("");
  const [endingKey, setEndingKey] = useState(null); // row being ended/closed
  const [syncing, setSyncing] = useState(false); // refreshing after an end/close

  // Close Job Card modal (Total close / close up to a machine in the sequence)
  const [closeModal, setCloseModal] = useState({
    open: false,
    row: null,
    loading: false,
    steps: [],
    mode: "TOTAL", // TOTAL | UPTO
    uptoId: "",
    running: false,
    stepStatus: {}, // JCMLId -> pending | working | done | error
    current: 0,
    error: "",
    finished: false
  });

  // Drill-down Modal State
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedMachine, setSelectedMachine] = useState(null);
  const [selectedBucket, setSelectedBucket] = useState("RUNNING_OR_ENDED_FROM_LAST");
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailRows, setDetailRows] = useState([]);
  const [modalSearch, setModalSearch] = useState("");

  // Job Card Route Timeline Sub-Modal
  const [routeModalOpen, setRouteModalOpen] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeHeader, setRouteHeader] = useState(null);
  const [routeSteps, setRouteSteps] = useState([]);
  const [lineEditor, setLineEditor] = useState({ open: false, jobCardId: 0, title: "" });

  const palette = useMemo(
    () =>
      isDark
        ? {
            pageBg: "#0f172a",
            cardBg: "#1e293b",
            headerBg: "#1e293b",
            footBg: "#0f172a",
            border: "#334155",
            text: "#f1f5f9",
            subText: "#94a3b8",
            axisText: "#cbd5e1",
            gridLine: "rgba(148,163,184,0.16)",
            inputBg: "#0f172a"
          }
        : {
            pageBg: "#f8fafc",
            cardBg: "#ffffff",
            headerBg: "#f1f5f9",
            footBg: "#f1f5f9",
            border: "#e2e8f0",
            text: "#0f172a",
            subText: "#64748b",
            axisText: "#334155",
            gridLine: "#e2e8f0",
            inputBg: "#ffffff"
          },
    [isDark]
  );

  const authUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("authUser") || "{}");
    } catch {
      return {};
    }
  }, []);
  const userId = authUser?.id || authUser?.ID || "0";

  const fetchSummary = useCallback(
    async (overrideParams = null) => {
      setLoading(true);
      setError("");
      try {
        const params = overrideParams || {
          lookbackDays: Number(lookbackDays || 3),
          containerId: containerId || undefined,
          categoryId: categoryId || undefined,
          machineTypeId: machineTypeId || undefined,
          search: searchText?.trim() || undefined
        };
        // Job Card – Machine list uses the same filters (all machines)
        setJcLoading(true);
        axios
          .get(`${API_WEB_URLS.BASE}${API_WEB_URLS.MACHINE_JOBCARD_STATUS_DETAILS}/${userId}/token`, {
            params: { ...params, bucket: "RUNNING_OR_ENDED_FROM_LAST" },
            headers: getAuthHeaders()
          })
          .then((dr) => {
            const dd = dr?.data?.Data || dr?.data?.data || {};
            setJcRows(dd.Rows || dd.rows || []);
          })
          .catch(() => setJcRows([]))
          .finally(() => setJcLoading(false));

        const res = await axios.get(
          `${API_WEB_URLS.BASE}${API_WEB_URLS.MACHINE_JOBCARD_STATUS_SUMMARY}/${userId}/token`,
          { params, headers: getAuthHeaders() }
        );
        const data = res?.data?.Data || res?.data?.data || {};
        setSummary(data.Summary || data.summary || {});
        setMachines(data.Machines || data.machines || []);
        const flt = data.Filters || data.filters;
        if (flt) {
          setFilterOptions({
            Containers: flt.Containers || flt.containers || [],
            Categories: flt.Categories || flt.categories || [],
            MachineTypes: flt.MachineTypes || flt.machineTypes || []
          });
        }
      } catch (err) {
        setError(
          err?.response?.data?.Message ||
            err?.message ||
            "Failed to load Machine-Wise Job Card Status Report."
        );
      } finally {
        setLoading(false);
      }
    },
    [userId, lookbackDays, containerId, categoryId, machineTypeId, searchText]
  );

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const fetchDrillDownDetails = useCallback(
    async (machineObj, bucketCode) => {
      if (!machineObj) return;
      setDetailLoading(true);
      setDetailError("");
      setDetailRows([]);
      try {
        const res = await axios.get(
          `${API_WEB_URLS.BASE}${API_WEB_URLS.MACHINE_JOBCARD_STATUS_DETAILS}/${userId}/token`,
          {
            params: {
              machineId: machineObj.MachineId,
              bucket: bucketCode,
              lookbackDays: Number(lookbackDays || 3),
              containerId: containerId || undefined,
              categoryId: categoryId || undefined,
              machineTypeId: machineTypeId || undefined,
              search: searchText?.trim() || undefined
            },
            headers: getAuthHeaders()
          }
        );
        const data = res?.data?.Data || res?.data?.data || {};
        setDetailRows(data.Rows || data.rows || []);
      } catch (err) {
        setDetailError(
          err?.response?.data?.Message ||
            err?.message ||
            "Failed to load Job Card details for this machine."
        );
      } finally {
        setDetailLoading(false);
      }
    },
    [userId, lookbackDays, containerId, categoryId, machineTypeId, searchText]
  );

  const handleOpenDrillDown = useCallback(
    (machineObj, bucketCode = "RUNNING_OR_ENDED_FROM_LAST") => {
      if (!machineObj) return;
      setSelectedMachine(machineObj);
      setSelectedBucket(bucketCode);
      setModalSearch("");
      setDetailModalOpen(true);
      fetchDrillDownDetails(machineObj, bucketCode);
    },
    [fetchDrillDownDetails]
  );

  const handleSwitchModalBucket = (bucketCode) => {
    setSelectedBucket(bucketCode);
    if (selectedMachine) {
      fetchDrillDownDetails(selectedMachine, bucketCode);
    }
  };

  const handleOpenJobCardRoute = async (jobCardId) => {
    if (!jobCardId) return;
    setRouteModalOpen(true);
    setRouteLoading(true);
    setRouteHeader(null);
    setRouteSteps([]);
    try {
      const res = await axios.get(
        `${API_WEB_URLS.BASE}${API_WEB_URLS.MACHINE_FLOW_ROUTE}/${userId}/token/${jobCardId}`,
        { headers: getAuthHeaders() }
      );
      const data = res?.data?.Data || res?.data?.data || {};
      setRouteHeader(data.Header || data.header || null);
      setRouteSteps(data.Steps || data.steps || data.Operations || data.operations || []);
    } catch {
      setRouteHeader(null);
      setRouteSteps([]);
    } finally {
      setRouteLoading(false);
    }
  };

  const handleResetFilters = () => {
    setLookbackDays("3");
    setContainerId("");
    setCategoryId("");
    setMachineTypeId("");
    setSearchText("");
    fetchSummary({
      lookbackDays: 3,
      containerId: undefined,
      categoryId: undefined,
      machineTypeId: undefined,
      search: undefined
    });
  };

  const displayedMachines = useMemo(() => {
    const base = (machines || []).filter((m) =>
      hideZeroRows ? toNum(m.RunningPlusEndedCount) > 0 : true
    );
    base.sort((a, b) => {
      if (sortCol === "MachineName" || sortCol === "MachineType") {
        const va = String(a[sortCol] || "").toLowerCase();
        const vb = String(b[sortCol] || "").toLowerCase();
        return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      const na = toNum(a[sortCol]);
      const nb = toNum(b[sortCol]);
      if (na !== nb) return sortAsc ? na - nb : nb - na;
      return String(a.MachineName || "").localeCompare(String(b.MachineName || ""));
    });
    return base;
  }, [machines, hideZeroRows, sortCol, sortAsc]);

  // Chart data: ONLY machines with Running + EndedFromLast > 0 (no historical data)
  const chartMachines = useMemo(() => {
    return [...(machines || [])]
      .filter((m) => toNum(m.RunningPlusEndedCount) > 0)
      .sort((a, b) => {
        const diff = toNum(b.RunningPlusEndedCount) - toNum(a.RunningPlusEndedCount);
        if (diff !== 0) return diff;
        return String(a.MachineName || "").localeCompare(String(b.MachineName || ""));
      });
  }, [machines]);

  const chartSeries = useMemo(
    () => [
      {
        name: tr("Running"),
        data: chartMachines.map((m) => toNum(m.RunningCount))
      },
      {
        name: tr("Ended From Last M/C"),
        data: chartMachines.map((m) => toNum(m.EndedFromLastCount))
      }
    ],
    [chartMachines]
  );

  const chartOptions = useMemo(
    () => ({
      chart: {
        type: "bar",
        stacked: true,
        toolbar: { show: false },
        background: "transparent",
        events: {
          dataPointSelection: (_event, _ctx, config) => {
            const idx = config?.dataPointIndex;
            const sIdx = config?.seriesIndex;
            if (idx == null || idx < 0 || idx >= chartMachines.length) return;
            const mObj = chartMachines[idx];
            const bucket =
              sIdx === 0
                ? "RUNNING"
                : sIdx === 1
                  ? "ENDED_FROM_LAST"
                  : "RUNNING_OR_ENDED_FROM_LAST";
            handleOpenDrillDown(mObj, bucket);
          }
        }
      },
      colors: ["#2563eb", "#f59e0b"],
      plotOptions: {
        bar: {
          horizontal: false,
          columnWidth: "62%",
          borderRadius: 4,
          dataLabels: {
            total: {
              enabled: true,
              offsetY: -4,
              style: {
                fontSize: "11px",
                fontWeight: 700,
                color: palette.text
              }
            }
          }
        }
      },
      dataLabels: {
        enabled: true,
        formatter: (val) => (val > 0 ? val : ""),
        style: {
          fontSize: "10px",
          fontWeight: 700,
          colors: ["#ffffff", "#111827"]
        }
      },
      stroke: {
        show: true,
        width: 1,
        colors: [isDark ? "#0f172a" : "#ffffff"]
      },
      xaxis: {
        categories: chartMachines.map((m) => translateMachineName(m.MachineName, lang)),
        labels: {
          rotate: -32,
          rotateAlways: false,
          trim: false,
          style: {
            colors: palette.axisText,
            fontSize: "11px",
            fontWeight: 600
          }
        },
        axisBorder: { color: palette.border },
        axisTicks: { color: palette.border }
      },
      yaxis: {
        min: 0,
        title: {
          text: tr("Job Cards (Running + Ended Last M/C)"),
          style: { color: palette.subText, fontSize: "11px", fontWeight: 600 }
        },
        labels: {
          formatter: (v) => Math.round(v),
          style: { colors: palette.axisText, fontSize: "11px" }
        }
      },
      grid: {
        borderColor: palette.gridLine,
        strokeDashArray: 4
      },
      legend: {
        show: false
      },
      tooltip: {
        theme: isDark ? "dark" : "light",
        shared: true,
        intersect: false,
        y: {
          formatter: (val) => `${toNum(val)} ${tr("Job Cards")}`
        }
      }
    }),
    [chartMachines, palette, isDark, lang, handleOpenDrillDown]
  );

  const chartCanvasMinWidth = useMemo(
    () => Math.max(760, chartMachines.length * 76),
    [chartMachines.length]
  );

  const tableTotals = useMemo(() => {
    return displayedMachines.reduce(
      (acc, m) => {
        acc.running += toNum(m.RunningCount);
        acc.endedFromLast += toNum(m.EndedFromLastCount);
        acc.runningPlusEnded += toNum(m.RunningPlusEndedCount);
        return acc;
      },
      { running: 0, endedFromLast: 0, runningPlusEnded: 0 }
    );
  }, [displayedMachines]);

  const filteredModalRows = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    if (!q) return detailRows;
    return detailRows.filter(
      (r) =>
        String(r.JobCardNo || "").toLowerCase().includes(q) ||
        String(r.ContainerNumber || "").toLowerCase().includes(q) ||
        String(r.ItemCode || "").toLowerCase().includes(q) ||
        String(r.ItemName || "").toLowerCase().includes(q) ||
        String(r.ComponentName || "").toLowerCase().includes(q) ||
        String(r.FromMachineName || "").toLowerCase().includes(q) ||
        String(r.NextMachineName || "").toLowerCase().includes(q)
    );
  }, [detailRows, modalSearch]);

  const displayedJcRows = useMemo(() => {
    const q = jcSearch.trim().toLowerCase();
    const base = q
      ? jcRows.filter(
          (r) =>
            String(r.JobCardNo || "").toLowerCase().includes(q) ||
            String(r.TargetMachineName || "").toLowerCase().includes(q) ||
            String(r.FromMachineName || "").toLowerCase().includes(q)
        )
      : [...jcRows];
    base.sort(
      (a, b) =>
        String(a.TargetMachineName || "").localeCompare(String(b.TargetMachineName || "")) ||
        String(a.JobCardNo || "").localeCompare(String(b.JobCardNo || ""), undefined, { numeric: true })
    );
    return base;
  }, [jcRows, jcSearch]);

  const handleSort = (col) => {
    if (sortCol === col) {
      setSortAsc((prev) => !prev);
    } else {
      setSortCol(col);
      setSortAsc(col === "MachineName" || col === "MachineType");
    }
  };

  // Multi-Sheet Excel Export (Live Running + Ended From Last M/C ONLY)
  const handleExportFullExcel = async () => {
    if (!canExport || displayedMachines.length === 0) return;
    setExportLoading(true);
    try {
      const res = await axios.get(
        `${API_WEB_URLS.BASE}${API_WEB_URLS.MACHINE_JOBCARD_STATUS_DETAILS}/${userId}/token`,
        {
          params: {
            bucket: "RUNNING_OR_ENDED_FROM_LAST",
            lookbackDays: Number(lookbackDays || 3),
            containerId: containerId || undefined,
            categoryId: categoryId || undefined,
            machineTypeId: machineTypeId || undefined,
            search: searchText?.trim() || undefined
          },
          headers: getAuthHeaders()
        }
      );
      const liveDetails = res?.data?.Data?.Rows || res?.data?.data?.rows || [];

      const summarySheetData = displayedMachines.map((m, i) => ({
        "#": i + 1,
        Machine: m.MachineName,
        Type: m.MachineType,
        Running: toNum(m.RunningCount),
        "Ended From Last M/C": toNum(m.EndedFromLastCount),
        "Running + Ended From Last M/C": toNum(m.RunningPlusEndedCount),
        "Engaged Job Card": m.EngagedJobCardNo || "-",
        "Avg Wait (mins)": toNum(m.AvgWaitMinutes),
        "Max Wait (mins)": toNum(m.MaxWaitMinutes)
      }));

      summarySheetData.push({
        "#": "",
        Machine: `TOTAL (${displayedMachines.length} Machines)`,
        Type: "",
        Running: tableTotals.running,
        "Ended From Last M/C": tableTotals.endedFromLast,
        "Running + Ended From Last M/C": tableTotals.runningPlusEnded,
        "Engaged Job Card": "",
        "Avg Wait (mins)": "",
        "Max Wait (mins)": ""
      });

      const detailSheetData = liveDetails.map((r) => ({
        Machine: r.TargetMachineName,
        Status: BUCKET_META[r.PositionBucket]?.label || r.PositionBucket,
        "Job Card No": r.JobCardNo,
        Shipment: r.ContainerNumber,
        Category: r.CategoryCode,
        "Item Code": r.ItemCode,
        "Item Name": r.ItemName,
        Component: r.ComponentName,
        "Order Qty": toNum(r.OrderQty),
        "Step #": r.TargetStepSeq || "-",
        "Last Sequenced M/C": r.FromMachineName || "-",
        "Last Ended At": formatDateTime(r.FromCompletedAt),
        "Wait (mins)": toNum(r.WaitingMinutes),
        "Running Started At": formatDateTime(r.CurrentStartedAt),
        "Next Planned Machine": r.NextMachineName || "-",
        Operator: r.OperatorName || "-",
        "Progress %": toNum(r.ProgressPct)
      }));

      const wb = XLSX.utils.book_new();
      const wsSummary = XLSX.utils.json_to_sheet(summarySheetData);
      XLSX.utils.book_append_sheet(wb, wsSummary, "Machine Summary");

      const wsDetails = XLSX.utils.json_to_sheet(
        detailSheetData.length > 0 ? detailSheetData : [{ Info: "No active job cards found" }]
      );
      XLSX.utils.book_append_sheet(wb, wsDetails, "Job Card Details");

      const stamp = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `Machine_JobCard_Running_And_EndedLast_${stamp}.xlsx`);
    } catch (err) {
      setError(err?.message || "Failed to export Excel.");
    } finally {
      setExportLoading(false);
    }
  };

  // Export Drill-Down Modal rows to Excel
  const handleExportDrillDownExcel = () => {
    if (!canExport || filteredModalRows.length === 0) return;
    const rowsToExport = filteredModalRows.map((r, idx) => ({
      "#": idx + 1,
      Machine: selectedMachine?.MachineName || r.TargetMachineName,
      Position: BUCKET_META[r.PositionBucket]?.label || r.PositionBucket,
      "Job Card No": r.JobCardNo,
      Shipment: r.ContainerNumber,
      Category: r.CategoryCode,
      "Item Code": r.ItemCode,
      "Item Name": r.ItemName,
      Component: r.ComponentName,
      "Order Qty": toNum(r.OrderQty),
      "Step #": r.TargetStepSeq || "-",
      "Last Sequenced M/C": r.FromMachineName || "-",
      "Last Ended At": formatDateTime(r.FromCompletedAt),
      "Wait Time": formatMins(r.WaitingMinutes),
      "Started At": formatDateTime(r.CurrentStartedAt),
      "Next Machine": r.NextMachineName || "-",
      Operator: r.OperatorName || "-",
      "Progress %": `${toNum(r.ProgressPct)}%`
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rowsToExport);
    const safeMach = String(selectedMachine?.MachineName || "Machine")
      .replace(/[\\/:*?"<>|]/g, "_")
      .slice(0, 22);
    XLSX.utils.book_append_sheet(wb, ws, safeMach);
    XLSX.writeFile(wb, `${safeMach}_${selectedBucket}_JobCards.xlsx`);
  };

  // End (Running) or Close (waiting) a job card step on its target machine
  const postStepDate = async (jobCardId, machineId, type) => {
    const pad = (n) => String(n).padStart(2, "0");
    const d = new Date();
    const nowStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    const fd = new FormData();
    fd.append("F_JobCardMaster", jobCardId);
    fd.append("F_MachineMaster", machineId);
    fd.append("NewDate", nowStr);
    fd.append("Type", String(type));
    const res = await axios.post(`${API_WEB_URLS.BASE}UpdateTransferDateByJobCard/${userId}/token`, fd, {
      headers: getAuthHeaders()
    });
    const ok = res?.data?.Success ?? res?.data?.success;
    if (ok === false) throw new Error(res?.data?.Message || res?.data?.message || "Failed");
  };

  const getErrMsg = (err) =>
    err?.response?.data?.Message || err?.response?.data?.message || err?.message || tr("Something went wrong.");

  const handleEndJobCardStep = async (r, rowKey) => {
    if (!r?.JobCardId || !r?.TargetMachineId || endingKey) return;
    const isRunning = r.PositionBucket === "RUNNING";
    const machName = translateMachineName(r.TargetMachineName || "", lang);
    const ok = await swal({
      title: isRunning ? tr("End Job Card?") : tr("Close Job Card?"),
      text: `${r.JobCardNo}  →  ${machName}\n\n` +
        (isRunning
          ? tr("This will END the running step on this machine now.")
          : tr("This step has not started. It will be marked complete on this machine now (0 minutes).")),
      icon: "warning",
      buttons: [tr("Cancel"), isRunning ? tr("End") : tr("Close")],
      dangerMode: true
    });
    if (!ok) return;

    setEndingKey(rowKey);
    try {
      if (!isRunning) {
        // Not started yet: start + end now. If the machine is busy with another card, end directly.
        try {
          await postStepDate(r.JobCardId, r.TargetMachineId, 1);
        } catch (startErr) {
          console.warn("Start skipped, closing directly:", getErrMsg(startErr));
        }
      }
      await postStepDate(r.JobCardId, r.TargetMachineId, 2);
      setEndingKey(null);
      setSyncing(true);
      await fetchSummary();
      swal({
        title: isRunning ? tr("Job Card ended") : tr("Job Card closed"),
        text: `${r.JobCardNo}  →  ${machName}`,
        icon: "success",
        timer: 1800,
        buttons: false
      });
    } catch (err) {
      swal(tr("Failed"), getErrMsg(err), "error");
    } finally {
      setEndingKey(null);
      setSyncing(false);
    }
  };

  // ---------- Close Job Card (Total / Up to machine) ----------
  const isStepOpen = (st) => st && st.StepState !== "DONE" && st.StepState !== "BYPASSED";

  const sortSteps = (arr) =>
    [...arr].sort((a, b) => toNum(a.Series) - toNum(b.Series) || toNum(a.JCMLId) - toNum(b.JCMLId));

  const openCloseModal = async (r) => {
    if (!r?.JobCardId) return;
    setCloseModal({
      open: true, row: r, loading: true, steps: [], mode: "TOTAL", uptoId: "",
      running: false, stepStatus: {}, current: 0, error: "", finished: false
    });
    try {
      const res = await axios.get(
        `${API_WEB_URLS.BASE}${API_WEB_URLS.MACHINE_FLOW_ROUTE}/${userId}/token/${r.JobCardId}`,
        { headers: getAuthHeaders() }
      );
      const data = res?.data?.Data || res?.data?.data || {};
      const steps = sortSteps(data.Operations || data.operations || data.Steps || data.steps || []);
      const open = steps.filter(isStepOpen);
      // default "up to" = the machine this row is waiting at / running on
      const def =
        open.find((st) => toNum(st.MachineId) === toNum(r.TargetMachineId)) || open[0] || null;
      setCloseModal((p) => ({ ...p, loading: false, steps, uptoId: def ? String(def.JCMLId) : "" }));
    } catch (err) {
      setCloseModal((p) => ({ ...p, loading: false, error: getErrMsg(err) }));
    }
  };

  const closeTargets = useMemo(() => {
    const open = closeModal.steps.filter(isStepOpen);
    if (closeModal.mode === "TOTAL") return open;
    const upto = closeModal.steps.find((st) => String(st.JCMLId) === String(closeModal.uptoId));
    if (!upto) return [];
    const uptoIdx = closeModal.steps.indexOf(upto);
    return closeModal.steps.filter((st, i) => i <= uptoIdx && isStepOpen(st));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeModal.steps, closeModal.mode, closeModal.uptoId]);

  const runCloseJobCard = async () => {
    const targets = closeTargets;
    const r = closeModal.row;
    if (!r || targets.length === 0 || closeModal.running) return;
    const lastName = translateMachineName(targets[targets.length - 1].MachineName || "", lang);
    const ok = await swal({
      title: tr("Close Job Card?"),
      text:
        `${r.JobCardNo}\n\n` +
        (closeModal.mode === "TOTAL"
          ? `${tr("All remaining steps will be closed")}: ${targets.length}`
          : `${tr("Steps will be closed up to")} ${lastName}: ${targets.length}`),
      icon: "warning",
      buttons: [tr("Cancel"), tr("Close")],
      dangerMode: true
    });
    if (!ok) return;

    const status = {};
    targets.forEach((st) => (status[st.JCMLId] = "pending"));
    setCloseModal((p) => ({ ...p, running: true, stepStatus: status, current: 0, error: "", finished: false }));

    let failed = false;
    for (let i = 0; i < targets.length; i++) {
      const st = targets[i];
      setCloseModal((p) => ({ ...p, current: i + 1, stepStatus: { ...p.stepStatus, [st.JCMLId]: "working" } }));
      try {
        const started = !!st.StartTime || st.StepState === "RUNNING" || st.StepState === "PAUSED";
        if (!started) {
          try {
            await postStepDate(r.JobCardId, st.MachineId, 1);
          } catch (startErr) {
            // machine busy with another card -> close directly without a start time
            console.warn("Start skipped, closing directly:", getErrMsg(startErr));
          }
        }
        await postStepDate(r.JobCardId, st.MachineId, 2);
        setCloseModal((p) => ({ ...p, stepStatus: { ...p.stepStatus, [st.JCMLId]: "done" } }));
      } catch (err) {
        failed = true;
        const msg = `${translateMachineName(st.MachineName || "", lang)}: ${getErrMsg(err)}`;
        setCloseModal((p) => ({ ...p, error: msg, stepStatus: { ...p.stepStatus, [st.JCMLId]: "error" } }));
        break;
      }
    }

    setCloseModal((p) => ({ ...p, running: false, finished: true }));
    setSyncing(true);
    try {
      await fetchSummary();
    } finally {
      setSyncing(false);
    }
    if (!failed) {
      swal({ title: tr("Job Card closed"), text: r.JobCardNo, icon: "success", timer: 1800, buttons: false });
      setCloseModal((p) => ({ ...p, open: false }));
    }
  };

  // Export Job Card – Machine list (current filters + table search)
  const handleExportJcList = () => {
    if (!canExport || displayedJcRows.length === 0) return;
    const rows = displayedJcRows.map((r, idx) => ({
      "#": idx + 1,
      "Job Card No": r.IsPartial ? `${r.JobCardNo} (P${r.PartNo || 1})` : r.JobCardNo,
      Machine: r.TargetMachineName || "-",
      "Last Machine": r.FromMachineName || "-",
      "Last Ended At": r.FromCompletedAt ? formatDateTime(r.FromCompletedAt) : "-",
      Status: BUCKET_META[r.PositionBucket]?.label || r.PositionBucket
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "JobCard Machine List");
    XLSX.writeFile(wb, `JobCard_Machine_List_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  if (!canView) {
    return (
      <div className="p-4 text-center">
        <Card className="p-4 border-danger">
          <h5 className="text-danger mb-1">{tr("Access Denied")}</h5>
          <p className="text-muted mb-0">{tr("You do not have permission to view this report.")}</p>
        </Card>
      </div>
    );
  }

  const renderCountButton = (machineObj, countVal, bucket, colorClass, extraStyle = {}) => {
    const n = toNum(countVal);
    if (n <= 0) {
      return <span style={{ color: palette.subText, fontSize: "0.82rem" }}>0</span>;
    }
    return (
      <Button
        size="sm"
        variant={colorClass}
        onClick={(e) => {
          e.stopPropagation();
          handleOpenDrillDown(machineObj, bucket);
        }}
        title={tr("Click to inspect Job Cards")}
        style={{
          minWidth: 48,
          padding: "2px 11px",
          borderRadius: 999,
          fontWeight: 700,
          fontSize: "0.8rem",
          ...extraStyle
        }}
      >
        {n}
      </Button>
    );
  };

  const sortArrow = (col) => (sortCol === col ? (sortAsc ? " ▲" : " ▼") : "");

  return (
    <div style={{ padding: "12px 6px", color: palette.text }}>
      {/* Header & Filters */}
      <Card
        className="mb-3 border-0 shadow-sm"
        style={{ backgroundColor: palette.cardBg, border: `1px solid ${palette.border}` }}
      >
        <Card.Body className="py-3">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div>
              <h4 className="mb-1 fw-bold d-flex align-items-center gap-2" style={{ color: palette.text }}>
                <FaIndustry className="text-primary" />
                <span>{tr("Machine-Wise Job Card Status (Running + Ended Last M/C)")}</span>
              </h4>
              <div style={{ fontSize: "0.82rem", color: palette.subText }}>
                {tr(
                  "Live view showing only Job Cards currently Running or Ended From Last Sequenced Machine (historical Done / Dispatched excluded). Click any bar or count badge for Job Card details."
                )}
              </div>
            </div>
            <div className="d-flex gap-2">
              <Button
                variant="outline-primary"
                size="sm"
                onClick={() => fetchSummary()}
                disabled={loading}
              >
                <FaSync className={loading ? "fa-spin me-1" : "me-1"} />
                {tr("Refresh")}
              </Button>
              {canExport && (
                <Button
                  variant="success"
                  size="sm"
                  onClick={handleExportFullExcel}
                  disabled={exportLoading || displayedMachines.length === 0}
                >
                  {exportLoading ? (
                    <Spinner animation="border" size="sm" className="me-1" />
                  ) : (
                    <FaFileExcel className="me-1" />
                  )}
                  {tr("Export Excel")}
                </Button>
              )}
            </div>
          </div>

          <Row className="g-2 align-items-end">
            <Col md={2} sm={6}>
              <Form.Label className="small fw-semibold mb-1">{tr("Live Window")}</Form.Label>
              <Form.Select
                size="sm"
                value={lookbackDays}
                onChange={(e) => setLookbackDays(e.target.value)}
                style={{ backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.border }}
              >
                <option value="1">{tr("Last 24 Hours (1 Day)")}</option>
                <option value="2">{tr("Last 2 Days")}</option>
                <option value="3">{tr("Last 3 Days (Live)")}</option>
                <option value="7">{tr("Last 7 Days")}</option>
                <option value="14">{tr("Last 14 Days")}</option>
                <option value="30">{tr("Last 30 Days (All Active)")}</option>
              </Form.Select>
            </Col>
            <Col md={2} sm={6}>
              <Form.Label className="small fw-semibold mb-1">{tr("Shipment")}</Form.Label>
              <Form.Select
                size="sm"
                value={containerId}
                onChange={(e) => setContainerId(e.target.value)}
                style={{ backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.border }}
              >
                <option value="">{tr("All Active Shipments")}</option>
                {(filterOptions.Containers || []).map((c) => (
                  <option key={c.Id} value={c.Id}>
                    {c.ContainerNumber}
                  </option>
                ))}
              </Form.Select>
            </Col>
            <Col md={2} sm={6}>
              <Form.Label className="small fw-semibold mb-1">{tr("Category")}</Form.Label>
              <Form.Select
                size="sm"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                style={{ backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.border }}
              >
                <option value="">{tr("All Categories")}</option>
                {(filterOptions.Categories || []).map((c) => (
                  <option key={c.Id} value={c.Id}>
                    {translateCategory(c.FullName || c.Name, lang)}
                  </option>
                ))}
              </Form.Select>
            </Col>
            <Col md={2} sm={6}>
              <Form.Label className="small fw-semibold mb-1">{tr("Machine Type")}</Form.Label>
              <Form.Select
                size="sm"
                value={machineTypeId}
                onChange={(e) => setMachineTypeId(e.target.value)}
                style={{ backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.border }}
              >
                <option value="">{tr("All Types")}</option>
                {(filterOptions.MachineTypes || []).map((mt) => (
                  <option key={mt.Id} value={mt.Id}>
                    {mt.Name}
                  </option>
                ))}
              </Form.Select>
            </Col>
            <Col md={2} sm={8}>
              <Form.Label className="small fw-semibold mb-1">{tr("Search")}</Form.Label>
              <div className="input-group input-group-sm">
                <span
                  className="input-group-text"
                  style={{ backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.subText }}
                >
                  <FaSearch />
                </span>
                <Form.Control
                  size="sm"
                  placeholder={tr("Machine, Job Card, Item...")}
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && fetchSummary()}
                  style={{ backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.border }}
                />
              </div>
            </Col>
            <Col md={2} sm={4} className="d-flex gap-1">
              <Button variant="primary" size="sm" className="flex-fill" onClick={() => fetchSummary()}>
                {tr("Apply")}
              </Button>
              <Button variant="outline-secondary" size="sm" onClick={handleResetFilters} title={tr("Reset Filters")}>
                <FaUndo />
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* KPI Strip */}
      <Row className="g-2 mb-3">
        {[
          {
            title: tr("Machines With Live Work"),
            val: toNum(summary.ActiveMachinesWithWork ?? chartMachines.length),
            sub: `${tr("Out of")} ${toNum(summary.TotalMachines ?? machines.length)}`,
            color: "#64748b",
            icon: <FaIndustry />
          },
          {
            title: tr("Running Now"),
            val: toNum(summary.TotalRunning ?? tableTotals.running),
            color: "#2563eb",
            icon: <FaPlayCircle />
          },
          {
            title: tr("Ended From Last M/C"),
            val: toNum(summary.TotalEndedFromLast ?? tableTotals.endedFromLast),
            color: "#f59e0b",
            icon: <FaBolt />
          },
          {
            title: tr("Running + Ended Last M/C (Total)"),
            val: toNum(summary.TotalRunningPlusEnded ?? tableTotals.runningPlusEnded),
            color: "#16a34a",
            icon: <FaLayerGroup />
          }
        ].map((kpi, idx) => (
          <Col key={idx} md={3} sm={6}>
            <Card
              className="border-0 shadow-sm h-100"
              style={{
                backgroundColor: palette.cardBg,
                borderLeft: `4px solid ${kpi.color}`,
                borderTop: `1px solid ${palette.border}`,
                borderRight: `1px solid ${palette.border}`,
                borderBottom: `1px solid ${palette.border}`
              }}
            >
              <Card.Body className="py-2 px-3 d-flex justify-content-between align-items-center">
                <div>
                  <div style={{ fontSize: "0.74rem", color: palette.subText, fontWeight: 600 }}>
                    {kpi.title}
                  </div>
                  <div className="fs-4 fw-bold" style={{ color: kpi.color }}>
                    {kpi.val}
                  </div>
                  {kpi.sub && (
                    <div style={{ fontSize: "0.7rem", color: palette.subText }}>{kpi.sub}</div>
                  )}
                </div>
                <div style={{ fontSize: "1.5rem", color: kpi.color, opacity: 0.35 }}>{kpi.icon}</div>
              </Card.Body>
            </Card>
          </Col>
        ))}
      </Row>

      {error && <div className="alert alert-danger py-2 small mb-3">{error}</div>}

      {/* Machine-Wise Stacked Graph Above Table */}
      <Card
        className="mb-3 border-0 shadow-sm"
        style={{ backgroundColor: palette.cardBg, border: `1px solid ${palette.border}` }}
      >
        <Card.Header
          className="d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 px-3"
          style={{ backgroundColor: palette.headerBg, borderBottom: `1px solid ${palette.border}` }}
        >
          <div className="fw-bold d-flex align-items-center gap-2" style={{ color: palette.text, fontSize: "0.9rem" }}>
            <FaChartBar className="text-primary" />
            <span>{tr("Machine-Wise Job Cards Graph (Running + Ended From Last M/C)")}</span>
          </div>
          <div className="d-flex align-items-center gap-3 flex-wrap" style={{ fontSize: "0.78rem", fontWeight: 600 }}>
            <span className="d-inline-flex align-items-center gap-1">
              <span style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: "#2563eb", display: "inline-block" }} />
              <span>{tr("Running")}</span>
            </span>
            <span className="d-inline-flex align-items-center gap-1">
              <span style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: "#f59e0b", display: "inline-block" }} />
              <span>{tr("Ended From Last M/C")}</span>
            </span>
            <span style={{ fontSize: "0.72rem", color: palette.subText, fontWeight: 500 }}>
              {tr("Click any bar to inspect Job Cards")}
            </span>
          </div>
        </Card.Header>
        <Card.Body className="py-2 px-3">
          {loading ? (
            <div className="text-center py-5">
              <Spinner animation="border" variant="primary" />
            </div>
          ) : chartMachines.length === 0 ? (
            <div className="text-center py-4 small" style={{ color: palette.subText }}>
              {tr("No active Running or Ended From Last M/C Job Cards for the selected filters.")}
            </div>
          ) : (
            <div style={{ width: "100%", overflowX: "auto", overflowY: "hidden" }}>
              <div style={{ minWidth: chartCanvasMinWidth }}>
                <ReactApexChart
                  options={chartOptions}
                  series={chartSeries}
                  type="bar"
                  height={330}
                />
              </div>
            </div>
          )}
        </Card.Body>
      </Card>

      {/* Main Machine-Wise Table */}
      <Card
        className="border-0 shadow-sm"
        style={{ backgroundColor: palette.cardBg, border: `1px solid ${palette.border}` }}
      >
        <Card.Header
          className="d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 px-3"
          style={{ backgroundColor: palette.headerBg, borderBottom: `1px solid ${palette.border}` }}
        >
          <span className="fw-bold" style={{ color: palette.text, fontSize: "0.9rem" }}>
            {tr("Machine-Wise Job Card Queue")} ({displayedMachines.length})
          </span>
          <div className="d-flex align-items-center gap-3">
            <Form.Check
              type="switch"
              id="hide-zero-machines-switch"
              label={tr("Only Machines With Count > 0")}
              checked={hideZeroRows}
              onChange={(e) => setHideZeroRows(e.target.checked)}
              style={{ fontSize: "0.78rem", color: palette.text }}
            />
          </div>
        </Card.Header>
        <Card.Body className="p-0">
          {loading ? (
            <div className="text-center py-5">
              <Spinner animation="border" variant="primary" />
              <div className="mt-2 small" style={{ color: palette.subText }}>
                {tr("Loading machine-wise Job Card status...")}
              </div>
            </div>
          ) : (
            <div className="table-responsive" style={{ maxHeight: 560, overflowY: "auto" }}>
              <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem", color: palette.text }}>
                <thead
                  style={{
                    position: "sticky",
                    top: 0,
                    zIndex: 2,
                    backgroundColor: palette.headerBg,
                    color: palette.text
                  }}
                >
                  <tr>
                    <th style={{ width: 42 }} className="text-center">#</th>
                    <th style={{ cursor: "pointer" }} onClick={() => handleSort("MachineName")}>
                      {tr("Machine")}{sortArrow("MachineName")}
                    </th>
                    <th style={{ cursor: "pointer" }} className="text-center" onClick={() => handleSort("MachineType")}>
                      {tr("Type")}{sortArrow("MachineType")}
                    </th>
                    <th style={{ cursor: "pointer" }} className="text-center" onClick={() => handleSort("RunningCount")}>
                      {tr("Running")}{sortArrow("RunningCount")}
                    </th>
                    <th style={{ cursor: "pointer" }} className="text-center" onClick={() => handleSort("EndedFromLastCount")}>
                      {tr("Ended From Last M/C")}{sortArrow("EndedFromLastCount")}
                    </th>
                    <th style={{ cursor: "pointer" }} className="text-center" onClick={() => handleSort("RunningPlusEndedCount")}>
                      {tr("Running + Ended From Last M/C")}{sortArrow("RunningPlusEndedCount")}
                    </th>
                    <th style={{ cursor: "pointer" }} className="text-center" onClick={() => handleSort("AvgWaitMinutes")}>
                      {tr("Avg Wait")}{sortArrow("AvgWaitMinutes")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {displayedMachines.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4" style={{ color: palette.subText }}>
                        {tr("No machines have active Running or Ended From Last M/C Job Cards.")}
                      </td>
                    </tr>
                  ) : (
                    displayedMachines.map((m, idx) => {
                      const hasIncoming = toNum(m.EndedFromLastCount) > 0;
                      const isRun = toNum(m.RunningCount) > 0;
                      return (
                        <tr
                          key={m.MachineId}
                          onClick={() => handleOpenDrillDown(m, "RUNNING_OR_ENDED_FROM_LAST")}
                          style={{
                            cursor: "pointer",
                            borderLeft: isRun
                              ? "4px solid #2563eb"
                              : hasIncoming
                                ? "4px solid #f59e0b"
                                : "4px solid transparent"
                          }}
                        >
                          <td className="text-center" style={{ color: palette.subText }}>{idx + 1}</td>
                          <td>
                            <div className="fw-bold">{translateMachineName(m.MachineName, lang)}</div>
                            {m.EngagedJobCardNo && (
                              <div className="text-primary" style={{ fontSize: "0.7rem", fontWeight: 600 }}>
                                ▶ {tr("Running")}: {m.EngagedJobCardNo}
                              </div>
                            )}
                          </td>
                          <td className="text-center">
                            <Badge bg={Number(m.MachineTypeId) === 4 ? "dark" : "secondary"} style={{ fontSize: "0.7rem" }}>
                              {m.MachineType}
                            </Badge>
                          </td>
                          <td className="text-center">
                            {renderCountButton(m, m.RunningCount, "RUNNING", "primary")}
                          </td>
                          <td className="text-center">
                            {renderCountButton(m, m.EndedFromLastCount, "ENDED_FROM_LAST", "warning", { color: "#111827" })}
                          </td>
                          <td className="text-center">
                            {renderCountButton(m, m.RunningPlusEndedCount, "RUNNING_OR_ENDED_FROM_LAST", "success")}
                          </td>
                          <td className="text-center" style={{ fontSize: "0.78rem", color: palette.subText }}>
                            {formatMins(m.AvgWaitMinutes)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {displayedMachines.length > 0 && (
                  <tfoot
                    style={{
                      position: "sticky",
                      bottom: 0,
                      zIndex: 2,
                      backgroundColor: palette.footBg,
                      borderTop: `2px solid ${isDark ? "#475569" : "#cbd5e1"}`,
                      color: palette.text
                    }}
                  >
                    <tr>
                      <td></td>
                      <td className="fw-bold">
                        {tr("Total")} ({displayedMachines.length})
                      </td>
                      <td></td>
                      <td className="text-center fw-bold">
                        <Badge bg="primary">{tableTotals.running}</Badge>
                      </td>
                      <td className="text-center fw-bold">
                        <Badge bg="warning" text="dark">{tableTotals.endedFromLast}</Badge>
                      </td>
                      <td className="text-center fw-bold">
                        <Badge bg="success">{tableTotals.runningPlusEnded}</Badge>
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                )}
              </Table>
            </div>
          )}
        </Card.Body>
      </Card>

      {/* Job Card – Machine List (same filters) */}
      <Card
        className="border-0 shadow-sm mt-3"
        style={{ backgroundColor: palette.cardBg, border: `1px solid ${palette.border}` }}
      >
        <Card.Header
          className="d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 px-3"
          style={{ backgroundColor: palette.headerBg, borderBottom: `1px solid ${palette.border}` }}
        >
          <span className="fw-bold" style={{ color: palette.text, fontSize: "0.9rem" }}>
            {tr("Job Card – Machine List")} ({displayedJcRows.length})
            {(syncing || (jcLoading && jcRows.length > 0)) && (
              <span className="ms-2 text-primary" style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                <Spinner animation="border" size="sm" className="me-1" style={{ width: 12, height: 12 }} />
                {tr("Syncing...")}
              </span>
            )}
          </span>
          <div className="d-flex gap-2 align-items-center">
            <Form.Control
              size="sm"
              placeholder={tr("Filter Job Card / Machine...")}
              value={jcSearch}
              onChange={(e) => setJcSearch(e.target.value)}
              style={{ width: 230, backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.border }}
            />
            {canExport && (
              <Button
                size="sm"
                variant="success"
                onClick={handleExportJcList}
                disabled={jcLoading || displayedJcRows.length === 0}
              >
                <FaFileExcel className="me-1" />
                {tr("Export")}
              </Button>
            )}
          </div>
        </Card.Header>
        <Card.Body className="p-0">
          {jcLoading && jcRows.length === 0 ? (
            <div className="text-center py-4">
              <Spinner animation="border" variant="primary" size="sm" />
            </div>
          ) : (
            <div
              className="table-responsive"
              style={{ maxHeight: 480, overflowY: "auto", opacity: syncing ? 0.55 : 1, transition: "opacity .2s" }}
            >
              <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.82rem", color: palette.text }}>
                <thead style={{ position: "sticky", top: 0, zIndex: 2, backgroundColor: palette.headerBg, color: palette.text }}>
                  <tr>
                    <th style={{ width: 42 }} className="text-center">#</th>
                    <th>{tr("Job Card No")}</th>
                    <th>{tr("Machine")}</th>
                    <th>{tr("Last Machine")}</th>
                    <th className="text-center">{tr("Status")}</th>
                    {canEdit && <th className="text-center">{tr("Action")}</th>}
                  </tr>
                </thead>
                <tbody>
                  {displayedJcRows.length === 0 ? (
                    <tr>
                      <td colSpan={canEdit ? 6 : 5} className="text-center py-4" style={{ color: palette.subText }}>
                        {tr("No Job Cards found for the selected filters.")}
                      </td>
                    </tr>
                  ) : (
                    displayedJcRows.map((r, idx) => {
                      const meta = BUCKET_META[r.PositionBucket] || { label: r.PositionBucket, bg: "secondary" };
                      const rowKey = `jc-${r.JobCardId}-${r.TargetMachineId || r.TargetMachineName}-${r.PositionBucket}-${idx}`;
                      const isRunningRow = r.PositionBucket === "RUNNING";
                      const isEnding = endingKey === rowKey;
                      return (
                        <tr
                          key={rowKey}
                          onClick={() => handleOpenJobCardRoute(r.JobCardId)}
                          style={{ cursor: "pointer" }}
                          title={tr("Inspect step-by-step route")}
                        >
                          <td className="text-center" style={{ color: palette.subText }}>{idx + 1}</td>
                          <td className="fw-bold text-primary">
                            <JobCardLink r={r} />
                            {r.IsPartial ? (
                              <Badge bg="info" className="ms-1" style={{ fontSize: "0.62rem" }}>
                                P{r.PartNo || 1}
                              </Badge>
                            ) : null}
                          </td>
                          <td className="fw-semibold">{translateMachineName(r.TargetMachineName || "", lang)}</td>
                          <td>
                            {r.FromMachineName ? (
                              <>
                                <div>{translateMachineName(r.FromMachineName, lang)}</div>
                                <div className="text-muted" style={{ fontSize: "0.67rem" }}>
                                  {formatDateTime(r.FromCompletedAt)}
                                </div>
                              </>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                          </td>
                          <td className="text-center">
                            <Badge bg={meta.bg} text={meta.text} style={{ fontSize: "0.68rem" }}>
                              {tr(meta.label)}
                            </Badge>
                          </td>
                          {canEdit && (
                            <td className="text-center" onClick={(e) => e.stopPropagation()}>
                              <div className="d-flex gap-1 justify-content-center">
                                {isRunningRow && r.TargetMachineId && (
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    disabled={!!endingKey || syncing || closeModal.running}
                                    onClick={() => handleEndJobCardStep(r, rowKey)}
                                    title={tr("End this job card on this machine")}
                                    style={{ padding: "2px 10px", fontSize: "0.72rem", fontWeight: 700, minWidth: 66 }}
                                  >
                                    {isEnding ? (
                                      <Spinner animation="border" size="sm" style={{ width: 12, height: 12 }} />
                                    ) : (
                                      <>
                                        <FaStopCircle className="me-1" />
                                        {tr("End")}
                                      </>
                                    )}
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline-success"
                                  disabled={!!endingKey || syncing || closeModal.running}
                                  onClick={() => openCloseModal(r)}
                                  title={tr("Total close, or close up to a machine")}
                                  style={{ padding: "2px 10px", fontSize: "0.72rem", fontWeight: 700, minWidth: 66 }}
                                >
                                  <FaCheckCircle className="me-1" />
                                  {tr("Close")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline-primary"
                                  disabled={!!endingKey || syncing || closeModal.running}
                                  onClick={() => setLineEditor({ open: true, jobCardId: r.JobCardId, title: `${r.JobCardNo || ''} — Edit Quantities & Scans` })}
                                  title={tr("Edit any step quantity, start/end date, rejection, or reopen")}
                                  style={{ padding: "2px 8px", fontSize: "0.72rem", fontWeight: 700 }}
                                >
                                  <FaEdit />
                                </Button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </div>
          )}
        </Card.Body>
      </Card>

      {/* Close Job Card Modal: Total close / Close up to machine */}
      <Modal
        show={closeModal.open}
        onHide={() => !closeModal.running && setCloseModal((p) => ({ ...p, open: false }))}
        size="lg"
        centered
        backdrop={closeModal.running ? "static" : true}
        keyboard={!closeModal.running}
      >
        <Modal.Header
          closeButton={!closeModal.running}
          style={{ backgroundColor: palette.headerBg, color: palette.text, borderColor: palette.border }}
        >
          <Modal.Title className="fs-6 fw-bold d-flex align-items-center gap-2">
            <FaCheckCircle className="text-success" />
            {tr("Close Job Card")}: {closeModal.row?.JobCardNo || ""}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ backgroundColor: palette.cardBg, color: palette.text }}>
          {closeModal.loading ? (
            <div className="text-center py-4">
              <Spinner animation="border" variant="primary" size="sm" />
              <div className="small mt-2" style={{ color: palette.subText }}>{tr("Loading machine sequence...")}</div>
            </div>
          ) : (
            <>
              {closeModal.row && (
                <div className="d-flex flex-wrap gap-3 mb-3 p-2 rounded border" style={{ fontSize: "0.78rem", borderColor: palette.border }}>
                  <div><strong>{tr("Shipment")}:</strong> {closeModal.row.ContainerNumber}</div>
                  <div><strong>{tr("Item")}:</strong> {closeModal.row.ItemName}</div>
                  <div><strong>{tr("Component")}:</strong> {closeModal.row.ComponentName}</div>
                </div>
              )}

              {closeModal.steps.filter(isStepOpen).length === 0 && !closeModal.error ? (
                <div className="alert alert-success py-2 small mb-0">{tr("All steps of this job card are already complete.")}</div>
              ) : (
                <>
                  <div className="d-flex flex-wrap gap-3 mb-2">
                    <Form.Check
                      type="radio"
                      id="close-mode-total"
                      name="close-mode"
                      label={<span className="fw-semibold">{tr("Total Close (all remaining machines)")}</span>}
                      checked={closeModal.mode === "TOTAL"}
                      disabled={closeModal.running}
                      onChange={() => setCloseModal((p) => ({ ...p, mode: "TOTAL" }))}
                    />
                    <Form.Check
                      type="radio"
                      id="close-mode-upto"
                      name="close-mode"
                      label={<span className="fw-semibold">{tr("Close up to machine")}</span>}
                      checked={closeModal.mode === "UPTO"}
                      disabled={closeModal.running}
                      onChange={() => setCloseModal((p) => ({ ...p, mode: "UPTO" }))}
                    />
                  </div>

                  {closeModal.mode === "UPTO" && (
                    <Form.Select
                      size="sm"
                      className="mb-3"
                      value={closeModal.uptoId}
                      disabled={closeModal.running}
                      onChange={(e) => setCloseModal((p) => ({ ...p, uptoId: e.target.value }))}
                      style={{ maxWidth: 380, backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.border }}
                    >
                      {closeModal.steps.filter(isStepOpen).map((st) => (
                        <option key={st.JCMLId} value={st.JCMLId}>
                          #{st.Series} — {translateMachineName(st.MachineName || "", lang)}
                        </option>
                      ))}
                    </Form.Select>
                  )}

                  <Table size="sm" className="mb-2" style={{ fontSize: "0.78rem", color: palette.text }}>
                    <thead>
                      <tr>
                        <th>{tr("Seq")}</th>
                        <th>{tr("Machine")}</th>
                        <th>{tr("Current")}</th>
                        <th className="text-center">{tr("Will Close")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {closeModal.steps.map((st) => {
                        const willClose = closeTargets.some((t) => t.JCMLId === st.JCMLId);
                        const stStatus = closeModal.stepStatus[st.JCMLId];
                        return (
                          <tr
                            key={st.JCMLId}
                            style={{
                              backgroundColor: willClose ? (isDark ? "rgba(22,163,74,0.12)" : "#f0fdf4") : undefined,
                              opacity: isStepOpen(st) || stStatus ? 1 : 0.6
                            }}
                          >
                            <td><Badge bg="dark">#{st.Series}</Badge></td>
                            <td className="fw-semibold">{translateMachineName(st.MachineName || "", lang)}</td>
                            <td>
                              {st.StepState === "DONE" && <Badge bg="success">{tr("DONE")}</Badge>}
                              {st.StepState === "RUNNING" && <Badge bg="primary">{tr("RUNNING")}</Badge>}
                              {st.StepState === "PAUSED" && <Badge bg="warning" text="dark">{tr("PAUSED")}</Badge>}
                              {st.StepState === "READY_NEXT" && <Badge bg="warning" text="dark">{tr("READY NEXT")}</Badge>}
                              {st.StepState === "BYPASSED" && <Badge bg="secondary">{tr("BYPASSED")}</Badge>}
                              {st.StepState === "PENDING" && <Badge bg="light" text="dark" className="border">{tr("PENDING")}</Badge>}
                            </td>
                            <td className="text-center">
                              {stStatus === "working" ? (
                                <Spinner animation="border" size="sm" variant="primary" style={{ width: 14, height: 14 }} />
                              ) : stStatus === "done" ? (
                                <Badge bg="success">✓ {tr("Closed")}</Badge>
                              ) : stStatus === "error" ? (
                                <Badge bg="danger">✗ {tr("Failed")}</Badge>
                              ) : willClose ? (
                                <FaCheckCircle className="text-success" />
                              ) : (
                                <span className="text-muted">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>
                </>
              )}

              {closeModal.running && (
                <div className="small fw-semibold text-primary">
                  <Spinner animation="border" size="sm" className="me-2" style={{ width: 13, height: 13 }} />
                  {tr("Closing")} {closeModal.current} / {closeTargets.length}...
                </div>
              )}
              {closeModal.error && <div className="alert alert-danger py-2 small mt-2 mb-0">{closeModal.error}</div>}
            </>
          )}
        </Modal.Body>
        <Modal.Footer style={{ backgroundColor: palette.cardBg, borderColor: palette.border }}>
          <Button
            variant="secondary"
            size="sm"
            disabled={closeModal.running}
            onClick={() => setCloseModal((p) => ({ ...p, open: false }))}
          >
            {closeModal.finished ? tr("Close") : tr("Cancel")}
          </Button>
          {!closeModal.finished && (
            <Button
              variant="success"
              size="sm"
              disabled={closeModal.loading || closeModal.running || closeTargets.length === 0}
              onClick={runCloseJobCard}
            >
              {closeModal.running ? (
                <Spinner animation="border" size="sm" className="me-1" style={{ width: 12, height: 12 }} />
              ) : (
                <FaCheckCircle className="me-1" />
              )}
              {closeModal.mode === "TOTAL" ? tr("Total Close") : tr("Close up to machine")} ({closeTargets.length})
            </Button>
          )}
        </Modal.Footer>
      </Modal>

      {/* Drill-Down Job Card Details Modal */}
      <Modal show={detailModalOpen} onHide={() => setDetailModalOpen(false)} size="xl" centered scrollable>
        <Modal.Header
          closeButton
          style={{ backgroundColor: palette.headerBg, color: palette.text, borderColor: palette.border }}
        >
          <Modal.Title className="fs-5 fw-bold d-flex align-items-center gap-2 flex-wrap">
            <FaIndustry className="text-primary" />
            <span>{translateMachineName(selectedMachine?.MachineName || "", lang)}</span>
            <Badge
              bg={BUCKET_META[selectedBucket]?.bg || "primary"}
              text={BUCKET_META[selectedBucket]?.text}
            >
              {tr(BUCKET_META[selectedBucket]?.label || selectedBucket)}
            </Badge>
            <span className="text-muted fs-6">({filteredModalRows.length})</span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ backgroundColor: palette.cardBg, color: palette.text }}>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div className="d-flex flex-wrap gap-1">
              {[
                {
                  key: "RUNNING_OR_ENDED_FROM_LAST",
                  label: `Running + Ended Last (${toNum(selectedMachine?.RunningPlusEndedCount)})`
                },
                {
                  key: "RUNNING",
                  label: `Running (${toNum(selectedMachine?.RunningCount)})`
                },
                {
                  key: "ENDED_FROM_LAST",
                  label: `Ended From Last M/C (${toNum(selectedMachine?.EndedFromLastCount)})`
                }
              ].map((b) => (
                <Button
                  key={b.key}
                  size="sm"
                  variant={selectedBucket === b.key ? "primary" : "outline-secondary"}
                  onClick={() => handleSwitchModalBucket(b.key)}
                  style={{ fontSize: "0.76rem", padding: "4px 12px" }}
                >
                  {tr(b.label)}
                </Button>
              ))}
            </div>
            <div className="d-flex gap-2 align-items-center">
              <Form.Control
                size="sm"
                placeholder={tr("Filter Job Card / Item...")}
                value={modalSearch}
                onChange={(e) => setModalSearch(e.target.value)}
                style={{ width: 220, backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.border }}
              />
              {canExport && (
                <Button
                  size="sm"
                  variant="success"
                  onClick={handleExportDrillDownExcel}
                  disabled={filteredModalRows.length === 0}
                >
                  <FaFileExcel className="me-1" />
                  {tr("Export")}
                </Button>
              )}
            </div>
          </div>

          {detailError && <div className="alert alert-danger py-2 small">{detailError}</div>}

          {detailLoading ? (
            <div className="text-center py-5">
              <Spinner animation="border" variant="primary" />
              <div className="mt-2 small text-muted">{tr("Loading Job Cards...")}</div>
            </div>
          ) : filteredModalRows.length === 0 ? (
            <div className="text-center py-4 text-muted">
              {tr("No Job Cards found in this queue bucket.")}
            </div>
          ) : (
            <div className="table-responsive" style={{ maxHeight: 460 }}>
              <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "0.78rem", color: palette.text }}>
                <thead style={{ position: "sticky", top: 0, backgroundColor: palette.headerBg, zIndex: 1 }}>
                  <tr>
                    <th>#</th>
                    <th>{tr("Job Card")}</th>
                    <th>{tr("Status")}</th>
                    <th>{tr("Shipment")}</th>
                    <th>{tr("Item & Component")}</th>
                    <th className="text-end">{tr("Qty")}</th>
                    <th>{tr("Last Sequenced M/C")}</th>
                    <th className="text-center">{tr("Wait")}</th>
                    <th>{tr("Started / Next M/C")}</th>
                    <th className="text-center">{tr("Progress")}</th>
                    <th className="text-center">{tr("Route")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredModalRows.map((r, idx) => {
                    const meta = BUCKET_META[r.PositionBucket] || { label: r.PositionBucket, bg: "secondary" };
                    return (
                      <tr key={`${r.JobCardId}-${r.PositionBucket}-${r.TargetStepSeq || idx}`}>
                        <td className="text-muted">{idx + 1}</td>
                        <td>
                          <div className="fw-bold text-primary">
                            <JobCardLink r={r} />
                            {r.IsPartial ? (
                              <Badge bg="info" className="ms-1" style={{ fontSize: "0.62rem" }}>
                                P{r.PartNo || 1}
                              </Badge>
                            ) : null}
                          </div>
                          <div className="text-muted" style={{ fontSize: "0.68rem" }}>
                            {r.CategoryCode} {r.TargetStepSeq ? `• Step #${r.TargetStepSeq}` : ""}
                          </div>
                        </td>
                        <td>
                          <Badge bg={meta.bg} text={meta.text} style={{ fontSize: "0.68rem" }}>
                            {tr(meta.label)}
                          </Badge>
                        </td>
                        <td className="fw-semibold">{r.ContainerNumber}</td>
                        <td>
                          <div className="fw-semibold">
                            {r.ItemCode ? `${r.ItemCode} — ` : ""}
                            {r.ItemName}
                          </div>
                          <div className="text-muted" style={{ fontSize: "0.68rem" }}>
                            {r.ComponentName}
                          </div>
                        </td>
                        <td className="text-end fw-semibold">{toNum(r.OrderQty)}</td>
                        <td>
                          {r.FromMachineName ? (
                            <>
                              <div className="fw-semibold">{translateMachineName(r.FromMachineName, lang)}</div>
                              <div className="text-muted" style={{ fontSize: "0.67rem" }}>
                                {formatDateTime(r.FromCompletedAt)}
                              </div>
                            </>
                          ) : (
                            <span className="text-muted">-</span>
                          )}
                        </td>
                        <td className="text-center">
                          {toNum(r.WaitingMinutes) > 0 ? (
                            <Badge
                              bg={toNum(r.WaitingMinutes) >= 120 ? "danger" : "warning"}
                              text={toNum(r.WaitingMinutes) >= 120 ? undefined : "dark"}
                            >
                              <FaClock className="me-1" />
                              {formatMins(r.WaitingMinutes)}
                            </Badge>
                          ) : (
                            <span className="text-muted">-</span>
                          )}
                        </td>
                        <td>
                          {r.PositionBucket === "RUNNING" ? (
                            <div>
                              <div className="fw-semibold">{tr("Started")}: {formatDateTime(r.CurrentStartedAt)}</div>
                              {r.NextMachineName && (
                                <div className="text-muted" style={{ fontSize: "0.67rem" }}>
                                  <FaArrowRight className="me-1" />{tr("Next")}: {translateMachineName(r.NextMachineName, lang)}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div>
                              <div className="fw-semibold">
                                {r.NextMachineName ? translateMachineName(r.NextMachineName, lang) : "-"}
                              </div>
                              {r.NextMachineSeq && (
                                <div className="text-muted" style={{ fontSize: "0.67rem" }}>
                                  {tr("Ready Step")} #{r.NextMachineSeq}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="text-center fw-semibold">
                          <div>{toNum(r.ProgressPct)}%</div>
                          <div className="text-muted" style={{ fontSize: "0.67rem" }}>
                            {toNum(r.CompletedOps)}/{toNum(r.TotalOps)}
                          </div>
                        </td>
                        <td className="text-center">
                          <div className="d-flex justify-content-center gap-1">
                            <Button
                              size="sm"
                              variant="outline-info"
                              onClick={() => handleOpenJobCardRoute(r.JobCardId)}
                              title={tr("Inspect step-by-step route")}
                              style={{ padding: "2px 7px", fontSize: "0.72rem" }}
                            >
                              <FaRoute />
                            </Button>
                            {canEdit && (
                              <Button
                                size="sm"
                                variant="outline-primary"
                                onClick={() => setLineEditor({ open: true, jobCardId: r.JobCardId, title: `${r.JobCardNo || ''} — Edit Quantities & Scans` })}
                                title={tr("Edit any step quantity, start/end date, rejection, or reopen")}
                                style={{ padding: "2px 7px", fontSize: "0.72rem" }}
                              >
                                <FaEdit />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer style={{ backgroundColor: palette.cardBg, borderColor: palette.border }}>
          <Button variant="secondary" size="sm" onClick={() => setDetailModalOpen(false)}>
            {tr("Close")}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Job Card Step-by-Step Machine Route Timeline Sub-Modal */}
      <Modal show={routeModalOpen} onHide={() => setRouteModalOpen(false)} size="lg" centered>
        <Modal.Header closeButton style={{ backgroundColor: palette.headerBg, color: palette.text, borderColor: palette.border }}>
          <Modal.Title className="fs-6 fw-bold">
            <FaRoute className="me-2 text-info" />
            {tr("Job Card Machine Route")}: {routeHeader?.JobCardNo || ""}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ backgroundColor: palette.cardBg, color: palette.text }}>
          {routeLoading ? (
            <div className="text-center py-4">
              <Spinner animation="border" size="sm" />
            </div>
          ) : (
            <>
              {routeHeader && (
                <div className="d-flex flex-wrap gap-3 mb-3 p-2 rounded border" style={{ fontSize: "0.78rem", borderColor: palette.border }}>
                  <div><strong>{tr("Shipment")}:</strong> {routeHeader.ContainerNumber}</div>
                  <div><strong>{tr("Item")}:</strong> {routeHeader.ItemCode} — {routeHeader.ItemName}</div>
                  <div><strong>{tr("Component")}:</strong> {routeHeader.ComponentName}</div>
                  <div><strong>{tr("Qty")}:</strong> {toNum(routeHeader.OrderQty)}</div>
                </div>
              )}
              <Table size="sm" hover className="mb-0" style={{ fontSize: "0.78rem", color: palette.text }}>
                <thead>
                  <tr>
                    <th>{tr("Seq")}</th>
                    <th>{tr("Machine")}</th>
                    <th>{tr("Status")}</th>
                    <th>{tr("Start")}</th>
                    <th>{tr("End")}</th>
                    <th>{tr("Operator")}</th>
                  </tr>
                </thead>
                <tbody>
                  {routeSteps.map((st) => (
                    <tr key={st.JCMLId}>
                      <td><Badge bg="dark">#{st.Series}</Badge></td>
                      <td className="fw-semibold">{translateMachineName(st.MachineName, lang)}</td>
                      <td>
                        {st.StepState === "DONE" && <Badge bg="success">{tr("DONE")}</Badge>}
                        {st.StepState === "RUNNING" && <Badge bg="primary">{tr("RUNNING")}</Badge>}
                        {st.StepState === "PAUSED" && <Badge bg="warning" text="dark">{tr("PAUSED")}</Badge>}
                        {st.StepState === "READY_NEXT" && <Badge bg="warning" text="dark">{tr("READY NEXT")}</Badge>}
                        {st.StepState === "BYPASSED" && (
                          <Badge bg="secondary"><FaForward className="me-1" />{tr("BYPASSED")}</Badge>
                        )}
                        {st.StepState === "PENDING" && <Badge bg="light" text="dark" className="border">{tr("PENDING")}</Badge>}
                      </td>
                      <td>{formatDateTime(st.StartTime)}</td>
                      <td>{formatDateTime(st.EndTime)}</td>
                      <td>{st.UserName || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </>
          )}
        </Modal.Body>
        {canEdit && routeHeader?.JobCardId && (
          <Modal.Footer style={{ backgroundColor: palette.cardBg, borderColor: palette.border }}>
            <Button
              size="sm"
              variant="primary"
              onClick={() => setLineEditor({ open: true, jobCardId: routeHeader.JobCardId, title: `${routeHeader.JobCardNo || ''} — Edit Quantities & Scans` })}
            >
              <FaEdit className="me-1" />{tr("Edit Quantities / Dates / Steps")}
            </Button>
          </Modal.Footer>
        )}
      </Modal>

      <JobCardLineEditorModal
        isOpen={lineEditor.open}
        toggle={() => setLineEditor((p) => ({ ...p, open: false }))}
        jobCardId={lineEditor.jobCardId}
        title={lineEditor.title}
        canEdit={canEdit}
        onSaved={async () => {
          await fetchSummary();
          if (detailModalOpen && selectedMachine) {
            await fetchDrillDownDetails(selectedMachine, selectedBucket);
          }
          if (routeModalOpen && routeHeader?.JobCardId) {
            await handleOpenJobCardRoute(routeHeader.JobCardId);
          }
        }}
      />
    </div>
  );
};

export default MachineJobCardStatusReport;
