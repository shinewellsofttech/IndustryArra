import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Row, Col, Card, CardHeader, CardBody, Modal, ModalHeader, ModalBody, ModalFooter, Button, Table, Input, Spinner, Badge } from 'reactstrap';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import swal from 'sweetalert';
import * as signalR from '@microsoft/signalr';
import { Pie } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { Fn_FillListData, Fn_GetReport } from '../../store/Functions';
import { API_WEB_URLS } from '../../constants/constAPI';
import usePagePermissions from '../../helpers/usePagePermissions';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { 
  FaCircle, 
  FaSpinner, 
  FaCheckCircle, 
  FaClipboardList, 
  FaInfoCircle, 
  FaChartBar, 
  FaBuilding, 
  FaFileImport, 
  FaChartPie, 
  FaSave, 
  FaCogs, 
  FaFolderOpen, 
  FaList, 
  FaListOl,
  FaQrcode,
  FaCheck,
  FaExternalLinkAlt,
  FaBoxes,
  FaEdit,
  FaTrash
} from 'react-icons/fa';
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";
import TransferBatchHistoryPanel from './TransferBatchHistoryPanel';
import JobCardLineEditorModal from './JobCardLineEditorModal';

ChartJS.register(ArcElement, Tooltip, Legend);

const ReportingEntrySystem = () => {
  useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [selectedCard, setSelectedCard] = useState(null);
  const [state, setState] = useState();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedContainer, setSelectedContainer] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showMachineModal, setShowMachineModal] = useState(false);
  const [showComponentModal, setShowComponentModal] = useState(false);
  const [showSequenceModal, setShowSequenceModal] = useState(false);
  const [selectedSequenceItem, setSelectedSequenceItem] = useState(null);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [editedItems, setEditedItems] = useState({});
  const [endBatchInputs, setEndBatchInputs] = useState({});
  const [showWoodIssueSheetModal, setShowWoodIssueSheetModal] = useState(false);
  const [woodIssueLoading, setWoodIssueLoading] = useState(false);
  const [woodIssueDetail, setWoodIssueDetail] = useState(null);
  const [woodIssueItemContext, setWoodIssueItemContext] = useState(null);
  const [enforcePrevDeptQty, setEnforcePrevDeptQty] = useState(true);
  const [autoFinishPreceding, setAutoFinishPreceding] = useState(false);
  const [allowUnrestrictedEdits, setAllowUnrestrictedEdits] = useState(true);
  const [unlockSequenceManualEdit, setUnlockSequenceManualEdit] = useState(false);
  const [jobCardEditorCtx, setJobCardEditorCtx] = useState({ isOpen: false, jobCardId: 0, containerLId: 0, componentId: 0, title: '' });
  const [woodLineEdits, setWoodLineEdits] = useState({});

  const { canEdit: canEditWoodIssue } = usePagePermissions("WoodIssueScanner");
  const { canEdit: canEditReporting, canDelete: canDeleteReporting } = usePagePermissions("ReportingEntrySystem");

  const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
  const authUserId = authUser?.id || authUser?.UserId || 0;
  const authToken = localStorage.getItem("token") || authUser?.token || "";
  const baseRoot = (API_WEB_URLS.BASE || "").endsWith("/") ? API_WEB_URLS.BASE : `${API_WEB_URLS.BASE}/`;
  const WOOD_SCANNER_API = `${baseRoot}WoodIssueScanner/${authUserId}/token`;
  const getAuthHeaders = () => ({
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {}
  });

  const API_URL_ByStatus = `${API_WEB_URLS.MASTER}/0/token/NewReportingByStatus`;
  const API_URL_ByContainer = `${API_WEB_URLS.MASTER}/0/token/NewReportingByContainer`;
  const API_URL_ByDepartment1 = `${API_WEB_URLS.MASTER}/0/token/NewTransferDataH`;
  const API_URL_ByTransferComponent = `${API_WEB_URLS.MASTER}/0/token/NewTransferDataComponents`;
  const API_URL_ByTransferMachine = `${API_WEB_URLS.MASTER}/0/token/TransferComponentMachineData`;
  const cards = [
    { id: 1, title: 'Not Started', color: '#10b981', icon: FaCircle },
    { id: 2, title: 'Running', color: '#3b82f6', icon: FaSpinner },
    { id: 3, title: 'Done', color: '#8b5cf6', icon: FaCheckCircle }
  ];

  const fetchGlobalHandoverSetting = useCallback(async () => {
    try {
      const res = await axios.get(
        `${baseRoot}MachineDelayDashboard/GlobalOptions/${authUserId || 0}/token`,
        { headers: authToken ? { Authorization: `Bearer ${authToken}` } : {} }
      );
      const list = res?.data?.data?.dataList || res?.data?.data?.DataList || [];
      if (Array.isArray(list)) {
        const opt = list.find((o) => o.OptionKey === "EnforcePrevDeptHandoverQty");
        if (opt) {
          const raw = String(opt.OptionValue ?? "1").trim().toLowerCase();
          setEnforcePrevDeptQty(!["0", "false", "off", "no"].includes(raw));
        }
        const autoOpt = list.find((o) => o.OptionKey === "AutoFinishPrecedingDepartments");
        if (autoOpt) {
          const raw = String(autoOpt.OptionValue ?? "0").trim().toLowerCase();
          setAutoFinishPreceding(["1", "true", "on", "yes"].includes(raw));
        }
        const unresOpt = list.find((o) => o.OptionKey === "AllowUnrestrictedReportingEdits");
        if (unresOpt) {
          const raw = String(unresOpt.OptionValue ?? "1").trim().toLowerCase();
          setAllowUnrestrictedEdits(["1", "true", "on", "yes"].includes(raw));
        }
      }
    } catch {
      // Keep default strict state if global options lookup fails
    }
  }, [baseRoot, authUserId, authToken]);

  useEffect(() => {
    fetchGlobalHandoverSetting();
  }, [fetchGlobalHandoverSetting]);

  const reloadData = useCallback(async () => {
    if (selectedCard) {
      await Fn_FillListData(dispatch, setState, "ContainerArray", `${API_URL_ByStatus}/Id/${selectedCard}`);
    }
    if (selectedContainer) {
      await Fn_FillListData(dispatch, setState, "DepartmentArray", `${API_URL_ByContainer}/Id/${selectedContainer.ContainerMasterId}`);
    }
    if (selectedDepartment) {
      if (selectedDepartment.IsMachineTracking === true || selectedDepartment.IsMachineTracking === 1 || selectedDepartment.DepartmentId === 1) {
        await Fn_FillListData(dispatch, setState, "MachineDepartmentData", `${API_URL_ByDepartment1}/Id/${selectedDepartment.F_ContainerMaster}`);
      } else {
        const vformData = new FormData();
        vformData.append('F_ContainerMaster', selectedContainer?.ContainerMasterId || 0);
        vformData.append('DepartmentId', selectedDepartment.DepartmentId);
        await Fn_GetReport(dispatch, setState, "DepartmentWiseData", 'GetTransferDataByDepartment/0/token', { arguList: { id: 0, formData: vformData } }, true);
      }
    }
  }, [dispatch, selectedCard, selectedContainer, selectedDepartment, API_URL_ByStatus, API_URL_ByContainer, API_URL_ByDepartment1]);

  const reloadDataRef = useRef(reloadData);
  useEffect(() => {
    reloadDataRef.current = reloadData;
  }, [reloadData]);

  // Real-time SignalR sync when Wood Issue Scanner or Job Card QR updates happen on floor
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
        reloadDataRef.current?.().catch(() => {});
      }, 450);
    };

    connection.on("ReceiveWoodIssueUpdate", triggerRefresh);
    connection.on("ReceiveUpdate", triggerRefresh);

    connection.start().catch(() => {});
    return () => {
      if (timer) clearTimeout(timer);
      connection.stop().catch(() => {});
    };
  }, []);

  const handleCardClick = async (card) => {
    setIsLoading(true);
    try {
      setSelectedCard(card.id);
      setSearchQuery('');
      console.log(`Card clicked: ${card.title}`);
      await Fn_FillListData(dispatch, setState, "ContainerArray", `${API_URL_ByStatus}/Id/${card.id}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleContainerClick = async (container) => {
    setIsLoading(true);
    try {
      console.log('Container Data:', container);
      setSelectedContainer(container);
      setShowModal(true);
      await Fn_FillListData(dispatch, setState, "DepartmentArray", `${API_URL_ByContainer}/Id/${container.ContainerMasterId}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDepartmentClick = async (department) => {
    setIsLoading(true);
    try {
      console.log('Department Data:', department);

      // Handle Machine-Level Tracking departments (Components/Machining)
      if (department.IsMachineTracking === true || department.IsMachineTracking === 1 || department.DepartmentId === 1) {
        await handleSpecialDepartment(department);
        return;
      }

      setSelectedDepartment(department);
      await fetchGlobalHandoverSetting();
      const vformData = new FormData();
      vformData.append('F_ContainerMaster', selectedContainer.ContainerMasterId);
      vformData.append('DepartmentId', department.DepartmentId);
      await Fn_GetReport(
        dispatch,
        setState,
        "DepartmentWiseData",
        'GetTransferDataByDepartment/0/token',
        { arguList: { id: 0, formData: vformData } },
        true
      );
      setShowDetailsModal(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSpecialDepartment = async (department) => {
    console.log('Special Department Handling for DepartmentId:', department.DepartmentId);
    console.log('Department Details:', department);
    setSelectedDepartment(department);
    await Fn_FillListData(dispatch, setState, "MachineDepartmentData", `${API_URL_ByDepartment1}/Id/${department.F_ContainerMaster}`);
    setShowMachineModal(true);
  };

  const handleOpenMachineItem = async (item) => {
    setIsLoading(true);
    try {
      console.log('Machine Department Item Opened:', item);
      console.log('Item Details:', {
        Id: item.Id,
        ItemCode: item.ItemCode,
        ItemName: item.ItemName,
        Quantity: item.Quantity,
        ContractNo: item.ContractNo,
        F_ContainerMaster: item.F_ContainerMaster,
        F_ItemMaster: item.F_ItemMaster,
        F_ContainerMasterL: item.F_ContainerMasterL,
        DateOfCreation: item.DateOfCreation,
        LastUpdateOn: item.LastUpdateOn
      });
      await Fn_FillListData(dispatch, setState, "ComponentDetailsData", `${API_URL_ByTransferComponent}/Id/${item.Id}`);
      setShowComponentModal(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSequenceClick = async (item) => {
    setIsLoading(true);
    try {
      console.log("Sequence button clicked for item:", item);
      setSelectedSequenceItem(item);
      setUnlockSequenceManualEdit(false);
      await Fn_FillListData(dispatch, setState, "ComponentMachineData", `${API_URL_ByTransferMachine}/Id/${item.Id}`);
      setShowSequenceModal(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleMachineDateChange = async (id, field, value) => {
    setIsLoading(true);
    try {
      setState(prevState => ({
        ...prevState,
        ComponentMachineData: (prevState?.ComponentMachineData || []).map(m =>
          m.Id == id ? { ...m, [field]: value || null } : m
        )
      }));
      const ssmsValue = value ? (value.length === 16 ? value + ':00' : value) : '';
      const formData = new FormData();
      formData.append('Id', id);
      formData.append('Type', field == 'StartDate' ? 1 : 2);
      if (ssmsValue) formData.append('NewDate', ssmsValue);
      formData.append('F_TransferComponentsL', selectedSequenceItem?.Id || 0);

      const res = await axios.post(
        `${baseRoot}UpdateTransferDate/0/token`,
        formData,
        getAuthHeaders()
      );
      if (res?.data?.success) {
        toast.success(tr(ssmsValue ? 'Sequence date updated.' : 'Sequence date cleared.'));
      } else {
        toast.error(tr(res?.data?.message || 'Failed to update sequence date.'));
      }
      if (selectedSequenceItem?.Id) {
        await Fn_FillListData(dispatch, setState, "ComponentMachineData", `${API_URL_ByTransferMachine}/Id/${selectedSequenceItem.Id}`);
      }
      if (selectedSequenceItem?.F_TransferComponentH) {
        await Fn_FillListData(dispatch, setState, "ComponentDetailsData", `${API_URL_ByTransferComponent}/Id/${selectedSequenceItem.F_TransferComponentH}`);
      }
      await reloadData();
    } catch (err) {
      toast.error(tr(err?.response?.data?.message || 'Failed to update sequence date.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearAllSequence = async () => {
    if (!selectedSequenceItem?.Id) return;
    const confirmed = await swal({
      title: tr('Clear All Sequence Dates?'),
      text: tr(`Reset all machine Start & End dates for ${selectedSequenceItem.ComponentName || 'this component'}?`),
      icon: 'warning',
      buttons: [tr('Cancel'), tr('Yes, Clear All')],
      dangerMode: true
    });
    if (!confirmed) return;

    setIsLoading(true);
    try {
      const fd = new FormData();
      fd.append('F_TransferComponentsL', selectedSequenceItem.Id);
      const res = await axios.post(
        `${baseRoot}UpdateTransferDate/ClearSequence/${authUserId || 0}/token`,
        fd,
        getAuthHeaders()
      );
      if (res?.data?.success) {
        setState(prevState => ({
          ...prevState,
          ComponentMachineData: (prevState?.ComponentMachineData || []).map(m => ({ ...m, StartDate: null, EndDate: null }))
        }));
        if (selectedSequenceItem?.Id) {
          await Fn_FillListData(dispatch, setState, "ComponentMachineData", `${API_URL_ByTransferMachine}/Id/${selectedSequenceItem.Id}`);
        }
        if (selectedSequenceItem?.F_TransferComponentH) {
          await Fn_FillListData(dispatch, setState, "ComponentDetailsData", `${API_URL_ByTransferComponent}/Id/${selectedSequenceItem.F_TransferComponentH}`);
        }
        await reloadData();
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

  const handleOpenWoodIssueSheet = async (item) => {
    const woodIssueId = Number(item?.WoodIssueId || 0);
    const containerLId = Number(item?.F_ContainerMasterL || 0);
    const itemId = Number(item?.F_ItemMaster || 0);

    setWoodIssueItemContext(item);
    setWoodIssueDetail(null);
    setShowWoodIssueSheetModal(true);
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
        toast.info(tr("No Wood Issue Scanner sheet found for this item."));
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load Wood Issue Scanner details.');
    } finally {
      setWoodIssueLoading(false);
    }
  };

  const handleInlineToggleWoodIssued = async (comp) => {
    if (!canEditWoodIssue) {
      toast.warning(tr("You do not have edit permission on Wood Issue Scanner."));
      return;
    }
    const nextIssued = !comp.IsIssued;
    try {
      const res = await axios.post(`${WOOD_SCANNER_API}/ToggleIssued`, {
        woodIssueComponentId: comp.Id,
        isIssued: nextIssued,
        userId: authUserId
      }, getAuthHeaders());

      if (res.data?.success) {
        const updated = res.data.data || {};
        setWoodIssueDetail(prev => prev ? ({
          ...prev,
          components: (prev.components || []).map(c =>
            c.Id === comp.Id
              ? { ...c, IsIssued: nextIssued ? 1 : 0, IssuedDate: updated.IssuedDate || c.IssuedDate }
              : c
          )
        }) : prev);
        setWoodLineEdits(prev => ({
          ...prev,
          [comp.Id]: {
            ...(prev[comp.Id] || {}),
            IsIssued: nextIssued,
            IssuedDate: nextIssued && updated.IssuedDate ? String(updated.IssuedDate).replace(' ', 'T').substring(0, 16) : ''
          }
        }));
        toast.success(nextIssued ? `${comp.Description} marked as Issued` : `${comp.Description} unmarked`);
        await reloadData();
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update Wood Issue status.');
    }
  };

  const handleWoodLineSave = async (comp) => {
    if (!canEditWoodIssue) {
      toast.warning(tr("You do not have edit permission on Wood Issue Scanner."));
      return;
    }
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
        setWoodIssueDetail(prev => prev ? ({
          ...prev,
          components: (prev.components || []).map(c =>
            c.Id === comp.Id
              ? {
                  ...c,
                  BatchQtyIssue: updated.BatchQtyIssue ?? d.BatchQtyIssue,
                  IsIssued: updated.IsIssued ? 1 : 0,
                  IssuedDate: updated.IssuedDate || null
                }
              : c
          )
        }) : prev);
        toast.success(tr(res.data.message || 'Wood Issue updated.'));
        await reloadData();
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || tr('Failed to update Wood Issue row.'));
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

  const saveComponentStageDate = async (id, field, value, isDateTime = false) => {
    setIsLoading(true);
    try {
      setState(prevState => ({
        ...prevState,
        ComponentDetailsData: prevState.ComponentDetailsData.map(item =>
          item.Id == id ? { ...item, [field]: value || null } : item
        )
      }));
      const ssmsValue = value
        ? (isDateTime ? (value.length === 16 ? value + ':00' : value) : (value.includes('T') ? value + ':00' : value + 'T00:00:00'))
        : '';

      const fd = new FormData();
      fd.append('Id', id);
      fd.append('StageField', field);
      if (ssmsValue) fd.append('NewDate', ssmsValue);

      const res = await axios.post(
        `${baseRoot}UpdateTransferDate/ComponentStageDate/${authUserId || 0}/token`,
        fd,
        getAuthHeaders()
      );
      if (res?.data?.success) {
        await reloadData();
        toast.success(tr(ssmsValue ? 'Date updated.' : 'Date cleared.'));
      } else {
        toast.error(tr(res?.data?.message || 'Failed to update date.'));
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || tr('Failed to update date.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleWoodIssueDateChange = (id, field, value) => saveComponentStageDate(id, field, value, false);

  const handlePartStoreDateChange = async (partRow, compRow, field, value) => {
    setIsLoading(true);
    try {
      const ssmsValue = value ? (value.includes('T') ? value + ':00' : value + 'T00:00:00') : '';
      const nextStart = field === 'StartDate' ? ssmsValue : (partRow.StoreStartDate || ssmsValue);
      const nextEnd = field === 'EndDate' ? ssmsValue : (partRow.StoreEndDate || '');

      const fd = new FormData();
      fd.append('F_JobCardMaster', partRow.JobCardId);
      fd.append('StageKey', 'ComponentStore');
      if (nextStart) fd.append('StartDate', nextStart);
      if (nextEnd) fd.append('EndDate', nextEnd);
      fd.append('UserId', authUserId || 0);

      await axios.post(
        `${baseRoot}JobCardPartStage/Save/${authUserId || 0}/token`,
        fd,
        getAuthHeaders()
      );
      await Fn_FillListData(dispatch, setState, "ComponentDetailsData", `${API_URL_ByTransferComponent}/Id/${compRow.F_TransferComponentH}`);
      await reloadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || tr("Failed to update part storage date."));
    } finally {
      setIsLoading(false);
    }
  };

  const handleStorageDateChange = (id, field, value) => saveComponentStageDate(id, field, value, false);

  const handleSandingDateChange = (id, field, value) => saveComponentStageDate(id, field, value, true);

  const formatDateTime = (dateString) => {
    if (!dateString) return '';
    return String(dateString).replace(' ', 'T').substring(0, 16);
  };

  const formatDateOnly = (dateString) => {
    if (!dateString) return '';
    return dateString.substring(0, 10);
  };

  const displayTextDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
  };

  const handleDateChange = (itemId, field, value) => {
    setEditedItems(prev => ({
      ...prev,
      [itemId]: {
        ...prev[itemId],
        [field]: value
      }
    }));
  };

  const handleEndBatchChange = (itemId, field, value) => {
    setEndBatchInputs(prev => ({
      ...prev,
      [itemId]: {
        ...prev[itemId],
        [field]: value
      }
    }));
  };

  const getItemValue = (item, field) => {
    const key = item.F_ContainerMasterL || item.Id;
    if (editedItems[key] && editedItems[key][field] !== undefined) {
      return editedItems[key][field];
    }
    if (field === 'ReportQty') return '';
    if (field === 'StartDate' || field === 'EndDate') return '';
    return item[field];
  };

  const getEndInputValue = (item, field, defaultVal = '') => {
    const key = item.F_ContainerMasterL || item.Id;
    if (endBatchInputs[key] && endBatchInputs[key][field] !== undefined) {
      return endBatchInputs[key][field];
    }
    return defaultVal;
  };

  const submitTransferBatch = async (item, actionType) => {
    const key = item.F_ContainerMasterL || item.Id;
    const orderQty = Number(item.Quantity || 0);
    const curStarted = Number(item.CurrentStartedQty ?? item.ReportQty ?? 0);
    const curWip = Number(item.CurrentWipQty ?? 0);
    const availStart = Number(item.AvailableToStartQty ?? Math.max(0, orderQty - curStarted));

    let qty = 0;
    let startDateVal = '';
    let endDateVal = '';

    if (actionType === 'END') {
      const rawEndQty = getEndInputValue(item, 'EndQty', curWip > 0 ? curWip : '');
      qty = Number(rawEndQty);
      endDateVal = getEndInputValue(item, 'EndDate', '');
      if (curWip <= 0) {
        toast.info(tr("No running WIP quantity available to complete in this department."));
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        toast.warning(tr("Please enter a valid End quantity greater than 0."));
        return;
      }
      if (qty > curWip) {
        toast.error(tr(`Blocked: Cannot end ${qty} pcs. Only ${curWip} pcs are currently running (started).`));
        return;
      }
      if (!endDateVal) {
        toast.warning(tr("Please select End Date to complete running batch."));
        return;
      }
    } else {
      const draft = editedItems[key] || {};
      qty = Number(draft.ReportQty);
      startDateVal = draft.StartDate || '';
      endDateVal = draft.EndDate || '';

      if (availStart <= 0) {
        toast.error(tr(item.BlockingReason || `Blocked: 0 pcs available to start. Complete previous stage (${item.PrevDepartmentName || 'previous stage'}) first.`));
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        toast.warning(tr("Please enter a valid quantity greater than 0."));
        return;
      }
      if (qty > availStart) {
        toast.error(tr(`Blocked: Only ${availStart} pcs available to start in ${selectedDepartment?.DepartmentName || 'this department'}. ` +
          `${item.PrevDepartmentName ? `${item.PrevDepartmentName} has ${Number(item.PrevEndedQty || 0)} ended (${Number(item.PrevWipQty || 0)} running).` : `Order Qty limit is ${orderQty}.`}`));
        return;
      }
      if ((curStarted + qty) > orderQty) {
        toast.error(tr(`Blocked: Total quantity (${curStarted + qty}) exceeds Order Qty (${orderQty}).`));
        return;
      }
      if (!startDateVal) {
        toast.warning(tr("Please select Start Date before starting batch."));
        return;
      }
      if (endDateVal && endDateVal.split('T')[0] < startDateVal.split('T')[0]) {
        toast.error(tr("Invalid dates: End Date cannot be earlier than Start Date."));
        return;
      }
    }

    const effectiveAction = actionType === 'END'
      ? 'END'
      : (endDateVal ? 'START_AND_END' : 'START');

    setIsLoading(true);
    try {
      const vFormData = new FormData();
      vFormData.append('F_ContainerMaster', item.F_ContainerMaster || selectedContainer?.ContainerMasterId || 0);
      vFormData.append('F_ContainerMasterL', item.F_ContainerMasterL || item.Id);
      if (startDateVal) vFormData.append('StartDate', startDateVal);
      if (endDateVal) vFormData.append('EndDate', endDateVal);
      vFormData.append('ReportQty', qty);
      vFormData.append('DepartmentId', selectedDepartment?.DepartmentId);
      vFormData.append('UserId', authUserId || 0);
      vFormData.append('ActionType', effectiveAction);

      const res = await axios.post(
        `${baseRoot}TransferDataByDepartment/${authUserId || 0}/token`,
        vFormData,
        getAuthHeaders()
      );

      if (res?.data?.success) {
        if (actionType === 'END') {
          setEndBatchInputs(prev => {
            const next = { ...prev };
            delete next[key];
            return next;
          });
        } else {
          setEditedItems(prev => {
            const next = { ...prev };
            delete next[key];
            return next;
          });
        }
        await reloadData();
        toast.success(tr(res.data.message || 'Saved successfully!'));
      } else {
        toast.error(tr(res?.data?.message || 'Save rejected by server validation.'));
      }
    } catch (error) {
      const errMsg = error?.response?.data?.message || error?.message || 'Unexpected error while saving.';
      toast.error(tr(errMsg));
    } finally {
      setIsLoading(false);
    }
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          boxWidth: 12,
          padding: 15,
          font: { size: 11 }
        }
      }
    }
  };

  return (
    <Row className="reporting-entry-system">
      {/* Side Panel with Cards - Label: NewReportingEntry */}
      <Col lg="3" md="4" className="mb-3">
        <Card style={{ height: '100%', position: 'sticky', top: '20px' }}>
          <CardHeader>
            <h5 className="mb-0">
              <FaClipboardList className="me-2" />{tr("\n              New Reporting Entry\n            ")}</h5>
          </CardHeader>
          <CardBody style={{ padding: '0' }}>
            <div className="cards-container" style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '15px' }}>
              {cards.map((card) => {
                const CardIcon = card.icon;
                return (
                  <div
                    key={card.id}
                    className={`card-item ${selectedCard === card.id ? 'active' : ''}`}
                    onClick={() => handleCardClick(card)}
                    style={{
                      borderLeft: `4px solid ${card.color}`,
                      cursor: 'pointer',
                      transition: 'all 0.3s ease',
                      padding: '15px',
                      borderRadius: '8px',
                      backgroundColor: selectedCard === card.id ? '#f3f4f6' : '#fff',
                      boxShadow: selectedCard === card.id ? `0 4px 8px ${card.color}33` : '0 1px 3px rgba(0,0,0,0.1)',
                      border: `1px solid ${selectedCard === card.id ? card.color : '#e9ecef'}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <CardIcon
                        className={card.id === 2 ? "fa-spin" : ""}
                        style={{ color: card.color, fontSize: '18px' }}
                      />
                      <div>
                        <h6 style={{ margin: '0', color: card.color, fontWeight: '600', fontSize: '14px' }}>
                          {card.title}
                        </h6>
                        <p style={{ margin: '2px 0 0 0', color: '#666', fontSize: '12px' }}>{tr("\n                          Click to select\n                        ")}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {selectedCard && (
              <div
                className="selected-info"
                style={{
                  margin: '12px 15px 0 15px',
                  padding: '12px',
                  backgroundColor: '#e0e7ff',
                  borderRadius: '8px',
                  borderLeft: `3px solid #3b82f6`,
                }}
              >
                <p style={{ margin: '0', fontSize: '13px', fontWeight: '600', color: '#1e40af' }}>
                  <FaInfoCircle className="me-2" />{tr("\n                  Selected: ")}<strong>{cards.find(c => c.id === selectedCard)?.title}</strong>
                </p>
              </div>
            )}
          </CardBody>
        </Card>
      </Col>

      {/* Main Content Area */}
      <Col lg="9" md="8">
        <Card>
          <CardHeader>
            <h5 className="mb-0">{tr("Reporting Details")}</h5>
          </CardHeader>
          <CardBody>
            {!selectedCard ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#6c757d' }}>
                <FaChartBar style={{ fontSize: '48px', marginBottom: '15px', display: 'block', margin: '0 auto 15px auto' }} />
                <p>{tr("Select a card from the left panel to view reporting details")}</p>
              </div>
            ) : (
              <div>
                <h6 style={{ marginBottom: '20px', fontWeight: '600' }}>{tr("\n                  Containers for: ")}<strong>{cards.find(c => c.id === selectedCard)?.title}</strong>
                </h6>

                <div style={{ marginBottom: '20px' }}>
                  <input
                    type="text"
                    placeholder={tr("Search containers...")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: '1px solid #dee2e6',
                      borderRadius: '6px',
                      fontSize: '14px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '15px' }}>
                  {state?.ContainerArray && state?.ContainerArray.filter(container =>
                    container.ContainerNumber.toLowerCase().includes(searchQuery.toLowerCase())
                  ).length > 0 ? (
                    state?.ContainerArray.filter(container =>
                      container.ContainerNumber.toLowerCase().includes(searchQuery.toLowerCase())
                    ).map((container) => (
                      <div
                        key={container.ContainerMasterId}
                        onClick={() => handleContainerClick(container)}
                        style={{
                          padding: '15px',
                          backgroundColor: '#f8f9fa',
                          border: '1px solid #dee2e6',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          transition: 'all 0.3s ease',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.boxShadow = '0 4px 8px rgba(0,0,0,0.1)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.boxShadow = 'none';
                        }}
                      >
                        <div style={{ fontSize: '16px', fontWeight: '600', color: '#495057', marginBottom: '4px', textAlign: 'center' }}>
                          {container.ContainerNumber}
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600', marginBottom: '10px', textAlign: 'center' }}>
                          {Number(container.TotalCompletedUnits || 0).toLocaleString()} / {Number(container.TotalTargetUnits || 0).toLocaleString()}{tr(" Qty\n                        ")}</div>
                        <div style={{ height: '150px', width: '150px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Pie
                            data={{
                              labels: ['Completed Qty', 'Pending Qty'],
                              datasets: [{
                                data: (Number(container.TotalCompletedUnits || 0) === 0 && Number(container.TotalPendingUnits || 0) === 0)
                                  ? [0, 1]
                                  : [
                                      Number(container.TotalCompletedUnits || 0),
                                      Number(container.TotalPendingUnits ?? Math.max(0, Number(container.TotalTargetUnits || 0) - Number(container.TotalCompletedUnits || 0)))
                                    ],
                                backgroundColor: [
                                  container.CompletionPercentage === 100 ? '#d4edda' :
                                    container.CompletionPercentage >= 50 ? '#fff3cd' : '#f8d7da',
                                  '#e9ecef'
                                ],
                                borderColor: [
                                  container.CompletionPercentage === 100 ? '#28a745' :
                                    container.CompletionPercentage >= 50 ? '#ffc107' : '#dc3545',
                                  '#d1d5db'
                                ],
                                borderWidth: 2
                              }]
                            }}
                            options={{
                              responsive: true,
                              maintainAspectRatio: false,
                              plugins: {
                                legend: { display: false },
                                tooltip: {
                                  callbacks: {
                                    label: function (context) {
                                      const realVal = context.dataIndex === 0
                                        ? Number(container.TotalCompletedUnits || 0)
                                        : Number(container.TotalPendingUnits ?? Math.max(0, Number(container.TotalTargetUnits || 0) - Number(container.TotalCompletedUnits || 0)));
                                      return context.label + ': ' + realVal.toLocaleString() + ' Qty';
                                    }
                                  }
                                }
                              }
                            }}
                          />
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: '#6c757d', padding: '20px' }}>
                      <p>{tr("No containers found for this status")}</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      </Col>

      {/* Department Modal */}
      <Modal isOpen={showModal} toggle={() => setShowModal(false)} size="lg">
        <ModalHeader toggle={() => setShowModal(false)}>
          <FaBuilding className="me-2" />{tr("\n          Departments - ")}<strong>{selectedContainer?.ContainerNumber}</strong>
        </ModalHeader>
        <ModalBody>
          <h6 style={{ marginBottom: '15px', fontWeight: '600' }}>{tr("Department Details")}</h6>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '15px' }}>
            {state?.DepartmentArray && state?.DepartmentArray.length > 0 ? (
              state?.DepartmentArray.map((department) => (
                <div
                  key={department.DepartmentId}
                  onClick={() => handleDepartmentClick(department)}
                  style={{
                    padding: '15px',
                    backgroundColor: '#f8f9fa',
                    border: '1px solid #dee2e6',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    transition: 'all 0.3s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow = '0 4px 8px rgba(0,0,0,0.1)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: '10px', gap: '6px' }}>
                      <span style={{ fontSize: '11px', fontWeight: '700', color: '#6c757d' }}>
                        {department.Sequence ? `#${department.Sequence}` : ''}
                      </span>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {(department.IsParallel === true || department.IsParallel === 1) && (
                          <span style={{ fontSize: '10px', fontWeight: '600', padding: '2px 6px', borderRadius: '10px', backgroundColor: '#e0e7ff', color: '#3730a3' }}>{tr("\n                            Parallel\n                          ")}</span>
                        )}
                        {(department.RequiresConvergence === true || department.RequiresConvergence === 1) && (
                          <span style={{ fontSize: '10px', fontWeight: '600', padding: '2px 6px', borderRadius: '10px', backgroundColor: '#fef3c7', color: '#92400e' }}>{tr("\n                            Convergence\n                          ")}</span>
                        )}
                      </div>
                    </div>
                  <div style={{ fontSize: '15px', fontWeight: '600', color: '#495057', marginBottom: '4px', textAlign: 'center' }}>
                    {department.DepartmentName}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600', marginBottom: '6px', textAlign: 'center' }}>
                    {Number(department.CompletedUnits || 0).toLocaleString()} / {Number(department.TargetUnits || 0).toLocaleString()} {department.UnitLabel || 'PCS'}
                  </div>
                  {department.PlanningStageKey === 'WoodIssue' && (
                    <div style={{ marginBottom: '8px', textAlign: 'center' }}>
                      <Badge color={department.WoodIssueSheetCount > 0 ? 'success' : 'secondary'} pill style={{ fontSize: '10px' }}>
                        <FaQrcode className="me-1" />
                        {department.WoodIssueSheetCount > 0
                          ? `${department.WoodIssuedCompCount || 0}/${department.WoodTotalCompCount || 0} Comp Issued (${department.WoodIssueSheetCount} Sheets)`
                          : 'Wood Issue Scanner Synced'}
                      </Badge>
                    </div>
                  )}
                  <div style={{ height: '130px', width: '130px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Pie
                      data={{
                        labels: ['Completed Qty', 'Pending Qty'],
                        datasets: [{
                          data: (Number(department.CompletedUnits || 0) === 0 && Number(department.PendingUnits || 0) === 0)
                            ? [0, 1]
                            : [
                                Number(department.CompletedUnits || 0),
                                Number(department.PendingUnits ?? Math.max(0, Number(department.TargetUnits || 0) - Number(department.CompletedUnits || 0)))
                              ],
                          backgroundColor: [
                            department.CompletionPercentage === 100 ? '#d4edda' :
                              department.CompletionPercentage >= 50 ? '#fff3cd' : '#f8d7da',
                            '#e9ecef'
                          ],
                          borderColor: [
                            department.CompletionPercentage === 100 ? '#28a745' :
                              department.CompletionPercentage >= 50 ? '#ffc107' : '#dc3545',
                            '#d1d5db'
                          ],
                          borderWidth: 2
                        }]
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                          legend: { display: false },
                          tooltip: {
                            callbacks: {
                              label: function (context) {
                                const realVal = context.dataIndex === 0
                                  ? Number(department.CompletedUnits || 0)
                                  : Number(department.PendingUnits ?? Math.max(0, Number(department.TargetUnits || 0) - Number(department.CompletedUnits || 0)));
                                return context.label + ': ' + realVal.toLocaleString() + ' ' + (department.UnitLabel || 'PCS');
                              }
                            }
                          }
                        }
                      }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: '#6c757d', padding: '30px' }}>
                <p>{tr("No departments found")}</p>
              </div>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" onClick={() => setShowModal(false)}>{tr("\n            Close\n          ")}</Button>
        </ModalFooter>
      </Modal>

      {/* Import Details Modal */}
      <Modal isOpen={showDetailsModal} toggle={() => setShowDetailsModal(false)} size="lg">
        <ModalHeader toggle={() => setShowDetailsModal(false)}>
          <FaFileImport className="me-2" />
          {selectedDepartment?.PlanningStageKey === 'WoodIssue' || selectedDepartment?.DepartmentId === 8
            ? 'Wood Issue Scanner Live Status'
            : 'Import Details'} - <strong>{selectedDepartment?.DepartmentName}</strong>
        </ModalHeader>
        <ModalBody style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          {autoFinishPreceding && (
            <div style={{
              marginBottom: '14px',
              padding: '10px 14px',
              borderRadius: '6px',
              backgroundColor: '#eff6ff',
              border: '1px solid #3b82f6',
              color: '#1e40af',
              fontSize: '12px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <FaInfoCircle style={{ flexShrink: 0 }} />
              <span>{tr("Auto-Finish Preceding Departments is ON in Global Options — completing quantity here will automatically finish all preceding departments, Machining, Wood Issue, and Assembly Receiving.")}</span>
            </div>
          )}
          {!enforcePrevDeptQty && !autoFinishPreceding && (
            <div style={{
              marginBottom: '14px',
              padding: '10px 14px',
              borderRadius: '6px',
              backgroundColor: '#fffbeb',
              border: '1px solid #f59e0b',
              color: '#92400e',
              fontSize: '12px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <FaInfoCircle style={{ flexShrink: 0 }} />
              <span>{tr("Previous department qty handover validation is currently OFF in Global Options. Items can be started up to Order Qty.")}</span>
            </div>
          )}
          {(selectedDepartment?.PlanningStageKey === 'WoodIssue' || selectedDepartment?.DepartmentId === 8) && (
            <div style={{
              marginBottom: '18px',
              padding: '14px 16px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #ecfdf5 0%, #eff6ff 100%)',
              border: '1px solid #a7f3d0',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}>
              <div>
                <div style={{ fontWeight: '700', fontSize: '13px', color: '#065f46', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <FaQrcode />{tr(" Synced with Wood Issue Scanner Reporting\n                ")}</div>
                <div style={{ fontSize: '12px', color: '#374151', marginTop: '3px' }}>{tr("\n                  Sheets: ")}<strong>{(state?.DepartmentWiseData || []).filter(i => i.WoodIssueId > 0).length}</strong>{tr(" | Components Issued:")}{' '}
                  <strong>
                    {(state?.DepartmentWiseData || []).reduce((acc, i) => acc + Number(i.WoodIssuedComponents || 0), 0)} /{' '}
                    {(state?.DepartmentWiseData || []).reduce((acc, i) => acc + Number(i.WoodTotalComponents || 0), 0)}
                  </strong>{' '}{tr("\n                  | Issue CFT: ")}<strong>{(state?.DepartmentWiseData || []).reduce((acc, i) => acc + Number(i.TotalIssueCFT || 0), 0).toFixed(2)}</strong>
                </div>
              </div>
              <Button
                color="success"
                size="sm"
                onClick={() => openWoodIssueScannerPage()}
                style={{ fontWeight: '600', fontSize: '12px' }}
              >
                <FaQrcode className="me-1" />{tr(" Open Wood Issue QR Scanner\n              ")}</Button>
            </div>
          )}
          {/* Items Quantity Distribution Chart */}
          {state?.DepartmentWiseData && state?.DepartmentWiseData.length > 0 && (
            <div style={{ marginBottom: '30px', backgroundColor: '#f8f9fa', padding: '20px', borderRadius: '8px' }}>
              <h6 style={{ marginBottom: '20px', fontWeight: '600', textAlign: 'center' }}>
                <FaChartPie className="me-2" />{tr("\n                Quantity Distribution\n              ")}</h6>
              <div style={{ height: '250px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Pie
                  data={{
                    labels: state?.DepartmentWiseData.map(item => item.ItemCode),
                    datasets: [{
                      data: state?.DepartmentWiseData.map(item => item.Quantity),
                      backgroundColor: [
                        '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40', '#FF6384'
                      ],
                      borderWidth: 1
                    }]
                  }}
                  options={{
                    ...chartOptions,
                    plugins: {
                      ...chartOptions.plugins,
                      legend: {
                        ...chartOptions.plugins.legend,
                        position: 'bottom',
                        labels: {
                          font: { size: 11 }
                        }
                      }
                    }
                  }}
                />
              </div>
            </div>
          )}

          <h6 style={{ marginBottom: '15px', fontWeight: '600' }}>{tr("Item Details")}</h6>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '15px' }}>
            {state?.DepartmentWiseData && state?.DepartmentWiseData.length > 0 ? (
              state?.DepartmentWiseData.map((item) => {
                const isWoodIssueDept = selectedDepartment?.PlanningStageKey === 'WoodIssue' || selectedDepartment?.DepartmentId === 8;
                const hasWoodSheet = isWoodIssueDept && Number(item.WoodIssueId || 0) > 0;
                const wiIssued = Number(item.WoodIssuedComponents || 0);
                const wiTotal = Number(item.WoodTotalComponents || 0);
                const wiPending = Math.max(0, wiTotal - wiIssued);
                const pieReported = hasWoodSheet ? wiIssued : Number(item.ReportQty || 0);
                const pieRemaining = hasWoodSheet ? wiPending : Math.max(0, Number(item.Quantity || 0) - Number(item.ReportQty || 0));
                const pieTotal = hasWoodSheet ? wiTotal : Number(item.Quantity || 0);

                return (
                <div
                  key={item.F_ContainerMasterL || item.Id}
                  style={{
                    padding: '15px',
                    backgroundColor: '#fff',
                    border: hasWoodSheet && wiTotal > 0 && wiIssued >= wiTotal ? '1px solid #86efac' : '1px solid #dee2e6',
                    borderRadius: '8px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
                  }}
                >
                  <div style={{ marginBottom: '12px', borderBottom: '2px solid #e9ecef', paddingBottom: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: '600', color: '#495057', marginBottom: '4px' }}>
                        {item.ItemCode}
                      </div>
                      <div style={{ fontSize: '12px', color: '#6c757d' }}>
                        {item.ItemName}
                      </div>
                    </div>
                    {hasWoodSheet && (
                      <Badge color={wiTotal > 0 && wiIssued >= wiTotal ? 'success' : wiIssued > 0 ? 'warning' : 'secondary'} style={{ fontSize: '10px', whiteSpace: 'nowrap' }}>{tr("\n                        Sheet #")}{item.WoodIssueId}
                      </Badge>
                    )}
                  </div>

                  {/* Pie Chart for Item Qty / Component Distribution */}
                  <div style={{ height: '120px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '10px' }}>
                    <Pie
                      data={{
                        labels: hasWoodSheet ? ['Components Issued', 'Pending'] : ['Reported', 'Remaining'],
                        datasets: [{
                          data: [pieReported, pieRemaining],
                          backgroundColor: [
                            pieTotal > 0 && pieReported >= pieTotal ? '#d4edda' :
                              pieReported > 0 ? '#fff3cd' : '#f8d7da',
                            '#e9ecef'
                          ],
                          borderColor: [
                            pieTotal > 0 && pieReported >= pieTotal ? '#28a745' :
                              pieReported > 0 ? '#ffc107' : '#dc3545',
                            '#d1d5db'
                          ],
                          borderWidth: 1
                        }]
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                          legend: { display: false },
                          tooltip: {
                            callbacks: {
                              label: function (context) {
                                return context.label + ': ' + context.parsed;
                              }
                            }
                          }
                        }
                      }}
                    />
                  </div>

                  <div style={{ marginBottom: '10px', paddingTop: '10px', borderTop: '1px solid #e9ecef' }}>
                    <div style={{ fontWeight: '600', color: '#495057', fontSize: '12px', marginBottom: '6px' }}>{tr("\n                      Dimensions (W × D × H):\n                    ")}</div>
                    <div style={{ color: '#6c757d', fontSize: '11px' }}>
                      {item.ItemWidth} × {item.ItemDepth} × {item.ItemHeight}{tr(" cm\n                    ")}</div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px' }}>
                    <div>
                      <span style={{ fontWeight: '600', color: '#495057' }}>{tr("ALCode:")}</span>
                      <div style={{ color: '#6c757d' }}>{item.ALCode}</div>
                    </div>
                    <div>
                      <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Job Card:")}</span>
                      <div style={{ color: '#6c757d' }}>{item.JobCardInitial}</div>
                    </div>
                  </div>

                  <div style={{ marginTop: '8px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px' }}>
                    <div>
                      <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Contract:")}</span>
                      <div style={{ color: '#6c757d' }}>{item.ContractNo}</div>
                    </div>
                    <div>
                      <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Container:")}</span>
                      <div style={{ color: '#3b82f6', fontWeight: '500' }}>{item.ContainerNumber}</div>
                    </div>
                  </div>

                  {/* Start Date / End Date OR Live Wood Issue Scanner Controls */}
                  {hasWoodSheet ? (
                    <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #e9ecef' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px', marginBottom: '10px', backgroundColor: '#f8fafc', padding: '8px', borderRadius: '6px' }}>
                        <div>
                          <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Components Issued:")}</span>
                          <div style={{ color: wiTotal > 0 && wiIssued >= wiTotal ? '#15803d' : '#b45309', fontWeight: '700' }}>
                            {wiIssued} / {wiTotal}{tr(" Comp\n                          ")}</div>
                        </div>
                        <div>
                          <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Item Qty / Calc:")}</span>
                          <div style={{ color: '#495057', fontWeight: '600' }}>{item.ReportQty} / {item.Quantity}</div>
                        </div>
                        <div>
                          <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Final / Issue CFT:")}</span>
                          <div style={{ color: '#0369a1', fontWeight: '600' }}>
                            {Number(item.TotalFinalCFT || 0).toFixed(2)} / {Number(item.TotalIssueCFT || 0).toFixed(2)}
                          </div>
                        </div>
                        <div>
                          <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Excess CFT:")}</span>
                          <div style={{ color: Number(item.TotalExcessCFT || 0) > 0 ? '#dc2626' : '#6c757d', fontWeight: '600' }}>
                            {Number(item.TotalExcessCFT || 0).toFixed(2)} {item.WoodExtraLogCount > 0 ? `(${item.WoodExtraLogCount} logs)` : ''}
                          </div>
                        </div>
                        <div>
                          <span style={{ fontWeight: '600', color: '#495057' }}>{tr("First Issued:")}</span>
                          <div style={{ color: '#6c757d' }}>{displayTextDate(item.StartDate)}</div>
                        </div>
                        <div>
                          <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Last / Done:")}</span>
                          <div style={{ color: '#6c757d' }}>{displayTextDate(item.EndDate)}</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <Button
                          color="primary"
                          size="sm"
                          onClick={() => handleOpenWoodIssueSheet(item)}
                          style={{ flex: 1, fontWeight: '600', fontSize: '11px' }}
                        >
                          <FaBoxes className="me-1" />{tr(" Components (")}{wiIssued}/{wiTotal})
                        </Button>
                        <Button
                          color="success"
                          size="sm"
                          outline
                          onClick={() => openWoodIssueScannerPage(item.WoodIssueId, item.F_ContainerMasterL, item.F_ItemMaster)}
                          style={{ fontWeight: '600', fontSize: '11px' }}
                          title={tr("Open this sheet in Wood Issue Scanner")}
                        >
                          <FaQrcode className="me-1" />{tr(" Scanner\n                        ")}</Button>
                      </div>
                    </div>
                  ) : (() => {
                    const itemKey = item.F_ContainerMasterL || item.Id;
                    const orderQty = Number(item.Quantity || 0);
                    const curStarted = Number(item.CurrentStartedQty ?? item.ReportQty ?? 0);
                    const curEnded = Number(item.CurrentEndedQty ?? (item.EndDate ? item.ReportQty : 0) ?? 0);
                    const curWip = Number(item.CurrentWipQty ?? Math.max(0, curStarted - curEnded));
                    const availStart = Number(item.AvailableToStartQty ?? Math.max(0, orderQty - curStarted));
                    const prevEnded = Number(item.PrevEndedQty ?? 0);
                    const prevWip = Number(item.PrevWipQty ?? 0);
                    let batches = [];
                    try {
                      if (item.OpenBatchesJson) batches = JSON.parse(item.OpenBatchesJson);
                    } catch {
                      batches = [];
                    }
                    const openBatches = Array.isArray(batches) ? batches.filter(b => !b.EndDate) : [];

                    return (
                    <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #e9ecef' }}>
                      {isWoodIssueDept && (
                        <div style={{ marginBottom: '8px' }}>
                          <Badge color="light" className="text-muted border" style={{ fontSize: '10px' }}>{tr("\n                            No Wood Issue Sheet generated — Manual Fallback\n                          ")}</Badge>
                        </div>
                      )}

                      {/* Cross-Dept Handover & WIP Status Summary */}
                      <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '8px', marginBottom: '10px', fontSize: '11px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <span style={{ fontWeight: '700', color: '#334155' }}>{tr("Order: ")}{orderQty}{tr(" pcs")}</span>
                          <Badge
                            color={curStarted >= orderQty && curWip === 0 ? 'primary' : availStart > 0 ? 'success' : 'danger'}
                            style={{ fontSize: '10px' }}
                          >
                            {curStarted >= orderQty && curWip === 0
                              ? 'All Completed'
                              : `Available to Start: ${availStart} pcs`}
                          </Badge>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569', fontSize: '10.5px', flexWrap: 'wrap', gap: '4px' }}>
                          <span>{tr("Started: ")}<strong>{curStarted}</strong>{tr(" | Ended: ")}<strong className="text-success">{curEnded}</strong></span>
                          {curWip > 0 && <span style={{ color: '#d97706', fontWeight: '700' }}>{tr("Running WIP: ")}{curWip}</span>}
                        </div>
                        {!item.IsParallelStage && item.PrevDepartmentName && (
                          <div style={{ marginTop: '4px', paddingTop: '4px', borderTop: '1px dashed #cbd5e1', color: '#475569', fontSize: '10.5px' }}>{tr("\n                            Prev (")}<strong>{item.PrevDepartmentName}</strong>): <strong>{prevEnded}</strong>{tr(" Ended\n                            ")}{prevWip > 0 && <span style={{ color: '#d97706', fontWeight: '600' }}> • {prevWip}{tr(" running (not ended)")}</span>}
                          </div>
                        )}
                        {item.BlockingReason && availStart <= 0 && curStarted < orderQty && (
                          <div style={{ marginTop: '5px', color: '#dc2626', fontWeight: '600', fontSize: '10.5px' }}>
                            {item.BlockingReason}
                          </div>
                        )}
                      </div>

                      {/* Start New Batch Section */}
                      {curStarted < orderQty && (
                        <div style={{ marginBottom: curWip > 0 ? '12px' : '0', paddingBottom: curWip > 0 ? '10px' : '0', borderBottom: curWip > 0 ? '1px dashed #cbd5e1' : 'none' }}>
                          <div style={{ fontWeight: '700', fontSize: '11px', color: '#1e40af', marginBottom: '6px' }}>{tr("\n                            Start New Batch (Max: ")}{availStart}{tr(" pcs)\n                          ")}</div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                            <div>
                              <label style={{ fontWeight: '600', color: '#495057', fontSize: '10.5px', display: 'block', marginBottom: '3px' }}>{tr("\n                                Start Qty (Max ")}{availStart}):
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={availStart}
                                disabled={availStart <= 0}
                                placeholder={availStart > 0 ? `1-${availStart}` : 'Locked (0)'}
                                value={getItemValue(item, 'ReportQty')}
                                onChange={(e) => handleDateChange(itemKey, 'ReportQty', e.target.value === '' ? '' : (parseFloat(e.target.value) || 0))}
                                onFocus={(e) => e.target.select()}
                                style={{
                                  width: '100%',
                                  padding: '5px 7px',
                                  fontSize: '11px',
                                  border: '1px solid #dee2e6',
                                  borderRadius: '4px',
                                  backgroundColor: availStart <= 0 ? '#f1f5f9' : '#fff',
                                  boxSizing: 'border-box'
                                }}
                              />
                            </div>
                            <div>
                              <label style={{ fontWeight: '600', color: '#495057', fontSize: '10.5px', display: 'block', marginBottom: '3px' }}>{tr("\n                                Start Date:\n                              ")}</label>
                              <input
                                type="date"
                                disabled={availStart <= 0}
                                value={getItemValue(item, 'StartDate') ? String(getItemValue(item, 'StartDate')).split('T')[0] : ''}
                                onChange={(e) => handleDateChange(itemKey, 'StartDate', e.target.value)}
                                style={{
                                  width: '100%',
                                  padding: '5px 7px',
                                  fontSize: '11px',
                                  border: '1px solid #dee2e6',
                                  borderRadius: '4px',
                                  backgroundColor: availStart <= 0 ? '#f1f5f9' : '#fff',
                                  boxSizing: 'border-box'
                                }}
                              />
                            </div>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', alignItems: 'end' }}>
                            <div>
                              <label style={{ fontWeight: '600', color: '#495057', fontSize: '10.5px', display: 'block', marginBottom: '3px' }}>{tr("\n                                End Date (Optional):\n                              ")}</label>
                              <input
                                type="date"
                                disabled={availStart <= 0}
                                value={getItemValue(item, 'EndDate') ? String(getItemValue(item, 'EndDate')).split('T')[0] : ''}
                                onChange={(e) => handleDateChange(itemKey, 'EndDate', e.target.value)}
                                style={{
                                  width: '100%',
                                  padding: '5px 7px',
                                  fontSize: '11px',
                                  border: '1px solid #dee2e6',
                                  borderRadius: '4px',
                                  backgroundColor: availStart <= 0 ? '#f1f5f9' : '#fff',
                                  boxSizing: 'border-box'
                                }}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => submitTransferBatch(item, 'START')}
                              disabled={isLoading}
                              style={{
                                width: '100%',
                                padding: '7px 10px',
                                backgroundColor: availStart <= 0 ? '#94a3b8' : (isLoading ? '#93c5fd' : '#3b82f6'),
                                color: '#fff',
                                border: 'none',
                                borderRadius: '4px',
                                cursor: isLoading ? 'not-allowed' : 'pointer',
                                fontWeight: '600',
                                fontSize: '11px'
                              }}
                            >
                              <FaSave className="me-1" />
                              {getItemValue(item, 'EndDate') ? 'Start & End' : 'Start Batch'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Complete / End Running WIP Section */}
                      {curWip > 0 && (
                        <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '6px', padding: '8px' }}>
                          <div style={{ fontWeight: '700', fontSize: '11px', color: '#b45309', marginBottom: '4px' }}>{tr("\n                            Complete Running WIP (")}{curWip}{tr(" pcs pending End)\n                          ")}</div>
                          {openBatches.length > 0 && (
                            <div style={{ fontSize: '10px', color: '#78350f', marginBottom: '6px' }}>{tr("\n                              Open: ")}{openBatches.map(b => `${b.Qty} pcs (${b.StartDate})`).join(', ')}
                            </div>
                          )}
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                            <div>
                              <label style={{ fontWeight: '600', color: '#78350f', fontSize: '10.5px', display: 'block', marginBottom: '3px' }}>{tr("\n                                End Qty (Max ")}{curWip}):
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={curWip}
                                value={getEndInputValue(item, 'EndQty', curWip)}
                                onChange={(e) => handleEndBatchChange(itemKey, 'EndQty', e.target.value === '' ? '' : (parseFloat(e.target.value) || 0))}
                                style={{
                                  width: '100%',
                                  padding: '5px 7px',
                                  fontSize: '11px',
                                  border: '1px solid #f59e0b',
                                  borderRadius: '4px',
                                  boxSizing: 'border-box'
                                }}
                              />
                            </div>
                            <div>
                              <label style={{ fontWeight: '600', color: '#78350f', fontSize: '10.5px', display: 'block', marginBottom: '3px' }}>{tr("\n                                End Date:\n                              ")}</label>
                              <input
                                type="date"
                                value={getEndInputValue(item, 'EndDate', '')}
                                onChange={(e) => handleEndBatchChange(itemKey, 'EndDate', e.target.value)}
                                style={{
                                  width: '100%',
                                  padding: '5px 7px',
                                  fontSize: '11px',
                                  border: '1px solid #f59e0b',
                                  borderRadius: '4px',
                                  boxSizing: 'border-box'
                                }}
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => submitTransferBatch(item, 'END')}
                            disabled={isLoading}
                            style={{
                              width: '100%',
                              padding: '7px 10px',
                              backgroundColor: isLoading ? '#fcd34d' : '#16a34a',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: isLoading ? 'not-allowed' : 'pointer',
                              fontWeight: '600',
                              fontSize: '11px'
                            }}
                          >
                            <FaCheck className="me-1" />{tr(" End / Complete Qty\n                          ")}</button>
                        </div>
                      )}

                      <TransferBatchHistoryPanel
                        batches={batches}
                        departmentId={selectedDepartment?.DepartmentId}
                        departmentName={selectedDepartment?.DepartmentName}
                        containerMasterId={item.F_ContainerMaster || selectedContainer?.ContainerMasterId || 0}
                        containerMasterLId={item.F_ContainerMasterL || item.Id}
                        orderQty={orderQty}
                        canEdit={canEditReporting}
                        canDelete={canDeleteReporting}
                        allowOverrideDefault={allowUnrestrictedEdits}
                        showQuickAdd={true}
                        baseRoot={baseRoot}
                        authUserId={authUserId}
                        getAuthHeaders={getAuthHeaders}
                        onChanged={reloadData}
                      />
                    </div>
                    );
                  })()}
                </div>
                );
              })
            ) : (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: '#6c757d', padding: '30px' }}>
                <p>{tr("No import details found")}</p>
              </div>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" onClick={() => setShowDetailsModal(false)}>{tr("\n            Close\n          ")}</Button>
        </ModalFooter>
      </Modal>

      {/* Machine Department Modal - For DepartmentId = 1 */}
      <Modal isOpen={showMachineModal} toggle={() => setShowMachineModal(false)} size="lg">
        <ModalHeader toggle={() => setShowMachineModal(false)}>
          <FaCogs className="me-2" />{tr("\n          Machine Department Items - ")}<strong>{selectedDepartment?.DepartmentName}</strong>
        </ModalHeader>
        <ModalBody style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          <h6 style={{ marginBottom: '15px', fontWeight: '600' }}>{tr("Available Items")}</h6>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '15px' }}>
            {state?.MachineDepartmentData && state?.MachineDepartmentData.length > 0 ? (
              state?.MachineDepartmentData.map((item) => (
                <div
                  key={item.Id}
                  style={{
                    padding: '15px',
                    backgroundColor: '#fff',
                    border: '1px solid #dee2e6',
                    borderRadius: '8px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
                  }}
                >
                  <div style={{ marginBottom: '12px', borderBottom: '2px solid #e9ecef', paddingBottom: '10px' }}>
                    <div style={{ fontSize: '14px', fontWeight: '600', color: '#495057', marginBottom: '4px' }}>
                      {item.ItemCode}
                    </div>
                    <div style={{ fontSize: '12px', color: '#6c757d' }}>
                      {item.ItemName}
                    </div>
                  </div>

                  <div style={{ marginBottom: '10px', paddingTop: '10px', borderTop: '1px solid #e9ecef' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px' }}>
                      <div>
                        <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Quantity:")}</span>
                        <div style={{ color: '#6c757d', fontWeight: '600', fontSize: '12px' }}>{item.Quantity}</div>
                      </div>
                      <div>
                        <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Contract:")}</span>
                        <div style={{ color: '#6c757d' }}>{item.ContractNo}</div>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px' }}>
                    <div>
                      <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Container Master:")}</span>
                      <div style={{ color: '#3b82f6', fontWeight: '500' }}>{item.F_ContainerMaster}</div>
                    </div>
                    <div>
                      <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Item Master:")}</span>
                      <div style={{ color: '#3b82f6', fontWeight: '500' }}>{item.F_ItemMaster}</div>
                    </div>
                  </div>

                  <div style={{ marginTop: '8px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px' }}>
                    <div>
                      <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Container Master L:")}</span>
                      <div style={{ color: '#6c757d' }}>{item.F_ContainerMasterL}</div>
                    </div>
                    <div>
                      <span style={{ fontWeight: '600', color: '#495057' }}>{tr("Created Date:")}</span>
                      <div style={{ color: '#6c757d' }}>{new Date(item.DateOfCreation).toLocaleDateString()}</div>
                    </div>
                  </div>

                  <button
                    onClick={() => handleOpenMachineItem(item)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      marginTop: '12px',
                      backgroundColor: '#10b981',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontWeight: '600',
                      fontSize: '12px',
                      transition: 'all 0.3s ease'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#059669';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = '#10b981';
                    }}
                  >
                    <FaFolderOpen className="me-2" />{tr("Open\n                  ")}</button>
                </div>
              ))
            ) : (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: '#dc3545', padding: '30px', fontWeight: 'bold' }}>
                <p>{tr("Create jobCard first to Start Reporting")}</p>
              </div>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" onClick={() => setShowMachineModal(false)}>{tr("\n            Close\n          ")}</Button>
        </ModalFooter>
      </Modal>

      {/* Component Details Fullscreen Modal */}
      <Modal isOpen={showComponentModal} toggle={() => setShowComponentModal(false)} fullscreen>
        <ModalHeader toggle={() => setShowComponentModal(false)}>
          <FaList className="me-2" />{tr("\n          Component Details\n        ")}</ModalHeader>
        <ModalBody style={{ overflowX: 'auto' }}>
          <Table bordered hover responsive size="sm" className="text-center align-middle" style={{ minWidth: '1200px' }}>
            <thead className="table-light">
              <tr>
                <th rowSpan="2" className="align-middle">{tr("Component Name")}</th>
                <th rowSpan="2" className="align-middle">{tr("Size")}</th>
                <th colSpan="2" className="align-middle">{tr("Wood Issue")}</th>
                <th colSpan="3" className="align-middle">{tr("Machine")}</th>
                <th colSpan="2" className="align-middle">{tr("Storage")}</th>
                <th colSpan="2" className="align-middle">{tr("Sanding")}</th>
              </tr>
              <tr>
                <th>{tr("Start Date")}</th>
                <th>{tr("End Date")}</th>
                <th>{tr("Start Date")}</th>
                <th>{tr("End Date")}</th>
                <th>{tr("Action")}</th>
                <th>{tr("Start Date")}</th>
                <th>{tr("End Date")}</th>
                <th>{tr("Start Date")}</th>
                <th>{tr("End Date")}</th>
              </tr>
            </thead>
            <tbody>
              {state?.ComponentDetailsData && state?.ComponentDetailsData.length > 0 ? (
                state?.ComponentDetailsData.map((comp) => {
                  let partRows = [];
                  try {
                    partRows = comp.PartsJson ? JSON.parse(comp.PartsJson) : [];
                  } catch {
                    partRows = [];
                  }
                  const hasParts = Boolean(comp.HasParts) && partRows.length > 0;
                  return (
                  <tr key={comp.Id}>
                    <td className="text-start">
                      <div className="fw-semibold">{comp.ComponentName}</div>
                      {Boolean(comp.HasParts) && (
                        <div className="mt-1" style={{ fontSize: '11px' }}>
                          <Badge color="info" pill className="me-1">
                            {tr("Carded")}: {Number(comp.CardedQty || 0)}/{Number(comp.ItemOrderQty || 0)}
                          </Badge>
                          <Badge color={Number(comp.MachEndedQty || 0) >= Number(comp.ItemOrderQty || 0) ? 'success' : 'warning'} pill>
                            {tr("Machined")}: {Number(comp.MachEndedQty || 0)}/{Number(comp.ItemOrderQty || 0)}
                          </Badge>
                          {comp.PartsSummary && (
                            <div className="text-muted mt-1">{comp.PartsSummary}</div>
                          )}
                        </div>
                      )}
                    </td>
                    <td>{comp.Size}</td>

                    {/* Wood Issue (Live synced from Wood Issue Scanner when sheet exists) */}
                    {comp.HasWoodIssueSheet ? (
                      <>
                        <td>
                          <Badge color={comp.WoodIsIssued ? 'success' : 'warning'} pill style={{ fontSize: '11px' }}>
                            {comp.WoodIsIssued ? 'Issued (Scanner)' : 'Pending Scan'}
                          </Badge>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                            <span style={{ fontSize: '11px' }}>
                              {comp.WoodIsIssued && comp.WoodIssuedDate ? displayTextDate(comp.WoodIssuedDate) : '-'}
                            </span>
                            <Button
                              color="primary"
                              size="sm"
                              outline
                              onClick={() => handleOpenWoodIssueSheet({ WoodIssueId: comp.WoodIssueId, F_ContainerMasterL: comp.F_ContainerMasterL, F_ItemMaster: comp.F_ItemMaster, ItemName: comp.ComponentName })}
                              title={tr("Edit Wood Issue Qty & Date")}
                              style={{ padding: '2px 6px', fontSize: '11px' }}
                            >
                              <FaEdit />
                            </Button>
                            <Button
                              color="success"
                              size="sm"
                              outline
                              onClick={() => openWoodIssueScannerPage(comp.WoodIssueId, comp.F_ContainerMasterL, comp.F_ItemMaster, comp.F_ComponentMaster)}
                              title={tr("Open in Wood Issue Scanner")}
                              style={{ padding: '2px 6px', fontSize: '11px' }}
                            >
                              <FaQrcode />
                            </Button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td>
                          <div className="d-flex align-items-center gap-1">
                            <Input
                              type="date"
                              bsSize="sm"
                              value={formatDateOnly(comp.WoodIssueStartDate)}
                              onChange={(e) => handleWoodIssueDateChange(comp.Id, 'WoodIssueStartDate', e.target.value)}
                            />
                            {comp.WoodIssueStartDate && (
                              <Button color="light" size="sm" title={tr("Clear Date")} onClick={() => handleWoodIssueDateChange(comp.Id, 'WoodIssueStartDate', '')}>×</Button>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="d-flex align-items-center gap-1">
                            <Input
                              type="date"
                              bsSize="sm"
                              value={formatDateOnly(comp.WoodIssueEndDate)}
                              onChange={(e) => handleWoodIssueDateChange(comp.Id, 'WoodIssueEndDate', e.target.value)}
                            />
                            {comp.WoodIssueEndDate && (
                              <Button color="light" size="sm" title={tr("Clear Date")} onClick={() => handleWoodIssueDateChange(comp.Id, 'WoodIssueEndDate', '')}>×</Button>
                            )}
                          </div>
                        </td>
                      </>
                    )}

                    {/* Machine */}
                    <td>{displayTextDate(comp.MachineStartDate)}</td>
                    <td>{displayTextDate(comp.MachineEndDate)}</td>
                    <td>
                      <div className="d-flex justify-content-center gap-1 flex-wrap">
                        <Button color="primary" size="sm" onClick={() => handleSequenceClick(comp)}>{tr("Sequence")}</Button>
                        {comp.F_ContainerMasterL && comp.F_ComponentMaster && (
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

                    {/* Storage (Per-part via JobCardPartStage when component uses parts) */}
                    {hasParts ? (
                      <>
                        <td>
                          <div className="d-flex flex-column gap-1">
                            {partRows.map((p) => (
                              <div key={`st-${p.JobCardId}`} className="d-flex align-items-center gap-1">
                                <Badge color="secondary" style={{ fontSize: '10px', minWidth: '34px' }}>P{p.PartNo}</Badge>
                                <Input
                                  type="date"
                                  bsSize="sm"
                                  value={formatDateOnly(p.StoreStartDate)}
                                  onChange={(e) => handlePartStoreDateChange(p, comp, 'StartDate', e.target.value)}
                                />
                                {p.StoreStartDate && (
                                  <Button color="light" size="sm" title={tr("Clear Date")} onClick={() => handlePartStoreDateChange(p, comp, 'StartDate', '')}>×</Button>
                                )}
                              </div>
                            ))}
                          </div>
                        </td>
                        <td>
                          <div className="d-flex flex-column gap-1">
                            {partRows.map((p) => (
                              <div key={`en-${p.JobCardId}`} className="d-flex align-items-center gap-1">
                                <Badge color={p.StoreEndDate ? 'success' : 'light'} className={!p.StoreEndDate ? 'text-dark' : ''} style={{ fontSize: '10px', minWidth: '42px' }}>
                                  {p.OrderQty}p
                                </Badge>
                                <Input
                                  type="date"
                                  bsSize="sm"
                                  value={formatDateOnly(p.StoreEndDate)}
                                  onChange={(e) => handlePartStoreDateChange(p, comp, 'EndDate', e.target.value)}
                                />
                                {p.StoreEndDate && (
                                  <Button color="light" size="sm" title={tr("Clear Date")} onClick={() => handlePartStoreDateChange(p, comp, 'EndDate', '')}>×</Button>
                                )}
                              </div>
                            ))}
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td>
                          <div className="d-flex align-items-center gap-1">
                            <Input
                              type="date"
                              bsSize="sm"
                              value={formatDateOnly(comp.StorageStartDate)}
                              onChange={(e) => handleStorageDateChange(comp.Id, 'StorageStartDate', e.target.value)}
                            />
                            {comp.StorageStartDate && (
                              <Button color="light" size="sm" title={tr("Clear Date")} onClick={() => handleStorageDateChange(comp.Id, 'StorageStartDate', '')}>×</Button>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="d-flex align-items-center gap-1">
                            <Input
                              type="date"
                              bsSize="sm"
                              value={formatDateOnly(comp.StorageEndDate)}
                              onChange={(e) => handleStorageDateChange(comp.Id, 'StorageEndDate', e.target.value)}
                            />
                            {comp.StorageEndDate && (
                              <Button color="light" size="sm" title={tr("Clear Date")} onClick={() => handleStorageDateChange(comp.Id, 'StorageEndDate', '')}>×</Button>
                            )}
                          </div>
                        </td>
                      </>
                    )}

                    {/* Sanding */}
                    <td>
                      <div className="d-flex align-items-center gap-1">
                        <Input
                          type="datetime-local"
                          bsSize="sm"
                          value={formatDateTime(comp.SandingStartDate)}
                          onChange={(e) => handleSandingDateChange(comp.Id, 'SandingStartDate', e.target.value)}
                        />
                        {comp.SandingStartDate && (
                          <Button color="light" size="sm" title={tr("Clear Date")} onClick={() => handleSandingDateChange(comp.Id, 'SandingStartDate', '')}>×</Button>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="d-flex align-items-center gap-1">
                        <Input
                          type="datetime-local"
                          bsSize="sm"
                          value={formatDateTime(comp.SandingEndDate)}
                          onChange={(e) => handleSandingDateChange(comp.Id, 'SandingEndDate', e.target.value)}
                        />
                        {comp.SandingEndDate && (
                          <Button color="light" size="sm" title={tr("Clear Date")} onClick={() => handleSandingDateChange(comp.Id, 'SandingEndDate', '')}>×</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )})
              ) : (
                <tr>
                  <td colSpan="11" className="text-center">{tr("No Data Available")}</td>
                </tr>
              )}
            </tbody>
          </Table>
        </ModalBody>
        <ModalFooter>
          <Button color="secondary" onClick={() => setShowComponentModal(false)}>{tr("\n            Close\n          ")}</Button>
        </ModalFooter>
      </Modal>

      {/* Sequence Modal */}
      <Modal isOpen={showSequenceModal} toggle={() => setShowSequenceModal(false)} size="lg">
        <ModalHeader toggle={() => setShowSequenceModal(false)}>
          <FaListOl className="me-2" />{tr("\n          Sequence Details\n        ")}</ModalHeader>
        <ModalBody style={{ overflowX: 'auto' }}>
          {Boolean(selectedSequenceItem?.HasParts) && (
            <div className="alert alert-warning py-2 px-3 small mb-2 d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div>
                <strong>{tr("Partial Job Cards Active")}:</strong>{' '}
                {tr("Enable manual override below to edit machine dates directly, or use Job Cards editor.")}{' '}
                ({selectedSequenceItem.PartsSummary})
              </div>
              <label className="d-flex align-items-center gap-1 mb-0 fw-semibold" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={unlockSequenceManualEdit}
                  onChange={(e) => setUnlockSequenceManualEdit(e.target.checked)}
                />
                {tr("Unlock Manual Date Edit")}
              </label>
            </div>
          )}
          <Table bordered hover responsive size="sm" className="text-center align-middle">
            <thead className="table-light">
              <tr>
                <th>{tr("Machine Name")}</th>
                <th>{tr("Sequence")}</th>
                <th>{tr("Start Date")}</th>
                <th>{tr("End Date")}</th>
              </tr>
            </thead>
            <tbody>
              {state?.ComponentMachineData && state?.ComponentMachineData.length > 0 ? (
                state?.ComponentMachineData.map((machine) => (
                  <tr key={machine.Id}>
                    <td className="text-start">{machine.MachineName}</td>
                    <td>{machine.Sequence}</td>
                    <td>
                      <div className="d-flex align-items-center gap-1">
                        <Input
                          type="datetime-local"
                          bsSize="sm"
                          value={formatDateTime(machine.StartDate)}
                          disabled={Boolean(selectedSequenceItem?.HasParts) && !unlockSequenceManualEdit}
                          onChange={(e) => handleMachineDateChange(machine.Id, 'StartDate', e.target.value)}
                        />
                        {machine.StartDate && (!selectedSequenceItem?.HasParts || unlockSequenceManualEdit) && (
                          <Button color="light" size="sm" title={tr("Clear Start Date")} onClick={() => handleMachineDateChange(machine.Id, 'StartDate', '')}>
                            ×
                          </Button>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="d-flex align-items-center gap-1">
                        <Input
                          type="datetime-local"
                          bsSize="sm"
                          value={formatDateTime(machine.EndDate)}
                          disabled={Boolean(selectedSequenceItem?.HasParts) && !unlockSequenceManualEdit}
                          onChange={(e) => handleMachineDateChange(machine.Id, 'EndDate', e.target.value)}
                        />
                        {machine.EndDate && (!selectedSequenceItem?.HasParts || unlockSequenceManualEdit) && (
                          <Button color="light" size="sm" title={tr("Clear End Date")} onClick={() => handleMachineDateChange(machine.Id, 'EndDate', '')}>
                            ×
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" className="text-center">{tr("No Data Available")}</td>
                </tr>
              )}
            </tbody>
          </Table>
        </ModalBody>
        <ModalFooter className="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div className="d-flex gap-2 flex-wrap">
            {selectedSequenceItem?.F_ContainerMasterL && selectedSequenceItem?.F_ComponentMaster && (
              <Button
                color="info"
                onClick={() => setJobCardEditorCtx({
                  isOpen: true,
                  jobCardId: 0,
                  containerLId: selectedSequenceItem.F_ContainerMasterL,
                  componentId: selectedSequenceItem.F_ComponentMaster,
                  title: `${selectedSequenceItem.ComponentName || 'Component'} — Job Card Scan Editor`
                })}
              >
                <FaEdit className="me-1" />{tr("Edit Job Card Scans")}
              </Button>
            )}
          </div>
          <div className="d-flex gap-2">
            {canEditReporting && selectedSequenceItem?.Id && (
              <Button color="danger" outline onClick={handleClearAllSequence} disabled={isLoading}>
                <FaTrash className="me-1" />{tr("Clear All Dates")}
              </Button>
            )}
            <Button color="secondary" onClick={() => setShowSequenceModal(false)}>{tr("\n            Close\n          ")}</Button>
          </div>
        </ModalFooter>
      </Modal>

      {/* Inline Wood Issue Scanner Components Modal */}
      <Modal isOpen={showWoodIssueSheetModal} toggle={() => setShowWoodIssueSheetModal(false)} size="xl">
        <ModalHeader toggle={() => setShowWoodIssueSheetModal(false)}>
          <FaQrcode className="me-2 text-success" />{tr("\n          Wood Issue Sheet Components\n          ")}{woodIssueItemContext ? ` - ${woodIssueItemContext.ItemCode || ''} (${woodIssueItemContext.ItemName || ''})` : ''}
        </ModalHeader>
        <ModalBody style={{ maxHeight: '72vh', overflowY: 'auto' }}>
          {woodIssueLoading ? (
            <div className="text-center py-4">
              <Spinner color="primary" />
              <div className="mt-2 text-muted small">{tr("Loading Wood Issue Scanner sheet...")}</div>
            </div>
          ) : woodIssueDetail?.header ? (
            <>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '10px',
                padding: '12px',
                borderRadius: '8px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                marginBottom: '14px',
                fontSize: '12px'
              }}>
                <div>
                  <span className="text-muted d-block">{tr("Sheet / Batch")}</span>
                  <strong>#{woodIssueDetail.header.Id} / {woodIssueDetail.header.BatchNo || '-'}</strong>
                </div>
                <div>
                  <span className="text-muted d-block">{tr("Container / Job Card")}</span>
                  <strong>{woodIssueDetail.header.ContainerNumber} / {woodIssueDetail.header.JobCardInitial || '-'}</strong>
                </div>
                <div>
                  <span className="text-muted d-block">{tr("Issued Progress")}</span>
                  <strong className="text-success">
                    {(woodIssueDetail.components || []).filter(c => c.IsIssued).length} / {(woodIssueDetail.components || []).length}{tr(" Components\n                  ")}</strong>
                </div>
                <div>
                  <span className="text-muted d-block">{tr("Final / Issue CFT")}</span>
                  <strong>{Number(woodIssueDetail.header.TotalFinalCFT || 0).toFixed(2)} / {Number(woodIssueDetail.header.TotalIssueCFT || 0).toFixed(2)}</strong>
                </div>
                <div>
                  <span className="text-muted d-block">{tr("Excess CFT")}</span>
                  <strong className={Number(woodIssueDetail.header.TotalExcessCFT || 0) > 0 ? 'text-danger' : ''}>
                    {Number(woodIssueDetail.header.TotalExcessCFT || 0).toFixed(2)}
                  </strong>
                </div>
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
                    <th>{tr("Action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(woodIssueDetail.components || []).map((comp) => {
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
                        <Input
                          type="number"
                          bsSize="sm"
                          disabled={!canEditWoodIssue}
                          value={wd.BatchQtyIssue}
                          onChange={(e) => setWoodLineEdits(p => ({ ...p, [comp.Id]: { ...wd, BatchQtyIssue: e.target.value } }))}
                          style={{ width: '75px', margin: '0 auto' }}
                        />
                      </td>
                      <td>{Number(comp.FinalCFT || 0).toFixed(2)}</td>
                      <td>{Number(comp.IssueCFT || 0).toFixed(2)}</td>
                      <td className={Number(comp.ExcessIssueCFT || 0) > 0 ? 'text-danger fw-bold' : ''}>
                        {Number(comp.ExcessIssueCFT || 0).toFixed(2)}
                        {comp.ExtraLogCount > 0 && <Badge color="danger" pill className="ms-1">{comp.ExtraLogCount}</Badge>}
                      </td>
                      <td>
                        <div className="d-flex flex-column align-items-center gap-1">
                          <Input
                            type="datetime-local"
                            bsSize="sm"
                            disabled={!canEditWoodIssue}
                            value={wd.IssuedDate}
                            onChange={(e) => setWoodLineEdits(p => ({ ...p, [comp.Id]: { ...wd, IssuedDate: e.target.value, IsIssued: Boolean(e.target.value) } }))}
                            style={{ width: '165px' }}
                          />
                          <Badge color={wd.IsIssued ? 'success' : 'warning'} pill>{wd.IsIssued ? tr("Issued") : tr("Pending")}</Badge>
                        </div>
                      </td>
                      <td>
                        <div className="d-flex justify-content-center gap-1">
                          <Button
                            color="primary"
                            size="sm"
                            disabled={!canEditWoodIssue}
                            onClick={() => handleWoodLineSave(comp)}
                            style={{ fontSize: '11px', padding: '3px 7px' }}
                            title={tr("Save Qty / Issued Date")}
                          >
                            <FaSave />
                          </Button>
                          <Button
                            color={comp.IsIssued ? 'outline-secondary' : 'success'}
                            size="sm"
                            disabled={!canEditWoodIssue}
                            onClick={() => handleInlineToggleWoodIssued(comp)}
                            style={{ fontSize: '11px', padding: '3px 8px' }}
                            title={canEditWoodIssue ? 'Toggle Issued status (syncs WoodIssueScanner + ReportingEntrySystem)' : 'Read-only permission'}
                          >
                            <FaCheck className="me-1" />{comp.IsIssued ? tr("Issued") : 'Mark Issued'}
                          </Button>
                        </div>
                      </td>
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
            <Button
              color="success"
              onClick={() => openWoodIssueScannerPage(woodIssueDetail.header.Id)}
            >
              <FaExternalLinkAlt className="me-1" />{tr(" Open in Full Wood Issue QR Scanner\n            ")}</Button>
          )}
          <Button color="secondary" onClick={() => setShowWoodIssueSheetModal(false)}>{tr("\n            Close\n          ")}</Button>
        </ModalFooter>
      </Modal>

      <JobCardLineEditorModal
        isOpen={jobCardEditorCtx.isOpen}
        toggle={() => setJobCardEditorCtx((prev) => ({ ...prev, isOpen: false }))}
        jobCardId={jobCardEditorCtx.jobCardId}
        containerLId={jobCardEditorCtx.containerLId}
        componentId={jobCardEditorCtx.componentId}
        title={jobCardEditorCtx.title}
        canEdit={canEditReporting}
        onSaved={async () => {
          if (selectedSequenceItem?.Id) {
            await Fn_FillListData(dispatch, setState, "ComponentMachineData", `${API_URL_ByTransferMachine}/Id/${selectedSequenceItem.Id}`);
          }
          if (selectedSequenceItem?.F_TransferComponentH) {
            await Fn_FillListData(dispatch, setState, "ComponentDetailsData", `${API_URL_ByTransferComponent}/Id/${selectedSequenceItem.F_TransferComponentH}`);
          }
          await reloadData();
        }}
      />

      {/* Global Loading Overlay */}
      {isLoading && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(255, 255, 255, 0.7)', zIndex: 9999,
          display: 'flex', justifyContent: 'center', alignItems: 'center'
        }}>
          <Spinner color="primary" style={{ width: '3rem', height: '3rem' }} />
        </div>
      )}
      <ToastContainer position="top-right" autoClose={3000} />
    </Row>
  );
};

export default ReportingEntrySystem;
