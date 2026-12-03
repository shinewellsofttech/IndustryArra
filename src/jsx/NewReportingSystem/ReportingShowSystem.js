import React, { useState, useEffect, useMemo, useRef, useCallback, useContext } from 'react';
import {
  Row, Col, Card, CardHeader, CardBody, Modal, ModalHeader, ModalBody, ModalFooter,
  Button, Table, Spinner, Badge, Input
} from 'reactstrap';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import * as signalR from '@microsoft/signalr';
import ReactApexChart from 'react-apexcharts';
import * as XLSX from 'xlsx';
import { Fn_FillListData, Fn_GetReport } from '../../store/Functions';
import { API_WEB_URLS } from '../../constants/constAPI';
import { ThemeContext } from '../../context/ThemeContext';
import usePagePermissions from '../../helpers/usePagePermissions';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import {
  FaChartBar, FaBuilding, FaCogs, FaFolderOpen, FaList, FaListOl,
  FaQrcode, FaExternalLinkAlt, FaBoxes, FaSyncAlt, FaFileExcel,
  FaSearch, FaCheckCircle, FaSpinner, FaCircle, FaEdit, FaBroadcastTower
} from 'react-icons/fa';

const getProgressColor = (pct) => {
  const n = Number(pct || 0);
  if (n >= 100) return '#22c55e';
  if (n > 0) return '#f59e0b';
  return '#ef4444';
};

