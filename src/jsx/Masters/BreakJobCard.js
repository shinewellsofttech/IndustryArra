/*
 * BREAK JOB CARD page (route /BreakJobCard)
 * Type or scan a job card number -> Search -> break it into parts (JobCardSplitPanel).
 * Permission: module path "BreakJobCard" (View to open, Edit to break / undo).
 */
import React, { useEffect, useRef, useState } from "react";
import { Card, Form, Button, Spinner, Table, Badge, Alert, InputGroup } from "react-bootstrap";
import axios from "axios";
import { FaSearch, FaCut, FaTimes } from "react-icons/fa";
import { useTranslation } from "react-i18next";
import { API_WEB_URLS } from "../../constants/constAPI";
import { getAuthToken } from "../../services/jwtHelper";
import usePagePermissions from "../../helpers/usePagePermissions";
import { tr } from "../../i18n/phraseTranslator";
import { parseBarcodeValue } from "./BarcodeHelper";
import JobCardSplitPanel from "./JobCardSplitPanel";

const getUserId = () => {
  try {
    const u = JSON.parse(localStorage.getItem("authUser") || "{}");
    return u?.id || u?.Id || u?.ID || 0;
  } catch {
    return 0;
  }
};

// A scanned job card QR looks like "cml-item-component-category-machine-jobCardId" (or with "|").
// A typed job card number (e.g. B749/W3-P1) never has 4+ numeric segments.
const toSearchValue = (raw) => {
  const v = String(raw || "").trim();
  const segs = v.split(/[-|]/);
  if (segs.length >= 4 && segs.slice(0, 4).every((s) => /^\d*$/.test(s.trim()))) {
    const p = parseBarcodeValue(v);
    if (p?.F_JobCardMaster) return `id:${p.F_JobCardMaster}`;
    if (p?.JobCardNo) return p.JobCardNo;
  }
  return v;
};

const BreakJobCard = () => {
  useTranslation();
  const { canView, canEdit } = usePagePermissions("BreakJobCard");
  const inputRef = useRef(null);

  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const doSearch = async () => {
    const q = toSearchValue(search);
    if (!q) {
      setError(tr("Enter a job card number."));
      return;
    }
    setSearching(true);
    setError("");
    setMatches([]);
    setSelectedId(null);
    try {
      const token = getAuthToken();
      const res = await axios.get(`${API_WEB_URLS.BASE}JobCardSplit/${getUserId()}/token/Find`, {
        params: { q },
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const rows = res?.data?.data || [];
      if (rows.length === 0) {
        setError(`${tr("Job card not found")}: ${search.trim()}`);
      } else if (rows.length === 1) {
        setSelectedId(rows[0].JobCardId);
      } else {
        // exact match wins, otherwise let the user pick
        const exact = rows.filter((r) => String(r.JobCardNo).toLowerCase() === search.trim().toLowerCase());
        if (exact.length === 1) setSelectedId(exact[0].JobCardId);
        else setMatches(rows);
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || tr("Search failed."));
    } finally {
      setSearching(false);
    }
  };

  const reset = () => {
    setSearch("");
    setMatches([]);
    setSelectedId(null);
    setError("");
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  if (!canView) {
    return (
      <div className="p-4 text-center">
        <Card className="p-4 border-danger">
          <h5 className="text-danger mb-1">{tr("Access Denied")}</h5>
          <p className="text-muted mb-0">{tr("You do not have permission to view this page.")}</p>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ padding: "8px 4px" }}>
      <h4 className="mb-1 fw-bold d-flex align-items-center gap-2" style={{ fontFamily: "Poppins" }}>
        <FaCut className="text-danger" />
        {tr("Break Job Card")}
      </h4>
      <div className="small text-muted mb-3">
        {tr("Make an existing job card Part 1 with a smaller qty. The rest becomes Part 2 now, or later from CardMaster.")}
      </div>

      <Card className="mb-3 shadow-sm">
        <Card.Body className="py-3">
          <Form
            onSubmit={(e) => {
              e.preventDefault();
              doSearch();
            }}
          >
            <Form.Label className="small fw-semibold mb-1">{tr("Job Card No")}</Form.Label>
            <div className="d-flex gap-2" style={{ maxWidth: 560 }}>
              <InputGroup>
                <InputGroup.Text>
                  <FaSearch />
                </InputGroup.Text>
                <Form.Control
                  ref={inputRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr("e.g. B749/W3 (or scan the QR)")}
                  disabled={searching}
                />
                {search && (
                  <Button variant="outline-secondary" onClick={reset} title={tr("Clear")}>
                    <FaTimes />
                  </Button>
                )}
              </InputGroup>
              <Button type="submit" variant="primary" disabled={searching || !search.trim()} style={{ minWidth: 110 }}>
                {searching ? <Spinner animation="border" size="sm" /> : tr("Search")}
              </Button>
            </div>
          </Form>
          {error && <Alert variant="danger" className="mt-3 mb-0 py-2 small">{error}</Alert>}
        </Card.Body>
      </Card>

      {matches.length > 1 && !selectedId && (
        <Card className="mb-3 shadow-sm">
          <Card.Header className="fw-bold py-2">
            {tr("More than one job card found — pick one")} ({matches.length})
          </Card.Header>
          <Card.Body className="p-0">
            <Table hover size="sm" className="mb-0 align-middle small">
              <thead>
                <tr>
                  <th>{tr("Job Card No")}</th>
                  <th>{tr("Shipment")}</th>
                  <th>{tr("Item")}</th>
                  <th>{tr("Component")}</th>
                  <th className="text-end">{tr("Qty")}</th>
                </tr>
              </thead>
              <tbody>
                {matches.map((m) => (
                  <tr key={m.JobCardId} style={{ cursor: "pointer" }} onClick={() => setSelectedId(m.JobCardId)}>
                    <td className="fw-bold text-primary">
                      {m.JobCardNo}
                      {Number(m.IsPartial) ? <Badge bg="info" className="ms-1">P{m.PartNo}</Badge> : null}
                    </td>
                    <td>{m.ContainerNumber}</td>
                    <td>{m.ItemCode} — {m.ItemName}</td>
                    <td>{m.ComponentName}</td>
                    <td className="text-end">{Number(m.OrderQty)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card.Body>
        </Card>
      )}

      {selectedId && <JobCardSplitPanel key={selectedId} jobCardId={selectedId} canEdit={canEdit} onBreakAnother={reset} />}
    </div>
  );
};

export default BreakJobCard;
