import React from "react";
import { Modal, Button, Spinner } from "react-bootstrap";
import { FaUndo, FaExclamationTriangle } from "react-icons/fa";
import { useTranslation } from "react-i18next";
import { tr } from "../../../../i18n/phraseTranslator";

const ResetConfirmModal = ({ show, onHide, onConfirmReset, loading = false }) => {
  useTranslation();
  return (
    <Modal show={show} onHide={onHide} centered contentClassName="dynamic-modal-content">
      <Modal.Header closeButton className="dynamic-modal-header">
        <Modal.Title className="h6 fw-bold d-flex align-items-center text-danger">
          <FaUndo className="me-2" />{tr(" Reset Dashboard Layout\n        ")}</Modal.Title>
      </Modal.Header>
      <Modal.Body className="py-4">
        <div className="d-flex align-items-start gap-3">
          <div 
            className="p-3 rounded-circle text-danger d-flex align-items-center justify-content-center"
            style={{ width: "48px", height: "48px", background: "rgba(220, 53, 69, 0.15)" }}
          >
            <FaExclamationTriangle size={24} />
          </div>
          <div>
            <h6 className="fw-bold dynamic-title mb-1">{tr("Restore Default Layout?")}</h6>
            <p className="dynamic-muted small mb-0">{tr("\n              This will remove your custom widget arrangements, hidden widget states, and restore the recommended default template for your role.\n            ")}</p>
          </div>
        </div>
      </Modal.Body>
      <Modal.Footer className="dynamic-modal-footer">
        <Button variant="secondary" size="sm" onClick={onHide} disabled={loading}>{tr("\n          Cancel\n        ")}</Button>
        <Button variant="danger" size="sm" onClick={onConfirmReset} disabled={loading} className="px-3">
          {loading ? <Spinner size="sm" animation="border" /> : "Yes, Reset to Default"}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default ResetConfirmModal;
