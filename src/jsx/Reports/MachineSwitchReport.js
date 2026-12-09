import React, { useState, useEffect, useMemo, useCallback, useContext } from "react";
import { Card, Table, Form, Button, Spinner, Badge } from "react-bootstrap";
import ReactApexChart from "react-apexcharts";
import axios from "axios";
import * as XLSX from "xlsx";
import {
  FaExchangeAlt,
  FaSync,
  FaFileExcel,
  FaFilter,
  FaUndo,
  FaSearch,
  FaArrowRight,
  FaForward,
  FaCheckCircle,
  FaPlayCircle,
  FaPauseCircle,
  FaClock
} from "react-icons/fa";
import { API_WEB_URLS } from "../../constants/constAPI";
import { ThemeContext } from "../../context/ThemeContext";
import usePagePermissions from "../../helpers/usePagePermissions";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";
import { translateMachineName, translateCategory } from "../../i18n/dynamicTranslator";

const toDateInputStr = (d) => {
  if (!d) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const getAuthHeaders = () => {
  try {
    const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
    const token = authUser?.token || authUser?.Token || localStorage.getItem("token") || localStorage.getItem("jwtToken");
    if (token) {
      const clean = String(token).trim();
      return { Authorization: clean.startsWith("Bearer ") ? clean : `Bearer ${clean}` };
    }
  } catch {}
  return {};
};

const SWITCH_TYPE_META = {
  ALTERNATE_MACHINE: { label: "Auto-Switch (Alt M/C)", short: "Auto-Switch", color: "#d97706", bgLight: "#fef3c7", bgDark: "rgba(217,119,6,0.2)" },
  SEQUENCE_SKIP: { label: "Sequence Skip", short: "Seq Skip", color: "#dc2626", bgLight: "#fee2e2", bgDark: "rgba(220,38,38,0.22)" },
  ALTERNATE_AND_SKIP: { label: "Alt + Seq Skip", short: "Alt + Skip", color: "#9333ea", bgLight: "#f3e8ff", bgDark: "rgba(147,51,234,0.22)" },
  MANUAL_SWAP: { label: "Manual Swap (Legacy)", short: "Manual Swap", color: "#2563eb", bgLight: "#dbeafe", bgDark: "rgba(37,99,235,0.22)" },
};

const MachineSwitchReport = () => {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const { background } = useContext(ThemeContext) || {};
  const isDark = background?.value === "dark" || document.body?.getAttribute("data-theme-version") === "dark";
  const { canExport } = usePagePermissions("MachineSwitchReport");

  const today = useMemo(() => new Date(), []);
  const thirtyDaysAgo = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d;
  }, []);

  const [fromDate, setFromDate] = useState(() => toDateInputStr(thirtyDaysAgo));
  const [toDate, setToDate] = useState(() => toDateInputStr(today));
  const [containerId, setContainerId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [switchType, setSwitchType] = useState("");
  const [oldMachineId, setOldMachineId] = useState("");
  const [newMachineId, setNewMachineId] = useState("");
  const [searchText, setSearchText] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState({});
  const [machineBreakdown, setMachineBreakdown] = useState([]);
  const [switchTypeBreakdown, setSwitchTypeBreakdown] = useState([]);
  const [rows, setRows] = useState([]);
  const [filterOptions, setFilterOptions] = useState({ Containers: [], Categories: [], Machines: [] });

  const palette = useMemo(
    () =>
      isDark
        ? {
            pageBg: "#0f172a",
            cardBg: "#1e293b",
            border: "#334155",
            text: "#f1f5f9",
            subText: "#94a3b8",
            axisText: "#cbd5e1",
            axisLine: "#475569",
            gridLine: "rgba(148,163,184,0.16)",
            inputBg: "#0f172a",
            rowHover: "rgba(51,65,85,0.5)",
          }
        : {
            pageBg: "#f8fafc",
            cardBg: "#ffffff",
            border: "#e2e8f0",
            text: "#0f172a",
            subText: "#64748b",
            axisText: "#334155",
            axisLine: "#94a3b8",
            gridLine: "#e2e8f0",
            inputBg: "#ffffff",
            rowHover: "#f1f5f9",
          },
    [isDark]
  );

  const fetchReport = useCallback(async (overrideParams = null) => {
    setLoading(true);
    setError("");
    try {
      const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
      const userId = authUser?.id || authUser?.ID || "0";
      const params = overrideParams || {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        containerId: containerId || undefined,
        categoryId: categoryId || undefined,
        switchType: switchType || undefined,
        oldMachineId: oldMachineId || undefined,
        newMachineId: newMachineId || undefined,
        search: searchText?.trim() || undefined,
      };

      const res = await axios.get(
        `${API_WEB_URLS.BASE}${API_WEB_URLS.MACHINE_SWITCH_REPORT}/${userId}/token`,
        { params, headers: getAuthHeaders() }
      );
      const data = res?.data?.Data || res?.data?.data || {};
      setSummary(data.Summary || data.summary || {});
      setMachineBreakdown(data.MachineBreakdown || data.machineBreakdown || []);
      setSwitchTypeBreakdown(data.SwitchTypeBreakdown || data.switchTypeBreakdown || []);
      setRows(data.Rows || data.rows || []);
      if (data.Filters || data.filters) {
        const flt = data.Filters || data.filters;
        setFilterOptions({
          Containers: flt.Containers || flt.containers || [],
          Categories: flt.Categories || flt.categories || [],
          Machines: flt.Machines || flt.machines || [],
        });
      }
    } catch (err) {
      setError(err?.response?.data?.Message || err?.message || "Failed to load Machine Switch Deviation Report.");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, containerId, categoryId, switchType, oldMachineId, newMachineId, searchText]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const applyQuickRange = (preset) => {
    const end = new Date();
    if (preset === "TODAY") {
      const s = toDateInputStr(end);
      setFromDate(s);
      setToDate(s);
    } else if (preset === "7D") {
      const start = new Date();
      start.setDate(end.getDate() - 7);
      setFromDate(toDateInputStr(start));
      setToDate(toDateInputStr(end));
    } else if (preset === "30D") {
      const start = new Date();
      start.setDate(end.getDate() - 30);
      setFromDate(toDateInputStr(start));
      setToDate(toDateInputStr(end));
    } else if (preset === "ALL") {
      setFromDate("");
      setToDate("");
    }
  };

  const handleReset = () => {
    const f = toDateInputStr(thirtyDaysAgo);
    const t = toDateInputStr(today);
    setFromDate(f);
    setToDate(t);
    setContainerId("");
    setCategoryId("");
    setSwitchType("");
    setOldMachineId("");
    setNewMachineId("");
    setSearchText("");
  };

  const handleExportExcel = () => {
    if (!rows || rows.length === 0) return;
    const exportRows = rows.map((r, idx) => ({
      "#": idx + 1,
      DateTime: r.ChangeDateFormatted || r.ChangeDate || "",
      JobCardNo: r.JobCardNo || "",
      Category: r.CategoryName || r.CategoryCode || "",
      ContainerNo: r.ContainerNumber || "",
      ItemName: r.ItemName || "",
      ComponentName: r.ComponentName || "",
      Qty: r.ComponentQty ?? 0,
      SwitchType: SWITCH_TYPE_META[r.SwitchType]?.label || r.SwitchType || "",
      PlannedSeries: r.PlannedSeries ?? "",
      PlannedMachine: r.OldMachineName || "",
      ActualSeries: r.ActualSeries ?? "",
      ActualStartedMachine: r.NewMachineName || "",
      MissedCount: r.MissedCount ?? 0,
      MissedSteps: r.MissedMachinesCsv || "",
      ExecutionStatus: r.ExecutionStatus || "",
      DurationMins: r.DurationMins ?? "",
      Operator: r.ChangedByUserName || "",
      SourceMode: r.SourceMode || "",
      Reason: r.Reason || "",
    }));
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "MachineSwitchReport");
    XLSX.writeFile(wb, `Machine_Switch_Deviation_Report_${toDateInputStr(new Date())}.xlsx`);
  };

  // Sharp Theme-Aware Chart 1: Top Machine Deviations (Column Bar)
  const machineChartConfig = useMemo(() => {
    const activeMachines = (machineBreakdown || []).filter(
      (m) => (m.ReplacedCount || 0) + (m.StartedInsteadCount || 0) + (m.SkippedCount || 0) > 0
    );
    const categories = activeMachines.map((m) => translateMachineName(m.MachineName, lang));
    const series = [
      { name: tr("Auto-Switch Started Here", lang), data: activeMachines.map((m) => Number(m.StartedInsteadCount || 0)) },
      { name: tr("Planned Replaced", lang), data: activeMachines.map((m) => Number(m.ReplacedCount || 0)) },
      { name: tr("Skipped in Sequence", lang), data: activeMachines.map((m) => Number(m.SkippedCount || 0)) },
    ];
    const options = {
      chart: { type: "bar", toolbar: { show: false }, background: "transparent", foreColor: palette.axisText, animations: { enabled: false } },
      theme: { mode: isDark ? "dark" : "light" },
      colors: ["#d97706", "#2563eb", "#dc2626"],
      plotOptions: { bar: { horizontal: false, columnWidth: "48%", borderRadius: 0, dataLabels: { position: "top" } } },
      dataLabels: {
        enabled: true,
        offsetY: -16,
        style: { fontSize: "11px", fontWeight: 700, colors: [palette.text] },
        formatter: (val) => (val > 0 ? String(val) : ""),
      },
      stroke: { show: true, width: 1, colors: ["transparent"] },
      xaxis: {
        categories,
        axisBorder: { show: true, color: palette.axisLine, height: 1.5 },
        axisTicks: { show: true, color: palette.axisLine },
        labels: { rotate: -22, trim: true, style: { colors: palette.axisText, fontSize: "11px", fontWeight: 600 } },
      },
      yaxis: {
        title: { text: tr("Deviation Count", lang), style: { color: palette.axisText, fontSize: "11px", fontWeight: 700 } },
        axisBorder: { show: true, color: palette.axisLine, width: 1.5 },
        axisTicks: { show: true, color: palette.axisLine },
        labels: { style: { colors: palette.axisText, fontSize: "11px" }, formatter: (v) => Math.round(v) },
        forceNiceScale: true,
      },
      grid: {
        borderColor: palette.gridLine,
        strokeDashArray: 3,
        xaxis: { lines: { show: true } },
        yaxis: { lines: { show: true } },
      },
      legend: { position: "top", fontSize: "11.5px", fontWeight: 600, labels: { colors: palette.text }, markers: { radius: 0 } },
      tooltip: { theme: isDark ? "dark" : "light" },
    };
    return { series, options, hasData: activeMachines.length > 0 };
  }, [machineBreakdown, palette, isDark, lang]);

  // Sharp Theme-Aware Chart 2: Switch Type & Missed Steps Breakdown (Horizontal Bar)
  const switchTypeChartConfig = useMemo(() => {
    const items = (switchTypeBreakdown || []).filter((s) => Number(s.EventCount || 0) > 0);
    const categories = items.map((s) => tr(SWITCH_TYPE_META[s.SwitchType]?.short || s.SwitchType, lang));
    const series = [
      { name: tr("Switch / Skip Events", lang), data: items.map((s) => Number(s.EventCount || 0)) },
      { name: tr("Skipped Sequence Steps", lang), data: items.map((s) => Number(s.MissedSteps || 0)) },
    ];
    const options = {
      chart: { type: "bar", toolbar: { show: false }, background: "transparent", foreColor: palette.axisText, animations: { enabled: false } },
      theme: { mode: isDark ? "dark" : "light" },
      colors: ["#0284c7", "#ef4444"],
      plotOptions: { bar: { horizontal: true, barHeight: "52%", borderRadius: 0, dataLabels: { position: "top" } } },
      dataLabels: {
        enabled: true,
        offsetX: 16,
        style: { fontSize: "11px", fontWeight: 700, colors: [palette.text] },
        formatter: (val) => (val > 0 ? String(val) : ""),
      },
      xaxis: {
        categories,
        title: { text: tr("Count", lang), style: { color: palette.axisText, fontSize: "11px", fontWeight: 700 } },
        axisBorder: { show: true, color: palette.axisLine },
        axisTicks: { show: true, color: palette.axisLine },
        labels: { style: { colors: palette.axisText, fontSize: "11px" }, formatter: (v) => Math.round(v) },
      },
      yaxis: {
        axisBorder: { show: true, color: palette.axisLine },
        axisTicks: { show: true, color: palette.axisLine },
        labels: { style: { colors: palette.axisText, fontSize: "11.5px", fontWeight: 600 } },
      },
      grid: {
        borderColor: palette.gridLine,
        strokeDashArray: 3,
        xaxis: { lines: { show: true } },
        yaxis: { lines: { show: true } },
      },
      legend: { position: "top", fontSize: "11.5px", fontWeight: 600, labels: { colors: palette.text }, markers: { radius: 0 } },
      tooltip: { theme: isDark ? "dark" : "light" },
    };
    return { series, options, hasData: items.length > 0 };
  }, [switchTypeBreakdown, palette, isDark, lang]);

  const inputStyle = {
    backgroundColor: palette.inputBg,
    color: palette.text,
    borderColor: palette.border,
    fontSize: "12px",
    borderRadius: "4px",
  };

  return (
    <div style={{ padding: "12px 16px", backgroundColor: palette.pageBg, minHeight: "100vh", color: palette.text }}>
      {/* Header Strip */}
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
        <div>
          <h4 className="mb-0 d-flex align-items-center gap-2" style={{ color: palette.text, fontWeight: 800, fontSize: "1.1rem" }}>
            <FaExchangeAlt style={{ color: "#f59e0b" }} />{tr("\n            Machine Switch & Sequence Deviation Report\n          ")}</h4>
          <div style={{ fontSize: "11.5px", color: palette.subText }}>{tr("\n            Tracks direct alternate-machine starts, skipped sequence steps, runtime duration & historical manual swaps\n          ")}</div>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          {["TODAY", "7D", "30D", "ALL"].map((p) => (
            <Button key={p} size="sm" variant="outline-secondary" onClick={() => applyQuickRange(p)} style={{ fontSize: "11px", fontWeight: 700, borderRadius: "4px", color: palette.text, borderColor: palette.border }}>
              {p === "ALL" ? tr("All Time") : p}
            </Button>
          ))}
          <Button size="sm" variant="primary" onClick={() => fetchReport()} disabled={loading} style={{ fontSize: "11.5px", fontWeight: 700, borderRadius: "4px" }}>
            <FaSync className={loading ? "fa-spin mr-1" : "mr-1"} />{tr(" Refresh\n          ")}</Button>
          {canExport !== false && (
            <Button size="sm" variant="success" onClick={handleExportExcel} disabled={rows.length === 0} style={{ fontSize: "11.5px", fontWeight: 700, borderRadius: "4px" }}>
              <FaFileExcel className="mr-1" />{tr(" Excel (")}{rows.length})
            </Button>
          )}
        </div>
      </div>

      {/* Slim Single-Row KPI Metric Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: "8px",
          marginBottom: "10px",
        }}
      >
        {[
          { label: "Total Events", value: summary.TotalSwitches ?? 0, accent: "#0284c7" },
          { label: "Auto-Switch (Alt M/C)", value: summary.AlternateMachineCount ?? 0, accent: "#d97706" },
          { label: "Sequence Skips", value: summary.SequenceSkipCount ?? 0, accent: "#dc2626" },
          { label: "Total Missed Steps", value: summary.TotalMissedSteps ?? 0, accent: "#b91c1c" },
          { label: "Legacy Manual Swaps", value: summary.ManualSwapCount ?? 0, accent: "#2563eb" },
          { label: "Job Cards / Containers", value: `${summary.UniqueJobCards ?? 0} / ${summary.UniqueContainers ?? 0}`, accent: "#16a34a" },
        ].map((kpi, i) => (
          <div
            key={i}
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderLeft: `3px solid ${kpi.accent}`,
              borderRadius: "4px",
              padding: "7px 11px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span style={{ fontSize: "11px", fontWeight: 700, color: palette.subText, textTransform: "uppercase" }}>
              {tr(kpi.label)}
            </span>
            <span style={{ fontSize: "16px", fontWeight: 800, color: palette.text }}>
              {kpi.value}
            </span>
          </div>
        ))}
      </div>

      {/* Complete Filters Bar */}
      <Card style={{ backgroundColor: palette.cardBg, border: `1px solid ${palette.border}`, borderRadius: "4px", marginBottom: "10px" }}>
        <Card.Body style={{ padding: "10px 12px" }}>
          <div className="row g-2 align-items-end">
            <div className="col-6 col-md-2">
              <Form.Label style={{ fontSize: "10.5px", fontWeight: 700, color: palette.subText, marginBottom: 2 }}>{tr("From Date")}</Form.Label>
              <Form.Control type="date" size="sm" style={inputStyle} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div className="col-6 col-md-2">
              <Form.Label style={{ fontSize: "10.5px", fontWeight: 700, color: palette.subText, marginBottom: 2 }}>{tr("To Date")}</Form.Label>
              <Form.Control type="date" size="sm" style={inputStyle} value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
            <div className="col-6 col-md-2">
              <Form.Label style={{ fontSize: "10.5px", fontWeight: 700, color: palette.subText, marginBottom: 2 }}>{tr("Switch Type")}</Form.Label>
              <Form.Select size="sm" style={inputStyle} value={switchType} onChange={(e) => setSwitchType(e.target.value)}>
                <option value="">{tr("All Switch Types")}</option>
                <option value="ALTERNATE_MACHINE">{tr("Auto-Switch (Alt M/C)")}</option>
                <option value="SEQUENCE_SKIP">{tr("Sequence Skip")}</option>
                <option value="MANUAL_SWAP">{tr("Manual Swap (Legacy)")}</option>
              </Form.Select>
            </div>
            <div className="col-6 col-md-2">
              <Form.Label style={{ fontSize: "10.5px", fontWeight: 700, color: palette.subText, marginBottom: 2 }}>{tr("Container")}</Form.Label>
              <Form.Select size="sm" style={inputStyle} value={containerId} onChange={(e) => setContainerId(e.target.value)}>
                <option value="">{tr("All Containers")}</option>
                {(filterOptions.Containers || []).map((c) => (
                  <option key={c.Id} value={c.Id}>{c.ContainerNumber}</option>
                ))}
              </Form.Select>
            </div>
            <div className="col-6 col-md-2">
              <Form.Label style={{ fontSize: "10.5px", fontWeight: 700, color: palette.subText, marginBottom: 2 }}>{tr("Category")}</Form.Label>
              <Form.Select size="sm" style={inputStyle} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">{tr("All Categories")}</option>
                {(filterOptions.Categories || []).map((c) => (
                  <option key={c.Id} value={c.Id}>{c.FullName || c.Name}</option>
                ))}
              </Form.Select>
            </div>
            <div className="col-6 col-md-2">
              <Form.Label style={{ fontSize: "10.5px", fontWeight: 700, color: palette.subText, marginBottom: 2 }}>{tr("Planned Machine")}</Form.Label>
              <Form.Select size="sm" style={inputStyle} value={oldMachineId} onChange={(e) => setOldMachineId(e.target.value)}>
                <option value="">{tr("All Planned M/C")}</option>
                {(filterOptions.Machines || []).map((m) => (
                  <option key={m.Id} value={m.Id}>{m.Name}</option>
                ))}
              </Form.Select>
            </div>
            <div className="col-6 col-md-2 mt-2">
              <Form.Label style={{ fontSize: "10.5px", fontWeight: 700, color: palette.subText, marginBottom: 2 }}>{tr("Actual Started M/C")}</Form.Label>
              <Form.Select size="sm" style={inputStyle} value={newMachineId} onChange={(e) => setNewMachineId(e.target.value)}>
                <option value="">{tr("All Actual M/C")}</option>
                {(filterOptions.Machines || []).map((m) => (
                  <option key={m.Id} value={m.Id}>{m.Name}</option>
                ))}
              </Form.Select>
            </div>
            <div className="col-8 col-md-8 mt-2">
              <Form.Label style={{ fontSize: "10.5px", fontWeight: 700, color: palette.subText, marginBottom: 2 }}>
                <FaSearch className="mr-1" />{tr(" Search (Job Card / Container / Item / Component / Skipped Machine)\n              ")}</Form.Label>
              <Form.Control
                type="text"
                size="sm"
                placeholder={tr("Type Job Card (e.g. B731/W14), component, or machine...")}
                style={inputStyle}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </div>
            <div className="col-4 col-md-2 mt-2 d-flex gap-1">
              <Button size="sm" variant="info" className="w-100" onClick={() => fetchReport()} style={{ fontSize: "11.5px", fontWeight: 700, borderRadius: "4px" }}>
                <FaFilter className="mr-1" />{tr(" Apply\n              ")}</Button>
              <Button size="sm" variant="outline-secondary" onClick={handleReset} style={{ fontSize: "11.5px", fontWeight: 700, borderRadius: "4px", color: palette.text, borderColor: palette.border }} title={tr("Reset all filters")}>
                <FaUndo />
              </Button>
            </div>
          </div>
        </Card.Body>
      </Card>

      {error && (
        <div className="alert alert-danger py-2 px-3 mb-2" style={{ fontSize: "12.5px", borderRadius: "4px" }}>
          {error}
        </div>
      )}

      {/* Sharp Theme-Aware Charts Row */}
      <div className="row g-2 mb-2">
        <div className="col-12 col-lg-7">
          <Card style={{ backgroundColor: palette.cardBg, border: `1px solid ${palette.border}`, borderRadius: "4px" }}>
            <Card.Header style={{ backgroundColor: "transparent", borderBottom: `1px solid ${palette.border}`, padding: "8px 12px" }}>
              <span style={{ fontSize: "12px", fontWeight: 800, color: palette.text }}>{tr("\n                Machine Deviation Impact (Started Instead vs Planned Replaced vs Skipped)\n              ")}</span>
            </Card.Header>
            <Card.Body style={{ padding: "6px 10px" }}>
              {machineChartConfig.hasData ? (
                <ReactApexChart options={machineChartConfig.options} series={machineChartConfig.series} type="bar" height={240} />
              ) : (
                <div style={{ height: 240, display: "flex", alignItems: "center", justifyContent: "center", color: palette.subText, fontSize: "12px" }}>{tr("\n                  No machine deviations in selected filter range\n                ")}</div>
              )}
            </Card.Body>
          </Card>
        </div>

        <div className="col-12 col-lg-5">
          <Card style={{ backgroundColor: palette.cardBg, border: `1px solid ${palette.border}`, borderRadius: "4px" }}>
            <Card.Header style={{ backgroundColor: "transparent", borderBottom: `1px solid ${palette.border}`, padding: "8px 12px" }}>
              <span style={{ fontSize: "12px", fontWeight: 800, color: palette.text }}>{tr("\n                Switch Type Distribution & Skipped Steps\n              ")}</span>
            </Card.Header>
            <Card.Body style={{ padding: "6px 10px" }}>
              {switchTypeChartConfig.hasData ? (
                <ReactApexChart options={switchTypeChartConfig.options} series={switchTypeChartConfig.series} type="bar" height={240} />
              ) : (
                <div style={{ height: 240, display: "flex", alignItems: "center", justifyContent: "center", color: palette.subText, fontSize: "12px" }}>{tr("\n                  No switch type data in selected filter range\n                ")}</div>
              )}
            </Card.Body>
          </Card>
        </div>
      </div>

      {/* Dense Deviation Audit Table */}
      <Card style={{ backgroundColor: palette.cardBg, border: `1px solid ${palette.border}`, borderRadius: "4px" }}>
        <Card.Header className="d-flex justify-content-between align-items-center" style={{ backgroundColor: "transparent", borderBottom: `1px solid ${palette.border}`, padding: "8px 12px" }}>
          <span style={{ fontSize: "12.5px", fontWeight: 800, color: palette.text }}>{tr("\n            Deviation Audit Trail (")}{rows.length}{tr(" record")}{rows.length !== 1 ? "s" : ""})
          </span>
          {loading && <Spinner animation="border" size="sm" />}
        </Card.Header>
        <div style={{ maxHeight: "540px", overflowY: "auto" }}>
          <Table responsive size="sm" className="mb-0" style={{ color: palette.text, fontSize: "12px", borderColor: palette.border }}>
            <thead style={{ position: "sticky", top: 0, zIndex: 2, backgroundColor: isDark ? "#0f172a" : "#f1f5f9", borderBottom: `2px solid ${palette.border}` }}>
              <tr style={{ fontSize: "11px", textTransform: "uppercase", color: palette.subText }}>
                <th style={{ padding: "8px 10px" }}>{tr("Date / Time")}</th>
                <th style={{ padding: "8px 10px" }}>{tr("Job Card")}</th>
                <th style={{ padding: "8px 10px" }}>{tr("Container & Component")}</th>
                <th style={{ padding: "8px 10px" }}>{tr("Switch Type")}</th>
                <th style={{ padding: "8px 10px" }}>{tr("Planned → Actual Machine")}</th>
                <th style={{ padding: "8px 10px" }}>{tr("Missed Sequence Steps")}</th>
                <th style={{ padding: "8px 10px" }}>{tr("Status / Runtime")}</th>
                <th style={{ padding: "8px 10px" }}>{tr("Operator")}</th>
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4" style={{ color: palette.subText }}>{tr("\n                    No switch or sequence skip records match the current filters. Try clicking \"All Time\".\n                  ")}</td>
                </tr>
              ) : (
                rows.map((r) => {
                  const meta = SWITCH_TYPE_META[r.SwitchType] || SWITCH_TYPE_META.MANUAL_SWAP;
                  return (
                    <tr key={r.Id} style={{ borderBottom: `1px solid ${palette.border}` }}>
                      <td style={{ padding: "7px 10px", whiteSpace: "nowrap", fontSize: "11px", color: palette.subText }}>
                        {r.ChangeDateFormatted || r.ChangeDate}
                      </td>
                      <td style={{ padding: "7px 10px" }}>
                        <div style={{ fontWeight: 800, color: palette.text }}>{r.JobCardNo}</div>
                        <Badge bg="secondary" style={{ fontSize: "10px", fontWeight: 600 }}>
                          {translateCategory(r.CategoryCode || r.CategoryName || "N/A")}
                        </Badge>
                      </td>
                      <td style={{ padding: "7px 10px" }}>
                        <div style={{ fontWeight: 700 }}>{r.ContainerNumber || "—"} {r.ItemName ? `• ${r.ItemName}` : ""}</div>
                        <div style={{ fontSize: "11px", color: palette.subText }}>
                          {r.ComponentName || "—"} {r.ComponentQty ? `(${r.ComponentQty} pcs)` : ""}
                        </div>
                      </td>
                      <td style={{ padding: "7px 10px", whiteSpace: "nowrap" }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "2px 7px",
                            borderRadius: "4px",
                            fontSize: "10.5px",
                            fontWeight: 700,
                            color: meta.color,
                            backgroundColor: isDark ? meta.bgDark : meta.bgLight,
                            border: `1px solid ${meta.color}44`,
                          }}
                        >
                          {tr(meta.short)}
                        </span>
                        {r.SourceMode && r.SourceMode !== "LEGACY" && (
                          <div style={{ fontSize: "10px", color: palette.subText, marginTop: 2 }}>{r.SourceMode}</div>
                        )}
                      </td>
                      <td style={{ padding: "7px 10px" }}>
                        <div className="d-flex align-items-center gap-1 flex-wrap">
                          <span style={{ color: "#ef4444", fontWeight: 600 }}>
                            {r.PlannedSeries ? `#${r.PlannedSeries} ` : ""}{translateMachineName(r.OldMachineName)}
                          </span>
                          <FaArrowRight style={{ fontSize: "10px", color: palette.subText }} />
                          <span style={{ color: "#10b981", fontWeight: 700 }}>
                            {r.ActualSeries ? `#${r.ActualSeries} ` : ""}{translateMachineName(r.NewMachineName)}
                          </span>
                        </div>
                        {r.Reason && <div style={{ fontSize: "10.5px", color: palette.subText }}>{r.Reason}</div>}
                      </td>
                      <td style={{ padding: "7px 10px" }}>
                        {Number(r.MissedCount || 0) > 0 ? (
                          <div>
                            <span style={{ color: "#dc2626", fontWeight: 700, fontSize: "11px" }}>
                              <FaForward className="mr-1" /> {r.MissedCount}{tr(" skipped:\n                            ")}</span>
                            <div style={{ fontSize: "11px", color: palette.axisText }}>{r.MissedMachinesCsv}</div>
                          </div>
                        ) : (
                          <span style={{ color: palette.subText, fontSize: "11px" }}>{tr("None")}</span>
                        )}
                      </td>
                      <td style={{ padding: "7px 10px", whiteSpace: "nowrap" }}>
                        {r.ExecutionStatus === "Completed" ? (
                          <span style={{ color: "#16a34a", fontWeight: 700 }}><FaCheckCircle className="mr-1" />{tr(" Done")}</span>
                        ) : r.ExecutionStatus === "Running" ? (
                          <span style={{ color: "#d97706", fontWeight: 700 }}><FaPlayCircle className="mr-1" />{tr(" Running")}</span>
                        ) : r.ExecutionStatus === "Paused" ? (
                          <span style={{ color: "#ea580c", fontWeight: 700 }}><FaPauseCircle className="mr-1" />{tr(" Paused")}</span>
                        ) : (
                          <span style={{ color: palette.subText }}><FaClock className="mr-1" />{tr(" Planned")}</span>
                        )}
                        {r.DurationMins != null && (
                          <div style={{ fontSize: "10.5px", color: palette.subText }}>{r.DurationMins}{tr(" min")}</div>
                        )}
                      </td>
                      <td style={{ padding: "7px 10px", fontSize: "11.5px" }}>{r.ChangedByUserName || "Operator"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </div>
      </Card>
    </div>
  );
};

export default MachineSwitchReport;
