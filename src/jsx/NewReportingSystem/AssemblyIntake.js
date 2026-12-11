/*
 * Assembly intake (what Assembly received), recorded from the Closing Report
 * quantity-wise per component and shown in New Reporting Show.
 *
 *   AssemblyReceivePanel  - Closing Report: receive components into Assembly
 *   AssemblyIntakeBadge   - Reporting Show department row: "Received x / y sets"
 *   AssemblyIntakePanel   - Reporting Show Assembly breakdown: per-item intake
 *
 * Read/write only on the new AssemblyReceipt API. Nothing is blocked:
 * Assembly START / END are not affected.
 */
import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { API_WEB_URLS } from '../../constants/constAPI';
import { useTranslation } from 'react-i18next';
import { tr } from '../../i18n/phraseTranslator';

const getApi = () => {
  const authUser = JSON.parse(localStorage.getItem('authUser') || '{}');
  const userId = authUser?.id || authUser?.UserId || 0;
  const token = localStorage.getItem('token') || authUser?.token || '';
  const base = (API_WEB_URLS.BASE || '').endsWith('/') ? API_WEB_URLS.BASE : `${API_WEB_URLS.BASE}/`;
  return {
    userId,
    url: `${base}AssemblyReceipt/${userId}/token`,
    headers: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  };
};

const num = (v) => Number(v || 0);
const fmt = (v) => {
  const n = num(v);
  return Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
};
const fmtDate = (v) => {
  if (!v) return '-';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString();
};
const errText = (e) => e?.response?.data?.message || e?.message || 'Error';

const summaryText = (sets, order, pcs, reqPcs) =>
  `${fmt(sets)} / ${fmt(order)} ${tr('sets')} · ${fmt(pcs)} / ${fmt(reqPcs)} ${tr('pcs')}`;

