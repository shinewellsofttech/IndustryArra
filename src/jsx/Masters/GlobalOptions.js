import React, { useState, useEffect, useCallback } from "react";
import { Row, Col, Button, Card, Form, Spinner, Alert, Badge } from "react-bootstrap";
import { useDispatch } from "react-redux";
import { API_WEB_URLS } from "../../constants/constAPI";
import { Fn_FillListData, Fn_AddEditData } from "../../store/Functions";
import { FaExclamationTriangle, FaRedo, FaCheckCircle, FaExclamationCircle, FaSave } from "react-icons/fa";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";

const GlobalOptions = () => {
  useTranslation();
  const [options, setOptions] = useState([]);
  const [machines, setMachines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [machineLoading, setMachineLoading] = useState(true);
  const [machineError, setMachineError] = useState(null);
  
  // Form states
  const [thresholdValue, setThresholdValue] = useState("");
  const [excludedIds, setExcludedIds] = useState("");
  const [enforcePrevDeptQty, setEnforcePrevDeptQty] = useState(true);
  const [autoFinishPreceding, setAutoFinishPreceding] = useState(false);
  const [allowUnrestrictedEdits, setAllowUnrestrictedEdits] = useState(true);
  
  const [actionLoading, setActionLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState(null);

  // Retrieve user session data
  const userData = JSON.parse(localStorage.getItem("authUser")) || {};
  const userId = userData.id || userData.UserId || 0;
  // JWT sent via Authorization header by ApiHelper - use literal 'token' in path

  const dispatch = useDispatch();

  // Fetch global options
  const fetchOptions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Fn_FillListData(
        dispatch,
        setOptions,
        "gridData",
        `MachineDelayDashboard/GlobalOptions/${userId}/token`
      );
    } catch (err) {
      console.error("Global options fetch error:", err);
      setError(err.message || "An error occurred.");
    } finally {
      setLoading(false);
    }
  }, [dispatch, userId]);

  const fetchMachines = useCallback(async () => {
    setMachineLoading(true);
    setMachineError(null);
    try {
      await Fn_FillListData(
        dispatch,
        setMachines,
        "gridData",
        `${API_WEB_URLS.MASTER}/0/token/MachineMaster/Id/0`
      );
    } catch (err) {
      console.error("Error fetching machines in GlobalOptions:", err);
      setMachineError(err.message || "Failed to load machines.");
    } finally {
      setMachineLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    fetchMachines();
    fetchOptions();
  }, [fetchMachines, fetchOptions]);

  // Initialize form values from database options
  useEffect(() => {
    if (options && options.length > 0) {
      const opt = options.find((o) => o.OptionKey === "MachineDelayThresholdHours") || options[0];
      if (opt) {
        setThresholdValue(opt.OptionValue || "");
        setExcludedIds(opt.ExcludedMachineIds || "");
      }
      const handoverOpt = options.find((o) => o.OptionKey === "EnforcePrevDeptHandoverQty");
      if (handoverOpt) {
        const raw = String(handoverOpt.OptionValue ?? "1").trim().toLowerCase();
        setEnforcePrevDeptQty(!["0", "false", "off", "no"].includes(raw));
      }
      const autoFinishOpt = options.find((o) => o.OptionKey === "AutoFinishPrecedingDepartments");
      if (autoFinishOpt) {
        const raw = String(autoFinishOpt.OptionValue ?? "0").trim().toLowerCase();
        setAutoFinishPreceding(["1", "true", "on", "yes"].includes(raw));
      }
      const unresOpt = options.find((o) => o.OptionKey === "AllowUnrestrictedReportingEdits");
      if (unresOpt) {
        const raw = String(unresOpt.OptionValue ?? "1").trim().toLowerCase();
        setAllowUnrestrictedEdits(["1", "true", "on", "yes"].includes(raw));
      }
    }
  }, [options]);

  const handleMachineToggle = (machineId, isChecked) => {
    const currentIds = excludedIds ? excludedIds.split(",").map((x) => x.trim()).filter(Boolean) : [];
    let updatedIds = [];
    if (isChecked) {
      if (!currentIds.includes(String(machineId))) {
        updatedIds = [...currentIds, String(machineId)];
      } else {
        updatedIds = currentIds;
      }
    } else {
      updatedIds = currentIds.filter((id) => id !== String(machineId));
    }
    setExcludedIds(updatedIds.join(","));
  };

  const saveSingleOption = async (optionKey, optionValue, extraExcludedIds = null) => {
    const formData = new FormData();
    formData.append("OptionKey", optionKey);
    formData.append("OptionValue", optionValue);
    if (extraExcludedIds !== null) {
      formData.append("ExcludedMachineIds", extraExcludedIds);
    }

    const postData = {
      arguList: {
        id: 0,
        formData: formData
      }
    };

    await Fn_AddEditData(
      dispatch,
      () => {},
      postData,
      `MachineDelayDashboard/GlobalOptions/Save/${userId}/token`,
      true
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (String(thresholdValue).trim() === "") {
      alert(tr("Threshold value cannot be empty."));
      return;
    }
    setActionLoading(true);
    setSuccessMessage(null);
    try {
      await saveSingleOption("MachineDelayThresholdHours", thresholdValue, excludedIds);
      await saveSingleOption("EnforcePrevDeptHandoverQty", enforcePrevDeptQty ? "1" : "0");
      await saveSingleOption("AutoFinishPrecedingDepartments", autoFinishPreceding ? "1" : "0");
      await saveSingleOption("AllowUnrestrictedReportingEdits", allowUnrestrictedEdits ? "1" : "0");
      setSuccessMessage(tr("Global options updated successfully!"));
      fetchOptions();
    } catch (err) {
      console.error("Save option error:", err);
      alert(err || "Error saving options.");
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ height: "300px" }}>
        <Spinner animation="border" variant="primary" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="mt-4 border-danger">
        <Card.Body className="text-center">
          <FaExclamationTriangle className="text-danger fs-3 mb-3" />
          <h4 className="text-danger">{tr("Error Loading Global Options")}</h4>
          <p>{error}</p>
          <Button variant="outline-danger" onClick={fetchOptions}>{tr("\n            Retry\n          ")}</Button>
        </Card.Body>
      </Card>
    );
  }

  return (
    <div className="container-fluid py-4" style={{ fontFamily: "Poppins, sans-serif" }}>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h2 className="font-w600 mb-1 text-primary">{tr("Global Configuration Options")}</h2>
          <p className="text-muted mb-0">{tr("Manage system-wide configuration variables and machine exclusions")}</p>
        </div>
        <Button variant="outline-primary" className="btn-sm" onClick={fetchOptions}>
          <FaRedo className="me-1" />{tr(" Refresh\n        ")}</Button>
      </div>

      {successMessage && (
        <Alert variant="success" onClose={() => setSuccessMessage(null)} dismissible>
          <FaCheckCircle className="me-2" />
          {successMessage}
        </Alert>
      )}

      <Card className="shadow-sm border-0">
        <Card.Header className="bg-white border-bottom py-3">
          <h5 className="mb-0 text-dark fw-bold">{tr("System Variables Configuration Form")}</h5>
        </Card.Header>
        <Card.Body className="p-4">
          <Form onSubmit={handleSave}>
            <Row className="mb-4">
              <Col md="6">
                <Form.Group className="mb-3">
                  <Form.Label className="fw-bold text-dark fs-14">{tr("\n                    Machine Delay Highlight Threshold (Hours)\n                  ")}</Form.Label>
                  <Form.Control
                    type="number"
                    value={thresholdValue}
                    onChange={(e) => setThresholdValue(e.target.value)}
                    placeholder="e.g. 4"
                    className="form-control-lg text-primary fw-bold"
                  />
                  <Form.Text className="text-muted">{tr("\n                    Specify the threshold in hours. Transitions between machines taking longer than this value will be flagged as delays in the dashboard.\n                  ")}</Form.Text>
                </Form.Group>
              </Col>
              <Col md="6">
                <Form.Group className="mb-3">
                  <Form.Label className="fw-bold text-dark fs-14 d-flex align-items-center gap-2">
                    <span>{tr("Enforce Previous Department Qty Handover")}</span>
                    <Badge bg={enforcePrevDeptQty ? "success" : "warning"} text={enforcePrevDeptQty ? undefined : "dark"}>
                      {enforcePrevDeptQty ? tr("ON (Strict)") : tr("OFF (Bypassed)")}
                    </Badge>
                  </Form.Label>
                  <div className="border rounded p-3 bg-light d-flex align-items-center justify-content-between">
                    <div>
                      <div className="fw-semibold text-dark" style={{ fontSize: "13px" }}>
                        {enforcePrevDeptQty
                          ? tr("Require previous department to end qty first")
                          : tr("Allow starting qty without waiting for previous department")}
                      </div>
                      <Form.Text className="text-muted d-block mt-1">
                        {tr("Turn OFF temporarily when backlog/parallel reporting entries need to be entered out of sequence. Order Qty and Running WIP End limits remain active.")}
                      </Form.Text>
                    </div>
                    <Form.Check
                      type="switch"
                      id="enforce-prev-dept-handover-switch"
                      checked={enforcePrevDeptQty}
                      onChange={(e) => setEnforcePrevDeptQty(e.target.checked)}
                      className="ms-3 fs-4"
                      aria-label={tr("Enforce Previous Department Qty Handover")}
                    />
                  </div>
                </Form.Group>
              </Col>
            </Row>

            <Row className="mb-4">
              <Col md="12">
                <Form.Group className="mb-2">
                  <Form.Label className="fw-bold text-dark fs-14 d-flex align-items-center gap-2">
                    <span>{tr("Auto-Finish Preceding Departments")}</span>
                    <Badge bg={autoFinishPreceding ? "info" : "secondary"}>
                      {autoFinishPreceding ? tr("ON (Auto-Cascade)") : tr("OFF (Manual)")}
                    </Badge>
                  </Form.Label>
                  <div className="border rounded p-3 bg-light d-flex align-items-center justify-content-between">
                    <div>
                      <div className="fw-semibold text-dark" style={{ fontSize: "13px" }}>
                        {autoFinishPreceding
                          ? tr("Finishing work in a downstream stage automatically finishes all earlier stages before it")
                          : tr("Each department must be completed individually")}
                      </div>
                      <Form.Text className="text-muted d-block mt-1">
                        {tr("When ON, ending qty in any parent department (up to Dispatch) automatically closes preceding child departments, Wood Issue, Machining, and Closing Report Assembly Receiving. Previous department handover blocking is also bypassed while ON.")}
                      </Form.Text>
                    </div>
                    <Form.Check
                      type="switch"
                      id="auto-finish-preceding-depts-switch"
                      checked={autoFinishPreceding}
                      onChange={(e) => setAutoFinishPreceding(e.target.checked)}
                      className="ms-3 fs-4"
                      aria-label={tr("Auto-Finish Preceding Departments")}
                    />
                  </div>
                </Form.Group>
              </Col>
            </Row>

            <Row className="mb-4">
              <Col md="12">
                <Form.Group>
                  <Form.Label className="fw-bold text-dark fs-14 d-block mb-1">{tr("\n                    Exclude Machines from Multiple Job Cards Check\n                  ")}</Form.Label>
                  <Form.Text className="text-muted d-block mb-3">{tr("\n                    Select which machines are allowed to run multiple job cards simultaneously. Programmatic validation will be bypassed for the selected machines.\n                  ")}</Form.Text>
                  <div 
                    className="border rounded p-3 bg-light shadow-inner" 
                    style={{ 
                      maxHeight: "300px", 
                      overflowY: "auto",
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                      gap: "12px"
                    }}
                  >
                    {machineLoading ? (
                      <div className="text-center py-4 col-span-full">
                        <Spinner animation="border" size="sm" className="me-2" />
                        <span>{tr("Loading machines list...")}</span>
                      </div>
                    ) : machineError ? (
                      <div className="text-center py-4 col-span-full text-danger">
                        <FaExclamationCircle className="me-2" />
                        <span>{machineError}</span>
                        <Button variant="link" size="sm" className="ms-2 p-0 text-danger text-decoration-underline" onClick={fetchMachines}>{tr("\n                          Retry\n                        ")}</Button>
                      </div>
                    ) : machines && machines.length > 0 ? (
                      machines.map((m) => {
                        const currentIds = excludedIds ? excludedIds.split(",").map((x) => x.trim()) : [];
                        const isChecked = currentIds.includes(String(m.Id || m.ID));
                        return (
                          <div 
                            key={m.Id || m.ID} 
                            className="p-2 border rounded bg-white shadow-xs d-flex align-items-center hover-shadow-sm transition-all"
                            style={{ borderLeft: isChecked ? "4px solid #3b82f6" : "1px solid #e2e8f0" }}
                          >
                            <Form.Check 
                              type="checkbox"
                              id={`mach-chk-${m.Id || m.ID}`}
                              label={`${m.Name} (${m.MachineNo || 'N/A'})`}
                              checked={isChecked}
                              onChange={(e) => handleMachineToggle(m.Id || m.ID, e.target.checked)}
                              className="mb-0 fw-500 cursor-pointer"
                              style={{ width: "100%" }}
                            />
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-center py-4 col-span-full text-muted">{tr("\n                        No machines found.\n                      ")}</div>
                    )}
                  </div>
                </Form.Group>
              </Col>
            </Row>

            <Row className="mb-4">
              <Col md="12">
                <Form.Group className="mb-2">
                  <Form.Label className="fw-bold text-dark fs-14 d-flex align-items-center gap-2">
                    <span>{tr("Unrestricted Reporting Edits (Free Qty & Dates Override)")}</span>
                    <Badge bg={allowUnrestrictedEdits ? "success" : "secondary"}>
                      {allowUnrestrictedEdits ? tr("ON (Edit Anything)") : tr("OFF (Strict Validation)")}
                    </Badge>
                  </Form.Label>
                  <div className="border rounded p-3 bg-light d-flex align-items-center justify-content-between">
                    <div>
                      <div className="fw-semibold text-dark" style={{ fontSize: "13px" }}>
                        {allowUnrestrictedEdits
                          ? tr("Authorized editors can modify any quantity or dates in Reporting without blocks")
                          : tr("Edits validate Order Qty, upstream completed qty, and downstream limits unless overridden")}
                      </div>
                      <Form.Text className="text-muted d-block mt-1">
                        {tr("Allows updating any reported qty (even above Order Qty), Start Date, End Date, or reopening completed entries cleanly.")}
                      </Form.Text>
                    </div>
                    <Form.Check
                      type="switch"
                      id="allow-unrestricted-reporting-edits-switch"
                      checked={allowUnrestrictedEdits}
                      onChange={(e) => setAllowUnrestrictedEdits(e.target.checked)}
                      className="ms-3 fs-4"
                      aria-label={tr("Unrestricted Reporting Edits")}
                    />
                  </div>
                </Form.Group>
              </Col>
            </Row>

            <div className="border-top pt-4 d-flex justify-content-end">
              <Button 
                type="submit" 
                variant="primary" 
                className="px-4 py-2 fw-semibold"
                disabled={actionLoading}
              >
                {actionLoading ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />{tr("\n                    Saving Options...\n                  ")}</>
                ) : (
                  <>
                    <FaSave className="me-2" />{tr(" Update Global Options\n                  ")}</>
                )}
              </Button>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </div>
  );
};

export default GlobalOptions;
