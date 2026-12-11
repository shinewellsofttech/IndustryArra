import React, { useState, useEffect, useMemo, useRef, useCallback, useContext } from 'react';
import {
  Row, Col, Card, CardHeader, CardBody, Modal, ModalHeader, ModalBody, ModalFooter,
  Button, Table, Spinner, Badge, Input
} from 'reactstrap';
import { useDispatch } from 'react-redux';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import swal from 'sweetalert';
import * as signalR from '@microsoft/signalr';
import ReactApexChart from 'react-apexcharts';
import * as XLSX from 'xlsx';
import { Fn_FillListData, Fn_GetReport } from '../../store/Functions';
import { API_WEB_URLS } from '../../constants/constAPI';
import { ThemeContext } from '../../context/ThemeContext';
import usePagePermissions from '../../helpers/usePagePermissions';
import { getDynamicOneMonthWindow, shiftMonthsLocalISO, extractDateKey } from '../../helpers/dateRangeUtils';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import {
  FaChartBar, FaBuilding, FaCogs, FaFolderOpen, FaList, FaListOl,
  FaQrcode, FaExternalLinkAlt, FaBoxes, FaSyncAlt, FaFileExcel,
  FaSearch, FaCheckCircle, FaSpinner, FaCircle, FaEdit, FaBroadcastTower, FaSave, FaTrash
} from 'react-icons/fa';
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";
import { AssemblyIntakeBadge, AssemblyIntakePanel } from "./AssemblyIntake";
import DeptWiseStackedChart from "./DeptWiseStackedChart";
import TransferBatchHistoryPanel from "./TransferBatchHistoryPanel";
import JobCardLineEditorModal from "./JobCardLineEditorModal";

const getProgressColor = (pct) => {
  const n = Number(pct || 0);
  if (n >= 100) return '#16a34a';
  if (n > 0) return '#f59e0b';
  return '#dc2626';
};

const getStatusMeta = (pct) => {
  const n = Number(pct || 0);
  if (n >= 100) return { key: 'DONE', label: 'Done', color: '#16a34a', badge: 'success' };
  if (n > 0) return { key: 'RUNNING', label: 'Running', color: '#f59e0b', badge: 'warning' };
  return { key: 'NOT_STARTED', label: 'Not Started', color: '#dc2626', badge: 'danger' };
};

const formatDisplayDate = (dateString) => {
  if (!dateString) return '-';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return String(dateString).slice(0, 16);
  return d.toLocaleString('en-GB', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  });
};

