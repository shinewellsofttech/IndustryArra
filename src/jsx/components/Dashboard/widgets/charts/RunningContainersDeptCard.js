import React, { useState, useEffect, useCallback, useMemo, useRef, useContext } from 'react';
import { Card, Badge, Button, Spinner } from 'react-bootstrap';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import * as signalR from '@microsoft/signalr';
import { FaChartBar, FaSyncAlt, FaChevronLeft, FaChevronRight, FaExternalLinkAlt } from 'react-icons/fa';
import { useTranslation } from 'react-i18next';
import { tr } from '../../../../../i18n/phraseTranslator';
import { Fn_FillListData } from '../../../../../store/Functions';
import { API_WEB_URLS } from '../../../../../constants/constAPI';
import { ThemeContext } from '../../../../../context/ThemeContext';
import DeptWiseStackedChart from '../../../../NewReportingSystem/DeptWiseStackedChart';

/**
 * Dashboard Section: Running Containers — Department Wise (Item-Wise PCS)
 * Displays all currently running containers (0% < pct < 100%) with smooth horizontal right scroll.
 */
const RunningContainersDeptCard = () => {
  useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const scrollRef = useRef(null);

  const { background } = useContext(ThemeContext);
  const isDark =
    (background?.value ||
      (typeof document !== 'undefined' ? document.body?.getAttribute('data-theme-version') : 'dark') ||
      'dark') === 'dark';

  const [containers, setContainers] = useState([]);
  const [deptWiseRows, setDeptWiseRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [valueMode, setValueMode] = useState('REMAINING');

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

  const fetchRunningGraphData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [statusList, dwList] = await Promise.all([
        Fn_FillListData(
          dispatch,
          setListTarget(setContainers),
          'ContainerArray',
          `${API_WEB_URLS.MASTER}/0/token/NewReportingByStatus/Id/0`
        ),
        Fn_FillListData(
          dispatch,
          setListTarget(setDeptWiseRows),
          'DeptWiseArray',
          `${API_WEB_URLS.MASTER}/0/token/NewReportingDeptWise/Id/0`
        ).catch(() => [])
      ]);
      if (Array.isArray(statusList)) setContainers(statusList);
      if (Array.isArray(dwList)) setDeptWiseRows(dwList);
    } catch (err) {
      console.error('Running containers chart load error:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    fetchRunningGraphData(false);
  }, [fetchRunningGraphData]);

  useEffect(() => {
    const hubBase = (API_WEB_URLS.BASE || '').replace(/\/api\/V1\/?$/i, '');
    if (!hubBase) return undefined;

    const connection = new signalR.HubConnectionBuilder()
      .withUrl(`${hubBase}/qrScannerHub`)
      .withAutomaticReconnect()
      .build();

    let timer = null;
    const scheduleReload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        fetchRunningGraphData(true).catch(() => {});
      }, 600);
    };

    connection.on('ReceiveWoodIssueUpdate', scheduleReload);
    connection.on('ReceiveUpdate', scheduleReload);
    connection.on('ReceiveJobCardUpdate', scheduleReload);

    connection.start().catch(() => {});
    return () => {
      if (timer) clearTimeout(timer);
      connection.stop().catch(() => {});
    };
  }, [fetchRunningGraphData]);

  const runningContainers = useMemo(() => {
    const remainingByContainer = {};
    (Array.isArray(deptWiseRows) ? deptWiseRows : []).forEach(r => {
      if (r.RowType !== 'DATA' || r.BucketKey === 'NOT_STARTED') return;
      const cid = Number(r.ContainerMasterId || 0);
      if (!cid) return;
      const rem = Math.max(0, Number(r.TotalOrderQty || 0) - Number(r.Pieces || 0));
      remainingByContainer[cid] = (remainingByContainer[cid] || 0) + rem;
    });

    return (Array.isArray(containers) ? containers : [])
      .filter(c => {
        const pct = Number(c.CompletionPercentage || 0);
        if (!(pct > 0 && pct < 100 && Number(c.TotalOrderQty || 0) > 0)) return false;
        if (valueMode === 'REMAINING') {
          return Number(remainingByContainer[Number(c.ContainerMasterId)] || 0) > 0;
        }
        return true;
      })
      .sort((a, b) => {
        if (valueMode === 'REMAINING') {
          return Number(remainingByContainer[Number(b.ContainerMasterId)] || 0) - Number(remainingByContainer[Number(a.ContainerMasterId)] || 0);
        }
        return Number(b.TotalOrderQty || 0) - Number(a.TotalOrderQty || 0);
      });
  }, [containers, deptWiseRows, valueMode]);

  const scrollByAmount = (delta) => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: delta, behavior: 'smooth' });
    }
  };

  return (
    <Card className="dynamic-card shadow-sm h-100">
      <Card.Header className="bg-transparent border-bottom py-3 px-4 d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <FaChartBar className="text-primary" size={16} />
            <h6 className="mb-0 fw-bold dynamic-title">{tr("Running Containers — Current Status (Department Wise)")}</h6>
            <Badge bg="warning" text="dark" style={{ fontSize: '0.72rem' }}>
              {tr("Running:")} {runningContainers.length}
            </Badge>
            <Badge bg="primary" style={{ fontSize: '0.72rem' }}>
              {valueMode === 'REMAINING' ? tr("Remaining PCS") : tr("Completed PCS")}
            </Badge>
          </div>
          <div className="dynamic-muted mt-1" style={{ fontSize: '0.76rem' }}>
            {valueMode === 'REMAINING'
              ? tr("Remaining pieces across started departments • Scroll right to view all • Click any bar to inspect stages")
              : tr("Completed pieces across started departments • Scroll right to view all • Click any bar to inspect stages")}
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <div className="btn-group btn-group-sm">
            <Button
              variant={valueMode === 'REMAINING' ? 'primary' : 'outline-secondary'}
              size="sm"
              onClick={() => setValueMode('REMAINING')}
            >
              {tr("Remaining")}
            </Button>
            <Button
              variant={valueMode === 'COMPLETED' ? 'primary' : 'outline-secondary'}
              size="sm"
              onClick={() => setValueMode('COMPLETED')}
            >
              {tr("Completed")}
            </Button>
          </div>
          {runningContainers.length > 7 && (
            <div className="btn-group btn-group-sm">
              <Button variant="outline-secondary" size="sm" onClick={() => scrollByAmount(-360)} title={tr("Scroll Left")}>
                <FaChevronLeft size={11} />
              </Button>
              <Button variant="outline-secondary" size="sm" onClick={() => scrollByAmount(360)} title={tr("Scroll Right")}>
                <FaChevronRight size={11} />
              </Button>
            </div>
          )}
          <Button variant="outline-primary" size="sm" onClick={() => fetchRunningGraphData(false)} disabled={loading}>
            <FaSyncAlt className={`me-1 ${loading ? 'fa-spin' : ''}`} size={11} />
            {tr("Refresh")}
          </Button>
          <Button variant="primary" size="sm" onClick={() => navigate('/ReportingShowSystem')}>
            <FaExternalLinkAlt className="me-1" size={11} />
            {tr("Full Analytics")}
          </Button>
        </div>
      </Card.Header>

      <Card.Body className="px-3 py-3">
        {loading && runningContainers.length === 0 ? (
          <div className="text-center py-5">
            <Spinner animation="border" variant="primary" size="sm" className="me-2" />
            <span className="dynamic-muted">{tr("Loading running containers chart...")}</span>
          </div>
        ) : (
          <DeptWiseStackedChart
            containers={runningContainers}
            deptWiseRows={deptWiseRows}
            isDark={isDark}
            height={560}
            minSlotWidth={122}
            valueMode={valueMode}
            scrollContainerRef={scrollRef}
            emptyMessage="No running containers with remaining pieces in started departments."
            onBarClick={(c) => navigate(`/ReportingShowSystem?containerId=${c.ContainerMasterId}`)}
          />
        )}
      </Card.Body>
    </Card>
  );
};

export default RunningContainersDeptCard;
