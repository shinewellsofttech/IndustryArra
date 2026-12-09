import React, { useState, useEffect, useCallback } from "react";
import { Row, Col, Button, Table, Card, Badge, Form, Spinner, Modal, Tabs, Tab } from "react-bootstrap";
import { useDispatch } from "react-redux";
import { Doughnut, Bar } from "react-chartjs-2";
import { API_WEB_URLS } from "../../../constants/constAPI";
import { Fn_FillListData, Fn_AddEditData } from "../../../store/Functions";
import { HubConnectionBuilder } from "@microsoft/signalr";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";

import { 
  FaExclamationTriangle, 
  FaClock, 
  FaRedo, 
  FaDesktop, 
  FaCogs, 
  FaPauseCircle, 
  FaChartBar, 
  FaTimesCircle, 
  FaCircle, 
  FaEye, 
  FaExclamationCircle, 
  FaRoute,
  FaStop,
  FaSync
} from "react-icons/fa";
import { useTranslation } from "react-i18next";
import { tr } from "../../../i18n/phraseTranslator";

// Register Chart.js elements
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

// Format date helper matching QRScanner format
const formatDateTime = (dateTimeStr) => {
  if (!dateTimeStr) return "";
  try {
    const formattedStr = String(dateTimeStr).includes("T") ? dateTimeStr : String(dateTimeStr).replace(" ", "T");
    const d = new Date(formattedStr);
    if (isNaN(d.getTime())) return dateTimeStr;

    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();

    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    hours = hours ? hours : 12;
    const formattedHours = String(hours).padStart(2, "0");

    return `${day}/${month}/${year} ${formattedHours}:${minutes} ${ampm}`;
  } catch (e) {
    return dateTimeStr;
  }
};