const ReportingShowSystem = () => {
  const { i18n: _i18nLang } = useTranslation(); const _uiLang = _i18nLang.language;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const openedQueryContainerRef = useRef(null);
  const { background } = useContext(ThemeContext);
  const isDark =
    (background?.value ||
      (typeof document !== 'undefined' ? document.body?.getAttribute('data-theme-version') : 'dark') ||
      'dark') === 'dark';

  const { canView: canViewEntry, canEdit: canEditEntry, canDelete: canDeleteEntry } = usePagePermissions('ReportingEntrySystem');
  const { canEdit: canEditShow, canDelete: canDeleteShow } = usePagePermissions('ReportingShowSystem');
  const { canEdit: canEditWoodIssue } = usePagePermissions('WoodIssueScanner');
  const canEditAny = Boolean(canEditEntry || canEditShow);
  const canDeleteAny = Boolean(canDeleteEntry || canDeleteShow);

  const [isLoading, setIsLoading] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [containers, setContainers] = useState([]);
  const [deptWiseRows, setDeptWiseRows] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [qtySizeFilter, setQtySizeFilter] = useState('ALL');
  const [stageProgressFilter, setStageProgressFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState(() => getDynamicOneMonthWindow('NEXT_1M').from);
  const [toDate, setToDate] = useState(() => getDynamicOneMonthWindow('NEXT_1M').to);
  const [inspGapLocked, setInspGapLocked] = useState(true);
  const [inspPreset, setInspPreset] = useState('NEXT_1M');
  const [sortMode, setSortMode] = useState('LATEST');
  const [chartLimit, setChartLimit] = useState(8);
  const [chartMetricMode, setChartMetricMode] = useState('REMAINING');
  const [searchQuery, setSearchQuery] = useState('');

  // Level 2: Departments Modal
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [selectedContainer, setSelectedContainer] = useState(null);
  const [departmentList, setDepartmentList] = useState([]);
  const [deptStatusFilter, setDeptStatusFilter] = useState('ALL');

  // Level 3: Department Item Details Modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [departmentItems, setDepartmentItems] = useState([]);
  const [itemSearch, setItemSearch] = useState('');
  const [itemStatusFilter, setItemStatusFilter] = useState('ALL');

  // Level 3B: Machining Items -> Component Details -> Machine Sequence Modals
  const [showMachineModal, setShowMachineModal] = useState(false);
  const [machineItems, setMachineItems] = useState([]);
  const [machineItemSearch, setMachineItemSearch] = useState('');
  const [machineItemFilter, setMachineItemFilter] = useState('ALL');
  const [showComponentModal, setShowComponentModal] = useState(false);
  const [selectedMachineItem, setSelectedMachineItem] = useState(null);
  const [componentRows, setComponentRows] = useState([]);
  const [componentSearch, setComponentSearch] = useState('');
  const [componentFilter, setComponentFilter] = useState('ALL');
  const [showSequenceModal, setShowSequenceModal] = useState(false);
  const [selectedComponent, setSelectedComponent] = useState(null);
  const [sequenceRows, setSequenceRows] = useState([]);

  // Level 4: Inline Read-Only Wood Issue Sheet Modal
  const [showWoodIssueModal, setShowWoodIssueModal] = useState(false);
  const [woodIssueLoading, setWoodIssueLoading] = useState(false);
  const [woodIssueDetail, setWoodIssueDetail] = useState(null);
  const [woodIssueContext, setWoodIssueContext] = useState(null);
  const [editingShowItem, setEditingShowItem] = useState(null);
  const [woodLineEdits, setWoodLineEdits] = useState({});
  const [jobCardEditorCtx, setJobCardEditorCtx] = useState({ isOpen: false, jobCardId: 0, containerLId: 0, componentId: 0, title: '' });

  const authUser = JSON.parse(localStorage.getItem('authUser') || '{}');
  const authUserId = authUser?.id || authUser?.UserId || 0;
  const authToken = localStorage.getItem('token') || authUser?.token || '';
  const baseRoot = (API_WEB_URLS.BASE || '').endsWith('/') ? API_WEB_URLS.BASE : `${API_WEB_URLS.BASE}/`;
  const WOOD_SCANNER_API = `${baseRoot}WoodIssueScanner/${authUserId}/token`;
  const getAuthHeaders = () => ({ headers: authToken ? { Authorization: `Bearer ${authToken}` } : {} });

  const API_URL_ByStatus = `${API_WEB_URLS.MASTER}/0/token/NewReportingByStatus`;
  const API_URL_DeptWise = `${API_WEB_URLS.MASTER}/0/token/NewReportingDeptWise`;
  const API_URL_ByContainer = `${API_WEB_URLS.MASTER}/0/token/NewReportingByContainer`;
  const API_URL_ByDepartment1 = `${API_WEB_URLS.MASTER}/0/token/NewTransferDataH`;
  const API_URL_ByTransferComponent = `${API_WEB_URLS.MASTER}/0/token/NewTransferDataComponents`;
  const API_URL_ByTransferMachine = `${API_WEB_URLS.MASTER}/0/token/TransferComponentMachineData`;

  const setListTarget = (setter) => (valOrFn) => {
    setter(prev => {
      const resolved = typeof valOrFn === 'function' ? valOrFn({ DataArray: prev }) : valOrFn;
      if (Array.isArray(resolved)) return resolved;
      if (resolved && typeof resolved === 'object') {
        const firstKey = Object.keys(resolved).find(k => Array.isArray(resolved[k]));
        return firstKey ? resolved[firstKey] : [];
      }
      return [];
    });
  };

  const fetchAllContainers = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const [list, dwList] = await Promise.all([
        Fn_FillListData(
          dispatch,
          setListTarget(setContainers),
          'ContainerArray',
          `${API_URL_ByStatus}/Id/0`
        ),
        Fn_FillListData(
          dispatch,
          setListTarget(setDeptWiseRows),
          'DeptWiseArray',
          `${API_URL_DeptWise}/Id/0`
        ).catch(() => [])
      ]);
      if (Array.isArray(list)) setContainers(list);
      if (Array.isArray(dwList)) setDeptWiseRows(dwList);
      setLastUpdated(new Date());
    } catch (err) {
      if (!silent) toast.error(tr("Failed to load shipments."));
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [dispatch, API_URL_ByStatus, API_URL_DeptWise]);

  const loadDepartmentsForContainer = useCallback(async (containerId) => {
    const list = await Fn_FillListData(
      dispatch,
      setListTarget(setDepartmentList),
      'DepartmentArray',
      `${API_URL_ByContainer}/Id/${containerId}`
    );
    if (Array.isArray(list)) setDepartmentList(list);
  }, [dispatch, API_URL_ByContainer]);

  const loadDepartmentItems = useCallback(async (containerId, dept) => {
    if (dept.IsMachineTracking === true || dept.IsMachineTracking === 1 || dept.DepartmentId === 1) {
      const list = await Fn_FillListData(
        dispatch,
        setListTarget(setMachineItems),
        'MachineDepartmentData',
        `${API_URL_ByDepartment1}/Id/${dept.F_ContainerMaster || containerId}`
      );
      if (Array.isArray(list)) setMachineItems(list);
    } else {
      const vformData = new FormData();
      vformData.append('F_ContainerMaster', containerId);
      vformData.append('DepartmentId', dept.DepartmentId);
      const list = await Fn_GetReport(
        dispatch,
        setListTarget(setDepartmentItems),
        'DepartmentWiseData',
        'GetTransferDataByDepartment/0/token',
        { arguList: { id: 0, formData: vformData } },
        true
      );
      if (Array.isArray(list)) setDepartmentItems(list);
    }
  }, [dispatch, API_URL_ByDepartment1]);

  useEffect(() => {
    fetchAllContainers();
  }, [fetchAllContainers]);

  const activeRefreshRef = useRef(null);
  useEffect(() => {
    activeRefreshRef.current = async () => {
      await fetchAllContainers(true);
      if (showDeptModal && selectedContainer?.ContainerMasterId) {
        await loadDepartmentsForContainer(selectedContainer.ContainerMasterId);
      }
      if ((showItemModal || showMachineModal) && selectedContainer?.ContainerMasterId && selectedDepartment) {
        await loadDepartmentItems(selectedContainer.ContainerMasterId, selectedDepartment);
      }
    };
  }, [fetchAllContainers, showDeptModal, showItemModal, showMachineModal, selectedContainer, selectedDepartment, loadDepartmentsForContainer, loadDepartmentItems]);

  // Real-time SignalR sync
  useEffect(() => {
    const hubBase = (API_WEB_URLS.BASE || '').replace(/\/api\/V1\/?$/i, '');
    if (!hubBase) return;
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(`${hubBase}/qrScannerHub`)
      .withAutomaticReconnect()
      .build();

    let timer = null;
    const scheduleReload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        activeRefreshRef.current?.().catch(() => {});
      }, 450);
    };

    connection.on('ReceiveWoodIssueUpdate', scheduleReload);
    connection.on('ReceiveUpdate', scheduleReload);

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

  // KPI & Status Counts
  const stats = useMemo(() => {
    const all = Array.isArray(containers) ? containers : [];
    const notStarted = all.filter(c => Number(c.CompletionPercentage || 0) === 0);
    const running = all.filter(c => {
      const p = Number(c.CompletionPercentage || 0);
      return p > 0 && p < 100;
    });
    const done = all.filter(c => Number(c.CompletionPercentage || 0) >= 100);
    const totalOrderQty = all.reduce((sum, c) => sum + Number(c.TotalOrderQty || 0), 0);
    const notStartedOrderQty = notStarted.reduce((sum, c) => sum + Number(c.TotalOrderQty || 0), 0);
    const runningOrderQty = running.reduce((sum, c) => sum + Number(c.TotalOrderQty || 0), 0);
    const doneOrderQty = done.reduce((sum, c) => sum + Number(c.TotalOrderQty || 0), 0);
    const totalCompleted = all.reduce((sum, c) => sum + Number(c.TotalCompletedUnits || 0), 0);
    const totalTarget = all.reduce((sum, c) => sum + Number(c.TotalTargetUnits || 0), 0);
    const totalPending = all.reduce((sum, c) => sum + Number(c.TotalPendingUnits || 0), 0);
    return {
      total: all.length,
      notStartedCount: notStarted.length,
      runningCount: running.length,
      doneCount: done.length,
      totalOrderQty,
      notStartedOrderQty,
      runningOrderQty,
      doneOrderQty,
      totalCompleted,
      totalTarget,
      totalPending,
      runningList: running
    };
  }, [containers]);

  const handleInspFromChange = (val) => {
    setFromDate(val);
    if (!val) {
      if (inspGapLocked) setToDate('');
      setInspPreset('ALL');
      return;
    }
    setInspPreset('CUSTOM');
    if (inspGapLocked || !toDate || toDate < val) {
      setToDate(shiftMonthsLocalISO(val, 1));
    }
  };

  const handleInspToChange = (val) => {
    setToDate(val);
    if (!val) {
      if (inspGapLocked) setFromDate('');
      setInspPreset('ALL');
      return;
    }
    setInspPreset('CUSTOM');
    if (inspGapLocked || !fromDate || fromDate > val) {
      setFromDate(shiftMonthsLocalISO(val, -1));
    }
  };

  const applyInspPreset = (preset) => {
    setInspPreset(preset);
    const { from, to } = getDynamicOneMonthWindow(preset);
    setFromDate(from);
    setToDate(to);
  };

  const filteredContainers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    let list = (Array.isArray(containers) ? containers : []).filter(c => {
      const pct = Number(c.CompletionPercentage || 0);
      const orderQty = Number(c.TotalOrderQty || 0);
      const pendingUnits = Number(c.TotalPendingUnits || 0);
      const doneDepts = Number(c.CompletedDeptsCount || 0);

      if (statusFilter === 'NOT_STARTED' && pct !== 0) return false;
      if (statusFilter === 'RUNNING' && (pct <= 0 || pct >= 100)) return false;
      if (statusFilter === 'DONE' && pct < 100) return false;

      if (qtySizeFilter === 'SMALL' && orderQty >= 50) return false;
      if (qtySizeFilter === 'MEDIUM' && (orderQty < 50 || orderQty > 200)) return false;
      if (qtySizeFilter === 'LARGE' && orderQty <= 200) return false;

      if (stageProgressFilter === 'HAS_PENDING' && pendingUnits <= 0) return false;
      if (stageProgressFilter === 'ZERO_STAGES' && doneDepts !== 0) return false;
      if (stageProgressFilter === 'ACTIVE_STAGES' && doneDepts === 0) return false;
      if (stageProgressFilter === 'NEAR_DONE' && doneDepts < 10) return false;

      if (fromDate || toDate) {
        const inspKey = extractDateKey(c.InspectionDate);
        if (!inspKey) return false;
        if (fromDate && inspKey < fromDate) return false;
        if (toDate && inspKey > toDate) return false;
      }

      if (q && !String(c.ContainerNumber || '').toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortMode === 'DONE_DESC') {
      list = [...list].sort((a, b) => Number(b.TotalCompletedUnits || 0) - Number(a.TotalCompletedUnits || 0));
    } else if (sortMode === 'DONE_ASC') {
      list = [...list].sort((a, b) => Number(a.TotalCompletedUnits || 0) - Number(b.TotalCompletedUnits || 0));
    } else if (sortMode === 'PENDING_DESC') {
      list = [...list].sort((a, b) => Number(b.TotalPendingUnits || 0) - Number(a.TotalPendingUnits || 0));
    } else if (sortMode === 'ORDER_DESC') {
      list = [...list].sort((a, b) => Number(b.TotalOrderQty || 0) - Number(a.TotalOrderQty || 0));
    } else if (sortMode === 'STAGES_DESC') {
      list = [...list].sort((a, b) => Number(b.CompletedDeptsCount || 0) - Number(a.CompletedDeptsCount || 0));
    } else if (sortMode === 'NAME_ASC') {
      list = [...list].sort((a, b) => String(a.ContainerNumber || '').localeCompare(String(b.ContainerNumber || '')));
    }
    return list;
  }, [containers, statusFilter, qtySizeFilter, stageProgressFilter, fromDate, toDate, searchQuery, sortMode]);

  const hasActiveFilters = statusFilter !== 'ALL' || qtySizeFilter !== 'ALL' || stageProgressFilter !== 'ALL' || inspPreset !== 'NEXT_1M' || !!searchQuery.trim() || sortMode !== 'LATEST';

  const resetAllFilters = () => {
    setStatusFilter('ALL');
    setQtySizeFilter('ALL');
    setStageProgressFilter('ALL');
    const win = getDynamicOneMonthWindow('NEXT_1M');
    setFromDate(win.from);
    setToDate(win.to);
    setInspPreset('NEXT_1M');
    setInspGapLocked(true);
    setSearchQuery('');
    setSortMode('LATEST');
  };

  const topChartContainers = useMemo(() => {
    const remainingByContainer = {};
    (Array.isArray(deptWiseRows) ? deptWiseRows : []).forEach(r => {
      if (r.RowType !== 'DATA' || r.BucketKey === 'NOT_STARTED') return;
      const cid = Number(r.ContainerMasterId || 0);
      if (!cid) return;
      const rem = Math.max(0, Number(r.TotalOrderQty || 0) - Number(r.Pieces || 0));
      remainingByContainer[cid] = (remainingByContainer[cid] || 0) + rem;
    });

    const pool = hasActiveFilters ? filteredContainers : (stats.runningList.length > 0 ? stats.runningList : filteredContainers);
    const activeChartPool = pool.filter(c => {
      if (!(Number(c.TotalOrderQty || 0) > 0 && Number(c.CompletionPercentage || 0) > 0)) return false;
      if (chartMetricMode === 'REMAINING') {
        return Number(remainingByContainer[Number(c.ContainerMasterId)] || 0) > 0;
      }
      return true;
    });
    const limit = chartLimit === 'ALL' ? activeChartPool.length : Number(chartLimit || 8);
    if (hasActiveFilters && sortMode !== 'LATEST') {
      return activeChartPool.slice(0, limit);
    }
    return [...activeChartPool]
      .sort((a, b) => {
        if (chartMetricMode === 'REMAINING') {
          return Number(remainingByContainer[Number(b.ContainerMasterId)] || 0) - Number(remainingByContainer[Number(a.ContainerMasterId)] || 0);
        }
        return Number(b.TotalOrderQty || 0) - Number(a.TotalOrderQty || 0);
      })
      .slice(0, limit);
  }, [hasActiveFilters, filteredContainers, stats.runningList, deptWiseRows, chartMetricMode, chartLimit, sortMode]);

  const filteredDepartments = useMemo(() => {
    return (departmentList || []).filter(d => {
      const pct = Number(d.CompletionPercentage || 0);
      if (deptStatusFilter === 'DONE' && pct < 100) return false;
      if (deptStatusFilter === 'IN_PROGRESS' && (pct <= 0 || pct >= 100)) return false;
      if (deptStatusFilter === 'NOT_STARTED' && pct > 0) return false;
      return true;
    });
  }, [departmentList, deptStatusFilter]);

  const filteredMachineItems = useMemo(() => {
    const q = machineItemSearch.trim().toLowerCase();
    return (machineItems || []).filter(it => {
      const machPct = Number(it.MachiningPct || 0);
      if (machineItemFilter === 'DONE' && machPct < 100) return false;
      if (machineItemFilter === 'RUNNING' && (machPct <= 0 || machPct >= 100)) return false;
      if (machineItemFilter === 'NOT_STARTED' && machPct > 0) return false;
      if (q && !String(it.ItemCode || '').toLowerCase().includes(q) && !String(it.ItemName || '').toLowerCase().includes(q) && !String(it.ContractNo || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [machineItems, machineItemSearch, machineItemFilter]);

  const handleContainerClick = async (container) => {
    if (!container?.ContainerMasterId) return;
    setSelectedContainer(container);
    setDepartmentList([]);
    setShowDeptModal(true);
    setIsLoading(true);
    try {
      await loadDepartmentsForContainer(container.ContainerMasterId);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search || '');
    const targetId = params.get('containerId');
    if (!targetId || !containers.length || openedQueryContainerRef.current === targetId) return;
    const match = containers.find(c => String(c.ContainerMasterId) === String(targetId));
    if (!match) return;
    openedQueryContainerRef.current = targetId;
    setSelectedContainer(match);
    setDepartmentList([]);
    setShowDeptModal(true);
    loadDepartmentsForContainer(match.ContainerMasterId).catch(() => {});
  }, [location.search, containers, loadDepartmentsForContainer]);

  const handleDepartmentClick = async (dept) => {
    if (!dept || !selectedContainer?.ContainerMasterId) return;
    setSelectedDepartment(dept);
    setItemSearch('');
    setIsLoading(true);
    try {
      await loadDepartmentItems(selectedContainer.ContainerMasterId, dept);
      if (dept.IsMachineTracking === true || dept.IsMachineTracking === 1 || dept.DepartmentId === 1) {
        setShowMachineModal(true);
      } else {
        setShowItemModal(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenMachineItem = async (item) => {
    setSelectedMachineItem(item);
    setComponentSearch('');
    setComponentFilter('ALL');
    setComponentRows([]);
    setIsLoading(true);
    try {
      const list = await Fn_FillListData(
        dispatch,
        setListTarget(setComponentRows),
        'ComponentDetailsData',
        `${API_URL_ByTransferComponent}/Id/${item.Id}`
      );
      if (Array.isArray(list)) setComponentRows(list);
      setShowComponentModal(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenSequence = async (comp) => {
    setSelectedComponent(comp);
    setSequenceRows([]);
    setIsLoading(true);
    try {
      const list = await Fn_FillListData(
        dispatch,
        setListTarget(setSequenceRows),
        'ComponentMachineData',
        `${API_URL_ByTransferMachine}/Id/${comp.Id}`
      );
      if (Array.isArray(list)) setSequenceRows(list);
      setShowSequenceModal(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenWoodIssueSheet = async (item) => {
    const woodIssueId = Number(item?.WoodIssueId || 0);
    const containerLId = Number(item?.F_ContainerMasterL || 0);
    const itemId = Number(item?.F_ItemMaster || 0);
    setWoodIssueContext(item);
    setWoodIssueDetail(null);
    setShowWoodIssueModal(true);
    setWoodIssueLoading(true);
    try {
      const url = woodIssueId > 0
        ? `${WOOD_SCANNER_API}/GetDetails/${woodIssueId}`
        : `${WOOD_SCANNER_API}/GetDetailsByContainerItem/${containerLId}/${itemId}`;
      const res = await axios.get(url, getAuthHeaders());
      if (res.data?.success && res.data?.data) {
        setWoodIssueDetail(res.data.data);
        const wMap = {};
        (res.data.data.components || []).forEach((c) => {
          wMap[c.Id] = {
            BatchQtyIssue: String(c.BatchQtyIssue ?? c.BatchQty ?? 0),
            IssuedDate: c.IssuedDate ? String(c.IssuedDate).replace(' ', 'T').substring(0, 16) : '',
            IsIssued: Boolean(c.IsIssued)
          };
        });
        setWoodLineEdits(wMap);
      } else {
        toast.info(tr("No Wood Issue sheet found for this item."));
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load Wood Issue details.');
    } finally {
      setWoodIssueLoading(false);
    }
  };

  const handleShowComponentStageDate = async (compId, field, value, isDateTime = false) => {
    setIsLoading(true);
    try {
      setComponentRows((prev) => prev.map((c) => (c.Id === compId ? { ...c, [field]: value || null } : c)));
      const ssmsValue = value
        ? (isDateTime ? (value.length === 16 ? `${value}:00` : value) : (value.includes('T') ? `${value}:00` : `${value}T00:00:00`))
        : '';
      const fd = new FormData();
      fd.append('Id', compId);
      fd.append('StageField', field);
      if (ssmsValue) fd.append('NewDate', ssmsValue);
      const res = await axios.post(`${baseRoot}UpdateTransferDate/ComponentStageDate/${authUserId || 0}/token`, fd, getAuthHeaders());
      if (res?.data?.success) {
        if (selectedMachineItem?.Id) {
          const list = await Fn_FillListData(dispatch, setListTarget(setComponentRows), 'ComponentDetailsData', `${API_URL_ByTransferComponent}/Id/${selectedMachineItem.Id}`);
          if (Array.isArray(list)) setComponentRows(list);
        }
        await activeRefreshRef.current?.();
        toast.success(tr(ssmsValue ? 'Date updated.' : 'Date cleared.'));
      } else {
        toast.error(tr(res?.data?.message || 'Failed to update date.'));
      }
    } catch (err) {
      toast.error(tr(err?.response?.data?.message || 'Failed to update date.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleShowSequenceDate = async (machineId, field, value) => {
    setIsLoading(true);
    try {
      setSequenceRows((prev) => prev.map((m) => (m.Id === machineId ? { ...m, [field]: value || null } : m)));
      const ssmsValue = value ? (value.length === 16 ? `${value}:00` : value) : '';
      const fd = new FormData();
      fd.append('Id', machineId);
      fd.append('Type', field === 'StartDate' ? 1 : 2);
      if (ssmsValue) fd.append('NewDate', ssmsValue);
      fd.append('F_TransferComponentsL', selectedComponent?.Id || 0);
      await axios.post(`${baseRoot}UpdateTransferDate/0/token`, fd, getAuthHeaders());
      if (selectedComponent?.Id) {
        const list = await Fn_FillListData(dispatch, setListTarget(setSequenceRows), 'ComponentMachineData', `${API_URL_ByTransferMachine}/Id/${selectedComponent.Id}`);
        if (Array.isArray(list)) setSequenceRows(list);
      }
      if (selectedMachineItem?.Id) {
        const list2 = await Fn_FillListData(dispatch, setListTarget(setComponentRows), 'ComponentDetailsData', `${API_URL_ByTransferComponent}/Id/${selectedMachineItem.Id}`);
        if (Array.isArray(list2)) setComponentRows(list2);
      }
      await activeRefreshRef.current?.();
      toast.success(tr(ssmsValue ? 'Machine date updated.' : 'Machine date cleared.'));
    } catch (err) {
      toast.error(tr(err?.response?.data?.message || 'Failed to update machine date.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearAllShowSequence = async () => {
    if (!selectedComponent?.Id) return;
    const confirmed = await swal({
      title: tr('Clear All Sequence Dates?'),
      text: tr(`Reset all machine Start & End dates for ${selectedComponent.ComponentName || 'this component'}?`),
      icon: 'warning',
      buttons: [tr('Cancel'), tr('Yes, Clear All')],
      dangerMode: true
    });
    if (!confirmed) return;

    setIsLoading(true);
    try {
      const fd = new FormData();
      fd.append('F_TransferComponentsL', selectedComponent.Id);
      const res = await axios.post(`${baseRoot}UpdateTransferDate/ClearSequence/${authUserId || 0}/token`, fd, getAuthHeaders());
      if (res?.data?.success) {
        setSequenceRows((prev) => prev.map((m) => ({ ...m, StartDate: null, EndDate: null })));
        if (selectedComponent?.Id) {
          const list = await Fn_FillListData(dispatch, setListTarget(setSequenceRows), 'ComponentMachineData', `${API_URL_ByTransferMachine}/Id/${selectedComponent.Id}`);
          if (Array.isArray(list)) setSequenceRows(list);
        }
        if (selectedMachineItem?.Id) {
          const list2 = await Fn_FillListData(dispatch, setListTarget(setComponentRows), 'ComponentDetailsData', `${API_URL_ByTransferComponent}/Id/${selectedMachineItem.Id}`);
          if (Array.isArray(list2)) setComponentRows(list2);
        }
        await activeRefreshRef.current?.();
        toast.success(tr(res.data.message || 'All sequence dates cleared.'));
      } else {
        toast.error(tr(res?.data?.message || 'Failed to clear sequence.'));
      }
    } catch (err) {
      toast.error(tr(err?.response?.data?.message || 'Failed to clear sequence.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleShowWoodLineSave = async (comp) => {
    if (!canEditWoodIssue && !canEditAny) return;
    const d = woodLineEdits[comp.Id] || {};
    try {
      const res = await axios.post(`${WOOD_SCANNER_API}/UpdateLine`, {
        WoodIssueComponentId: comp.Id,
        BatchQtyIssue: d.BatchQtyIssue !== '' ? Number(d.BatchQtyIssue) : null,
        IsIssued: Boolean(d.IsIssued),
        IssuedDate: d.IssuedDate ? (d.IssuedDate.length === 16 ? `${d.IssuedDate}:00` : d.IssuedDate) : null,
        UserId: Number(authUserId) || 0
      }, getAuthHeaders());
      if (res.data?.success) {
        const updated = res.data.data || {};
        setWoodIssueDetail((prev) => prev ? ({
          ...prev,
          components: (prev.components || []).map((c) => (c.Id === comp.Id ? { ...c, BatchQtyIssue: updated.BatchQtyIssue ?? d.BatchQtyIssue, IsIssued: updated.IsIssued ? 1 : 0, IssuedDate: updated.IssuedDate || null } : c))
        }) : prev);
        await activeRefreshRef.current?.();
        toast.success(tr(res.data.message || 'Wood Issue updated.'));
      }
    } catch (err) {
      toast.error(tr(err?.response?.data?.message || 'Failed to update Wood Issue line.'));
    }
  };

  const openWoodIssueScannerPage = (woodIssueId, containerLId, itemId, compId) => {
    const params = new URLSearchParams();
    if (woodIssueId) params.set('woodIssueId', woodIssueId);
    else if (containerLId && itemId) {
      params.set('containerLId', containerLId);
      params.set('itemId', itemId);
    }
    if (compId) params.set('compId', compId);
    const qs = params.toString();
    navigate(qs ? `/WoodIssueScanner?${qs}` : '/WoodIssueScanner');
  };

  const handleExportContainers = () => {
    if (!filteredContainers.length) {
      toast.info(tr("No rows to export."));
      return;
    }
    const rows = filteredContainers.map((c, idx) => ({
      SNo: idx + 1,
      ContainerNumber: c.ContainerNumber,
      Items: Number(c.ItemCount || 0),
      OrderQty: Number(c.TotalOrderQty || 0),
      InspectionDate: c.InspectionDate ? formatDisplayDate(c.InspectionDate).slice(0, 10) : '-',
      StagesDone: `${Number(c.CompletedDeptsCount || 0)}/${Number(c.TotalDeptsCount || 13)}`,
      CompletedQty: Number(c.TotalCompletedUnits || 0),
      PendingQty: Number(c.TotalPendingUnits || 0),
      TargetQty: Number(c.TotalTargetUnits || 0),
      Status: getStatusMeta(c.CompletionPercentage).label
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Shipments');
    XLSX.writeFile(wb, `Reporting_Show_Summary_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // ApexCharts Options
  const textColor = isDark ? '#e2e8f0' : '#0f172a';
  const mutedTextColor = isDark ? '#94a3b8' : '#475569';
  const gridColor = isDark ? '#2f2f46' : '#e2e8f0';
  const axisLineColor = isDark ? '#64748b' : '#475569';

  const deptBarOptions = useMemo(() => ({
    chart: {
      type: 'bar',
      stacked: true,
      background: 'transparent',
      foreColor: textColor,
      toolbar: { show: false },
      events: {
        dataPointSelection: (_e, _ctx, cfg) => {
          const dept = departmentList[cfg.dataPointIndex];
          if (dept) handleDepartmentClick(dept);
        }
      }
    },
    plotOptions: {
      bar: {
        horizontal: false,
        borderRadius: 0,
        columnWidth: '68%',
        dataLabels: {
          total: {
            enabled: true,
            offsetY: -4,
            formatter: (_val, opts) => {
              const d = departmentList[opts?.dataPointIndex];
              return d ? `${Number(d.CompletedUnits || 0).toLocaleString()}/${Number(d.TargetUnits || 0).toLocaleString()}` : '';
            },
            style: { fontSize: '10px', fontWeight: 700, color: textColor }
          }
        }
      }
    },
    stroke: { width: 1, colors: [isDark ? '#161626' : '#ffffff'] },
    colors: ['#16a34a', '#f59e0b'],
    theme: { mode: isDark ? 'dark' : 'light' },
    legend: { position: 'top', labels: { colors: textColor } },
    dataLabels: {
      enabled: true,
      formatter: (val) => (Number(val) > 0 ? Number(val).toLocaleString() : ''),
      style: { fontSize: '10px', fontWeight: 700, colors: ['#ffffff'] }
    },
    xaxis: {
      categories: departmentList.map(d => `#${d.Sequence || '-'} ${d.DepartmentName}`),
      title: { text: tr("Production Stages (Sequence 1 → 13)"), style: { color: mutedTextColor, fontSize: '12px', fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, height: 1.5 },
      axisTicks: { show: true, color: axisLineColor, height: 6 },
      labels: { style: { colors: textColor, fontWeight: 600, fontSize: '11px' }, rotate: -32 }
    },
    yaxis: {
      title: { text: tr("Quantity (PCS / Comp)"), style: { color: mutedTextColor, fontSize: '12px', fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, width: 1.5 },
      axisTicks: { show: true, color: axisLineColor, width: 6 },
      labels: { style: { colors: textColor }, formatter: (v) => Math.round(Number(v || 0)).toLocaleString() }
    },
    grid: { borderColor: gridColor, strokeDashArray: 3, xaxis: { lines: { show: false } }, yaxis: { lines: { show: true } } },
    tooltip: {
      theme: isDark ? 'dark' : 'light',
      shared: true,
      intersect: false,
      y: {
        formatter: (val, opts) => {
          const dept = departmentList[opts.dataPointIndex];
          return `${Number(val || 0).toLocaleString()} ${dept?.UnitLabel || 'qty'} (Click bar for item details)`;
        }
      }
    }
  }), [departmentList, isDark, textColor, mutedTextColor, gridColor, _uiLang]); // eslint-disable-line react-hooks/exhaustive-deps

  const isWoodIssueDept = selectedDepartment?.PlanningStageKey === 'WoodIssue' || selectedDepartment?.DepartmentId === 8;

  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return (departmentItems || []).filter(item => {
      const hasWoodSheet = isWoodIssueDept && Number(item.WoodIssueId || 0) > 0 && (Number(item.WoodIssuedComponents || 0) > 0 || Number(item.ReportQty || 0) === 0);
      const doneVal = hasWoodSheet ? Number(item.WoodIssuedComponents || 0) : Number(item.ReportQty || 0);
      const totalVal = hasWoodSheet ? Number(item.WoodTotalComponents || 0) : Number(item.Quantity || 0);
      const pct = totalVal > 0 ? (doneVal * 100) / totalVal : 0;
      if (itemStatusFilter === 'DONE' && pct < 100) return false;
      if (itemStatusFilter === 'IN_PROGRESS' && (pct <= 0 || pct >= 100)) return false;
      if (itemStatusFilter === 'NOT_STARTED' && pct > 0) return false;
      if (!q) return true;
      return (
        String(item.ItemCode || '').toLowerCase().includes(q) ||
        String(item.ItemName || '').toLowerCase().includes(q) ||
        String(item.JobCardInitial || '').toLowerCase().includes(q)
      );
    });
  }, [departmentItems, itemSearch, itemStatusFilter, isWoodIssueDept]);

  const itemComparisonChartOptions = useMemo(() => ({
    chart: {
      type: 'bar',
      stacked: true,
      background: 'transparent',
      foreColor: textColor,
      toolbar: { show: false },
      events: {
        dataPointSelection: (_e, _ctx, cfg) => {
          const item = filteredItems[cfg.dataPointIndex];
          if (item && isWoodIssueDept && Number(item.WoodIssueId || 0) > 0) {
            handleOpenWoodIssueSheet(item);
          }
        }
      }
    },
    plotOptions: {
      bar: {
        horizontal: false,
        borderRadius: 0,
        columnWidth: '68%',
        dataLabels: {
          total: {
            enabled: true,
            offsetY: -4,
            style: { fontSize: '10px', fontWeight: 700, color: textColor }
          }
        }
      }
    },
    stroke: { width: 1, colors: [isDark ? '#161626' : '#ffffff'] },
    colors: ['#16a34a', '#f59e0b'],
    dataLabels: {
      enabled: true,
      formatter: (val) => (Number(val) > 0 ? Number(val).toLocaleString() : ''),
      style: { fontSize: '10px', fontWeight: 700, colors: ['#ffffff'] }
    },
    theme: { mode: isDark ? 'dark' : 'light' },
    xaxis: {
      categories: filteredItems.map(i => i.ItemCode || i.JobCardInitial || 'Item'),
      title: { text: tr("Item Code"), style: { color: mutedTextColor, fontSize: '12px', fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, height: 1.5 },
      axisTicks: { show: true, color: axisLineColor, height: 6 },
      labels: { style: { colors: textColor, fontWeight: 600 }, rotate: -25 }
    },
    yaxis: {
      axisBorder: { show: true, color: axisLineColor, width: 1.5 },
      axisTicks: { show: true, color: axisLineColor, width: 6 },
      labels: { style: { colors: textColor }, formatter: (v) => Math.round(Number(v || 0)).toLocaleString() },
      title: { text: isWoodIssueDept ? 'Components Qty' : 'Item Quantity (PCS)', style: { color: mutedTextColor, fontSize: '12px', fontWeight: 600 } }
    },
    legend: { position: 'top', labels: { colors: textColor } },
    grid: { borderColor: gridColor, strokeDashArray: 3, xaxis: { lines: { show: false } }, yaxis: { lines: { show: true } } },
    tooltip: {
      theme: isDark ? 'dark' : 'light',
      shared: true,
      intersect: false,
      y: {
        formatter: (val, opts) => {
          const item = filteredItems[opts.dataPointIndex];
          if (isWoodIssueDept && item?.WoodIssueId) {
            return `${val} components (Click bar to inspect Wood Issue Sheet #${item.WoodIssueId})`;
          }
          return `${val} qty`;
        }
      }
    }
  }), [filteredItems, isWoodIssueDept, isDark, textColor, mutedTextColor, gridColor, _uiLang]); // eslint-disable-line react-hooks/exhaustive-deps

  const itemComparisonSeries = useMemo(() => {
    const shouldShowWoodSheet = (i) => isWoodIssueDept && Number(i.WoodIssueId || 0) > 0 && (Number(i.WoodIssuedComponents || 0) > 0 || Number(i.ReportQty || 0) === 0);
    const completed = filteredItems.map(i =>
      shouldShowWoodSheet(i)
        ? Number(i.WoodIssuedComponents || 0)
        : Number(i.ReportQty || 0)
    );
    const remaining = filteredItems.map(i =>
      shouldShowWoodSheet(i)
        ? Math.max(0, Number(i.WoodTotalComponents || 0) - Number(i.WoodIssuedComponents || 0))
        : Math.max(0, Number(i.Quantity || 0) - Number(i.ReportQty || 0))
    );
    return [
      { name: isWoodIssueDept ? 'Issued Components' : 'Reported Qty', data: completed },
      { name: isWoodIssueDept ? 'Pending Components' : 'Remaining Qty', data: remaining }
    ];
  }, [filteredItems, isWoodIssueDept]);

  const filteredComponents = useMemo(() => {
    const q = componentSearch.trim().toLowerCase();
    return (componentRows || []).filter(c => {
      if (q && !String(c.ComponentName || '').toLowerCase().includes(q)) return false;
      if (componentFilter === 'DONE' && !c.MachineEndDate) return false;
      if (componentFilter === 'RUNNING' && (!c.MachineStartDate || c.MachineEndDate)) return false;
      if (componentFilter === 'PENDING' && (c.MachineStartDate || c.MachineEndDate)) return false;
      return true;
    });
  }, [componentRows, componentSearch, componentFilter]);

  // Machining Items Summary & Multi-Stage Interactive Graph (Modal Level 3B)
  const machiningSummary = useMemo(() => {
    const rows = Array.isArray(machineItems) ? machineItems : [];
    const totalComps = rows.reduce((a, r) => a + Number(r.TotalComponents || 0), 0);
    const machDone = rows.reduce((a, r) => a + Number(r.MachiningDoneCount || 0), 0);
    const machRun = rows.reduce((a, r) => a + Number(r.MachiningRunningCount || 0), 0);
    const totalOps = rows.reduce((a, r) => a + Number(r.TotalMachineOps || 0), 0);
    const doneOps = rows.reduce((a, r) => a + Number(r.CompletedMachineOps || 0), 0);
    const runOps = rows.reduce((a, r) => a + Number(r.RunningMachineOps || 0), 0);
    const woodDone = rows.reduce((a, r) => a + Number(r.WoodIssueDoneCount || 0), 0);
    const woodTotal = rows.reduce((a, r) => a + Number(r.WoodIssueTotalCount || 0), 0);
    const avgMachPct = totalComps > 0 ? Number((((machDone * 100) + (machRun * 50)) / totalComps).toFixed(1)) : 0;
    const opsPct = totalOps > 0 ? Number((((doneOps * 100) + (runOps * 50)) / totalOps).toFixed(1)) : 0;
    return {
      itemCount: rows.length,
      totalComps,
      machDone,
      machRun,
      totalOps,
      doneOps,
      runOps,
      woodDone,
      woodTotal,
      avgMachPct,
      opsPct
    };
  }, [machineItems]);

  const machiningItemsChartOptions = useMemo(() => ({
    chart: {
      type: 'bar',
      background: 'transparent',
      foreColor: textColor,
      toolbar: { show: false },
      events: {
        dataPointSelection: (_e, _ctx, cfg) => {
          const item = machineItems[cfg.dataPointIndex];
          if (item) handleOpenMachineItem(item);
        }
      }
    },
    plotOptions: {
      bar: { horizontal: false, columnWidth: '76%', borderRadius: 0, dataLabels: { position: 'top' } }
    },
    colors: ['#65a30d', '#0284c7', '#2563eb', '#7c3aed', '#ea580c'],
    theme: { mode: isDark ? 'dark' : 'light' },
    dataLabels: {
      enabled: machineItems.length <= 12,
      offsetY: -18,
      formatter: (val) => (Number(val) > 0 ? Number(val) : ''),
      style: { fontSize: '10px', fontWeight: 700, colors: [textColor] }
    },
    xaxis: {
      categories: machineItems.map(i => i.ItemCode || 'Item'),
      title: { text: tr("Item Code"), style: { color: mutedTextColor, fontSize: '12px', fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, height: 1.5 },
      axisTicks: { show: true, color: axisLineColor, height: 6 },
      labels: { style: { colors: textColor, fontWeight: 600 }, rotate: -20 }
    },
    yaxis: {
      axisBorder: { show: true, color: axisLineColor, width: 1.5 },
      axisTicks: { show: true, color: axisLineColor, width: 6 },
      labels: { style: { colors: textColor }, formatter: (v) => Math.round(Number(v || 0)).toLocaleString() },
      title: { text: tr("Completed Qty (Comp / Ops)"), style: { color: mutedTextColor, fontSize: '12px', fontWeight: 600 } }
    },
    legend: { position: 'top', labels: { colors: textColor } },
    grid: { borderColor: gridColor, strokeDashArray: 3, xaxis: { lines: { show: false } }, yaxis: { lines: { show: true } } },
    tooltip: {
      theme: isDark ? 'dark' : 'light',
      y: {
        formatter: (val, opts) => {
          const item = machineItems[opts.dataPointIndex];
          if (!item) return `${Number(val || 0)}`;
          const totals = [
            `${item.WoodIssueTotalCount || 0} Comp`,
            `${item.TotalComponents || 0} Comp`,
            `${item.TotalMachineOps || 0} Ops`,
            `${item.TotalComponents || 0} Comp`,
            `${item.TotalComponents || 0} Comp`
          ];
          return `${Number(val || 0)} / ${totals[opts.seriesIndex] || '0'} • Click bar for components`;
        }
      }
    }
  }), [machineItems, isDark, textColor, mutedTextColor, gridColor, _uiLang]); // eslint-disable-line react-hooks/exhaustive-deps

  const machiningItemsChartSeries = useMemo(() => ([
    { name: 'Wood Issue Done', data: machineItems.map(i => Number(i.WoodIssueDoneCount || 0)) },
    { name: 'Machining Done', data: machineItems.map(i => Number(i.MachiningDoneCount || 0)) },
    { name: 'Machine Ops Done', data: machineItems.map(i => Number(i.CompletedMachineOps || 0)) },
    { name: 'Storage Done', data: machineItems.map(i => Number(i.StorageDoneCount || 0)) },
    { name: 'Sanding Done', data: machineItems.map(i => Number(i.SandingDoneCount || 0)) }
  ]), [machineItems]);

  // Component Tracking Modal Sub-Stage Chart (Modal Level 3C)
  const componentSubStageChart = useMemo(() => {
    const rows = Array.isArray(componentRows) ? componentRows : [];
    const stages = [
      { label: 'Wood Issue', done: r => r.HasWoodIssueSheet ? !!r.WoodIsIssued : !!r.WoodIssueEndDate, run: r => !r.HasWoodIssueSheet && !!r.WoodIssueStartDate && !r.WoodIssueEndDate },
      { label: 'Machining', done: r => !!r.MachineEndDate, run: r => !!r.MachineStartDate && !r.MachineEndDate },
      { label: 'Storage', done: r => !!r.StorageEndDate, run: r => !!r.StorageStartDate && !r.StorageEndDate },
      { label: 'Sanding', done: r => !!r.SandingEndDate, run: r => !!r.SandingStartDate && !r.SandingEndDate }
    ];
    const done = [];
    const running = [];
    const pending = [];
    stages.forEach(s => {
      let d = 0; let r = 0; let p = 0;
      rows.forEach(row => {
        if (s.done(row)) d += 1;
        else if (s.run(row)) r += 1;
        else p += 1;
      });
      done.push(d);
      running.push(r);
      pending.push(p);
    });
    return {
      categories: stages.map(s => s.label),
      series: [
        { name: 'Completed', data: done },
        { name: 'In Progress', data: running },
        { name: 'Not Started', data: pending }
      ],
      machDone: done[1] || 0,
      machRun: running[1] || 0,
      machPend: pending[1] || 0
    };
  }, [componentRows]);

  const componentSubStageOptions = useMemo(() => ({
    chart: { type: 'bar', stacked: true, background: 'transparent', foreColor: textColor, toolbar: { show: false } },
    plotOptions: {
      bar: {
        horizontal: true,
        barHeight: '76%',
        borderRadius: 0,
        dataLabels: {
          total: {
            enabled: true,
            offsetX: 6,
            style: { fontSize: '11px', fontWeight: 700, color: textColor }
          }
        }
      }
    },
    stroke: { width: 1, colors: [isDark ? '#161626' : '#ffffff'] },
    colors: ['#16a34a', '#f59e0b', '#dc2626'],
    dataLabels: {
      enabled: true,
      formatter: (val) => (Number(val) > 0 ? Number(val) : ''),
      style: { fontSize: '11px', fontWeight: 700, colors: ['#ffffff'] }
    },
    theme: { mode: isDark ? 'dark' : 'light' },
    xaxis: {
      categories: componentSubStageChart.categories,
      title: { text: tr("Components Quantity", _uiLang), style: { color: mutedTextColor, fontSize: '12px', fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, height: 1.5 },
      axisTicks: { show: true, color: axisLineColor, height: 6 },
      labels: { style: { colors: textColor }, formatter: (v) => Math.round(Number(v || 0)).toLocaleString() }
    },
    yaxis: {
      title: { text: tr("Sub-Stages", _uiLang), style: { color: mutedTextColor, fontSize: '12px', fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, width: 1.5 },
      axisTicks: { show: true, color: axisLineColor, width: 6 },
      labels: { style: { colors: textColor, fontWeight: 600 } }
    },
    legend: { position: 'top', labels: { colors: textColor } },
    grid: { borderColor: gridColor, strokeDashArray: 3, xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
    tooltip: { theme: isDark ? 'dark' : 'light', shared: true, intersect: false }
  }), [componentSubStageChart.categories, isDark, textColor, mutedTextColor, gridColor, axisLineColor, _uiLang]);

  // Sequence Modal Step Summary (Modal Level 3D)
  const sequenceSummary = useMemo(() => {
    const rows = Array.isArray(sequenceRows) ? sequenceRows : [];
    const done = rows.filter(r => !!r.EndDate).length;
    const running = rows.filter(r => !!r.StartDate && !r.EndDate).length;
    const queued = Math.max(0, rows.length - done - running);
    const pct = rows.length > 0 ? Number((((done * 100) + (running * 50)) / rows.length).toFixed(1)) : 0;
    return { total: rows.length, done, running, queued, pct };
  }, [sequenceRows]);

  const cardBg = isDark ? '#1e1e2f' : '#ffffff';
  const subCardBg = isDark ? '#161626' : '#f8fafc';
  const borderCol = isDark ? '#2f2f46' : '#e2e8f0';

  return (
    <div className={`container-fluid py-2 rss-wrap ${isDark ? 'rss-dark' : 'rss-light'}`}>
      <style>{`
        .rss-dark { color: #e2e8f0; }
        .rss-light { color: #0f172a; }
        .rss-dark .card-header, .rss-dark .card-body { color: #e2e8f0; }
        .rss-dark .text-muted, .rss-dark-modal .text-muted { color: #94a3b8 !important; }
        .rss-light .text-muted, .rss-light-modal .text-muted { color: #475569 !important; }
        .rss-dark h4, .rss-dark h5, .rss-dark h6, .rss-dark-modal h4, .rss-dark-modal h5, .rss-dark-modal h6 { color: #f8fafc !important; }
        .rss-dark .form-control, .rss-dark .form-select, .rss-dark .input-group-text,
        .rss-dark-modal .form-control, .rss-dark-modal .form-select, .rss-dark-modal .input-group-text {
          background-color: #26263b !important; color: #f1f5f9 !important; border-color: #3a3a5c !important;
        }
        .rss-dark-modal .modal-header { background-color: #1e1e2f !important; color: #f8fafc !important; border-bottom-color: #2f2f46 !important; }
        .rss-dark-modal .modal-header .btn-close { filter: invert(1); }
        .rss-dark-modal .modal-body { background-color: #151523 !important; color: #e2e8f0 !important; }
        .rss-dark-modal .modal-footer { background-color: #1e1e2f !important; border-top-color: #2f2f46 !important; }
        .rss-light-modal .modal-body { background-color: #f8fafc !important; color: #0f172a !important; }
        .rss-dark-modal table { color: #e2e8f0 !important; border-color: #2f2f46 !important; }
        .rss-dark-modal thead.table-light th { background-color: #2a2a44 !important; color: #f8fafc !important; border-color: #3a3a5c !important; }
        .rss-light-modal thead.table-light th { background-color: #f1f5f9 !important; color: #0f172a !important; }
        .rss-dark-modal tbody tr:hover td { background-color: rgba(59, 130, 246, 0.14) !important; color: #ffffff !important; }
        .rss-dark-modal tr.table-success td { background-color: rgba(22, 163, 74, 0.22) !important; color: #dcfce7 !important; }
        .rss-dark .apexcharts-xaxis-label, .rss-dark .apexcharts-yaxis-label, .rss-dark .apexcharts-xaxis-title-text, .rss-dark .apexcharts-yaxis-title-text, .rss-dark .apexcharts-legend-text,
        .rss-dark-modal .apexcharts-xaxis-label, .rss-dark-modal .apexcharts-yaxis-label, .rss-dark-modal .apexcharts-xaxis-title-text, .rss-dark-modal .apexcharts-yaxis-title-text, .rss-dark-modal .apexcharts-legend-text {
          fill: #e2e8f0 !important; color: #e2e8f0 !important;
        }
        .rss-light .apexcharts-xaxis-label, .rss-light .apexcharts-yaxis-label, .rss-light .apexcharts-xaxis-title-text, .rss-light .apexcharts-yaxis-title-text, .rss-light .apexcharts-legend-text,
        .rss-light-modal .apexcharts-xaxis-label, .rss-light-modal .apexcharts-yaxis-label, .rss-light-modal .apexcharts-xaxis-title-text, .rss-light-modal .apexcharts-yaxis-title-text, .rss-light-modal .apexcharts-legend-text {
          fill: #0f172a !important; color: #0f172a !important;
        }
      `}</style>
      {/* Compact Header & Multi-Filter Toolbar */}
      <Card className="mb-2" style={{ backgroundColor: cardBg, borderColor: borderCol }}>
        <CardBody className="py-2 px-3">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <div className="d-flex align-items-center gap-2 flex-wrap">
              <h5 className="mb-0 fw-bold d-flex align-items-center gap-2">
                <FaChartBar className="text-primary" />{tr("\n                Production Show Analytics\n              ")}</h5>
              <Badge color={liveConnected ? 'success' : 'secondary'} pill style={{ fontSize: '10px' }}>
                <FaBroadcastTower className="me-1" />
                {liveConnected ? tr("LIVE") : 'MANUAL'}
              </Badge>
              {lastUpdated && <span className="text-muted" style={{ fontSize: '11px' }}>{tr("Updated ")}{lastUpdated.toLocaleTimeString('en-GB')}</span>}
            </div>
            <div className="d-flex flex-wrap gap-2">
              {canViewEntry && (
                <Button color="outline-primary" size="sm" onClick={() => navigate('/ReportingEntrySystem')}>
                  <FaEdit className="me-1" />{tr(" Entry Mode\n                ")}</Button>
              )}
              <Button color="outline-success" size="sm" onClick={handleExportContainers}>
                <FaFileExcel className="me-1" />{tr(" Export Excel\n              ")}</Button>
              <Button color="primary" size="sm" onClick={() => fetchAllContainers(false)} disabled={isLoading}>
                <FaSyncAlt className={`me-1 ${isLoading ? 'fa-spin' : ''}`} />{tr(" Refresh\n              ")}</Button>
            </div>
          </div>

          {/* All Filters Strip */}
          <Row className="g-2 align-items-end">
            <Col xl="2" lg="3" sm="6">
              <label className="text-muted mb-1 d-block" style={{ fontSize: '11px', fontWeight: 600 }}>{tr("Search Container")}</label>
              <div className="input-group input-group-sm">
                <span className="input-group-text"><FaSearch /></span>
                <Input bsSize="sm" placeholder={tr("Container #...")} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
              </div>
            </Col>
            <Col xl="2" lg="3" sm="6">
              <label className="text-muted mb-1 d-block" style={{ fontSize: '11px', fontWeight: 600 }}>{tr("Status")}</label>
              <Input type="select" bsSize="sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="ALL">{tr("All Status (")}{stats.total})</option>
                <option value="NOT_STARTED">{tr("Not Started (")}{stats.notStartedCount})</option>
                <option value="RUNNING">{tr("Running (")}{stats.runningCount})</option>
                <option value="DONE">{tr("Done (")}{stats.doneCount})</option>
              </Input>
            </Col>
            <Col xl="2" lg="3" sm="6">
              <label className="text-muted mb-1 d-block" style={{ fontSize: '11px', fontWeight: 600 }}>{tr("Order Qty Size")}</label>
              <Input type="select" bsSize="sm" value={qtySizeFilter} onChange={(e) => setQtySizeFilter(e.target.value)}>
                <option value="ALL">{tr("All Sizes")}</option>
                <option value="SMALL">{tr("Small (< 50 pcs)")}</option>
                <option value="MEDIUM">{tr("Medium (50 - 200 pcs)")}</option>
                <option value="LARGE">{tr("Large (> 200 pcs)")}</option>
              </Input>
            </Col>
            <Col xl="2" lg="3" sm="6">
              <label className="text-muted mb-1 d-block" style={{ fontSize: '11px', fontWeight: 600 }}>{tr("Stage Filter")}</label>
              <Input type="select" bsSize="sm" value={stageProgressFilter} onChange={(e) => setStageProgressFilter(e.target.value)}>
                <option value="ALL">{tr("All Stages")}</option>
                <option value="HAS_PENDING">{tr("Has Pending Qty")}</option>
                <option value="ZERO_STAGES">{tr("0 Stages Done")}</option>
                <option value="ACTIVE_STAGES">{tr("1+ Stages Done")}</option>
                <option value="NEAR_DONE">{tr("10+ Stages Done")}</option>
              </Input>
            </Col>
            <Col xl="2" lg="3" sm="6">
              <div className="d-flex justify-content-between align-items-center mb-1">
                <label className="text-muted mb-0" style={{ fontSize: '11px', fontWeight: 600 }}>{tr("Insp. From")}</label>
                <div className="d-flex gap-1 align-items-center">
                  <button
                    type="button"
                    className={`btn btn-sm py-0 px-1 ${inspGapLocked ? 'btn-primary' : 'btn-outline-secondary'}`}
                    style={{ fontSize: '10px', lineHeight: 1.3 }}
                    onClick={() => setInspGapLocked(v => !v)}
                    title={tr("Auto-keep 1-month dynamic gap between Insp. From and Insp. To")}
                  >{tr("\n                    1M Lock\n                  ")}</button>
                  <button
                    type="button"
                    className={`btn btn-sm py-0 px-1 ${inspPreset === 'ALL' ? 'btn-dark' : 'btn-outline-secondary'}`}
                    style={{ fontSize: '10px', lineHeight: 1.3 }}
                    onClick={() => applyInspPreset('ALL')}
                    title={tr("Clear date filter to show All Dates")}
                  >{tr("\n                    All Dates\n                  ")}</button>
                </div>
              </div>
              <Input type="date" bsSize="sm" value={fromDate} onChange={(e) => handleInspFromChange(e.target.value)} />
            </Col>
            <Col xl="2" lg="3" sm="6">
              <div className="d-flex justify-content-between align-items-center mb-1">
                <label className="text-muted mb-0" style={{ fontSize: '11px', fontWeight: 600 }}>{tr("Insp. To (+1M)")}</label>
                <select
                  className="form-select form-select-sm py-0"
                  style={{ width: 'auto', fontSize: '10px', height: '18px' }}
                  value={inspPreset}
                  onChange={(e) => applyInspPreset(e.target.value)}
                >
                  <option value="NEXT_1M">{tr("Next 1M")}</option>
                  <option value="LAST_1M">{tr("Last 1M")}</option>
                  <option value="ROLLING_1M">±15D (1M)</option>
                  <option value="ALL">{tr("All Dates")}</option>
                  {inspPreset === 'CUSTOM' && <option value="CUSTOM">{tr("Custom 1M")}</option>}
                </select>
              </div>
              <Input type="date" bsSize="sm" value={toDate} onChange={(e) => handleInspToChange(e.target.value)} />
            </Col>
            <Col xl="2" lg="4" sm="4" className="d-flex gap-1">
              <div style={{ flex: 1 }}>
                <label className="text-muted mb-1 d-block" style={{ fontSize: '11px', fontWeight: 600 }}>{tr("Sort By")}</label>
                <Input type="select" bsSize="sm" value={sortMode} onChange={(e) => setSortMode(e.target.value)}>
                  <option value="LATEST">{tr("Latest First")}</option>
                  <option value="DONE_DESC">{tr("Most Done Qty")}</option>
                  <option value="PENDING_DESC">{tr("Most Pending Qty")}</option>
                  <option value="ORDER_DESC">{tr("Highest Order PCS")}</option>
                  <option value="STAGES_DESC">{tr("Most Stages Done")}</option>
                  <option value="DONE_ASC">{tr("Lowest Done Qty")}</option>
                  <option value="NAME_ASC">{tr("Container A → Z")}</option>
                </Input>
              </div>
              {hasActiveFilters && (
                <Button color="outline-danger" size="sm" className="align-self-end" onClick={resetAllFilters} title={tr("Clear all filters")}>{tr("\n                  Reset\n                ")}</Button>
              )}
            </Col>
          </Row>
        </CardBody>
      </Card>

      {/* Slim Single-Row Metric Strip (Replaces Tall KPI Cards) */}
      <div
        className="mb-2 d-flex flex-wrap gap-2"
        style={{ backgroundColor: cardBg, border: `1px solid ${borderCol}`, borderRadius: '6px', padding: '8px 12px' }}
      >
        {[
          { key: 'ALL', label: 'All Shipments', val: stats.total, detail: `${stats.totalOrderQty.toLocaleString()} pcs • Done ${stats.totalCompleted.toLocaleString()}/${stats.totalTarget.toLocaleString()}`, color: '#2563eb', icon: FaBoxes },
          { key: 'NOT_STARTED', label: 'Not Started', val: stats.notStartedCount, detail: `${stats.notStartedOrderQty.toLocaleString()} pcs`, color: '#dc2626', icon: FaCircle },
          { key: 'RUNNING', label: 'Running', val: stats.runningCount, detail: `${stats.runningOrderQty.toLocaleString()} pcs`, color: '#f59e0b', icon: FaSpinner },
          { key: 'DONE', label: 'Done', val: stats.doneCount, detail: `${stats.doneOrderQty.toLocaleString()} pcs`, color: '#16a34a', icon: FaCheckCircle }
        ].map(kpi => {
          const Icon = kpi.icon;
          const isActive = statusFilter === kpi.key;
          return (
            <div
              key={kpi.key}
              onClick={() => setStatusFilter(prev => prev === kpi.key && kpi.key !== 'ALL' ? 'ALL' : kpi.key)}
              style={{
                flex: '1 1 200px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '6px 10px',
                borderRadius: '4px',
                backgroundColor: isActive ? (isDark ? '#26263b' : '#f1f5f9') : subCardBg,
                border: `1px solid ${isActive ? kpi.color : borderCol}`,
                borderLeft: `4px solid ${kpi.color}`
              }}
            >
              <div>
                <div className="text-muted fw-semibold" style={{ fontSize: '11px' }}>{kpi.label}</div>
                <div className="d-flex align-items-baseline gap-2">
                  <span className="fw-bold fs-5" style={{ color: kpi.color }}>{kpi.val}</span>
                  <span className="text-muted" style={{ fontSize: '11px' }}>{kpi.detail}</span>
                </div>
              </div>
              <Icon size={18} style={{ color: kpi.color, opacity: 0.85 }} />
            </div>
          );
        })}
      </div>

      {/* Clickable Interactive Graph */}
      <Row className="g-2 mb-2">
        <Col lg="12">
          <Card style={{ backgroundColor: cardBg, borderColor: borderCol }}>
            <CardHeader className="py-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <div>
                <h6 className="mb-0 fw-bold">{tr("Current Status – Department Wise")}</h6>
                <div className="text-muted" style={{ fontSize: '11px' }}>
                  {chartMetricMode === 'REMAINING'
                    ? tr("Remaining pieces per started department, by container • Item-wise PCS (Click bar to inspect stages)")
                    : tr("Completed pieces per started department, by container • Item-wise PCS (Click bar to inspect stages)")}
                </div>
              </div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <div className="btn-group btn-group-sm">
                  <Button size="sm" color={chartMetricMode === 'REMAINING' ? 'primary' : 'outline-secondary'} onClick={() => setChartMetricMode('REMAINING')}>
                    {tr("Remaining")}
                  </Button>
                  <Button size="sm" color={chartMetricMode === 'COMPLETED' ? 'primary' : 'outline-secondary'} onClick={() => setChartMetricMode('COMPLETED')}>
                    {tr("Completed")}
                  </Button>
                </div>
                <span className="text-muted small">{tr("Show:")}</span>
                <Input type="select" bsSize="sm" value={chartLimit} onChange={(e) => setChartLimit(e.target.value)} style={{ width: '95px' }}>
                  <option value="6">{tr("Top 6")}</option>
                  <option value="8">{tr("Top 8")}</option>
                  <option value="12">{tr("Top 12")}</option>
                  <option value="18">{tr("Top 18")}</option>
                  <option value="ALL">{tr("All (")}{filteredContainers.length})</option>
                </Input>
              </div>
            </CardHeader>
            <CardBody className="py-2">
              <DeptWiseStackedChart
                containers={topChartContainers}
                deptWiseRows={deptWiseRows}
                isDark={isDark}
                height={660}
                minSlotWidth={122}
                valueMode={chartMetricMode}
                onBarClick={handleContainerClick}
                emptyMessage={chartMetricMode === 'REMAINING' ? 'No remaining pieces in started departments for current filters.' : 'No matching shipments for current filters.'}
              />
            </CardBody>
          </Card>
        </Col>
      </Row>

      {/* High-Density Shipments Table (Replaces Bulky Cards) */}
      <Card style={{ backgroundColor: cardBg, borderColor: borderCol }}>
        <CardHeader className="py-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <h6 className="mb-0 fw-bold">{tr("\n            Shipments Matrix (")}{filteredContainers.length}{tr(" of ")}{containers.length})
          </h6>
          <div className="text-muted" style={{ fontSize: '11px' }}>{tr("\n            Filtered Order: ")}<strong>{filteredContainers.reduce((s, c) => s + Number(c.TotalOrderQty || 0), 0).toLocaleString()}{tr(" pcs")}</strong> &bull;{' '}{tr("\n            Done: ")}<strong className="text-success">{filteredContainers.reduce((s, c) => s + Number(c.TotalCompletedUnits || 0), 0).toLocaleString()}</strong> &bull;{' '}{tr("\n            Pending: ")}<strong className="text-warning">{filteredContainers.reduce((s, c) => s + Number(c.TotalPendingUnits || 0), 0).toLocaleString()}</strong>
          </div>
        </CardHeader>
        <CardBody className="p-0">
          <div className="table-responsive">
            <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: '12.5px', color: textColor }}>
              <thead className={isDark ? 'table-dark' : 'table-light'}>
                <tr>
                  <th>#</th>
                  <th>{tr("Container #")}</th>
                  <th className="text-center">{tr("Items")}</th>
                  <th className="text-end">{tr("Order Qty")}</th>
                  <th className="text-center">{tr("Insp. Date")}</th>
                  <th className="text-center">{tr("Stages Done (13)")}</th>
                  <th className="text-end">{tr("Completed Qty")}</th>
                  <th className="text-end">{tr("Pending Qty")}</th>
                  <th className="text-end">{tr("Target Qty")}</th>
                  <th style={{ minWidth: 110 }}>{tr("Progress Bar")}</th>
                  <th className="text-center">{tr("Status")}</th>
                  <th className="text-center">{tr("Action")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredContainers.length > 0 ? filteredContainers.map((c, idx) => {
                  const pct = Number(c.CompletionPercentage || 0);
                  const meta = getStatusMeta(pct);
                  const pColor = getProgressColor(pct);
                  return (
                    <tr key={c.ContainerMasterId} onClick={() => handleContainerClick(c)} style={{ cursor: 'pointer' }}>
                      <td className="text-muted">{idx + 1}</td>
                      <td className="fw-bold text-primary">{c.ContainerNumber}</td>
                      <td className="text-center">{Number(c.ItemCount || 0)}</td>
                      <td className="text-end fw-semibold">{Number(c.TotalOrderQty || 0).toLocaleString()}{tr(" pcs")}</td>
                      <td className="text-center">{c.InspectionDate ? formatDisplayDate(c.InspectionDate).slice(0, 10) : '-'}</td>
                      <td className="text-center fw-bold">
                        {Number(c.CompletedDeptsCount || 0)} / {Number(c.TotalDeptsCount || 13)}
                      </td>
                      <td className="text-end fw-bold text-success">{Number(c.TotalCompletedUnits || 0).toLocaleString()}</td>
                      <td className="text-end fw-bold text-warning">{Number(c.TotalPendingUnits || 0).toLocaleString()}</td>
                      <td className="text-end">{Number(c.TotalTargetUnits || 0).toLocaleString()}</td>
                      <td>
                        <div style={{ height: '7px', backgroundColor: isDark ? '#334155' : '#e2e8f0', overflow: 'hidden' }}>
                          <div style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: '100%', backgroundColor: pColor }} />
                        </div>
                      </td>
                      <td className="text-center">
                        <Badge color={meta.badge} pill style={{ fontSize: '10px' }}>{meta.label}</Badge>
                      </td>
                      <td className="text-center">
                        <Button color="outline-primary" size="sm" style={{ fontSize: '11px', padding: '2px 8px' }}>{tr("\n                          13 Stages →\n                        ")}</Button>
                      </td>
                    </tr>
                  );
                }) : (
                  <tr>
                    <td colSpan="12" className="text-center text-muted py-4">{tr("\n                      No matching containers found.\n                      ")}{(fromDate || toDate) && (
                        <Button color="link" size="sm" className="ms-2 p-0" onClick={() => applyInspPreset('ALL')}>{tr("\n                          Show All Dates\n                        ")}</Button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </Table>
          </div>
        </CardBody>
      </Card>

      {/* Level 2 Modal: Department Progress */}
      <Modal isOpen={showDeptModal} toggle={() => setShowDeptModal(false)} size="xl" contentClassName={isDark ? 'rss-dark-modal' : 'rss-light-modal'}>
        <ModalHeader toggle={() => setShowDeptModal(false)}>
          <FaBuilding className="me-2 text-primary" />{tr("\n          Department Progress — ")}<strong>{selectedContainer?.ContainerNumber}</strong>
        </ModalHeader>
        <ModalBody style={{ maxHeight: '76vh', overflowY: 'auto' }}>
          {departmentList.length > 0 ? (
            <>
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2 p-2 rounded" style={{ backgroundColor: subCardBg, border: `1px solid ${borderCol}`, fontSize: '12px' }}>
                <div>{tr("\n                  Order: ")}<strong className="text-primary">{Number(selectedContainer?.TotalOrderQty || 0).toLocaleString()}{tr(" pcs")}</strong> &bull;{' '}{tr("\n                  Done: ")}<strong className="text-success">{departmentList.reduce((a, d) => a + Number(d.CompletedUnits || 0), 0).toLocaleString()} / {departmentList.reduce((a, d) => a + Number(d.TargetUnits || 0), 0).toLocaleString()}</strong> &bull;{' '}{tr("\n                  Pending: ")}<strong className="text-warning">{departmentList.reduce((a, d) => a + Number(d.PendingUnits ?? Math.max(0, Number(d.TargetUnits || 0) - Number(d.CompletedUnits || 0))), 0).toLocaleString()}</strong> &bull;{' '}{tr("\n                  Stages Done: ")}<strong>{departmentList.filter(d => Number(d.CompletionPercentage || 0) >= 100).length} / {departmentList.length}</strong>
                </div>
                <div className="d-flex gap-1">
                  {[
                    { key: 'ALL', label: 'All' },
                    { key: 'DONE', label: 'Done' },
                    { key: 'IN_PROGRESS', label: 'Running' },
                    { key: 'NOT_STARTED', label: 'Not Started' }
                  ].map(f => (
                    <Button key={f.key} size="sm" color={deptStatusFilter === f.key ? 'primary' : 'outline-secondary'} style={{ fontSize: '11px', padding: '2px 8px' }} onClick={() => setDeptStatusFilter(f.key)}>
                      {f.label}
                    </Button>
                  ))}
                </div>
              </div>
              <Card className="mb-3" style={{ backgroundColor: subCardBg, borderColor: borderCol }}>
                <CardBody className="py-2">
                  <div className="d-flex flex-wrap justify-content-between align-items-center mb-1 gap-1">
                    <div>
                      <strong className="small">{tr("Stage-Wise Quantity Progress (Sequence 1 → 13)")}</strong>
                      <span className="ms-2 text-muted" style={{ fontSize: '11px' }}>
                        (<span style={{ color: '#16a34a', fontWeight: 700 }}>{tr("Green = Done")}</span> &bull;{' '}
                        <span style={{ color: '#d97706', fontWeight: 700 }}>{tr("Amber = Pending")}</span>{tr(" • Top = Done / Target)\n                      ")}</span>
                    </div>
                    <small className="text-muted">{tr("Click any stage bar or row for item details")}</small>
                  </div>
                  <ReactApexChart
                    options={deptBarOptions}
                    series={[
                      { name: 'Completed Qty', data: departmentList.map(d => Number(d.CompletedUnits || 0)) },
                      { name: 'Pending Qty', data: departmentList.map(d => Number(d.PendingUnits ?? Math.max(0, Number(d.TargetUnits || 0) - Number(d.CompletedUnits || 0)))) }
                    ]}
                    type="bar"
                    height={360}
                  />
                </CardBody>
              </Card>

              <div className="table-responsive">
                <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: '12px' }}>
                  <thead className="table-light">
                    <tr>
                      <th>{tr("Seq")}</th>
                      <th>{tr("Department Stage")}</th>
                      <th className="text-center">{tr("Type")}</th>
                      <th className="text-end">{tr("Completed Qty")}</th>
                      <th className="text-end">{tr("Pending Qty")}</th>
                      <th className="text-end">{tr("Target Qty")}</th>
                      <th className="text-center">{tr("Unit")}</th>
                      <th style={{ minWidth: 100 }}>{tr("Bar")}</th>
                      <th className="text-center">{tr("Status")}</th>
                      <th className="text-center">{tr("Action")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDepartments.map(dept => {
                      const pct = Number(dept.CompletionPercentage || 0);
                      const pColor = getProgressColor(pct);
                      const meta = getStatusMeta(pct);
                      const pending = Number(dept.PendingUnits ?? Math.max(0, Number(dept.TargetUnits || 0) - Number(dept.CompletedUnits || 0)));
                      return (
                        <tr key={dept.DepartmentId} onClick={() => handleDepartmentClick(dept)} style={{ cursor: 'pointer' }}>
                          <td className="fw-bold">#{dept.Sequence || '-'}</td>
                          <td>
                            <span className="fw-bold">{dept.DepartmentName}</span>
                            {dept.PlanningStageKey === 'WoodIssue' && dept.WoodIssueSheetCount > 0 && (
                              <div className="text-success" style={{ fontSize: '10px' }}>
                                <FaQrcode className="me-1" />{dept.WoodIssuedCompCount || 0}/{dept.WoodTotalCompCount || 0}{tr(" Comp (")}{dept.WoodIssueSheetCount}{tr(" Sheets)\n                              ")}</div>
                            )}
                            {dept.PlanningStageKey === 'Assembly' && (
                              <AssemblyIntakeBadge containerId={selectedContainer?.ContainerMasterId} />
                            )}
                          </td>
                          <td className="text-center">
                            {(dept.IsParallel === true || dept.IsParallel === 1) && <Badge color="info" pill className="me-1" style={{ fontSize: '9px' }}>{tr("Parallel")}</Badge>}
                            {(dept.RequiresConvergence === true || dept.RequiresConvergence === 1) && <Badge color="warning" pill style={{ fontSize: '9px' }}>{tr("Conv.")}</Badge>}
                            {!(dept.IsParallel === true || dept.IsParallel === 1) && !(dept.RequiresConvergence === true || dept.RequiresConvergence === 1) && '-'}
                          </td>
                          <td className="text-end fw-bold text-success">{Number(dept.CompletedUnits || 0).toLocaleString()}</td>
                          <td className="text-end fw-bold text-warning">{pending.toLocaleString()}</td>
                          <td className="text-end">{Number(dept.TargetUnits || 0).toLocaleString()}</td>
                          <td className="text-center">{dept.UnitLabel || 'PCS'}</td>
                          <td>
                            <div style={{ height: '6px', backgroundColor: isDark ? '#334155' : '#e2e8f0', overflow: 'hidden' }}>
                              <div style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: '100%', backgroundColor: pColor }} />
                            </div>
                          </td>
                          <td className="text-center"><Badge color={meta.badge} pill style={{ fontSize: '10px' }}>{meta.label}</Badge></td>
                          <td className="text-center">
                            <Button color="outline-primary" size="sm" style={{ fontSize: '11px', padding: '1px 7px' }}>{tr("Items →")}</Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              </div>
            </>
          ) : (
            <div className="text-center text-muted py-4">{tr("No department data available.")}</div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" size="sm" onClick={() => setShowDeptModal(false)}>{tr("Close")}</Button>
        </ModalFooter>
      </Modal>

      {/* Level 3 Modal: Stage Item Breakdown (Read-Only + Clickable Bar Graph) */}
      <Modal isOpen={showItemModal} toggle={() => setShowItemModal(false)} size="xl" contentClassName={isDark ? 'rss-dark-modal' : 'rss-light-modal'}>
        <ModalHeader toggle={() => setShowItemModal(false)}>
          <FaChartBar className="me-2 text-success" />
          {isWoodIssueDept ? 'Wood Issue Live Analytics' : 'Stage Item Breakdown'} — <strong>{selectedDepartment?.DepartmentName}</strong> ({selectedContainer?.ContainerNumber})
        </ModalHeader>
        <ModalBody style={{ maxHeight: '76vh', overflowY: 'auto' }}>
          {showItemModal && selectedDepartment?.PlanningStageKey === 'Assembly' && (
            <AssemblyIntakePanel containerId={selectedContainer?.ContainerMasterId} isDark={isDark} />
          )}
          {isWoodIssueDept && (
            <div className="mb-2 p-2 rounded d-flex flex-wrap justify-content-between align-items-center gap-2"
                 style={{
                   background: isDark ? 'rgba(6, 95, 70, 0.25)' : 'linear-gradient(135deg, #ecfdf5 0%, #eff6ff 100%)',
                   border: `1px solid ${isDark ? '#10b981' : '#a7f3d0'}`,
                   color: isDark ? '#a7f3d0' : '#065f46'
                 }}>
              <div className="small">
                <FaQrcode className="me-1" /><strong>{tr("Wood Issue Scanner:")}</strong>{' '}{tr("\n                Sheets: ")}<strong>{departmentItems.filter(i => i.WoodIssueId > 0).length}</strong>{tr(" | Comp Issued:")}{' '}
                <strong>
                  {departmentItems.reduce((a, i) => a + Number(i.WoodIssuedComponents || 0), 0)} /{' '}
                  {departmentItems.reduce((a, i) => a + Number(i.WoodTotalComponents || 0), 0)}
                </strong>{tr(" | Issue CFT: ")}<strong>{departmentItems.reduce((a, i) => a + Number(i.TotalIssueCFT || 0), 0).toFixed(2)}</strong>{tr(" | Excess CFT: ")}<strong>{departmentItems.reduce((a, i) => a + Number(i.TotalExcessCFT || 0), 0).toFixed(2)}</strong>
              </div>
              <Button color="success" size="sm" onClick={() => openWoodIssueScannerPage()}>
                <FaQrcode className="me-1" />{tr(" Open Scanner\n              ")}</Button>
            </div>
          )}

          <div className="d-flex flex-wrap justify-content-between align-items-center mb-2 gap-2">
            <div className="d-flex gap-1">
              {[
                { key: 'ALL', label: `All (${departmentItems.length})` },
                { key: 'DONE', label: 'Done' },
                { key: 'IN_PROGRESS', label: 'Running' },
                { key: 'NOT_STARTED', label: 'Not Started' }
              ].map(f => (
                <Button key={f.key} size="sm" color={itemStatusFilter === f.key ? 'primary' : 'outline-secondary'} style={{ fontSize: '11px', padding: '2px 8px' }} onClick={() => setItemStatusFilter(f.key)}>
                  {f.label}
                </Button>
              ))}
            </div>
            <Input
              bsSize="sm"
              placeholder={tr("Filter item code / name / job card...")}
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              style={{ width: '240px' }}
            />
          </div>

          {filteredItems.length > 0 && (
            <Card className="mb-3" style={{ backgroundColor: subCardBg, borderColor: borderCol }}>
              <CardBody className="py-2">
                <strong className="small d-block mb-1">
                  {isWoodIssueDept ? 'Item-Wise Issued vs Pending Components (Click bar for Sheet)' : 'Item-Wise Reported vs Remaining Qty'}
                </strong>
                <ReactApexChart
                  options={itemComparisonChartOptions}
                  series={itemComparisonSeries}
                  type="bar"
                  height={290}
                />
              </CardBody>
            </Card>
          )}

          <div className="table-responsive">
            <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: '12px' }}>
              <thead className="table-light">
                <tr>
                  <th>{tr("Item Code & Name")}</th>
                  <th>{tr("Job Card")}</th>
                  <th>{tr("Contract")}</th>
                  <th>{tr("AL Code")}</th>
                  <th className="text-end">{tr("Done")}</th>
                  <th className="text-end">{tr("Pending")}</th>
                  <th className="text-end">{tr("Target")}</th>
                  <th>{tr("Start")}</th>
                  <th>{tr("End")}</th>
                  {isWoodIssueDept && <th className="text-end">{tr("Issue / Excess CFT")}</th>}
                  <th className="text-center">{tr("Action")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.length > 0 ? filteredItems.map(item => {
                  const hasWoodSheet = isWoodIssueDept && Number(item.WoodIssueId || 0) > 0;
                  const preferScannerCounts = hasWoodSheet && (Number(item.WoodIssuedComponents || 0) > 0 || Number(item.ReportQty || 0) === 0);
                  const doneVal = preferScannerCounts ? Number(item.WoodIssuedComponents || 0) : Number(item.ReportQty || 0);
                  const totalVal = preferScannerCounts ? Number(item.WoodTotalComponents || 0) : Number(item.Quantity || 0);
                  const pendVal = Math.max(0, totalVal - doneVal);
                  return (
                    <tr key={item.F_ContainerMasterL || item.Id}>
                      <td>
                        <div className="fw-bold text-primary">{item.ItemCode}</div>
                        <div className="text-muted" style={{ fontSize: '11px' }}>{item.ItemName}</div>
                      </td>
                      <td>{item.JobCardInitial || '-'}</td>
                      <td>{item.ContractNo || '-'}</td>
                      <td>{item.ALCode || '-'}</td>
                      <td className="text-end fw-bold text-success">{doneVal.toLocaleString()}</td>
                      <td className="text-end fw-bold text-warning">{pendVal.toLocaleString()}</td>
                      <td className="text-end">{totalVal.toLocaleString()}</td>
                      <td className="small">{formatDisplayDate(item.StartDate)}</td>
                      <td className="small">{formatDisplayDate(item.EndDate)}</td>
                      {isWoodIssueDept && (
                        <td className="text-end">
                          <span>{Number(item.TotalIssueCFT || 0).toFixed(2)}</span> /{' '}
                          <strong className={Number(item.TotalExcessCFT || 0) > 0 ? 'text-danger' : ''}>{Number(item.TotalExcessCFT || 0).toFixed(2)}</strong>
                        </td>
                      )}
                      <td className="text-center">
                        <div className="d-flex justify-content-center align-items-center gap-1">
                          {hasWoodSheet ? (
                            <>
                              <Button color="primary" size="sm" style={{ fontSize: '11px', padding: '1px 6px' }} onClick={() => handleOpenWoodIssueSheet(item)}>
                                <FaBoxes className="me-1" />{doneVal}/{totalVal}
                              </Button>
                              <Button color="success" size="sm" outline style={{ fontSize: '11px', padding: '1px 6px' }} onClick={() => openWoodIssueScannerPage(item.WoodIssueId, item.F_ContainerMasterL, item.F_ItemMaster)}>
                                <FaQrcode />
                              </Button>
                            </>
                          ) : (
                            <Badge color={totalVal > 0 && doneVal >= totalVal ? 'success' : doneVal > 0 ? 'warning' : 'danger'} pill style={{ fontSize: '10px' }}>
                              {totalVal > 0 && doneVal >= totalVal ? tr("Done") : doneVal > 0 ? 'Running' : 'Pending'}
                            </Badge>
                          )}
                          {canEditAny && (
                            <Button
                              color="primary"
                              size="sm"
                              outline
                              style={{ fontSize: '11px', padding: '1px 6px' }}
                              onClick={() => setEditingShowItem(item)}
                              title={tr("Edit / Add Qty & Dates")}
                            >
                              <FaEdit />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }) : (
                  <tr><td colSpan={isWoodIssueDept ? 11 : 10} className="text-center text-muted py-4">{tr("No item records found.")}</td></tr>
                )}
              </tbody>
            </Table>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" size="sm" onClick={() => setShowItemModal(false)}>{tr("Close")}</Button>
        </ModalFooter>
      </Modal>

      {/* Level 3B Modal: Machine Department Items (Graphical Analytics) */}
      <Modal isOpen={showMachineModal} toggle={() => setShowMachineModal(false)} size="xl" contentClassName={isDark ? 'rss-dark-modal' : 'rss-light-modal'}>
        <ModalHeader toggle={() => setShowMachineModal(false)}>
          <FaCogs className="me-2 text-info" />{tr("\n          Machining Items Analytics — ")}<strong>{selectedDepartment?.DepartmentName}</strong> ({selectedContainer?.ContainerNumber})
        </ModalHeader>
        <ModalBody style={{ maxHeight: '76vh', overflowY: 'auto' }}>
          {machineItems.length > 0 && (
            <>
              {/* Slim KPI Strip */}
              <div className="d-flex flex-wrap gap-2 mb-2 p-2 rounded" style={{ backgroundColor: subCardBg, border: `1px solid ${borderCol}`, fontSize: '12px' }}>
                <span>{tr("Items: ")}<strong>{machiningSummary.itemCount}</strong> ({machiningSummary.totalComps}{tr(" Comp)")}</span> &bull;{' '}
                <span>{tr("Machining: ")}<strong className="text-info">{machiningSummary.machDone}/{machiningSummary.totalComps}</strong> ({machiningSummary.machRun}{tr(" Run)")}</span> &bull;{' '}
                <span>{tr("Machine Ops: ")}<strong className="text-primary">{machiningSummary.doneOps}/{machiningSummary.totalOps}</strong> ({machiningSummary.runOps}{tr(" Run)")}</span> &bull;{' '}
                <span>{tr("Wood Issue: ")}<strong className="text-success">{machiningSummary.woodDone}/{machiningSummary.woodTotal}</strong></span>
              </div>

              <Card className="mb-3" style={{ backgroundColor: subCardBg, borderColor: borderCol }}>
                <CardBody className="py-2">
                  <div className="d-flex justify-content-between align-items-center mb-1 flex-wrap gap-2">
                    <strong className="small">{tr("Item-Wise Sub-Stage & Machine Ops Completed Qty")}</strong>
                    <small className="text-muted">{tr("Click any item bar or row to inspect components")}</small>
                  </div>
                  <ReactApexChart
                    options={machiningItemsChartOptions}
                    series={machiningItemsChartSeries}
                    type="bar"
                    height={310}
                  />
                </CardBody>
              </Card>
            </>
          )}

          <div className="d-flex flex-wrap justify-content-between align-items-center mb-2 gap-2">
            <div className="d-flex gap-1">
              {[
                { key: 'ALL', label: `All (${machineItems.length})` },
                { key: 'DONE', label: 'Done' },
                { key: 'RUNNING', label: 'Running' },
                { key: 'NOT_STARTED', label: 'Not Started' }
              ].map(f => (
                <Button key={f.key} size="sm" color={machineItemFilter === f.key ? 'primary' : 'outline-secondary'} style={{ fontSize: '11px', padding: '2px 8px' }} onClick={() => setMachineItemFilter(f.key)}>
                  {f.label}
                </Button>
              ))}
            </div>
            <Input
              bsSize="sm"
              placeholder={tr("Filter item / contract...")}
              value={machineItemSearch}
              onChange={(e) => setMachineItemSearch(e.target.value)}
              style={{ width: '230px' }}
            />
          </div>

          <div className="table-responsive">
            <Table hover size="sm" className="mb-0 align-middle" style={{ fontSize: '12px' }}>
              <thead className="table-light">
                <tr>
                  <th>{tr("Item Code & Name")}</th>
                  <th>{tr("Contract")}</th>
                  <th className="text-center">{tr("Order Qty")}</th>
                  <th className="text-center">{tr("Wood Issue")}</th>
                  <th className="text-center">{tr("Machining")}</th>
                  <th className="text-center">{tr("Machine Ops")}</th>
                  <th className="text-center">{tr("Storage")}</th>
                  <th className="text-center">{tr("Sanding")}</th>
                  <th>{tr("Start → Last")}</th>
                  <th className="text-center">{tr("Components")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredMachineItems.length > 0 ? filteredMachineItems.map(item => (
                  <tr key={item.Id} onClick={() => handleOpenMachineItem(item)} style={{ cursor: 'pointer' }}>
                    <td>
                      <div className="fw-bold text-primary">{item.ItemCode}</div>
                      <div className="text-muted" style={{ fontSize: '11px' }}>{item.ItemName}</div>
                      {Boolean(item.HasPartialJobCards) && (
                        <Badge color={Number(item.MinCardedQty || 0) >= Number(item.ItemOrderQty || item.Quantity || 0) ? 'success' : 'warning'} pill style={{ fontSize: '10px' }}>
                          {tr("Carded")}: {Number(item.MinCardedQty || 0)} / {Number(item.ItemOrderQty || item.Quantity || 0)}
                        </Badge>
                      )}
                    </td>
                    <td>{item.ContractNo || '-'}</td>
                    <td className="text-center fw-semibold">{item.Quantity}</td>
                    <td className="text-center fw-semibold">{item.WoodIssueDoneCount || 0}/{item.WoodIssueTotalCount || 0}</td>
                    <td className="text-center fw-bold text-info">{item.MachiningDoneCount || 0}/{item.TotalComponents || 0}</td>
                    <td className="text-center fw-bold text-primary">{item.CompletedMachineOps || 0}/{item.TotalMachineOps || 0}</td>
                    <td className="text-center">{item.StorageDoneCount || 0}/{item.TotalComponents || 0}</td>
                    <td className="text-center">{item.SandingDoneCount || 0}/{item.TotalComponents || 0}</td>
                    <td className="small">{formatDisplayDate(item.EarliestMachiningStart)} → {formatDisplayDate(item.LatestMachiningEnd)}</td>
                    <td className="text-center">
                      <Button color="info" size="sm" style={{ fontSize: '11px', padding: '1px 7px' }}>
                        <FaFolderOpen className="me-1" />{tr("Components\n                      ")}</Button>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan="10" className="text-center text-muted py-4">{tr("No machine department items found.")}</td></tr>
                )}
              </tbody>
            </Table>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" size="sm" onClick={() => setShowMachineModal(false)}>{tr("Close")}</Button>
        </ModalFooter>
      </Modal>

      {/* Component Details Read-Only Modal */}
      <Modal isOpen={showComponentModal} toggle={() => setShowComponentModal(false)} fullscreen contentClassName={isDark ? 'rss-dark-modal' : 'rss-light-modal'}>
        <ModalHeader toggle={() => setShowComponentModal(false)}>
          <FaList className="me-2" />{tr("\n          Component Tracking Details (Read-Only) — ")}<strong>{selectedMachineItem?.ItemCode}</strong> ({selectedMachineItem?.ItemName})
        </ModalHeader>
        <ModalBody style={{ overflowX: 'auto' }}>
          {componentRows.length > 0 && (
            <Card className="mb-3" style={{ backgroundColor: subCardBg, borderColor: borderCol, height: 'auto', flex: '0 0 auto' }}>
              <CardBody className="py-2">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-1">
                  <strong className="small">{tr("Component Sub-Stage Breakdown (Wood Issue • Machining • Storage • Sanding)")}</strong>
                  <div className="d-flex flex-wrap gap-1">
                    {[
                      { key: 'ALL', label: `All (${componentRows.length})`, col: 'secondary' },
                      { key: 'DONE', label: `Machining Done (${componentSubStageChart.machDone})`, col: 'success' },
                      { key: 'RUNNING', label: `Running (${componentSubStageChart.machRun})`, col: 'warning' },
                      { key: 'PENDING', label: `Pending (${componentSubStageChart.machPend})`, col: 'danger' }
                    ].map(f => (
                      <Button
                        key={f.key}
                        size="sm"
                        color={componentFilter === f.key ? f.col : 'outline-secondary'}
                        onClick={() => setComponentFilter(f.key)}
                        style={{ fontSize: '11px', padding: '2px 8px' }}
                      >
                        {f.label}
                      </Button>
                    ))}
                  </div>
                </div>
                <ReactApexChart
                  options={componentSubStageOptions}
                  series={componentSubStageChart.series}
                  type="bar"
                  height={225}
                />
              </CardBody>
            </Card>
          )}
          <div className="mb-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
            <Input
              bsSize="sm"
              placeholder={tr("Search component...")}
              value={componentSearch}
              onChange={(e) => setComponentSearch(e.target.value)}
              style={{ maxWidth: '280px' }}
            />
            <div className="small text-muted">{tr("\n              Showing: ")}<strong>{filteredComponents.length} / {componentRows.length}</strong>{tr(" components • Wood Issue synced live with Scanner\n            ")}</div>
          </div>
          <Table bordered hover responsive size="sm" className="text-center align-middle" style={{ minWidth: '1120px' }}>
            <thead className="table-light">
              <tr>
                <th>{tr("Component")}</th>
                <th>{tr("Parts")}</th>
                <th>{tr("Size")}</th>
                <th>{tr("Stages Done")}</th>
                <th>{tr("Wood Issue Status")}</th>
                <th>{tr("Wood Issued Date")}</th>
                <th>{tr("Machine Start")}</th>
                <th>{tr("Machine End")}</th>
                <th>{tr("Sequence")}</th>
                <th>{tr("Storage Start / End")}</th>
                <th>{tr("Sanding Start / End")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredComponents.length > 0 ? filteredComponents.map(comp => {
                const woodDone = comp.HasWoodIssueSheet ? !!comp.WoodIsIssued : !!comp.WoodIssueEndDate;
                const machDone = comp.HasParts ? (Number(comp.ItemOrderQty || 0) > 0 && Number(comp.MachEndedQty || 0) >= Number(comp.ItemOrderQty || 0)) : !!comp.MachineEndDate;
                const storeDone = comp.HasParts ? (Number(comp.ItemOrderQty || 0) > 0 && Number(comp.StoreEndedQty || 0) >= Number(comp.ItemOrderQty || 0)) : !!comp.StorageEndDate;
                const sandDone = !!comp.SandingEndDate;
                const stagesDoneCount = [woodDone, machDone, storeDone, sandDone].filter(Boolean).length;
                const stagePct = (stagesDoneCount * 100) / 4;
                return (
                <tr key={comp.Id}>
                  <td className="text-start fw-semibold">{comp.ComponentName}</td>
                  <td className="text-start small">
                    {Boolean(comp.HasParts) ? (
                      <div>
                        <div className="fw-semibold text-primary">
                          {Number(comp.MachEndedQty || 0)}/{Number(comp.ItemOrderQty || 0)} {tr("machined")}
                          {Number(comp.RemainingToCardQty || 0) > 0 && (
                            <span className="text-danger ms-1">({Number(comp.RemainingToCardQty)} {tr("not carded")})</span>
                          )}
                        </div>
                        {comp.PartsSummary && <div className="text-muted" style={{ fontSize: '11px' }}>{comp.PartsSummary}</div>}
                      </div>
                    ) : (
                      <span className="text-muted">{tr("Full Qty")}</span>
                    )}
                  </td>
                  <td>{comp.Size}</td>
                  <td style={{ minWidth: '110px' }}>
                    <div className="small fw-bold" style={{ color: getProgressColor(stagePct) }}>{stagesDoneCount}{tr(" / 4 stages")}</div>
                    <div style={{ height: '5px', backgroundColor: isDark ? '#334155' : '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ width: `${stagePct}%`, height: '100%', backgroundColor: getProgressColor(stagePct) }} />
                    </div>
                  </td>
                  <td>
                    {comp.HasWoodIssueSheet ? (
                      <Badge color={comp.WoodIsIssued ? 'success' : 'warning'} pill>
                        {comp.WoodIsIssued ? 'Issued (Scanner)' : 'Pending Scan'}
                      </Badge>
                    ) : (
                      <Badge color={comp.WoodIssueEndDate ? 'success' : comp.WoodIssueStartDate ? 'info' : 'secondary'} pill>
                        {comp.WoodIssueEndDate ? 'Done (Legacy)' : comp.WoodIssueStartDate ? 'Started' : 'Not Started'}
                      </Badge>
                    )}
                  </td>
                  <td>
                    {comp.HasWoodIssueSheet ? (
                      <div className="d-flex align-items-center justify-content-center gap-1">
                        <span className="small">{formatDisplayDate(comp.WoodIsIssued ? comp.WoodIssuedDate : (comp.WoodIssueEndDate || comp.WoodIssueStartDate))}</span>
                        {(canEditWoodIssue || canEditAny) && (
                          <Button
                            color="primary"
                            size="sm"
                            outline
                            style={{ padding: '1px 5px', fontSize: '10px' }}
                            onClick={() => handleOpenWoodIssueSheet({ WoodIssueId: comp.WoodIssueId, F_ContainerMasterL: comp.F_ContainerMasterL, F_ItemMaster: comp.F_ItemMaster, ItemCode: selectedMachineItem?.ItemCode, ItemName: comp.ComponentName })}
                            title={tr("Edit Wood Issue Qty & Date")}
                          >
                            <FaEdit />
                          </Button>
                        )}
                        <Button
                          color="success"
                          size="sm"
                          outline
                          style={{ padding: '1px 5px', fontSize: '10px' }}
                          onClick={() => openWoodIssueScannerPage(comp.WoodIssueId, comp.F_ContainerMasterL, comp.F_ItemMaster, comp.F_ComponentMaster)}
                          title={tr("Open in Wood Issue Scanner")}
                        >
                          <FaQrcode />
                        </Button>
                      </div>
                    ) : canEditAny ? (
                      <div className="d-flex flex-column gap-1" style={{ minWidth: '135px' }}>
                        <div className="d-flex align-items-center gap-1">
                          <Input type="date" bsSize="sm" value={comp.WoodIssueStartDate ? String(comp.WoodIssueStartDate).slice(0, 10) : ''} onChange={(e) => handleShowComponentStageDate(comp.Id, 'WoodIssueStartDate', e.target.value, false)} />
                          {comp.WoodIssueStartDate && <Button color="light" size="sm" onClick={() => handleShowComponentStageDate(comp.Id, 'WoodIssueStartDate', '', false)}>×</Button>}
                        </div>
                        <div className="d-flex align-items-center gap-1">
                          <Input type="date" bsSize="sm" value={comp.WoodIssueEndDate ? String(comp.WoodIssueEndDate).slice(0, 10) : ''} onChange={(e) => handleShowComponentStageDate(comp.Id, 'WoodIssueEndDate', e.target.value, false)} />
                          {comp.WoodIssueEndDate && <Button color="light" size="sm" onClick={() => handleShowComponentStageDate(comp.Id, 'WoodIssueEndDate', '', false)}>×</Button>}
                        </div>
                      </div>
                    ) : (
                      <span className="small">{formatDisplayDate(comp.WoodIssueEndDate || comp.WoodIssueStartDate)}</span>
                    )}
                  </td>
                  <td className="small">{formatDisplayDate(comp.MachineStartDate)}</td>
                  <td className="small">{formatDisplayDate(comp.MachineEndDate)}</td>
                  <td>
                    <div className="d-flex justify-content-center gap-1 flex-wrap">
                      <Button color="primary" size="sm" onClick={() => handleOpenSequence(comp)}>{tr("Sequence")}</Button>
                      {canEditAny && comp.F_ContainerMasterL && comp.F_ComponentMaster && (
                        <Button
                          color="info"
                          size="sm"
                          outline
                          onClick={() => setJobCardEditorCtx({
                            isOpen: true,
                            jobCardId: 0,
                            containerLId: comp.F_ContainerMasterL,
                            componentId: comp.F_ComponentMaster,
                            title: `${comp.ComponentName || 'Component'} — Job Card Scan Editor`
                          })}
                          title={tr("Edit Job Card quantities & machine scans")}
                        >
                          <FaEdit className="me-1" />{tr("Job Cards")}
                        </Button>
                      )}
                    </div>
                  </td>
                  <td className="small">
                    {canEditAny ? (
                      <div className="d-flex flex-column gap-1" style={{ minWidth: '135px' }}>
                        <div className="d-flex align-items-center gap-1">
                          <Input type="date" bsSize="sm" value={comp.StorageStartDate ? String(comp.StorageStartDate).slice(0, 10) : ''} onChange={(e) => handleShowComponentStageDate(comp.Id, 'StorageStartDate', e.target.value, false)} />
                          {comp.StorageStartDate && <Button color="light" size="sm" onClick={() => handleShowComponentStageDate(comp.Id, 'StorageStartDate', '', false)}>×</Button>}
                        </div>
                        <div className="d-flex align-items-center gap-1">
                          <Input type="date" bsSize="sm" value={comp.StorageEndDate ? String(comp.StorageEndDate).slice(0, 10) : ''} onChange={(e) => handleShowComponentStageDate(comp.Id, 'StorageEndDate', e.target.value, false)} />
                          {comp.StorageEndDate && <Button color="light" size="sm" onClick={() => handleShowComponentStageDate(comp.Id, 'StorageEndDate', '', false)}>×</Button>}
                        </div>
                      </div>
                    ) : `${formatDisplayDate(comp.StorageStartDate)} → ${formatDisplayDate(comp.StorageEndDate)}`}
                  </td>
                  <td className="small">
                    {canEditAny ? (
                      <div className="d-flex flex-column gap-1" style={{ minWidth: '175px' }}>
                        <div className="d-flex align-items-center gap-1">
                          <Input type="datetime-local" bsSize="sm" value={comp.SandingStartDate ? String(comp.SandingStartDate).slice(0, 16) : ''} onChange={(e) => handleShowComponentStageDate(comp.Id, 'SandingStartDate', e.target.value, true)} />
                          {comp.SandingStartDate && <Button color="light" size="sm" onClick={() => handleShowComponentStageDate(comp.Id, 'SandingStartDate', '', true)}>×</Button>}
                        </div>
                        <div className="d-flex align-items-center gap-1">
                          <Input type="datetime-local" bsSize="sm" value={comp.SandingEndDate ? String(comp.SandingEndDate).slice(0, 16) : ''} onChange={(e) => handleShowComponentStageDate(comp.Id, 'SandingEndDate', e.target.value, true)} />
                          {comp.SandingEndDate && <Button color="light" size="sm" onClick={() => handleShowComponentStageDate(comp.Id, 'SandingEndDate', '', true)}>×</Button>}
                        </div>
                      </div>
                    ) : `${formatDisplayDate(comp.SandingStartDate)} → ${formatDisplayDate(comp.SandingEndDate)}`}
                  </td>
                </tr>
                );
              }) : (
                <tr><td colSpan="11" className="text-center text-muted">{tr("No components found.")}</td></tr>
              )}
            </tbody>
          </Table>
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" size="sm" onClick={() => setShowComponentModal(false)}>{tr("Close")}</Button>
        </ModalFooter>
      </Modal>

      {/* Sequence Details Read-Only Modal */}
      <Modal isOpen={showSequenceModal} toggle={() => setShowSequenceModal(false)} size="lg" contentClassName={isDark ? 'rss-dark-modal' : 'rss-light-modal'}>
        <ModalHeader toggle={() => setShowSequenceModal(false)}>
          <FaListOl className="me-2 text-primary" />{tr("\n          Machine Sequence — ")}<strong>{selectedComponent?.ComponentName}</strong>
        </ModalHeader>
        <ModalBody>
          {sequenceSummary.total > 0 && (
            <div className="mb-3 p-2 rounded" style={{ backgroundColor: subCardBg, border: `1px solid ${borderCol}` }}>
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 small mb-2">
                <div>{tr("\n                  Route Progress: ")}<strong style={{ color: getProgressColor(sequenceSummary.pct) }}>{sequenceSummary.done} / {sequenceSummary.total}</strong>{tr(" steps done\n                ")}</div>
                <div className="d-flex gap-1">
                  <Badge color="success" pill>{sequenceSummary.done}{tr(" Done")}</Badge>
                  <Badge color="warning" pill>{sequenceSummary.running}{tr(" Running")}</Badge>
                  <Badge color="secondary" pill>{sequenceSummary.queued}{tr(" Queued")}</Badge>
                </div>
              </div>
              <div style={{ height: '8px', backgroundColor: isDark ? '#334155' : '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                <div style={{ width: `${sequenceSummary.pct}%`, height: '100%', backgroundColor: getProgressColor(sequenceSummary.pct) }} />
              </div>
            </div>
          )}
          <Table bordered hover responsive size="sm" className="text-center align-middle">
            <thead className="table-light">
              <tr>
                <th>{tr("Series")}</th>
                <th className="text-start">{tr("Machine Name")}</th>
                <th>{tr("Start Date")}</th>
                <th>{tr("End Date")}</th>
                <th>{tr("Status")}</th>
              </tr>
            </thead>
            <tbody>
              {sequenceRows.length > 0 ? sequenceRows.map(m => (
                <tr key={m.Id}>
                  <td>{m.Series || m.Sequence || '-'}</td>
                  <td className="text-start fw-semibold">{m.MachineName}</td>
                  <td className="small">
                    {canEditAny ? (
                      <div className="d-flex align-items-center gap-1">
                        <Input type="datetime-local" bsSize="sm" value={m.StartDate ? String(m.StartDate).replace(' ', 'T').slice(0, 16) : ''} onChange={(e) => handleShowSequenceDate(m.Id, 'StartDate', e.target.value)} />
                        {m.StartDate && <Button color="light" size="sm" title={tr("Clear Start Date")} onClick={() => handleShowSequenceDate(m.Id, 'StartDate', '')}>×</Button>}
                      </div>
                    ) : formatDisplayDate(m.StartDate)}
                  </td>
                  <td className="small">
                    {canEditAny ? (
                      <div className="d-flex align-items-center gap-1">
                        <Input type="datetime-local" bsSize="sm" value={m.EndDate ? String(m.EndDate).replace(' ', 'T').slice(0, 16) : ''} onChange={(e) => handleShowSequenceDate(m.Id, 'EndDate', e.target.value)} />
                        {m.EndDate && <Button color="light" size="sm" title={tr("Clear End Date")} onClick={() => handleShowSequenceDate(m.Id, 'EndDate', '')}>×</Button>}
                      </div>
                    ) : formatDisplayDate(m.EndDate)}
                  </td>
                  <td>
                    <Badge color={m.EndDate ? 'success' : m.StartDate ? 'warning' : 'secondary'} pill>
                      {m.EndDate ? tr("Done") : m.StartDate ? 'Running' : 'Queued'}
                    </Badge>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan="5" className="text-center text-muted">{tr("No machine sequence data found.")}</td></tr>
              )}
            </tbody>
          </Table>
        </ModalBody>
        <ModalFooter className="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div>
            {canEditAny && selectedComponent?.F_ContainerMasterL && selectedComponent?.F_ComponentMaster && (
              <Button
                color="info"
                size="sm"
                onClick={() => setJobCardEditorCtx({
                  isOpen: true,
                  jobCardId: 0,
                  containerLId: selectedComponent.F_ContainerMasterL,
                  componentId: selectedComponent.F_ComponentMaster,
                  title: `${selectedComponent.ComponentName || 'Component'} — Job Card Scan Editor`
                })}
              >
                <FaEdit className="me-1" />{tr("Edit Job Card Scans")}
              </Button>
            )}
          </div>
          <div className="d-flex gap-2">
            {canEditAny && selectedComponent?.Id && (
              <Button color="danger" outline size="sm" onClick={handleClearAllShowSequence} disabled={isLoading}>
                <FaTrash className="me-1" />{tr("Clear All Dates")}
              </Button>
            )}
            <Button color="secondary" size="sm" onClick={() => setShowSequenceModal(false)}>{tr("Close")}</Button>
          </div>
        </ModalFooter>
      </Modal>

      {/* Level 4 Modal: Wood Issue Sheet Components (Read-Only) */}
      <Modal isOpen={showWoodIssueModal} toggle={() => setShowWoodIssueModal(false)} size="xl" contentClassName={isDark ? 'rss-dark-modal' : 'rss-light-modal'}>
        <ModalHeader toggle={() => setShowWoodIssueModal(false)}>
          <FaQrcode className="me-2 text-success" />{tr("\n          Wood Issue Components (Read-Only) — ")}{woodIssueContext?.ItemCode} ({woodIssueContext?.ItemName})
        </ModalHeader>
        <ModalBody style={{ maxHeight: '72vh', overflowY: 'auto' }}>
          {woodIssueLoading ? (
            <div className="text-center py-4"><Spinner color="primary" /></div>
          ) : woodIssueDetail?.header ? (
            <>
              <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px',
                padding: '12px', borderRadius: '8px', backgroundColor: subCardBg, border: `1px solid ${borderCol}`,
                marginBottom: '14px', fontSize: '12px'
              }}>
                <div><span className="text-muted d-block">{tr("Sheet / Batch")}</span><strong>#{woodIssueDetail.header.Id} / {woodIssueDetail.header.BatchNo || '-'}</strong></div>
                <div><span className="text-muted d-block">{tr("Container / Job Card")}</span><strong>{woodIssueDetail.header.ContainerNumber} / {woodIssueDetail.header.JobCardInitial || '-'}</strong></div>
                <div><span className="text-muted d-block">{tr("Issued Progress")}</span><strong className="text-success">{(woodIssueDetail.components || []).filter(c => c.IsIssued).length} / {(woodIssueDetail.components || []).length}</strong></div>
                <div><span className="text-muted d-block">{tr("Final / Issue CFT")}</span><strong>{Number(woodIssueDetail.header.TotalFinalCFT || 0).toFixed(2)} / {Number(woodIssueDetail.header.TotalIssueCFT || 0).toFixed(2)}</strong></div>
                <div><span className="text-muted d-block">{tr("Excess CFT")}</span><strong className={Number(woodIssueDetail.header.TotalExcessCFT || 0) > 0 ? 'text-danger' : ''}>{Number(woodIssueDetail.header.TotalExcessCFT || 0).toFixed(2)}</strong></div>
              </div>
              <Table bordered hover responsive size="sm" className="text-center align-middle" style={{ fontSize: '12px' }}>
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
                    {(canEditWoodIssue || canEditAny) && <th>{tr("Action")}</th>}
                  </tr>
                </thead>
                <tbody>
                  {(woodIssueDetail.components || []).map(comp => {
                    const wd = woodLineEdits[comp.Id] || {
                      BatchQtyIssue: String(comp.BatchQtyIssue ?? comp.BatchQty ?? 0),
                      IssuedDate: comp.IssuedDate ? String(comp.IssuedDate).replace(' ', 'T').substring(0, 16) : '',
                      IsIssued: Boolean(comp.IsIssued)
                    };
                    return (
                    <tr key={comp.Id} className={comp.IsIssued ? 'table-success' : ''}>
                      <td>{comp.SNo}</td>
                      <td className="text-start fw-semibold">{comp.Description}</td>
                      <td>{comp.CategoryName || '-'}</td>
                      <td>{`${comp.L1 || 0} x ${comp.W1 || 0} x ${comp.T1 || 0}`}</td>
                      <td>{`${comp.L2 || 0} x ${comp.W2 || 0} x ${comp.T2 || 0}`}</td>
                      <td>
                        {(canEditWoodIssue || canEditAny) ? (
                          <Input type="number" bsSize="sm" value={wd.BatchQtyIssue} onChange={(e) => setWoodLineEdits(p => ({ ...p, [comp.Id]: { ...wd, BatchQtyIssue: e.target.value } }))} style={{ width: '75px', margin: '0 auto' }} />
                        ) : (comp.BatchQtyIssue || comp.BatchQty || 0)}
                      </td>
                      <td>{Number(comp.FinalCFT || 0).toFixed(2)}</td>
                      <td>{Number(comp.IssueCFT || 0).toFixed(2)}</td>
                      <td className={Number(comp.ExcessIssueCFT || 0) > 0 ? 'text-danger fw-bold' : ''}>
                        {Number(comp.ExcessIssueCFT || 0).toFixed(2)}
                        {comp.ExtraLogCount > 0 && <Badge color="danger" pill className="ms-1">{comp.ExtraLogCount}</Badge>}
                      </td>
                      <td>
                        {(canEditWoodIssue || canEditAny) ? (
                          <div className="d-flex flex-column align-items-center gap-1">
                            <Input type="datetime-local" bsSize="sm" value={wd.IssuedDate} onChange={(e) => setWoodLineEdits(p => ({ ...p, [comp.Id]: { ...wd, IssuedDate: e.target.value, IsIssued: Boolean(e.target.value) } }))} style={{ width: '165px' }} />
                            <Badge color={wd.IsIssued ? 'success' : 'warning'} pill>{wd.IsIssued ? tr("Issued") : tr("Pending")}</Badge>
                          </div>
                        ) : (
                          comp.IsIssued ? (
                            <div>
                              <Badge color="success" pill>{tr("Issued")}</Badge>
                              <div style={{ fontSize: '10px', color: '#4b5563' }}>{comp.IssuedDate ? formatDisplayDate(comp.IssuedDate) : ''}</div>
                            </div>
                          ) : <Badge color="warning" pill>{tr("Pending")}</Badge>
                        )}
                      </td>
                      {(canEditWoodIssue || canEditAny) && (
                        <td>
                          <Button color="primary" size="sm" onClick={() => handleShowWoodLineSave(comp)} title={tr("Save Qty & Date")}>
                            <FaSave className="me-1" />{tr("Save")}
                          </Button>
                        </td>
                      )}
                    </tr>
                  );})}
                </tbody>
              </Table>
            </>
          ) : (
            <div className="text-center text-muted py-4">{tr("No Wood Issue sheet details found.")}</div>
          )}
        </ModalBody>
        <ModalFooter>
          {woodIssueDetail?.header?.Id && (
            <Button color="success" size="sm" onClick={() => openWoodIssueScannerPage(woodIssueDetail.header.Id)}>
              <FaExternalLinkAlt className="me-1" />{tr(" Open in Wood Issue Scanner\n            ")}</Button>
          )}
          <Button color="secondary" size="sm" onClick={() => setShowWoodIssueModal(false)}>{tr("Close")}</Button>
        </ModalFooter>
      </Modal>

      {/* Direct Department Batch Editor Modal inside ReportingShowSystem */}
      <Modal isOpen={Boolean(editingShowItem)} toggle={() => setEditingShowItem(null)} size="md" contentClassName={isDark ? 'rss-dark-modal' : 'rss-light-modal'}>
        <ModalHeader toggle={() => setEditingShowItem(null)}>
          <FaEdit className="me-2 text-primary" />
          {editingShowItem ? `${editingShowItem.ItemCode || ''} — ${selectedDepartment?.DepartmentName || ''}` : tr('Edit Entry')}
        </ModalHeader>
        <ModalBody>
          {editingShowItem && (() => {
            let showBatches = [];
            try {
              if (editingShowItem.OpenBatchesJson) showBatches = JSON.parse(editingShowItem.OpenBatchesJson);
            } catch {
              showBatches = [];
            }
            return (
              <div>
                <div className="small mb-2 text-muted">
                  {editingShowItem.ItemName} • {tr('Target')}: <strong>{Number(editingShowItem.Quantity || 0)}</strong> {tr('pcs')}
                </div>
                <TransferBatchHistoryPanel
                  batches={showBatches}
                  departmentId={selectedDepartment?.DepartmentId}
                  departmentName={selectedDepartment?.DepartmentName}
                  containerMasterId={editingShowItem.F_ContainerMaster || selectedContainer?.ContainerMasterId || 0}
                  containerMasterLId={editingShowItem.F_ContainerMasterL || editingShowItem.Id}
                  orderQty={Number(editingShowItem.Quantity || 0)}
                  canEdit={canEditAny}
                  canDelete={canDeleteAny}
                  allowOverrideDefault={true}
                  showQuickAdd={true}
                  baseRoot={baseRoot}
                  authUserId={authUserId}
                  getAuthHeaders={getAuthHeaders}
                  onChanged={async () => {
                    await activeRefreshRef.current?.();
                    if (selectedContainer?.ContainerMasterId && selectedDepartment) {
                      await loadDepartmentItems(selectedContainer.ContainerMasterId, selectedDepartment);
                    }
                    setEditingShowItem(null);
                  }}
                />
              </div>
            );
          })()}
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" size="sm" onClick={() => setEditingShowItem(null)}>{tr("Close")}</Button>
        </ModalFooter>
      </Modal>

      <JobCardLineEditorModal
        isOpen={jobCardEditorCtx.isOpen}
        toggle={() => setJobCardEditorCtx((prev) => ({ ...prev, isOpen: false }))}
        jobCardId={jobCardEditorCtx.jobCardId}
        containerLId={jobCardEditorCtx.containerLId}
        componentId={jobCardEditorCtx.componentId}
        title={jobCardEditorCtx.title}
        canEdit={canEditAny}
        onSaved={async () => {
          if (selectedComponent?.Id) {
            const list = await Fn_FillListData(dispatch, setListTarget(setSequenceRows), 'ComponentMachineData', `${API_URL_ByTransferMachine}/Id/${selectedComponent.Id}`);
            if (Array.isArray(list)) setSequenceRows(list);
          }
          if (selectedMachineItem?.Id) {
            const list2 = await Fn_FillListData(dispatch, setListTarget(setComponentRows), 'ComponentDetailsData', `${API_URL_ByTransferComponent}/Id/${selectedMachineItem.Id}`);
            if (Array.isArray(list2)) setComponentRows(list2);
          }
          await activeRefreshRef.current?.();
        }}
      />

      {isLoading && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(15, 23, 42, 0.35)', zIndex: 9999,
          display: 'flex', justifyContent: 'center', alignItems: 'center'
        }}>
          <Spinner color="primary" style={{ width: '3rem', height: '3rem' }} />
        </div>
      )}
      <ToastContainer position="top-right" autoClose={3000} />
    </div>
  );
};

export default ReportingShowSystem;