/* ------------------------------------------------------------------ */
/* Closing Report: receive components into Assembly                    */
/* ------------------------------------------------------------------ */
export const AssemblyReceivePanel = ({ containerLId, onSaved }) => {
  useTranslation();
  const [components, setComponents] = useState([]);
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState([]);
  const [selected, setSelected] = useState([]);
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [editingReceipt, setEditingReceipt] = useState(null); // { id, qty, date, remarks }

  const load = useCallback(async () => {
    if (!containerLId) return;
    setLoading(true);
    try {
      const api = getApi();
      const res = await axios.get(`${api.url}/ByItem/${containerLId}`, api.headers);
      const data = res.data?.data || {};
      setComponents(Array.isArray(data.components) ? data.components : []);
      setSummary(data.summary || null);
      setHistory(Array.isArray(data.history) ? data.history : []);
    } catch (e) {
      setMessage({ type: 'danger', text: `${tr('Could not load Assembly receipts')}: ${errText(e)}` });
    } finally {
      setLoading(false);
    }
  }, [containerLId]);

  useEffect(() => {
    setSelected([]);
    setRemarks('');
    setMessage(null);
    load();
  }, [load]);

  if (!containerLId) return null;

  // a job card is receivable while it still has a balance; ticking it receives the whole balance
  const receivable = components.filter((c) => num(c.BalanceQty) > 0);
  const isSelected = (id) => selected.includes(id);
  const toggle = (id) => setSelected((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const allSelected = receivable.length > 0 && receivable.every((c) => selected.includes(c.JobCardId));
  const toggleAll = () => setSelected(allSelected ? [] : receivable.map((c) => c.JobCardId));

  const save = async () => {
    const lines = receivable
      .filter((c) => selected.includes(c.JobCardId))
      .map((c) => ({ JobCardId: c.JobCardId, Qty: num(c.BalanceQty) }));
    if (lines.length === 0) {
      setMessage({ type: 'warning', text: tr('Select at least one job card.') });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const api = getApi();
      const res = await axios.post(`${api.url}/Save`, {
        F_ContainerMasterL: Number(containerLId),
        Lines: lines,
        UserId: Number(api.userId) || 0,
        Remarks: remarks,
      }, api.headers);
      setMessage({ type: 'success', text: res.data?.message || tr('Saved') });
      setSelected([]);
      setRemarks('');
      await load();
      if (onSaved) onSaved();
    } catch (e) {
      setMessage({ type: 'danger', text: errText(e) });
    } finally {
      setSaving(false);
    }
  };

  const cancelReceipt = async (row) => {
    if (!window.confirm(`${tr('Cancel this receipt?')} ${row.ComponentName || ''} – ${fmt(row.ReceivedQty)} ${tr('pcs')}`)) return;
    try {
      const api = getApi();
      const res = await axios.post(`${api.url}/Cancel`, { Id: row.Id, UserId: Number(api.userId) || 0 }, api.headers);
      setMessage({ type: 'success', text: res.data?.message || tr('Receipt cancelled.') });
      await load();
      if (onSaved) onSaved();
    } catch (e) {
      setMessage({ type: 'danger', text: errText(e) });
    }
  };

  const saveReceiptEdit = async () => {
    if (!editingReceipt || saving) return;
    if (Number(editingReceipt.qty) <= 0) {
      setMessage({ type: 'warning', text: tr('Enter a quantity greater than 0.') });
      return;
    }
    setSaving(true);
    try {
      const api = getApi();
      const res = await axios.post(`${api.url}/Update`, {
        Id: editingReceipt.id,
        ReceivedQty: Number(editingReceipt.qty),
        ReceivedDate: editingReceipt.date ? (editingReceipt.date.length === 16 ? `${editingReceipt.date}:00` : editingReceipt.date) : null,
        Remarks: editingReceipt.remarks,
        UserId: Number(api.userId) || 0,
      }, api.headers);
      setMessage({ type: 'success', text: res.data?.message || tr('Receipt updated.') });
      setEditingReceipt(null);
      await load();
      if (onSaved) onSaved();
    } catch (e) {
      setMessage({ type: 'danger', text: errText(e) });
    } finally {
      setSaving(false);
    }
  };

  const enteredCount = receivable.filter((c) => selected.includes(c.JobCardId)).length;

  return (
    <div className="card mt-3" style={{ border: '1px solid #3b82f6' }}>
      <div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2" style={{ background: '#eff6ff' }}>
        <div>
          <h5 className="mb-0" style={{ color: '#1e3a8a' }}>{tr('Receive in Assembly')}</h5>
          {summary && (
            <div className="small" style={{ color: '#1e40af' }}>
              {tr('Received')}: <strong>{summaryText(summary.ReceivedSets, summary.OrderQty, summary.ReceivedPcs, summary.RequiredPcs)}</strong>
              {summary.LimitingComponent && num(summary.ReceivedSets) < num(summary.OrderQty) && (
                <span> — {tr('limited by')} <strong>{summary.LimitingComponent}</strong></span>
              )}
            </div>
          )}
        </div>
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={load} disabled={loading || saving}>
            {tr('Refresh')}
          </button>
        </div>
      </div>
      <div className="card-body">
        {message && <div className={`alert alert-${message.type} py-2`}>{message.text}</div>}
        {loading ? (
          <div className="text-muted">{tr('Loading...')}</div>
        ) : components.length === 0 ? (
          <div className="text-muted">{tr('No components found for this item.')}</div>
        ) : (
          <>
            <div className="table-responsive">
              <table className="table table-sm table-bordered align-middle mb-2">
                <thead className="table-light">
                  <tr>
                    <th className="text-center" style={{ width: 70 }}>
                      <input
                        type="checkbox"
                        title={tr('Select all')}
                        checked={allSelected}
                        onChange={toggleAll}
                        disabled={saving || receivable.length === 0}
                      />
                    </th>
                    <th>{tr('Job Card No')}</th>
                    <th>{tr('Component Name')}</th>
                    <th className="text-end">{tr('Required')}</th>
                    <th className="text-end">{tr('Received')}</th>
                    <th className="text-end">{tr('Balance')}</th>
                    <th className="text-end">{tr('Sets')}</th>
                  </tr>
                </thead>
                <tbody>
                  {components.map((c) => {
                    const done = num(c.RequiredQty) > 0 && num(c.BalanceQty) <= 0;
                    return (
                      <tr
                        key={c.JobCardId}
                        style={done ? { backgroundColor: '#f0fdf4' } : { cursor: 'pointer' }}
                        onClick={() => { if (!done && !saving) toggle(c.JobCardId); }}
                      >
                        <td className="text-center" onClick={(e) => e.stopPropagation()}>
                          {done ? (
                            <span className="badge bg-success">{tr('Received')}</span>
                          ) : (
                            <input
                              type="checkbox"
                              checked={isSelected(c.JobCardId)}
                              onChange={() => toggle(c.JobCardId)}
                              disabled={saving}
                            />
                          )}
                        </td>
                        <td>
                          <span>{c.JobCardNo}</span>
                          {(c.IsPartial || Number(c.PartNo || 1) > 1) && (
                            <span className="badge bg-info text-dark ms-2" style={{ fontSize: '10px' }}>
                              Part {c.PartNo || 1} ({fmt(c.PartOrderQty)}/{fmt(c.ItemOrderQty)})
                            </span>
                          )}
                        </td>
                        <td>{c.ComponentName}</td>
                        <td className="text-end">{fmt(c.RequiredQty)}</td>
                        <td className="text-end fw-bold text-success">{fmt(c.ReceivedQty)}</td>
                        <td className="text-end fw-bold text-warning">{fmt(c.BalanceQty)}</td>
                        <td className="text-end">{c.SetsFromComponent === null || c.SetsFromComponent === undefined ? '-' : fmt(c.SetsFromComponent)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="d-flex flex-wrap gap-2 align-items-center">
              <input
                type="text"
                className="form-control form-control-sm"
                style={{ maxWidth: 360 }}
                placeholder={tr('Remarks (optional)')}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                disabled={saving}
              />
              <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving || enteredCount === 0}>
                {saving ? tr('Saving...') : `${tr('Receive selected')}${enteredCount > 0 ? ` (${enteredCount})` : ''}`}
              </button>
            </div>
          </>
        )}

        <div className="mt-3">
          <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setShowHistory((s) => !s)}>
            {showHistory ? tr('Hide receipt history') : tr('Show receipt history')} ({history.length})
          </button>
          {showHistory && (
            history.length === 0 ? (
              <div className="text-muted small mt-1">{tr('No receipts yet.')}</div>
            ) : (
              <div className="table-responsive mt-2">
                <table className="table table-sm table-bordered align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>{tr('Date')}</th>
                      <th>{tr('Job Card No')}</th>
                      <th>{tr('Component Name')}</th>
                      <th className="text-end">{tr('Qty')}</th>
                      <th>{tr('Received By')}</th>
                      <th>{tr('Remarks')}</th>
                      <th>{tr('Status')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => {
                      const active = h.IsActive === true || h.IsActive === 1;
                      const isEditing = editingReceipt && editingReceipt.id === h.Id;
                      if (isEditing) {
                        return (
                          <tr key={h.Id} className="table-info">
                            <td>
                              <input
                                type="datetime-local"
                                className="form-control form-control-sm"
                                value={editingReceipt.date}
                                onChange={(e) => setEditingReceipt((p) => ({ ...p, date: e.target.value }))}
                              />
                            </td>
                            <td>{h.JobCardNo}</td>
                            <td>{h.ComponentName}</td>
                            <td>
                              <input
                                type="number"
                                min="0.01"
                                step="any"
                                className="form-control form-control-sm text-end"
                                style={{ width: 85 }}
                                value={editingReceipt.qty}
                                onChange={(e) => setEditingReceipt((p) => ({ ...p, qty: e.target.value }))}
                              />
                            </td>
                            <td>{h.ReceivedBy || '-'}</td>
                            <td>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                value={editingReceipt.remarks}
                                onChange={(e) => setEditingReceipt((p) => ({ ...p, remarks: e.target.value }))}
                              />
                            </td>
                            <td>{tr('Editing')}</td>
                            <td className="d-flex gap-1">
                              <button type="button" className="btn btn-primary btn-sm py-0" disabled={saving} onClick={saveReceiptEdit}>
                                {tr('Save')}
                              </button>
                              <button type="button" className="btn btn-outline-secondary btn-sm py-0" onClick={() => setEditingReceipt(null)}>
                                {tr('Cancel')}
                              </button>
                            </td>
                          </tr>
                        );
                      }
                      return (
                        <tr key={h.Id} style={active ? undefined : { color: '#94a3b8', textDecoration: 'line-through' }}>
                          <td>{fmtDate(h.ReceivedDate)}</td>
                          <td>{h.JobCardNo}</td>
                          <td>{h.ComponentName}</td>
                          <td className="text-end">{fmt(h.ReceivedQty)}</td>
                          <td>{h.ReceivedBy || '-'}</td>
                          <td>{h.Remarks || '-'}</td>
                          <td style={{ textDecoration: 'none' }}>
                            {active ? tr('Active') : `${tr('Cancelled')}${h.CancelledByName ? ` (${h.CancelledByName})` : ''}`}
                          </td>
                          <td>
                            {active && (
                              <div className="d-flex gap-1">
                                <button
                                  type="button"
                                  className="btn btn-outline-primary btn-sm py-0"
                                  onClick={() => setEditingReceipt({
                                    id: h.Id,
                                    qty: String(h.ReceivedQty ?? ''),
                                    date: h.ReceivedDate ? new Date(h.ReceivedDate).toISOString().slice(0, 16) : '',
                                    remarks: h.Remarks || '',
                                  })}
                                >
                                  {tr('Edit')}
                                </button>
                                <button type="button" className="btn btn-outline-danger btn-sm py-0" onClick={() => cancelReceipt(h)}>
                                  {tr('Cancel')}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Reporting Show: container intake data                               */
/* ------------------------------------------------------------------ */
const useContainerIntake = (containerId) => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!containerId) return;
    setLoading(true);
    setError(null);
    try {
      const api = getApi();
      const res = await axios.get(`${api.url}/ContainerIntake/${containerId}`, api.headers);
      setRows(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
    }
  }, [containerId]);

  useEffect(() => { load(); }, [load]);

  const totals = rows.reduce((t, r) => ({
    order: t.order + num(r.OrderQty),
    sets: t.sets + num(r.ReceivedSets),
    pcs: t.pcs + num(r.ReceivedPcs),
    reqPcs: t.reqPcs + num(r.RequiredPcs),
    started: t.started + num(r.AssemblyStartedQty),
    ended: t.ended + num(r.AssemblyEndedQty),
    wip: t.wip + num(r.AssemblyWipQty),
    notReceived: t.notReceived + num(r.NotReceivedSets),
  }), { order: 0, sets: 0, pcs: 0, reqPcs: 0, started: 0, ended: 0, wip: 0, notReceived: 0 });

  return { rows, totals, loading, error, load };
};

/* Department row line: "Received: x / y sets · a / b pcs" */
export const AssemblyIntakeBadge = ({ containerId }) => {
  useTranslation();
  const { rows, totals, loading } = useContainerIntake(containerId);
  if (!containerId || loading || rows.length === 0) return null;
  return (
    <div className="text-primary" style={{ fontSize: '10px' }}>
      {tr('Received')}: {summaryText(totals.sets, totals.order, totals.pcs, totals.reqPcs)}
    </div>
  );
};

/* Assembly breakdown panel: per item intake */
export const AssemblyIntakePanel = ({ containerId, isDark }) => {
  useTranslation();
  const { rows, totals, loading, error, load } = useContainerIntake(containerId);
  if (!containerId) return null;

  const border = isDark ? '#3b82f6' : '#bfdbfe';
  return (
    <div className="mb-3 p-2 rounded" style={{
      border: `1px solid ${border}`,
      background: isDark ? 'rgba(30, 64, 175, 0.18)' : '#eff6ff',
    }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
        <div className="small">
          <strong>{tr('Intake (received via Closing Report)')}</strong>
          {rows.length > 0 && (
            <span> — {tr('Received')}: <strong>{summaryText(totals.sets, totals.order, totals.pcs, totals.reqPcs)}</strong>
              {' '}| {tr('Started')}: <strong>{fmt(totals.started)}</strong>
              {' '}| {tr('Ended (Out)')}: <strong>{fmt(totals.ended)}</strong>
              {' '}| {tr('WIP')}: <strong>{fmt(totals.wip)}</strong>
              {' '}| {tr('Not yet received')}: <strong>{fmt(totals.notReceived)}</strong>
            </span>
          )}
        </div>
        <button type="button" className="btn btn-sm btn-outline-primary py-0" onClick={load} disabled={loading}>
          {tr('Refresh')}
        </button>
      </div>
      {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}
      {loading ? (
        <div className="text-muted small">{tr('Loading...')}</div>
      ) : rows.length === 0 ? (
        <div className="text-muted small">{tr('No items found.')}</div>
      ) : (
        <div className="table-responsive">
          <table className="table table-sm table-bordered align-middle mb-0" style={{ fontSize: '12px' }}>
            <thead className="table-light">
              <tr>
                <th>{tr('Item Name')}</th>
                <th className="text-end">{tr('Order')}</th>
                <th className="text-end">{tr('Received Sets')}</th>
                <th className="text-end">{tr('Received Pcs')}</th>
                <th className="text-end">{tr('Started')}</th>
                <th className="text-end">{tr('Ended (Out)')}</th>
                <th className="text-end">{tr('WIP')}</th>
                <th className="text-end">{tr('Not yet received')}</th>
                <th>{tr('Limited by')}</th>
                <th>{tr('Last received')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.F_ContainerMasterL}>
                  <td className="fw-bold">{r.ItemName}</td>
                  <td className="text-end">{fmt(r.OrderQty)}</td>
                  <td className="text-end fw-bold text-primary">{fmt(r.ReceivedSets)}</td>
                  <td className="text-end">{fmt(r.ReceivedPcs)} / {fmt(r.RequiredPcs)}</td>
                  <td className="text-end">{fmt(r.AssemblyStartedQty)}</td>
                  <td className="text-end text-success fw-bold">{fmt(r.AssemblyEndedQty)}</td>
                  <td className="text-end">{fmt(r.AssemblyWipQty)}</td>
                  <td className="text-end text-warning fw-bold">{fmt(r.NotReceivedSets)}</td>
                  <td>{num(r.ReceivedPcs) > 0 && num(r.ReceivedSets) < num(r.OrderQty) && r.LimitingComponent ? r.LimitingComponent : '-'}</td>
                  <td>{fmtDate(r.LastReceivedDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AssemblyIntakePanel;
