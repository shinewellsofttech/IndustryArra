/*
 * JobCardSplitPanel — the "break job card" form for ONE job card.
 * Used by the BREAK JOB CARD page (BreakJobCard.js).
 *
 * Flow: preview (read-only, refreshes while typing the qty) -> Break -> result + print links.
 * All rules are checked in SQL (sp_JobCardSplit_Preview / sp_SplitJobCard / sp_UndoJobCardSplit).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, Table, Form, Button, Spinner, Badge, Alert, Row, Col } from "react-bootstrap";
import axios from "axios";
import swal from "sweetalert";
import { FaCut, FaPrint, FaUndo, FaRedo, FaCheckCircle, FaExclamationTriangle } from "react-icons/fa";
import { API_WEB_URLS } from "../../constants/constAPI";
import { getAuthToken } from "../../services/jwtHelper";
import { tr } from "../../i18n/phraseTranslator";
import { translateMachineName } from "../../i18n/dynamicTranslator";

const toNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const fmtQty = (v) => {
  const n = toNum(v);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};
const fmtDate = (d) => {
  if (!d) return "-";
  const x = new Date(d);
  if (isNaN(x.getTime())) return String(d);
  return x.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
};

const getUserId = () => {
  try {
    const u = JSON.parse(localStorage.getItem("authUser") || "{}");
    return u?.id || u?.Id || u?.ID || 0;
  } catch {
    return 0;
  }
};

const authCfg = () => {
  const token = getAuthToken();
  return { headers: token ? { Authorization: `Bearer ${token}` } : {} };
};

const STEP_BADGE = {
  DONE: { bg: "success", label: "DONE" },
  BYPASSED: { bg: "secondary", label: "BYPASSED" },
  RUNNING: { bg: "primary", label: "RUNNING" },
  PAUSED: { bg: "warning", text: "dark", label: "PAUSED" },
  PENDING: { bg: "light", text: "dark", label: "PENDING" }
};

export const getJobCardPrintUrl = (card) => {
  const q = new URLSearchParams();
  if (card?.ContainerId) q.set("containerId", String(card.ContainerId));
  if (card?.ContainerLId) q.set("cml", String(card.ContainerLId));
  if (card?.ItemCode) q.set("itemCode", String(card.ItemCode));
  if (card?.CategoryId) q.set("category", String(card.CategoryId));
  return `${process.env.PUBLIC_URL || ""}/JobCardForm?${q.toString()}`;
};

const JobCardSplitPanel = ({ jobCardId, canEdit, onBreakAnother }) => {
  const userId = getUserId();
  const base = `${API_WEB_URLS.BASE}JobCardSplit/${userId}/token`;

  const [loading, setLoading] = useState(true);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState(null); // { card, steps, blockers, history }
  const [newQty, setNewQty] = useState("");
  const [mode, setMode] = useState("NOW");
  const [carry, setCarry] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [undoingId, setUndoingId] = useState(null);
  const reqSeq = useRef(0);

  const loadPreview = useCallback(
    async (qty, isFirst = false) => {
      const seq = ++reqSeq.current;
      if (isFirst) setLoading(true);
      else setPreviewing(true);
      setError("");
      try {
        const q = qty !== "" && qty != null && toNum(qty) > 0 ? `?newQty=${encodeURIComponent(qty)}` : "";
        const res = await axios.get(`${base}/Preview/${jobCardId}${q}`, authCfg());
        if (seq !== reqSeq.current) return; // a newer request is running
        setData(res?.data?.data || null);
      } catch (err) {
        if (seq !== reqSeq.current) return;
        setError(err?.response?.data?.message || err?.message || tr("Failed to load job card."));
      } finally {
        if (seq === reqSeq.current) {
          setLoading(false);
          setPreviewing(false);
        }
      }
    },
    [base, jobCardId]
  );

  // first load
  useEffect(() => {
    setResult(null);
    setNewQty("");
    setMode("NOW");
    setCarry(true);
    loadPreview("", true);
  }, [jobCardId, loadPreview]);

  // refresh the preview while typing the qty (debounced)
  useEffect(() => {
    if (loading || result) return undefined;
    const t = setTimeout(() => loadPreview(newQty), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newQty]);

  const card = data?.card;
  const steps = data?.steps || [];
  const blockers = data?.blockers || [];
  const history = data?.history || [];

  const orderQty = toNum(card?.OrderQty);
  const qtyNum = toNum(newQty);
  const released = qtyNum > 0 ? orderQty - qtyNum : 0;
  const doneSteps = steps.filter((s) => s.StepState === "DONE" || s.StepState === "BYPASSED");
  const qtyValid = qtyNum > 0 && qtyNum < orderQty;
  const canPart2Now = card ? Boolean(card.CanCreatePart2) : true;

  useEffect(() => {
    if (!canPart2Now && mode === "NOW") setMode("LATER");
  }, [canPart2Now, mode]);

  const canBreak = canEdit && card && qtyValid && blockers.length === 0 && !busy && !previewing;

  const handleBreak = async () => {
    if (!canBreak) return;
    const p2Text =
      mode === "NOW"
        ? `${card.Part2NewNo}  ${tr("Qty")} ${fmtQty(released)}`
        : `${fmtQty(released)} ${tr("qty later from CardMaster")}`;
    const ok = await swal({
      title: tr("Break Job Card?"),
      text: `${card.JobCardNo}  (${tr("Qty")} ${fmtQty(orderQty)})\n\n→ ${card.Part1NewNo}  ${tr("Qty")} ${fmtQty(qtyNum)}\n→ ${p2Text}`,
      icon: "warning",
      buttons: [tr("Cancel"), tr("Break")],
      dangerMode: true
    });
    if (!ok) return;

    setBusy(true);
    try {
      const res = await axios.post(
        `${base}/Split`,
        { JobCardId: Number(jobCardId), NewQty: qtyNum, Mode: mode, CarryDoneSteps: mode === "NOW" && carry, UserId: Number(userId) || 0 },
        authCfg()
      );
      const r = res?.data?.data || {};
      setResult({ ...r, message: res?.data?.message, card });
      swal({ title: tr("Job card broken"), text: res?.data?.message || "", icon: "success", timer: 2200, buttons: false });
      await loadPreview("", false);
    } catch (err) {
      swal(tr("Failed"), err?.response?.data?.message || err?.message || tr("Something went wrong."), "error");
      loadPreview(newQty);
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async (h) => {
    if (!canEdit || undoingId) return;
    const ok = await swal({
      title: tr("Undo this break?"),
      text: `${h.NewJobCardNo} → ${h.OldJobCardNo} (${tr("Qty")} ${fmtQty(h.OldOrderQty)})` +
        (h.NewPartJobCardNo ? `\n${h.NewPartJobCardNo} ${tr("will be deleted")}` : ""),
      icon: "warning",
      buttons: [tr("Cancel"), tr("Undo")],
      dangerMode: true
    });
    if (!ok) return;
    setUndoingId(h.SplitLogId);
    try {
      const res = await axios.post(`${base}/Undo`, { SplitLogId: h.SplitLogId, UserId: Number(userId) || 0 }, authCfg());
      swal({ title: tr("Undone"), text: res?.data?.message || "", icon: "success", timer: 2000, buttons: false });
      setResult(null);
      setNewQty("");
      await loadPreview("", false);
    } catch (err) {
      swal(tr("Failed"), err?.response?.data?.message || err?.message || tr("Something went wrong."), "error");
    } finally {
      setUndoingId(null);
    }
  };

  const printLinks = useMemo(() => {
    if (!result?.card) return null;
    return getJobCardPrintUrl(result.card);
  }, [result]);

  if (loading) {
    return (
      <div className="text-center py-5">
        <Spinner animation="border" variant="primary" />
        <div className="small text-muted mt-2">{tr("Loading job card...")}</div>
      </div>
    );
  }
  if (error && !card) return <Alert variant="danger" className="py-2">{error}</Alert>;
  if (!card) return null;

  return (
    <div>
      {/* Details */}
      <Card className="mb-3 shadow-sm">
        <Card.Body className="py-3">
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
            <h5 className="mb-0 fw-bold text-primary">{card.JobCardNo}</h5>
            {toNum(card.IsPartial) ? <Badge bg="info">{tr("Part")} {card.PartNo}</Badge> : null}
            <Badge bg="dark">{card.CategoryCode}</Badge>
            {(previewing || busy) && <Spinner animation="border" size="sm" variant="primary" />}
          </div>
          <Row className="g-2 small">
            <Col md={3}><span className="text-muted">{tr("Shipment")}:</span> <b>{card.ContainerNumber}</b></Col>
            <Col md={5}><span className="text-muted">{tr("Item")}:</span> <b>{card.ItemCode} — {card.ItemName}</b></Col>
            <Col md={4}><span className="text-muted">{tr("Component")}:</span> <b>{card.ComponentName}</b></Col>
            <Col md={3}><span className="text-muted">{tr("Job Card Qty")}:</span> <b>{fmtQty(card.OrderQty)}</b></Col>
            <Col md={3}><span className="text-muted">{tr("Item Qty")}:</span> <b>{fmtQty(card.ItemQty)}</b></Col>
            <Col md={3}><span className="text-muted">{tr("Parts")}:</span> <b>{card.PartCount}</b> ({tr("carded")} {fmtQty(card.CardedQty)})</Col>
            <Col md={3}>
              <span className="text-muted">{tr("Not carded")}:</span>{" "}
              <b className={toNum(card.NotCardedQty) > 0 ? "text-warning" : ""}>{fmtQty(card.NotCardedQty)}</b>
            </Col>
          </Row>
          <div className="d-flex flex-wrap gap-1 mt-3">
            {steps.map((s) => {
              const b = STEP_BADGE[s.StepState] || STEP_BADGE.PENDING;
              return (
                <Badge key={s.JCMLId} bg={b.bg} text={b.text} className={s.StepState === "PENDING" ? "border" : ""} style={{ fontSize: "0.72rem", fontWeight: 600 }}>
                  #{s.Series} {translateMachineName(s.MachineName || "")} · {tr(b.label)}
                </Badge>
              );
            })}
          </div>
        </Card.Body>
      </Card>

      {/* Result after break */}
      {result && (
        <Alert variant="success" className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div>
            <FaCheckCircle className="me-2" />
            <b>{result.message}</b>
            <div className="small mt-1">
              <FaExclamationTriangle className="me-1 text-warning" />
              {tr("Reprint Part 1 — the old paper shows the old qty.")}
            </div>
          </div>
          <div className="d-flex gap-2">
            {printLinks && (
              <a className="btn btn-sm btn-outline-primary" href={printLinks} target="_blank" rel="noopener noreferrer">
                <FaPrint className="me-1" />
                {result.Part2JobCardNo ? tr("Print Part 1 & Part 2") : tr("Print Part 1")}
              </a>
            )}
            {onBreakAnother && (
              <Button size="sm" variant="success" onClick={onBreakAnother}>
                <FaRedo className="me-1" />
                {tr("Break another card")}
              </Button>
            )}
          </div>
        </Alert>
      )}

      {/* Break form */}
      {!result && (
        <Card className="mb-3 shadow-sm">
          <Card.Header className="fw-bold py-2">
            <FaCut className="me-2 text-danger" />
            {tr("Break")}
          </Card.Header>
          <Card.Body>
            {!canEdit && (
              <Alert variant="secondary" className="py-2 small">{tr("You can view, but you do not have permission to break job cards.")}</Alert>
            )}
            <Row className="g-3 align-items-end">
              <Col md={3}>
                <Form.Label className="small fw-semibold mb-1">{tr("Part 1 qty (this card)")}</Form.Label>
                <Form.Control
                  type="number"
                  min={1}
                  max={Math.max(1, orderQty - 1)}
                  value={newQty}
                  disabled={!canEdit || busy}
                  onChange={(e) => setNewQty(e.target.value)}
                  placeholder={`1 – ${fmtQty(Math.max(1, orderQty - 1))}`}
                />
              </Col>
              <Col md={2}>
                <div className="small text-muted">{tr("Released")}</div>
                <div className="fs-5 fw-bold">{qtyValid ? fmtQty(released) : "-"}</div>
              </Col>
              <Col md={7}>
                <Form.Check
                  type="radio"
                  id="split-mode-now"
                  name="split-mode"
                  label={tr("Create Part 2 now")}
                  checked={mode === "NOW"}
                  disabled={!canEdit || busy || !canPart2Now}
                  onChange={() => setMode("NOW")}
                />
                <Form.Check
                  type="radio"
                  id="split-mode-later"
                  name="split-mode"
                  label={tr("Part 2 later from CardMaster")}
                  checked={mode === "LATER"}
                  disabled={!canEdit || busy}
                  onChange={() => setMode("LATER")}
                />
                {mode === "NOW" && doneSteps.length > 0 && (
                  <Form.Check
                    type="checkbox"
                    id="split-carry"
                    className="mt-1"
                    label={`${tr("Part 2 has also finished")}: ${doneSteps.map((s) => translateMachineName(s.MachineName || "")).join(", ")} (0 ${tr("min")})`}
                    checked={carry}
                    disabled={!canEdit || busy}
                    onChange={(e) => setCarry(e.target.checked)}
                  />
                )}
              </Col>
            </Row>

            {qtyValid && (
              <div className="mt-3 p-2 rounded border bg-light small">
                <b>{tr("Result")}:</b>{" "}
                <Badge bg="primary" className="me-1">{card.Part1NewNo}</Badge> {tr("Qty")} {fmtQty(qtyNum)}
                <span className="mx-2">|</span>
                {mode === "NOW" ? (
                  <>
                    <Badge bg="info" className="me-1">{card.Part2NewNo}</Badge> {tr("Qty")} {fmtQty(released)}
                  </>
                ) : (
                  <span>{fmtQty(released)} {tr("qty later from CardMaster")}</span>
                )}
                <div className="text-warning mt-1">
                  <FaExclamationTriangle className="me-1" />
                  {tr("Reprint Part 1 — the old paper shows the old qty.")} ({tr("The QR on the old paper still opens Part 1.")})
                </div>
              </div>
            )}

            {blockers.length > 0 && (
              <Alert variant="danger" className="mt-3 mb-0 py-2 small">
                {blockers.map((b, i) => (
                  <div key={`${b.Code}-${i}`}>• {tr(b.Message)}</div>
                ))}
              </Alert>
            )}
            {error && <Alert variant="danger" className="mt-3 mb-0 py-2 small">{error}</Alert>}

            <div className="d-flex justify-content-end mt-3">
              <Button variant="danger" disabled={!canBreak} onClick={handleBreak}>
                {busy ? <Spinner animation="border" size="sm" className="me-2" /> : <FaCut className="me-2" />}
                {tr("Break job card")}
              </Button>
            </div>
          </Card.Body>
        </Card>
      )}

      {/* History */}
      <Card className="shadow-sm">
        <Card.Header className="fw-bold py-2">{tr("Break history of this item component")}</Card.Header>
        <Card.Body className="p-0">
          {history.length === 0 ? (
            <div className="text-center text-muted small py-3">{tr("No breaks yet.")}</div>
          ) : (
            <div className="table-responsive">
              <Table size="sm" hover className="mb-0 align-middle small">
                <thead>
                  <tr>
                    <th>{tr("Date")}</th>
                    <th>{tr("Job Card")}</th>
                    <th className="text-end">{tr("Old Qty")}</th>
                    <th>{tr("Part 1")}</th>
                    <th>{tr("Part 2")}</th>
                    <th>{tr("By")}</th>
                    <th className="text-center">{tr("Action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.SplitLogId} style={{ opacity: toNum(h.IsUndone) ? 0.55 : 1 }}>
                      <td>{fmtDate(h.DateOfCreation)}</td>
                      <td className="fw-semibold">{h.OldJobCardNo}</td>
                      <td className="text-end">{fmtQty(h.OldOrderQty)}</td>
                      <td>{h.NewJobCardNo} · {fmtQty(h.NewOrderQty)}</td>
                      <td>
                        {h.NewPartJobCardNo
                          ? `${h.NewPartJobCardNo} · ${fmtQty(h.ReleasedQty)}`
                          : `${fmtQty(h.ReleasedQty)} ${tr("later")}`}
                      </td>
                      <td>{h.SplitBy || "-"}</td>
                      <td className="text-center">
                        {toNum(h.IsUndone) ? (
                          <Badge bg="secondary">{tr("Undone")}</Badge>
                        ) : canEdit ? (
                          <Button
                            size="sm"
                            variant="outline-danger"
                            disabled={!!undoingId || busy}
                            onClick={() => handleUndo(h)}
                            style={{ padding: "1px 8px", fontSize: "0.72rem" }}
                          >
                            {undoingId === h.SplitLogId ? <Spinner animation="border" size="sm" /> : (<><FaUndo className="me-1" />{tr("Undo")}</>)}
                          </Button>
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </Card.Body>
      </Card>
    </div>
  );
};

export default JobCardSplitPanel;
