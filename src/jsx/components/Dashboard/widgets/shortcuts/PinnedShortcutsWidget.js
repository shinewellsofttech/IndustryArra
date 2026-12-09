import React from "react";
import { useNavigate } from "react-router-dom";
import { 
  FaFileAlt, 
  FaQrcode, 
  FaBoxes, 
  FaCogs, 
  FaPlus, 
  FaExternalLinkAlt, 
  FaTimes,
  FaIndustry,
  FaChartBar,
  FaThLarge
} from "react-icons/fa";
import { useTranslation } from "react-i18next";
import { tr } from "../../../../../i18n/phraseTranslator";

// Map of icon names to React icon components
const ICON_MAP = {
  FaFileAlt: FaFileAlt,
  FaQrcode: FaQrcode,
  FaBoxes: FaBoxes,
  FaCogs: FaCogs,
  FaIndustry: FaIndustry,
  FaChartBar: FaChartBar,
  FaThLarge: FaThLarge
};

const PinnedShortcutsWidget = ({ shortcuts = [], onOpenShortcutModal, onRemoveShortcut, isEditMode = false }) => {
  useTranslation();
  const navigate = useNavigate();

  const handleNavigate = (route) => {
    if (!isEditMode && route) {
      navigate(`/${route}`);
    }
  };

  return (
    <div className="dynamic-card card shadow-sm h-100 mb-0">
      <div className="card-body py-2 px-3 d-flex flex-column justify-content-center">
        <div className="d-flex align-items-center justify-content-between mb-2 flex-shrink-0">
          <div className="d-flex align-items-center">
            <span 
              className="badge bg-primary-subtle text-primary me-2 p-1 rounded-circle d-flex align-items-center justify-content-center"
              style={{ width: "26px", height: "26px", background: "rgba(13, 110, 253, 0.1)" }}
            >
              ⭐
            </span>
            <h6 className="mb-0 fw-bold dynamic-title" style={{ letterSpacing: "0.2px", fontSize: "0.85rem" }}>{tr("\n              Quick Navigation Shortcuts\n            ")}</h6>
          </div>
          {onOpenShortcutModal && (
            <button 
              type="button" 
              className="btn btn-sm btn-outline-primary d-flex align-items-center gap-1 py-1 px-2"
              style={{ borderRadius: "16px", fontSize: "0.75rem", fontWeight: "600" }}
              onClick={onOpenShortcutModal}
            >
              <FaPlus size={9} />{tr(" Customize Shortcuts\n            ")}</button>
          )}
        </div>

        {shortcuts.length === 0 ? (
          <div className="text-center py-2 text-muted" style={{ fontSize: "0.82rem" }}>
            <span>{tr("No shortcuts pinned yet. Click ")}</span>
            <button 
              className="btn btn-link p-0 text-primary fw-semibold" 
              onClick={onOpenShortcutModal}
              style={{ fontSize: "0.82rem" }}
            >{tr("\n              Customize Shortcuts\n            ")}</button>
            <span>{tr(" to add quick links to your favorite forms and reports.")}</span>
          </div>
        ) : (
          <div className="row g-2 pt-1 flex-grow-1 align-items-center">
            {shortcuts.map((sc, idx) => {
              const IconComp = ICON_MAP[sc.icon] || FaThLarge;
              const bgGradient = sc.color || "#4e73df";

              return (
                <div key={sc.id || idx} className="col-6 col-sm-4 col-md-3 col-lg-2">
                  <div 
                    className="dynamic-shortcut-item p-2 position-relative d-flex flex-column align-items-center justify-content-center text-center h-100"
                    style={{
                      cursor: isEditMode ? "default" : "pointer",
                      minHeight: "74px"
                    }}
                    onClick={() => handleNavigate(sc.route)}
                  >
                    {isEditMode && onRemoveShortcut && (
                      <button 
                        type="button"
                        className="btn btn-sm btn-danger position-absolute top-0 end-0 m-1 p-0 rounded-circle d-flex align-items-center justify-content-center"
                        style={{ width: "18px", height: "18px", fontSize: "9px" }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveShortcut(sc.id || sc.route);
                        }}
                        title={tr("Remove shortcut")}
                      >
                        <FaTimes size={9} />
                      </button>
                    )}

                    <div 
                      className="rounded-3 p-1 mb-1 d-flex align-items-center justify-content-center text-white"
                      style={{ 
                        background: bgGradient, 
                        width: "34px", 
                        height: "34px",
                        boxShadow: `0 3px 8px ${bgGradient}35`
                      }}
                    >
                      <IconComp size={16} />
                    </div>
                    <span 
                      className="fw-bold dynamic-title text-truncate w-100" 
                      style={{ fontSize: "0.75rem" }}
                      title={sc.title}
                    >
                      {sc.title}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default React.memo(PinnedShortcutsWidget);
