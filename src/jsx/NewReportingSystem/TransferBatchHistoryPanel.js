import React, { useState } from 'react';
import axios from 'axios';
import swal from 'sweetalert';
import { Badge } from 'reactstrap';
import { toast } from 'react-toastify';
import { FaEdit, FaTrash, FaCheck, FaTimes, FaUndo, FaPlus } from 'react-icons/fa';
import { tr } from '../../i18n/phraseTranslator';

/**
 * Shared inline editor, quick-add & delete panel for submitted department TransferL batches
 * (plus legacy table auto-migration and optional unrestricted qty/date override).
 */
const TransferBatchHistoryPanel = ({
  batches = [],
  departmentId,
  departmentName = '',
  containerMasterId,
  containerMasterLId,
  orderQty = 0,
  canEdit = true,
  canDelete = true,
  allowOverrideDefault = true,
  showQuickAdd = false,
  baseRoot,
  authUserId = 0,
  getAuthHeaders,
  onChanged
}) => {
  const [editing, setEditing] = useState(null); // { id, isLegacy, qty, startDate, endDate, forceOverride }
  const [addingNew, setAddingNew] = useState(false);
  const [newEntry, setNewEntry] = useState({ qty: '', startDate: '', endDate: '', forceOverride: Boolean(allowOverrideDefault) });
  const [busyId, setBusyId] = useState(null);

  const hasBatches = Array.isArray(batches) && batches.length > 0;
  if (!hasBatches && !showQuickAdd) {
    return null;
  }

  const startEdit = (batch) => {
    setEditing({
      id: batch.Id,
      isLegacy: Boolean(batch.IsLegacy),
      qty: String(Number(batch.Qty || 0)),
      startDate: batch.StartDate ? String(batch.StartDate).split('T')[0] : '',
      endDate: batch.EndDate ? String(batch.EndDate).split('T')[0] : '',
      forceOverride: Boolean(allowOverrideDefault)
    });
  };

  const cancelEdit = () => setEditing(null);

  const handleSaveEdit = async () => {
    if (!editing || busyId) return;
    const qtyNum = Number(editing.qty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      toast.warning(tr('Please enter a valid quantity greater than 0.'));
      return;
    }
    if (!editing.forceOverride && orderQty > 0 && qtyNum > orderQty) {
      toast.error(tr(`Blocked: Quantity (${qtyNum}) exceeds Order Qty (${orderQty}). Enable Override to save extra qty.`));
      return;
    }
    if (!editing.startDate) {
      toast.warning(tr('Please select Start Date.'));
      return;
    }
    if (!editing.forceOverride && editing.endDate && editing.endDate < editing.startDate) {
      toast.error(tr('Invalid dates: End Date cannot be earlier than Start Date.'));
      return;
    }

    setBusyId(editing.id);
    try {
      const fd = new FormData();
      fd.append('F_ContainerMaster', containerMasterId || 0);
      fd.append('F_ContainerMasterL', containerMasterLId || 0);
      fd.append('StartDate', editing.startDate);
      if (editing.endDate) fd.append('EndDate', editing.endDate);
      fd.append('ReportQty', qtyNum);
      fd.append('DepartmentId', departmentId);
      fd.append('UserId', authUserId || 0);
      fd.append('ActionType', 'EDIT_BATCH');
      fd.append('TransferLId', editing.id);
      fd.append('AllowOverride', editing.forceOverride ? 'true' : 'false');

      const res = await axios.put(
        `${baseRoot}TransferDataByDepartment/${authUserId || 0}/token`,
        fd,
        typeof getAuthHeaders === 'function' ? getAuthHeaders() : {}
      );

      if (res?.data?.success) {
        setEditing(null);
        toast.success(tr(res.data.message || 'Entry updated successfully!'));
        if (onChanged) await onChanged(res.data);
      } else {
        toast.error(tr(res?.data?.message || 'Update rejected by server validation.'));
      }
    } catch (err) {
      toast.error(tr(err?.response?.data?.message || err?.message || 'Failed to update entry.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleAddQuickBatch = async () => {
    if (busyId) return;
    const qtyNum = Number(newEntry.qty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      toast.warning(tr('Please enter a valid quantity greater than 0.'));
      return;
    }
    if (!newEntry.startDate) {
      toast.warning(tr('Please select Start Date.'));
      return;
    }
    if (!newEntry.forceOverride && newEntry.endDate && newEntry.endDate < newEntry.startDate) {
      toast.error(tr('Invalid dates: End Date cannot be earlier than Start Date.'));
      return;
    }

    setBusyId('new');
    try {
      const fd = new FormData();
      fd.append('F_ContainerMaster', containerMasterId || 0);
      fd.append('F_ContainerMasterL', containerMasterLId || 0);
      fd.append('StartDate', newEntry.startDate);
      if (newEntry.endDate) fd.append('EndDate', newEntry.endDate);
      fd.append('ReportQty', qtyNum);
      fd.append('DepartmentId', departmentId);
      fd.append('UserId', authUserId || 0);
      fd.append('ActionType', newEntry.endDate ? 'START_AND_END' : 'START');
      fd.append('AllowOverride', newEntry.forceOverride ? 'true' : 'false');

      const res = await axios.post(
        `${baseRoot}TransferDataByDepartment/${authUserId || 0}/token`,
        fd,
        typeof getAuthHeaders === 'function' ? getAuthHeaders() : {}
      );

      if (res?.data?.success) {
        setAddingNew(false);
        setNewEntry({ qty: '', startDate: '', endDate: '', forceOverride: Boolean(allowOverrideDefault) });
        toast.success(tr(res.data.message || 'Entry added!'));
        if (onChanged) await onChanged(res.data);
      } else {
        toast.error(tr(res?.data?.message || 'Save rejected by server validation.'));
      }
    } catch (err) {
      toast.error(tr(err?.response?.data?.message || err?.message || 'Failed to add entry.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteBatch = async (batch) => {
    if (busyId) return;
    const confirmed = await swal({
      title: tr('Delete Submitted Entry?'),
      text: tr(
        `Remove ${Number(batch.Qty || 0)} pcs (${batch.StartDate || '-'}${batch.EndDate ? ` to ${batch.EndDate}` : ', Running'}) from ${departmentName || 'this department'}?`
      ),
      icon: 'warning',
      buttons: [tr('Cancel'), tr('Yes, Remove')],
      dangerMode: true
    });

    if (!confirmed) return;

    setBusyId(batch.Id);
    try {
      const fd = new FormData();
      fd.append('F_ContainerMaster', containerMasterId || 0);
      fd.append('F_ContainerMasterL', containerMasterLId || 0);
      fd.append('ReportQty', 0);
      fd.append('DepartmentId', departmentId);
      fd.append('UserId', authUserId || 0);
      fd.append('ActionType', 'DELETE_BATCH');
      fd.append('TransferLId', batch.Id);
      fd.append('AllowOverride', allowOverrideDefault ? 'true' : 'false');

      const res = await axios.put(
        `${baseRoot}TransferDataByDepartment/${authUserId || 0}/token`,
        fd,
        typeof getAuthHeaders === 'function' ? getAuthHeaders() : {}
      );

      if (res?.data?.success) {
        if (editing?.id === batch.Id) setEditing(null);
        toast.success(tr(res.data.message || 'Entry removed successfully!'));
        if (onChanged) await onChanged(res.data);
      } else {
        toast.error(tr(res?.data?.message || 'Delete rejected by server validation.'));
      }
    } catch (err) {
      toast.error(tr(err?.response?.data?.message || err?.message || 'Failed to delete entry.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      style={{
        marginTop: '10px',
        backgroundColor: '#f8fafc',
        border: '1px solid #cbd5e1',
        borderRadius: '6px',
        padding: '8px'
      }}
    >
      <div
        style={{
          fontSize: '10.5px',
          fontWeight: '700',
          color: '#334155',
          marginBottom: '6px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '6px'
        }}
      >
        <span>{tr('Saved Entries')} ({Array.isArray(batches) ? batches.length : 0})</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {showQuickAdd && canEdit && !addingNew && (
            <button
              type="button"
              onClick={() => setAddingNew(true)}
              style={{
                padding: '2px 7px',
                fontSize: '10px',
                backgroundColor: '#2563eb',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontWeight: '600'
              }}
            >
              <FaPlus className="me-1" />{tr('Add Entry')}
            </button>
          )}
        </div>
      </div>

      {showQuickAdd && addingNew && (
        <div
          style={{
            backgroundColor: '#f0fdf4',
            border: '1px solid #86efac',
            borderRadius: '5px',
            padding: '7px',
            marginBottom: '7px',
            fontSize: '10.5px'
          }}
        >
          <div style={{ fontWeight: '700', color: '#166534', marginBottom: '5px' }}>{tr('New Entry')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '0.8fr 1fr', gap: '6px', marginBottom: '6px' }}>
            <div>
              <label style={{ fontWeight: '600', display: 'block', marginBottom: '2px' }}>{tr('Qty')}:</label>
              <input
                type="number"
                min={1}
                placeholder={`Order: ${orderQty}`}
                value={newEntry.qty}
                onChange={(e) => setNewEntry((p) => ({ ...p, qty: e.target.value }))}
                style={{ width: '100%', padding: '4px 6px', fontSize: '11px', border: '1px solid #86efac', borderRadius: '4px', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ fontWeight: '600', display: 'block', marginBottom: '2px' }}>{tr('Start Date')}:</label>
              <input
                type="date"
                value={newEntry.startDate}
                onChange={(e) => setNewEntry((p) => ({ ...p, startDate: e.target.value }))}
                style={{ width: '100%', padding: '4px 6px', fontSize: '11px', border: '1px solid #86efac', borderRadius: '4px', boxSizing: 'border-box' }}
              />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px', alignItems: 'end', marginBottom: '6px' }}>
            <div>
              <label style={{ fontWeight: '600', display: 'block', marginBottom: '2px' }}>{tr('End Date')} ({tr('optional')}):</label>
              <input
                type="date"
                value={newEntry.endDate}
                onChange={(e) => setNewEntry((p) => ({ ...p, endDate: e.target.value }))}
                style={{ width: '100%', padding: '4px 6px', fontSize: '11px', border: '1px solid #86efac', borderRadius: '4px', boxSizing: 'border-box' }}
              />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', cursor: 'pointer', paddingBottom: '4px' }}>
              <input
                type="checkbox"
                checked={newEntry.forceOverride}
                onChange={(e) => setNewEntry((p) => ({ ...p, forceOverride: e.target.checked }))}
              />
              {tr('Free Override')}
            </label>
          </div>
          <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => setAddingNew(false)}
              style={{ padding: '4px 9px', fontSize: '10.5px', backgroundColor: '#fff', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer' }}
            >
              {tr('Cancel')}
            </button>
            <button
              type="button"
              disabled={busyId === 'new'}
              onClick={handleAddQuickBatch}
              style={{ padding: '4px 10px', fontSize: '10.5px', backgroundColor: '#16a34a', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: '600' }}
            >
              {busyId === 'new' ? tr('Saving...') : tr('Save Entry')}
            </button>
          </div>
        </div>
      )}

      {hasBatches && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {batches.map((b, idx) => {
            const isEditingThis = editing && editing.id === b.Id;
            const isBusy = busyId === b.Id;
            const isEnded = Boolean(b.EndDate);

            if (isEditingThis) {
              return (
                <div
                  key={`${b.Id}-${idx}`}
                  style={{
                    backgroundColor: '#eff6ff',
                    border: '1px solid #93c5fd',
                    borderRadius: '5px',
                    padding: '7px',
                    fontSize: '10.5px'
                  }}
                >
                  <div style={{ fontWeight: '700', color: '#1d4ed8', marginBottom: '5px', display: 'flex', justifyContent: 'space-between' }}>
                    <span>{tr('Editing Batch')} #{idx + 1}</span>
                    <label style={{ fontWeight: '500', color: '#1e3a8a', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '10px' }}>
                      <input
                        type="checkbox"
                        checked={editing.forceOverride}
                        onChange={(e) => setEditing((prev) => ({ ...prev, forceOverride: e.target.checked }))}
                      />
                      {tr('Free Override (Any Qty/Dates)')}
                    </label>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '0.8fr 1fr', gap: '6px', marginBottom: '6px' }}>
                    <div>
                      <label style={{ fontWeight: '600', color: '#475569', display: 'block', marginBottom: '2px' }}>
                        {tr('Qty')}:
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={editing.qty}
                        onChange={(e) => setEditing((prev) => ({ ...prev, qty: e.target.value }))}
                        style={{
                          width: '100%',
                          padding: '4px 6px',
                          fontSize: '11px',
                          border: '1px solid #93c5fd',
                          borderRadius: '4px',
                          boxSizing: 'border-box'
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontWeight: '600', color: '#475569', display: 'block', marginBottom: '2px' }}>
                        {tr('Start Date')}:
                      </label>
                      <input
                        type="date"
                        value={editing.startDate}
                        onChange={(e) => setEditing((prev) => ({ ...prev, startDate: e.target.value }))}
                        style={{
                          width: '100%',
                          padding: '4px 6px',
                          fontSize: '11px',
                          border: '1px solid #93c5fd',
                          borderRadius: '4px',
                          boxSizing: 'border-box'
                        }}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', marginBottom: '6px' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontWeight: '600', color: '#475569', display: 'block', marginBottom: '2px' }}>
                        {tr('End Date')} ({tr('blank = Running')}):
                      </label>
                      <input
                        type="date"
                        value={editing.endDate}
                        onChange={(e) => setEditing((prev) => ({ ...prev, endDate: e.target.value }))}
                        style={{
                          width: '100%',
                          padding: '4px 6px',
                          fontSize: '11px',
                          border: '1px solid #93c5fd',
                          borderRadius: '4px',
                          boxSizing: 'border-box'
                        }}
                      />
                    </div>
                    {editing.endDate && (
                      <button
                        type="button"
                        onClick={() => setEditing((prev) => ({ ...prev, endDate: '' }))}
                        title={tr('Clear End Date (reopen as Running)')}
                        style={{
                          padding: '5px 7px',
                          fontSize: '10px',
                          backgroundColor: '#fef3c7',
                          color: '#92400e',
                          border: '1px solid #f59e0b',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontWeight: '600',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <FaUndo className="me-1" />{tr('Reopen')}
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      disabled={isBusy}
                      style={{
                        padding: '4px 9px',
                        fontSize: '10.5px',
                        backgroundColor: '#fff',
                        color: '#475569',
                        border: '1px solid #cbd5e1',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontWeight: '600'
                      }}
                    >
                      <FaTimes className="me-1" />{tr('Cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      disabled={isBusy}
                      style={{
                        padding: '4px 10px',
                        fontSize: '10.5px',
                        backgroundColor: '#2563eb',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: isBusy ? 'not-allowed' : 'pointer',
                        fontWeight: '600'
                      }}
                    >
                      <FaCheck className="me-1" />{isBusy ? tr('Saving...') : tr('Save')}
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={`${b.Id}-${idx}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: '#fff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '4px',
                  padding: '5px 7px',
                  fontSize: '10.5px',
                  gap: '6px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px' }}>
                  <Badge color={isEnded ? 'success' : 'warning'} pill style={{ fontSize: '9.5px' }}>
                    {Number(b.Qty || 0)} pcs
                  </Badge>
                  {Boolean(b.IsLegacy) && (
                    <Badge color="secondary" pill style={{ fontSize: '9px' }}>Legacy</Badge>
                  )}
                  <span style={{ color: '#475569' }}>
                    {b.StartDate || '-'} → {isEnded ? b.EndDate : <strong style={{ color: '#b45309' }}>{tr('Running')}</strong>}
                  </span>
                </div>
                {(canEdit || canDelete) && (
                  <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                    {canEdit && (
                      <button
                        type="button"
                        disabled={Boolean(busyId)}
                        onClick={() => startEdit(b)}
                        title={tr('Edit Qty / Start Date / End Date')}
                        style={{
                          padding: '3px 6px',
                          fontSize: '10px',
                          backgroundColor: '#eff6ff',
                          color: '#2563eb',
                          border: '1px solid #bfdbfe',
                          borderRadius: '3px',
                          cursor: 'pointer'
                        }}
                      >
                        <FaEdit />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        disabled={Boolean(busyId)}
                        onClick={() => handleDeleteBatch(b)}
                        title={tr('Remove Entry')}
                        style={{
                          padding: '3px 6px',
                          fontSize: '10px',
                          backgroundColor: '#fef2f2',
                          color: '#dc2626',
                          border: '1px solid #fecaca',
                          borderRadius: '3px',
                          cursor: 'pointer'
                        }}
                      >
                        <FaTrash />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TransferBatchHistoryPanel;
