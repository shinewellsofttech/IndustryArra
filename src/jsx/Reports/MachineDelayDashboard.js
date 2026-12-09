import React, { useState, useEffect, useCallback } from "react";
import { Row, Col, Button, Table, Card, Badge, Form, Spinner, Modal, Tabs, Tab } from "react-bootstrap";
import { Doughnut, Bar } from "react-chartjs-2";
import { API_WEB_URLS } from "../../constants/constAPI";
import { HubConnectionBuilder } from "@microsoft/signalr";
import { Fn_AddEditData, Fn_FillListData } from "../../store/Functions";
import { useDispatch } from "react-redux";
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
  FaStopCircle
} from "react-icons/fa";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";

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

const MachineDelayDashboard = () => {
  useTranslation();
  const dispatch = useDispatch();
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

  // Stop machine state
  const [stoppingMachineId, setStoppingMachineId] = useState(null); // JobCardLineId of machine being stopped

  // Retrieve user session data
  const userData = JSON.parse(localStorage.getItem("authUser")) || {};
  const userId = userData.id || userData.UserId || 0;
  // JWT sent via Authorization header by ApiHelper - use literal 'token' in path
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
        `MachineDelayDashboard/${userId}/token`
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
  }, [dispatch, userId]);

  useEffect(() => {
    fetchDashboardData(false);
  }, [fetchDashboardData]);

  // Establish SignalR connection for real-time background dashboard updates
  useEffect(() => {
    let connection = null;
    let debounceTimer = null;

    const triggerSilentRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      // Debounce rapid floor scans so office screen doesn't fire redundant API requests
      debounceTimer = setTimeout(() => {
        console.log("⚡ Debounced SignalR trigger executing silent background refresh in MachineDelayDashboard...");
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

        // 1. Floor scan or machine update
        connection.on("ReceiveUpdate", (updatedJobCardId) => {
          console.log("⚡ SignalR 'ReceiveUpdate' received in MachineDelayDashboard for JobCard:", updatedJobCardId);
          triggerSilentRefresh();
        });

        // 2. Machine Paused
        connection.on("MachinePaused", (payload) => {
          console.log("⚡ SignalR 'MachinePaused' received in MachineDelayDashboard:", payload);
          triggerSilentRefresh();
        });

        // 3. Machine Resumed
        connection.on("MachineResumed", (payload) => {
          console.log("⚡ SignalR 'MachineResumed' received in MachineDelayDashboard:", payload);
          triggerSilentRefresh();
        });

        await connection.start();
        console.log("✅ MachineDelayDashboard SignalR Connected Successfully with background silent refresh!");
      } catch (err) {
        console.warn("❌ MachineDelayDashboard SignalR Connection Failed:", err);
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
        `MachineDelayDashboard/UpdateThreshold/${userId}/token`,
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
        `MachineDelayDashboard/JobCardFlow/${userId}/token/${jobCardId}`
      );
    } catch (err) {
      console.error("Flow fetch error:", err);
      alert(err.message || "Error loading flow.");
    } finally {
      setLoadingFlow(false);
    }
  };

  // Helper to format date to SQL server format YYYY-MM-DDTHH:mm:ss (same as QRScanner)
  const getFormattedDateTime = () => {
    const date = new Date();
    const pad = (num) => String(num).padStart(2, "0");
    const yyyy = date.getFullYear();
    const mm = pad(date.getMonth() + 1);
    const dd = pad(date.getDate());
    const hh = pad(date.getHours());
    const min = pad(date.getMinutes());
    const ss = pad(date.getSeconds());
    return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}`;
  };

  // Handle stop machine — mirrors QRScanner's handleStopMachine exactly
  const handleStopMachine = async (m) => {
    if (!m || stoppingMachineId) return;

    console.log("--- Dashboard handleStopMachine: Received Machine Object ---", m);

    // Robust case-insensitive key finders
    const findMachineMasterId = (obj) => {
      if (!obj) return "";
      const commonKeys = ["MachineMasterId", "machineMasterId", "F_MachineMaster", "f_MachineMaster", "MachineId", "machineId", "F_MachineMasterId", "f_MachineMasterId"];
      for (const key of commonKeys) {
        if (obj[key] !== undefined && obj[key] !== null) return obj[key];
      }
      const keys = Object.keys(obj);
      const machMasterKey = keys.find(k => k.toLowerCase().includes("mach") && k.toLowerCase().includes("mast"));
      if (machMasterKey && obj[machMasterKey] !== undefined) return obj[machMasterKey];
      const machIdKey = keys.find(k => k.toLowerCase().includes("mach") && k.toLowerCase().includes("id"));
      if (machIdKey && obj[machIdKey] !== undefined) return obj[machIdKey];
      return "";
    };

    const findJobCardMasterId = (obj) => {
      if (!obj) return "";
      const commonKeys = ["JobCardMasterId", "jobCardMasterId", "F_JobCardMaster", "f_JobCardMaster", "JobCardId", "jobCardId", "F_JobCardMasterId", "f_JobCardMasterId"];
      for (const key of commonKeys) {
        if (obj[key] !== undefined && obj[key] !== null) return obj[key];
      }
      const keys = Object.keys(obj);
      const jcMasterKey = keys.find(k => k.toLowerCase().includes("job") && k.toLowerCase().includes("card") && k.toLowerCase().includes("mast"));
      if (jcMasterKey && obj[jcMasterKey] !== undefined) return obj[jcMasterKey];
      const jcIdKey = keys.find(k => k.toLowerCase().includes("job") && k.toLowerCase().includes("id"));
      if (jcIdKey && obj[jcIdKey] !== undefined) return obj[jcIdKey];
      return "";
    };

    const machineMasterId = findMachineMasterId(m);
    const jobCardMasterId = findJobCardMasterId(m);

    if (!machineMasterId) {
      alert(`Debug Info: Could not find Machine Master ID in object. Available keys: ${Object.keys(m).join(", ")}. Content: ${JSON.stringify(m)}`);
      return;
    }

    const confirmStop = window.confirm(
      `Are you sure you want to STOP machine "${m.MachineName || m.machineName}" (Job Card: ${m.JobCardNo || m.jobCardNo})?`
    );
    if (!confirmStop) return;

    setStoppingMachineId(m.JobCardLineId || m.jobCardLineId);
    try {
      const nowStr = getFormattedDateTime();

      const vFormData = new FormData();
      vFormData.append("F_JobCardMaster", jobCardMasterId);
      vFormData.append("F_MachineMaster", machineMasterId);
      vFormData.append("NewDate", nowStr);
      vFormData.append("Type", "2");

      console.log("--- Dashboard handleStopMachine: Appended Form Data ---");
      for (let [key, val] of vFormData.entries()) {
        console.log(`${key}:`, val);
      }

      await Fn_AddEditData(
        dispatch,
        (s) => {}, // Dummy state setter
        { arguList: { id: 0, formData: vFormData } },
        "UpdateTransferDateByJobCard/0/token",
        true,
        "Id",
        () => {}, // Dummy navigate
        "#"
      );

      // Update local state: remove the stopped machine from running list
      setData((prevData) => {
        if (!prevData) return prevData;
        const lineIdToCompare = m.JobCardLineId || m.jobCardLineId;
        const updatedRunning = prevData.runningMachines.filter(
          (rm) => (rm.JobCardLineId || rm.jobCardLineId) !== lineIdToCompare
        );
        const uniqueRunning = new Set(
          updatedRunning.map((rm) => rm.MachineMasterId || rm.machineMasterId).filter(Boolean)
        ).size;
        const total = prevData.machineCounts?.total || 0;
        return {
          ...prevData,
          runningMachines: updatedRunning,
          machineCounts: {
            ...prevData.machineCounts,
            running: uniqueRunning,
            idle: Math.max(0, total - uniqueRunning),
            runningJobCards: updatedRunning.length,
          },
        };
      });

      alert(tr("Machine stopped successfully!"));
    } catch (err) {
      console.error("Error stopping machine:", err);
      let errMsg = "Failed to stop machine. Please try again.";
      if (err?.response?.data?.Message) errMsg = err.response.data.Message;
      else if (err?.response?.data?.message) errMsg = err.response.data.message;
      else if (err?.message) errMsg = err.message;
      else if (typeof err === "string") errMsg = err;
      alert(errMsg);
    } finally {
      setStoppingMachineId(null);
    }
  };

  // Clear filters helper
  const handleClearFilters = () => {
    setSelectedCategory("ALL");
    setSelectedMachineFilter("");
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

  const runningMachines = data?.runningMachines || data?.RunningMachines || [];
  const delayedTransitions = data?.delayedTransitions || data?.DelayedTransitions || [];
  const chartStats = data?.chartStats || data?.ChartStats || [];
  const pausedMachines = data?.pausedMachines || data?.PausedMachines || [];
  const machineCounts = data?.machineCounts || data?.MachineCounts || {};

  // Distinct running machines calculation (machines that have at least 1 running job card)
  const uniqueRunningMachineIds = new Set(
    runningMachines.map((m) => m.MachineMasterId || m.machineMasterId).filter(Boolean)
  );
  const uniqueRunningMachinesCount = uniqueRunningMachineIds.size;

  const totalMachines = machineCounts.total || machineCounts.Total || 0;
  
  // Running Machines must be distinct running machines count
  const runningMachinesCount = ((machineCounts.running !== undefined || machineCounts.Running !== undefined) && (machineCounts.running ?? machineCounts.Running) <= uniqueRunningMachinesCount)
    ? (machineCounts.running ?? machineCounts.Running)
    : uniqueRunningMachinesCount;
    
  // Paused machines count (machines on hold for shift end, duty off, or breaks)
  const pausedMachinesCount = machineCounts.paused ?? machineCounts.Paused ?? pausedMachines.length;

  const activeMachines = machineCounts.active ?? machineCounts.Active ?? (totalMachines - (machineCounts.inactive ?? machineCounts.Inactive ?? 0));
  const inactiveMachines = machineCounts.inactive ?? machineCounts.Inactive ?? 0;

  // Idle machines = Active Machines - (Running Machines + Paused Machines)
  const idleMachinesCount = Math.max(0, activeMachines - (runningMachinesCount + pausedMachinesCount));
  
  // Running Job Cards count
  const runningJobCardsCount = machineCounts.runningJobCards ?? machineCounts.RunningJobCards ?? runningMachines.length;

  const counts = {
    total: totalMachines,
    active: activeMachines,
    inactive: inactiveMachines,
    running: runningMachinesCount,
    paused: pausedMachinesCount,
    idle: idleMachinesCount,
    runningJobCards: runningJobCardsCount,
    delayedTransitionsCount: machineCounts.delayedTransitionsCount ?? machineCounts.DelayedTransitionsCount ?? delayedTransitions.length
  };

  // Inactive / Band machines from machineLogs
  const inactiveMachinesList = (data?.machineLogs || []).filter((log) => 
    log.IsActive === false || log.IsActive === 0 || log.IsActive === "0"
  );
  const filteredInactive = inactiveMachinesList.filter((m) => {
    const matchesCategory = selectedCategory === "ALL" || selectedCategory === "INACTIVE";
    const matchesMachineName = !selectedMachineFilter || 
      (m.MachineName && m.MachineName.toLowerCase().includes(selectedMachineFilter.toLowerCase())) || 
      (m.MachineCode && m.MachineCode.toLowerCase().includes(selectedMachineFilter.toLowerCase()));
    return matchesCategory && matchesMachineName;
  });

  // Idle machines from machineLogs (must be active and not running)
  const idleMachinesList = (data?.machineLogs || []).filter(
    (log) => !log.RunningJobCardLineId && (log.IsActive !== false && log.IsActive !== 0 && log.IsActive !== "0")
  );
  const filteredIdle = idleMachinesList.filter((m) => {
    const matchesCategory = selectedCategory === "ALL" || selectedCategory === "IDLE";
    const matchesMachineName = !selectedMachineFilter || 
      (m.MachineName && m.MachineName.toLowerCase().includes(selectedMachineFilter.toLowerCase())) || 
      (m.MachineCode && m.MachineCode.toLowerCase().includes(selectedMachineFilter.toLowerCase()));
    return matchesCategory && matchesMachineName;
  });

  // Filter lists based on selected states
  const filteredRunning = runningMachines.filter((m) => {
    const matchesCategory = selectedCategory === "ALL" || selectedCategory === "RUNNING";
    const matchesMachineName = !selectedMachineFilter || m.MachineName.toLowerCase().includes(selectedMachineFilter.toLowerCase()) || m.MachineCode.toLowerCase().includes(selectedMachineFilter.toLowerCase());
    return matchesCategory && matchesMachineName;
  });

  const filteredDelayed = delayedTransitions.filter((t) => {
    const matchesCategory = selectedCategory === "ALL" || selectedCategory === "DELAYED";
    const matchesMachineName = !selectedMachineFilter || 
      t.CurrentMachineName.toLowerCase().includes(selectedMachineFilter.toLowerCase()) || 
      t.CurrentMachineCode.toLowerCase().includes(selectedMachineFilter.toLowerCase()) ||
      t.NextMachineName.toLowerCase().includes(selectedMachineFilter.toLowerCase()) || 
      t.NextMachineCode.toLowerCase().includes(selectedMachineFilter.toLowerCase());
    return matchesCategory && matchesMachineName;
  });

  // Doughnut Chart: Running vs Idle vs Inactive
  const donutData = {
    labels: ["Running Machines", "Idle (Operational)", "Band / Inactive"],
    datasets: [
      {
        data: [counts.running, counts.idle, counts.inactive],
        backgroundColor: ["#2dce89", "#f5365c", "#6c757d"],
        hoverBackgroundColor: ["#2dce89cc", "#f5365ccc", "#6c757dcc"],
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
        if (idx === 0) setSelectedCategory("RUNNING");
        else if (idx === 1) setSelectedCategory("IDLE");
        else if (idx === 2) setSelectedCategory("INACTIVE");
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
        setSelectedMachineFilter(chartStats[idx].MachineName);
      }
    },
  };



  return (
    <div className="container-fluid py-4">

      {/* Real-time Status Header */}
      <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <div>
          <h4 className="mb-0 fw-bold text-dark">{tr("Machine Delay & Bottleneck Dashboard")}</h4>
          <span className="text-muted small">{tr("Real-time floor monitoring & delay tracking")}</span>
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
            <FaRedo className="me-1" />{tr(" Refresh\n          ")}</Button>
        </div>
      </div>

      {/* Factory Shift Status Banner */}
      {data?.isPlantOffShift ? (
        <div className="alert alert-warning border-0 shadow-sm d-flex align-items-center justify-content-between py-2 px-3 mb-3">
          <div className="d-flex align-items-center gap-2">
            <span className="badge bg-warning text-dark p-2" style={{ fontSize: "0.85rem" }}>{tr("🏭 PLANT OFF-SHIFT")}</span>
            <span className="fw-bold text-dark">{tr("\n              Plant is currently in Non-Working Shift Hours.\n            ")}</span>
            <span className="text-muted small">{tr("\n              Outside operating shifts, machines naturally remain off/idle. Delay tracking does not penalize non-shift hours.\n            ")}</span>
          </div>
          {data?.serverTime && <span className="badge bg-dark">{tr("Server Time: ")}{data.serverTime}</span>}
        </div>
      ) : data?.currentShift ? (
        <div className="alert alert-success border-0 shadow-sm d-flex align-items-center justify-content-between py-2 px-3 mb-3">
          <div className="d-flex align-items-center gap-2">
            <span className="badge bg-success p-2" style={{ fontSize: "0.85rem" }}>{tr("⚡ ACTIVE SHIFT: ")}{data.currentShift.Name}</span>
            <span className="fw-bold text-success">
              ({data.currentShift.StartTime} - {data.currentShift.EndTime})
            </span>
            <span className="text-muted small">{tr("\n              • Working Hours Target: ")}{data.currentShift.NetWorkingHours}{tr(" hrs/shift\n            ")}</span>
          </div>
          {data?.serverTime && <span className="badge bg-dark">{tr("Server Time: ")}{data.serverTime}</span>}
        </div>
      ) : null}

      {/* KPI Cards */}
      <Row className="mb-4 g-3">
        <Col xl sm={6} className="mb-3 mb-xl-0">
          <Card 
            className={`border-left-primary h-100 ${selectedCategory === "ALL" ? "border-primary" : ""}`}
            style={{ cursor: "pointer", transition: "0.2s" }}
            onClick={() => setSelectedCategory("ALL")}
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
            className={`border-left-success h-100 ${selectedCategory === "RUNNING" ? "border-success" : ""}`}
            style={{ cursor: "pointer", transition: "0.2s" }}
            onClick={() => setSelectedCategory("RUNNING")}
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
            className={`border-left-danger h-100 ${selectedCategory === "IDLE" ? "border-danger shadow" : ""}`}
            style={{ cursor: "pointer", transition: "0.2s" }}
            onClick={() => setSelectedCategory("IDLE")}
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
            className={`border-left-secondary h-100 ${selectedCategory === "INACTIVE" ? "border-secondary shadow" : ""}`}
            style={{ cursor: "pointer", transition: "0.2s" }}
            onClick={() => setSelectedCategory("INACTIVE")}
          >
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <span className="text-xs font-weight-bold text-uppercase text-secondary d-block mb-1">{tr("Band / Inactive")}</span>
                <h3 className="mb-0 font-weight-bold text-dark">{counts.inactive}</h3>
              </div>
              <div className="icon-shape p-3 rounded-circle" style={{ backgroundColor: '#f1f2f4' }}>
                <FaStopCircle className="text-secondary fs-4" />
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl sm={6} className="mb-3 mb-xl-0">
          <Card 
            className={`border-left-info h-100 ${selectedCategory === "RUNNING" ? "border-info" : ""}`}
            style={{ cursor: "pointer", transition: "0.2s" }}
            onClick={() => setSelectedCategory("RUNNING")}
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
            className={`border-left-warning h-100 ${selectedCategory === "DELAYED" ? "border-warning" : ""}`}
            style={{ cursor: "pointer", transition: "0.2s" }}
            onClick={() => setSelectedCategory("DELAYED")}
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

      {/* Filters Summary & Reset */}
      {(selectedCategory !== "ALL" || selectedMachineFilter) && (
        <div className="alert alert-primary d-flex justify-content-between align-items-center p-3 mb-4 shadow-sm">
          <div>
            <strong>{tr("Active Filters:")}</strong>{" "}
            {selectedCategory !== "ALL" && (
              <Badge bg="light" text="primary" className="me-2 p-2">{tr("\n                Status: ")}{selectedCategory}
              </Badge>
            )}
            {selectedMachineFilter && (
              <Badge bg="light" text="primary" className="p-2">{tr("\n                Machine: ")}{selectedMachineFilter}
              </Badge>
            )}
          </div>
          <Button variant="light" className="btn-sm text-primary fw-bold" onClick={handleClearFilters}>
            <FaTimesCircle className="me-1" />{tr(" Clear Filters\n          ")}</Button>
        </div>
      )}

      {/* Dashboard Tables */}
      <Row className="mb-4">
        {/* Table 1: Running Machines */}
        {(selectedCategory === "ALL" || selectedCategory === "RUNNING") && (
          <Col lg={filteredDelayed.length === 0 ? 12 : 6} className="mb-4">
            <Card className="shadow-sm border-0 h-100">
              <Card.Header className="bg-white py-3 border-bottom d-flex justify-content-between align-items-center">
                <h5 className="mb-0 text-dark fw-bold">
                  <FaCircle className="text-success me-2 animate-pulse" />{tr("\n                  Currently Running Job Cards (")}{filteredRunning.length}{tr(" on ")}{uniqueRunningMachinesCount}{tr(" Machines)\n                ")}</h5>
              </Card.Header>
              <Card.Body className="p-0">
                <div className="table-responsive">
                  <Table className="align-items-center table-flush mb-0" hover>
                    <thead className="thead-light">
                      <tr>
                        <th>{tr("Machine")}</th>
                        <th>{tr("Shipment No")}</th>
                        <th>{tr("Job Card No")}</th>
                        <th>{tr("Started At")}</th>
                        <th>{tr("Running For")}</th>
                        <th>{tr("Operator")}</th>
                        <th className="text-center" style={{ minWidth: "160px" }}>{tr("Action")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRunning.length > 0 ? (
                        filteredRunning.map((m) => {
                          const currentLineId = m.JobCardLineId || m.jobCardLineId;
                          const currentMasterId = m.JobCardMasterId || m.jobCardMasterId;
                          const currentJobCardNo = m.JobCardNo || m.jobCardNo;
                          const currentMachineName = m.MachineName || m.machineName;
                          const currentMachineCode = m.MachineCode || m.machineCode;
                          const currentShipmentNo = m.ShipmentNo || m.shipmentNo;
                          const currentStartTime = m.StartTime || m.startTime;
                          const currentRunningMinutes = m.RunningMinutes || m.runningMinutes;
                          const currentIsDelayedRun = m.IsDelayedRun || m.isDelayedRun;
                          const currentOperatorName = m.OperatorName || m.operatorName;

                          return (
                            <tr key={currentLineId} className={currentIsDelayedRun ? "table-danger text-danger font-weight-bold" : ""}>
                              <td>
                                <span className="fw-bold">{currentMachineName}</span>
                                <div className="text-xs text-muted">{currentMachineCode}</div>
                              </td>
                              <td>{currentShipmentNo || <span className="text-muted">N/A</span>}</td>
                              <td>
                                <Badge bg="light" text="primary" className="fs-12 p-2" style={{ cursor: "pointer" }} onClick={() => handleViewJobCardFlow(currentMasterId, currentJobCardNo)}>
                                  {currentJobCardNo}
                                </Badge>
                              </td>
                              <td>{formatDateTime(currentStartTime)}</td>
                              <td>
                                <Badge bg={currentIsDelayedRun ? "danger" : "success"} className="p-2 fs-11">
                                  {formatDelayText(currentRunningMinutes / 60.0)}
                                </Badge>
                                {currentIsDelayedRun ? (
                                  <span className="text-danger ms-2 fw-bold text-xs d-block mt-1">
                                    <FaExclamationTriangle className="me-1" />{tr("ALERT (DELAY)\n                                  ")}</span>
                                ) : null}
                              </td>
                              <td>{currentOperatorName || <span className="text-muted">N/A</span>}</td>
                              <td className="text-center">
                                <div className="d-flex gap-1 justify-content-center align-items-center">
                                  <Button
                                    variant="info"
                                    className="btn-xs"
                                    onClick={() => handleViewJobCardFlow(currentMasterId, currentJobCardNo)}
                                    disabled={stoppingMachineId === currentLineId}
                                  >
                                    <FaEye className="me-1" />{tr(" View Flow\n                                  ")}</Button>
                                  {isAdmin && (
                                    <Button
                                      variant="danger"
                                      className="btn-xs"
                                      onClick={() => handleStopMachine(m)}
                                      disabled={!!stoppingMachineId}
                                      title={`Stop machine: ${currentMachineName}`}
                                    >
                                      {stoppingMachineId === currentLineId ? (
                                        <><Spinner animation="border" size="sm" className="me-1" />{tr(" Stopping...")}</>
                                      ) : (
                                        <><FaStopCircle className="me-1" />{tr(" Stop")}</>
                                      )}
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan="7" className="text-center text-muted py-4">{tr("\n                            No running machines match your filters.\n                          ")}</td>
                        </tr>
                      )}
                    </tbody>
                  </Table>
                </div>
              </Card.Body>
            </Card>
          </Col>
        )}

        {/* Table 2: Delayed Transitions */}
        {(selectedCategory === "ALL" || selectedCategory === "DELAYED") && (
          <Col lg={filteredRunning.length === 0 ? 12 : 6} className="mb-4">
            <Card className="shadow-sm border-0 h-100">
              <Card.Header className="bg-white py-3 border-bottom d-flex justify-content-between align-items-center">
                <h5 className="mb-0 text-dark fw-bold text-warning">
                  <FaExclamationCircle className="me-2" />{tr("\n                  Delayed Transitions (")}{filteredDelayed.length})
                </h5>
              </Card.Header>
              <Card.Body className="p-0">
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
                      {filteredDelayed.length > 0 ? (
                        filteredDelayed.map((t, idx) => (
                          <tr key={idx}>
                            <td>{t.ShipmentNo || <span className="text-muted">N/A</span>}</td>
                            <td>
                              <Badge bg="light" text="primary" className="fs-12 p-2" style={{ cursor: "pointer" }} onClick={() => handleViewJobCardFlow(t.JobCardMasterId, t.JobCardNo)}>
                                {t.JobCardNo}
                              </Badge>
                            </td>
                            <td>
                              <span className="fw-bold">{t.CurrentMachineName}</span>
                              <div className="text-xs text-muted">{t.CurrentMachineCode}</div>
                            </td>
                            <td>{formatDateTime(t.CurrentEndTime)}</td>
                            <td>
                              {t.NextMachineName ? (
                                <>
                                  <span className="fw-bold">{t.NextMachineName}</span>
                                  <div className="text-xs text-muted">{t.NextMachineCode}</div>
                                </>
                              ) : (
                                <span className="text-muted">{tr("None (Last step)")}</span>
                              )}
                            </td>
                            <td>
                              <Badge bg="danger" className="p-2 fs-11">
                                {formatDelayText(t.DelayHours)}
                              </Badge>
                            </td>
                            <td className="text-center">
                              <Button variant="info" className="btn-xs" onClick={() => handleViewJobCardFlow(t.JobCardMasterId, t.JobCardNo)}>
                                <FaEye className="me-1" />{tr(" View Flow\n                              ")}</Button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="7" className="text-center text-muted py-4">{tr("\n                            No delayed transitions match your filters.\n                          ")}</td>
                        </tr>
                      )}
                    </tbody>
                  </Table>
                </div>
              </Card.Body>
            </Card>
          </Col>
        )}

        {/* Table 3: Idle Machines */}
        {selectedCategory === "IDLE" && (
          <Col lg={12} className="mb-4">
            <Card className="shadow-sm border-0 h-100">
              <Card.Header className="bg-white py-3 border-bottom d-flex justify-content-between align-items-center">
                <h5 className="mb-0 text-dark fw-bold text-danger">
                  <FaPauseCircle className="me-2" />{tr("\n                  Idle Machines (")}{filteredIdle.length})
                </h5>
              </Card.Header>
              <Card.Body className="p-0">
                <div className="table-responsive">
                  <Table className="align-items-center table-flush mb-0" hover>
                    <thead className="thead-light">
                      <tr>
                        <th>{tr("Machine")}</th>
                        <th>{tr("Code")}</th>
                        <th>{tr("Last Job Card")}</th>
                        <th>{tr("Last Shipment")}</th>
                        <th>{tr("Last Finished At")}</th>
                        <th>{tr("Idle Time")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredIdle.length > 0 ? (
                        filteredIdle.map((m) => (
                          <tr key={m.MachineId}>
                            <td><span className="fw-bold">{m.MachineName}</span></td>
                            <td>{m.MachineCode}</td>
                            <td>
                              {m.LastJobCardNo ? (
                                <Badge bg="light" text="primary" className="fs-12 p-2 border" style={{ cursor: "pointer" }} onClick={() => handleViewJobCardFlow(m.LastJobCardMasterId, m.LastJobCardNo)}>
                                  {m.LastJobCardNo}
                                </Badge>
                              ) : (
                                <span className="text-muted">{tr("None")}</span>
                              )}
                            </td>
                            <td>{m.LastShipmentNo || <span className="text-muted">N/A</span>}</td>
                            <td>{m.LastEndTime ? formatDateTime(m.LastEndTime) : <span className="text-muted">{tr("No activity")}</span>}</td>
                            <td>
                              {m.IdleHours > 0 ? (
                                <Badge bg={m.IdleHours >= parseFloat(thresholdVal) ? "danger" : "secondary"} className="p-2 fs-11">
                                  {formatDelayText(m.IdleHours)}
                                </Badge>
                              ) : (
                                <span className="text-muted">—</span>
                              )}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="6" className="text-center text-muted py-4">{tr("No idle machines found.")}</td>
                        </tr>
                      )}
                    </tbody>
                  </Table>
                </div>
              </Card.Body>
            </Card>
          </Col>
        )}

        {/* Table 4: Band / Inactive Machines */}
        {selectedCategory === "INACTIVE" && (
          <Col lg={12} className="mb-4">
            <Card className="shadow-sm border-0 h-100">
              <Card.Header className="bg-white py-3 border-bottom d-flex justify-content-between align-items-center">
                <h5 className="mb-0 text-dark fw-bold text-secondary">
                  <FaStopCircle className="me-2 text-danger" />{tr("\n                  Band / Inactive Machines (")}{filteredInactive.length})
                </h5>
                <Badge bg="danger" className="px-3 py-2">{tr("Machines Marked Closed / Out of Order")}</Badge>
              </Card.Header>
              <Card.Body className="p-0">
                <div className="table-responsive">
                  <Table className="align-items-center table-flush mb-0" hover>
                    <thead className="thead-light">
                      <tr>
                        <th>{tr("Machine")}</th>
                        <th>{tr("Code")}</th>
                        <th>{tr("Status")}</th>
                        <th>{tr("Last Processed Job Card")}</th>
                        <th>{tr("Last Shipment")}</th>
                        <th>{tr("Last Finished At")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredInactive.length > 0 ? (
                        filteredInactive.map((m) => (
                          <tr key={m.MachineId} className="bg-light-subtle">
                            <td>
                              <span className="fw-bold text-dark">{m.MachineName}</span>
                            </td>
                            <td>{m.MachineCode || '—'}</td>
                            <td>
                              <Badge bg="danger" className="px-3 py-1">
                                <i className="fas fa-ban me-1"></i>{tr(" BAND / INACTIVE\n                              ")}</Badge>
                            </td>
                            <td>
                              {m.LastJobCardNo ? (
                                <Badge bg="light" text="primary" className="fs-12 p-2 border" style={{ cursor: "pointer" }} onClick={() => handleViewJobCardFlow(m.LastJobCardMasterId, m.LastJobCardNo)}>
                                  {m.LastJobCardNo}
                                </Badge>
                              ) : (
                                <span className="text-muted">{tr("None")}</span>
                              )}
                            </td>
                            <td>{m.LastShipmentNo || <span className="text-muted">N/A</span>}</td>
                            <td>{m.LastEndTime ? formatDateTime(m.LastEndTime) : <span className="text-muted">{tr("No activity")}</span>}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="6" className="text-center text-muted py-4">{tr("No band / inactive machines found. All machines are active.")}</td>
                        </tr>
                      )}
                    </tbody>
                  </Table>
                </div>
              </Card.Body>
            </Card>
          </Col>
        )}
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
                          <th style={{ width: "80px" }} className="text-center">{tr("Seq #")}</th>
                          <th>{tr("Machine Name & Code")}</th>
                          <th>{tr("Status")}</th>
                          <th>{tr("Timestamps")}</th>
                          <th>{tr("Operator")}</th>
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
                                <td colSpan="5" className="text-center py-1 text-danger font-w500 text-xs">
                                  <FaExclamationTriangle className="me-1" />{tr("\n                                  TRANSIT IDLE DELAY: ")}{formatDelayText(diffHours)}
                                </td>
                              </tr>
                            );
                          } else {
                            transitDelayHtml = (
                              <tr key={`delay-${idx}`} className="table-light text-muted">
                                <td colSpan="5" className="text-center py-1 text-xs">{tr("\n                                  Transit Time: ")}{formatDelayText(diffHours)}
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
    </div>
  );
};

export default MachineDelayDashboard;
