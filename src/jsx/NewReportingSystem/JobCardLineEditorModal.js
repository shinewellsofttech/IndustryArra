import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Modal, ModalHeader, ModalBody, ModalFooter, Button, Table, Badge, Spinner, Input } from 'reactstrap';
import { toast } from 'react-toastify';
import { FaSave, FaUndo, FaCogs } from 'react-icons/fa';
import { API_WEB_URLS } from '../../constants/constAPI';
import { tr } from '../../i18n/phraseTranslator';

/**
 * Shared modal to inspect & directly edit any Job Card's OrderQty, ComponentQty,
 * and JobCardMasterL machine steps (StartTime, EndTime, Quantity, Rejection, Bypass).
 * Can be opened either by JobCardId OR by (containerLId, componentId).
 */
const JobCardLineEditorModal = ({
  isOpen,
  toggle,
  jobCardId = 0,
  containerLId = 0,
  componentId = 0,
  title = '',
  canEdit = true,
  onSaved
}) => {
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [cards, setCards] = useState([]);
  const [lines, setLines] = useState([]);
  const [cardEdits, setCardEdits] = useState({});
  const [lineEdits, setLineEdits] = useState({});

  const authUser = JSON.parse(localStorage.getItem('authUser') || '{}');
  const authUserId = authUser?.id || authUser?.UserId || 0;
  const authToken = localStorage.getItem('token') || authUser?.token || '';
  const baseRoot = (API_WEB_URLS.BASE || '').endsWith('/') ? API_WEB_URLS.BASE : `${API_WEB_URLS.BASE}/`;

  const loadLines = useCallback(async () => {
    if (!isOpen) return;
    if (!jobCardId && (!containerLId || !componentId)) return;

    setLoading(true);
    try {
      const url = jobCardId > 0
        ? `${baseRoot}UpdateTransferDateByJobCard/Lines/${authUserId || 0}/token/ByJobCard/${jobCardId}`
        : `${baseRoot}UpdateTransferDateByJobCard/Lines/${authUserId || 0}/token/ByComponent/${containerLId}/${componentId}`;

      const res = await axios.get(url, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {}
      });
      const fetchedCards = res?.data?.data?.cards || [];
      const fetchedLines = res?.data?.data?.lines || [];
      setCards(fetchedCards);
      setLines(fetchedLines);

      const cMap = {};
      fetchedCards.forEach((c) => {
        cMap[c.JobCardId] = {
          OrderQty: String(c.OrderQty ?? 0),
          ComponentQty: String(c.ComponentQty ?? 0)
        };
      });
      setCardEdits(cMap);

      const lMap = {};
      fetchedLines.forEach((l) => {
        lMap[l.LineId] = {
          StartTime: l.StartTime || '',
          EndTime: l.EndTime || '',
          Quantity: String(l.Quantity ?? 0),
          Rejection: String(l.Rejection ?? 0),
          IsBypassed: Boolean(l.IsBypassed),
          BypassReason: l.BypassReason || '',
          UserName: l.UserName || ''
        };
      });
      setLineEdits(lMap);
    } catch (err) {
      toast.error(tr(err?.response?.data?.message || 'Failed to load Job Card machine lines.'));
    } finally {
      setLoading(false);
    }
  }, [isOpen, jobCardId, containerLId, componentId, baseRoot, authUserId, authToken]);

  useEffect(() => {
    loadLines();
  }, [loadLines]);

  const updateLineField = (lineId, field, value) => {
    setLineEdits((prev) => ({
      ...prev,
      [lineId]: { ...prev[lineId], [field]: value }
    }));
  };

  const saveLine = async (line, card) => {
    if (!canEdit || savingId) return;
    const draft = lineEdits[line.LineId] || {};
    const cDraft = cardEdits[card.JobCardId] || {};

    setSavingId(line.LineId);
    try {
      const payload = {
        JobCardLineId: line.LineId,
        StartTime: draft.StartTime ? (draft.StartTime.length === 16 ? `${draft.StartTime}:00` : draft.StartTime) : null,
        EndTime: draft.EndTime ? (draft.EndTime.length === 16 ? `${draft.EndTime}:00` : draft.EndTime) : null,
        Quantity: draft.Quantity !== '' ? Number(draft.Quantity) : null,
        Rejection: draft.Rejection !== '' ? Number(draft.Rejection) : null,
        IsBypassed: Boolean(draft.IsBypassed),
        BypassReason: draft.BypassReason || null,
        UserName: draft.UserName || null,
        UserId: Number(authUserId) || 0,
        JobCardOrderQty: cDraft.OrderQty !== '' ? Number(cDraft.OrderQty) : null,
        JobCardComponentQty: cDraft.ComponentQty !== '' ? Number(cDraft.ComponentQty) : null
      };

      const res = await axios.post(
        `${baseRoot}UpdateTransferDateByJobCard/SaveLine/${authUserId || 0}/token`,
        payload,
        { headers: authToken ? { Authorization: `Bearer ${authToken}` } : {} }
      );
      if (res?.data?.success) {
        toast.success(tr(res.data.message || 'Machine step saved!'));
        await loadLines();
        if (onSaved) await onSaved();
      } else {
        toast.error(tr(res?.data?.message || 'Failed to save step.'));
      }
    } catch (err) {
      toast.error(tr(err?.response?.data?.message || err?.message || 'Error saving machine step.'));
    } finally {
      setSavingId(null);
    }
  };

  const statusColor = (statusLabel) => {
    if (statusLabel === 'Done') return 'success';
    if (statusLabel === 'Running') return 'primary';
    if (statusLabel === 'Paused') return 'warning';
    if (statusLabel === 'Bypassed') return 'dark';
    return 'secondary';
  };

  return (
    <Modal isOpen={isOpen} toggle={toggle} size="xl" style={{ maxWidth: '94vw' }}>
      <ModalHeader toggle={toggle}>
        <FaCogs className="me-2 text-primary" />
        {title || tr('Job Card & Machine Scan Editor')}
      </ModalHeader>
      <ModalBody style={{ maxHeight: '76vh', overflowY: 'auto' }}>
        {loading ? (
          <div className="text-center py-5">
            <Spinner color="primary" />
            <div className="mt-2 small text-muted">{tr('Loading Job Cards...')}</div>
          </div>
        ) : cards.length === 0 ? (
          <div className="text-center py-4 text-muted">{tr('No Job Cards found for this selection.')}</div>
        ) : (
          cards.map((card) => {
            const cardLines = lines.filter((l) => l.JobCardId === card.JobCardId);
            const cDraft = cardEdits[card.JobCardId] || { OrderQty: card.OrderQty, ComponentQty: card.ComponentQty };
            return (
              <div key={card.JobCardId} className="mb-4 p-3 rounded border" style={{ backgroundColor: '#f8fafc' }}>
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2 pb-2 border-bottom">
                  <div>
                    <strong className="fs-6 text-primary me-2">{card.JobCardNo}</strong>
                    {card.IsPartial && (
                      <Badge color="info" className="me-2">Part {card.PartNo}</Badge>
                    )}
                    <span className="small text-muted">
                      {card.ContainerNumber} • {card.ItemCode} ({card.ItemName}) • <strong>{card.ComponentName}</strong>
                    </span>
                  </div>
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <div className="d-flex align-items-center gap-1 small">
                      <span className="fw-semibold">{tr('Order Qty')}:</span>
                      {/* Job card qty changes only through BREAK JOB CARD (keeps parts / reporting consistent) */}
                      <Input
                        type="number"
                        bsSize="sm"
                        disabled
                        title={tr('To change the job card qty use BREAK JOB CARD')}
                        value={cDraft.OrderQty}
                        onChange={(e) => setCardEdits((p) => ({ ...p, [card.JobCardId]: { ...p[card.JobCardId], OrderQty: e.target.value } }))}
                        style={{ width: '80px' }}
                      />
                    </div>
                    <div className="d-flex align-items-center gap-1 small">
                      <span className="fw-semibold">{tr('Comp Qty')}:</span>
                      <Input
                        type="number"
                        bsSize="sm"
                        disabled={!canEdit}
                        value={cDraft.ComponentQty}
                        onChange={(e) => setCardEdits((p) => ({ ...p, [card.JobCardId]: { ...p[card.JobCardId], ComponentQty: e.target.value } }))}
                        style={{ width: '80px' }}
                      />
                    </div>
                    <Badge color="secondary">{card.DoneSteps}/{card.TotalSteps} {tr('Done')}</Badge>
                  </div>
                </div>

                <div className="table-responsive">
                  <Table bordered hover size="sm" className="mb-0 bg-white align-middle" style={{ fontSize: '12px' }}>
                    <thead className="table-light text-center">
                      <tr>
                        <th>#</th>
                        <th className="text-start">{tr('Machine')}</th>
                        <th>{tr('Status')}</th>
                        <th style={{ width: '80px' }}>{tr('Qty')}</th>
                        <th style={{ width: '80px' }}>{tr('Rejection')}</th>
                        <th>{tr('Start Time')}</th>
                        <th>{tr('End Time')}</th>
                        <th>{tr('Bypass')}</th>
                        <th>{tr('Action')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cardLines.map((line) => {
                        const d = lineEdits[line.LineId] || {};
                        const isSaving = savingId === line.LineId;
                        return (
                          <tr key={line.LineId}>
                            <td className="text-center fw-semibold">{line.Series}</td>
                            <td className="text-start">
                              <div className="fw-semibold">{line.MachineName}</div>
                              {line.MachineCode && <div className="text-muted" style={{ fontSize: '10px' }}>{line.MachineCode}</div>}
                            </td>
                            <td className="text-center">
                              <Badge color={statusColor(line.StatusLabel)} pill>{line.StatusLabel}</Badge>
                            </td>
                            <td>
                              <Input
                                type="number"
                                bsSize="sm"
                                disabled={!canEdit}
                                value={d.Quantity ?? ''}
                                onChange={(e) => updateLineField(line.LineId, 'Quantity', e.target.value)}
                              />
                            </td>
                            <td>
                              <Input
                                type="number"
                                bsSize="sm"
                                disabled={!canEdit}
                                value={d.Rejection ?? ''}
                                onChange={(e) => updateLineField(line.LineId, 'Rejection', e.target.value)}
                              />
                            </td>
                            <td>
                              <div className="d-flex align-items-center gap-1">
                                <Input
                                  type="datetime-local"
                                  bsSize="sm"
                                  disabled={!canEdit}
                                  value={d.StartTime || ''}
                                  onChange={(e) => updateLineField(line.LineId, 'StartTime', e.target.value)}
                                />
                                {canEdit && d.StartTime && (
                                  <Button color="light" size="sm" title={tr('Reset Queued (Clear Start & End)')} onClick={() => { updateLineField(line.LineId, 'StartTime', ''); updateLineField(line.LineId, 'EndTime', ''); }}>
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
                                  disabled={!canEdit}
                                  value={d.EndTime || ''}
                                  onChange={(e) => updateLineField(line.LineId, 'EndTime', e.target.value)}
                                />
                                {canEdit && d.EndTime && (
                                  <Button color="warning" outline size="sm" title={tr('Clear End Time (Reopen Running)')} onClick={() => updateLineField(line.LineId, 'EndTime', '')}>
                                    <FaUndo />
                                  </Button>
                                )}
                              </div>
                            </td>
                            <td className="text-center">
                              <input
                                type="checkbox"
                                disabled={!canEdit}
                                checked={Boolean(d.IsBypassed)}
                                onChange={(e) => updateLineField(line.LineId, 'IsBypassed', e.target.checked)}
                              />
                            </td>
                            <td className="text-center">
                              {canEdit && (
                                <Button
                                  color="primary"
                                  size="sm"
                                  disabled={Boolean(savingId)}
                                  onClick={() => saveLine(line, card)}
                                  style={{ whiteSpace: 'nowrap' }}
                                >
                                  {isSaving ? <Spinner size="sm" /> : <><FaSave className="me-1" />{tr('Save')}</>}
                                </Button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>
                </div>
              </div>
            );
          })
        )}
      </ModalBody>
      <ModalFooter>
        <Button color="secondary" size="sm" onClick={toggle}>{tr('Close')}</Button>
      </ModalFooter>
    </Modal>
  );
};

export default JobCardLineEditorModal;
