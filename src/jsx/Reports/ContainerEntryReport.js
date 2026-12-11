import React, { useState, useCallback, useEffect, useMemo, useRef, useContext } from "react";
import axios from "axios";
import * as signalR from "@microsoft/signalr";
import ReactApexChart from "react-apexcharts";
import { useDispatch } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { Fn_AddEditData, Fn_FillListData, Fn_GetReport } from "../../store/Functions";
import { API_WEB_URLS } from "../../constants/constAPI";
import { ThemeContext } from "../../context/ThemeContext";
import { getDynamicOneMonthWindow, shiftMonthsLocalISO, extractDateKey } from "../../helpers/dateRangeUtils";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Table,
  Card,
  CardHeader,
  CardBody,
  Row,
  Col,
  Badge,
  Spinner,
  Input,
} from "reactstrap";
import PageList_ClosingReport from "../Masters/PageList_ClosingReport";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";

function ContainerEntryReport() {
  const { i18n: _i18nLang } = useTranslation(); const _uiLang = _i18nLang.language;
  const [state, setState] = useState({
    id: 0,
    FillArray: [],
    DepartmentOneData : [],
    FillArrayItem: [],
    MachineSequenceData: [],
    isProgress: true,
  });

  const API_URL1 = API_WEB_URLS.MASTER + "/0/token/GetContainerMachiningStatus";
  const API_URL2 = API_WEB_URLS.MASTER + "/0/token/ActualQuantity";
  const API_URL3 = API_WEB_URLS.MASTER + "/0/token/TransferData";
  const [gridData, setGridData] = useState([]);

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);

  // Department status modal states
  const [departmentModalOpen, setDepartmentModalOpen] = useState(false);
  const [selectedContainer, setSelectedContainer] = useState(null);
  const [departmentModalLoading, setDepartmentModalLoading] = useState(false);
  const [departmentSearchTerm, setDepartmentSearchTerm] = useState("");

  // Add state for Components modal
  const [componentsModalOpen, setComponentsModalOpen] = useState(false);
  const [componentsModalLoading, setComponentsModalLoading] = useState(false);
  const [componentsSearchTerm, setComponentsSearchTerm] = useState("");

  // Machine sequence modal states
  const [machineSequenceModalOpen, setMachineSequenceModalOpen] = useState(false);
  const [machineSequenceLoading, setMachineSequenceLoading] = useState(false);
  const [machineHeaderInfo, setMachineHeaderInfo] = useState({ componentName: "", containerName: "" });

  // Add state for Department Status modal
  const [departmentStatusModalOpen, setDepartmentStatusModalOpen] = useState(false);
  const [departmentStatusData, setDepartmentStatusData] = useState(null);
  const [departmentStatusLoading, setDepartmentStatusLoading] = useState(false);
  const [selectedDepartmentName, setSelectedDepartmentName] = useState("");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState(null);
  const [activeDepartments, setActiveDepartments] = useState([]);
  const [doneQty, setDoneQty] = useState(0);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [actualQuantity, setActualQuantity] = useState("");
  const [handoverBalance, setHandoverBalance] = useState(null);

  // Add state for editing component dates
  const [componentEditData, setComponentEditData] = useState({});

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);

  // Search state
  const [searchTerm, setSearchTerm] = useState("");

  const { background } = useContext(ThemeContext);
  const isDark =
    (background?.value ||
      (typeof document !== "undefined" ? document.body?.getAttribute("data-theme-version") : "dark") ||
      "dark") === "dark";

  const [overviewContainers, setOverviewContainers] = useState([]);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);

  // Overview Multi-Criteria Filters
  const [overviewSearch, setOverviewSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [qtySizeFilter, setQtySizeFilter] = useState("ALL");
  const [stageProgressFilter, setStageProgressFilter] = useState("ALL");
  const [inspFromDate, setInspFromDate] = useState(() => getDynamicOneMonthWindow("NEXT_1M").from);
  const [inspToDate, setInspToDate] = useState(() => getDynamicOneMonthWindow("NEXT_1M").to);
  const [inspGapLocked, setInspGapLocked] = useState(true);
  const [inspPreset, setInspPreset] = useState("NEXT_1M");
  const [sortMode, setSortMode] = useState("COMPLETED_DESC");
  const [chartLimit, setChartLimit] = useState(12);

  // Wood Issue Scanner Inline Modal states (when clicking WOOD ISSUE stage)
  const [woodIssueModalOpen, setWoodIssueModalOpen] = useState(false);
  const [woodIssueModalLoading, setWoodIssueModalLoading] = useState(false);
  const [woodIssueDetail, setWoodIssueDetail] = useState(null);
  const [woodIssueItemInfo, setWoodIssueItemInfo] = useState(null);

  const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
  const authUserId = authUser?.id || authUser?.UserId || 0;
  const authToken = localStorage.getItem("token") || authUser?.token || "";
  const baseRoot = (API_WEB_URLS.BASE || "").endsWith("/") ? API_WEB_URLS.BASE : `${API_WEB_URLS.BASE}/`;
  const WOOD_SCANNER_API = `${baseRoot}WoodIssueScanner/${authUserId}/token`;
  const getAuthHeaders = () => ({
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
  });

  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();

  const fetchOverviewContainers = useCallback(async (silent = false) => {
    if (!silent) setOverviewLoading(true);
    try {
      const list = await Fn_FillListData(
        dispatch,
        setState,
        "FillArray",
        `${API_WEB_URLS.MASTER}/0/token/NewReportingByStatus/Id/0`
      );
      if (Array.isArray(list)) {
        setOverviewContainers(list);
      }
    } catch (error) {
      console.error("Error loading shipment overview:", error);
    } finally {
      if (!silent) setOverviewLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    fetchOverviewContainers();
  }, [fetchOverviewContainers]);

  const activeRefreshRef = useRef(null);
  useEffect(() => {
    activeRefreshRef.current = async () => {
      await fetchOverviewContainers(true);
      if (departmentModalOpen && selectedContainer?.Id) {
        const vformData = new FormData();
        vformData.append("F_ContainerMaster", selectedContainer.Id);
        await Fn_GetReport(
          dispatch,
          setGridData,
          "tenderData",
          "GetContainerDepartmentStatus/0/token",
          { arguList: { id: 0, formData: vformData } },
          true
        );
      }
    };
  }, [fetchOverviewContainers, departmentModalOpen, selectedContainer, dispatch]);

  useEffect(() => {
    const hubBase = (API_WEB_URLS.BASE || "").replace(/\/api\/V1\/?$/i, "");
    if (!hubBase) return;
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(`${hubBase}/qrScannerHub`)
      .withAutomaticReconnect()
      .build();

    let timer = null;
    const triggerRefresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        activeRefreshRef.current?.().catch(() => {});
      }, 450);
    };

    connection.on("ReceiveWoodIssueUpdate", triggerRefresh);
    connection.on("ReceiveUpdate", triggerRefresh);

    connection.start()
      .then(() => setLiveConnected(true))
      .catch(() => setLiveConnected(false));

    connection.onreconnected(() => setLiveConnected(true));
    connection.onclose(() => setLiveConnected(false));

  return () => {
      if (timer) clearTimeout(timer);
      connection.stop().catch(() => {});
    };
  }, []);

  // Computed live status distribution synced with 13 stages + Wood Issue Scanner
  const getStatusDistribution = useCallback(() => {
    const all = Array.isArray(overviewContainers) ? overviewContainers : [];
    const notStarted = all.filter((c) => Number(c.CompletionPercentage || 0) === 0);
    const running = all.filter((c) => {
      const p = Number(c.CompletionPercentage || 0);
      return p > 0 && p < 100;
    });
    const done = all.filter((c) => Number(c.CompletionPercentage || 0) >= 100);
    const pctOf = (len) => (all.length > 0 ? Number(((len * 100) / all.length).toFixed(1)) : 0);

    return [
      { name: "Not Started", data: [pctOf(notStarted.length)], color: "#dc2626", count: notStarted.length, statusCode: 0, rows: notStarted },
      { name: "Running", data: [pctOf(running.length)], color: "#f59e0b", count: running.length, statusCode: 1, rows: running },
      { name: "Done", data: [pctOf(done.length)], color: "#16a34a", count: done.length, statusCode: 2, rows: done },
    ];
  }, [overviewContainers]);

  // Handle status box / graph click with fast synced overview list (fallback to API_URL1 if empty)
  const handleStatusBoxClick = useCallback(async (statusCode) => {
    if (statusCode === null || statusCode === undefined) {
      console.error("Invalid status code:", statusCode);
      return;
    }

    if (modalLoading) return;

    const statusMap = { 0: "Not Started", 1: "Running", 2: "Done" };
    const statusName = statusMap[statusCode] || "Unknown";

    setModalLoading(true);
    setSelectedStatus(statusName);
    setModalOpen(true);
    setCurrentPage(1);
    setSearchTerm("");

    try {
      const matchedBucket = getStatusDistribution().find((b) => b.statusCode === Number(statusCode));
      if (overviewContainers.length > 0 && matchedBucket) {
        const mapped = matchedBucket.rows.map((c) => ({
          Id: c.ContainerMasterId,
          Name: c.ContainerNumber,
          StatusCode: Number(statusCode),
          CompletionPercentage: c.CompletionPercentage,
        }));
        setState((prev) => ({ ...prev, FillArray1: mapped }));
      } else {
        await Fn_FillListData(
          dispatch,
          setState,
          "FillArray1",
          `${API_URL1}/Id/${statusCode}`
        );
      }
    } catch (error) {
      console.error("Error fetching container data:", error);
      setState((prev) => ({ ...prev, FillArray1: [] }));
    } finally {
      setModalLoading(false);
    }
  }, [modalLoading, dispatch, overviewContainers, getStatusDistribution, API_URL1]);

  const toggleModal = () => {
    setModalOpen(!modalOpen);
  };

  const getStatusBadgeColor = (statusCode) => {
    if (statusCode === null || statusCode === undefined) return "secondary";

    switch (statusCode) {
      case 0:
        return "danger";
      case 1:
        return "warning";
      case 2:
        return "success";
      default:
        return "secondary";
    }
  };

  const getStatusText = (statusCode) => {
    if (statusCode === null || statusCode === undefined) return "Unknown";

    switch (statusCode) {
      case 0:
        return "Not Started";
      case 1:
        return "Running";
      case 2:
        return "Done";
      default:
        return "Unknown";
    }
  };

  // Pagination functions
  const handlePageChange = (pageNumber) => {
    if (pageNumber && pageNumber > 0 && pageNumber <= getTotalPages()) {
      setCurrentPage(pageNumber);
    }
  };

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    const totalPages = getTotalPages();
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  // Search functions
  const getFilteredItems = () => {
    if (!state.FillArray1 || !Array.isArray(state.FillArray1)) return [];

    if (!searchTerm || !searchTerm.trim()) {
      return state.FillArray1;
    }

    return state.FillArray1.filter((container) => {
      if (!container || typeof container !== "object") return false;

      const containerName = container.Name;
      if (!containerName) return false;

      return containerName
        .toString()
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
    });
  };

  const getCurrentItems = () => {
    const filteredItems = getFilteredItems();
    if (!filteredItems || filteredItems.length === 0) return [];

    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return filteredItems.slice(startIndex, endIndex);
  };

  const getTotalPages = () => {
    const filteredItems = getFilteredItems();
    if (!filteredItems || filteredItems.length === 0) return 0;
    return Math.ceil(filteredItems.length / itemsPerPage);
  };

  const handleSearchChange = (e) => {
    const value = e?.target?.value ?? "";
    setSearchTerm(value);
    setCurrentPage(1);
  };

  const clearSearch = () => {
    setSearchTerm("");
    setCurrentPage(1);
  };

  // Department status helper functions
  const parseDepartmentStatus = (statusString) => {
    if (!statusString || typeof statusString !== "string")
      return { departmentId: 0, status: 0, actual: 0, total: 0 };

    const parts = statusString.split("-");
    if (parts.length < 2)
      return { departmentId: 0, status: 0, actual: 0, total: 0 };

    const departmentId = parseInt(parts[0]) || 0;
    const status = parseInt(parts[1]) || 0;

    let actual = 0,
      total = 0;
    if (parts.length >= 3) {
      const progressParts = parts[2].split("/");
      if (progressParts.length === 2) {
        actual = parseInt(progressParts[0]) || 0;
        total = parseInt(progressParts[1]) || 0;
      }
    }

    return { departmentId, status, actual, total };
  };

  const getDepartmentStatusColor = (status) => {
    switch (status) {
      case 0:
        return "#dc3545";
      case 1:
        return "#ffc107";
      case 2:
        return "#28a745";
      default:
        return "#6c757d";
    }
  };

  const getDepartmentStatusText = (status) => {
    switch (status) {
      case 0:
        return "Not Started";
      case 1:
        return "Running";
      case 2:
        return "Finished";
      default:
        return "Unknown";
    }
  };

  const toggleDepartmentModal = () => {
    setDepartmentModalOpen(!departmentModalOpen);
    if (departmentModalOpen) {
      setDepartmentSearchTerm("");
    }
  };

  // Department search functions
  const getFilteredDepartmentItems = () => {
    if (!gridData || !Array.isArray(gridData)) return [];

    if (!departmentSearchTerm || !departmentSearchTerm.trim()) {
      return gridData;
    }

    return gridData.filter((item) => {
      if (!item || typeof item !== "object") return false;

      const itemName = item.ItemName || '';
      const contractNo = item.ContractNo || '';
      const searchTerm = departmentSearchTerm.toLowerCase();
      
      return itemName.toString().toLowerCase().includes(searchTerm) ||
             contractNo.toString().toLowerCase().includes(searchTerm);
    });
  };

  const handleDepartmentSearchChange = (e) => {
    const value = e?.target?.value ?? "";
    setDepartmentSearchTerm(value);
  };

  const clearDepartmentSearch = () => {
    setDepartmentSearchTerm("");
  };

  // Handle row click with loading protection
  const handleRowClick = useCallback(async (container) => {
    if (departmentModalLoading) return; // Prevent multiple calls
    
    setSelectedContainer(container);
    setDepartmentModalLoading(true);
    setDepartmentModalOpen(true);

    // Fetch dynamic active departments list
    try {
      const user = JSON.parse(localStorage.getItem('authUser')) || {};
      const deptRes = await axios.get(`${API_WEB_URLS.BASE}${API_WEB_URLS.DEPARTMENT_MASTER_ACTIVE}/${user.id || 0}/${user.token || 'token'}`);
      if (deptRes.data?.data?.dataList && Array.isArray(deptRes.data.data.dataList)) {
        setActiveDepartments(deptRes.data.data.dataList);
      }
    } catch (err) {
      console.warn("Could not fetch active departments for ContainerEntryReport:", err);
    }

    let vformData = new FormData();
    vformData.append("F_ContainerMaster", container?.Id);

    try {
      await Fn_GetReport(
        dispatch,
        setGridData,
        "tenderData",
        "GetContainerDepartmentStatus/0/token",
        { arguList: { id: 0, formData: vformData } },
        true
      );
    } catch (error) {
      console.error("Error fetching department data:", error);
      setGridData([]);
    } finally {
      setDepartmentModalLoading(false);
    }
  }, [departmentModalLoading, dispatch]);

  const handleDepartmentStatusClick = useCallback(async (dept, obj) => {
    setDepartmentStatusData(obj);
    
    const deptName = typeof dept === 'object' && dept ? dept.Name : dept;
    const matchedDept = typeof dept === 'object' && dept ? dept : activeDepartments.find(
      (d) => String(d.Name || '').toUpperCase() === String(deptName || '').toUpperCase()
    );
    const isMachineTracking = matchedDept
      ? (matchedDept.IsMachineTracking === true || matchedDept.IsMachineTracking === 1)
      : (String(deptName || '').toUpperCase() === 'COMPONENTS' || String(deptName || '').toUpperCase() === 'MACHINING');
    const deptId = matchedDept ? matchedDept.Id : (
      deptName == 'Components' ? 1 : 
      deptName == 'Assembly' ? 2 : 
      deptName == 'Sanding' ? 3 : 
      deptName == 'Polish' ? 4 : 
      deptName == 'Fitting' ? 5 : 
      deptName == 'QC' ? 6 : 
      deptName == 'Packaging' ? 7 : 
      String(deptName || '').toUpperCase() === 'DISPATCH' ? 15 : null
    );

    setSelectedDepartmentId(deptId);
    setSelectedDepartmentName(deptName);

    if (isMachineTracking) {
      if (componentsModalLoading) return; // Prevent multiple calls
      
      setComponentsModalLoading(true);
      setComponentsModalOpen(true);
      
      const user = JSON.parse(localStorage.getItem('authUser'));
      let vformData = new FormData();
      vformData.append("F_ContainerMasterL", obj?.ContainerLId);
      vformData.append("UserId", user?.id);
      
      try {
        await Fn_GetReport(
          dispatch,
          setState,
          "DepartmentOneData",
          "TransferComponents/0/token",
          { arguList: { id: 0, formData: vformData } },
          true
        );
      } catch (error) {
        console.error("Error fetching components data:", error);
      } finally {
        setComponentsModalLoading(false);
      }
    }
    else if (matchedDept?.PlanningStageKey === "WoodIssue" || deptId === 8) {
      setWoodIssueItemInfo(obj);
      setWoodIssueDetail(null);
      setWoodIssueModalOpen(true);
      setWoodIssueModalLoading(true);
      try {
        const res = await axios.get(`${WOOD_SCANNER_API}/GetDetailsByContainerItem/${obj?.ContainerLId}/0`, getAuthHeaders());
        if (res.data?.success && res.data?.data) {
          setWoodIssueDetail(res.data.data);
          return;
        }
      } catch {
        // Fallback to TransferData modal if no Wood Issue sheet exists yet
      } finally {
        setWoodIssueModalLoading(false);
      }
      setWoodIssueModalOpen(false);
      try {
        const result = await Fn_FillListData(dispatch, setState, "FillArray6", `${API_URL2}/${deptId}/${obj?.ContainerLId}`);
        await Fn_FillListData(dispatch, setState, "FillArray5", `${API_URL3}/${deptId}/${obj?.ContainerLId}`);
        const doneQtyValue = result && result.length > 0 ? result[0].DoneQty : 0;
        setDoneQty(doneQtyValue);
        setDepartmentStatusModalOpen(true);
      } catch (error) {
        console.error("Error fetching fallback wood issue data:", error);
      }
    }
    else {
      console.log('Dynamic department clicked:', deptName, 'Id:', deptId);
      
      try {
        const result = await Fn_FillListData(
          dispatch,
          setState,
          "FillArray6",
          `${API_URL2}/${deptId}/${obj?.ContainerLId}`
        );
        const result1 = await Fn_FillListData(
          dispatch,
          setState,
          "FillArray5",
          `${API_URL3}/${deptId}/${obj?.ContainerLId}`
        );
        let bal = null;
        try {
          const balRes = await axios.get(
            `${baseRoot}TransferDataByDepartment/Balance/${authUserId || 0}/token/${obj?.ContainerLId}/${deptId}`,
            getAuthHeaders()
          );
          bal = balRes?.data?.data?.balance || null;
        } catch {
          bal = null;
        }
        console.log('result1:', result1);
        const doneQtyValue = bal?.CurrentEndedQty ?? (result && result.length > 0 ? result[0].DoneQty : 0);
        setHandoverBalance(bal);
        setDoneQty(doneQtyValue);
        setStartDate("");
        setEndDate("");
        setActualQuantity("");
        setDepartmentStatusModalOpen(true);
      } catch (error) {
        console.error("Error fetching department quantity:", error);
        toast.error(tr("Error loading department details."));
      }
    }
  }, [componentsModalLoading, dispatch, activeDepartments, WOOD_SCANNER_API, baseRoot, authUserId]);

  // Check if all required fields are filled
  const isFormValid = () => {
    return startDate && endDate && actualQuantity;
  };

  // Simple save function with loading protection + Toast validation
  const saveDepartmentStatus = useCallback(async () => {
    if (!isFormValid()) {
      toast.warning(tr("Please fill all required fields: Start Date, End Date, and Actual Quantity"));
      return;
    }
    
    if (departmentStatusLoading) return; // Prevent multiple calls
    
    setDepartmentStatusLoading(true);
    
    try {
      const user = JSON.parse(localStorage.getItem('authUser'));
      const departmentId = selectedDepartmentId || (
        selectedDepartmentName == 'Components' ? 1 : 
        selectedDepartmentName == 'Assembly' ? 2 : 
        selectedDepartmentName == 'Sanding' ? 3 : 
        selectedDepartmentName == 'Polish' ? 4 : 
        selectedDepartmentName == 'Fitting' ? 5 : 
        selectedDepartmentName == 'QC' ? 6 : 
        selectedDepartmentName == 'Packaging' ? 7 : 
        String(selectedDepartmentName || '').toUpperCase() === 'DISPATCH' ? 15 : null
      );

      const vformData = new FormData();
      vformData.append("F_ContainerMasterL", departmentStatusData.ContainerLId);
      vformData.append("F_DepartmentMaster", departmentId);
      vformData.append("UserId", user?.id || 0);
      vformData.append("Actual", actualQuantity);
      vformData.append("StartDate", startDate);
      vformData.append("EndDate", endDate);

      const res = await axios.post(
        `${baseRoot}Transfer/${user?.id || 0}/token`,
        vformData,
        getAuthHeaders()
      );
      toast.success(tr(res?.data?.message || "Saved successfully!"));
      
      setDepartmentStatusModalOpen(false);
      
      // Refresh the parent department modal data
      let vformData2 = new FormData();
      vformData2.append("F_ContainerMaster", selectedContainer?.Id);

      await Fn_GetReport(
        dispatch,
        setGridData,
        "tenderData",
        "GetContainerDepartmentStatus/0/token",
        { arguList: { id: 0, formData: vformData2 } },
        true
      );
    } catch (error) {
      const errMsg = error?.response?.data?.message || error?.message || "Error saving department status.";
      toast.error(tr(errMsg));
    } finally {
      setDepartmentStatusLoading(false);
    }
  }, [isFormValid, departmentStatusLoading, selectedDepartmentId, selectedDepartmentName, departmentStatusData, startDate, endDate, actualQuantity, selectedContainer, dispatch, baseRoot]);

  function renderDepartmentStatusRectangle(value, dept, item) {
    let color = '';
    if (value === 0) color = '#dc3545'; // red
    else if (value === 1) color = '#ffc107'; // yellow
    else if (value === 2 || value === 3) color = '#28a745'; // green
    else color = '#adb5bd'; // gray for other/unknown

    const deptTitle = typeof dept === 'object' && dept ? dept.Name : dept;
  return (
      <span 
        style={{
          display: 'inline-block',
          width: 28,
          height: 18,
          borderRadius: 4,
          background: color,
          border: '2px solid #495057',
          verticalAlign: 'middle',
          boxSizing: 'border-box',
          cursor: 'pointer',
          transition: 'transform 0.2s ease',
        }} 
        title={`${deptTitle}: ${value}`}
        onClick={() => handleDepartmentStatusClick(dept, item)}
        onMouseEnter={(e) => e.target.style.transform = 'scale(1.1)'}
        onMouseLeave={(e) => e.target.style.transform = 'scale(1)'}
      ></span>
    );
  }

  // Helper to render status rectangle with color
  function renderComponentStatusRectangle(value) {
    let color = '';
    if (value === 0) color = '#dc3545'; // red
    else if (value === 1) color = '#ffc107'; // yellow
    else if (value === 2) color = '#28a745'; // green
    else color = '#adb5bd'; // gray for other/unknown
  return (
      <span 
        style={{
          display: 'inline-block',
          width: 28,
          height: 18,
          borderRadius: 4,
          background: color,
          border: '2px solid #495057',
          verticalAlign: 'middle',
          boxSizing: 'border-box',
        }}
      ></span>
    );
  }

  // Helper to get overall status for a department
  const getOverallStatus = (statusField) => {
    if (!state.DepartmentOneData || state.DepartmentOneData.length === 0) return 0;
    
    const values = state.DepartmentOneData.map(row => row[statusField]).filter(val => val !== null && val !== undefined);
    if (values.length === 0) return 0;
    
    if (values.some(val => val === 1)) return 1; // If any is in progress, overall is in progress
    if (values.every(val => val === 2)) return 2; // If all are completed, overall is completed
    if (values.every(val => val === 0)) return 0; // If all are not started, overall is not started
    
    return 1; // Default to in progress if mixed states
  };

  // Helpers for Machine Sequence display
  const toDisplayDateTime = (value) => {
    if (!value) return "";
    const str = String(value);
    if (str.includes('T')) return str.substring(0, 16).replace('T', ' ');
    return str.substring(0, 16);
  };

  const toggleMachineSequenceModal = () => {
    setMachineSequenceModalOpen(!machineSequenceModalOpen);
  };

  const handleMachineSequenceOpen = useCallback(async (row) => {
    if (!row || !row.Id) return;

    const componentName = row.ComponentName || "";
    const containerName = selectedContainer?.Name || "";
    setMachineHeaderInfo({ componentName, containerName });
    setMachineSequenceLoading(true);

    const vformData = new FormData();
    vformData.append('Id', row.Id);

    await Fn_GetReport(
      dispatch,
      setState,
      'MachineSequenceData',
      'TransferComponentsL/0/token',
      { arguList: { id: 0, formData: vformData } },
      true
    );

    setMachineSequenceLoading(false);
    setMachineSequenceModalOpen(true);
  }, [dispatch, selectedContainer]);

  // Handler for input changes in the modal
  const handleComponentDateChange = useCallback(async (idx, field, value, row) => {
    const user  = JSON.parse(localStorage.getItem('authUser'))
    setComponentEditData((prev) => ({
      ...prev,
      [idx]: {
        ...prev[idx],
        [field]: value,
      },
    }));
    
    // Convert date to SQL Server format
    const convertToSQLDateTime = (dateValue, fieldName) => {
      if (!dateValue || dateValue === '' || dateValue === 'null' || dateValue === null || dateValue === undefined) {
        return null;
      }
      
      // For datetime-local fields (Machine), use the value as is and add seconds
      if (fieldName.includes('Machine')) {
        return dateValue + ':00'; // Add seconds if not present
      }
      
      // For date fields, add time
      if (fieldName.includes('StartDate')) {
        return dateValue + ' 00:00:00'; // Start of day
      } else if (fieldName.includes('EndDate')) {
        return dateValue + ' 23:59:59'; // End of day
      }
      
      return dateValue + ' 00:00:00'; // Default
    };
    
    const vFormData = new FormData();
    vFormData.append("Id", row?.Id);
    vFormData.append("Type", field == 'WoodIssueStartDate' || field == 'WoodIssueEndDate' ? 1 : field == 'MachineStartDate' || field == 'MachineEndDate' ? 2 : field == 'ComponentStorageStartDate' || field == 'ComponentStorageEndDate' ? 3 : field == 'ComponentSandingStartDate' || field == 'ComponentSandingEndDate' ? 4 : 0);
    vFormData.append("UserId", user?.id);
    
    // Convert dates to SQL format before sending
    const sqlFormattedDate = convertToSQLDateTime(value, field);
    
    // Only append non-null values to FormData
    if (field == 'WoodIssueStartDate' || field == 'MachineStartDate' || field == 'ComponentStorageStartDate' || field == 'ComponentSandingStartDate') {
      if (sqlFormattedDate !== null) {
        vFormData.append("StartDate", sqlFormattedDate);
      }
      vFormData.append("EndDate", "");
    } else if (field == 'WoodIssueEndDate' || field == 'MachineEndDate' || field == 'ComponentStorageEndDate' || field == 'ComponentSandingEndDate') {
      vFormData.append("StartDate", "");
      if (sqlFormattedDate !== null) {
        vFormData.append("EndDate", sqlFormattedDate);
      }
    }

    await Fn_AddEditData(
      dispatch,
      setState,
      { arguList: { id: state.id, formData: vFormData } },
      'UpdateTransferComponentStatus/0/token',
      true,
      "Id",
      navigate,
      "#"
    );
    console.log(`Saving ${field} for component ${idx}:`, value);
    console.log('SQL Formatted Date:', sqlFormattedDate);
    console.log('Row data:', row);
    // Add your save API call here
  }, [dispatch, state.id, navigate]);

  // Filter components based on search term
  const getFilteredComponents = () => {
    if (!state.DepartmentOneData || !Array.isArray(state.DepartmentOneData)) return [];
    
    if (!componentsSearchTerm || !componentsSearchTerm.trim()) {
      return state.DepartmentOneData;
    }
    
    return state.DepartmentOneData.filter((component) => {
      if (!component || typeof component != "object") return false;
      
      const componentName = component.ComponentName;
      if (!componentName) return false;
      
      return componentName.toString().toLowerCase().includes(componentsSearchTerm.toLowerCase());
    });
  };

  // Prevent typing in date inputs, only allow calendar selection
  const handleDateKeyDown = (e) => {
    // Allow tab, enter, and other navigation keys but prevent typing
    if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== 'Escape') {
      e.preventDefault();
    }
  };

  // Handle actual quantity change with validation
  const handleActualQuantityChange = (e) => {
    const value = e.target.value;
    const maxAllowed = Math.max(0, (departmentStatusData?.Quantity || 0) - doneQty);
    
    if (value === '' || (parseInt(value, 10) >= 0 && parseInt(value, 10) <= maxAllowed)) {
      setActualQuantity(value);
    }
  };


  const openWoodIssueScannerPage = (woodIssueId, containerLId, compId) => {
    const params = new URLSearchParams();
    if (woodIssueId) params.set("woodIssueId", woodIssueId);
    else if (containerLId) {
      params.set("containerLId", containerLId);
      params.set("itemId", "0");
    }
    if (compId) params.set("compId", compId);
    const qs = params.toString();
    navigate(qs ? `/WoodIssueScanner?${qs}` : "/WoodIssueScanner");
  };

  // Overview Filtered Shipments + Graph Series & Options (Clickable!)
  const statusBuckets = getStatusDistribution();

  const hasOverviewFilters = Boolean(
    overviewSearch.trim() ||
    statusFilter !== "ALL" ||
    qtySizeFilter !== "ALL" ||
    stageProgressFilter !== "ALL" ||
    inspPreset !== "NEXT_1M" ||
    sortMode !== "COMPLETED_DESC"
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

  const resetOverviewFilters = () => {
    setOverviewSearch("");
    setStatusFilter("ALL");
    setQtySizeFilter("ALL");
    setStageProgressFilter("ALL");
    const win = getDynamicOneMonthWindow("NEXT_1M");
    setInspFromDate(win.from);
    setInspToDate(win.to);
    setInspPreset("NEXT_1M");
    setInspGapLocked(true);
    setSortMode("COMPLETED_DESC");
    setChartLimit(12);
  };

  const filteredOverviewContainers = useMemo(() => {
    const q = overviewSearch.trim().toLowerCase();
    const list = overviewContainers.filter((c) => {
      if (q && !String(c.ContainerNumber || "").toLowerCase().includes(q)) return false;
      const pct = Number(c.CompletionPercentage || 0);
      const stCode = pct >= 100 ? "2" : pct > 0 ? "1" : "0";
      if (statusFilter !== "ALL" && stCode !== statusFilter) return false;
      const qty = Number(c.TotalOrderQty || 0);
      if (qtySizeFilter === "SMALL" && qty >= 100) return false;
      if (qtySizeFilter === "MEDIUM" && (qty < 100 || qty > 500)) return false;
      if (qtySizeFilter === "LARGE" && qty <= 500) return false;
      const doneDepts = Number(c.CompletedDeptsCount || 0);
      const totalDepts = Number(c.TotalDeptsCount || 13);
      if (stageProgressFilter === "NONE" && doneDepts !== 0) return false;
      if (stageProgressFilter === "PARTIAL" && (doneDepts === 0 || doneDepts >= totalDepts)) return false;
      if (stageProgressFilter === "FULL" && doneDepts < totalDepts) return false;
      if (inspFromDate || inspToDate) {
        const inspStr = extractDateKey(c.InspectionDate);
        if (!inspStr) return false;
        if (inspFromDate && inspStr < inspFromDate) return false;
        if (inspToDate && inspStr > inspToDate) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortMode === "COMPLETED_DESC") return Number(b.TotalCompletedUnits || 0) - Number(a.TotalCompletedUnits || 0);
      if (sortMode === "PENDING_DESC") return Number(b.TotalPendingUnits || 0) - Number(a.TotalPendingUnits || 0);
      if (sortMode === "ORDER_DESC") return Number(b.TotalOrderQty || 0) - Number(a.TotalOrderQty || 0);
      if (sortMode === "INSP_ASC") {
        const da = a.InspectionDate ? new Date(a.InspectionDate).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.InspectionDate ? new Date(b.InspectionDate).getTime() : Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      if (sortMode === "NAME_ASC") return String(a.ContainerNumber || "").localeCompare(String(b.ContainerNumber || ""));
      return 0;
    });
  }, [overviewContainers, overviewSearch, statusFilter, qtySizeFilter, stageProgressFilter, inspFromDate, inspToDate, sortMode]);

  const topActiveShipments = useMemo(() => {
    const running = filteredOverviewContainers.filter((c) => {
      const p = Number(c.CompletionPercentage || 0);
      return p > 0 && p < 100;
    });
    const pool = statusFilter === "ALL" && inspPreset === "ALL" && !overviewSearch.trim() && qtySizeFilter === "ALL" && stageProgressFilter === "ALL" && running.length > 0
      ? running
      : filteredOverviewContainers;
    return chartLimit > 0 ? pool.slice(0, chartLimit) : pool.slice(0, 30);
  }, [filteredOverviewContainers, statusFilter, inspPreset, overviewSearch, qtySizeFilter, stageProgressFilter, chartLimit]);

  const chartTextColor = isDark ? "#e2e8f0" : "#0f172a";
  const chartMutedColor = isDark ? "#94a3b8" : "#475569";
  const chartGridColor = isDark ? "#2f2f46" : "#e2e8f0";
  const axisLineColor = isDark ? "#64748b" : "#475569";

  const topShipmentsBarOptions = useMemo(() => ({
    chart: {
      type: "bar",
      stacked: true,
      background: "transparent",
      foreColor: chartTextColor,
      toolbar: { show: false },
      events: {
        dataPointSelection: (_e, _ctx, cfg) => {
          const c = topActiveShipments[cfg.dataPointIndex];
          if (c) handleRowClick({ Id: c.ContainerMasterId, Name: c.ContainerNumber });
        },
      },
    },
    plotOptions: {
      bar: {
        horizontal: false,
        borderRadius: 0,
        columnWidth: "66%",
        dataLabels: {
          total: {
            enabled: true,
            offsetY: -4,
            formatter: (_val, opts) => {
              const c = topActiveShipments[opts?.dataPointIndex];
              return c ? `${Number(c.TotalCompletedUnits || 0).toLocaleString()}/${Number(c.TotalTargetUnits || 0).toLocaleString()}` : "";
            },
            style: { fontSize: "10px", fontWeight: 700, color: chartTextColor },
          },
        },
      },
    },
    stroke: { width: 1, colors: [isDark ? "#0f172a" : "#ffffff"] },
    colors: ["#16a34a", "#f59e0b"],
    theme: { mode: isDark ? "dark" : "light" },
    legend: { position: "top", labels: { colors: chartTextColor } },
    dataLabels: {
      enabled: true,
      formatter: (v) => (Number(v) > 0 ? Number(v).toLocaleString() : ""),
      style: { fontSize: "10px", fontWeight: 700, colors: ["#ffffff"] },
    },
    xaxis: {
      categories: topActiveShipments.map((c) => [c.ContainerNumber, `${Number(c.TotalOrderQty || 0).toLocaleString()} pcs`]),
      title: { text: tr("Shipments (Container # & Order PCS)", _uiLang), style: { color: chartMutedColor, fontSize: "12px", fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, height: 1.5 },
      axisTicks: { show: true, color: axisLineColor, height: 6 },
      labels: { style: { colors: chartTextColor, fontWeight: 600 }, rotate: 0 },
    },
    yaxis: {
      title: { text: tr("Quantity (Units)", _uiLang), style: { color: chartMutedColor, fontSize: "12px", fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, width: 1.5 },
      axisTicks: { show: true, color: axisLineColor, width: 6 },
      labels: { style: { colors: chartTextColor }, formatter: (v) => Math.round(Number(v || 0)).toLocaleString() },
    },
    grid: { borderColor: chartGridColor, strokeDashArray: 3, xaxis: { lines: { show: false } }, yaxis: { lines: { show: true } } },
    tooltip: {
      theme: isDark ? "dark" : "light",
      shared: true,
      intersect: false,
      y: {
        formatter: (v, opts) => {
          const c = topActiveShipments[opts.dataPointIndex];
          return `${Number(v || 0).toLocaleString()} units (Order: ${Number(c?.TotalOrderQty || 0).toLocaleString()} pcs • Click bar to inspect stage matrix)`;
        },
      },
    },
  }), [topActiveShipments, isDark, chartTextColor, chartMutedColor, chartGridColor, axisLineColor, handleRowClick, _uiLang]);

  // Department Status Matrix Stacked Chart (Level 2 Modal)
  const deptStageChartData = useMemo(() => {
    const items = Array.isArray(gridData) ? gridData : [];
    const depts = activeDepartments && activeDepartments.length > 0
      ? activeDepartments.map((d) => d.Name)
      : ["COMPONENTS", "ASSEMBLY", "SANDING", "POLISH", "FITTING", "QC", "PACKAGING", "DISPATCH"];

    const doneArr = [];
    const runArr = [];
    const pendArr = [];
    depts.forEach((name) => {
      let dCnt = 0;
      let rCnt = 0;
      let pCnt = 0;
      items.forEach((item) => {
        const val = item[name] !== undefined
          ? item[name]
          : item[name.toUpperCase()] !== undefined
            ? item[name.toUpperCase()]
            : item[name.toLowerCase()] !== undefined ? item[name.toLowerCase()] : 0;
        if (val === 2 || val === 3) dCnt += 1;
        else if (val === 1) rCnt += 1;
        else pCnt += 1;
      });
      doneArr.push(dCnt);
      runArr.push(rCnt);
      pendArr.push(pCnt);
    });
    return {
      categories: depts,
      series: [
        { name: "Done", data: doneArr },
        { name: "Running", data: runArr },
        { name: "Not Started", data: pendArr },
      ],
    };
  }, [gridData, activeDepartments]);

  const deptStageBarOptions = useMemo(() => ({
    chart: { type: "bar", stacked: true, background: "transparent", foreColor: chartTextColor, toolbar: { show: false } },
    plotOptions: {
      bar: {
        horizontal: false,
        columnWidth: "72%",
        borderRadius: 0,
        dataLabels: {
          total: {
            enabled: true,
            offsetY: -4,
            style: { fontSize: "10px", fontWeight: 700, color: chartTextColor },
          },
        },
      },
    },
    stroke: { width: 1, colors: [isDark ? "#0f172a" : "#ffffff"] },
    colors: ["#16a34a", "#f59e0b", "#dc2626"],
    dataLabels: {
      enabled: true,
      formatter: (v) => (Number(v) > 0 ? Number(v) : ""),
      style: { fontSize: "10px", fontWeight: 700, colors: ["#ffffff"] },
    },
    theme: { mode: isDark ? "dark" : "light" },
    xaxis: {
      categories: deptStageChartData.categories,
      title: { text: tr("Department Stages", _uiLang), style: { color: chartMutedColor, fontSize: "12px", fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, height: 1.5 },
      axisTicks: { show: true, color: axisLineColor, height: 6 },
      labels: { style: { colors: chartTextColor, fontSize: "11px", fontWeight: 600 }, rotate: -25 },
    },
    yaxis: {
      axisBorder: { show: true, color: axisLineColor, width: 1.5 },
      axisTicks: { show: true, color: axisLineColor, width: 6 },
      labels: { style: { colors: chartTextColor }, formatter: (v) => Math.round(Number(v || 0)) },
      title: { text: tr("Items Count", _uiLang), style: { color: chartMutedColor, fontSize: "12px", fontWeight: 600 } },
    },
    legend: { position: "top", labels: { colors: chartTextColor } },
    grid: { borderColor: chartGridColor, strokeDashArray: 3, xaxis: { lines: { show: false } }, yaxis: { lines: { show: true } } },
    tooltip: { theme: isDark ? "dark" : "light", shared: true, intersect: false },
  }), [deptStageChartData.categories, isDark, chartTextColor, chartMutedColor, chartGridColor, axisLineColor, _uiLang]);

  // Component Stage Chart (Level 3 Components Modal)
  const componentChartStats = useMemo(() => {
    const rows = Array.isArray(state.DepartmentOneData) ? state.DepartmentOneData : [];
    const fields = [
      { key: "IsWoodIssue", label: "Wood Issue" },
      { key: "IsMachine", label: "Machine" },
      { key: "IsComponentStorage", label: "Storage" },
      { key: "IsComponentSanding", label: "Sanding" },
    ];
    const done = [];
    const run = [];
    const pend = [];
    fields.forEach((f) => {
      let d = 0; let r = 0; let p = 0;
      rows.forEach((row) => {
        const v = Number(row[f.key] || 0);
        if (v === 2) d += 1;
        else if (v === 1) r += 1;
        else p += 1;
      });
      done.push(d);
      run.push(r);
      pend.push(p);
    });
    return {
      categories: fields.map((f) => f.label),
      series: [
        { name: "Completed", data: done },
        { name: "In Progress", data: run },
        { name: "Not Started", data: pend },
      ],
    };
  }, [state.DepartmentOneData]);

  const componentChartOptions = useMemo(() => ({
    chart: { type: "bar", stacked: true, background: "transparent", foreColor: chartTextColor, toolbar: { show: false } },
    plotOptions: {
      bar: {
        horizontal: true,
        barHeight: "76%",
        borderRadius: 0,
        dataLabels: {
          total: {
            enabled: true,
            offsetX: 6,
            style: { fontSize: "11px", fontWeight: 700, color: chartTextColor },
          },
        },
      },
    },
    stroke: { width: 1, colors: [isDark ? "#0f172a" : "#ffffff"] },
    colors: ["#16a34a", "#f59e0b", "#dc2626"],
    dataLabels: {
      enabled: true,
      formatter: (v) => (Number(v) > 0 ? Number(v) : ""),
      style: { fontSize: "11px", fontWeight: 700, colors: ["#ffffff"] },
    },
    theme: { mode: isDark ? "dark" : "light" },
    xaxis: {
      categories: componentChartStats.categories,
      title: { text: tr("Components Quantity", _uiLang), style: { color: chartMutedColor, fontSize: "12px", fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, height: 1.5 },
      axisTicks: { show: true, color: axisLineColor, height: 6 },
      labels: { style: { colors: chartTextColor }, formatter: (v) => Math.round(Number(v || 0)) },
    },
    yaxis: {
      title: { text: tr("Sub-Stages", _uiLang), style: { color: chartMutedColor, fontSize: "12px", fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, width: 1.5 },
      axisTicks: { show: true, color: axisLineColor, width: 6 },
      labels: { style: { colors: chartTextColor, fontWeight: 600 } },
    },
    legend: { position: "top", labels: { colors: chartTextColor } },
    grid: { borderColor: chartGridColor, strokeDashArray: 3, xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
    tooltip: { theme: isDark ? "dark" : "light", shared: true, intersect: false },
  }), [componentChartStats.categories, isDark, chartTextColor, chartMutedColor, chartGridColor, axisLineColor, _uiLang]);


  return (
    <div className="container-fluid">
      <style>
        {`
                    .clickable-row:hover {
                        background-color: #f8f9fa !important;
                        transform: translateY(-1px);
                        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
                    }
                    
                    .clickable-row:active {
                        background-color: #e9ecef !important;
                        transform: translateY(0);
                    }
                    
                    .clickable-row td {
                        border-color: #dee2e6;
                    }
                    
                    .status-boxes-container {
                        display: flex;
                        justify-content: center;
                        gap: 30px;
                        margin: 30px 0;
                        flex-wrap: wrap;
                    }
                    
                    .status-box {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        padding: 25px 35px;
                        border-radius: 15px;
                        cursor: pointer;
                        transition: all 0.3s ease;
                        min-width: 180px;
                        text-align: center;
                        box-shadow: 0 4px 15px rgba(0,0,0,0.1);
                        border: 3px solid transparent;
                    }
                    
                    .status-box:hover {
                        transform: translateY(-5px);
                        box-shadow: 0 8px 25px rgba(0,0,0,0.15);
                    }
                    
                    .status-box.not-started {
                        background: linear-gradient(135deg, #dc3545, #c82333);
                        color: white;
                    }
                    
                    .status-box.running {
                        background: linear-gradient(135deg, #ffc107, #e0a800);
                        color: #212529;
                    }
                    
                    .status-box.done {
                        background: linear-gradient(135deg, #28a745, #1e7e34);
                        color: white;
                    }
                    
                    .status-box-icon {
                        font-size: 48px;
                        margin-bottom: 15px;
                        opacity: 0.9;
                    }
                    
                    .status-box-title {
                        font-size: 18px;
                        font-weight: 700;
                        margin-bottom: 8px;
                        text-transform: uppercase;
                        letter-spacing: 1px;
                    }
                    
                    .progress-tracker {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 0;
                        margin: 20px 0;
                        position: relative;
                        padding: 0 20px;
                    }
                    
                    .progress-step {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        flex: 1;
                        position: relative;
                        z-index: 2;
                    }
                    
                    .progress-step:not(:last-child)::after {
                        content: '';
                        position: absolute;
                        top: 20px;
                        left: 50%;
                        width: 100%;
                        height: 3px;
                        background: linear-gradient(90deg, #e9ecef 50%, transparent 50%);
                        background-size: 8px 3px;
                        z-index: 1;
                    }
                    
                    .progress-step.completed:not(:last-child)::after {
                        background: linear-gradient(90deg, #28a745 50%, transparent 50%);
                        background-size: 8px 3px;
                    }
                    
                    .progress-step.running:not(:last-child)::after {
                        background: linear-gradient(90deg, #ffc107 50%, transparent 50%);
                        background-size: 8px 3px;
                    }
                    
                    .progress-circle {
                        width: 40px;
                        height: 40px;
                        border-radius: 50%;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 16px;
                        font-weight: bold;
                        color: white;
                        position: relative;
                        z-index: 3;
                        border: 3px solid #fff;
                        box-shadow: 0 3px 8px rgba(0,0,0,0.15);
                        transition: all 0.3s ease;
                    }
                    
                    .progress-step.not-started .progress-circle {
                        background: linear-gradient(135deg, #dc3545, #c82333);
                    }
                    
                    .progress-step.running .progress-circle {
                        background: linear-gradient(135deg, #ffc107, #e0a800);
                        animation: pulse 2s infinite;
                    }
                    
                    .progress-step.completed .progress-circle {
                        background: linear-gradient(135deg, #28a745, #1e7e34);
                    }
                    
                    .progress-step.completed .progress-circle::before {
                        content: '✓';
                        font-size: 18px;
                        font-weight: bold;
                    }
                    
                    .progress-step.running .progress-circle::before {
                        content: '⟳';
                        font-size: 18px;
                        font-weight: bold;
                    }
                    
                    .progress-step.not-started .progress-circle::before {
                        content: '○';
                        font-size: 18px;
                        font-weight: bold;
                    }
                    
                    .step-label {
                        font-size: 11px;
                        font-weight: 600;
                        text-align: center;
                        margin-top: 8px;
                        color: #495057;
                        text-transform: uppercase;
                        letter-spacing: 0.5px;
                        max-width: 100px;
                        line-height: 1.3;
                    }
                    
                    .step-status {
                        font-size: 10px;
                        font-weight: 700;
                        text-transform: uppercase;
                        margin-top: 4px;
                        letter-spacing: 0.8px;
                        padding: 2px 6px;
                        border-radius: 10px;
                        background-color: rgba(0,0,0,0.05);
                    }
                    
                    .progress-step.not-started .step-status {
                        color: #dc3545;
                        background-color: rgba(220, 53, 69, 0.1);
                    }
                    
                    .progress-step.running .step-status {
                        color: #856404;
                        background-color: rgba(255, 193, 7, 0.15);
                    }
                    
                    .progress-step.completed .step-status {
                        color: #155724;
                        background-color: rgba(40, 167, 69, 0.1);
                    }
                    
                    .step-progress {
                        font-size: 11px;
                        font-weight: 600;
                        margin-top: 3px;
                        color: #495057;
                        background-color: rgba(0,0,0,0.03);
                        padding: 2px 6px;
                        border-radius: 8px;
                        border: 1px solid rgba(0,0,0,0.05);
                    }
                    
                    .progress-step.not-started .step-progress {
                        color: #6c757d;
                        background-color: rgba(108, 117, 125, 0.1);
                    }
                    
                    .progress-step.running .step-progress {
                        color: #856404;
                        background-color: rgba(255, 193, 7, 0.1);
                        border-color: rgba(255, 193, 7, 0.2);
                    }
                    
                    .progress-step.completed .step-progress {
                        color: #155724;
                        background-color: rgba(40, 167, 69, 0.1);
                        border-color: rgba(40, 167, 69, 0.2);
                    }
                    
                    .progress-percentage {
                        font-weight: 700;
                        color: #007bff;
                    }
                    
                    .progress-step.not-started .progress-percentage {
                        color: #6c757d;
                    }
                    
                    .progress-step.running .progress-percentage {
                        color: #856404;
                    }
                    
                    .progress-step.completed .progress-percentage {
                        color: #155724;
                    }
                    
                    @keyframes pulse {
                        0% { transform: scale(1); box-shadow: 0 3px 8px rgba(0,0,0,0.15); }
                        50% { transform: scale(1.05); box-shadow: 0 5px 15px rgba(255, 193, 7, 0.3); }
                        100% { transform: scale(1); box-shadow: 0 3px 8px rgba(0,0,0,0.15); }
                    }
                    
                    .status-legend {
                        display: flex;
                        justify-content: center;
                        gap: 30px;
                        margin-bottom: 25px;
                        flex-wrap: wrap;
                        padding: 20px;
                        background: linear-gradient(135deg, #f8f9fa, #e9ecef);
                        border-radius: 12px;
                        border: 1px solid #dee2e6;
                        box-shadow: 0 2px 4px rgba(0,0,0,0.05);
                    }
                    
                    .legend-item {
                        display: flex;
                        align-items: center;
                        gap: 10px;
                        font-size: 13px;
                        font-weight: 600;
                        color: #495057;
                        padding: 8px 12px;
                        border-radius: 8px;
                        background-color: rgba(255,255,255,0.7);
                        border: 1px solid rgba(0,0,0,0.05);
                    }
                    
                    .legend-color {
                        width: 20px;
                        height: 20px;
                        border-radius: 50%;
                        border: 2px solid #fff;
                        box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                    }
                    
                    .item-row {
                        background-color: #fff;
                        border: 1px solid #e9ecef;
                        border-radius: 12px;
                        margin-bottom: 20px;
                        overflow: hidden;
                        transition: all 0.3s ease;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.05);
                    }
                    
                    .item-row:hover {
                        box-shadow: 0 6px 20px rgba(0,0,0,0.1);
                        transform: translateY(-2px);
                        border-color: #007bff;
                    }
                    
                    .item-header {
                        background: linear-gradient(135deg, #f8f9fa, #e9ecef);
                        padding: 16px 20px;
                        border-bottom: 1px solid #dee2e6;
                        position: relative;
                    }
                    
                    .item-header::before {
                        content: '';
                        position: absolute;
                        left: 0;
                        top: 0;
                        bottom: 0;
                        width: 4px;
                        background: linear-gradient(180deg, #007bff, #0056b3);
                    }
                    
                    .item-header h6 {
                        margin: 0;
                        color: #2c3e50;
                        font-weight: 700;
                        font-size: 16px;
                        display: flex;
                        align-items: center;
                    }
                    
                    .item-header h6 i {
                        margin-right: 10px;
                        color: #007bff;
                        font-size: 18px;
                    }
                    
                    .item-header p {
                        margin: 6px 0 0 0;
                        font-size: 13px;
                        color: #6c757d;
                        font-weight: 500;
                    }
                    
                    .item-progress {
                        padding: 20px;
                        background-color: #fafbfc;
                    }
                    
                    .progress-title {
                        font-size: 14px;
                        font-weight: 600;
                        color: #495057;
                        margin-bottom: 15px;
                        text-align: center;
                        text-transform: uppercase;
                        letter-spacing: 1px;
                    }
                    
                    .department-search-container {
                        margin-bottom: 25px;
                        padding: 20px;
                        background: linear-gradient(135deg, #f8f9fa, #e9ecef);
                        border-radius: 12px;
                        border: 1px solid #dee2e6;
                        box-shadow: 0 2px 4px rgba(0,0,0,0.05);
                    }
                    
                    .department-search-title {
                        font-size: 16px;
                        font-weight: 700;
                        color: #2c3e50;
                        margin-bottom: 15px;
                        display: flex;
                        align-items: center;
                    }
                    
                    .department-search-title i {
                        margin-right: 10px;
                        color: #007bff;
                    }
                    
                    .department-search-input-group {
                        position: relative;
                        max-width: 400px;
                        margin: 0 auto;
                    }
                    
                    .department-search-input {
                        width: 100%;
                        padding: 12px 45px 12px 15px;
                        border: 2px solid #dee2e6;
                        border-radius: 25px;
                        font-size: 14px;
                        font-weight: 500;
                        color: #495057;
                        background-color: #fff;
                        transition: all 0.3s ease;
                        box-shadow: 0 2px 4px rgba(0,0,0,0.05);
                    }
                    
                    .department-search-input:focus {
                        outline: none;
                        border-color: #007bff;
                        box-shadow: 0 0 0 3px rgba(0, 123, 255, 0.1);
                    }
                    
                    .department-search-clear {
                        position: absolute;
                        right: 15px;
                        top: 50%;
                        transform: translateY(-50%);
                        background: none;
                        border: none;
                        color: #6c757d;
                        cursor: pointer;
                        padding: 5px;
                        border-radius: 50%;
                        transition: all 0.3s ease;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }
                    
                    .department-search-clear:hover {
                        background-color: #e9ecef;
                        color: #495057;
                    }
                    
                    .department-search-clear i {
                        font-size: 14px;
                    }
                    
                    .search-results-info {
                        text-align: center;
                        margin-top: 10px;
                        font-size: 13px;
                        color: #6c757d;
                        font-weight: 500;
                    }
                    
                    .no-search-results {
                        text-align: center;
                        padding: 40px 20px;
                        color: #6c757d;
                    }
                    
                    .no-search-results i {
                        font-size: 48px;
                        margin-bottom: 15px;
                        color: #dee2e6;
                    }
                    
                    .no-search-results h5 {
                        margin-bottom: 10px;
                        color: #495057;
                        font-weight: 600;
                    }
                    
                    .no-search-results p {
                        margin: 0;
                        font-size: 14px;
                    }
                `}
      </style>
      <Row>
        <Col lg="12">
          <Card className="mb-3">
            <CardHeader className="d-flex flex-wrap justify-content-between align-items-center gap-2 py-2">
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <h5 className="card-title mb-0 fw-bold">{tr("Shipment Status & Production Report")}</h5>
                <Badge color={liveConnected ? "success" : "secondary"} pill style={{ fontSize: "10px" }}>
                  {liveConnected ? tr("LIVE") : "MANUAL"}
                </Badge>
              </div>
              <div className="d-flex align-items-center gap-2">
                {hasOverviewFilters && (
                  <Button color="secondary" outline size="sm" onClick={resetOverviewFilters}>{tr("\n                    Reset Filters\n                  ")}</Button>
                )}
                <Button color="primary" size="sm" onClick={() => fetchOverviewContainers(false)} disabled={overviewLoading}>
                  <i className={`fas fa-sync-alt me-1 ${overviewLoading ? "fa-spin" : ""}`}></i>{tr(" Refresh\n                ")}</Button>
              </div>
            </CardHeader>
            <CardBody className="py-2">
              {/* Comprehensive Filter Bar */}
              <Row className="g-2 mb-2 align-items-end">
                <Col xl="2" md="4" sm="6">
                  <label className="small fw-semibold text-muted mb-1">{tr("Search Container")}</label>
                  <Input
                    bsSize="sm"
                    type="text"
                    placeholder={tr("Container #...")}
                    value={overviewSearch}
                    onChange={(e) => setOverviewSearch(e.target.value)}
                  />
                </Col>
                <Col xl="2" md="4" sm="6">
                  <label className="small fw-semibold text-muted mb-1">{tr("Status")}</label>
                  <Input bsSize="sm" type="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="ALL">{tr("All Status (")}{overviewContainers.length})</option>
                    <option value="1">{tr("Running")}</option>
                    <option value="0">{tr("Not Started")}</option>
                    <option value="2">{tr("Done")}</option>
                  </Input>
                </Col>
                <Col xl="2" md="4" sm="6">
                  <label className="small fw-semibold text-muted mb-1">{tr("Order Size (PCS)")}</label>
                  <Input bsSize="sm" type="select" value={qtySizeFilter} onChange={(e) => setQtySizeFilter(e.target.value)}>
                    <option value="ALL">{tr("All Sizes")}</option>
                    <option value="SMALL">{tr("< 100 pcs")}</option>
                    <option value="MEDIUM">{tr("100 – 500 pcs")}</option>
                    <option value="LARGE">{tr("> 500 pcs")}</option>
                  </Input>
                </Col>
                <Col xl="2" md="4" sm="6">
                  <label className="small fw-semibold text-muted mb-1">{tr("Stage Progress")}</label>
                  <Input bsSize="sm" type="select" value={stageProgressFilter} onChange={(e) => setStageProgressFilter(e.target.value)}>
                    <option value="ALL">{tr("All Stages")}</option>
                    <option value="NONE">{tr("0 Stages Done")}</option>
                    <option value="PARTIAL">{tr("In Progress")}</option>
                    <option value="FULL">{tr("All Stages Done")}</option>
                  </Input>
                </Col>
                <Col xl="2" lg="3" sm="6">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <label className="small fw-semibold text-muted mb-0">{tr("Insp. From")}</label>
                    <div className="d-flex gap-1 align-items-center">
                      <button
                        type="button"
                        className={`btn btn-sm py-0 px-1 ${inspGapLocked ? "btn-primary" : "btn-outline-secondary"}`}
                        style={{ fontSize: "10px", lineHeight: 1.3 }}
                        onClick={() => setInspGapLocked((v) => !v)}
                        title={tr("Auto-keep 1-month dynamic gap between Insp. From and Insp. To")}
                      >{tr("\n                        1M Lock\n                      ")}</button>
                      <button
                        type="button"
                        className={`btn btn-sm py-0 px-1 ${inspPreset === "ALL" ? "btn-dark" : "btn-outline-secondary"}`}
                        style={{ fontSize: "10px", lineHeight: 1.3 }}
                        onClick={() => applyInspPreset("ALL")}
                        title={tr("Clear date filter to show All Dates")}
                      >{tr("\n                        All Dates\n                      ")}</button>
                    </div>
                  </div>
                  <Input bsSize="sm" type="date" value={inspFromDate} onChange={(e) => handleInspFromChange(e.target.value)} />
                </Col>
                <Col xl="2" lg="3" sm="6">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <label className="small fw-semibold text-muted mb-0">{tr("Insp. To (+1M)")}</label>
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
                  <Input bsSize="sm" type="date" value={inspToDate} onChange={(e) => handleInspToChange(e.target.value)} />
                </Col>
                <Col xl="1" md="2" sm="6">
                  <label className="small fw-semibold text-muted mb-1">{tr("Sort By")}</label>
                  <Input bsSize="sm" type="select" value={sortMode} onChange={(e) => setSortMode(e.target.value)}>
                    <option value="COMPLETED_DESC">{tr("Done ↓")}</option>
                    <option value="PENDING_DESC">{tr("Pending ↓")}</option>
                    <option value="ORDER_DESC">{tr("Order ↓")}</option>
                    <option value="INSP_ASC">{tr("Insp. Date ↑")}</option>
                    <option value="NAME_ASC">{tr("Name A→Z")}</option>
                  </Input>
                </Col>
                <Col xl="1" md="2" sm="6">
                  <label className="small fw-semibold text-muted mb-1">{tr("Chart Top")}</label>
                  <Input bsSize="sm" type="select" value={chartLimit} onChange={(e) => setChartLimit(Number(e.target.value))}>
                    <option value={12}>12</option>
                    <option value={20}>20</option>
                    <option value={30}>30</option>
                    <option value={0}>{tr("All (30)")}</option>
                  </Input>
                </Col>
              </Row>

              {/* Slim Clickable Metric Strip */}
              <div className="d-flex flex-wrap gap-2 mb-3">
                <div
                  onClick={() => setStatusFilter("ALL")}
                  className="px-3 py-1 rounded border d-flex align-items-center gap-2"
                  style={{
                    cursor: "pointer",
                    borderLeft: "4px solid #3b82f6",
                    backgroundColor: statusFilter === "ALL" ? (isDark ? "#1e293b" : "#eff6ff") : (isDark ? "#0f172a" : "#f8fafc"),
                  }}
                >
                  <span className="small text-muted fw-semibold">{tr("Showing:")}</span>
                  <strong style={{ color: "#3b82f6" }}>{overviewLoading ? "..." : filteredOverviewContainers.length} / {overviewContainers.length}</strong>
                  <span className="small text-muted">
                    ({filteredOverviewContainers.reduce((s, r) => s + Number(r.TotalOrderQty || 0), 0).toLocaleString()}{tr(" pcs • Done")}{" "}
                    {filteredOverviewContainers.reduce((s, r) => s + Number(r.TotalCompletedUnits || 0), 0).toLocaleString()} /{" "}
                    {filteredOverviewContainers.reduce((s, r) => s + Number(r.TotalTargetUnits || 0), 0).toLocaleString()})
                  </span>
                </div>
                {statusBuckets.map((status) => {
                  const codeStr = String(status.statusCode);
                  const active = statusFilter === codeStr;
                  const pcsTotal = status.rows.reduce((s, r) => s + Number(r.TotalOrderQty || 0), 0);
                  return (
                    <div
                      key={status.statusCode}
                      onClick={() => setStatusFilter((prev) => (prev === codeStr ? "ALL" : codeStr))}
                      title={`Filter ${status.name} inline`}
                      className="px-3 py-1 rounded border d-flex align-items-center gap-2"
                      style={{
                        cursor: "pointer",
                        borderLeft: `4px solid ${status.color}`,
                        backgroundColor: active ? (isDark ? "#1e293b" : "#f1f5f9") : (isDark ? "#0f172a" : "#f8fafc"),
                      }}
                    >
                      <span className="small fw-semibold text-muted">{status.name}:</span>
                      <strong style={{ color: status.color }}>{overviewLoading ? "..." : status.count}</strong>
                      <span className="small text-muted">({pcsTotal.toLocaleString()}{tr(" pcs)")}</span>
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 ms-1 text-muted"
                        title={`Open ${status.name} popup list`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStatusBoxClick(status.statusCode);
                        }}
                      >
                        <i className="fas fa-external-link-alt" style={{ fontSize: "10px" }}></i>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Interactive Clickable Graph */}
              <Row className="g-3 mb-3">
                <Col lg="12">
                  <div style={{ padding: "12px", borderRadius: "8px", backgroundColor: isDark ? "#0f172a" : "#f8fafc", border: `1px solid ${isDark ? "#334155" : "#e2e8f0"}` }}>
                    <div className="d-flex flex-wrap justify-content-between align-items-center mb-2 gap-1">
                      <div>
                        <strong className="small">{tr("Active Shipments Progress — Completed vs Pending Qty (")}{topActiveShipments.length}{tr(" shown)")}</strong>
                        <div className="text-muted" style={{ fontSize: "11px" }}>
                          <span style={{ color: "#16a34a", fontWeight: 700 }}>{tr("Green = Completed")}</span> &bull;{" "}
                          <span style={{ color: "#d97706", fontWeight: 700 }}>{tr("Amber = Pending")}</span>{tr(" • Top label = Done / Target Units\n                        ")}</div>
                      </div>
                      <small className="text-muted">{tr("Click bar for 13-stage matrix")}</small>
                    </div>
                    {topActiveShipments.length > 0 ? (
                      <ReactApexChart
                        options={topShipmentsBarOptions}
                        series={[
                          { name: "Completed Qty", data: topActiveShipments.map((c) => Number(c.TotalCompletedUnits || 0)) },
                          { name: "Pending Qty", data: topActiveShipments.map((c) => Number(c.TotalPendingUnits || 0)) },
                        ]}
                        type="bar"
                        height={340}
                      />
                    ) : (
                      <div className="text-center text-muted py-4 small">
                        {overviewLoading ? "Loading shipment progress chart..." : "No shipments match the selected filters."}
                      </div>
                    )}
                  </div>
                </Col>
              </Row>

              {/* Compact Shipments Matrix Table */}
              <div style={{ maxHeight: "420px", overflowY: "auto", border: `1px solid ${isDark ? "#334155" : "#e2e8f0"}`, borderRadius: "8px" }}>
                <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: "12.5px" }}>
                  <thead style={{ position: "sticky", top: 0, zIndex: 2, backgroundColor: isDark ? "#1e293b" : "#f1f5f9" }}>
                    <tr>
                      <th>#</th>
                      <th>{tr("Container #")}</th>
                      <th className="text-center">{tr("Items")}</th>
                      <th className="text-end">{tr("Order Qty")}</th>
                      <th>{tr("Inspection Date")}</th>
                      <th className="text-center">{tr("Stages Done")}</th>
                      <th className="text-end">{tr("Units Done")}</th>
                      <th className="text-end">{tr("Pending")}</th>
                      <th className="text-end">{tr("Target")}</th>
                      <th className="text-center">{tr("Status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOverviewContainers.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="text-center text-muted py-4">{tr("\n                          No shipments match the current filters.\n                          ")}{(inspFromDate || inspToDate) && (
                            <Button color="link" size="sm" className="ms-2 p-0" onClick={() => applyInspPreset("ALL")}>{tr("\n                              Show All Dates\n                            ")}</Button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredOverviewContainers.map((c, idx) => {
                        const pct = Number(c.CompletionPercentage || 0);
                        const stLabel = pct >= 100 ? "Done" : pct > 0 ? "Running" : "Not Started";
                        const stColor = pct >= 100 ? "success" : pct > 0 ? "warning" : "danger";
                        const inspStr = c.InspectionDate ? String(c.InspectionDate).slice(0, 10) : "-";
                        return (
                          <tr
                            key={c.ContainerMasterId || idx}
                            onClick={() => handleRowClick({ Id: c.ContainerMasterId, Name: c.ContainerNumber })}
                            style={{ cursor: "pointer" }}
                          >
                            <td className="text-muted">{idx + 1}</td>
                            <td className="fw-bold text-primary">{c.ContainerNumber}</td>
                            <td className="text-center">{Number(c.ItemCount || 0)}</td>
                            <td className="text-end fw-semibold">{Number(c.TotalOrderQty || 0).toLocaleString()}{tr(" pcs")}</td>
                            <td>{inspStr}</td>
                            <td className="text-center fw-bold">
                              {Number(c.CompletedDeptsCount || 0)} / {Number(c.TotalDeptsCount || 13)}
                            </td>
                            <td className="text-end fw-bold text-success">{Number(c.TotalCompletedUnits || 0).toLocaleString()}</td>
                            <td className="text-end fw-bold text-warning">{Number(c.TotalPendingUnits || 0).toLocaleString()}</td>
                            <td className="text-end text-muted">{Number(c.TotalTargetUnits || 0).toLocaleString()}</td>
                            <td className="text-center">
                              <Badge color={stColor} style={{ fontSize: "10.5px" }}>{stLabel}</Badge>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </Table>
              </div>
            </CardBody>
          </Card>
        </Col>
      </Row>

      {/* Modal for showing container list */}
      <Modal isOpen={modalOpen} toggle={toggleModal} size="lg" centered>
        <ModalHeader toggle={toggleModal}>
          {selectedStatus || "Unknown"}{tr(" Containers (\n          ")}{state.FillArray1 ? state.FillArray1.length : 0})
        </ModalHeader>
        <ModalBody>
          {modalLoading ? (
            <div className="text-center">
              <div className="spinner-border" role="status">
                <span className="sr-only">{tr("Loading containers...")}</span>
              </div>
              <p className="mt-2">{tr("Loading containers...")}</p>
            </div>
          ) : state.FillArray1 && state.FillArray1.length > 0 ? (
            <>
              {/* Search Bar */}
              <div className="mb-3">
                <div className="input-group">
                  <span className="input-group-text">
                    <i className="fas fa-search"></i>
                  </span>
                  <input
                    type="text"
                    className="form-control"
                    placeholder={tr("Search by container name...")}
                    value={searchTerm}
                    onChange={handleSearchChange}
                  />
                  {searchTerm && (
                    <button
                      className="btn btn-outline-secondary"
                      type="button"
                      onClick={clearSearch}
                    >
                      <i className="fas fa-times"></i>
                    </button>
                  )}
                </div>
              </div>

              <Table responsive striped>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{tr("Shipment Name")}</th>
                    <th>{tr("Status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {getCurrentItems()
                    .map((container, index) => {
                      if (!container || typeof container !== "object")
                        return null;

                      const globalIndex =
                        (currentPage - 1) * itemsPerPage + index;
                      const containerId = container.Id ?? `temp-${index}`;
                      const containerName = container.Name ?? "N/A";
                      const statusCode = container.StatusCode ?? 0;

  return (
                        <tr
                          key={containerId}
                          onClick={() => handleRowClick(container)}
                          className="clickable-row"
                          style={{ cursor: "pointer" }}
                        >
                          <td>{globalIndex + 1}</td>
                          <td>{containerName}</td>
                          <td>
                            <span
                              className={`badge bg-${getStatusBadgeColor(
                                statusCode
                              )}`}
                            >
                              {getStatusText(statusCode)}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                    .filter(Boolean)}
                </tbody>
              </Table>

              {/* No search results message */}
              {searchTerm && getFilteredItems().length === 0 && (
                <div className="text-center mt-3">
                  <p className="text-muted">
                    <i className="fas fa-search me-2"></i>{tr("\n                    No containers found matching \"")}{searchTerm || ""}"
                  </p>
                </div>
              )}

              {/* Pagination */}
              {getTotalPages() > 1 && (
                <div className="d-flex justify-content-between align-items-center mt-3">
                  <div className="text-muted">
                    {(() => {
                      const filteredItems = getFilteredItems();
                      const totalItems = filteredItems?.length ?? 0;
                      const startItem =
                        totalItems > 0
                          ? (currentPage - 1) * itemsPerPage + 1
                          : 0;
                      const endItem = Math.min(
                        currentPage * itemsPerPage,
                        totalItems
                      );

                      if (totalItems === 0) {
                        return "No containers found";
                      }

                      return `Showing ${startItem} to ${endItem} of ${totalItems} containers`;
                    })()}
                    {searchTerm && state.FillArray1 && (
                      <span className="ms-2 text-info">{tr("\n                        (filtered from ")}{state.FillArray1.length}{tr(" total)\n                      ")}</span>
                    )}
                  </div>
                  <nav aria-label={tr("Container pagination")}>
                    <ul className="pagination pagination-sm mb-0">
                      {/* Previous button */}
                      <li
                        className={`page-item ${
                          currentPage === 1 ? "disabled" : ""
                        }`}
                      >
                        <button
                          className="page-link"
                          onClick={handlePreviousPage}
                          disabled={currentPage === 1}
                        >
                          <i className="fas fa-chevron-left"></i>
                        </button>
                      </li>

                      {/* Page numbers */}
                      {Array.from(
                        { length: getTotalPages() },
                        (_, i) => i + 1
                      ).map((pageNumber) => {
                        if (
                          pageNumber === 1 ||
                          pageNumber === getTotalPages() ||
                          (pageNumber >= currentPage - 1 &&
                            pageNumber <= currentPage + 1)
                        ) {
  return (
                            <li
                              key={pageNumber}
                              className={`page-item ${
                                pageNumber === currentPage ? "active" : ""
                              }`}
                            >
                              <button
                                className="page-link"
                                onClick={() => handlePageChange(pageNumber)}
                              >
                                {pageNumber}
                              </button>
                            </li>
                          );
                        } else if (
                          pageNumber === currentPage - 2 ||
                          pageNumber === currentPage + 2
                        ) {
  return (
                            <li key={pageNumber} className="page-item disabled">
                              <span className="page-link">...</span>
                            </li>
                          );
                        }
                        return null;
                      })}

                      {/* Next button */}
                      <li
                        className={`page-item ${
                          currentPage === getTotalPages() ? "disabled" : ""
                        }`}
                      >
                        <button
                          className="page-link"
                          onClick={handleNextPage}
                          disabled={currentPage === getTotalPages()}
                        >
                          <i className="fas fa-chevron-right"></i>
                        </button>
                      </li>
                    </ul>
                  </nav>
                </div>
              )}
            </>
          ) : (
            <div className="text-center">
              <p>{tr("No containers found for this status.")}</p>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" onClick={toggleModal}>{tr("\n            Close\n          ")}</Button>
        </ModalFooter>
      </Modal>

      {/* Department Status Modal */}
      <Modal
        isOpen={departmentModalOpen}
        toggle={toggleDepartmentModal}
        size="xl"
        centered
      >
        <ModalHeader toggle={toggleDepartmentModal}>
          <div>
            <h5 className="mb-0">{tr("\n            Shipment: - ")}{selectedContainer?.Name || "Shipment"}
            </h5>
           
          </div>
        </ModalHeader>
        <ModalBody>
          {departmentModalLoading ? (
            <div className="text-center">
              <div className="spinner-border" role="status">
                <span className="sr-only">{tr("Loading department status...")}</span>
              </div>
              <p className="mt-2">{tr("Loading department status...")}</p>
            </div>
          ) : getFilteredDepartmentItems().length > 0 ? (
            <>
              <div className="mb-3 p-3 rounded" style={{ backgroundColor: isDark ? "#0f172a" : "#f8fafc", border: `1px solid ${isDark ? "#334155" : "#e2e8f0"}` }}>
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <strong className="small">{tr("Stage-Wise Item Completion Graph (Including Wood Issue Scanner Sync)")}</strong>
                  <small className="text-muted">{tr("Click any stage cell in the table below for details")}</small>
                </div>
                <ReactApexChart
                  options={deptStageBarOptions}
                  series={deptStageChartData.series}
                  type="bar"
                  height={290}
                />
              </div>
              <div className="table-responsive">
              <table className="table table-striped table-hover table-bordered align-middle">
                <thead className="table-dark">
                  <tr>
                    <th style={{ verticalAlign: 'middle', textAlign: 'center' }}>#</th>
                    <th style={{ verticalAlign: 'middle' }}>{tr("Item Name")}</th>
                    <th style={{ verticalAlign: 'middle' }}>{tr("Contract No")}</th>
                    <th style={{ verticalAlign: 'middle', textAlign: 'center' }}>{tr("Quantity")}</th>
                    {activeDepartments && activeDepartments.length > 0 ? (
                      activeDepartments.map((dept) => (
                        <th key={dept.Id} style={{ verticalAlign: 'middle', textAlign: 'center' }}>
                          {dept.Name}
                        </th>
                      ))
                    ) : (
                      <>
                        <th style={{ verticalAlign: 'middle', textAlign: 'center' }}>{tr("Components")}</th>
                        <th style={{ verticalAlign: 'middle', textAlign: 'center' }}>{tr("Assembly")}</th>
                        <th style={{ verticalAlign: 'middle', textAlign: 'center' }}>{tr("Sanding")}</th>
                        <th style={{ verticalAlign: 'middle', textAlign: 'center' }}>{tr("Polish")}</th>
                        <th style={{ verticalAlign: 'middle', textAlign: 'center' }}>{tr("Fitting")}</th>
                        <th style={{ verticalAlign: 'middle', textAlign: 'center' }}>{tr("QC")}</th>
                        <th style={{ verticalAlign: 'middle', textAlign: 'center' }}>{tr("Packaging")}</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {getFilteredDepartmentItems().map((item, index) => (
                    <tr key={index}>
                      <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>{index + 1}</td>
                      <td style={{ verticalAlign: 'middle' }}>{item.ItemName}</td>
                      <td style={{ verticalAlign: 'middle' }}>{item.ContractNo}</td>
                      <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>{item.Quantity}</td>
                      {activeDepartments && activeDepartments.length > 0 ? (
                        activeDepartments.map((dept) => {
                          const statusVal = item[dept.Name] !== undefined 
                            ? item[dept.Name] 
                            : (item[dept.Name.toUpperCase()] !== undefined 
                              ? item[dept.Name.toUpperCase()] 
                              : (item[dept.Name.toLowerCase()] !== undefined ? item[dept.Name.toLowerCase()] : 0));
  return (
                            <td key={dept.Id} style={{ verticalAlign: 'middle', textAlign: 'center' }}>
                              {renderDepartmentStatusRectangle(statusVal, dept, item)}
                            </td>
                          );
                        })
                      ) : (
                        <>
                          <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>{renderDepartmentStatusRectangle(item.COMPONENTS, 'Components',item)}</td>
                          <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>{renderDepartmentStatusRectangle(item.ASSEMBLY, 'Assembly',item)}</td>
                          <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>{renderDepartmentStatusRectangle(item.SANDING, 'Sanding',item)}</td>
                          <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>{renderDepartmentStatusRectangle(item.POLISH, 'Polish',item)}</td>
                          <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>{renderDepartmentStatusRectangle(item.FITTING, 'Fitting',item)}</td>
                          <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>{renderDepartmentStatusRectangle(item.QC, 'QC',item)}</td>
                          <td style={{ verticalAlign: 'middle', textAlign: 'center' }}>{renderDepartmentStatusRectangle(item.PACKAGING, 'Packaging',item)}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          ) : (
            <div className="no-search-results">
              <i className="fas fa-search"></i>
              <h5>{tr("No Items Found")}</h5>
              <p>{tr("\n                No items match your search criteria. Try a different search term.\n              ")}</p>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" onClick={toggleDepartmentModal}>{tr("\n            Close\n          ")}</Button>
        </ModalFooter>
      </Modal>

      {/* Department Status Modal */}
      <Modal
        isOpen={departmentStatusModalOpen}
        toggle={() => setDepartmentStatusModalOpen(false)}
        size="lg"
        centered
      >
        <ModalHeader toggle={() => setDepartmentStatusModalOpen(false)}>
          <div>
            <h5 className="mb-0">
              <i className="fas fa-chart-line me-2"></i>
              {selectedDepartmentName || 'Department Status'}{tr(" Transfer Data\n            ")}</h5>
            <small className="text-muted">{tr("\n              Done Qty: ")}{doneQty}
            </small>
          </div>
        </ModalHeader>
        <ModalBody style={{ padding: '20px' }}>
          {handoverBalance && (
            <div className="mb-3 p-2 rounded border bg-light" style={{ fontSize: '12px' }}>
              <div className="d-flex flex-wrap justify-content-between gap-2">
                <span>{tr("Order: ")}<strong>{Number(handoverBalance.OrderQty || 0)}</strong></span>
                <span>{tr("Started: ")}<strong>{Number(handoverBalance.CurrentStartedQty || 0)}</strong></span>
                <span>{tr("Ended: ")}<strong className="text-success">{Number(handoverBalance.CurrentEndedQty || 0)}</strong></span>
                <span>{tr("Running WIP: ")}<strong className="text-warning">{Number(handoverBalance.CurrentWipQty || 0)}</strong></span>
                <span>{tr("Available: ")}<strong className={Number(handoverBalance.AvailableToStartQty || 0) > 0 ? "text-success" : "text-danger"}>{Number(handoverBalance.AvailableToStartQty || 0)}</strong></span>
              </div>
              {handoverBalance.PrevDepartmentName && !handoverBalance.IsParallelStage && (
                <div className="text-muted mt-1">{tr("\n                  Prev (")}{handoverBalance.PrevDepartmentName}): {Number(handoverBalance.PrevEndedQty || 0)}{tr(" Ended (")}{Number(handoverBalance.PrevWipQty || 0)}{tr(" Running)\n                ")}</div>
              )}
              {handoverBalance.BlockingReason && (
                <div className="text-danger fw-semibold mt-1">{handoverBalance.BlockingReason}</div>
              )}
            </div>
          )}
          {state.FillArray5 && state.FillArray5.length > 0 ? (
            <div className="table-responsive">
              <table className="table table-striped table-hover" style={{ marginBottom: 0 }}>
                <thead className="table-dark">
                  <tr>
                    <th style={{ textAlign: 'center', verticalAlign: 'middle' }}>{tr("Qty")}</th>
                    <th style={{ textAlign: 'center', verticalAlign: 'middle' }}>{tr("Start Date")}</th>
                    <th style={{ textAlign: 'center', verticalAlign: 'middle' }}>{tr("End Date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.FillArray5.map((item, index) => (
                    <tr key={index}>
                      <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>
                        <span className="badge bg-primary" style={{ fontSize: '14px', padding: '8px 12px' }}>
                          {item.Qty || 'N/A'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>
                        <i className="fas fa-calendar-start me-1"></i>
                        <span style={{ fontSize: '14px', fontWeight: '500' }}>
                          {item.StartDate || 'N/A'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>
                        <i className="fas fa-calendar-check me-1"></i>
                        <span style={{ fontSize: '14px', fontWeight: '500' }}>
                          {item.EndDate || 'N/A'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-4">
              <i className="fas fa-info-circle fa-3x text-muted mb-3"></i>
              <h5>{tr("No Transfer Data Available")}</h5>
              <p className="text-muted">{tr("No transfer information found for this department.")}</p>
            </div>
          )}
        </ModalBody>
        <ModalFooter style={{ padding: '10px' }}>
          <Button color="secondary" size="sm" onClick={() => setDepartmentStatusModalOpen(false)}>{tr("\n            Close\n          ")}</Button>
        </ModalFooter>
      </Modal>

      {/* Components Department Modal */}
      <Modal
        isOpen={componentsModalOpen}
        toggle={() => setComponentsModalOpen(false)}
        size="xl"
        centered
        style={{ maxWidth: '98vw', width: '98vw' }}
      >
        <ModalHeader toggle={() => setComponentsModalOpen(false)}>
          <h4 className="mb-0">
            <i className="fas fa-cogs me-2"></i>{tr("\n            Components Department Details\n          ")}</h4>
        </ModalHeader>
        <ModalBody style={{ background: '#f8f9fb' }}>
          {componentsModalLoading ? (
            <div className="text-center" style={{ padding: '60px 20px' }}>
              <div className="spinner-border text-primary" role="status" style={{ width: '3rem', height: '3rem' }}>
                <span className="sr-only">{tr("Loading...")}</span>
              </div>
              <p className="mt-3" style={{ fontSize: '16px', color: '#495057', fontWeight: '500' }}>{tr("\n                Loading components data...\n              ")}</p>
            </div>
          ) : (
            <>
              {/* Search Section */}
              <div style={{ marginBottom: 20, padding: '15px', background: '#fff', borderRadius: 8, boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <label style={{ fontWeight: 600, fontSize: 14, color: '#495057', minWidth: 120 }}>{tr("Search Component:")}</label>
                  <input
                    type="text"
                    value={componentsSearchTerm}
                    onChange={(e) => setComponentsSearchTerm(e.target.value)}
                    placeholder={tr("Enter component name...")}
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      border: '1px solid #ced4da',
                      borderRadius: 6,
                      fontSize: 14
                    }}
                  />
                  {componentsSearchTerm && (
                    <button
                      onClick={() => setComponentsSearchTerm("")}
                      style={{
                        padding: '8px 12px',
                        background: '#6c757d',
                        color: '#fff',
                        border: 'none',
                        borderRadius: 6,
                        cursor: 'pointer'
                      }}
                    >{tr("\n                      Clear\n                    ")}</button>
                  )}
                </div>
              </div>
              
              {/* Component Stage Breakdown Graph */}
              <div style={{ marginBottom: 18, padding: 14, background: isDark ? '#0f172a' : '#fff', borderRadius: 8, boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                <div className="small fw-bold mb-1">{tr("Component Sub-Stage Breakdown (Wood Issue Synced with Scanner)")}</div>
                <ReactApexChart
                  options={componentChartOptions}
                  series={componentChartStats.series}
                  type="bar"
                  height={225}
                />
              </div>

              {/* Status Legend */}
              <div style={{ display: 'flex', gap: 24, marginBottom: 18, justifyContent: 'center', alignItems: 'center' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 18, height: 18, background: '#dc3545', borderRadius: 4, border: '2px solid #495057', display: 'inline-block', marginRight: 4 }} title={tr("Not Started")}></span>
                  <span style={{ fontSize: 13, color: '#dc3545', fontWeight: 600 }}>{tr("Not Started")}</span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 18, height: 18, background: '#ffc107', borderRadius: 4, border: '2px solid #495057', display: 'inline-block', marginRight: 4 }} title={tr("In Progress")}></span>
                  <span style={{ fontSize: 13, color: '#ffc107', fontWeight: 600 }}>{tr("In Progress")}</span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 18, height: 18, background: '#28a745', borderRadius: 4, border: '2px solid #495057', display: 'inline-block', marginRight: 4 }} title={tr("Completed")}></span>
                  <span style={{ fontSize: 13, color: '#28a745', fontWeight: 600 }}>{tr("Completed")}</span>
                </span>
              </div>
              {/* Table Section */}
              <div className="table-responsive" style={{ background: '#fff', borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.07)', padding: 18 }}>
                <table className="table align-middle text-center" style={{ marginBottom: 0, borderCollapse: 'collapse', width: '100%' }}>
                  <thead style={{ background: '#343a40', color: '#fff' }}>
                    <tr>
                      <th style={{ verticalAlign: 'middle', fontSize: 14, fontWeight: 700, border: '2px solid #adb5bd' }}>{tr("Component Name")}</th>
                      <th style={{ verticalAlign: 'middle', fontSize: 14, fontWeight: 700, border: '2px solid #adb5bd' }}>{tr("Size")}</th>
                      <th style={{ verticalAlign: 'middle', fontSize: 14, fontWeight: 700, border: '2px solid #adb5bd' }}>{tr("Image")}</th>
                      <th style={{ verticalAlign: 'middle', fontSize: 14, fontWeight: 700, border: '2px solid #adb5bd' }}>{tr("Wood Issue")}</th>
                      <th style={{ verticalAlign: 'middle', fontSize: 14, fontWeight: 700, border: '2px solid #adb5bd' }}>{tr("Machine")}</th>
                      <th style={{ verticalAlign: 'middle', fontSize: 14, fontWeight: 700, border: '2px solid #adb5bd' }}>{tr("Storage")}</th>
                      <th style={{ verticalAlign: 'middle', fontSize: 14, fontWeight: 700, border: '2px solid #adb5bd' }}>{tr("Sanding")}</th>
                    </tr>
                    {/* Overall Status Row */}
                    <tr style={{ background: '#e9ecef' }}>
                      <td style={{ verticalAlign: 'middle', fontWeight: 700, border: '2px solid #adb5bd', fontSize: 13, color: '#495057' }}>{tr("Overall Status")}</td>
                      <td style={{ verticalAlign: 'middle', border: '2px solid #adb5bd' }}>-</td>
                      <td style={{ verticalAlign: 'middle', border: '2px solid #adb5bd' }}>-</td>
                      <td style={{ verticalAlign: 'middle', border: '2px solid #adb5bd', textAlign: 'center' }}>
                        {renderComponentStatusRectangle(getOverallStatus('IsWoodIssue'))}
                      </td>
                      <td style={{ verticalAlign: 'middle', border: '2px solid #adb5bd', textAlign: 'center' }}>
                        {renderComponentStatusRectangle(getOverallStatus('IsMachine'))}
                      </td>
                      <td style={{ verticalAlign: 'middle', border: '2px solid #adb5bd', textAlign: 'center' }}>
                        {renderComponentStatusRectangle(getOverallStatus('IsComponentStorage'))}
                      </td>
                      <td style={{ verticalAlign: 'middle', border: '2px solid #adb5bd', textAlign: 'center' }}>
                        {renderComponentStatusRectangle(getOverallStatus('IsComponentSanding'))}
                      </td>
                    </tr>
                  </thead>
                  <tbody>
                    {getFilteredComponents() && getFilteredComponents().length > 0 ? (
                      getFilteredComponents().map((row, idx) => (
                        <tr key={idx} style={{ background: idx % 2 === 0 ? '#f8f9fa' : '#fff', borderBottom: '2px solid #e9ecef' }}>
                          <td style={{ verticalAlign: 'middle', fontWeight: 600, color: '#2c3e50', border: '2px solid #adb5bd' }}>{row.ComponentName}</td>
                          <td style={{ verticalAlign: 'middle', fontWeight: 500, border: '2px solid #adb5bd' }}>{row.ComponentSize}</td>
                          <td style={{ verticalAlign: 'middle', border: '2px solid #adb5bd' }}>
                            {row.ImageData ? (
                              <div style={{ width: 300, height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f4f4f4', border: '2px solid #dee2e6', borderRadius: 8, margin: '0 auto' }}>
                                <img
                                  src={`data:image/bmp;base64,${row.ImageData}`}
                                  alt={row.ComponentName}
                                  style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 6 }}
                                />
                              </div>
                            ) : (
                              <span style={{ color: '#adb5bd', fontSize: 12 }}>{tr("No Image")}</span>
                            )}
                          </td>
                          {/* WOOD ISSUE (Synced with Wood Issue Scanner when sheet exists) */}
                          <td style={{ minWidth: 210, border: '2px solid #adb5bd' }}>
                            {row.HasWoodIssueSheet ? (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                                <Badge color={row.WoodIsIssued ? 'success' : 'warning'} pill style={{ fontSize: 12 }}>
                                  {row.WoodIsIssued ? 'Issued (Scanner)' : 'Pending Scan'}
                                </Badge>
                                <div style={{ fontSize: 12, color: '#495057' }}>
                                  {row.WoodIsIssued && row.WoodIssuedDate ? toDisplayDateTime(row.WoodIssuedDate) : 'Not issued yet'}
                                </div>
                                {Number(row.WoodExcessIssueCFT || 0) > 0 && (
                                  <Badge color="danger" pill style={{ fontSize: 11 }}>{tr("\n                                    Excess CFT: ")}{Number(row.WoodExcessIssueCFT).toFixed(2)}
                                  </Badge>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openWoodIssueScannerPage(row.WoodIssueId, row.F_ContainerMasterL, row.F_ComponentMaster)}
                                  className="btn btn-outline-success btn-sm"
                                  style={{ fontSize: 11, padding: '2px 8px' }}
                                >
                                  <i className="fas fa-qrcode me-1"></i>{tr(" Open in Scanner\n                                ")}</button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '4px 0', minWidth: 180 }}>
                                  <label style={{ fontWeight: 600, fontSize: 14, minWidth: 80 }}>{tr("Start Date")}</label>
                                  <span style={{ fontSize: 14, color: '#495057', fontWeight: 500, whiteSpace: 'nowrap' }}>
                                    {row.WoodIssueStartDate ? row.WoodIssueStartDate.split('T')[0] : 'N/A'}
                                  </span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                  <label style={{ fontWeight: 600, fontSize: 14, minWidth: 80 }}>{tr("End Date")}</label>
                                  <span style={{ fontSize: 14, color: '#495057', fontWeight: 500, whiteSpace: 'nowrap' }}>
                                    {row.WoodIssueEndDate ? row.WoodIssueEndDate.split('T')[0] : 'N/A'}
                                  </span>
                                </div>
                              </div>
                            )}
                          </td>
                          {/* MACHINE */}
                          <td style={{ minWidth: 240, border: '2px solid #adb5bd' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '4px 0', minWidth: 220 }}>
                                <label style={{ fontWeight: 600, fontSize: 14, minWidth: 80 }}>{tr("Start Date")}</label>
                                <span style={{ fontSize: 14, color: '#495057', fontWeight: 500, whiteSpace: 'nowrap' }}>
                                  {row.MachineStartDate ? row.MachineStartDate.substring(0, 16) : 'N/A'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <label style={{ fontWeight: 600, fontSize: 14, minWidth: 80 }}>{tr("End Date")}</label>
                                <span style={{ fontSize: 14, color: '#495057', fontWeight: 500, whiteSpace: 'nowrap' }}>
                                  {row.MachineEndDate ? row.MachineEndDate.substring(0, 16) : 'N/A'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 6 }}>
                                <button
                                  onClick={() => handleMachineSequenceOpen(row)}
                                  style={{
                                    padding: '6px 10px',
                                    background: '#0d6efd',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: 6,
                                    cursor: 'pointer',
                                    fontSize: 12,
                                    fontWeight: 600
                                  }}
                                  title={tr("Sequence")}
                                >{tr("\n                                  Sequence\n                                ")}</button>
                              </div>
                            </div>
                          </td>
                          {/* COMPONENT STORAGE */}
                          <td style={{ minWidth: 200, border: '2px solid #adb5bd' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '4px 0', minWidth: 180 }}>
                                <label style={{ fontWeight: 600, fontSize: 14, minWidth: 80 }}>{tr("Start Date")}</label>
                                <span style={{ fontSize: 14, color: '#495057', fontWeight: 500, whiteSpace: 'nowrap' }}>
                                  {row.ComponentStorageStartDate ? row.ComponentStorageStartDate.split('T')[0] : 'N/A'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <label style={{ fontWeight: 600, fontSize: 14, minWidth: 80 }}>{tr("End Date")}</label>
                                <span style={{ fontSize: 14, color: '#495057', fontWeight: 500, whiteSpace: 'nowrap' }}>
                                  {row.ComponentStorageEndDate ? row.ComponentStorageEndDate.split('T')[0] : 'N/A'}
                                </span>
                              </div>
                            </div>
                          </td>
                          {/* COMPONENT SANDING */}
                          <td style={{ minWidth: 200, border: '2px solid #adb5bd' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '4px 0', minWidth: 180 }}>
                                <label style={{ fontWeight: 600, fontSize: 14, minWidth: 80 }}>{tr("Start Date")}</label>
                                <span style={{ fontSize: 14, color: '#495057', fontWeight: 500, whiteSpace: 'nowrap' }}>
                                  {row.ComponentSandingStartDate ? row.ComponentSandingStartDate.split('T')[0] : 'N/A'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <label style={{ fontWeight: 600, fontSize: 14, minWidth: 80 }}>{tr("End Date")}</label>
                                <span style={{ fontSize: 14, color: '#495057', fontWeight: 500, whiteSpace: 'nowrap' }}>
                                  {row.ComponentSandingEndDate ? row.ComponentSandingEndDate.split('T')[0] : 'N/A'}
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="text-center" style={{ color: '#adb5bd', fontSize: 15 }}>{tr("No data found")}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </ModalBody>
        <ModalFooter style={{ background: '#f8f9fb', borderTop: '1px solid #e9ecef' }}>
          <Button color="secondary" onClick={() => setComponentsModalOpen(false)} style={{ minWidth: 100, fontWeight: 600, fontSize: 15 }}>
            <i className="fas fa-times me-2"></i>{tr("Cancel\n          ")}</Button>
        </ModalFooter>
      </Modal>

      {/* Machine Sequence Modal (read-only) */}
      <Modal
        isOpen={machineSequenceModalOpen}
        toggle={toggleMachineSequenceModal}
        size="lg"
        centered
      >
        <ModalHeader toggle={toggleMachineSequenceModal}>
          {machineHeaderInfo.componentName || 'Component'} | {machineHeaderInfo.containerName || 'Container'}
        </ModalHeader>
        <ModalBody>
          {machineSequenceLoading ? (
            <div className="text-center">
              <div className="spinner-border" role="status">
                <span className="sr-only">{tr("Loading...")}</span>
              </div>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th style={{ textAlign: 'center' }}>#</th>
                    <th style={{ textAlign: 'left' }}>{tr("Machine Name")}</th>
                    <th style={{ textAlign: 'center' }}>{tr("Series")}</th>
                    <th style={{ textAlign: 'center' }}>{tr("Start Date")}</th>
                    <th style={{ textAlign: 'center' }}>{tr("End Date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(state.MachineSequenceData || []).length > 0 ? (
                    state.MachineSequenceData.map((seq, i) => (
                      <tr key={seq.Id || i}>
                        <td style={{ textAlign: 'center' }}>{i + 1}</td>
                        <td style={{ textAlign: 'left' }}>
                          {seq.MachineName || 'N/A'}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {seq.Series || 'N/A'}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span>{toDisplayDateTime(seq.StartDate) || 'N/A'}</span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span>{toDisplayDateTime(seq.EndDate) || 'N/A'}</span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="text-center">{tr("No machine sequence data")}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" onClick={toggleMachineSequenceModal}>{tr("Close")}</Button>
        </ModalFooter>
      </Modal>

      {/* Wood Issue Scanner Sheet Modal (when clicking WOOD ISSUE stage in Shipment Report) */}
      <Modal isOpen={woodIssueModalOpen} toggle={() => setWoodIssueModalOpen(false)} size="xl" centered>
        <ModalHeader toggle={() => setWoodIssueModalOpen(false)}>
          <i className="fas fa-qrcode text-success me-2"></i>{tr("\n          Wood Issue Scanner Sheet — ")}{woodIssueItemInfo?.ItemName || ""} ({selectedContainer?.Name || ""})
        </ModalHeader>
        <ModalBody style={{ maxHeight: "72vh", overflowY: "auto" }}>
          {woodIssueModalLoading ? (
            <div className="text-center py-4">
              <Spinner color="primary" />
              <div className="mt-2 small text-muted">{tr("Loading Wood Issue Scanner details...")}</div>
            </div>
          ) : woodIssueDetail?.header ? (
            <>
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                gap: "10px",
                padding: "12px",
                borderRadius: "8px",
                backgroundColor: isDark ? "#0f172a" : "#f8fafc",
                border: `1px solid ${isDark ? "#334155" : "#e2e8f0"}`,
                marginBottom: "14px",
                fontSize: "12px",
              }}>
                <div><span className="text-muted d-block">{tr("Sheet / Batch")}</span><strong>#{woodIssueDetail.header.Id} / {woodIssueDetail.header.BatchNo || "-"}</strong></div>
                <div><span className="text-muted d-block">{tr("Job Card")}</span><strong>{woodIssueDetail.header.JobCardInitial || "-"}</strong></div>
                <div><span className="text-muted d-block">{tr("Components Issued")}</span><strong className="text-success">{(woodIssueDetail.components || []).filter((c) => c.IsIssued).length} / {(woodIssueDetail.components || []).length}</strong></div>
                <div><span className="text-muted d-block">{tr("Final / Issue CFT")}</span><strong>{Number(woodIssueDetail.header.TotalFinalCFT || 0).toFixed(2)} / {Number(woodIssueDetail.header.TotalIssueCFT || 0).toFixed(2)}</strong></div>
                <div><span className="text-muted d-block">{tr("Excess CFT")}</span><strong className={Number(woodIssueDetail.header.TotalExcessCFT || 0) > 0 ? "text-danger" : ""}>{Number(woodIssueDetail.header.TotalExcessCFT || 0).toFixed(2)}</strong></div>
              </div>
              <Table bordered hover responsive size="sm" className="text-center align-middle" style={{ fontSize: "12px" }}>
                <thead className="table-light">
                  <tr>
                    <th>#</th>
                    <th className="text-start">{tr("Component")}</th>
                    <th>{tr("Category")}</th>
                    <th>{tr("Final Size (cm)")}</th>
                    <th>{tr("Issue Size (in)")}</th>
                    <th>{tr("Batch Qty")}</th>
                    <th>{tr("Final CFT")}</th>
                    <th>{tr("Issue CFT")}</th>
                    <th>{tr("Excess CFT")}</th>
                    <th>{tr("Status / Issued Date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(woodIssueDetail.components || []).map((comp) => (
                    <tr key={comp.Id} className={comp.IsIssued ? "table-success" : ""}>
                      <td>{comp.SNo}</td>
                      <td className="text-start fw-semibold">{comp.Description}</td>
                      <td>{comp.CategoryName || "-"}</td>
                      <td>{`${comp.L1 || 0} x ${comp.W1 || 0} x ${comp.T1 || 0}`}</td>
                      <td>{`${comp.L2 || 0} x ${comp.W2 || 0} x ${comp.T2 || 0}`}</td>
                      <td>{comp.BatchQtyIssue || comp.BatchQty || 0}</td>
                      <td>{Number(comp.FinalCFT || 0).toFixed(2)}</td>
                      <td>{Number(comp.IssueCFT || 0).toFixed(2)}</td>
                      <td className={Number(comp.ExcessIssueCFT || 0) > 0 ? "text-danger fw-bold" : ""}>
                        {Number(comp.ExcessIssueCFT || 0).toFixed(2)}
                      </td>
                      <td>
                        {comp.IsIssued ? (
                          <div>
                            <Badge color="success" pill>{tr("Issued")}</Badge>
                            <div style={{ fontSize: "10px", color: "#4b5563" }}>{comp.IssuedDate || ""}</div>
                          </div>
                        ) : (
                          <Badge color="warning" pill>{tr("Pending")}</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </>
          ) : (
            <div className="text-center text-muted py-4">{tr("No Wood Issue sheet found for this item.")}</div>
          )}
        </ModalBody>
        <ModalFooter>
          {woodIssueDetail?.header?.Id && (
            <Button color="success" size="sm" onClick={() => openWoodIssueScannerPage(woodIssueDetail.header.Id)}>
              <i className="fas fa-qrcode me-1"></i>{tr(" Open in Full Wood Issue QR Scanner\n            ")}</Button>
          )}
          <Button color="secondary" size="sm" onClick={() => setWoodIssueModalOpen(false)}>{tr("Close")}</Button>
        </ModalFooter>
      </Modal>
      <ToastContainer position="top-right" autoClose={3500} />
    </div>
  );
}

export default ContainerEntryReport;
