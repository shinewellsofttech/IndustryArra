import React, { useEffect, useState, useMemo, useCallback } from "react";
import { Row, Col, Card, Table, Button, Badge, Modal, Form, Spinner, Alert } from "react-bootstrap";
import axios from "axios";
import { API_WEB_URLS } from "../../constants/constAPI";
import PageTitle from "../layouts/PageTitle";
import usePagePermissions from "../../helpers/usePagePermissions";
import { 
  FaSitemap, FaPlus, FaPlusCircle, FaEdit, FaTrash, 
  FaSync, FaArrowUp, FaArrowDown, FaCogs, FaBoxes, 
  FaFolderOpen, FaCheckCircle, FaExclamationTriangle 
} from "react-icons/fa";
import { tr } from "../../i18n/phraseTranslator";
import { useTranslation } from "react-i18next";

const STAGE_KEY_OPTIONS = [
  { value: "", label: "-- Not Mapped --" },
  { value: "WoodIssue", label: "WoodIssue (Wood Issue)" },
  { value: "PreCutting", label: "PreCutting (Pre Cutting)" },
  { value: "Machining", label: "Machining (Machining)" },
  { value: "ComponentStore", label: "ComponentStore (Component Store)" },
  { value: "Assembly", label: "Assembly (Assembly)" },
  { value: "Metal", label: "Metal (Metal - Parallel)" },
  { value: "Upholstery", label: "Upholstery (Upholstery - Parallel)" },
  { value: "Sanding", label: "Sanding (Sanding)" },
  { value: "Polish", label: "Polish (Polish)" },
  { value: "Fitting", label: "Fitting (Fitting - Convergence)" },
  { value: "Qc", label: "Qc (QC)" },
  { value: "FinalQc", label: "FinalQc (Final QC)" },
  { value: "Packing", label: "Packing (Packing)" },
  { value: "Dispatch", label: "Dispatch (Dispatch)" },
];