const getStatusMeta = (pct) => {
  const n = Number(pct || 0);
  if (n >= 100) return { key: 'DONE', label: 'Done', color: '#22c55e', badge: 'success' };
  if (n > 0) return { key: 'RUNNING', label: 'Running', color: '#3b82f6', badge: 'primary' };
  return { key: 'NOT_STARTED', label: 'Not Started', color: '#10b981', badge: 'secondary' };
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
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { background } = useContext(ThemeContext);
  const isDark = background?.value === 'dark';

  const { canView: canViewEntry } = usePagePermissions('ReportingEntrySystem');
  usePagePermissions('ReportingShowSystem');

  const [isLoading, setIsLoading] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [containers, setContainers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortMode, setSortMode] = useState('LATEST');
  const [searchQuery, setSearchQuery] = useState('');

  // Level 2: Departments Modal
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [selectedContainer, setSelectedContainer] = useState(null);
  const [departmentList, setDepartmentList] = useState([]);

  // Level 3: Department Item Details Modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [departmentItems, setDepartmentItems] = useState([]);
  const [itemSearch, setItemSearch] = useState('');

  // Level 3B: Machining Items -> Component Details -> Machine Sequence Modals
  const [showMachineModal, setShowMachineModal] = useState(false);
  const [machineItems, setMachineItems] = useState([]);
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

  const authUser = JSON.parse(localStorage.getItem('authUser') || '{}');
  const authUserId = authUser?.id || authUser?.UserId || 0;
  const authToken = localStorage.getItem('token') || authUser?.token || '';
  const baseRoot = (API_WEB_URLS.BASE || '').endsWith('/') ? API_WEB_URLS.BASE : `${API_WEB_URLS.BASE}/`;
  const WOOD_SCANNER_API = `${baseRoot}WoodIssueScanner/${authUserId}/token`;
  const getAuthHeaders = () => ({ headers: authToken ? { Authorization: `Bearer ${authToken}` } : {} });

  const API_URL_ByStatus = `${API_WEB_URLS.MASTER}/0/token/NewReportingByStatus`;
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
      const list = await Fn_FillListData(
        dispatch,
        setListTarget(setContainers),
        'ContainerArray',
        `${API_URL_ByStatus}/Id/0`
      );
      if (Array.isArray(list)) setContainers(list);
      setLastUpdated(new Date());
    } catch (err) {
      if (!silent) toast.error('Failed to load shipments.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [dispatch, API_URL_ByStatus]);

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
    const avgPct = all.length > 0
      ? all.reduce((sum, c) => sum + Number(c.CompletionPercentage || 0), 0) / all.length
      : 0;
    return {
      total: all.length,
      notStartedCount: notStarted.length,
      runningCount: running.length,
      doneCount: done.length,
      avgPct: Number(avgPct.toFixed(1)),
      runningList: running
    };
  }, [containers]);

  const filteredContainers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = (Array.isArray(containers) ? containers : []).filter(c => {
      const pct = Number(c.CompletionPercentage || 0);
      if (statusFilter === 'NOT_STARTED' && pct !== 0) return false;
      if (statusFilter === 'RUNNING' && (pct <= 0 || pct >= 100)) return false;
      if (statusFilter === 'DONE' && pct < 100) return false;
      if (q && !String(c.ContainerNumber || '').toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortMode === 'HIGHEST') {
      list = [...list].sort((a, b) => Number(b.CompletionPercentage || 0) - Number(a.CompletionPercentage || 0));
    } else if (sortMode === 'LOWEST') {
      list = [...list].sort((a, b) => Number(a.CompletionPercentage || 0) - Number(b.CompletionPercentage || 0));
    }
    return list;
  }, [containers, statusFilter, searchQuery, sortMode]);

  const topChartContainers = useMemo(() => {
    const active = [...(stats.runningList.length > 0 ? stats.runningList : containers)];
    return active
      .sort((a, b) => Number(b.CompletionPercentage || 0) - Number(a.CompletionPercentage || 0))
      .slice(0, 12);
  }, [stats.runningList, containers]);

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
      } else {
        toast.info('No Wood Issue sheet found for this item.');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load Wood Issue details.');
    } finally {
      setWoodIssueLoading(false);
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
      toast.info('No rows to export.');
      return;
    }
    const rows = filteredContainers.map((c, idx) => ({
      SNo: idx + 1,
      ContainerNumber: c.ContainerNumber,
      CompletionPercentage: Number(c.CompletionPercentage || 0),
      Status: getStatusMeta(c.CompletionPercentage).label
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Shipments');
    XLSX.writeFile(wb, `Reporting_Show_Summary_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // ApexCharts Options
  const textColor = isDark ? '#cbd5e1' : '#334155';
  const gridColor = isDark ? '#334155' : '#e2e8f0';

  const statusDonutOptions = useMemo(() => ({
    chart: {
      type: 'donut',
      background: 'transparent',
      events: {
        dataPointSelection: (_e, _ctx, cfg) => {
          const map = ['NOT_STARTED', 'RUNNING', 'DONE'];
          const picked = map[cfg.dataPointIndex];
          if (picked) setStatusFilter(prev => prev === picked ? 'ALL' : picked);
        }
      }
    },
    labels: ['Not Started', 'Running', 'Done'],
    colors: ['#10b981', '#3b82f6', '#8b5cf6'],
    theme: { mode: isDark ? 'dark' : 'light' },
    legend: { position: 'bottom', labels: { colors: textColor } },
    dataLabels: { enabled: true, formatter: (val) => `${val.toFixed(1)}%` },
    plotOptions: {
      pie: {
        donut: {
          size: '62%',
          labels: {
            show: true,
            total: {
              show: true,
              label: 'Shipments',
              color: textColor,
              formatter: () => `${stats.total}`
            }
          }
        }
      }
    },
    tooltip: {
      y: { formatter: (val) => `${val} containers (Click slice to filter)` }
    }
  }), [isDark, textColor, stats.total]);

  const topContainersBarOptions = useMemo(() => ({
    chart: {
      type: 'bar',
      background: 'transparent',
      toolbar: { show: false },
      events: {
        dataPointSelection: (_e, _ctx, cfg) => {
          const c = topChartContainers[cfg.dataPointIndex];
          if (c) handleContainerClick(c);
        }
      }
    },
    plotOptions: {
      bar: {
        horizontal: true,
        borderRadius: 5,
        barHeight: '62%',
        distributed: true
      }
    },
    colors: topChartContainers.map(c => getProgressColor(c.CompletionPercentage)),
    theme: { mode: isDark ? 'dark' : 'light' },
    legend: { show: false },
    dataLabels: {
      enabled: true,
      formatter: (val) => `${Number(val).toFixed(1)}%`,
      style: { fontSize: '11px', colors: ['#fff'] }
    },
    xaxis: {
      max: 100,
      categories: topChartContainers.map(c => c.ContainerNumber),
      labels: { style: { colors: textColor }, formatter: (v) => `${v}%` }
    },
    yaxis: {
      labels: { style: { colors: textColor, fontWeight: 600 } }
    },
    grid: { borderColor: gridColor },
    tooltip: {
      y: { formatter: (val) => `${Number(val).toFixed(2)}% complete (Click bar to inspect 13 stages)` }
    }
  }), [topChartContainers, isDark, textColor, gridColor]); // eslint-disable-line react-hooks/exhaustive-deps

  const deptBarOptions = useMemo(() => ({
    chart: {
      type: 'bar',
      background: 'transparent',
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
        horizontal: true,
        borderRadius: 5,
        barHeight: '64%',
        distributed: true
      }
    },
    colors: departmentList.map(d => getProgressColor(d.CompletionPercentage)),
    theme: { mode: isDark ? 'dark' : 'light' },
    legend: { show: false },
    dataLabels: {
      enabled: true,
      formatter: (val) => `${Number(val).toFixed(1)}%`,
      style: { fontSize: '11px', colors: ['#fff'] }
    },
    xaxis: {
      max: 100,
      categories: departmentList.map(d => `#${d.Sequence || '-'} ${d.DepartmentName}`),
      labels: { style: { colors: textColor }, formatter: (v) => `${v}%` }
    },
    yaxis: {
      labels: { style: { colors: textColor, fontWeight: 600 } }
    },
    grid: { borderColor: gridColor },
    tooltip: {
      y: { formatter: (val) => `${Number(val).toFixed(2)}% complete (Click bar for item details)` }
    }
  }), [departmentList, isDark, textColor, gridColor]); // eslint-disable-line react-hooks/exhaustive-deps

  const isWoodIssueDept = selectedDepartment?.PlanningStageKey === 'WoodIssue' || selectedDepartment?.DepartmentId === 8;

  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return (departmentItems || []).filter(item => {
      if (!q) return true;
      return (
        String(item.ItemCode || '').toLowerCase().includes(q) ||
        String(item.ItemName || '').toLowerCase().includes(q) ||
        String(item.JobCardInitial || '').toLowerCase().includes(q)
      );
    });
  }, [departmentItems, itemSearch]);

  const itemComparisonChartOptions = useMemo(() => ({
    chart: {
      type: 'bar',
      stacked: true,
      background: 'transparent',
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
      bar: { horizontal: false, borderRadius: 4, columnWidth: '52%' }
    },
    colors: ['#22c55e', isDark ? '#475569' : '#cbd5e1'],
    theme: { mode: isDark ? 'dark' : 'light' },
    xaxis: {
      categories: filteredItems.map(i => i.ItemCode || i.JobCardInitial || 'Item'),
      labels: { style: { colors: textColor }, rotate: -25 }
    },
    yaxis: {
      labels: { style: { colors: textColor } },
      title: { text: isWoodIssueDept ? 'Components' : 'Quantity', style: { color: textColor } }
    },
    legend: { position: 'top', labels: { colors: textColor } },
    grid: { borderColor: gridColor },
    tooltip: {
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
  }), [filteredItems, isWoodIssueDept, isDark, textColor, gridColor]); // eslint-disable-line react-hooks/exhaustive-deps

  const itemComparisonSeries = useMemo(() => {
    const completed = filteredItems.map(i =>
      isWoodIssueDept && Number(i.WoodIssueId || 0) > 0
        ? Number(i.WoodIssuedComponents || 0)
        : Number(i.ReportQty || 0)
    );
    const remaining = filteredItems.map(i =>
      isWoodIssueDept && Number(i.WoodIssueId || 0) > 0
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
      toolbar: { show: false },
      events: {
        dataPointSelection: (_e, _ctx, cfg) => {
          const item = machineItems[cfg.dataPointIndex];
          if (item) handleOpenMachineItem(item);
        }
      }
    },
    plotOptions: {
      bar: { horizontal: false, columnWidth: '62%', borderRadius: 4 }
    },
    colors: ['#84cc16', '#06b6d4', '#3b82f6', '#6366f1', '#f97316'],
    theme: { mode: isDark ? 'dark' : 'light' },
    dataLabels: {
      enabled: false
    },
    xaxis: {
      categories: machineItems.map(i => i.ItemCode || 'Item'),
      labels: { style: { colors: textColor, fontWeight: 600 }, rotate: -20 }
    },
    yaxis: {
      max: 100,
      labels: { style: { colors: textColor }, formatter: (v) => `${v}%` },
      title: { text: 'Completion %', style: { color: textColor } }
    },
    legend: { position: 'top', labels: { colors: textColor } },
    grid: { borderColor: gridColor },
    tooltip: {
      y: {
        formatter: (val, opts) => {
          const item = machineItems[opts.dataPointIndex];
          const extra = item ? ` (${item.CompletedMachineOps || 0}/${item.TotalMachineOps || 0} Ops)` : '';
          return `${Number(val || 0).toFixed(1)}%${extra} • Click bar for components`;
        }
      }
    }
  }), [machineItems, isDark, textColor, gridColor]); // eslint-disable-line react-hooks/exhaustive-deps

  const machiningItemsChartSeries = useMemo(() => ([
    { name: 'Wood Issue %', data: machineItems.map(i => Number(i.WoodIssuePct || 0)) },
    { name: 'Machining %', data: machineItems.map(i => Number(i.MachiningPct || 0)) },
    { name: 'Machine Ops %', data: machineItems.map(i => Number(i.MachineOpsPct || 0)) },
    { name: 'Storage %', data: machineItems.map(i => Number(i.StoragePct || 0)) },
    { name: 'Sanding %', data: machineItems.map(i => Number(i.SandingPct || 0)) }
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
    chart: { type: 'bar', stacked: true, background: 'transparent', toolbar: { show: false } },
    plotOptions: { bar: { horizontal: true, barHeight: '55%', borderRadius: 4 } },
    colors: ['#22c55e', '#f59e0b', isDark ? '#475569' : '#cbd5e1'],
    theme: { mode: isDark ? 'dark' : 'light' },
    xaxis: {
      categories: componentSubStageChart.categories,
      labels: { style: { colors: textColor } }
    },
    yaxis: { labels: { style: { colors: textColor, fontWeight: 600 } } },
    legend: { position: 'top', labels: { colors: textColor } },
    grid: { borderColor: gridColor }
  }), [componentSubStageChart.categories, isDark, textColor, gridColor]);

  // Sequence Modal Step Summary (Modal Level 3D)
  const sequenceSummary = useMemo(() => {
    const rows = Array.isArray(sequenceRows) ? sequenceRows : [];
    const done = rows.filter(r => !!r.EndDate).length;
    const running = rows.filter(r => !!r.StartDate && !r.EndDate).length;
    const queued = Math.max(0, rows.length - done - running);
    const pct = rows.length > 0 ? Number((((done * 100) + (running * 50)) / rows.length).toFixed(1)) : 0;
    return { total: rows.length, done, running, queued, pct };
  }, [sequenceRows]);

  const cardBg = isDark ? '#1e293b' : '#ffffff';
  const subCardBg = isDark ? '#0f172a' : '#f8fafc';
  const borderCol = isDark ? '#334155' : '#e2e8f0';

  return (
    <div className="container-fluid">
      {/* Header Bar */}
      <Card className="mb-3" style={{ backgroundColor: cardBg, borderColor: borderCol }}>
        <CardBody className="py-3">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <h4 className="mb-1 fw-bold d-flex align-items-center gap-2">
                <FaChartBar className="text-primary" />
                New Reporting Show — Live Production Analytics
                <Badge color={liveConnected ? 'success' : 'secondary'} pill style={{ fontSize: '11px' }}>
                  <FaBroadcastTower className="me-1" />
                  {liveConnected ? 'LIVE SYNC' : 'MANUAL'}
                </Badge>
                <Badge color="info" pill style={{ fontSize: '11px' }}>Read-Only View</Badge>
              </h4>
              <div className="text-muted small">
                Clickable multi-level production graphs synced with 13-stage Department Tracking &amp; Wood Issue Scanner
                {lastUpdated ? ` • Updated ${lastUpdated.toLocaleTimeString('en-GB')}` : ''}
              </div>
            </div>
            <div className="d-flex flex-wrap gap-2">
              {canViewEntry && (
                <Button color="outline-primary" size="sm" onClick={() => navigate('/ReportingEntrySystem')}>
                  <FaEdit className="me-1" /> Open Entry Mode
                </Button>
              )}
              <Button color="outline-success" size="sm" onClick={handleExportContainers}>
                <FaFileExcel className="me-1" /> Export Excel
              </Button>
              <Button color="primary" size="sm" onClick={() => fetchAllContainers(false)} disabled={isLoading}>
                <FaSyncAlt className={`me-1 ${isLoading ? 'fa-spin' : ''}`} /> Refresh
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Clickable KPI Cards */}
      <Row className="g-3 mb-3">
        {[
          { key: 'ALL', label: 'Total Shipments', val: stats.total, sub: `Avg Completion: ${stats.avgPct}%`, color: '#6366f1', icon: FaBoxes },
          { key: 'NOT_STARTED', label: 'Not Started', val: stats.notStartedCount, sub: '0% progress', color: '#10b981', icon: FaCircle },
          { key: 'RUNNING', label: 'Running', val: stats.runningCount, sub: 'In-progress on floor', color: '#3b82f6', icon: FaSpinner },
          { key: 'DONE', label: 'Completed (Done)', val: stats.doneCount, sub: '100% across stages', color: '#8b5cf6', icon: FaCheckCircle }
        ].map(kpi => {
          const Icon = kpi.icon;
          const isActive = statusFilter === kpi.key;
          return (
            <Col lg="3" sm="6" key={kpi.key}>
              <Card
                onClick={() => setStatusFilter(prev => prev === kpi.key && kpi.key !== 'ALL' ? 'ALL' : kpi.key)}
                style={{
                  cursor: 'pointer',
                  backgroundColor: cardBg,
                  border: `2px solid ${isActive ? kpi.color : borderCol}`,
                  borderLeft: `5px solid ${kpi.color}`,
                  transition: 'transform 0.15s ease'
                }}
              >
                <CardBody className="py-3">
                  <div className="d-flex justify-content-between align-items-center">
                    <div>
                      <div className="text-muted small fw-semibold">{kpi.label}</div>
                      <h3 className="mb-0 fw-bold" style={{ color: kpi.color }}>{kpi.val}</h3>
                      <div className="text-muted" style={{ fontSize: '11px' }}>{kpi.sub}</div>
                    </div>
                    <Icon size={28} style={{ color: kpi.color, opacity: 0.85 }} />
                  </div>
                </CardBody>
              </Card>
            </Col>
          );
        })}
      </Row>

      {/* Clickable Interactive Graphs (Replacing Pie Charts) */}
      <Row className="g-3 mb-3">
        <Col lg="4" md="5">
          <Card style={{ height: '100%', backgroundColor: cardBg, borderColor: borderCol }}>
            <CardHeader className="py-2 d-flex justify-content-between align-items-center">
              <h6 className="mb-0 fw-bold">Lifecycle Status Breakdown</h6>
              <small className="text-muted">Click slice to filter</small>
            </CardHeader>
            <CardBody>
              <ReactApexChart
                options={statusDonutOptions}
                series={[stats.notStartedCount, stats.runningCount, stats.doneCount]}
                type="donut"
                height={300}
              />
            </CardBody>
          </Card>
        </Col>
        <Col lg="8" md="7">
          <Card style={{ height: '100%', backgroundColor: cardBg, borderColor: borderCol }}>
            <CardHeader className="py-2 d-flex justify-content-between align-items-center">
              <h6 className="mb-0 fw-bold">Top Active Shipments Progress (%)</h6>
              <small className="text-muted">Click any bar to inspect 13 stages</small>
            </CardHeader>
            <CardBody>
              {topChartContainers.length > 0 ? (
                <ReactApexChart
                  options={topContainersBarOptions}
                  series={[{ name: 'Completion %', data: topChartContainers.map(c => Number(c.CompletionPercentage || 0)) }]}
                  type="bar"
                  height={300}
                />
              ) : (
                <div className="text-center text-muted py-5">No container progress data available.</div>
              )}
            </CardBody>
          </Card>
        </Col>
      </Row>

      {/* Searchable Container Directory */}
      <Card style={{ backgroundColor: cardBg, borderColor: borderCol }}>
        <CardHeader className="py-3">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <h6 className="mb-0 fw-bold">
              Shipments Directory ({filteredContainers.length})
              {statusFilter !== 'ALL' && (
                <Badge color="info" className="ms-2" style={{ cursor: 'pointer' }} onClick={() => setStatusFilter('ALL')}>
                  Filter: {statusFilter} ×
                </Badge>
              )}
            </h6>
            <div className="d-flex flex-wrap gap-2 align-items-center">
              <div className="input-group input-group-sm" style={{ width: '240px' }}>
                <span className="input-group-text"><FaSearch /></span>
                <Input
                  bsSize="sm"
                  placeholder="Search container..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <Input
                type="select"
                bsSize="sm"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value)}
                style={{ width: '150px' }}
              >
                <option value="LATEST">Sort: Latest First</option>
                <option value="HIGHEST">Sort: Highest %</option>
                <option value="LOWEST">Sort: Lowest %</option>
              </Input>
            </div>
          </div>
        </CardHeader>
        <CardBody>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '14px' }}>
            {filteredContainers.length > 0 ? filteredContainers.map(c => {
              const pct = Number(c.CompletionPercentage || 0);
              const meta = getStatusMeta(pct);
              const pColor = getProgressColor(pct);
              return (
                <div
                  key={c.ContainerMasterId}
                  onClick={() => handleContainerClick(c)}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    backgroundColor: subCardBg,
                    border: `1px solid ${borderCol}`,
                    borderTop: `4px solid ${pColor}`,
                    cursor: 'pointer',
                    transition: 'transform 0.15s ease, box-shadow 0.15s ease'
                  }}
                >
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="fw-bold" style={{ fontSize: '15px' }}>{c.ContainerNumber}</span>
                    <Badge color={meta.badge} pill style={{ fontSize: '10px' }}>{meta.label}</Badge>
                  </div>
                  <div className="d-flex justify-content-between small mb-1">
                    <span className="text-muted">Overall Progress</span>
                    <strong style={{ color: pColor }}>{pct.toFixed(2)}%</strong>
                  </div>
                  <div style={{ height: '8px', backgroundColor: isDark ? '#334155' : '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: '100%', backgroundColor: pColor }} />
                  </div>
                  <div className="text-muted mt-2" style={{ fontSize: '11px' }}>
                    Click to inspect 13-stage graph →
                  </div>
                </div>
              );
            }) : (
              <div className="text-center text-muted py-4" style={{ gridColumn: '1 / -1' }}>
                No matching containers found.
              </div>
            )}
          </div>
        </CardBody>
      </Card>

      {/* Level 2 Modal: 13-Stage Department Analytics */}
      <Modal isOpen={showDeptModal} toggle={() => setShowDeptModal(false)} size="xl">
        <ModalHeader toggle={() => setShowDeptModal(false)}>
          <FaBuilding className="me-2 text-primary" />
          13-Stage Department Progress — <strong>{selectedContainer?.ContainerNumber}</strong>
        </ModalHeader>
        <ModalBody style={{ maxHeight: '76vh', overflowY: 'auto' }}>
          {departmentList.length > 0 ? (
            <>
              <Card className="mb-3" style={{ backgroundColor: subCardBg, borderColor: borderCol }}>
                <CardBody className="py-2">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <strong className="small">Stage-Wise Completion Graph (%)</strong>
                    <small className="text-muted">Click any stage bar to drill into items / Wood Issue / Machining</small>
                  </div>
                  <ReactApexChart
                    options={deptBarOptions}
                    series={[{ name: 'Completion %', data: departmentList.map(d => Number(d.CompletionPercentage || 0)) }]}
                    type="bar"
                    height={Math.max(260, departmentList.length * 28)}
                  />
                </CardBody>
              </Card>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))', gap: '12px' }}>
                {departmentList.map(dept => {
                  const pct = Number(dept.CompletionPercentage || 0);
                  const pColor = getProgressColor(pct);
                  return (
                    <div
                      key={dept.DepartmentId}
                      onClick={() => handleDepartmentClick(dept)}
                      style={{
                        padding: '12px',
                        borderRadius: '8px',
                        backgroundColor: subCardBg,
                        border: `1px solid ${borderCol}`,
                        borderLeft: `4px solid ${dept.ColorCode || pColor}`,
                        cursor: 'pointer'
                      }}
                    >
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <span className="text-muted fw-bold" style={{ fontSize: '11px' }}>#{dept.Sequence || '-'}</span>
                        <div className="d-flex gap-1">
                          {(dept.IsParallel === true || dept.IsParallel === 1) && (
                            <Badge color="info" pill style={{ fontSize: '9px' }}>Parallel</Badge>
                          )}
                          {(dept.RequiresConvergence === true || dept.RequiresConvergence === 1) && (
                            <Badge color="warning" pill style={{ fontSize: '9px' }}>Convergence</Badge>
                          )}
                        </div>
                      </div>
                      <div className="fw-bold mb-1" style={{ fontSize: '14px' }}>{dept.DepartmentName}</div>
                      {dept.PlanningStageKey === 'WoodIssue' && (
                        <div className="mb-2">
                          <Badge color={dept.WoodIssueSheetCount > 0 ? 'success' : 'secondary'} pill style={{ fontSize: '10px' }}>
                            <FaQrcode className="me-1" />
                            {dept.WoodIssueSheetCount > 0
                              ? `${dept.WoodIssuedCompCount || 0}/${dept.WoodTotalCompCount || 0} Comp Issued (${dept.WoodIssueSheetCount} Sheets)`
                              : 'Scanner Synced'}
                          </Badge>
                        </div>
                      )}
                      <div className="d-flex justify-content-between small mb-1">
                        <span className="text-muted">Stage Completion</span>
                        <strong style={{ color: pColor }}>{pct.toFixed(1)}%</strong>
                      </div>
                      <div style={{ height: '7px', backgroundColor: isDark ? '#334155' : '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: '100%', backgroundColor: pColor }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="text-center text-muted py-4">No department data available.</div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" size="sm" onClick={() => setShowDeptModal(false)}>Close</Button>
        </ModalFooter>
      </Modal>

      {/* Level 3 Modal: Stage Item Breakdown (Read-Only + Clickable Bar Graph) */}
      <Modal isOpen={showItemModal} toggle={() => setShowItemModal(false)} size="xl">
        <ModalHeader toggle={() => setShowItemModal(false)}>
          <FaChartBar className="me-2 text-success" />
          {isWoodIssueDept ? 'Wood Issue Live Analytics' : 'Stage Item Breakdown'} — <strong>{selectedDepartment?.DepartmentName}</strong> ({selectedContainer?.ContainerNumber})
        </ModalHeader>
        <ModalBody style={{ maxHeight: '76vh', overflowY: 'auto' }}>
          {isWoodIssueDept && (
            <div className="mb-3 p-3 rounded d-flex flex-wrap justify-content-between align-items-center gap-2"
                 style={{ background: 'linear-gradient(135deg, #ecfdf5 0%, #eff6ff 100%)', border: '1px solid #a7f3d0', color: '#065f46' }}>
              <div>
                <div className="fw-bold small d-flex align-items-center gap-1">
                  <FaQrcode /> Synced with Wood Issue Scanner Reporting
                </div>
                <div className="small text-dark mt-1">
                  Sheets: <strong>{departmentItems.filter(i => i.WoodIssueId > 0).length}</strong> | Components Issued:{' '}
                  <strong>
                    {departmentItems.reduce((a, i) => a + Number(i.WoodIssuedComponents || 0), 0)} /{' '}
                    {departmentItems.reduce((a, i) => a + Number(i.WoodTotalComponents || 0), 0)}
                  </strong> | Issue CFT:{' '}
                  <strong>{departmentItems.reduce((a, i) => a + Number(i.TotalIssueCFT || 0), 0).toFixed(2)}</strong> | Excess CFT:{' '}
                  <strong>{departmentItems.reduce((a, i) => a + Number(i.TotalExcessCFT || 0), 0).toFixed(2)}</strong>
                </div>
              </div>
              <Button color="success" size="sm" onClick={() => openWoodIssueScannerPage()}>
                <FaQrcode className="me-1" /> Open Wood Issue Scanner
              </Button>
            </div>
          )}

          {filteredItems.length > 0 && (
            <Card className="mb-3" style={{ backgroundColor: subCardBg, borderColor: borderCol }}>
              <CardBody className="py-2">
                <div className="d-flex flex-wrap justify-content-between align-items-center mb-2 gap-2">
                  <strong className="small">
                    {isWoodIssueDept ? 'Item-Wise Issued vs Pending Components (Click bar to inspect Sheet)' : 'Item-Wise Reported vs Remaining Qty'}
                  </strong>
                  <Input
                    bsSize="sm"
                    placeholder="Filter items / job card..."
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    style={{ width: '220px' }}
                  />
                </div>
                <ReactApexChart
                  options={itemComparisonChartOptions}
                  series={itemComparisonSeries}
                  type="bar"
                  height={250}
                />
              </CardBody>
            </Card>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(275px, 1fr))', gap: '12px' }}>
            {filteredItems.length > 0 ? filteredItems.map(item => {
              const hasWoodSheet = isWoodIssueDept && Number(item.WoodIssueId || 0) > 0;
              const doneVal = hasWoodSheet ? Number(item.WoodIssuedComponents || 0) : Number(item.ReportQty || 0);
              const totalVal = hasWoodSheet ? Number(item.WoodTotalComponents || 0) : Number(item.Quantity || 0);
              const pct = totalVal > 0 ? (doneVal * 100) / totalVal : 0;
              const pColor = getProgressColor(pct);
              return (
                <div
                  key={item.F_ContainerMasterL || item.Id}
                  style={{
                    padding: '14px',
                    borderRadius: '8px',
                    backgroundColor: subCardBg,
                    border: `1px solid ${borderCol}`,
                    borderTop: `3px solid ${pColor}`
                  }}
                >
                  <div className="d-flex justify-content-between align-items-start mb-2">
                    <div>
                      <div className="fw-bold">{item.ItemCode}</div>
                      <div className="text-muted small">{item.ItemName}</div>
                    </div>
                    {hasWoodSheet ? (
                      <Badge color={pct >= 100 ? 'success' : pct > 0 ? 'warning' : 'secondary'}>Sheet #{item.WoodIssueId}</Badge>
                    ) : (
                      <Badge color={pct >= 100 ? 'success' : pct > 0 ? 'primary' : 'secondary'}>{pct.toFixed(0)}%</Badge>
                    )}
                  </div>

                  <div style={{ height: '7px', backgroundColor: isDark ? '#334155' : '#e2e8f0', borderRadius: '999px', overflow: 'hidden', marginBottom: '10px' }}>
                    <div style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: '100%', backgroundColor: pColor }} />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '11px' }} className="mb-2">
                    <div><span className="text-muted">Job Card:</span> <strong>{item.JobCardInitial || '-'}</strong></div>
                    <div><span className="text-muted">Contract:</span> <strong>{item.ContractNo || '-'}</strong></div>
                    <div><span className="text-muted">{hasWoodSheet ? 'Issued Comp:' : 'Qty:'}</span> <strong>{doneVal} / {totalVal}</strong></div>
                    <div><span className="text-muted">AL Code:</span> <strong>{item.ALCode || '-'}</strong></div>
                    <div><span className="text-muted">Start:</span> <strong>{formatDisplayDate(item.StartDate)}</strong></div>
                    <div><span className="text-muted">End:</span> <strong>{formatDisplayDate(item.EndDate)}</strong></div>
                    {hasWoodSheet && (
                      <>
                        <div><span className="text-muted">Issue CFT:</span> <strong>{Number(item.TotalIssueCFT || 0).toFixed(2)}</strong></div>
                        <div><span className="text-muted">Excess CFT:</span> <strong className={Number(item.TotalExcessCFT || 0) > 0 ? 'text-danger' : ''}>{Number(item.TotalExcessCFT || 0).toFixed(2)}</strong></div>
                      </>
                    )}
                  </div>

                  {hasWoodSheet && (
                    <div className="d-flex gap-2 mt-2">
                      <Button color="primary" size="sm" style={{ flex: 1, fontSize: '11px' }} onClick={() => handleOpenWoodIssueSheet(item)}>
                        <FaBoxes className="me-1" /> Components ({doneVal}/{totalVal})
                      </Button>
                      <Button color="success" size="sm" outline style={{ fontSize: '11px' }} onClick={() => openWoodIssueScannerPage(item.WoodIssueId, item.F_ContainerMasterL, item.F_ItemMaster)}>
                        <FaQrcode />
                      </Button>
                    </div>
                  )}
                </div>
              );
            }) : (
              <div className="text-center text-muted py-4" style={{ gridColumn: '1 / -1' }}>No item records found.</div>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" size="sm" onClick={() => setShowItemModal(false)}>Close</Button>
        </ModalFooter>
      </Modal>

      {/* Level 3B Modal: Machine Department Items (Graphical Analytics) */}
      <Modal isOpen={showMachineModal} toggle={() => setShowMachineModal(false)} size="xl">
        <ModalHeader toggle={() => setShowMachineModal(false)}>
          <FaCogs className="me-2 text-info" />
          Machining Items Analytics — <strong>{selectedDepartment?.DepartmentName}</strong> ({selectedContainer?.ContainerNumber})
        </ModalHeader>
        <ModalBody style={{ maxHeight: '76vh', overflowY: 'auto' }}>
          {machineItems.length > 0 && (
            <>
              {/* KPI Strip */}
              <Row className="g-2 mb-3">
                {[
                  { label: 'Total Items', value: machiningSummary.itemCount, sub: `${machiningSummary.totalComps} Components`, color: '#6366f1' },
                  { label: 'Machining Progress', value: `${machiningSummary.avgMachPct}%`, sub: `${machiningSummary.machDone} Done • ${machiningSummary.machRun} Run`, color: '#06b6d4' },
                  { label: 'Machine Operations', value: `${machiningSummary.opsPct}%`, sub: `${machiningSummary.doneOps} / ${machiningSummary.totalOps} Ops Done`, color: '#3b82f6' },
                  { label: 'Wood Issue (Scanner)', value: `${machiningSummary.woodDone} / ${machiningSummary.woodTotal}`, sub: `${machiningSummary.woodTotal > 0 ? ((machiningSummary.woodDone * 100) / machiningSummary.woodTotal).toFixed(1) : '0.0'}% Comp Issued`, color: '#84cc16' }
                ].map((k) => (
                  <Col md="3" sm="6" key={k.label}>
                    <div style={{
                      padding: '10px 14px',
                      borderRadius: '8px',
                      backgroundColor: subCardBg,
                      border: `1px solid ${borderCol}`,
                      borderLeft: `4px solid ${k.color}`
                    }}>
                      <div className="text-muted small fw-semibold">{k.label}</div>
                      <div className="fs-5 fw-bold" style={{ color: k.color }}>{k.value}</div>
                      <div className="text-muted" style={{ fontSize: '11px' }}>{k.sub}</div>
                    </div>
                  </Col>
                ))}
              </Row>

              {/* Clickable Item-Wise Multi-Stage Progress Graph */}
              <Card className="mb-3" style={{ backgroundColor: subCardBg, borderColor: borderCol }}>
                <CardBody className="py-2">
                  <div className="d-flex justify-content-between align-items-center mb-1 flex-wrap gap-2">
                    <strong className="small">Item-Wise Sub-Stage &amp; Machine Ops Progress (%)</strong>
                    <small className="text-muted">Click any item bar to inspect its components &amp; sequences</small>
                  </div>
                  <ReactApexChart
                    options={machiningItemsChartOptions}
                    series={machiningItemsChartSeries}
                    type="bar"
                    height={265}
                  />
                </CardBody>
              </Card>
            </>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(295px, 1fr))', gap: '12px' }}>
            {machineItems.length > 0 ? machineItems.map(item => {
              const machPct = Number(item.MachiningPct || 0);
              const opsPct = Number(item.MachineOpsPct || 0);
              const woodPct = Number(item.WoodIssuePct || 0);
              const storePct = Number(item.StoragePct || 0);
              const sandPct = Number(item.SandingPct || 0);
              const mColor = getProgressColor(machPct);
              return (
                <div
                  key={item.Id}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    backgroundColor: subCardBg,
                    border: `1px solid ${borderCol}`,
                    borderTop: `4px solid ${mColor}`
                  }}
                >
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                    <div>
                      <div className="fw-bold" style={{ fontSize: '15px' }}>{item.ItemCode}</div>
                      <div className="text-muted small">{item.ItemName}</div>
                    </div>
                    <Badge color={machPct >= 100 ? 'success' : machPct > 0 ? 'info' : 'secondary'} pill style={{ fontSize: '11px' }}>
                      {machPct.toFixed(1)}%
                    </Badge>
                  </div>
                  <div className="small mb-2">
                    Qty: <strong>{item.Quantity}</strong> | Contract: <strong>{item.ContractNo || '-'}</strong> | Comp: <strong>{item.TotalComponents || 0}</strong>
                  </div>

                  {/* Overall Machine Ops Bar */}
                  <div className="mb-2 p-2 rounded" style={{ backgroundColor: isDark ? '#1e293b' : '#ffffff', border: `1px solid ${borderCol}` }}>
                    <div className="d-flex justify-content-between" style={{ fontSize: '11px' }}>
                      <span className="fw-semibold text-primary">Machine Operations</span>
                      <strong>{item.CompletedMachineOps || 0}/{item.TotalMachineOps || 0} ops ({opsPct.toFixed(1)}%)</strong>
                    </div>
                    <div style={{ height: '7px', backgroundColor: isDark ? '#334155' : '#e2e8f0', borderRadius: '999px', overflow: 'hidden', marginTop: '4px' }}>
                      <div style={{ width: `${Math.min(100, Math.max(0, opsPct))}%`, height: '100%', backgroundColor: '#3b82f6' }} />
                    </div>
                  </div>

                  {/* 4 Sub-Stage Mini Bars */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px' }} className="mb-2">
                    {[
                      { name: 'Wood Issue', count: `${item.WoodIssueDoneCount || 0}/${item.WoodIssueTotalCount || 0}`, pct: woodPct, col: '#84cc16' },
                      { name: 'Machining', count: `${item.MachiningDoneCount || 0}/${item.TotalComponents || 0}`, pct: machPct, col: '#06b6d4' },
                      { name: 'Storage', count: `${item.StorageDoneCount || 0}/${item.TotalComponents || 0}`, pct: storePct, col: '#6366f1' },
                      { name: 'Sanding', count: `${item.SandingDoneCount || 0}/${item.TotalComponents || 0}`, pct: sandPct, col: '#f97316' }
                    ].map(sub => (
                      <div key={sub.name}>
                        <div className="d-flex justify-content-between">
                          <span className="text-muted">{sub.name}</span>
                          <strong>{sub.count}</strong>
                        </div>
                        <div style={{ height: '5px', backgroundColor: isDark ? '#334155' : '#e2e8f0', borderRadius: '999px', overflow: 'hidden', marginTop: '2px' }}>
                          <div style={{ width: `${Math.min(100, Math.max(0, sub.pct))}%`, height: '100%', backgroundColor: sub.col }} />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="d-flex justify-content-between text-muted mb-2" style={{ fontSize: '10px' }}>
                    <span>Start: {formatDisplayDate(item.EarliestMachiningStart)}</span>
                    <span>Last: {formatDisplayDate(item.LatestMachiningEnd)}</span>
                  </div>

                  <Button color="info" size="sm" style={{ width: '100%', fontWeight: '600' }} onClick={() => handleOpenMachineItem(item)}>
                    <FaFolderOpen className="me-1" /> View Components ({item.MachiningDoneCount || 0}/{item.TotalComponents || 0} Done)
                  </Button>
                </div>
              );
            }) : (
              <div className="text-center text-muted py-4" style={{ gridColumn: '1 / -1' }}>No machine department items found.</div>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" size="sm" onClick={() => setShowMachineModal(false)}>Close</Button>
        </ModalFooter>
      </Modal>

      {/* Component Details Read-Only Modal */}
      <Modal isOpen={showComponentModal} toggle={() => setShowComponentModal(false)} fullscreen>
        <ModalHeader toggle={() => setShowComponentModal(false)}>
          <FaList className="me-2" />
          Component Tracking Details (Read-Only) — <strong>{selectedMachineItem?.ItemCode}</strong> ({selectedMachineItem?.ItemName})
        </ModalHeader>
        <ModalBody style={{ overflowX: 'auto' }}>
          {componentRows.length > 0 && (
            <Card className="mb-3" style={{ backgroundColor: subCardBg, borderColor: borderCol, height: 'auto', flex: '0 0 auto' }}>
              <CardBody className="py-2">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-1">
                  <strong className="small">Component Sub-Stage Breakdown (Wood Issue • Machining • Storage • Sanding)</strong>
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
                  height={175}
                />
              </CardBody>
            </Card>
          )}
          <div className="mb-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
            <Input
              bsSize="sm"
              placeholder="Search component..."
              value={componentSearch}
              onChange={(e) => setComponentSearch(e.target.value)}
              style={{ maxWidth: '280px' }}
            />
            <div className="small text-muted">
              Showing: <strong>{filteredComponents.length} / {componentRows.length}</strong> components • Wood Issue synced live with Scanner
            </div>
          </div>
          <Table bordered hover responsive size="sm" className="text-center align-middle" style={{ minWidth: '1120px' }}>
            <thead className="table-light">
              <tr>
                <th>Component</th>
                <th>Size</th>
                <th>Stages Done</th>
                <th>Wood Issue Status</th>
                <th>Wood Issued Date</th>
                <th>Machine Start</th>
                <th>Machine End</th>
                <th>Sequence</th>
                <th>Storage Start / End</th>
                <th>Sanding Start / End</th>
              </tr>
            </thead>
            <tbody>
              {filteredComponents.length > 0 ? filteredComponents.map(comp => {
                const woodDone = comp.HasWoodIssueSheet ? !!comp.WoodIsIssued : !!comp.WoodIssueEndDate;
                const machDone = !!comp.MachineEndDate;
                const storeDone = !!comp.StorageEndDate;
                const sandDone = !!comp.SandingEndDate;
                const stagesDoneCount = [woodDone, machDone, storeDone, sandDone].filter(Boolean).length;
                const stagePct = (stagesDoneCount * 100) / 4;
                return (
                <tr key={comp.Id}>
                  <td className="text-start fw-semibold">{comp.ComponentName}</td>
                  <td>{comp.Size}</td>
                  <td style={{ minWidth: '110px' }}>
                    <div className="small fw-bold" style={{ color: getProgressColor(stagePct) }}>{stagesDoneCount}/4 ({stagePct}%)</div>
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
                    <div className="d-flex align-items-center justify-content-center gap-1">
                      <span className="small">{formatDisplayDate(comp.WoodIsIssued ? comp.WoodIssuedDate : (comp.WoodIssueEndDate || comp.WoodIssueStartDate))}</span>
                      {comp.HasWoodIssueSheet && (
                        <Button
                          color="success"
                          size="sm"
                          outline
                          style={{ padding: '1px 5px', fontSize: '10px' }}
                          onClick={() => openWoodIssueScannerPage(comp.WoodIssueId, comp.F_ContainerMasterL, comp.F_ItemMaster, comp.F_ComponentMaster)}
                          title="Open in Wood Issue Scanner"
                        >
                          <FaQrcode />
                        </Button>
                      )}
                    </div>
                  </td>
                  <td className="small">{formatDisplayDate(comp.MachineStartDate)}</td>
                  <td className="small">{formatDisplayDate(comp.MachineEndDate)}</td>
                  <td>
                    <Button color="primary" size="sm" onClick={() => handleOpenSequence(comp)}>Sequence</Button>
                  </td>
                  <td className="small">{formatDisplayDate(comp.StorageStartDate)} → {formatDisplayDate(comp.StorageEndDate)}</td>
                  <td className="small">{formatDisplayDate(comp.SandingStartDate)} → {formatDisplayDate(comp.SandingEndDate)}</td>
                </tr>
                );
              }) : (
                <tr><td colSpan="10" className="text-center text-muted">No components found.</td></tr>
              )}
            </tbody>
          </Table>
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" size="sm" onClick={() => setShowComponentModal(false)}>Close</Button>
        </ModalFooter>
      </Modal>

      {/* Sequence Details Read-Only Modal */}
      <Modal isOpen={showSequenceModal} toggle={() => setShowSequenceModal(false)} size="lg">
        <ModalHeader toggle={() => setShowSequenceModal(false)}>
          <FaListOl className="me-2 text-primary" />
          Machine Sequence (Read-Only) — <strong>{selectedComponent?.ComponentName}</strong>
        </ModalHeader>
        <ModalBody>
          {sequenceSummary.total > 0 && (
            <div className="mb-3 p-2 rounded" style={{ backgroundColor: subCardBg, border: `1px solid ${borderCol}` }}>
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 small mb-2">
                <div>
                  Route Progress: <strong style={{ color: getProgressColor(sequenceSummary.pct) }}>{sequenceSummary.pct}%</strong> ({sequenceSummary.done}/{sequenceSummary.total} steps done)
                </div>
                <div className="d-flex gap-1">
                  <Badge color="success" pill>{sequenceSummary.done} Done</Badge>
                  <Badge color="warning" pill>{sequenceSummary.running} Running</Badge>
                  <Badge color="secondary" pill>{sequenceSummary.queued} Queued</Badge>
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
                <th>Series</th>
                <th className="text-start">Machine Name</th>
                <th>Start Date</th>
                <th>End Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {sequenceRows.length > 0 ? sequenceRows.map(m => (
                <tr key={m.Id}>
                  <td>{m.Series || m.Sequence || '-'}</td>
                  <td className="text-start fw-semibold">{m.MachineName}</td>
                  <td className="small">{formatDisplayDate(m.StartDate)}</td>
                  <td className="small">{formatDisplayDate(m.EndDate)}</td>
                  <td>
                    <Badge color={m.EndDate ? 'success' : m.StartDate ? 'warning' : 'secondary'} pill>
                      {m.EndDate ? 'Done' : m.StartDate ? 'Running' : 'Queued'}
                    </Badge>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan="5" className="text-center text-muted">No machine sequence data found.</td></tr>
              )}
            </tbody>
          </Table>
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" size="sm" onClick={() => setShowSequenceModal(false)}>Close</Button>
        </ModalFooter>
      </Modal>

      {/* Level 4 Modal: Wood Issue Sheet Components (Read-Only) */}
      <Modal isOpen={showWoodIssueModal} toggle={() => setShowWoodIssueModal(false)} size="xl">
        <ModalHeader toggle={() => setShowWoodIssueModal(false)}>
          <FaQrcode className="me-2 text-success" />
          Wood Issue Components (Read-Only) — {woodIssueContext?.ItemCode} ({woodIssueContext?.ItemName})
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
                <div><span className="text-muted d-block">Sheet / Batch</span><strong>#{woodIssueDetail.header.Id} / {woodIssueDetail.header.BatchNo || '-'}</strong></div>
                <div><span className="text-muted d-block">Container / Job Card</span><strong>{woodIssueDetail.header.ContainerNumber} / {woodIssueDetail.header.JobCardInitial || '-'}</strong></div>
                <div><span className="text-muted d-block">Issued Progress</span><strong className="text-success">{(woodIssueDetail.components || []).filter(c => c.IsIssued).length} / {(woodIssueDetail.components || []).length}</strong></div>
                <div><span className="text-muted d-block">Final / Issue CFT</span><strong>{Number(woodIssueDetail.header.TotalFinalCFT || 0).toFixed(2)} / {Number(woodIssueDetail.header.TotalIssueCFT || 0).toFixed(2)}</strong></div>
                <div><span className="text-muted d-block">Excess CFT</span><strong className={Number(woodIssueDetail.header.TotalExcessCFT || 0) > 0 ? 'text-danger' : ''}>{Number(woodIssueDetail.header.TotalExcessCFT || 0).toFixed(2)}</strong></div>
              </div>
              <Table bordered hover responsive size="sm" className="text-center align-middle" style={{ fontSize: '12px' }}>
                <thead className="table-light">
                  <tr>
                    <th>#</th>
                    <th className="text-start">Component</th>
                    <th>Category</th>
                    <th>Final Size (cm)</th>
                    <th>Issue Size (in)</th>
                    <th>Batch Qty</th>
                    <th>Final CFT</th>
                    <th>Issue CFT</th>
                    <th>Excess CFT</th>
                    <th>Status / Issued Date</th>
                  </tr>
                </thead>
                <tbody>
                  {(woodIssueDetail.components || []).map(comp => (
                    <tr key={comp.Id} className={comp.IsIssued ? 'table-success' : ''}>
                      <td>{comp.SNo}</td>
                      <td className="text-start fw-semibold">{comp.Description}</td>
                      <td>{comp.CategoryName || '-'}</td>
                      <td>{`${comp.L1 || 0} x ${comp.W1 || 0} x ${comp.T1 || 0}`}</td>
                      <td>{`${comp.L2 || 0} x ${comp.W2 || 0} x ${comp.T2 || 0}`}</td>
                      <td>{comp.BatchQtyIssue || comp.BatchQty || 0}</td>
                      <td>{Number(comp.FinalCFT || 0).toFixed(2)}</td>
                      <td>{Number(comp.IssueCFT || 0).toFixed(2)}</td>
                      <td className={Number(comp.ExcessIssueCFT || 0) > 0 ? 'text-danger fw-bold' : ''}>
                        {Number(comp.ExcessIssueCFT || 0).toFixed(2)}
                        {comp.ExtraLogCount > 0 && <Badge color="danger" pill className="ms-1">{comp.ExtraLogCount}</Badge>}
                      </td>
                      <td>
                        {comp.IsIssued ? (
                          <div>
                            <Badge color="success" pill>Issued</Badge>
                            <div style={{ fontSize: '10px', color: '#4b5563' }}>{comp.IssuedDate ? formatDisplayDate(comp.IssuedDate) : ''}</div>
                          </div>
                        ) : (
                          <Badge color="warning" pill>Pending</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </>
          ) : (
            <div className="text-center text-muted py-4">No Wood Issue sheet details found.</div>
          )}
        </ModalBody>
        <ModalFooter>
          {woodIssueDetail?.header?.Id && (
            <Button color="success" size="sm" onClick={() => openWoodIssueScannerPage(woodIssueDetail.header.Id)}>
              <FaExternalLinkAlt className="me-1" /> Open in Wood Issue Scanner
            </Button>
          )}
          <Button color="secondary" size="sm" onClick={() => setShowWoodIssueModal(false)}>Close</Button>
        </ModalFooter>
      </Modal>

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