// Helper for formatting decimal delay hours to hours and minutes
const formatDelayText = (hoursVal) => {
  if (hoursVal === null || hoursVal === undefined) return "N/A";
  const hoursNum = parseFloat(hoursVal);
  if (isNaN(hoursNum)) return "N/A";
  
  if (hoursNum < 1) {
    const mins = Math.round(hoursNum * 60);
    return `${mins} mins`;
  }
  const h = Math.floor(hoursNum);
  const m = Math.round((hoursNum - h) * 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

const Home = () => {
  useTranslation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isLiveSyncing, setIsLiveSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(null);
  const [error, setError] = useState(null);

  // Filters state
  const [selectedCategory, setSelectedCategory] = useState("ALL"); // ALL | RUNNING | IDLE | DELAYED
  const [selectedMachineFilter, setSelectedMachineFilter] = useState("");

  // Threshold edit state
  const [thresholdVal, setThresholdVal] = useState(4);
  const [isUpdatingThreshold, setIsUpdatingThreshold] = useState(false);
  const [showThresholdInput, setShowThresholdInput] = useState(false);
  // Job card drilldown flow state
  const [selectedJobCardId, setSelectedJobCardId] = useState(null);
  const [selectedJobCardNo, setSelectedJobCardNo] = useState("");
  const [jobCardFlow, setJobCardFlow] = useState([]);
  const [loadingFlow, setLoadingFlow] = useState(false);
  const [showFlowModal, setShowFlowModal] = useState(false);

  const dispatch = useDispatch();
  const [allMachines, setAllMachines] = useState([]);

  // Chart details modal state
  const [showChartDetailsModal, setShowChartDetailsModal] = useState(false);
  const [chartDetailsTitle, setChartDetailsTitle] = useState("");
  const [chartDetailsType, setChartDetailsType] = useState(""); // "RUNNING" | "DELAYED" | "TOTAL" | "IDLE"
  const [filterMachineName, setFilterMachineName] = useState("");

  // Live Machine logs search state
  const [logSearchQuery, setLogSearchQuery] = useState("");

  // Stop machine loading state (keyed by JobCardLineId)
  const [stopMachineLoading, setStopMachineLoading] = useState({});

  // Retrieve user session data
  const userData = JSON.parse(localStorage.getItem("authUser")) || {};
  const userId = userData.id || userData.UserId || 0;
  const userToken = "token"; // JWT sent via Authorization header, not in URL path
  const isAdmin = Boolean(
    userData?.role === 1 ||
    userData?.roleId === 1 ||
    userData?.Role === 1 ||
    userData?.userType === 1 ||
    userData?.UserType === 1 ||
    userData?.userName?.toLowerCase() === "admin" ||
    userData?.username?.toLowerCase() === "admin" ||
    userData?.Name?.toLowerCase() === "admin"
  );

  // Fetch dashboard data (isSilent: true updates background state quietly without blocking the UI)
  const fetchDashboardData = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setLoading(true);
      setError(null);
    } else {
      setIsLiveSyncing(true);
    }
    try {
      const dataList = await Fn_FillListData(
        dispatch,
        setData,
        "gridData",
        `MachineDelayDashboard/${userId}/${userToken}`
      );
      if (dataList) {
        setThresholdVal(dataList.thresholdHours || 4);
      }
      setLastSyncTime(new Date());
    } catch (err) {
      console.error("Dashboard fetch error:", err);
      if (!isSilent) {
        setError(err.message || "An error occurred.");
      }
    } finally {
      if (!isSilent) {
        setLoading(false);
      }
      setIsLiveSyncing(false);
    }
  }, [dispatch, userId, userToken]);

  const fetchAllMachines = useCallback(async () => {
    try {
      await Fn_FillListData(
        dispatch,
        setAllMachines,
        "gridData",
        `${API_WEB_URLS.MASTER}/0/token/MachineMaster/Id/0`
      );
    } catch (err) {
      console.error("Error fetching machine list for dashboard:", err);
    }
  }, [dispatch]);

  useEffect(() => {
    fetchDashboardData(false);
    fetchAllMachines();
  }, [fetchDashboardData, fetchAllMachines]);

  // Establish SignalR connection for real-time background dashboard updates
  useEffect(() => {
    let connection = null;
    let debounceTimer = null;

    const triggerSilentRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      // Debounce rapid floor scans so office screen doesn't fire redundant API requests
      debounceTimer = setTimeout(() => {
        console.log("⚡ Debounced SignalR trigger executing silent background refresh...");
        fetchDashboardData(true);
      }, 700);
    };

    const startSignalR = async () => {
      try {
        const hubUrl = API_WEB_URLS.BASE.replace("/api/V1/", "/qrScannerHub").replace("/api/v1/", "/qrScannerHub");
        console.log("🔌 Dashboard connecting to SignalR Hub at:", hubUrl);

        connection = new HubConnectionBuilder()
          .withUrl(hubUrl)
          .withAutomaticReconnect()
          .build();

        // 1. Job Card scanned, machine started/stopped/bypassed
        connection.on("ReceiveUpdate", (updatedJobCardId) => {
          console.log("⚡ SignalR 'ReceiveUpdate' received for JobCard:", updatedJobCardId);
          triggerSilentRefresh();
        });

        // 2. Machine Paused broadcast
        connection.on("MachinePaused", (payload) => {
          console.log("⚡ SignalR 'MachinePaused' event received:", payload);
          triggerSilentRefresh();
        });

        // 3. Machine Resumed broadcast
        connection.on("MachineResumed", (payload) => {
          console.log("⚡ SignalR 'MachineResumed' event received:", payload);
          triggerSilentRefresh();
        });

        await connection.start();
        console.log("✅ Dashboard SignalR Connected Successfully with background silent refresh!");
      } catch (err) {
        console.warn("❌ Dashboard SignalR Connection Failed:", err);
      }
    };

    startSignalR();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      if (connection) {
        connection.stop().catch(err => console.warn("Error stopping dashboard SignalR connection:", err));
      }
    };
  }, [fetchDashboardData]);

  // Handle threshold update
  const handleUpdateThreshold = async (e) => {
    e.preventDefault();
    if (parseFloat(thresholdVal) <= 0) {
      alert(tr("Please enter a valid positive value for threshold hours."));
      return;
    }
    setIsUpdatingThreshold(true);
    try {
      const formData = new FormData();
      formData.append("ThresholdHours", thresholdVal);

      const postData = {
        arguList: {
          id: 0,
          formData: formData
        }
      };

      await Fn_AddEditData(
        dispatch,
        () => {},
        postData,
        `MachineDelayDashboard/UpdateThreshold/${userId}/${userToken}`,
        true
      );
      setShowThresholdInput(false);
      fetchDashboardData();
    } catch (err) {
      console.error("Threshold update error:", err);
      alert(err || "Error updating threshold.");
    } finally {
      setIsUpdatingThreshold(false);
    }
  };

  // Handle drilldown click for a Job Card
  const handleViewJobCardFlow = async (jobCardId, jobCardNo) => {
    setSelectedJobCardId(jobCardId);
    setSelectedJobCardNo(jobCardNo);
    setLoadingFlow(true);
    setJobCardFlow([]);
    setShowFlowModal(true);

    try {
      await Fn_FillListData(
        dispatch,
        (res) => {
          const list = Array.isArray(res)
            ? res
            : Array.isArray(res?.dataList)
            ? res.dataList
            : Array.isArray(res?.DataList)
            ? res.DataList
            : Array.isArray(res?.data)
            ? res.data
            : [];
          setJobCardFlow(list);
        },
        "gridData",
        `MachineDelayDashboard/JobCardFlow/${userId}/${userToken}/${jobCardId}`
      );
    } catch (err) {
      console.error("Flow fetch error:", err);
      alert(err.message || "Error loading flow.");
    } finally {
      setLoadingFlow(false);
    }
  };

  const fetchJobCardFlowData = async (jobCardId) => {
    try {
      await Fn_FillListData(
        dispatch,
        (res) => {
          const list = Array.isArray(res)
            ? res
            : Array.isArray(res?.dataList)
            ? res.dataList
            : Array.isArray(res?.DataList)
            ? res.DataList
            : Array.isArray(res?.data)
            ? res.data
            : [];
          setJobCardFlow(list);
        },
        "gridData",
        `MachineDelayDashboard/JobCardFlow/${userId}/${userToken}/${jobCardId}`
      );
    } catch (err) {
      console.error("Flow refresh error:", err);
    }
  };

  // Clear filters helper
  const handleClearFilters = () => {
    setSelectedCategory("ALL");
    setSelectedMachineFilter("");
  };

  // ── Stop machine directly from dashboard ──────────────────────────────────
  const handleStopMachineFromDashboard = async ({ jobCardMasterId, jobCardLineId, machineName, jobCardNo, machineMasterId }) => {
    if (!machineMasterId) {
      alert(`Error: Machine Master ID is empty. Could not determine ID for machine "${machineName || 'this machine'}".`);
      return;
    }
    const confirmMsg = `Are you sure you want to STOP machine "${machineName || 'this machine'}" running on Job Card ${jobCardNo || jobCardLineId}?`;
    if (!window.confirm(confirmMsg)) return;

    setStopMachineLoading((prev) => ({ ...prev, [jobCardLineId]: true }));
    try {
      const user = JSON.parse(localStorage.getItem("authUser") || "{}");
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const nowStr = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

      const vFormData = new FormData();
      vFormData.append("F_JobCardMaster", jobCardMasterId || "");
      vFormData.append("F_MachineMaster", machineMasterId || "");
      vFormData.append("NewDate", nowStr);
      vFormData.append("Type", "2");

      const postData = {
        arguList: {
          id: 0,
          formData: vFormData
        }
      };

      await Fn_AddEditData(
        dispatch,
        () => {},
        postData,
        `UpdateTransferDateByJobCard/0/token`,
        true
      );

      alert(`Machine "${machineName}" stopped successfully!`);
      fetchDashboardData();
      if (jobCardMasterId) {
        fetchJobCardFlowData(jobCardMasterId);
      }
    } catch (err) {
      console.error("Error stopping machine from dashboard:", err);
      alert(err || "Error stopping machine.");
    } finally {
      setStopMachineLoading((prev) => ({ ...prev, [jobCardLineId]: false }));
    }
  };

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ height: "400px" }}>
        <Spinner animation="border" variant="primary" role="status" style={{ width: "3rem", height: "3rem" }} />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="mt-4 border-danger">
        <Card.Body className="text-center">
          <FaExclamationTriangle className="text-danger fs-3 mb-3" />
          <h4 className="text-danger">{tr("Dashboard Error")}</h4>
          <p>{error}</p>
          <Button variant="outline-danger" onClick={fetchDashboardData}>{tr("\n            Retry\n          ")}</Button>
        </Card.Body>
      </Card>
    );
  }

  const runningMachines = data?.runningMachines || [];
  const delayedTransitions = data?.delayedTransitions || [];
  const chartStats = data?.chartStats || [];

  // Helper to determine if a machine from MachineMaster is running
  const isMachineRunning = (mach) => {
    return runningMachines.some((rm) => 
      (rm.MachineName && mach.Name && rm.MachineName.toLowerCase().trim() === mach.Name.toLowerCase().trim()) ||
      (rm.MachineCode && mach.MachineNo && rm.MachineCode.toLowerCase().trim() === String(mach.MachineNo).toLowerCase().trim())
    );
  };

  // Distinct running machines calculation (machines that have at least 1 running job card)
  const uniqueRunningMachineIds = new Set(
    runningMachines.map((m) => m.MachineMasterId || m.machineMasterId).filter(Boolean)
  );
  const uniqueRunningMachinesCount = uniqueRunningMachineIds.size > 0 
    ? uniqueRunningMachineIds.size 
    : allMachines.filter((m) => isMachineRunning(m)).length;

  const totalMachines = data?.machineCounts?.total || allMachines.length || 0;
  
  // Running Machines must be distinct running machines count
  const runningMachinesCount = (data?.machineCounts?.running !== undefined && data?.machineCounts?.running <= uniqueRunningMachinesCount)
    ? data.machineCounts.running
    : uniqueRunningMachinesCount;
    
  // Paused machines count (machines on hold for shift end, duty off, or breaks)
  const pausedMachines = data?.pausedMachines || [];
  const pausedMachinesCount = data?.machineCounts?.paused ?? pausedMachines.length;

  // Idle machines = Total Machines - (Running Machines + Paused Machines)
  const idleMachinesCount = Math.max(0, totalMachines - (runningMachinesCount + pausedMachinesCount));
  
  // Running Job Cards count
  const runningJobCardsCount = data?.machineCounts?.runningJobCards ?? runningMachines.length;

  const counts = {
    total: totalMachines,
    running: runningMachinesCount,
    paused: pausedMachinesCount,
    idle: idleMachinesCount,
    runningJobCards: runningJobCardsCount,
    delayedTransitionsCount: data?.machineCounts?.delayedTransitionsCount || 0
  };

  // Filter lists based on selected states
  const filteredRunning = runningMachines.filter((m) => {
    const matchesCategory = selectedCategory === "ALL" || selectedCategory === "RUNNING";
    const matchesMachineName = !selectedMachineFilter || 
      (m.MachineName && m.MachineName.toLowerCase().includes(selectedMachineFilter.toLowerCase())) || 
      (m.MachineCode && m.MachineCode.toLowerCase().includes(selectedMachineFilter.toLowerCase()));
    return matchesCategory && matchesMachineName;
  });

  const filteredDelayed = delayedTransitions.filter((t) => {
    const matchesCategory = selectedCategory === "ALL" || selectedCategory === "DELAYED";
    const matchesMachineName = !selectedMachineFilter || 
      (t.CurrentMachineName && t.CurrentMachineName.toLowerCase().includes(selectedMachineFilter.toLowerCase())) || 
      (t.CurrentMachineCode && t.CurrentMachineCode.toLowerCase().includes(selectedMachineFilter.toLowerCase())) ||
      (t.NextMachineName && t.NextMachineName.toLowerCase().includes(selectedMachineFilter.toLowerCase())) || 
      (t.NextMachineCode && t.NextMachineCode.toLowerCase().includes(selectedMachineFilter.toLowerCase()));
    return matchesCategory && matchesMachineName;
  });

  // Modal filtered lists based on chart clicks / KPI clicks (using strict exact matching to avoid matching similar machines)
  const modalRunning = runningMachines.filter((m) => {
    if (!filterMachineName) return true;
    return (m.MachineName && m.MachineName.toLowerCase().trim() === filterMachineName.toLowerCase().trim()) ||
           (m.MachineCode && m.MachineCode.toLowerCase().trim() === filterMachineName.toLowerCase().trim());
  });

  const modalRunningMachines = allMachines.filter((m) => {
    const isRunning = isMachineRunning(m);
    if (!isRunning) return false;
    if (!filterMachineName) return true;
    return (m.Name && m.Name.toLowerCase().trim() === filterMachineName.toLowerCase().trim()) ||
           (m.MachineNo && String(m.MachineNo).toLowerCase().trim() === filterMachineName.toLowerCase().trim());
  });

  const modalDelayed = delayedTransitions.filter((t) => {
    if (!filterMachineName) return true;
    return (t.CurrentMachineName && t.CurrentMachineName.toLowerCase().trim() === filterMachineName.toLowerCase().trim()) ||
           (t.NextMachineName && t.NextMachineName.toLowerCase().trim() === filterMachineName.toLowerCase().trim());
  });

  const modalTotal = allMachines.filter((m) => {
    if (!filterMachineName) return true;
    return (m.Name && m.Name.toLowerCase().trim() === filterMachineName.toLowerCase().trim()) ||
           (m.MachineNo && String(m.MachineNo).toLowerCase().trim() === filterMachineName.toLowerCase().trim());
  });

  const modalIdle = allMachines.filter((m) => {
    const isRunning = isMachineRunning(m);
    if (isRunning) return false;
    if (!filterMachineName) return true;
    return (m.Name && m.Name.toLowerCase().trim() === filterMachineName.toLowerCase().trim()) ||
           (m.MachineNo && String(m.MachineNo).toLowerCase().trim() === filterMachineName.toLowerCase().trim());
  });

  const filteredLogs = (data?.machineLogs || []).filter((log) => {
    if (!logSearchQuery) return true;
    const q = logSearchQuery.toLowerCase().trim();
    return (log.MachineName && log.MachineName.toLowerCase().includes(q)) ||
           (log.MachineCode && log.MachineCode.toLowerCase().includes(q)) ||
           (log.RunningJobCardNo && log.RunningJobCardNo.toLowerCase().includes(q)) ||
           (log.LastJobCardNo && log.LastJobCardNo.toLowerCase().includes(q)) ||
           (log.RunningOperatorName && log.RunningOperatorName.toLowerCase().includes(q)) ||
           (log.LastOperatorName && log.LastOperatorName.toLowerCase().includes(q));
  });

  // Doughnut Chart: Running vs Idle
  const donutData = {
    labels: ["Running Machines", "Idle Machines"],
    datasets: [
      {
        data: [counts.running, counts.idle],
        backgroundColor: ["#2dce89", "#f5365c"],
        hoverBackgroundColor: ["#2dce89cc", "#f5365ccc"],
        borderWidth: 1,
      },
    ],
  };

  const donutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "bottom",
        labels: { font: { family: "Poppins", size: 12 } },
      },
    },
    onClick: (evt, elements) => {
      if (elements.length > 0) {
        const idx = elements[0].index;
        if (idx === 0) {
          setChartDetailsType("RUNNING_MACHINES");
          setChartDetailsTitle("Currently Running Machines Details");
          setFilterMachineName("");
          setShowChartDetailsModal(true);
        } else {
          setChartDetailsType("IDLE");
          setChartDetailsTitle("Idle Machines Details");
          setFilterMachineName("");
          setShowChartDetailsModal(true);
        }
      }
    },
  };

  // Bar Chart: Delay Counts per Machine
  const barData = {
    labels: chartStats.map((item) => item.MachineName),
    datasets: [
      {
        label: "Delayed Transitions",
        data: chartStats.map((item) => item.DelayCount),
        backgroundColor: "#5e72e4",
        hoverBackgroundColor: "#5e72e4cc",
        borderRadius: 4,
      },
    ],
  };

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          afterBody: (context) => {
            const index = context[0].dataIndex;
            const avgDelay = chartStats[index]?.AverageDelayHours || 0;
            return `Avg Idle Time: ${formatDelayText(avgDelay)}`;
          },
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { stepSize: 1 },
      },
    },
    onClick: (evt, elements) => {
      if (elements.length > 0) {
        const idx = elements[0].index;
        const machineName = chartStats[idx].MachineName;
        setChartDetailsType("DELAYED");
        setChartDetailsTitle(`Delayed Transitions - ${machineName}`);
        setFilterMachineName(machineName);
        setShowChartDetailsModal(true);
      }
    },
  };

  // Group logs by ParentContainerNo to construct visual trees


  return (
    <div className="container-fluid py-4">

      {/* Real-time Status Header */}
      <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <div>
          <h4 className="mb-0 fw-bold text-dark">{tr("Production Operations Dashboard")}</h4>
          <span className="text-muted small">{tr("Real-time floor monitoring & machine lifecycle")}</span>
        </div>
        <div className="d-flex align-items-center gap-2">
          {isLiveSyncing ? (
            <span className="badge bg-light text-primary border border-primary px-3 py-2 d-flex align-items-center gap-2 shadow-sm">
              <span className="spinner-grow spinner-grow-sm text-primary" role="status" style={{ width: '0.65rem', height: '0.65rem' }}></span>
              <strong>{tr("Syncing Floor Updates...")}</strong>
            </span>
          ) : (
            <span className="badge bg-light text-success border border-success px-3 py-2 d-flex align-items-center gap-2 shadow-sm">
              <span className="rounded-circle bg-success" style={{ width: '8px', height: '8px', display: 'inline-block' }}></span>
              <span>{tr("Live Synced (SignalR)")}</span>
              {lastSyncTime && (
                <span className="text-muted fw-normal ms-1" style={{ fontSize: '0.75rem' }}>
                  • {lastSyncTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              )}
            </span>
          )}
          <Button
            variant="outline-primary"
            size="sm"
            className="shadow-sm"
            onClick={() => fetchDashboardData(false)}
            title={tr("Manual Full Refresh")}
          >
            <FaSync className="me-1" />{tr(" Refresh\n          ")}</Button>
        </div>
      </div>

      {/* KPI Cards */}
      <Row className="mb-4 g-3">
        <Col xl sm={6} className="mb-3 mb-xl-0">
          <Card 
            className={`border-left-primary h-100 ${chartDetailsType === "TOTAL" && showChartDetailsModal ? "border-primary" : ""}`}
            style={{ cursor: "pointer", transition: "0.2s" }}
            onClick={() => {
              setChartDetailsType("TOTAL");
              setChartDetailsTitle("Total Machines Details");
              setFilterMachineName("");
              setShowChartDetailsModal(true);
            }}
          >
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <span className="text-xs font-weight-bold text-uppercase text-primary d-block mb-1">{tr("Total Machines")}</span>
                <h3 className="mb-0 font-weight-bold">{counts.total}</h3>
              </div>
              <div className="icon-shape bg-primary-light p-3 rounded-circle">
                <FaDesktop className="text-primary fs-4" />
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl sm={6} className="mb-3 mb-xl-0">
          <Card 
            className={`border-left-success h-100 ${chartDetailsType === "RUNNING_MACHINES" && showChartDetailsModal ? "border-success" : ""}`}
            style={{ cursor: "pointer", transition: "0.2s" }}
            onClick={() => {
              setChartDetailsType("RUNNING_MACHINES");
              setChartDetailsTitle("Currently Running Machines Details");
              setFilterMachineName("");
              setShowChartDetailsModal(true);
            }}
          >
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <span className="text-xs font-weight-bold text-uppercase text-success d-block mb-1">{tr("Running Machines")}</span>
                <h3 className="mb-0 font-weight-bold">{counts.running}</h3>
              </div>
              <div className="icon-shape bg-success-light p-3 rounded-circle">
                <FaCogs className="text-success fs-4" />
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl sm={6} className="mb-3 mb-xl-0">
          <Card 
            className={`border-left-danger h-100 ${chartDetailsType === "IDLE" && showChartDetailsModal ? "border-danger" : ""}`}
            style={{ cursor: "pointer", transition: "0.2s" }}
            onClick={() => {
              setChartDetailsType("IDLE");
              setChartDetailsTitle("Idle Machines Details");
              setFilterMachineName("");
              setShowChartDetailsModal(true);
            }}
          >
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <span className="text-xs font-weight-bold text-uppercase text-danger d-block mb-1">{tr("Idle Machines")}</span>
                <h3 className="mb-0 font-weight-bold">{counts.idle}</h3>
              </div>
              <div className="icon-shape bg-danger-light p-3 rounded-circle">
                <FaPauseCircle className="text-danger fs-4" />
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl sm={6} className="mb-3 mb-xl-0">
          <Card 
            className={`border-left-info h-100 ${chartDetailsType === "RUNNING_JOBCARDS" && showChartDetailsModal ? "border-info" : ""}`}
            style={{ cursor: "pointer", transition: "0.2s" }}
            onClick={() => {
              setChartDetailsType("RUNNING_JOBCARDS");
              setChartDetailsTitle("Currently Running Job Cards Details");
              setFilterMachineName("");
              setShowChartDetailsModal(true);
            }}
          >
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <span className="text-xs font-weight-bold text-uppercase text-info d-block mb-1">{tr("Running Job Cards")}</span>
                <h3 className="mb-0 font-weight-bold">{counts.runningJobCards}</h3>
              </div>
              <div className="icon-shape bg-info-light p-3 rounded-circle">
                <FaRoute className="text-info fs-4" />
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl sm={6}>
          <Card 
            className={`border-left-warning h-100 ${chartDetailsType === "DELAYED" && showChartDetailsModal ? "border-warning" : ""}`}
            style={{ cursor: "pointer", transition: "0.2s" }}
            onClick={() => {
              setChartDetailsType("DELAYED");
              setChartDetailsTitle("Delayed Transitions Details");
              setFilterMachineName("");
              setShowChartDetailsModal(true);
            }}
          >
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <span className="text-xs font-weight-bold text-uppercase text-warning d-block mb-1">{tr("Delayed Transitions")}</span>
                <h3 className="mb-0 font-weight-bold">{counts.delayedTransitionsCount}</h3>
              </div>
              <div className="icon-shape bg-warning-light p-3 rounded-circle">
                <FaExclamationTriangle className="text-warning fs-4" />
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Section 1: Machine Performance & Delays */}
      {/* Chart Section */}
      <Row className="mb-4">
        <Col lg={4} className="mb-4 mb-lg-0">
          <Card className="h-100 shadow-sm">
            <Card.Header className="bg-white border-0 py-3">
              <h5 className="mb-0 text-dark font-w500">{tr("Machine Status Ratio")}</h5>
              <small className="text-muted">{tr("Click segment to filter table lists")}</small>
            </Card.Header>
            <Card.Body className="d-flex align-items-center justify-content-center" style={{ minHeight: "260px" }}>
              <div style={{ height: "230px", width: "100%" }}>
                <Doughnut data={donutData} options={donutOptions} />
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={8}>
          <Card className="h-100 shadow-sm">
            <Card.Header className="bg-white border-0 py-3 d-flex justify-content-between align-items-center">
              <div>
                <h5 className="mb-0 text-dark font-w500">{tr("Delays by Completion Machine")}</h5>
                <small className="text-muted">{tr("Click bars to filter by completion machine")}</small>
              </div>
            </Card.Header>
            <Card.Body className="d-flex align-items-center justify-content-center" style={{ minHeight: "260px" }}>
              {chartStats.length > 0 ? (
                <div style={{ height: "230px", width: "100%" }}>
                  <Bar data={barData} options={barOptions} />
                </div>
              ) : (
                <div className="text-center text-muted">
                  <FaChartBar className="fs-2 mb-2 d-block" />{tr("\n                  No delayed transitions reported to generate chart.\n                ")}</div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Live Machine Status & Process Logs Table */}
      <Row className="mb-4">
        <Col lg={12}>
          <Card className="shadow-sm border-0">
            <Card.Header className="bg-white py-3 border-bottom d-flex justify-content-between align-items-center flex-wrap">
              <h5 className="mb-2 mb-md-0 text-dark fw-bold">{tr("Live Machine Status & Process Logs")}</h5>
              <div className="d-flex align-items-center" style={{ minWidth: "280px" }}>
                <Form.Control
                  type="text"
                  placeholder={tr("Search by Machine, Job Card, Operator...")}
                  size="sm"
                  value={logSearchQuery}
                  onChange={(e) => setLogSearchQuery(e.target.value)}
                  className="bg-light border-0 shadow-none"
                />
              </div>
            </Card.Header>
            <Card.Body className="p-0">
              <div className="table-responsive">
                <Table className="align-items-center table-flush mb-0" hover>
                  <thead className="thead-light">
                    <tr>
                      <th>{tr("Machine")}</th>
                      <th>{tr("Status")}</th>
                      <th>{tr("Job Card No")}</th>
                      <th>{tr("Shipment No")}</th>
                      <th>{tr("Timestamp Info")}</th>
                      <th>{tr("Operator")}</th>
                      <th>{tr("Duration")}</th>
                      <th className="text-center">{tr("Action")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.length > 0 ? (
                      filteredLogs.map((log) => {
                        const isRunning = !!log.RunningJobCardLineId;
                        const isDelayed = !isRunning && (log.IdleHours >= thresholdVal);
                        
                        let statusBg = "secondary";
                        let statusText = "IDLE";
                        let durationHours = log.IdleHours || 0;
                        let timestampText = log.LastEndTime ? `Finished: ${formatDateTime(log.LastEndTime)}` : "No activity recorded";
                        let operator = log.LastOperatorName || "N/A";
                        let activeJobCardNo = log.LastJobCardNo || "";
                        let activeJobCardMasterId = log.LastJobCardMasterId || 0;
                        let activeShipmentNo = log.LastShipmentNo || "N/A";

                        if (isRunning) {
                          statusBg = "success";
                          statusText = "RUNNING";
                          durationHours = log.RunningHours || 0;
                          timestampText = `Started: ${formatDateTime(log.RunningStartTime)}`;
                          operator = log.RunningOperatorName || "N/A";
                          activeJobCardNo = log.RunningJobCardNo || "";
                          activeJobCardMasterId = log.RunningJobCardMasterId || 0;
                          activeShipmentNo = log.RunningShipmentNo || "N/A";
                        } else if (isDelayed) {
                          statusBg = "danger";
                          statusText = "DELAYED IDLE";
                        }

                        return (
                          <tr key={log.MachineId} className={isRunning && log.RunningHours * 60 >= thresholdVal * 60 ? "table-warning-light" : ""}>
                            <td>
                              <span className="fw-bold">{log.MachineName}</span>
                              <div className="text-xs text-muted">{log.MachineCode}</div>
                            </td>
                            <td>
                              <Badge bg={statusBg} className="p-2 fs-11 text-uppercase">
                                {statusText}
                              </Badge>
                            </td>
                            <td>
                              {activeJobCardNo ? (
                                <Badge 
                                  bg="light" 
                                  text="primary" 
                                  className="fs-12 p-2 border" 
                                  style={{ cursor: "pointer" }} 
                                  onClick={() => handleViewJobCardFlow(activeJobCardMasterId, activeJobCardNo)}
                                >
                                  {activeJobCardNo}
                                </Badge>
                              ) : (
                                <span className="text-muted">N/A</span>
                              )}
                            </td>
                            <td>{activeShipmentNo}</td>
                            <td className="text-xs">{timestampText}</td>
                            <td>{operator}</td>
                            <td>
                              <Badge bg={isRunning ? "success" : (isDelayed ? "danger" : "secondary")} className="p-2 fs-11">
                                {formatDelayText(durationHours)}
                              </Badge>
                              {!isRunning && isDelayed && (
                                <span className="text-danger ms-2 fw-bold text-xs d-block mt-1">
                                  <FaExclamationTriangle className="me-1" />{tr("DELAY ALERT\n                                ")}</span>
                              )}
                            </td>
                            <td className="text-center">
                              {activeJobCardMasterId ? (
                                <Button 
                                  variant="info" 
                                  className="btn-xs" 
                                  onClick={() => handleViewJobCardFlow(activeJobCardMasterId, activeJobCardNo)}
                                >
                                  <FaEye className="me-1" />{tr(" View Flow\n                                ")}</Button>
                              ) : (
                                <span className="text-muted">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan="8" className="text-center text-muted py-4">{tr("No matching machine process logs found.")}</td>
                      </tr>
                    )}
                  </tbody>
                </Table>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Drill-down Flow Modal */}
      <Modal show={showFlowModal} onHide={() => setShowFlowModal(false)} size="lg" centered>
        <Modal.Header closeButton className="bg-primary text-white">
          <Modal.Title className="text-white fw-bold">
            <FaRoute className="me-2 text-white" />{tr("\n            Job Card Process Flow: ")}{selectedJobCardNo}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-4" style={{ minHeight: "250px" }}>
          {loadingFlow ? (
            <div className="d-flex justify-content-center align-items-center py-5">
              <Spinner animation="border" variant="primary" />
            </div>
          ) : (Array.isArray(jobCardFlow) ? jobCardFlow : (jobCardFlow?.dataList || jobCardFlow?.DataList || [])).length > 0 ? (
            (() => {
              const flowList = Array.isArray(jobCardFlow) ? jobCardFlow : (jobCardFlow?.dataList || jobCardFlow?.DataList || []);
              return (
                <div className="timeline-container px-2">
                  <div className="table-responsive">
                    <Table bordered hover>
                      <thead className="table-light">
                        <tr>
                          <th style={{ width: "60px" }} className="text-center">{tr("Seq #")}</th>
                          <th>{tr("Machine Name & Code")}</th>
                          <th>{tr("Status")}</th>
                          <th>{tr("Timestamps")}</th>
                          <th>{tr("Operator")}</th>
                          <th className="text-center" style={{ width: "100px" }}>{tr("Action")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {flowList.map((step, idx) => {
                          const hasStarted = !!step.StartTime;
                      const hasEnded = !!step.EndTime;
                      const isBypassed = !!(step.IsBypassed === 1 || step.IsBypassed === true || (step.UserName && String(step.UserName).includes("BYPASS")));
                      const isPaused = !!(step.IsPaused === 1 || step.IsPaused === true || step.IsPaused === "1");
                      
                      let badgeBg = "secondary";
                      let statusText = "NOT STARTED";
                      if (isBypassed) {
                        badgeBg = "info";
                        statusText = "BYPASSED (REJECTION)";
                      } else if (isPaused) {
                        badgeBg = "warning";
                        statusText = "PAUSED (SHIFT OFF)";
                      } else if (hasStarted && !hasEnded) {
                        badgeBg = "primary";
                        statusText = "IN PROGRESS";
                      } else if (hasStarted && hasEnded) {
                        badgeBg = "success";
                        statusText = "COMPLETED";
                      }

                      // Calculate transit delay from previous step (suppressed if bypassed)
                      let transitDelayHtml = null;
                      if (idx > 0) {
                        const prevStep = flowList[idx - 1];
                        const prevBypassed = !!(prevStep.IsBypassed === 1 || prevStep.IsBypassed === true || (prevStep.UserName && String(prevStep.UserName).includes("BYPASS")));
                        if (prevStep.EndTime && !prevBypassed && !isBypassed) {
                          const currentEnd = new Date(prevStep.EndTime.replace(" ", "T"));
                          const nextStart = step.StartTime ? new Date(step.StartTime.replace(" ", "T")) : new Date();
                          const diffHours = (nextStart.getTime() - currentEnd.getTime()) / (1000 * 3600);
                          
                          if (diffHours >= parseFloat(thresholdVal)) {
                            transitDelayHtml = (
                              <tr key={`delay-${idx}`} className="table-danger">
                                <td colSpan="6" className="text-center py-1 text-danger font-w500 text-xs">
                                  <FaExclamationTriangle className="me-1" />{tr("\n                                  TRANSIT IDLE DELAY: ")}{formatDelayText(diffHours)}
                                </td>
                              </tr>
                            );
                          } else {
                            transitDelayHtml = (
                              <tr key={`delay-${idx}`} className="table-light text-muted">
                                <td colSpan="6" className="text-center py-1 text-xs">{tr("\n                                  Transit Time: ")}{formatDelayText(diffHours)}
                                </td>
                              </tr>
                            );
                          }
                        }
                      }

                      return (
                        <React.Fragment key={step.JobCardLineId}>
                          {transitDelayHtml}
                          <tr className={statusText === "IN PROGRESS" ? "table-warning-light" : ""}>
                            <td className="text-center fw-bold">{step.Series}</td>
                            <td>
                              <span className="fw-bold">{step.MachineName}</span>
                              <div className="text-xs text-muted">{step.MachineCode}</div>
                            </td>
                            <td>
                              <Badge bg={badgeBg} className="p-2 fs-11 text-uppercase">
                                {statusText}
                              </Badge>
                            </td>
                            <td>
                              <div className="text-xs">
                                {isBypassed ? (
                                  <div>
                                    <div className="text-info fw-bold">
                                      <i className="fas fa-forward me-1"></i>{tr(" Bypassed (Rejection Wood)\n                                    ")}</div>
                                    {step.BypassReason && (
                                      <div className="text-muted mt-1">
                                        <em>{tr("Reason: ")}{step.BypassReason}</em>
                                      </div>
                                    )}
                                  </div>
                                ) : isPaused ? (
                                  <div>
                                    <div className="text-warning fw-bold">
                                      <i className="fas fa-pause-circle me-1"></i>{tr(" Paused for Shift Off / Break\n                                    ")}</div>
                                    {step.CurrentPauseReason && (
                                      <div className="text-muted mt-1">
                                        <em>{tr("Reason: ")}{step.CurrentPauseReason}</em>
                                      </div>
                                    )}
                                    {step.CurrentPauseStartTime && (
                                      <div className="text-muted mt-1">
                                        <strong>{tr("Paused At:")}</strong> {formatDateTime(step.CurrentPauseStartTime)}
                                      </div>
                                    )}
                                    {Number(step.TotalPauseTime) > 0 && (
                                      <div className="text-muted">
                                        <strong>{tr("Prior Pause:")}</strong> {Math.floor(Number(step.TotalPauseTime) / 60)}h {Math.round(Number(step.TotalPauseTime) % 60)}m
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <>
                                    {step.StartTime ? (
                                      <div>
                                        <strong className="text-success">{tr("Start:")}</strong> {formatDateTime(step.StartTime)}
                                      </div>
                                    ) : (
                                      <div className="text-muted">{tr("Not Started Yet")}</div>
                                    )}
                                    {step.EndTime && (
                                      <div className="mt-1">
                                        <strong className="text-danger">{tr("End:")}</strong> {formatDateTime(step.EndTime)}
                                      </div>
                                    )}
                                    {Number(step.TotalPauseTime) > 0 && (
                                      <div className="text-muted mt-1">
                                        <strong>{tr("Pause Time:")}</strong> {Math.floor(Number(step.TotalPauseTime) / 60)}h {Math.round(Number(step.TotalPauseTime) % 60)}m
                                      </div>
                                    )}
                                    {Number(step.TotalTimeTaken) > 0 && (
                                      <div className="text-success mt-1">
                                        <strong>{tr("Net Runtime:")}</strong> {Math.floor(Number(step.TotalTimeTaken) / 60)}h {Math.round(Number(step.TotalTimeTaken) % 60)}m
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                            <td>{step.OperatorName || <span className="text-muted">N/A</span>}</td>
                            <td className="text-center">
                              {isAdmin && statusText === "IN PROGRESS" ? (
                                <Button
                                  variant="danger"
                                  size="sm"
                                  disabled={!!stopMachineLoading[step.JobCardLineId]}
                                  onClick={() => handleStopMachineFromDashboard({
                                    jobCardMasterId: selectedJobCardId,
                                    jobCardLineId: step.JobCardLineId || step.jobCardLineId,
                                    machineName: step.MachineName || step.machineName,
                                    jobCardNo: selectedJobCardNo,
                                    machineMasterId: step.MachineId || step.machineId || (() => {
                                      const matchedMachine = allMachines.find(am => 
                                        (am.Name && step.MachineName && am.Name.toLowerCase().trim() === step.MachineName.toLowerCase().trim()) ||
                                        (am.Code && step.MachineCode && am.Code.toLowerCase().trim() === step.MachineCode.toLowerCase().trim()) ||
                                        (am.MachineNo && step.MachineCode && String(am.MachineNo).toLowerCase().trim() === String(step.MachineCode).toLowerCase().trim())
                                      );
                                      return matchedMachine ? (matchedMachine.Id || matchedMachine.id || matchedMachine.ID || "") : "";
                                    })(),
                                  })}
                                  title={`Stop ${step.MachineName}`}
                                  style={{ whiteSpace: "nowrap" }}
                                >
                                  {stopMachineLoading[step.JobCardLineId] ? (
                                    <span className="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>
                                  ) : (
                                    <FaStop className="me-1" />
                                  )}{tr("\n                                  Stop\n                                ")}</Button>
                              ) : (
                                <span className="text-muted fs-12">—</span>
                              )}
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </Table>
              </div>
            </div>
              );
            })()
          ) : (
            <p className="text-center text-muted py-5">{tr("No process steps found for this Job Card.")}</p>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowFlowModal(false)}>{tr("\n            Close\n          ")}</Button>
        </Modal.Footer>
      </Modal>

      {/* Chart Click Details Modal */}
      <Modal show={showChartDetailsModal} onHide={() => setShowChartDetailsModal(false)} size="lg" centered>
        <Modal.Header closeButton className="bg-primary text-white">
          <Modal.Title className="text-white fw-bold">
            <FaChartBar className="me-2 text-white" />
            {chartDetailsTitle}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-0" style={{ minHeight: "200px" }}>
          {chartDetailsType === "RUNNING_MACHINES" && (
            <div className="table-responsive">
              <Table className="align-items-center table-flush mb-0" hover>
                <thead className="thead-light">
                  <tr>
                    <th>{tr("Machine Name")}</th>
                    <th>{tr("Machine No")}</th>
                    <th>{tr("Active Job Cards")}</th>
                    <th>{tr("Status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {modalRunningMachines.length > 0 ? (
                    modalRunningMachines.map((m) => {
                      const activeJobCards = runningMachines.filter((rm) =>
                        (rm.MachineName && m.Name && rm.MachineName.toLowerCase().trim() === m.Name.toLowerCase().trim()) ||
                        (rm.MachineCode && m.MachineNo && rm.MachineCode.toLowerCase().trim() === String(m.MachineNo).toLowerCase().trim())
                      );
                      return (
                        <tr key={m.Id}>
                          <td><span className="fw-bold">{m.Name}</span></td>
                          <td>{m.MachineNo}</td>
                          <td>
                            <Badge bg="primary" className="p-2 fs-11 me-2">
                              {activeJobCards.length}{tr(" Job Card")}{activeJobCards.length > 1 ? "s" : ""}
                            </Badge>
                            {activeJobCards.map(jc => (
                              <Badge 
                                key={jc.JobCardLineId}
                                bg="light" 
                                text="primary" 
                                className="fs-12 p-2 me-1 border" 
                                style={{ cursor: "pointer" }} 
                                onClick={() => { setShowChartDetailsModal(false); handleViewJobCardFlow(jc.JobCardMasterId, jc.JobCardNo); }}
                              >
                                {jc.JobCardNo}
                              </Badge>
                            ))}
                          </td>
                          <td>
                            <Badge bg="success" className="p-2 fs-11">{tr("RUNNING")}</Badge>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="4" className="text-center text-muted py-4">{tr("No running machines found.")}</td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </div>
          )}

          {(chartDetailsType === "RUNNING" || chartDetailsType === "RUNNING_JOBCARDS") && (
            <div className="table-responsive">
              <Table className="align-items-center table-flush mb-0" hover>
                <thead className="thead-light">
                  <tr>
                    <th>{tr("Machine")}</th>
                    <th>{tr("Shipment No")}</th>
                    <th>{tr("Job Card No")}</th>
                    <th>{tr("Started At")}</th>
                    <th>{tr("Running For")}</th>
                    <th className="text-center">{tr("Action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {modalRunning.length > 0 ? (
                    modalRunning.map((m) => (
                      <tr key={m.JobCardLineId} className={m.IsDelayedRun ? "table-danger text-danger font-weight-bold" : ""}>
                        <td>
                          <span className="fw-bold">{m.MachineName}</span>
                          <div className="text-xs text-muted">{m.MachineCode}</div>
                        </td>
                        <td>{m.ShipmentNo || "N/A"}</td>
                        <td>
                          <Badge bg="light" text="primary" className="fs-12 p-2" style={{ cursor: "pointer" }} onClick={() => { setShowChartDetailsModal(false); handleViewJobCardFlow(m.JobCardMasterId, m.JobCardNo); }}>
                            {m.JobCardNo}
                          </Badge>
                        </td>
                        <td>{formatDateTime(m.StartTime)}</td>
                        <td>{formatDelayText(m.RunningMinutes / 60.0)}</td>
                        <td className="text-center">
                          <Button variant="info" className="btn-xs" onClick={() => { setShowChartDetailsModal(false); handleViewJobCardFlow(m.JobCardMasterId, m.JobCardNo); }}>
                            <FaEye className="me-1" />{tr(" View Flow\n                          ")}</Button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" className="text-center text-muted py-4">{tr("No running machines found.")}</td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </div>
          )}

          {chartDetailsType === "DELAYED" && (
            <div className="table-responsive">
              <Table className="align-items-center table-flush mb-0" hover>
                <thead className="thead-light">
                  <tr>
                    <th>{tr("Shipment No")}</th>
                    <th>{tr("Job Card")}</th>
                    <th>{tr("From Machine")}</th>
                    <th>{tr("Finished")}</th>
                    <th>{tr("To Machine")}</th>
                    <th>{tr("Idle Time")}</th>
                    <th className="text-center">{tr("Action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {modalDelayed.length > 0 ? (
                    modalDelayed.map((t, idx) => (
                      <tr key={idx}>
                        <td>{t.ShipmentNo || "N/A"}</td>
                        <td>
                          <Badge bg="light" text="primary" className="fs-12 p-2" style={{ cursor: "pointer" }} onClick={() => { setShowChartDetailsModal(false); handleViewJobCardFlow(t.JobCardMasterId, t.JobCardNo); }}>
                            {t.JobCardNo}
                          </Badge>
                        </td>
                        <td>
                          <span className="fw-bold">{t.CurrentMachineName}</span>
                          <div className="text-xs text-muted">{t.CurrentMachineCode}</div>
                        </td>
                        <td>{formatDateTime(t.CurrentEndTime)}</td>
                        <td>{t.NextMachineName || "None (Last step)"}</td>
                        <td>
                          <Badge bg="danger" className="p-2 fs-11">
                            {formatDelayText(t.DelayHours)}
                          </Badge>
                        </td>
                        <td className="text-center">
                          <Button variant="info" className="btn-xs" onClick={() => { setShowChartDetailsModal(false); handleViewJobCardFlow(t.JobCardMasterId, t.JobCardNo); }}>
                            <FaEye className="me-1" />{tr(" View Flow\n                          ")}</Button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="7" className="text-center text-muted py-4">{tr("No delayed transitions found.")}</td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </div>
          )}

          {chartDetailsType === "TOTAL" && (
            <div className="table-responsive">
              <Table className="align-items-center table-flush mb-0" hover>
                <thead className="thead-light">
                  <tr>
                    <th>{tr("Machine Name")}</th>
                    <th>{tr("Machine No")}</th>
                    <th>{tr("Status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {modalTotal.length > 0 ? (
                    modalTotal.map((m) => {
                      const isRunning = isMachineRunning(m);
                      return (
                        <tr key={m.Id}>
                          <td><span className="fw-bold">{m.Name}</span></td>
                          <td>{m.MachineNo}</td>
                          <td>
                            <Badge bg={isRunning ? "success" : "danger"} className="p-2 fs-11">
                              {isRunning ? tr("RUNNING") : tr("IDLE")}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="3" className="text-center text-muted py-4">{tr("No machines found.")}</td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </div>
          )}

          {chartDetailsType === "IDLE" && (
            <div className="table-responsive">
              <Table className="align-items-center table-flush mb-0" hover>
                <thead className="thead-light">
                  <tr>
                    <th>{tr("Machine Name")}</th>
                    <th>{tr("Machine No")}</th>
                    <th>{tr("Status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {modalIdle.length > 0 ? (
                    modalIdle.map((m) => (
                      <tr key={m.Id}>
                        <td><span className="fw-bold">{m.Name}</span></td>
                        <td>{m.MachineNo}</td>
                        <td>
                          <Badge bg="danger" className="p-2 fs-11">{tr("IDLE")}</Badge>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="3" className="text-center text-muted py-4">{tr("No idle machines found.")}</td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowChartDetailsModal(false)}>{tr("\n            Close\n          ")}</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default Home;