export const PageList_DepartmentMaster = () => {
  useTranslation(); // subscribe: re-render on EN/HI toggle
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Modal State for Add / Edit
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState("add"); // "add" | "edit"
  const [formData, setFormData] = useState({
    id: 0,
    name: "",
    code: "",
    sequence: 0,
    planningStageKey: "",
    trackingModeId: 1,
    isMachineTracking: false,
    isParallel: false,
    requiresConvergence: false,
    isReportable: true,
    colorCode: "#2563eb",
    description: "",
    isActive: true,
  });

  const { canAdd, canEdit } = usePagePermissions("DepartmentMaster");

  const authUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("authUser")) || {};
    } catch {
      return {};
    }
  }, []);

  const userId = authUser.id || authUser.Id || authUser.UserId || 1;
  const token = authUser.jwtToken || authUser.token || authUser.UserToken || authUser.UserTokenNew || localStorage.getItem("jwtToken") || localStorage.getItem("token") || "";
  const userToken = "token";

  const getAxiosConfig = useCallback(() => {
    const config = {};
    if (token) {
      config.headers = {
        Authorization: `Bearer ${token}`,
      };
    }
    return config;
  }, [token]);

  const fetchDepartments = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.DEPARTMENT_MASTER}/${userId}/${userToken}`;
      try {
        const res = await axios.get(url, getAxiosConfig());
        if (res.data && res.data.data && res.data.data.dataList) {
          setDepartments(res.data.data.dataList);
          return;
        } else {
          setDepartments([]);
        }
      } catch (primaryErr) {
        console.warn("Primary DepartmentMaster endpoint failed, attempting fallback:", primaryErr);
        if (primaryErr.response?.status === 401) {
          const fallbackUrl = `${API_WEB_URLS.BASE}${API_WEB_URLS.MASTER}/0/token/DepartmentMaster/Id/0`;
          const fallbackRes = await axios.get(fallbackUrl, getAxiosConfig());
          const list = fallbackRes.data?.data?.dataList || fallbackRes.data?.data || fallbackRes.data?.DataList || [];
          if (Array.isArray(list) && list.length > 0) {
            setDepartments(list.map((d, i) => ({
              Id: d.Id,
              Name: d.Name,
              Code: d.Code || d.Name?.substring(0, 4).toUpperCase() || "",
              Sequence: d.Sequence || (i + 1),
              IsMachineTracking: !!d.IsMachineTracking || d.Id === 1,
              ColorCode: d.ColorCode || "#2563eb",
              Description: d.Description || "",
              IsActive: d.IsActive !== false && d.IsActive !== 0,
            })));
            return;
          }
          throw primaryErr;
        } else {
          throw primaryErr;
        }
      }
    } catch (err) {
      console.error("Error fetching departments:", err);
      if (err.response?.status === 401) {
        setErrorMsg("Session Expired ya Unauthorized (401): Please ek baar Logout karke wapas Login karein taaki fresh JWT token mil sake.");
      } else {
        setErrorMsg("Failed to load departments. " + (err.response?.data?.message || err.message));
      }
    } finally {
      setLoading(false);
    }
  }, [userId, userToken, getAxiosConfig]);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  const handleOpenAdd = () => {
    const nextSeq = departments.length > 0 ? Math.max(...departments.map((d) => Number(d.Sequence) || 0)) + 1 : 1;
    setFormData({
      id: 0,
      name: "",
      code: "",
      sequence: nextSeq,
      planningStageKey: "",
      trackingModeId: 1,
      isMachineTracking: false,
      isParallel: false,
      requiresConvergence: false,
      isReportable: true,
      colorCode: "#4f46e5",
      description: "",
      isActive: true,
    });
    setModalMode("add");
    setShowModal(true);
  };

  const handleOpenEdit = (dept) => {
    setFormData({
      id: dept.Id,
      name: dept.Name || "",
      code: dept.Code || "",
      sequence: dept.Sequence || 0,
      planningStageKey: dept.PlanningStageKey || "",
      trackingModeId: dept.TrackingModeId || (dept.IsMachineTracking ? 2 : dept.IsParallel ? 3 : 1),
      isMachineTracking: !!dept.IsMachineTracking,
      isParallel: !!dept.IsParallel,
      requiresConvergence: !!dept.RequiresConvergence,
      isReportable: dept.IsReportable !== false && dept.IsReportable !== 0,
      colorCode: dept.ColorCode || "#4f46e5",
      description: dept.Description || "",
      isActive: dept.IsActive !== false && dept.IsActive !== 0,
    });
    setModalMode("edit");
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setErrorMsg("Department name is required.");
      return;
    }
    setSaving(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const payload = {
        Id: formData.id,
        Name: formData.name.trim(),
        Code: formData.code.trim() || formData.name.trim().substring(0, 4).toUpperCase(),
        Sequence: Number(formData.sequence) || 0,
        PlanningStageKey: formData.planningStageKey || null,
        TrackingModeId: Number(formData.trackingModeId) || (formData.isMachineTracking ? 2 : formData.isParallel ? 3 : 1),
        IsMachineTracking: !!formData.isMachineTracking,
        IsParallel: !!formData.isParallel,
        RequiresConvergence: !!formData.requiresConvergence,
        IsReportable: !!formData.isReportable,
        ColorCode: formData.colorCode || "#4f46e5",
        Description: formData.description?.trim() || "",
        IsActive: !!formData.isActive,
      };

      if (modalMode === "add") {
        const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.DEPARTMENT_MASTER}/${userId}/${userToken}`;
        await axios.post(url, payload, getAxiosConfig());
        setSuccessMsg(`Department "${payload.Name}" added successfully.`);
      } else {
        const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.DEPARTMENT_MASTER}/${userId}/${userToken}/${formData.id}`;
        await axios.put(url, payload, getAxiosConfig());
        setSuccessMsg(`Department "${payload.Name}" updated successfully.`);
      }

      setShowModal(false);
      await fetchDepartments();
    } catch (err) {
      console.error("Error saving department:", err);
      setErrorMsg(err.response?.data?.message || err.message || "Failed to save department.");
    } finally {
      setSaving(false);
    }
  };

  // Reorder Handler: Move department up or down and persist to DB
  const handleMove = async (index, direction) => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= departments.length) return;

    const reordered = [...departments];
    const [movedItem] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, movedItem);

    // Reassign sequence numbers 1..N
    const updatedWithSequence = reordered.map((d, idx) => ({
      ...d,
      Sequence: idx + 1,
    }));

    setDepartments(updatedWithSequence);

    try {
      const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.DEPARTMENT_MASTER_REORDER}/${userId}/${userToken}`;
      const payload = {
        Orders: updatedWithSequence.map((d) => ({
          DepartmentId: d.Id,
          Sequence: d.Sequence,
        })),
      };
      await axios.post(url, payload, getAxiosConfig());
      setSuccessMsg("Department sequence updated successfully.");
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err) {
      console.error("Error reordering departments:", err);
      setErrorMsg("Failed to save new order. " + (err.response?.data?.message || err.message));
      fetchDepartments();
    }
  };

  const handleDelete = async (dept) => {
    if (!window.confirm(`Are you sure you want to delete or deactivate department "${dept.Name}"?`)) {
      return;
    }
    setSaving(true);
    setErrorMsg("");
    try {
      const url = `${API_WEB_URLS.BASE}${API_WEB_URLS.DEPARTMENT_MASTER}/${userId}/${userToken}/${dept.Id}`;
      const res = await axios.delete(url, getAxiosConfig());
      setSuccessMsg(res.data?.message || "Department processed.");
      await fetchDepartments();
    } catch (err) {
      console.error("Error deleting department:", err);
      setErrorMsg("Failed to delete department. " + (err.response?.data?.message || err.message));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container-fluid">
      <PageTitle activeMenu="Department Master" motherMenu="Masters" pageContent="Department Master" />

      {errorMsg && (
        <Alert variant="danger" dismissible onClose={() => setErrorMsg("")}>
          <FaExclamationTriangle className="me-2" />
          {errorMsg}
        </Alert>
      )}

      {successMsg && (
        <Alert variant="success" dismissible onClose={() => setSuccessMsg("")}>
          <FaCheckCircle className="me-2" />
          {successMsg}
        </Alert>
      )}

      <Card>
        <Card.Header className="d-flex justify-content-between align-items-center">
          <div>
            <Card.Title className="mb-0">
              <FaSitemap className="me-2 text-primary" />{tr("\n              Department Workflow & Ordering Master\n            ")}</Card.Title>
            <small className="text-muted">{tr("\n              Configure manufacturing departments, their sequence flow order, and tracking mode (Machine vs Batch).\n            ")}</small>
          </div>
          <div>
            {canAdd && (
              <Button variant="primary" size="sm" onClick={handleOpenAdd}>
                <FaPlus className="me-1" />{tr(" Add Department\n              ")}</Button>
            )}
            <Button variant="outline-secondary" size="sm" className="ms-2" onClick={fetchDepartments}>
              <FaSync />
            </Button>
          </div>
        </Card.Header>

        <Card.Body>
          {loading ? (
            <div className="text-center py-5">
              <Spinner animation="border" variant="primary" />
              <p className="mt-2 text-muted">{tr("Loading departments...")}</p>
            </div>
          ) : departments.length === 0 ? (
            <div className="text-center py-5">
              <FaFolderOpen className="fa-3x text-muted mb-3" />
              <h5>{tr("No Departments Found")}</h5>
              <p className="text-muted">{tr("Click \"Add Department\" to create your first department.")}</p>
            </div>
          ) : (
            <div className="table-responsive">
              <Table striped hover bordered className="align-middle">
                <thead className="table-dark">
                  <tr>
                    <th style={{ width: "120px", textAlign: "center" }}>{tr("Order / Move")}</th>
                    <th style={{ width: "60px", textAlign: "center" }}>{tr("Seq")}</th>
                    <th>{tr("Department Name")}</th>
                    <th style={{ width: "120px" }}>{tr("Code")}</th>
                    <th>{tr("Stage Key & Flags")}</th>
                    <th>{tr("Tracking Type")}</th>
                    <th style={{ width: "100px", textAlign: "center" }}>{tr("Status")}</th>
                    <th style={{ width: "150px", textAlign: "center" }}>{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {departments.map((dept, index) => {
                    const isFirst = index === 0;
                    const isLast = index === departments.length - 1;
                    const isActive = dept.IsActive !== false && dept.IsActive !== 0;

                    return (
                      <tr key={dept.Id} style={{ opacity: isActive ? 1 : 0.6 }}>
                        <td style={{ textAlign: "center" }}>
                          <Button
                            variant="outline-primary"
                            size="sm"
                            className="p-1 px-2 me-1"
                            disabled={isFirst || saving}
                            onClick={() => handleMove(index, "up")}
                            title={tr("Move Up")}
                          >
                            <FaArrowUp />
                          </Button>
                          <Button
                            variant="outline-primary"
                            size="sm"
                            className="p-1 px-2"
                            disabled={isLast || saving}
                            onClick={() => handleMove(index, "down")}
                            title={tr("Move Down")}
                          >
                            <FaArrowDown />
                          </Button>
                        </td>
                        <td style={{ textAlign: "center", fontWeight: "700" }}>
                          <span className="badge bg-light text-dark border">{dept.Sequence}</span>
                        </td>
                        <td>
                          <div className="d-flex align-items-center">
                            <span
                              style={{
                                display: "inline-block",
                                width: "14px",
                                height: "14px",
                                borderRadius: "4px",
                                backgroundColor: dept.ColorCode || "#4f46e5",
                                marginRight: "10px",
                              }}
                            ></span>
                            <span style={{ fontWeight: "600", fontSize: "15px" }}>{dept.Name}</span>
                          </div>
                          {dept.Description && (
                            <small className="text-muted d-block ms-4">{dept.Description}</small>
                          )}
                        </td>
                        <td>
                          <code>{dept.Code || "-"}</code>
                        </td>
                        <td>
                          {dept.PlanningStageKey ? (
                            <Badge bg="dark" className="me-1">{dept.PlanningStageKey}</Badge>
                          ) : (
                            <span className="text-muted small me-1">{tr("Unmapped")}</span>
                          )}
                          {!!dept.IsParallel && <Badge bg="primary" className="me-1">{tr("Parallel")}</Badge>}
                          {!!dept.RequiresConvergence && <Badge bg="warning" text="dark" className="me-1">{tr("Convergence")}</Badge>}
                          {(dept.IsReportable === false || dept.IsReportable === 0) && (
                            <Badge bg="secondary">{tr("Excluded")}</Badge>
                          )}
                        </td>
                        <td>
                          {dept.IsMachineTracking ? (
                            <Badge bg="info" className="px-2 py-1">
                              <FaCogs className="me-1" />{tr(" Machine Level (Components)\n                            ")}</Badge>
                          ) : (dept.IsParallel || dept.TrackingModeId === 3) ? (
                            <Badge bg="primary" className="px-2 py-1">
                              <FaBoxes className="me-1" />{tr(" Parallel Sub-Assembly\n                            ")}</Badge>
                          ) : (
                            <Badge bg="secondary" className="px-2 py-1">
                              <FaBoxes className="me-1" />{tr(" Batch Transfer (Container)\n                            ")}</Badge>
                          )}
                        </td>
                        <td style={{ textAlign: "center" }}>
                          {isActive ? (
                            <Badge bg="success">{tr("Active")}</Badge>
                          ) : (
                            <Badge bg="danger">{tr("Inactive")}</Badge>
                          )}
                        </td>
                        <td style={{ textAlign: "center" }}>
                          {canEdit && (
                            <Button
                              variant="outline-warning"
                              size="sm"
                              className="me-2"
                              onClick={() => handleOpenEdit(dept)}
                              title={tr("Edit Department")}
                            >
                              <FaEdit className="me-1" />{tr(" Edit\n                            ")}</Button>
                          )}
                          <Button
                            variant="outline-danger"
                            size="sm"
                            onClick={() => handleDelete(dept)}
                            title={tr("Delete / Deactivate")}
                          >
                            <FaTrash />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>
          )}
        </Card.Body>
      </Card>

      {/* Add / Edit Modal */}
      <Modal show={showModal} onHide={() => setShowModal(false)} centered>
        <Form onSubmit={handleSave}>
          <Modal.Header closeButton>
            <Modal.Title>
              {modalMode === "add" ? (
                <>
                  <FaPlusCircle className="me-2 text-primary" />{tr(" Add New Department\n                ")}</>
              ) : (
                <>
                  <FaEdit className="me-2 text-warning" />{tr(" Edit Department\n                ")}</>
              )}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3">
              <Form.Label>{tr("\n                Department Name ")}<span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder={tr("e.g. ASSEMBLY, SANDING, BUFFING")}
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </Form.Group>

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>{tr("Department Code")}</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder={tr("e.g. ASSY, BUFF")}
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    maxLength={10}
                  />
                  <Form.Text className="text-muted">{tr("Short identifier")}</Form.Text>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>{tr("Flow Sequence")}</Form.Label>
                  <Form.Control
                    type="number"
                    min={1}
                    value={formData.sequence}
                    onChange={(e) => setFormData({ ...formData, sequence: Number(e.target.value) })}
                    required
                  />
                  <Form.Text className="text-muted">{tr("Display order in reports")}</Form.Text>
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-3">
              <Form.Label>{tr("Tracking Type")}</Form.Label>
              <Form.Select
                value={formData.isMachineTracking ? "machine" : formData.isParallel ? "parallel" : "transfer"}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormData({
                    ...formData,
                    isMachineTracking: val === "machine",
                    isParallel: val === "parallel",
                    trackingModeId: val === "machine" ? 2 : val === "parallel" ? 3 : 1,
                  });
                }}
              >
                <option value="transfer">{tr("Batch / Container Transfer (Pre Cutting, Assembly, Sanding, Polish, Fitting, QC, Final QC, Pack)")}</option>
                <option value="machine">{tr("Machine Level / Components (Machining QR)")}</option>
                <option value="parallel">{tr("Parallel Sub-Assembly (Metal, Upholstery)")}</option>
              </Form.Select>
              <Form.Text className="text-muted">
                {formData.isMachineTracking
                  ? "Tracks individual parts across machine QR scanners."
                  : formData.isParallel
                  ? "Runs in parallel and converges at Fitting."
                  : "Tracks container quantity transitions between departments."}
              </Form.Text>
            </Form.Group>

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>{tr("Target Plan Stage Key")}</Form.Label>
                  <Form.Select
                    value={formData.planningStageKey}
                    onChange={(e) => setFormData({ ...formData, planningStageKey: e.target.value })}
                  >
                    {STAGE_KEY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>{tr("Intake Flags")}</Form.Label>
                  <div className="d-flex flex-column gap-1 mt-1">
                    <Form.Check
                      type="switch"
                      id="department-reportable-switch"
                      label={tr("Include in Floor Reporting")}
                      checked={formData.isReportable}
                      onChange={(e) => setFormData({ ...formData, isReportable: e.target.checked })}
                    />
                    <Form.Check
                      type="switch"
                      id="department-parallel-switch"
                      label={tr("Parallel Sub-Assembly")}
                      checked={formData.isParallel}
                      onChange={(e) => setFormData({ ...formData, isParallel: e.target.checked })}
                    />
                    <Form.Check
                      type="switch"
                      id="department-convergence-switch"
                      label={tr("Convergence Gate (Fitting)")}
                      checked={formData.requiresConvergence}
                      onChange={(e) => setFormData({ ...formData, requiresConvergence: e.target.checked })}
                    />
                  </div>
                </Form.Group>
              </Col>
            </Row>

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>{tr("Badge / Tag Color")}</Form.Label>
                  <div className="d-flex align-items-center">
                    <Form.Control
                      type="color"
                      value={formData.colorCode}
                      onChange={(e) => setFormData({ ...formData, colorCode: e.target.value })}
                      style={{ width: "50px", height: "38px", padding: "2px", cursor: "pointer" }}
                    />
                    <Form.Control
                      type="text"
                      className="ms-2"
                      value={formData.colorCode}
                      onChange={(e) => setFormData({ ...formData, colorCode: e.target.value })}
                      maxLength={10}
                    />
                  </div>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>{tr("Status")}</Form.Label>
                  <div className="mt-2">
                    <Form.Check
                      type="switch"
                      id="department-active-switch"
                      label={formData.isActive ? "Active" : "Inactive"}
                      checked={formData.isActive}
                      onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    />
                  </div>
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-3">
              <Form.Label>{tr("Description (Optional)")}</Form.Label>
              <Form.Control
                as="textarea"
                rows={2}
                placeholder={tr("Operational notes or workstation description")}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowModal(false)} disabled={saving}>{tr("\n              Cancel\n            ")}</Button>
            <Button variant="primary" type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Spinner animation="border" size="sm" className="me-1" />{tr(" Saving...\n                ")}</>
              ) : (
                "Save Department"
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default PageList_DepartmentMaster;
