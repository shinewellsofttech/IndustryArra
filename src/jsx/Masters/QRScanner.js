import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { parseBarcodeValue } from "./BarcodeHelper";
import { Fn_GetReport, Fn_AddEditData, Fn_FillListData } from "../../store/Functions";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { HubConnectionBuilder, HttpTransportType } from "@microsoft/signalr";
import { API_WEB_URLS } from "../../constants/constAPI";
import axios from "axios";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
  FaForward,
  FaPauseCircle,
  FaPlay,
  FaStop,
  FaPause,
  FaExclamationTriangle,
  FaTimes,
  FaInfoCircle,
  FaHistory,
  FaClipboardCheck,
  FaClock,
  FaTimesCircle,
  FaArrowRight,
  FaCheckCircle,
  FaQrcode,
  FaDesktop,
  FaMinusSquare,
  FaPlayCircle,
  FaStopCircle,
  FaCamera,
  FaUpload,
  FaVideo,
  FaUser,
  FaCloudUploadAlt,
  FaImage,
  FaPowerOff,
  FaSyncAlt
} from 'react-icons/fa';
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";
import { translateMachineName } from "../../i18n/dynamicTranslator";

// Play a physical scanner sound using the Web Audio API
const playBeepSound = () => {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(1200, audioCtx.currentTime);
    gainNode.gain.setValueAtTime(0.12, audioCtx.currentTime);

    oscillator.start();
    gainNode.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + 0.1);
    oscillator.stop(audioCtx.currentTime + 0.1);
  } catch (error) {
    console.warn("Audio Context beep error:", error);
  }
};

const getMachineStatusText = (m) => {
  if (!m) return "NOT STARTED";
  const isBypassed = !!(m.IsBypassed === 1 || m.IsBypassed === true || m.IsBypassed === "1" || (m.UserName && String(m.UserName).includes("BYPASS")));
  if (isBypassed) return "BYPASSED";
  const isPaused = !!(m.IsPaused === 1 || m.IsPaused === true || m.IsPaused === "1");
  if (isPaused) return "PAUSED";
  const hasStarted = !!m.StartTime;
  const hasEnded = !!m.EndTime;
  if (hasStarted && !hasEnded) return "IN PROGRESS";
  if (hasStarted && hasEnded) return "COMPLETED";
  return "NOT STARTED";
};

const formatDateTime = (dateTimeStr) => {
  if (!dateTimeStr) return "";
  try {
    const formattedStr = String(dateTimeStr).includes('T') ? dateTimeStr : String(dateTimeStr).replace(' ', 'T');
    const d = new Date(formattedStr);
    if (isNaN(d.getTime())) return dateTimeStr;
    
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const formattedHours = String(hours).padStart(2, '0');
    
    return `${day}/${month}/${year} ${formattedHours}:${minutes} ${ampm}`;
  } catch (e) {
    return dateTimeStr;
  }
};

// Helper to get formatted option label with real-time status and fallback process
const getMachineOptionLabel = (m, skipMachineIds = "") => {
  if (!m) return "";
  const isBypassed = !!(m.IsBypassed === 1 || m.IsBypassed === true || m.IsBypassed === "1" || (m.UserName && String(m.UserName).includes("BYPASS")));
  const isPaused = !!(m.IsPaused === 1 || m.IsPaused === true || m.IsPaused === "1");
  const hasStarted = m.StartTime && String(m.StartTime).trim() !== "";
  const hasEnded = m.EndTime && String(m.EndTime).trim() !== "";

  const shouldSkipValidation = (mach, skipListString) => {
    if (!mach || !skipListString) return false;
    const machId = mach.F_MachineMaster || mach.ID || mach.Id || mach.MachineId || mach.MachineMasterId;
    const list = skipListString.split(',').map(x => x.trim());
    return list.includes(String(machId));
  };

  const isEngagedElsewhere = m.EngagedJobCardNo && 
                             String(m.EngagedJobCardNo).trim() !== "" &&
                             !shouldSkipValidation(m, skipMachineIds);

  let statusLabel = "";
  if (isBypassed) {
    statusLabel = "⏩ BYPASSED";
  } else if (isPaused) {
    statusLabel = "⏸️ PAUSED (ON HOLD)";
  } else if (hasStarted && !hasEnded) {
    statusLabel = "🟡 IN PROGRESS";
  } else if (hasStarted && hasEnded) {
    statusLabel = "🟢 COMPLETED";
  } else if (isEngagedElsewhere) {
    statusLabel = `⚠️ BUSY (ON ${m.EngagedJobCardNo})`;
  } else {
    statusLabel = "🔴 NOT STARTED";
  }

  const machineName = m.MachineName || "Unnamed Machine";
  const machineNo = m.MachineNo || "N/A";
  const processStr = m.Process && String(m.Process).trim() !== "" ? m.Process : "General Operations";

  return `${statusLabel} | ${machineName} (${machineNo}) - ${processStr}`;
};

// Category <-> Machine Type Helpers (1 = Wood/Panel/Assembly, 4 = Metal)
const isMetalCategory = (catId, catText = "") => {
  const cid = Number(catId || 0);
  if (cid === 4 || cid === 16) return true;
  const txt = String(catText || "").trim().toUpperCase();
  return txt === "M" || txt === "SM" || txt === "METAL" || txt === "SUB METAL";
};

const getExpectedMachineTypeForCard = (jobCard, parsedIds = null) => {
  const catId = jobCard?.F_CategoryMaster || parsedIds?.F_CategoryMaster || 0;
  const catText = jobCard?.Category || "";
  return isMetalCategory(catId, catText) ? 4 : 1;
};

const getCardCategoryLabel = (jobCard, parsedIds = null) => {
  const cat = String(jobCard?.F_CategoryMaster || parsedIds?.F_CategoryMaster || "");
  if (cat === "4") return "Metal (M)";
  if (cat === "16") return "Sub Metal (SM)";
  if (cat === "5") return "MDF (MD)";
  if (cat === "15") return "Jointing (J)";
  if (cat === "2") return "Sub Assembly (SA)";
  if (cat === "3") return "Sub Sub-Assembly (SSA)";
  return jobCard?.Category || "Wood (W)";
};

const computeSwitchPreviewForMachine = (masterMach, cardMachineList = []) => {
  if (!masterMach) return null;
  const targetMasterId = String(masterMach.ID ?? masterMach.F_MachineMaster ?? "");
  if (!targetMasterId) return null;

  const targetName = translateMachineName(masterMach.Name || masterMach.MachineName || `Machine #${targetMasterId}`);
  const isRowBypassed = (m) =>
    !!(m?.IsBypassed === 1 || m?.IsBypassed === true || m?.IsBypassed === "1" || (m?.UserName && String(m.UserName).includes("BYPASS")));
  const isRowStarted = (m) => !!(m?.StartTime && String(m.StartTime).trim() !== "");

  // 1. Check if running currently on this machine
  const runningLine = (cardMachineList || []).find(
    (m) => String(m.F_MachineMaster) === targetMasterId && isRowStarted(m) && !m.EndTime && !isRowBypassed(m)
  );
  if (runningLine) {
    return {
      mode: "ALREADY_RUNNING",
      line: runningLine,
      label: `⚡ Running on ${targetName}`,
      shortBadge: "⚡ Running",
      color: "#15803d",
      bg: "#dcfce7",
      border: "#86efac",
    };
  }

  // 2. Check if mapped as an unstarted step on this Job Card
  const unstartedMatchIdx = (cardMachineList || []).findIndex(
    (m) => String(m.F_MachineMaster) === targetMasterId && !isRowStarted(m) && !isRowBypassed(m)
  );

  if (unstartedMatchIdx >= 0) {
    const targetLine = cardMachineList[unstartedMatchIdx];
    const precedingPending = cardMachineList
      .slice(0, unstartedMatchIdx)
      .filter((m) => !m.EndTime && !isRowBypassed(m));

    if (precedingPending.length === 0) {
      return {
        mode: "EXACT_NEXT",
        line: targetLine,
        label: `🟢 Exact Next (#${targetLine.Series || unstartedMatchIdx + 1} ${targetName})`,
        shortBadge: "🟢 Exact Next",
        color: "#15803d",
        bg: "#dcfce7",
        border: "#86efac",
      };
    }

    const missedCsv = precedingPending
      .map((m) => `#${m.Series || "?"} ${m.MachineName || "Machine"}`)
      .join(", ");
    return {
      mode: "SEQUENCE_SKIP",
      line: targetLine,
      missedCount: precedingPending.length,
      missedCsv,
      label: `🔴 Sequence Skip (Auto-Done ${precedingPending.length}: ${missedCsv})`,
      shortBadge: `🔴 Auto-Done ${precedingPending.length}`,
      color: "#b91c1c",
      bg: "#fee2e2",
      border: "#fca5a5",
    };
  }

  // 3. Not an unstarted planned step -> Alternate machine on next unstarted step
  const firstUnstarted = (cardMachineList || []).find((m) => !isRowStarted(m) && !isRowBypassed(m));
  if (firstUnstarted) {
    const plannedName = firstUnstarted.MachineName || "Planned Machine";
    return {
      mode: "ALTERNATE_MACHINE",
      line: firstUnstarted,
      plannedName,
      label: `🟠 Auto-Switch (Planned: ${plannedName} → ${targetName})`,
      shortBadge: "🟠 Auto-Switch",
      color: "#b45309",
      bg: "#fef3c7",
      border: "#fcd34d",
    };
  }

  // 4. All steps already done
  const completedLine = (cardMachineList || []).find(
    (m) => String(m.F_MachineMaster) === targetMasterId && !!m.EndTime
  );
  if (completedLine) {
    return {
      mode: "ALREADY_COMPLETED",
      line: completedLine,
      label: `🛑 Already completed on ${targetName}`,
      shortBadge: "🛑 Done",
      color: "#475569",
      bg: "#f1f5f9",
      border: "#cbd5e1",
    };
  }

  return {
    mode: "ALL_DONE",
    line: (cardMachineList || [])[0] || null,
    label: "✅ All planned machine operations already completed",
    shortBadge: "✅ All Done",
    color: "#475569",
    bg: "#f1f5f9",
    border: "#cbd5e1",
  };
};

const buildCardBindingForMasterMachine = (masterMach, cardMachineList = []) => {
  if (!masterMach) {
    return { selectedMachineId: "", machineData: null, switchPreview: null };
  }
  const preview = computeSwitchPreviewForMachine(masterMach, cardMachineList);
  const targetMasterId = String(masterMach.ID ?? masterMach.F_MachineMaster ?? "");
  const targetName = masterMach.Name || masterMach.MachineName || "Selected Machine";
  const targetNo = masterMach.MachineNo ?? masterMach.SerialNo ?? "";

  if (preview && preview.line && preview.mode !== "ALTERNATE_MACHINE") {
    const row = preview.line;
    return {
      selectedMachineId: String(row.ID),
      switchPreview: preview,
      machineData: {
        ...row,
        EngagedJobCardNo: row.EngagedJobCardNo || masterMach.EngagedJobCardNo || "",
        _targetMachineMasterId: Number(targetMasterId),
        _switchPreview: preview,
      },
    };
  }

  const baseLine = preview?.line || (cardMachineList || [])[0] || {};
  return {
    selectedMachineId: `ALT:${targetMasterId}`,
    switchPreview: preview,
    machineData: {
      ...baseLine,
      ID: `ALT:${targetMasterId}`,
      F_MachineMaster: Number(targetMasterId),
      MachineName: targetName,
      MachineNo: targetNo,
      PlannedMachineName: preview?.plannedName || baseLine.MachineName || "",
      EngagedJobCardNo: masterMach.EngagedJobCardNo || "",
      StartTime: null,
      EndTime: null,
      StartDate: null,
      EndDate: null,
      IsPaused: 0,
      IsBypassed: 0,
      _targetMachineMasterId: Number(targetMasterId),
      _isAlternateSelection: true,
      _switchPreview: preview,
    },
  };
};

// ─── Machine Control Panel Component ─────────────────────────────────────────
const MachineControlPanel = ({ 
  machine, 
  onStart, 
  onStop, 
  onPause = null,
  onResume = null,
  actionLoading, 
  isPrevStarted = true, 
  prevMachineName = "", 
  skipMachineIds = "",
  onOpenBypassModal = null,
  unstartedPrecedingCount = 0
}) => {
  useTranslation();
  if (!machine) return null;

  const isBypassed = !!(machine.IsBypassed === 1 || machine.IsBypassed === true || machine.IsBypassed === "1" || (machine.UserName && String(machine.UserName).includes("BYPASS")));
  const isPaused = !!(machine.IsPaused === 1 || machine.IsPaused === true || machine.IsPaused === "1");
  const hasStarted = !!machine.StartTime;
  const hasEnded = !!machine.EndTime;

  const shouldSkipValidation = (mach, skipListString) => {
    if (!mach || !skipListString) return false;
    const machId = mach.F_MachineMaster || mach.ID || mach.Id || mach.MachineId || mach.MachineMasterId;
    const list = skipListString.split(',').map(x => x.trim());
    return list.includes(String(machId));
  };

  const isEngagedElsewhere = machine.EngagedJobCardNo && 
                             String(machine.EngagedJobCardNo).trim() !== "" &&
                             !shouldSkipValidation(machine, skipMachineIds);

  let statusText = "NOT STARTED";
  let badgeColor = "#64748b";
  let badgeBg = "#f1f5f9";

  if (isBypassed) {
    statusText = "BYPASSED (REJECTION)";
    badgeColor = "#0284c7";
    badgeBg = "#e0f2fe";
  } else if (isPaused) {
    statusText = "PAUSED (SHIFT OFF / HOLD)";
    badgeColor = "#ea580c";
    badgeBg = "#ffedd5";
  } else if (hasStarted && !hasEnded) {
    statusText = "IN PROGRESS";
    badgeColor = "#d97706";
    badgeBg = "#fef3c7";
  } else if (hasStarted && hasEnded) {
    statusText = "COMPLETED";
    badgeColor = "#16a34a";
    badgeBg = "#dcfce7";
  } else if (isEngagedElsewhere) {
    statusText = `BUSY (ON ${machine.EngagedJobCardNo})`;
    badgeColor = "#dc2626";
    badgeBg = "#fee2e2";
  }

  return (
    <div
      style={{
        marginTop: "16px",
        padding: "16px",
        borderRadius: "10px",
        border: "1px solid #e2e8f0",
        backgroundColor: "#f8fafc",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <span style={{ fontSize: "12px", fontWeight: 700, color: "#475569" }}>{tr("\n          STATUS:\n        ")}</span>
        <span
          style={{
            padding: "4px 10px",
            borderRadius: "6px",
            fontSize: "11px",
            fontWeight: 700,
            color: badgeColor,
            backgroundColor: badgeBg,
          }}
        >
          ● {statusText}
        </span>
      </div>

      {isBypassed && (
        <div style={{
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          fontSize: "12px",
          color: "#0369a1",
          backgroundColor: "#f0f9ff",
          border: "1px solid #bae6fd",
          borderRadius: "6px",
          padding: "8px 12px",
          marginBottom: "12px"
        }}>
          <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: "6px" }}>
            <FaForward />
            <span>{tr("Marked as Bypassed for Rejection Material")}</span>
          </div>
          {machine.BypassReason && (
            <div style={{ fontSize: "11.5px", color: "#0284c7" }}>{tr("\n              Reason: ")}<em>{machine.BypassReason}</em>
            </div>
          )}
        </div>
      )}

      {isPaused && (
        <div style={{
          display: "flex",
          flexDirection: "column",
          gap: "6px",
          fontSize: "12px",
          color: "#9a3412",
          backgroundColor: "#fff7ed",
          border: "1px solid #fed7aa",
          borderRadius: "8px",
          padding: "10px 12px",
          marginBottom: "12px"
        }}>
          <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: "6px", color: "#c2410c" }}>
            <FaPauseCircle style={{ fontSize: "14px" }} />
            <span>{tr("Machine Operation Paused (Duty Off / Shift Ended)")}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
            <span><strong>{tr("Reason:")}</strong> {machine.CurrentPauseReason || "Shift End / Duty Off"}</span>
            {machine.CurrentPauseStartTime && (
              <span><strong>{tr("Paused At:")}</strong> {formatDateTime(machine.CurrentPauseStartTime)}</span>
            )}
          </div>
          {Number(machine.TotalPauseTime) > 0 && (
            <div style={{ fontSize: "11px", color: "#ea580c" }}>{tr("\n              Total Prior Pause Time: ")}{Math.floor(Number(machine.TotalPauseTime) / 60)}{tr(" hrs ")}{Math.round(Number(machine.TotalPauseTime) % 60)}{tr(" mins\n            ")}</div>
          )}
        </div>
      )}

      {hasStarted && !isBypassed && (
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "#475569", marginBottom: "8px" }}>
          <span style={{ fontWeight: 600 }}>{tr("Start Time:")}</span>
          <span style={{ fontFamily: "monospace", fontSize: "11.5px" }}>{formatDateTime(machine.StartTime)}</span>
        </div>
      )}
      {hasEnded && !isBypassed && (
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "#475569", marginBottom: "16px" }}>
          <span style={{ fontWeight: 600 }}>{tr("End Time:")}</span>
          <span style={{ fontFamily: "monospace", fontSize: "11.5px" }}>{formatDateTime(machine.EndTime)}</span>
        </div>
      )}

      {isPaused ? (
        <div style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
          <button
            onClick={onResume}
            disabled={actionLoading}
            style={{
              flex: 1,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: "8px",
              padding: "10px 14px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: actionLoading ? "#cbd5e1" : "#16a34a",
              color: "#fff",
              fontWeight: 600,
              fontSize: "13px",
              cursor: actionLoading ? "not-allowed" : "pointer",
              transition: "all 0.2s",
              boxShadow: "0 2px 4px rgba(22, 163, 74, 0.3)"
            }}
          >
            {actionLoading ? (
              <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
            ) : (
              <FaPlay />
            )}{tr("\n            ▶️ RESUME\n          ")}</button>

          <button
            onClick={onStop}
            disabled={actionLoading}
            style={{
              flex: 1,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: "8px",
              padding: "10px 14px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: actionLoading ? "#cbd5e1" : "#dc2626",
              color: "#fff",
              fontWeight: 600,
              fontSize: "13px",
              cursor: actionLoading ? "not-allowed" : "pointer",
              transition: "all 0.2s",
            }}
          >
            {actionLoading ? (
              <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
            ) : (
              <FaStop />
            )}{tr("\n            STOP\n          ")}</button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
          <button
            onClick={onStart}
            disabled={actionLoading || hasStarted || hasEnded || isEngagedElsewhere || isBypassed}
            style={{
              flex: 1,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: "6px",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: (hasStarted || hasEnded || isEngagedElsewhere || isBypassed) ? "#cbd5e1" : "#16a34a",
              color: "#fff",
              fontWeight: 600,
              fontSize: "13px",
              cursor: (hasStarted || hasEnded || isEngagedElsewhere || isBypassed) ? "not-allowed" : "pointer",
              transition: "all 0.2s",
              opacity: actionLoading ? 0.7 : 1,
            }}
          >
            {actionLoading ? (
              <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
            ) : (
              <FaPlay />
            )}{tr("\n            START\n          ")}</button>

          <button
            onClick={onPause}
            disabled={actionLoading || !hasStarted || hasEnded || isBypassed || isPaused}
            title={tr("Pause machine operation at shift end / duty off")}
            style={{
              flex: 1,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: "6px",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: (!hasStarted || hasEnded || isBypassed || isPaused) ? "#cbd5e1" : "#ea580c",
              color: "#fff",
              fontWeight: 600,
              fontSize: "13px",
              cursor: (!hasStarted || hasEnded || isBypassed || isPaused) ? "not-allowed" : "pointer",
              transition: "all 0.2s",
              boxShadow: (!hasStarted || hasEnded || isBypassed || isPaused) ? "none" : "0 2px 4px rgba(234, 88, 12, 0.3)",
              opacity: actionLoading ? 0.7 : 1,
            }}
          >
            <FaPause />{tr("\n            PAUSE\n          ")}</button>

          <button
            onClick={onStop}
            disabled={actionLoading || !hasStarted || hasEnded || isBypassed}
            style={{
              flex: 1,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: "6px",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: (!hasStarted || hasEnded || isBypassed) ? "#cbd5e1" : "#dc2626",
              color: "#fff",
              fontWeight: 600,
              fontSize: "13px",
              cursor: (!hasStarted || hasEnded || isBypassed) ? "not-allowed" : "pointer",
              transition: "all 0.2s",
              opacity: actionLoading ? 0.7 : 1,
            }}
          >
            {actionLoading ? (
              <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
            ) : (
              <FaStop />
            )}{tr("\n            STOP\n          ")}</button>
        </div>
      )}

      {!isPrevStarted && !isBypassed && !hasStarted && !hasEnded && (
        <div style={{
          marginTop: "12px",
          padding: "10px 12px",
          backgroundColor: "#fff7ed",
          borderRadius: "8px",
          border: "1px solid #fed7aa",
          display: "flex",
          flexDirection: "column",
          gap: "8px"
        }}>
          <div style={{ color: "#b45309", fontSize: "12.5px", fontWeight: 600, textAlign: "left", display: "flex", alignItems: "center", gap: "6px" }}>
            <FaExclamationTriangle />
            <span>{tr("\n              Sequence Skip Mode: Preceding step (")}{prevMachineName || "previous machine"}{tr(") not finished — clicking START will auto-complete ")}{unstartedPrecedingCount}{tr(" preceding step(s) as DONE & log to Machine Switch Report.\n            ")}</span>
          </div>
          {onOpenBypassModal && unstartedPrecedingCount > 0 && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", paddingTop: "6px", borderTop: "1px dashed #fdba74" }}>
              <span style={{ fontSize: "11.5px", color: "#9a3412", fontWeight: 500 }}>{tr("\n                Or mark rejection bypass with custom note before start:\n              ")}</span>
              <button
                type="button"
                onClick={() => onOpenBypassModal && onOpenBypassModal(machine)}
                style={{
                  padding: "5px 12px",
                  borderRadius: "6px",
                  backgroundColor: "#ea580c",
                  color: "#fff",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  boxShadow: "0 1px 3px rgba(234, 88, 12, 0.3)"
                }}
              >
                <FaForward />{tr("\n                ⚡ Rejection Bypass (")}{unstartedPrecedingCount})
              </button>
            </div>
          )}
        </div>
      )}

      {isEngagedElsewhere && (
        <div style={{ color: "#dc2626", fontSize: "12.5px", fontWeight: 600, marginTop: "12px", textAlign: "left", display: "flex", alignItems: "center", gap: "6px" }}>
          <FaExclamationTriangle />
          <span>{tr("This machine is currently active on Job Card No: ")}{machine.EngagedJobCardNo}{tr(". Please end that operation first.")}</span>
        </div>
      )}
    </div>
  );
};

// ─── Auth Header Helper for Scanner API Calls ──────────────────────────────
const getAuthHeaders = () => {
  try {
    const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
    const token =
      authUser?.jwtToken ||
      authUser?.token ||
      authUser?.UserToken ||
      authUser?.UserTokenNew ||
      authUser?.accessToken ||
      authUser?.Token ||
      localStorage.getItem("token") ||
      localStorage.getItem("jwtToken") ||
      localStorage.getItem("accessToken");
    if (token) {
      const cleanToken = String(token).trim();
      return {
        Authorization: cleanToken.startsWith("Bearer ") ? cleanToken : `Bearer ${cleanToken}`
      };
    }
  } catch (e) {
    console.error("Error reading auth header:", e);
  }
  return {};
};

// ─── Top Working Machine Lock Bar (Machine-First Single-Step Selection) ─────
const WorkingMachineLockBar = ({
  masterMachines = [],
  loading = false,
  typeFilter = "ALL",
  onTypeFilterChange,
  workingMachineId = "",
  onSelectWorkingMachine,
  isKioskLocked = false,
}) => {
  useTranslation();
  const woodCount = masterMachines.filter((m) => Number(m.F_MachineTypeMaster || 1) !== 4).length;
  const metalCount = masterMachines.filter((m) => Number(m.F_MachineTypeMaster || 1) === 4).length;
  const filtered = masterMachines.filter((m) => {
    const t = Number(m.F_MachineTypeMaster || 1);
    if (typeFilter === "1") return t !== 4;
    if (typeFilter === "4") return t === 4;
    return true;
  });
  const selected = masterMachines.find((m) => String(m.ID) === String(workingMachineId)) || null;

  return (
    <div style={{
      background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
      border: "1px solid #334155",
      borderRadius: "10px",
      padding: "12px 16px",
      marginBottom: "14px",
      color: "#f8fafc",
      boxShadow: "0 4px 12px rgba(15,23,42,0.18)"
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", marginBottom: "8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", fontWeight: 700, letterSpacing: "0.4px", color: "#34d399" }}>
          <FaDesktop />{tr(" STEP 1: SELECT YOUR WORKING MACHINE (SELECT ONCE)\n        ")}</div>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {[
            { key: "ALL", label: `All (${masterMachines.length})` },
            { key: "1", label: `Wood / MDF (${woodCount})` },
            { key: "4", label: `Metal (${metalCount})` }
          ].map((tab) => {
            const active = typeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                disabled={isKioskLocked}
                onClick={() => onTypeFilterChange && onTypeFilterChange(tab.key)}
                style={{
                  padding: "3px 10px",
                  fontSize: "11px",
                  fontWeight: 700,
                  borderRadius: "4px",
                  border: active ? "1px solid #34d399" : "1px solid #475569",
                  backgroundColor: active ? "#065f46" : "#0f172a",
                  color: active ? "#ecfdf5" : "#94a3b8",
                  cursor: isKioskLocked ? "not-allowed" : "pointer"
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <select
          value={workingMachineId || ""}
          disabled={isKioskLocked || loading}
          onChange={(e) => onSelectWorkingMachine && onSelectWorkingMachine(e.target.value)}
          style={{
            flex: "1 1 260px",
            padding: "9px 12px",
            borderRadius: "6px",
            border: selected ? "1px solid #34d399" : "1px solid #475569",
            backgroundColor: isKioskLocked ? "#1e293b" : "#0f172a",
            color: "#f8fafc",
            fontSize: "13px",
            fontWeight: 600,
            outline: "none",
            cursor: isKioskLocked ? "not-allowed" : "pointer"
          }}
        >
          <option value="">
            {loading ? "Loading machines..." : "-- Select Working Machine ONCE (or pick after scanning) --"}
          </option>
          {filtered.map((m) => {
            const busy = m.EngagedJobCardNo && String(m.EngagedJobCardNo).trim() !== "";
            const runCnt = Number(m.ActiveRunningCount || 0);
            const typeTag = Number(m.F_MachineTypeMaster || 1) === 4 ? "Metal" : "Wood";
            const statusTxt = busy
              ? `BUSY on ${m.EngagedJobCardNo}${runCnt > 1 ? ` (+${runCnt - 1})` : ""}`
              : "Free";
            return (
              <option key={m.ID} value={String(m.ID)}>
                {busy ? "⚠️" : "✅"} {m.Name} ({typeTag}) — {statusTxt}
              </option>
            );
          })}
        </select>

        {selected && !isKioskLocked && (
          <button
            type="button"
            onClick={() => onSelectWorkingMachine && onSelectWorkingMachine("")}
            style={{
              padding: "8px 12px",
              borderRadius: "6px",
              border: "1px solid #475569",
              backgroundColor: "#1e293b",
              color: "#cbd5e1",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap"
            }}
            title={tr("Clear locked working machine")}
          >{tr("\n            ✕ Change\n          ")}</button>
        )}
      </div>

      {selected && (
        <div style={{ marginTop: "6px", fontSize: "11.5px", color: "#cbd5e1", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span style={{ color: "#34d399", fontWeight: 700 }}>{tr("● LOCKED:")}</span>
          <strong>{selected.Name}</strong>
          <span style={{ color: "#94a3b8" }}>
            ({Number(selected.F_MachineTypeMaster || 1) === 4 ? "Metal Machine" : "Wood / Panel Machine"}{tr(") — Now scan 1 or more Job Cards and click Start / Start All.\n          ")}</span>
        </div>
      )}
    </div>
  );
};

// ─── Shared Machine Selection & Control Block (Wood / Metal / MDF) ──────────
const MachineSelectionAndControlBlock = ({
  accentColor = "#065f46",
  jobCard,
  parsedIds,
  machineList = [],
  selectedMachineId,
  onMachineSelect,
  machineData,
  onStartMachine,
  onStopMachine,
  actionLoading,
  skipMachineIds = "",
  onOpenLogsModal = null,
  onOpenBypassModal = null,
  onPauseMachine = null,
  onResumeMachine = null,
  masterMachines = [],
  workingMachineId = "",
}) => {
  useTranslation();
  const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
  const kioskMachineId = authUser?.machineMaster;

  const expectedType = getExpectedMachineTypeForCard(jobCard, parsedIds);
  const categoryLabel = getCardCategoryLabel(jobCard, parsedIds);
  const compatibleMasterMachines = (masterMachines || []).filter(
    (m) => Number(m.F_MachineTypeMaster || 1) === expectedType
  );
  const plannedMasterIds = new Set((machineList || []).map((m) => String(m.F_MachineMaster)));
  const alternateMasterMachines = compatibleMasterMachines.filter(
    (m) => !plannedMasterIds.has(String(m.ID))
  );

  const preview =
    machineData?._switchPreview ||
    (machineData
      ? computeSwitchPreviewForMachine(
          {
            ID: machineData._targetMachineMasterId || machineData.F_MachineMaster,
            Name: machineData.MachineName,
          },
          machineList
        )
      : null);

  const targetLineIdForIdx =
    preview?.line?.ID || (machineData?._isAlternateSelection ? null : machineData?.ID);
  const currentIndex =
    machineList && targetLineIdForIdx != null
      ? machineList.findIndex((m) => String(m.ID) === String(targetLineIdForIdx))
      : -1;
  const prevMachine = currentIndex > 0 ? machineList[currentIndex - 1] : null;
  const isRowBypass = (m) =>
    !!(m?.IsBypassed === 1 || m?.IsBypassed === true || m?.IsBypassed === "1" || (m?.UserName && String(m.UserName).includes("BYPASS")));
  const unstartedPreceding =
    currentIndex > 0 && machineList
      ? machineList.slice(0, currentIndex).filter((m) => !m.EndTime && !isRowBypass(m))
      : [];
  const unstartedPrecedingCount = unstartedPreceding.length;
  const isPrevStarted =
    currentIndex > 0
      ? unstartedPrecedingCount === 0 && !!(prevMachine && (prevMachine.EndTime || isRowBypass(prevMachine)))
      : true;
  const prevMachineName = prevMachine
    ? `${prevMachine.MachineName || "Unnamed Machine"} (${prevMachine.MachineNo || "N/A"})`
    : (unstartedPreceding[0] ? `${unstartedPreceding[0].MachineName || "Unnamed Machine"} (${unstartedPreceding[0].MachineNo || "N/A"})` : "");

  return (
    <div style={{ padding: "20px", borderTop: "1px solid #e2e8f0", background: "#f8fafc" }}>
      <div style={{ marginBottom: "14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "8px" }}>
          <label style={{ fontSize: "11px", fontWeight: 700, color: accentColor, margin: 0, letterSpacing: "0.5px" }}>
            <FaDesktop className="mr-2" style={{ color: accentColor }} />
            {kioskMachineId || workingMachineId ? "WORKING MACHINE FOR THIS JOB CARD" : `SELECT ${categoryLabel.toUpperCase()} MACHINE`}
          </label>
          <div style={{ display: "flex", gap: "6px" }}>
            {unstartedPrecedingCount > 0 && machineData && (!machineData.StartTime || String(machineData.StartTime).trim() === "") && onOpenBypassModal && (
              <button
                type="button"
                onClick={() => onOpenBypassModal(machineData)}
                disabled={actionLoading}
                title={tr("Mark previous machines bypassed with custom rejection reason")}
                style={{
                  padding: "3px 10px",
                  fontSize: "11.5px",
                  fontWeight: 600,
                  borderRadius: "5px",
                  border: "1px solid #f97316",
                  backgroundColor: "#fff7ed",
                  color: "#ea580c",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px"
                }}
              >
                <FaForward />{tr(" Bypass (")}{unstartedPrecedingCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenLogsModal && onOpenLogsModal(jobCard)}
              style={{
                padding: "3px 10px",
                fontSize: "11.5px",
                fontWeight: 600,
                borderRadius: "5px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#fff",
                color: "#475569",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px"
              }}
            >
              <FaHistory />{tr(" Logs\n            ")}</button>
          </div>
        </div>

        {/* Auto-Switch / Sequence Skip Inline Preview Pill */}
        {preview && machineData && (
          <div style={{
            padding: "8px 12px",
            borderRadius: "6px",
            backgroundColor: preview.bg,
            border: `1px solid ${preview.border}`,
            color: preview.color,
            fontSize: "12px",
            fontWeight: 700,
            marginBottom: "10px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "6px"
          }}>
            <span>{preview.label}</span>
            {preview.mode === "ALTERNATE_MACHINE" && (
              <span style={{ fontSize: "11px", opacity: 0.9 }}>{tr("\n                (Auto-logs switch on Start)\n              ")}</span>
            )}
            {preview.mode === "SEQUENCE_SKIP" && (
              <span style={{ fontSize: "11px", opacity: 0.9 }}>{tr("\n                (Auto-completes preceding steps as DONE on Start)\n              ")}</span>
            )}
          </div>
        )}

        {kioskMachineId ? (
          machineData ? (
            <div style={{
              padding: "10px 14px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#fff",
              fontSize: "14px",
              fontWeight: 600,
              color: "#1e293b",
            }}>
              {getMachineOptionLabel(machineData, skipMachineIds)}
            </div>
          ) : (
            <div className="alert alert-warning" style={{ margin: 0, fontSize: "13px" }}>{tr("\n              Kiosk machine does not match this Job Card category or is inactive.\n            ")}</div>
          )
        ) : (
          <select
            value={selectedMachineId || ""}
            onChange={(e) => onMachineSelect && onMachineSelect(e.target.value)}
            style={{
              width: "100%",
              padding: "10px 14px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#fff",
              fontSize: "14px",
              fontWeight: 500,
              color: "#1e293b",
              outline: "none",
              cursor: "pointer",
              boxShadow: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
              fontFamily: "Poppins, sans-serif"
            }}
          >
            <option value="">{tr("-- Choose ")}{categoryLabel}{tr(" Machine --")}</option>
            {machineList && machineList.length > 0 && (
              <optgroup label={`Planned Route Steps (${machineList.length})`}>
                {machineList.map((m) => (
                  <option key={`plan-${m.ID}`} value={String(m.ID)}>
                    {getMachineOptionLabel(m, skipMachineIds)}
                  </option>
                ))}
              </optgroup>
            )}
            {alternateMasterMachines.length > 0 && (
              <optgroup label={`All Other ${categoryLabel} Machines — Auto-Switch (${alternateMasterMachines.length})`}>
                {alternateMasterMachines.map((m) => {
                  const busy = m.EngagedJobCardNo && String(m.EngagedJobCardNo).trim() !== "";
                  return (
                    <option key={`alt-${m.ID}`} value={`ALT:${m.ID}`}>
                      {busy ? `⚠️ BUSY (${m.EngagedJobCardNo})` : "🔀 AUTO-SWITCH"} | {m.Name} {m.MachineNo ? `(${m.MachineNo})` : ""}
                    </option>
                  );
                })}
              </optgroup>
            )}
          </select>
        )}
      </div>

      {machineData && (
        <MachineControlPanel
          machine={machineData}
          onStart={onStartMachine}
          onStop={onStopMachine}
          onPause={() => onPauseMachine && onPauseMachine(machineData)}
          onResume={() => onResumeMachine && onResumeMachine(machineData)}
          actionLoading={actionLoading}
          isPrevStarted={isPrevStarted}
          prevMachineName={prevMachineName}
          skipMachineIds={skipMachineIds}
          onOpenBypassModal={() => onOpenBypassModal && onOpenBypassModal(machineData)}
          unstartedPrecedingCount={unstartedPrecedingCount}
        />
      )}
    </div>
  );
};

// ─── Machine Bypass Modal Component (Rejection / Pre-sized Material) ────────
const MachineBypassModal = ({
  isOpen,
  onClose,
  targetMachine,
  jobCard,
  precedingMachines = [],
  onSubmitBypass,
  submitLoading = false
}) => {
  useTranslation();
  const [reasonCategory, setReasonCategory] = useState("Rejection Material Re-use (Scrap / Offcut Wood)");
  const [customReason, setCustomReason] = useState("");

  useEffect(() => {
    if (isOpen) {
      setReasonCategory("Rejection Material Re-use (Scrap / Offcut Wood)");
      setCustomReason("");
    }
  }, [isOpen]);

  if (!isOpen || !targetMachine) return null;

  const targetName = targetMachine.MachineName || "Selected Machine";
  const targetNo = targetMachine.MachineNo || "N/A";
  const jcNo = jobCard?.JobCardNo || targetMachine?.JobCardNo || "N/A";

  const handleConfirm = () => {
    const fullReason = customReason && customReason.trim()
      ? `${reasonCategory}: ${customReason.trim()}`
      : reasonCategory;
    onSubmitBypass(fullReason);
  };

  return (
    <div style={{
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(15, 23, 42, 0.65)",
      backdropFilter: "blur(3px)",
      zIndex: 99999,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "16px",
      fontFamily: "Poppins, sans-serif"
    }}>
      <div style={{
        backgroundColor: "#fff",
        borderRadius: "14px",
        maxWidth: "560px",
        width: "100%",
        boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
        overflow: "hidden"
      }}>
        {/* Header */}
        <div style={{
          padding: "16px 20px",
          background: "linear-gradient(135deg, #ea580c 0%, #c2410c 100%)",
          color: "#fff",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }}>
          <div>
            <h5 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#fff", display: "flex", alignItems: "center", gap: "8px" }}>
              <FaForward />{tr("\n              Bypass Previous Machines (Rejection Material)\n            ")}</h5>
            <div style={{ color: "#ffedd5", fontSize: "12px", marginTop: "3px" }}>{tr("\n              Job Card: ")}<strong style={{ color: "#fff" }}>{jcNo}</strong>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={submitLoading}
            style={{
              background: "transparent",
              border: "none",
              color: "#ffedd5",
              fontSize: "18px",
              cursor: submitLoading ? "not-allowed" : "pointer",
              padding: "4px 8px"
            }}
          >
            <FaTimes />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: "20px", maxHeight: "70vh", overflowY: "auto" }}>
          {/* Explanation Banner */}
          <div style={{
            backgroundColor: "#fff7ed",
            border: "1px solid #fed7aa",
            borderRadius: "8px",
            padding: "12px 14px",
            marginBottom: "16px",
            fontSize: "12.5px",
            color: "#9a3412",
            lineHeight: 1.5
          }}>
            <FaInfoCircle className="me-1" style={{ color: "#ea580c" }} />{tr("\n            Starting directly from ")}<strong>{targetName} ({targetNo})</strong>{tr(" using rejection or pre-sized offcut material.\n            The unstarted preceding machines below will be marked as bypassed so this machine unlocks immediately.\n          ")}</div>

          {/* Preceding Machines List */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "#334155", display: "block", marginBottom: "6px" }}>{tr("\n              Preceding Machines to Bypass (")}{precedingMachines.length}):
            </label>
            <div style={{
              border: "1px solid #e2e8f0",
              borderRadius: "8px",
              maxHeight: "150px",
              overflowY: "auto",
              backgroundColor: "#f8fafc"
            }}>
              {precedingMachines.length > 0 ? (
                precedingMachines.map((m, idx) => (
                  <div key={m.ID || idx} style={{
                    padding: "8px 12px",
                    borderBottom: idx < precedingMachines.length - 1 ? "1px solid #e2e8f0" : "none",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "12px"
                  }}>
                    <div>
                      <strong style={{ color: "#1e293b" }}>{m.MachineName || "Machine"}</strong>
                      <span style={{ color: "#64748b", marginLeft: "6px" }}>({m.MachineNo || "N/A"})</span>
                      <div style={{ color: "#64748b", fontSize: "11px" }}>{m.Process || "General"}</div>
                    </div>
                    <span style={{
                      backgroundColor: "#fee2e2",
                      color: "#dc2626",
                      padding: "2px 8px",
                      borderRadius: "4px",
                      fontSize: "10.5px",
                      fontWeight: 600
                    }}>{tr("\n                      Will Bypass\n                    ")}</span>
                  </div>
                ))
              ) : (
                <div style={{ padding: "10px", color: "#64748b", fontSize: "12px", textAlign: "center" }}>{tr("\n                  All previous machines in sequence will be marked done.\n                ")}</div>
              )}
            </div>
          </div>

          {/* Reason Selection */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "#334155", display: "block", marginBottom: "6px" }}>{tr("\n              Reason for Bypass ")}<span style={{ color: "#ef4444" }}>*</span>
            </label>
            <select
              value={reasonCategory}
              onChange={(e) => setReasonCategory(e.target.value)}
              disabled={submitLoading}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                backgroundColor: "#fff",
                outline: "none"
              }}
            >
              <option value="Rejection Material Re-use (Scrap / Offcut Wood)">{tr("Rejection Material Re-use (Scrap / Offcut Wood)")}</option>
              <option value="Pre-sized offcut stock used directly">{tr("Pre-sized offcut stock used directly")}</option>
              <option value="Salvaged component from QC rejection">{tr("Salvaged component from QC rejection")}</option>
              <option value="Pre-processed stock from previous job">{tr("Pre-processed stock from previous job")}</option>
              <option value="Custom Reason">{tr("Custom Reason (Specify below)")}</option>
            </select>
          </div>

          {/* Custom remarks */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ fontSize: "12px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "6px" }}>{tr("\n              Remarks / Specific Notes (Optional)\n            ")}</label>
            <textarea
              rows="2"
              placeholder={tr("e.g. Using 2.5ft offcuts from JC-0045 directly on Rip Saw")}
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              disabled={submitLoading}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                resize: "vertical"
              }}
            />
          </div>

          {/* Safety Guarantees Notice */}
          <div style={{
            backgroundColor: "#f0fdf4",
            border: "1px solid #bbf7d0",
            borderRadius: "6px",
            padding: "10px 12px",
            fontSize: "11.5px",
            color: "#166534"
          }}>
            <div>✔ <strong>{tr("Zero Dashboard Disturbance:")}</strong>{tr(" Bypassed machines will not count as Running Machines.")}</div>
            <div style={{ marginTop: "4px" }}>✔ <strong>{tr("Zero Delay Incurred:")}</strong>{tr(" Runtime is recorded as 0 minutes (no false idle delays).")}</div>
          </div>
        </div>

        {/* Footer */}
        <div style={{
          padding: "14px 20px",
          backgroundColor: "#f8fafc",
          borderTop: "1px solid #e2e8f0",
          display: "flex",
          justifyContent: "flex-end",
          gap: "10px"
        }}>
          <button
            type="button"
            onClick={onClose}
            disabled={submitLoading}
            style={{
              padding: "8px 16px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#fff",
              color: "#475569",
              fontSize: "13px",
              fontWeight: 600,
              cursor: submitLoading ? "not-allowed" : "pointer"
            }}
          >{tr("\n            Cancel\n          ")}</button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitLoading}
            style={{
              padding: "8px 20px",
              borderRadius: "6px",
              border: "none",
              backgroundColor: submitLoading ? "#94a3b8" : "#ea580c",
              color: "#fff",
              fontSize: "13px",
              fontWeight: 600,
              cursor: submitLoading ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              boxShadow: "0 2px 4px rgba(234, 88, 12, 0.3)"
            }}
          >
            {submitLoading ? (
              <>
                <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>{tr("\n                Bypassing Machines...\n              ")}</>
            ) : (
              <>
                <FaForward />{tr("\n                Confirm & Bypass Machines\n              ")}</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Machine Pause Modal Component (Duty Off / Shift End / Break) ───────────
const MachinePauseModal = ({
  isOpen,
  onClose,
  targetMachine,
  jobCard,
  onConfirmPause,
  submitLoading = false
}) => {
  useTranslation();
  const [reasonCategory, setReasonCategory] = useState("Shift End / Duty Off (Will resume next day / shift)");
  const [customReason, setCustomReason] = useState("");

  useEffect(() => {
    if (isOpen) {
      setReasonCategory("Shift End / Duty Off (Will resume next day / shift)");
      setCustomReason("");
    }
  }, [isOpen]);

  if (!isOpen || !targetMachine) return null;

  const targetName = targetMachine.MachineName || "Selected Machine";
  const targetNo = targetMachine.MachineNo || "N/A";
  const jcNo = jobCard?.JobCardNo || targetMachine?.JobCardNo || "N/A";
  const processStr = targetMachine.Process || "General Operations";

  const handleConfirm = () => {
    const fullReason = customReason && customReason.trim()
      ? `${reasonCategory}: ${customReason.trim()}`
      : reasonCategory;
    onConfirmPause(fullReason);
  };

  return (
    <div style={{
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(15, 23, 42, 0.65)",
      backdropFilter: "blur(3px)",
      zIndex: 99999,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "16px",
      fontFamily: "Poppins, sans-serif"
    }}>
      <div style={{
        backgroundColor: "#fff",
        borderRadius: "14px",
        maxWidth: "540px",
        width: "100%",
        boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
        overflow: "hidden"
      }}>
        {/* Header */}
        <div style={{
          padding: "16px 20px",
          background: "linear-gradient(135deg, #d97706 0%, #b45309 100%)",
          color: "#fff",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }}>
          <div>
            <h5 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#fff", display: "flex", alignItems: "center", gap: "8px" }}>
              <FaPauseCircle style={{ color: "#fef3c7" }} />{tr("\n              Pause Machine Operation\n            ")}</h5>
            <small style={{ color: "#fed7aa", fontSize: "12px" }}>{tr("\n              Job Card No: ")}{jcNo}{tr(" | Step: ")}{processStr}
            </small>
          </div>
          <button
            onClick={onClose}
            disabled={submitLoading}
            style={{
              background: "transparent",
              border: "none",
              color: "#fef3c7",
              fontSize: "18px",
              cursor: submitLoading ? "not-allowed" : "pointer",
              padding: "4px 8px"
            }}
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: "20px", maxHeight: "75vh", overflowY: "auto" }}>
          {/* Target Machine Info */}
          <div style={{
            backgroundColor: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: "10px",
            padding: "12px 16px",
            marginBottom: "16px"
          }}>
            <div style={{ fontSize: "11px", fontWeight: 700, color: "#b45309", textTransform: "uppercase" }}>{tr("\n              Active Machine Step\n            ")}</div>
            <div style={{ fontSize: "15px", fontWeight: 700, color: "#78350f", marginTop: "2px" }}>
              {targetName} ({targetNo})
            </div>
            <div style={{ fontSize: "12px", color: "#92400e", marginTop: "3px" }}>
              <strong>{tr("Process:")}</strong> {processStr}
            </div>
          </div>

          {/* Reason Selection */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "#334155", display: "block", marginBottom: "6px" }}>{tr("\n              Select Pause Reason ")}<span style={{ color: "#ef4444" }}>*</span>
            </label>
            <select
              value={reasonCategory}
              onChange={(e) => setReasonCategory(e.target.value)}
              disabled={submitLoading}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                color: "#1e293b",
                backgroundColor: "#fff"
              }}
            >
              <option value="Shift End / Duty Off (Will resume next day / shift)">{tr("\n                🌙 Shift End / Duty Off (Will resume next day / shift)\n              ")}</option>
              <option value="Lunch / Tea Break">{tr("\n                ☕ Lunch / Tea Break\n              ")}</option>
              <option value="Material Waiting / Tooling Change">{tr("\n                📦 Material Waiting / Tooling Change\n              ")}</option>
              <option value="Maintenance / Machine Inspection">{tr("\n                🔧 Maintenance / Machine Inspection\n              ")}</option>
              <option value="Quality Inspection / Approval Hold">{tr("\n                🔍 Quality Inspection / Approval Hold\n              ")}</option>
              <option value="Other">{tr("\n                ✏️ Other / Custom Reason\n              ")}</option>
            </select>
          </div>

          {/* Additional Notes */}
          <div style={{ marginBottom: "14px" }}>
            <label style={{ fontSize: "12px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "6px" }}>{tr("\n              Remarks / Specific Notes (Optional)\n            ")}</label>
            <textarea
              rows="2"
              placeholder={tr("e.g. 50 pcs completed, balance 50 pcs will be cut tomorrow morning...")}
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              disabled={submitLoading}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                resize: "vertical"
              }}
            />
          </div>

          {/* Business Guarantees Notice */}
          <div style={{
            backgroundColor: "#f0fdf4",
            border: "1px solid #bbf7d0",
            borderRadius: "6px",
            padding: "10px 12px",
            fontSize: "11.5px",
            color: "#166534"
          }}>
            <div>✔ <strong>{tr("Overnight Safety:")}</strong>{tr(" Machine will NOT count as running on dashboard while factory is closed.")}</div>
            <div style={{ marginTop: "4px" }}>✔ <strong>{tr("Timer Freezes:")}</strong>{tr(" Pause interval will be deducted from total cycle time upon completion.")}</div>
          </div>
        </div>

        {/* Footer */}
        <div style={{
          padding: "14px 20px",
          backgroundColor: "#f8fafc",
          borderTop: "1px solid #e2e8f0",
          display: "flex",
          justifyContent: "flex-end",
          gap: "10px"
        }}>
          <button
            type="button"
            onClick={onClose}
            disabled={submitLoading}
            style={{
              padding: "8px 16px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#fff",
              color: "#475569",
              fontSize: "13px",
              fontWeight: 600,
              cursor: submitLoading ? "not-allowed" : "pointer"
            }}
          >{tr("\n            Cancel\n          ")}</button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitLoading}
            style={{
              padding: "8px 20px",
              borderRadius: "6px",
              border: "none",
              backgroundColor: submitLoading ? "#94a3b8" : "#d97706",
              color: "#fff",
              fontSize: "13px",
              fontWeight: 600,
              cursor: submitLoading ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              boxShadow: "0 2px 4px rgba(217, 119, 6, 0.3)"
            }}
          >
            {submitLoading ? (
              <>
                <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>{tr("\n                Pausing Machine...\n              ")}</>
            ) : (
              <>
                <FaPause />{tr("\n                Confirm & Pause Machine\n              ")}</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Machine Change Logs Modal Component ───────────────────────────────────
const MachineLogsModal = ({
  isOpen,
  onClose,
  jobCard,
  logsList,
  loading
}) => {
  useTranslation();
  if (!isOpen) return null;

  return (
    <div style={{
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(15, 23, 42, 0.65)",
      backdropFilter: "blur(3px)",
      zIndex: 99999,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "16px",
      fontFamily: "Poppins, sans-serif"
    }}>
      <div style={{
        backgroundColor: "#fff",
        borderRadius: "14px",
        maxWidth: "680px",
        width: "100%",
        boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
        overflow: "hidden"
      }}>
        {/* Header */}
        <div style={{
          padding: "16px 20px",
          background: "linear-gradient(135deg, #334155 0%, #1e293b 100%)",
          color: "#fff",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }}>
          <div>
            <h5 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#fff", display: "flex", alignItems: "center", gap: "8px" }}>
              <FaHistory style={{ color: "#38bdf8" }} />{tr("\n              Machine Change Audit Logs\n            ")}</h5>
            <small style={{ color: "#94a3b8", fontSize: "12px" }}>{tr("\n              Job Card No: ")}{jobCard?.JobCardNo || "N/A"}
            </small>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              color: "#94a3b8",
              fontSize: "18px",
              cursor: "pointer",
              padding: "4px 8px"
            }}
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: "20px", maxHeight: "70vh", overflowY: "auto" }}>
          {loading ? (
            <div style={{ textAlign: "center", padding: "40px", color: "#64748b" }}>
              <span className="spinner-border spinner-border-sm mr-2"></span>{tr(" Loading audit logs...\n            ")}</div>
          ) : (!logsList || logsList.length === 0) ? (
            <div style={{
              textAlign: "center",
              padding: "40px 20px",
              backgroundColor: "#f8fafc",
              borderRadius: "10px",
              border: "1px dashed #cbd5e1",
              color: "#64748b"
            }}>
              <FaClipboardCheck className="fs-30 mb-2" style={{ color: "#94a3b8" }} />
              <div style={{ fontWeight: 600, fontSize: "14px", color: "#475569" }}>{tr("No Machine Changes Recorded")}</div>
              <div style={{ fontSize: "12px", marginTop: "4px" }}>{tr("\n                All operations on this Job Card are running on their originally allocated machines.\n              ")}</div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {logsList.map((log, index) => {
                const logId = log.Id ?? log.id ?? log.ID ?? index;
                const processName = log.ProcessName ?? log.processName ?? log.Process ?? log.process ?? "Operation";
                const changeDate = log.ChangeDateFormatted ?? log.changeDateFormatted ?? log.ChangeDate ?? log.changeDate ?? "Recently";
                const oldMachine = log.OldMachineName ?? log.oldMachineName ?? log.OldMachine ?? log.oldMachine ?? "Previous Machine";
                const newMachine = log.NewMachineName ?? log.newMachineName ?? log.NewMachine ?? log.newMachine ?? "New Machine";
                const reason = log.Reason ?? log.reason ?? "Not specified";
                const changedBy = log.ChangedByUserName ?? log.changedByUserName ?? log.UserName ?? log.userName ?? "Operator";

                return (
                  <div
                    key={logId}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: "10px",
                      padding: "14px 16px",
                      backgroundColor: "#f8fafc"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "6px" }}>
                      <span style={{
                        backgroundColor: "#e0f2fe",
                        color: "#0369a1",
                        padding: "2px 8px",
                        borderRadius: "4px",
                        fontSize: "11.5px",
                        fontWeight: 700
                      }}>
                        {processName}
                      </span>
                      <span style={{ fontSize: "11.5px", color: "#64748b", fontFamily: "monospace" }}>
                        <FaClock className="mr-1" />
                        {changeDate}
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "10px", margin: "8px 0" }}>
                      <div style={{
                        backgroundColor: "#fee2e2",
                        color: "#991b1b",
                        padding: "6px 10px",
                        borderRadius: "6px",
                        fontSize: "12.5px",
                        fontWeight: 600
                      }}>
                        <FaTimesCircle className="mr-1" />
                        {oldMachine}
                      </div>
                      <FaArrowRight style={{ color: "#94a3b8", fontSize: "14px" }} />
                      <div style={{
                        backgroundColor: "#dcfce7",
                        color: "#166534",
                        padding: "6px 10px",
                        borderRadius: "6px",
                        fontSize: "12.5px",
                        fontWeight: 700
                      }}>
                        <FaCheckCircle className="mr-1" />
                        {newMachine}
                      </div>
                    </div>

                    <div style={{ fontSize: "12.5px", color: "#334155", marginTop: "6px" }}>
                      <span style={{ fontWeight: 600, color: "#475569" }}>{tr("Reason: ")}</span>
                      {reason}
                    </div>

                    <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "4px" }}>
                      <span style={{ fontWeight: 600 }}>{tr("Changed By: ")}</span>
                      {changedBy}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: "12px 20px",
          backgroundColor: "#f8fafc",
          borderTop: "1px solid #e2e8f0",
          display: "flex",
          justifyContent: "flex-end"
        }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "8px 18px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#fff",
              color: "#475569",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer"
            }}
          >{tr("\n            Close\n          ")}</button>
        </div>
      </div>
    </div>
  );
};

// ─── Scanned Wood Job Card View ───────────────────────────────────────────────
const ScannedWoodJobCard = ({ 
  jobCard, 
  parsedIds, 
  machineList,
  selectedMachineId,
  onMachineSelect,
  machineData, 
  onStartMachine, 
  onStopMachine, 
  actionLoading, 
  onRescan,
  skipMachineIds = "",
  onOpenLogsModal = null,
  onOpenBypassModal = null,
  onPauseMachine = null,
  onResumeMachine = null,
  masterMachines = [],
  workingMachineId = ""
}) => {
  useTranslation();
  console.log("ScannedWoodJobCard received skipMachineIds prop:", skipMachineIds);
  const cell = (label, value, labelStyle = {}, valueStyle = {}) => (
    <div className="responsive-cell" style={{ display: "flex", borderBottom: "1px solid #e2e8f0" }}>
      <div
        className="responsive-cell-label"
        style={{
          width: "38%",
          padding: "10px 14px",
          background: "#f0fdf4",
          fontWeight: 700,
          color: "#065f46",
          fontSize: 13,
          borderRight: "1px solid #e2e8f0",
          ...labelStyle,
        }}
      >
        {label}
      </div>
      <div
        className="responsive-cell-value"
        style={{
          flex: 1,
          padding: "10px 14px",
          color: "#1a202c",
          fontSize: 13,
          fontWeight: 500,
          ...valueStyle,
        }}
      >
        {value || "—"}
      </div>
    </div>
  );

  return (
    <div className="container-fluid" style={{ fontFamily: "Poppins, sans-serif" }}>
      {/* Header Banner */}
      <div
        className="responsive-banner"
        style={{
          background: "linear-gradient(135deg, #065f46 0%, #047857 100%)",
          borderRadius: "12px 12px 0 0",
          padding: "18px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <div style={{ color: "#a7f3d0", fontSize: 12, fontWeight: 600, letterSpacing: 1 }}>
            <FaCheckCircle style={{ marginRight: 6 }} />{tr("\n            WOOD JOB CARD — SCAN SUCCESSFUL\n          ")}</div>
          <div style={{ color: "#fff", fontSize: 22, fontWeight: 700, marginTop: 4 }}>
            {jobCard.JobCardNo || "Job Card"}
          </div>
        </div>
        <button
          style={{
            background: "#1e293b",
            border: "none",
            color: "#fff",
            fontWeight: 600,
            fontSize: 14,
            padding: "10px 20px",
            borderRadius: "8px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
          onClick={onRescan}
        >
          <FaQrcode />{tr(" Scan Again\n        ")}</button>
      </div>

      {/* Details Container */}
      <div
        style={{
          border: "1px solid #e2e8f0",
          borderTop: "none",
          borderRadius: "0 0 12px 12px",
          overflow: "hidden",
          background: "#fff",
          boxShadow: "0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -1px rgba(0,0,0,0.06)",
        }}
      >
        {/* Job Card No Only */}
        <div>
          {cell("JOB CARD NO", jobCard.JobCardNo)}
        </div>

        <MachineSelectionAndControlBlock
          accentColor="#065f46"
          jobCard={jobCard}
          parsedIds={parsedIds}
          machineList={machineList}
          selectedMachineId={selectedMachineId}
          onMachineSelect={onMachineSelect}
          machineData={machineData}
          onStartMachine={onStartMachine}
          onStopMachine={onStopMachine}
          actionLoading={actionLoading}
          skipMachineIds={skipMachineIds}
          onOpenLogsModal={onOpenLogsModal}
          onOpenBypassModal={onOpenBypassModal}
          onPauseMachine={onPauseMachine}
          onResumeMachine={onResumeMachine}
          masterMachines={masterMachines}
          workingMachineId={workingMachineId}
        />
      </div>
    </div>
  );
};

// ─── Scanned Metal Job Card View ──────────────────────────────────────────────
const ScannedMetalJobCard = ({ 
  jobCard, 
  parsedIds, 
  machineList,
  selectedMachineId,
  onMachineSelect,
  machineData, 
  onStartMachine, 
  onStopMachine, 
  actionLoading, 
  onRescan,
  skipMachineIds = "",
  onOpenLogsModal = null,
  onOpenBypassModal = null,
  onPauseMachine = null,
  onResumeMachine = null,
  masterMachines = [],
  workingMachineId = ""
}) => {
  useTranslation();
  const cell = (label, value, labelStyle = {}, valueStyle = {}) => (
    <div className="responsive-cell" style={{ display: "flex", borderBottom: "1px solid #e2e8f0" }}>
      <div
        className="responsive-cell-label"
        style={{
          width: "38%",
          padding: "10px 14px",
          background: "#eff6ff",
          fontWeight: 700,
          color: "#1e3a8a",
          fontSize: 13,
          borderRight: "1px solid #e2e8f0",
          ...labelStyle,
        }}
      >
        {label}
      </div>
      <div
        className="responsive-cell-value"
        style={{
          flex: 1,
          padding: "10px 14px",
          color: "#1a202c",
          fontSize: 13,
          fontWeight: 500,
          ...valueStyle,
        }}
      >
        {value || "—"}
      </div>
    </div>
  );

  return (
    <div className="container-fluid" style={{ fontFamily: "Poppins, sans-serif" }}>
      {/* Header Banner */}
      <div
        className="responsive-banner"
        style={{
          background: "linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)",
          borderRadius: "12px 12px 0 0",
          padding: "18px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <div style={{ color: "#dbeafe", fontSize: 12, fontWeight: 600, letterSpacing: 1 }}>
            <FaCheckCircle style={{ marginRight: 6 }} />{tr("\n            METAL JOB CARD — SCAN SUCCESSFUL\n          ")}</div>
          <div style={{ color: "#fff", fontSize: 22, fontWeight: 700, marginTop: 4 }}>
            {jobCard.JobCardNo || "Job Card"}
          </div>
        </div>
        <button
          style={{
            background: "#1e293b",
            border: "none",
            color: "#fff",
            fontWeight: 600,
            fontSize: 14,
            padding: "10px 20px",
            borderRadius: "8px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
          onClick={onRescan}
        >
          <FaQrcode />{tr(" Scan Again\n        ")}</button>
      </div>

      {/* Details Container */}
      <div
        style={{
          border: "1px solid #e2e8f0",
          borderTop: "none",
          borderRadius: "0 0 12px 12px",
          overflow: "hidden",
          background: "#fff",
          boxShadow: "0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -1px rgba(0,0,0,0.06)",
        }}
      >
        {/* Job Card No Only */}
        <div>
          {cell("JOB CARD NO", jobCard.JobCardNo)}
        </div>

        <MachineSelectionAndControlBlock
          accentColor="#1e3a8a"
          jobCard={jobCard}
          parsedIds={parsedIds}
          machineList={machineList}
          selectedMachineId={selectedMachineId}
          onMachineSelect={onMachineSelect}
          machineData={machineData}
          onStartMachine={onStartMachine}
          onStopMachine={onStopMachine}
          actionLoading={actionLoading}
          skipMachineIds={skipMachineIds}
          onOpenLogsModal={onOpenLogsModal}
          onOpenBypassModal={onOpenBypassModal}
          onPauseMachine={onPauseMachine}
          onResumeMachine={onResumeMachine}
          masterMachines={masterMachines}
          workingMachineId={workingMachineId}
        />
      </div>
    </div>
  );
};

// ─── Scanned MDF Job Card View ────────────────────────────────────────────────
const ScannedMDFJobCard = ({ 
  jobCard, 
  parsedIds, 
  machineList,
  selectedMachineId,
  onMachineSelect,
  machineData, 
  onStartMachine, 
  onStopMachine, 
  actionLoading, 
  onRescan,
  skipMachineIds = "",
  onOpenLogsModal = null,
  onOpenBypassModal = null,
  onPauseMachine = null,
  onResumeMachine = null,
  masterMachines = [],
  workingMachineId = ""
}) => {
  useTranslation();
  const cell = (label, value, labelStyle = {}, valueStyle = {}) => (
    <div className="responsive-cell" style={{ display: "flex", borderBottom: "1px solid #e2e8f0" }}>
      <div
        className="responsive-cell-label"
        style={{
          width: "38%",
          padding: "10px 14px",
          background: "#fff7ed",
          fontWeight: 700,
          color: "#c2410c",
          fontSize: 13,
          borderRight: "1px solid #e2e8f0",
          ...labelStyle,
        }}
      >
        {label}
      </div>
      <div
        className="responsive-cell-value"
        style={{
          flex: 1,
          padding: "10px 14px",
          color: "#1a202c",
          fontSize: 13,
          fontWeight: 500,
          ...valueStyle,
        }}
      >
        {value || "—"}
      </div>
    </div>
  );

  return (
    <div className="container-fluid" style={{ fontFamily: "Poppins, sans-serif" }}>
      {/* Header Banner */}
      <div
        className="responsive-banner"
        style={{
          background: "linear-gradient(135deg, #c2410c 0%, #ea580c 100%)",
          borderRadius: "12px 12px 0 0",
          padding: "18px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <div style={{ color: "#ffedd5", fontSize: 12, fontWeight: 600, letterSpacing: 1 }}>
            <FaCheckCircle style={{ marginRight: 6 }} />{tr("\n            MDF JOB CARD — SCAN SUCCESSFUL\n          ")}</div>
          <div style={{ color: "#fff", fontSize: 22, fontWeight: 700, marginTop: 4 }}>
            {jobCard.JobCardNo || "Job Card"}
          </div>
        </div>
        <button
          style={{
            background: "#1e293b",
            border: "none",
            color: "#fff",
            fontWeight: 600,
            fontSize: 14,
            padding: "10px 20px",
            borderRadius: "8px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
          onClick={onRescan}
        >
          <FaQrcode />{tr(" Scan Again\n        ")}</button>
      </div>

      {/* Details Container */}
      <div
        style={{
          border: "1px solid #e2e8f0",
          borderTop: "none",
          borderRadius: "0 0 12px 12px",
          overflow: "hidden",
          background: "#fff",
          boxShadow: "0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -1px rgba(0,0,0,0.06)",
        }}
      >
        {/* Job Card No Only */}
        <div>
          {cell("JOB CARD NO", jobCard.JobCardNo)}
        </div>

        <MachineSelectionAndControlBlock
          accentColor="#c2410c"
          jobCard={jobCard}
          parsedIds={parsedIds}
          machineList={machineList}
          selectedMachineId={selectedMachineId}
          onMachineSelect={onMachineSelect}
          machineData={machineData}
          onStartMachine={onStartMachine}
          onStopMachine={onStopMachine}
          actionLoading={actionLoading}
          skipMachineIds={skipMachineIds}
          onOpenLogsModal={onOpenLogsModal}
          onOpenBypassModal={onOpenBypassModal}
          onPauseMachine={onPauseMachine}
          onResumeMachine={onResumeMachine}
          masterMachines={masterMachines}
          workingMachineId={workingMachineId}
        />
      </div>
    </div>
  );
};

// ─── Selector ScannedJobCardView Component ─────────────────────────────────────
const ScannedJobCardView = ({ 
  jobCard, 
  parsedIds, 
  machineList,
  selectedMachineId,
  onMachineSelect,
  machineData, 
  onStartMachine, 
  onStopMachine, 
  actionLoading, 
  onRescan,
  skipMachineIds = "",
  onMinimize = null,
  sessionCount = 0,
  onOpenSwapModal = null,
  onOpenLogsModal = null,
  onOpenBypassModal = null,
  onPauseMachine = null,
  onResumeMachine = null,
  masterMachines = [],
  workingMachineId = ""
}) => {
  useTranslation();
  const cat = String(jobCard?.F_CategoryMaster || parsedIds?.F_CategoryMaster || "");
  
  const responsiveStyles = (
    <style>{`
      @media (max-width: 767px) {
        .responsive-banner {
          flex-direction: column !important;
          align-items: stretch !important;
          gap: 12px !important;
          text-align: center !important;
          padding: 16px !important;
        }
        .responsive-banner button {
          justify-content: center !important;
          width: 100% !important;
        }
        .responsive-grid-2 {
          grid-template-columns: 1fr !important;
        }
        .responsive-grid-3 {
          grid-template-columns: 1fr !important;
        }
        .responsive-border-r {
          border-right: none !important;
        }
        .responsive-cell {
          flex-direction: column !important;
          align-items: stretch !important;
        }
        .responsive-cell-label {
          width: 100% !important;
          border-right: none !important;
          border-bottom: 1px dashed #e2e8f0 !important;
          padding: 6px 12px !important;
        }
        .responsive-cell-value {
          padding: 6px 12px !important;
        }
      }
    `}</style>
  );

  let viewComponent = null;
  if (cat === "4" || cat === "16") {
    viewComponent = (
      <ScannedMetalJobCard
        jobCard={jobCard}
        parsedIds={parsedIds}
        machineList={machineList}
        selectedMachineId={selectedMachineId}
        onMachineSelect={onMachineSelect}
        machineData={machineData}
        onStartMachine={onStartMachine}
        onStopMachine={onStopMachine}
        actionLoading={actionLoading}
        onRescan={onRescan}
        skipMachineIds={skipMachineIds}
        onOpenLogsModal={onOpenLogsModal}
        onOpenBypassModal={onOpenBypassModal}
        onPauseMachine={onPauseMachine}
        onResumeMachine={onResumeMachine}
        masterMachines={masterMachines}
        workingMachineId={workingMachineId}
      />
    );
  } else if (cat === "5") {
    viewComponent = (
      <ScannedMDFJobCard
        jobCard={jobCard}
        parsedIds={parsedIds}
        machineList={machineList}
        selectedMachineId={selectedMachineId}
        onMachineSelect={onMachineSelect}
        machineData={machineData}
        onStartMachine={onStartMachine}
        onStopMachine={onStopMachine}
        actionLoading={actionLoading}
        onRescan={onRescan}
        skipMachineIds={skipMachineIds}
        onOpenLogsModal={onOpenLogsModal}
        onOpenBypassModal={onOpenBypassModal}
        onPauseMachine={onPauseMachine}
        onResumeMachine={onResumeMachine}
        masterMachines={masterMachines}
        workingMachineId={workingMachineId}
      />
    );
  } else {
    viewComponent = (
      <ScannedWoodJobCard
        jobCard={jobCard}
        parsedIds={parsedIds}
        machineList={machineList}
        selectedMachineId={selectedMachineId}
        onMachineSelect={onMachineSelect}
        machineData={machineData}
        onStartMachine={onStartMachine}
        onStopMachine={onStopMachine}
        actionLoading={actionLoading}
        onRescan={onRescan}
        skipMachineIds={skipMachineIds}
        onOpenLogsModal={onOpenLogsModal}
        onOpenBypassModal={onOpenBypassModal}
        onPauseMachine={onPauseMachine}
        onResumeMachine={onResumeMachine}
        masterMachines={masterMachines}
        workingMachineId={workingMachineId}
      />
    );
  }

  return (
    <>
      {responsiveStyles}

      {/* Minimize + Scan Another Banner */}
      {onMinimize && (
        <div style={{
          background: "linear-gradient(135deg, #0f172a, #1e293b)",
          borderBottom: "2px solid #34d399",
          padding: "10px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "10px"
        }}>
          <span style={{ color: "#94a3b8", fontSize: "12px", fontWeight: 600 }}>
            📋 {sessionCount}{tr(" session")}{sessionCount !== 1 ? "s" : ""}{tr(" queued — minimize to scan another\n          ")}</span>
          <button
            onClick={onMinimize}
            style={{
              background: "linear-gradient(135deg, #059669, #34d399)",
              color: "#fff",
              border: "none",
              borderRadius: "8px",
              padding: "8px 18px",
              fontSize: "13px",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              boxShadow: "0 2px 8px rgba(52,211,153,0.3)"
            }}
          >
            <FaMinusSquare />{tr("\n            Minimize & Scan Another\n          ")}</button>
        </div>
      )}

      {viewComponent}
    </>
  );
};

// ─── Main QR Scanner Component ─────────────────────────────────────────────────
const QRScanner = () => {
  useTranslation();
  const [lastScanned, setLastScanned] = useState(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [cameraFacingMode, setCameraFacingMode] = useState("environment"); // "environment" (rear autofocus) by default
  const cameraFacingModeRef = useRef("environment");
  const [manualInputVal, setManualInputVal] = useState("");

  // ── Multi-session state ───────────────────────────────────────────────────────
  const [scannedSessions, setScannedSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null); // which session is expanded
  const activeSession = useMemo(() => {
    return scannedSessions.find(s => s.id === activeSessionId) || null;
  }, [scannedSessions, activeSessionId]);
  const [bulkStartLoading, setBulkStartLoading] = useState(false);
  const [bulkStopLoading, setBulkStopLoading] = useState(false);

  // Legacy single-session state — kept for fetchJobCardData internals
  const [jobCardData, setJobCardData] = useState(null);
  const [machineData, setMachineData] = useState(null);
  const [machineList, setMachineList] = useState([]);
  const [selectedMachineId, setSelectedMachineId] = useState("");
  // ─────────────────────────────────────────────────────────────────────────────

  // ── Machine-First Lock Bar & Master Machines State ───────────────────────────
  const [masterMachines, setMasterMachines] = useState([]);
  const [masterMachinesLoading, setMasterMachinesLoading] = useState(false);
  const [workingMachineTypeFilter, setWorkingMachineTypeFilter] = useState("ALL");
  const [workingMachineId, setWorkingMachineId] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem("authUser") || "{}");
      return u?.machineMaster ? String(u.machineMaster) : "";
    } catch {
      return "";
    }
  });
  const workingMachineIdRef = useRef(workingMachineId);
  const masterMachinesRef = useRef([]);
  const scannedSessionsRef = useRef([]);

  useEffect(() => {
    workingMachineIdRef.current = workingMachineId;
  }, [workingMachineId]);

  useEffect(() => {
    masterMachinesRef.current = masterMachines;
  }, [masterMachines]);

  useEffect(() => {
    scannedSessionsRef.current = scannedSessions;
  }, [scannedSessions]);

  const isKioskLocked = useMemo(() => {
    try {
      const u = JSON.parse(localStorage.getItem("authUser") || "{}");
      return !!(u?.machineMaster);
    } catch {
      return false;
    }
  }, []);

  const fetchMasterMachines = useCallback(async () => {
    setMasterMachinesLoading(true);
    try {
      const headers = getAuthHeaders();
      const resp = await axios.get(
        `${API_WEB_URLS.BASE}${API_WEB_URLS.AVAILABLE_MACHINES}/0/token`,
        { headers }
      );
      const rawList =
        resp?.data?.Data?.response ||
        resp?.data?.data?.response ||
        resp?.data?.response ||
        resp?.data?.Data?.DataList ||
        [];
      const normalized = (Array.isArray(rawList) ? rawList : []).map((m) => {
        const rawId = m.ID ?? m.Id ?? m.F_MachineMaster;
        const rawType = Number(m.F_MachineTypeMaster || 1);
        return {
          ...m,
          ID: rawId,
          Name: m.Name || m.MachineName || `Machine #${rawId}`,
          MachineNo: m.MachineNo ?? m.SerialNo ?? "",
          F_MachineTypeMaster: rawType,
          MachineTypeName: m.MachineTypeName || (rawType === 4 ? "Metal" : "Wood"),
          EngagedJobCardNo: m.EngagedJobCardNo || "",
          ActiveRunningCount: Number(m.ActiveRunningCount || 0),
        };
      });
      setMasterMachines(normalized);
      masterMachinesRef.current = normalized;
    } catch (err) {
      console.warn("Failed to load available machines:", err);
    } finally {
      setMasterMachinesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMasterMachines();
  }, [fetchMasterMachines]);

  const handleSelectWorkingMachine = (newMachId) => {
    const cleanId = String(newMachId || "");
    setWorkingMachineId(cleanId);
    workingMachineIdRef.current = cleanId;

    if (!cleanId) {
      toast.info(tr("Working machine lock cleared. You can pick any machine per Job Card or lock another."));
      return;
    }

    const lockedMach = (masterMachinesRef.current || []).find((m) => String(m.ID) === cleanId);
    if (!lockedMach) return;

    const lockedType = Number(lockedMach.F_MachineTypeMaster || 1);
    const typeLabel = lockedType === 4 ? "Metal" : "Wood";
    toast.info(tr(`Working machine set to ${lockedMach.Name} (${typeLabel}). Scan 1 or more Job Cards!`));

    // Auto-bind any currently UNSTARTED queued sessions that match this machine's Category Type
    setScannedSessions((prev) =>
      prev.map((s) => {
        const isStarted = !!(s.machineData?.StartTime && String(s.machineData.StartTime).trim() !== "");
        if (isStarted) return s;
        const cardExpectedType = getExpectedMachineTypeForCard(s.jobCardData, s.parsedIds);
        if (cardExpectedType !== lockedType) return s;
        const binding = buildCardBindingForMasterMachine(lockedMach, s.machineList || []);
        return {
          ...s,
          selectedMachineId: binding.selectedMachineId,
          machineData: binding.machineData,
        };
      })
    );

    if (jobCardData && !activeSessionId) {
      const isStarted = !!(machineData?.StartTime && String(machineData.StartTime).trim() !== "");
      if (!isStarted && getExpectedMachineTypeForCard(jobCardData, parsedIds) === lockedType) {
        const binding = buildCardBindingForMasterMachine(lockedMach, machineList || []);
        setSelectedMachineId(binding.selectedMachineId);
        setMachineData(binding.machineData);
      }
    } else if (activeSession) {
      const isStarted = !!(activeSession.machineData?.StartTime && String(activeSession.machineData.StartTime).trim() !== "");
      if (!isStarted && getExpectedMachineTypeForCard(activeSession.jobCardData, activeSession.parsedIds) === lockedType) {
        const binding = buildCardBindingForMasterMachine(lockedMach, activeSession.machineList || []);
        setSelectedMachineId(binding.selectedMachineId);
        setMachineData(binding.machineData);
      }
    }
  };

  const [isLogsModalOpen, setIsLogsModalOpen] = useState(false);
  const [logsJobCard, setLogsJobCard] = useState(null);
  const [machineLogsList, setMachineLogsList] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);

  // ── Machine Bypass State (Rejection / Pre-sized Material) ─────────────────────
  const [isBypassModalOpen, setIsBypassModalOpen] = useState(false);
  const [bypassTargetMachine, setBypassTargetMachine] = useState(null);
  const [bypassSubmitLoading, setBypassSubmitLoading] = useState(false);

  // ── Machine Pause State (Duty Off / Shift End / Break) ────────────────────────
  const [isPauseModalOpen, setIsPauseModalOpen] = useState(false);
  const [pauseTargetMachine, setPauseTargetMachine] = useState(null);
  const [pauseSubmitLoading, setPauseSubmitLoading] = useState(false);
  const [bulkPauseLoading, setBulkPauseLoading] = useState(false);

  const bypassPrecedingMachines = useMemo(() => {
    if (!bypassTargetMachine) return [];
    const list = (activeSession?.machineList && activeSession.machineList.length > 0)
      ? activeSession.machineList
      : machineList;
    const targetMasterId = String(bypassTargetMachine.F_MachineMaster || bypassTargetMachine.MachineMasterId || bypassTargetMachine.ID);
    const targetIdx = list.findIndex(m => 
      String(m.F_MachineMaster || m.MachineMasterId || m.ID) === targetMasterId ||
      String(m.ID) === String(bypassTargetMachine.ID)
    );
    if (targetIdx <= 0) return [];
    return list.slice(0, targetIdx).filter(m => !m.StartTime || String(m.StartTime).trim() === "");
  }, [bypassTargetMachine, activeSession, machineList]);

  const handleOpenBypassModal = (targetMach = null) => {
    const isEvent = targetMach && (targetMach.nativeEvent || targetMach._reactName || targetMach.target || targetMach.stopPropagation);
    const mach = (!isEvent && targetMach) || machineData || activeSession?.machineData;
    if (!mach) return;
    setBypassTargetMachine(mach);
    setIsBypassModalOpen(true);
  };

  const handleCloseBypassModal = () => {
    setIsBypassModalOpen(false);
    setBypassTargetMachine(null);
  };

  const handleSubmitMachineBypass = async (reason) => {
    const mach = bypassTargetMachine || machineData || activeSession?.machineData;
    if (!mach) {
      alert(tr("Target machine is not selected."));
      return;
    }

    const jc = jobCardData || activeSession?.jobCardData;
    const jcId = jc?.ID || jc?.Id || mach.F_JobCardMaster || "0";
    const targetMachMasterId = mach.F_MachineMaster || mach.MachineMasterId || mach.MachineId || mach.ID || mach.Id;

    const parsedJcId = parseInt(jcId, 10);
    const parsedMachId = parseInt(targetMachMasterId, 10);

    if (!parsedJcId || isNaN(parsedJcId) || parsedJcId <= 0) {
      alert(tr("❌ Error: Valid Job Card ID could not be identified."));
      return;
    }
    if (!parsedMachId || isNaN(parsedMachId) || parsedMachId <= 0) {
      alert(tr("❌ Error: Valid Target Machine ID could not be identified."));
      return;
    }

    setBypassSubmitLoading(true);
    try {
      const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
      const userId = authUser?.id || authUser?.ID || "0";
      const userName = authUser?.name || authUser?.username || "Operator";
      const headers = getAuthHeaders();

      const vFormData = new FormData();
      vFormData.append("JobCardMasterId", parsedJcId);
      vFormData.append("F_JobCardMaster", parsedJcId);
      vFormData.append("TargetMachineMasterId", parsedMachId);
      vFormData.append("F_MachineMaster", parsedMachId);
      vFormData.append("MachineMasterId", parsedMachId);
      vFormData.append("Reason", reason || "Rejection Material Re-use (Scrap / Offcut Wood)");
      vFormData.append("UserName", userName);

      const res = await axios.post(
        `${API_WEB_URLS.BASE}${API_WEB_URLS.BYPASS_PRECEDING_MACHINES}/${userId}/token`,
        vFormData,
        { headers }
      );

      if (res?.data?.Success || res?.data?.success || res?.status === 200) {
        const bypassedCount = res?.data?.BypassedCount ?? (res?.data?.bypassedCount ?? 0);
        const nowIso = new Date().toISOString();

        // Target machine in current machine list
        const currentList = (activeSession?.machineList && activeSession.machineList.length > 0)
          ? activeSession.machineList
          : machineList;

        const targetIdx = currentList.findIndex(m => 
          String(m.F_MachineMaster || m.MachineMasterId || m.ID) === String(targetMachMasterId) ||
          String(m.ID) === String(mach.ID)
        );

        const updateBypassedItem = (m, idx) => {
          if (targetIdx > 0 && idx >= 0 && idx < targetIdx && (!m.StartTime || String(m.StartTime).trim() === "")) {
            return {
              ...m,
              StartTime: nowIso,
              EndTime: nowIso,
              IsBypassed: 1,
              BypassReason: reason,
              UserName: `BYPASS: ${userName}`
            };
          }
          return m;
        };

        const updatedList = currentList.map(updateBypassedItem);

        // Update single state
        setMachineList(updatedList);
        const updatedTargetMach = updatedList[targetIdx] || mach;
        setMachineData(updatedTargetMach);

        // Update active session state if multi-session active
        if (activeSessionId) {
          setScannedSessions(prev => prev.map(s => {
            if (s.id === activeSessionId) {
              const sTargetIdx = (s.machineList || []).findIndex(m => 
                String(m.F_MachineMaster || m.MachineMasterId || m.ID) === String(targetMachMasterId) ||
                String(m.ID) === String(mach.ID)
              );
              const sUpdatedList = (s.machineList || []).map((m, idx) => {
                if (sTargetIdx > 0 && idx >= 0 && idx < sTargetIdx && (!m.StartTime || String(m.StartTime).trim() === "")) {
                  return {
                    ...m,
                    StartTime: nowIso,
                    EndTime: nowIso,
                    IsBypassed: 1,
                    BypassReason: reason,
                    UserName: `BYPASS: ${userName}`
                  };
                }
                return m;
              });

              return {
                ...s,
                machineList: sUpdatedList,
                machineData: sUpdatedList[sTargetIdx] || s.machineData
              };
            }
            return s;
          }));
        }

        alert(`✅ Successfully bypassed ${bypassedCount} preceding machine(s) for rejection material! You can now start ${mach.MachineName || "the target machine"}.`);
        setIsBypassModalOpen(false);
        setBypassTargetMachine(null);
      } else {
        alert(res?.data?.Message || "Failed to bypass preceding machines.");
      }
    } catch (err) {
      console.error("Machine bypass error:", err);
      const errMsg = err?.response?.data?.Message || err?.response?.data?.message || err?.message || "Failed to bypass preceding machines.";
      alert(`❌ Error: ${errMsg}`);
    } finally {
      setBypassSubmitLoading(false);
    }
  };

  // ── Machine Pause Handlers (Shift End / Duty Off / Breaks) ────────────────────
  const handleOpenPauseModal = (targetMach = null) => {
    const isEvent = targetMach && (targetMach.nativeEvent || targetMach._reactName || targetMach.target || targetMach.stopPropagation);
    const mach = (!isEvent && targetMach) || machineData || activeSession?.machineData;
    if (!mach) return;
    setPauseTargetMachine(mach);
    setIsPauseModalOpen(true);
  };

  const handleClosePauseModal = () => {
    setIsPauseModalOpen(false);
    setPauseTargetMachine(null);
  };

  const handleConfirmPauseMachine = async (reason) => {
    const mach = pauseTargetMachine || machineData || activeSession?.machineData;
    if (!mach) {
      alert(tr("No machine selected to pause."));
      return;
    }
    const jc = jobCardData || activeSession?.jobCardData;
    const jcId = jc?.ID || jc?.Id || mach.F_JobCardMaster || "0";
    const machMasterId = mach.F_MachineMaster || mach.MachineMasterId || mach.MachineId || mach.ID || mach.Id;

    const parsedJcId = parseInt(jcId, 10);
    const parsedMachId = parseInt(machMasterId, 10);

    if (!parsedJcId || isNaN(parsedJcId) || parsedJcId <= 0) {
      alert(tr("❌ Error: Valid Job Card ID could not be identified."));
      return;
    }
    if (!parsedMachId || isNaN(parsedMachId) || parsedMachId <= 0) {
      alert(tr("❌ Error: Valid Machine ID could not be identified."));
      return;
    }

    setPauseSubmitLoading(true);
    try {
      const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
      const userId = authUser?.id || authUser?.ID || "0";
      const userName = authUser?.name || authUser?.username || "Operator";
      const headers = getAuthHeaders();

      const vFormData = new FormData();
      vFormData.append("JobCardMasterId", parsedJcId);
      vFormData.append("F_JobCardMaster", parsedJcId);
      vFormData.append("MachineMasterId", parsedMachId);
      vFormData.append("F_MachineMaster", parsedMachId);
      vFormData.append("Reason", reason || "Shift End / Duty Off");
      vFormData.append("UserName", userName);

      const res = await axios.post(
        `${API_WEB_URLS.BASE}${API_WEB_URLS.PAUSE_MACHINE}/${userId}/token`,
        vFormData,
        { headers }
      );

      if (res?.data?.Success || res?.data?.success || res?.status === 200) {
        const nowIso = new Date().toISOString();
        const updatedMach = {
          ...mach,
          IsPaused: 1,
          CurrentPauseStartTime: nowIso,
          CurrentPauseReason: reason || "Shift End / Duty Off",
          PausedByUserName: userName
        };

        setMachineData(updatedMach);
        setMachineList(prevList => prevList.map(m =>
          (String(m.F_MachineMaster || m.ID) === String(machMasterId) || String(m.ID) === String(mach.ID))
            ? { ...m, ...updatedMach }
            : m
        ));

        if (activeSessionId) {
          setScannedSessions(prev => prev.map(s => {
            if (s.id === activeSessionId) {
              return {
                ...s,
                machineData: updatedMach,
                machineList: (s.machineList || []).map(m =>
                  (String(m.F_MachineMaster || m.ID) === String(machMasterId) || String(m.ID) === String(mach.ID))
                    ? { ...m, ...updatedMach }
                    : m
                )
              };
            }
            return s;
          }));
        }

        handleClosePauseModal();
        alert(tr("Machine operation paused successfully! It will not count as running overnight."));
      } else {
        alert(res?.data?.Message || res?.data?.message || "Failed to pause machine.");
      }
    } catch (err) {
      console.error("Error pausing machine:", err);
      const errMsg = err?.response?.data?.Message || err?.response?.data?.message || err?.message || "Failed to pause machine.";
      alert(`❌ Error: ${errMsg}`);
    } finally {
      setPauseSubmitLoading(false);
    }
  };

  const handleResumeMachine = async (targetMach = null) => {
    const isEvent = targetMach && (targetMach.nativeEvent || targetMach._reactName || targetMach.target || targetMach.stopPropagation);
    const mach = (!isEvent && targetMach) || machineData || activeSession?.machineData;
    if (!mach || actionLoading) return;

    const jc = jobCardData || activeSession?.jobCardData;
    const jcId = jc?.ID || jc?.Id || mach.F_JobCardMaster || "0";
    const machMasterId = mach.F_MachineMaster || mach.MachineMasterId || mach.MachineId || mach.ID || mach.Id;

    const parsedJcId = parseInt(jcId, 10);
    const parsedMachId = parseInt(machMasterId, 10);

    if (!parsedJcId || isNaN(parsedJcId) || parsedJcId <= 0) {
      alert(tr("❌ Error: Valid Job Card ID could not be identified."));
      return;
    }
    if (!parsedMachId || isNaN(parsedMachId) || parsedMachId <= 0) {
      alert(tr("❌ Error: Valid Machine ID could not be identified."));
      return;
    }

    if (!window.confirm(`Resume work on ${mach.MachineName || "this machine"} for Job Card ${jc?.JobCardNo || ""}?`)) {
      return;
    }

    setActionLoading(true);
    try {
      const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
      const userId = authUser?.id || authUser?.ID || "0";
      const userName = authUser?.name || authUser?.username || "Operator";
      const headers = getAuthHeaders();

      const vFormData = new FormData();
      vFormData.append("JobCardMasterId", parsedJcId);
      vFormData.append("F_JobCardMaster", parsedJcId);
      vFormData.append("MachineMasterId", parsedMachId);
      vFormData.append("F_MachineMaster", parsedMachId);
      vFormData.append("UserName", userName);

      const res = await axios.post(
        `${API_WEB_URLS.BASE}${API_WEB_URLS.RESUME_MACHINE}/${userId}/token`,
        vFormData,
        { headers }
      );

      if (res?.data?.Success || res?.data?.success || res?.status === 200) {
        const addedMins = res?.data?.Data?.Response?.AddedPauseMinutes || 0;
        const currentTotal = Number(mach.TotalPauseTime) || 0;

        const updatedMach = {
          ...mach,
          IsPaused: 0,
          CurrentPauseStartTime: null,
          CurrentPauseReason: null,
          TotalPauseTime: currentTotal + addedMins
        };

        setMachineData(updatedMach);
        setMachineList(prevList => prevList.map(m =>
          (String(m.F_MachineMaster || m.ID) === String(machMasterId) || String(m.ID) === String(mach.ID))
            ? { ...m, ...updatedMach }
            : m
        ));

        if (activeSessionId) {
          setScannedSessions(prev => prev.map(s => {
            if (s.id === activeSessionId) {
              return {
                ...s,
                machineData: updatedMach,
                machineList: (s.machineList || []).map(m =>
                  (String(m.F_MachineMaster || m.ID) === String(machMasterId) || String(m.ID) === String(mach.ID))
                    ? { ...m, ...updatedMach }
                    : m
                )
              };
            }
            return s;
          }));
        }

        alert(tr("Machine resumed successfully! Active runtime timer restarted."));
      } else {
        alert(res?.data?.Message || res?.data?.message || "Failed to resume machine.");
      }
    } catch (err) {
      console.error("Error resuming machine:", err);
      const errMsg = err?.response?.data?.Message || err?.response?.data?.message || err?.message || "Failed to resume machine.";
      alert(`❌ Error: ${errMsg}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkPauseAll = async () => {
    const unpausedRunning = scannedSessions.filter(s => {
      if (!s.machineData) return false;
      const isStarted = !!(s.machineData.StartTime && String(s.machineData.StartTime).trim() !== "");
      const isStopped = !!(s.machineData.EndTime && String(s.machineData.EndTime).trim() !== "");
      const isPaused = !!(s.machineData.IsPaused === 1 || s.machineData.IsPaused === true || s.machineData.IsPaused === "1");
      return isStarted && !isStopped && !isPaused;
    });

    if (unpausedRunning.length === 0) return;

    if (!window.confirm(`Pause all ${unpausedRunning.length} active running machines for Shift End / Duty Off?`)) {
      return;
    }

    setBulkPauseLoading(true);
    try {
      const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
      const userId = authUser?.id || authUser?.ID || "0";
      const userName = authUser?.name || authUser?.username || "Operator";
      const headers = getAuthHeaders();
      const nowIso = new Date().toISOString();

      for (const s of unpausedRunning) {
        const jcId = s.jobCardData?.ID || s.jobCardData?.Id || s.machineData?.F_JobCardMaster || "0";
        const machMasterId = s.machineData?.F_MachineMaster || s.machineData?.MachineMasterId || s.machineData?.ID;
        if (jcId && machMasterId) {
          try {
            const vFormData = new FormData();
            vFormData.append("JobCardMasterId", parseInt(jcId, 10));
            vFormData.append("MachineMasterId", parseInt(machMasterId, 10));
            vFormData.append("Reason", "Shift End / Duty Off");
            vFormData.append("UserName", userName);

            await axios.post(
              `${API_WEB_URLS.BASE}${API_WEB_URLS.PAUSE_MACHINE}/${userId}/token`,
              vFormData,
              { headers }
            );
          } catch (e) {
            console.error("Bulk pause error for session", s.id, e);
          }
        }
      }

      setScannedSessions(prev => prev.map(s => {
        const isTarget = unpausedRunning.some(ur => ur.id === s.id);
        if (isTarget && s.machineData) {
          return {
            ...s,
            machineData: {
              ...s.machineData,
              IsPaused: 1,
              CurrentPauseStartTime: nowIso,
              CurrentPauseReason: "Shift End / Duty Off",
              PausedByUserName: userName
            }
          };
        }
        return s;
      }));

      if (machineData && (!machineData.EndTime) && machineData.StartTime) {
        setMachineData(prev => ({
          ...prev,
          IsPaused: 1,
          CurrentPauseStartTime: nowIso,
          CurrentPauseReason: "Shift End / Duty Off",
          PausedByUserName: userName
        }));
      }

      alert(`Successfully paused ${unpausedRunning.length} active machine(s) for Shift End!`);
    } catch (err) {
      console.error("Bulk pause error:", err);
      alert("Error while pausing machines: " + (err.message || err));
    } finally {
      setBulkPauseLoading(false);
    }
  };

  const handleOpenLogsModal = async (jc) => {
    const targetJc = jc || (activeSession ? activeSession.jobCardData : null) || jobCardData;
    const jcId =
      targetJc?.ID ??
      targetJc?.Id ??
      targetJc?.F_JobCardMaster ??
      targetJc?.JobCardMasterId ??
      targetJc?.JobCardId ??
      targetJc?.JobCardNo ??
      jobCardData?.ID ??
      jobCardData?.Id ??
      parsedIds?.F_JobCardMaster ??
      "0";

    if (!jcId || String(jcId).trim() === "0" || String(jcId).trim() === "") {
      alert(tr("Job Card details not found."));
      return;
    }

    setLogsJobCard(targetJc || jobCardData);
    setIsLogsModalOpen(true);
    setLogsLoading(true);

    try {
      const headers = getAuthHeaders();
      const res = await axios.get(
        `${API_WEB_URLS.BASE}JobCardMachineSwap/GetMachineChangeLogs/0/token/${encodeURIComponent(String(jcId).trim())}`,
        { headers }
      );
      const logs =
        res?.data?.Data?.response ||
        res?.data?.data?.response ||
        res?.data?.response ||
        res?.data?.Data?.DataList ||
        res?.data?.dataList ||
        res?.data?.Data ||
        res?.data?.data ||
        res?.data ||
        [];
      setMachineLogsList(Array.isArray(logs) ? logs : []);
    } catch (err) {
      console.error("Failed to load machine change logs:", err);
      setMachineLogsList([]);
    } finally {
      setLogsLoading(false);
    }
  };

  const handleCloseLogsModal = () => {
    setIsLogsModalOpen(false);
    setLogsJobCard(null);
  };

  const [fetchLoading, setFetchLoading] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [parsedIds, setParsedIds] = useState(null);
  const [scanMode, setScanMode] = useState("camera"); // "camera" | "file"
  const [actionLoading, setActionLoading] = useState(false);
  const [skipMachineIds, setSkipMachineIds] = useState("");
  const skipMachineIdsRef = useRef(""); // ref to avoid stale closure in callbacks
  const fileInputRef = useRef(null);

  const qrCodeRef = useRef(null);
  const isCameraActiveRef = useRef(false);
  const isScanningRef = useRef(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const API_URL_JOBCARD   = "GetJobCard/0/token";
  const API_URL_JOBCARDL  = "GetJobCardL/0/token";

  // Helper to format date to SQL server format YYYY-MM-DDTHH:mm:ss (SSMS format)
  const getFormattedDateTime = () => {
    const date = new Date();
    const pad = (num) => String(num).padStart(2, "0");
    
    const yyyy = date.getFullYear();
    const mm = pad(date.getMonth() + 1);
    const dd = pad(date.getDate());
    const hh = pad(date.getHours());
    const min = pad(date.getMinutes());
    const ss = pad(date.getSeconds());
    
    return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}`;
  };

  // ── Session helpers ───────────────────────────────────────────────────────────

  /** Resolve binding for a session machine selector value (planned row ID or ALT:<masterId>) */
  const resolveSelectionValue = (valueStr, cardMachineList = []) => {
    const val = String(valueStr || "");
    if (!val) return { selectedMachineId: "", machineData: null };
    if (val.startsWith("ALT:")) {
      const mId = val.slice(4);
      const masterMach = (masterMachinesRef.current || []).find((m) => String(m.ID) === mId);
      if (masterMach) {
        return buildCardBindingForMasterMachine(masterMach, cardMachineList);
      }
    }
    const matched = (cardMachineList || []).find((m) => String(m.ID) === val);
    if (!matched) return { selectedMachineId: val, machineData: null };
    const preview = computeSwitchPreviewForMachine(
      { ID: matched.F_MachineMaster, Name: matched.MachineName },
      cardMachineList
    );
    return {
      selectedMachineId: String(matched.ID),
      machineData: {
        ...matched,
        _targetMachineMasterId: Number(matched.F_MachineMaster),
        _switchPreview: preview,
      },
    };
  };

  /** Per-session machine select */
  const handleMachineSelectForSession = (sessionId, machineId) => {
    const sess = scannedSessions.find((s) => s.id === sessionId);
    const resolved = resolveSelectionValue(machineId, sess?.machineList || []);
    setScannedSessions((prev) =>
      prev.map((s) =>
        s.id !== sessionId
          ? s
          : { ...s, selectedMachineId: resolved.selectedMachineId, machineData: resolved.machineData }
      )
    );
    if (sessionId === activeSessionId) {
      setSelectedMachineId(resolved.selectedMachineId);
      setMachineData(resolved.machineData);
    }
  };

  /** Minimize current active session and restart camera for next scan */
  const handleMinimizeAndScanAnother = (sessionId) => {
    setScannedSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, isMinimized: true } : s))
    );
    setActiveSessionId(null);
    setJobCardData(null);
    setMachineData(null);
    setMachineList([]);
    setSelectedMachineId("");
    setParsedIds(null);
    setFetchError(null);
    setLastScanned(null);
    startCamera(true);
  };

  /** Expand a minimized session */
  const handleExpandSession = (sessionId) => {
    const session = scannedSessions.find((s) => s.id === sessionId);
    if (!session) return;
    if (isCameraActiveRef.current) {
      stopCamera();
    }
    setScannedSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, isMinimized: false } : s))
    );
    setActiveSessionId(sessionId);
    setJobCardData(session.jobCardData);
    setMachineData(session.machineData);
    setMachineList(session.machineList);
    setSelectedMachineId(session.selectedMachineId);
    setParsedIds(session.parsedIds);
  };

  /** Remove a session */
  const handleRemoveSession = (sessionId) => {
    setScannedSessions((prev) => prev.filter((s) => s.id !== sessionId));
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
      setJobCardData(null);
      setMachineData(null);
      setMachineList([]);
      setSelectedMachineId("");
      setParsedIds(null);
    }
  };

  /** Start all queued pending sessions atomically on the same Working Machine (Batch Auto-Switch + Sequence Skip) */
  const handleBulkStartAll = async () => {
    const pendingSessions = scannedSessions.filter(
      (s) => s.machineData && (!s.machineData.StartTime || String(s.machineData.StartTime).trim() === "")
    );

    if (pendingSessions.length === 0) {
      toast.warning(tr("No pending Job Cards to start."));
      return;
    }

    const firstTargetMasterId = Number(
      pendingSessions[0].machineData?._targetMachineMasterId ||
      pendingSessions[0].machineData?.F_MachineMaster ||
      workingMachineIdRef.current ||
      0
    );

    if (!firstTargetMasterId) {
      toast.error(tr("Please select a Working Machine before starting."));
      return;
    }

    const allTargetSameMachine = pendingSessions.every((s) => {
      const tId = Number(s.machineData?._targetMachineMasterId || s.machineData?.F_MachineMaster || 0);
      return tId === firstTargetMasterId;
    });

    if (!allTargetSameMachine) {
      toast.error(tr("All queued Job Cards must share the same Working Machine to Start All together."));
      return;
    }

    setBulkStartLoading(true);
    try {
      const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
      const userId = authUser?.id || authUser?.ID || "0";
      const userName = authUser?.name || authUser?.username || authUser?.fullName || "Operator";
      const nowStr = getFormattedDateTime();
      const headers = getAuthHeaders();

      const jcIds = pendingSessions
        .map((s) => Number(s.jobCardData?.ID || s.machineData?.F_JobCardMaster || s.parsedIds?.F_JobCardMaster || 0))
        .filter((id) => id > 0);

      const res = await axios.post(
        `${API_WEB_URLS.BASE}${API_WEB_URLS.BATCH_START_WITH_AUTO_SWITCH}/${userId}/token`,
        {
          TargetMachineMasterId: firstTargetMasterId,
          JobCardMasterIds: jcIds,
          StartDate: nowStr,
          UserName: userName,
          SourceMode: "MACHINE_FIRST_BATCH",
        },
        { headers }
      );

      const data = res?.data?.Data || res?.data?.data || {};
      const itemResults = data.Results || data.results || [];
      const startedCount = data.StartedCount ?? data.startedCount ?? 0;
      const altCount = data.AlternateSwitchCount ?? data.alternateSwitchCount ?? 0;
      const skipCount = data.SequenceSkipCount ?? data.sequenceSkipCount ?? 0;
      const failedCount = data.FailedCount ?? data.failedCount ?? 0;

      // Update local session states from batch response
      setScannedSessions((prev) =>
        prev.map((s) => {
          const jcId = Number(s.jobCardData?.ID || s.machineData?.F_JobCardMaster || 0);
          const item = itemResults.find((r) => Number(r.JobCardMasterId ?? r.jobCardMasterId) === jcId);
          if (!item || Number(item.ReturnCode ?? item.returnCode) <= 0) return s;
          const newLineId = item.JobCardLineId ?? item.jobCardLineId;
          const updatedMach = {
            ...s.machineData,
            ID: newLineId || s.machineData.ID,
            F_MachineMaster: firstTargetMasterId,
            StartTime: nowStr,
            StartDate: nowStr,
            _isAlternateSelection: false,
          };
          return {
            ...s,
            selectedMachineId: String(newLineId || s.selectedMachineId),
            machineData: updatedMach,
            machineList: (s.machineList || []).map((m) =>
              String(m.ID) === String(newLineId)
                ? { ...m, F_MachineMaster: firstTargetMasterId, MachineName: updatedMach.MachineName, StartTime: nowStr, StartDate: nowStr }
                : m
            ),
          };
        })
      );

      // Keep all started sessions + active view synced with DB (auto-done preceding steps) & refresh master machine states
      const sessionsToRefresh = pendingSessions.filter((s) => s?.parsedIds);
      await Promise.all(sessionsToRefresh.map((s) => fetchJobCardData(s.parsedIds, true)));
      if (activeSessionId) {
        const activeSess = scannedSessions.find((s) => s.id === activeSessionId);
        if (activeSess?.parsedIds && !sessionsToRefresh.some((s) => s.id === activeSess.id)) {
          await fetchJobCardData(activeSess.parsedIds, true);
        }
      }
      fetchMasterMachines();

      const summaryText = res?.data?.Message || `Started ${startedCount} Job Card(s).`;
      if (failedCount > 0 || altCount > 0 || skipCount > 0) {
        toast.warning(tr(summaryText), { autoClose: 5500 });
      } else {
        toast.success(tr(summaryText));
      }
    } catch (err) {
      console.error("Batch Start With Auto-Switch error:", err);
      const errMsg =
        err?.response?.data?.Message ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to start queued Job Cards.";
      toast.error(tr(errMsg), { autoClose: 5500 });
    } finally {
      setBulkStartLoading(false);
    }
  };

  /** Stop all sessions that are currently running (have StartTime but no EndTime) */
  const handleBulkStopAll = async () => {
    const runningSessions = scannedSessions.filter(s => {
      if (!s.machineData) return false;
      const isStarted = !!(s.machineData.StartTime && String(s.machineData.StartTime).trim() !== "");
      const isStopped = !!(s.machineData.EndTime && String(s.machineData.EndTime).trim() !== "");
      return isStarted && !isStopped;
    });

    if (runningSessions.length === 0) {
      toast.warning(tr("No running machines to stop."));
      return;
    }

    setBulkStopLoading(true);
    const failedLabels = [];
    let stoppedCount = 0;

    for (const session of runningSessions) {
      const mach = session.machineData;
      try {
        const nowStr = getFormattedDateTime();
        const vFormData = new FormData();
        vFormData.append("F_JobCardMaster", mach.F_JobCardMaster || session.jobCardData?.ID || session.parsedIds?.F_JobCardMaster || "");
        vFormData.append("F_MachineMaster", mach.F_MachineMaster || session.parsedIds?.F_MachineMaster || session.selectedMachineId || "");
        vFormData.append("NewDate", nowStr);
        vFormData.append("Type", "2");

        await Fn_AddEditData(
          dispatch,
          () => {},
          { arguList: { id: 0, formData: vFormData } },
          "UpdateTransferDateByJobCard/0/token",
          true,
          "Id",
          () => {},
          "#"
        );

        const updatedMach = { ...mach, EndTime: nowStr, EndDate: nowStr };
        setScannedSessions(prev => prev.map(s =>
          s.id === session.id
            ? { ...s, machineData: updatedMach, machineList: s.machineList.map(m => String(m.ID) === String(mach.ID) ? updatedMach : m) }
            : s
        ));

        if (activeSessionId === session.id) {
          setMachineData(updatedMach);
          setMachineList(prev => prev.map(m => String(m.ID) === String(mach.ID) ? updatedMach : m));
        }

        stoppedCount++;
      } catch (err) {
        failedLabels.push(session.label);
      }
    }

    setBulkStopLoading(false);
    fetchMasterMachines();

    if (failedLabels.length > 0) {
      toast.warning(tr(`Stopped ${stoppedCount} machine(s); failed: ${failedLabels.join(", ")}`));
    } else {
      toast.success(tr(`Stopped ${stoppedCount} machine(s).`));
    }
  };

  // Legacy single-session machine select (used when no multi-session active)
  const handleMachineSelect = (machineId) => {
    if (activeSessionId) {
      handleMachineSelectForSession(activeSessionId, machineId);
    } else {
      const resolved = resolveSelectionValue(machineId, machineList);
      setSelectedMachineId(resolved.selectedMachineId);
      setMachineData(resolved.machineData);
    }
  };

  const handleStartMachine = async () => {
    const activeMach = activeSession ? activeSession.machineData : machineData;
    const activeJc = activeSession ? activeSession.jobCardData : jobCardData;
    const activeParsed = activeSession ? activeSession.parsedIds : parsedIds;
    if (!activeMach || actionLoading) return;

    const jcMasterId = Number(activeJc?.ID || activeMach.F_JobCardMaster || activeParsed?.F_JobCardMaster || 0);
    const targetMachMasterId = Number(
      activeMach._targetMachineMasterId ||
      activeMach.F_MachineMaster ||
      workingMachineIdRef.current ||
      0
    );

    if (!jcMasterId || !targetMachMasterId) {
      toast.error(tr("Valid Job Card and Target Machine are required."));
      return;
    }

    setActionLoading(true);
    try {
      const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
      const userId = authUser?.id || authUser?.ID || "0";
      const userName = authUser?.name || authUser?.username || authUser?.fullName || "Operator";
      const nowStr = getFormattedDateTime();
      const headers = getAuthHeaders();

      const res = await axios.post(
        `${API_WEB_URLS.BASE}${API_WEB_URLS.START_WITH_AUTO_SWITCH}/${userId}/token`,
        {
          F_JobCardMaster: jcMasterId,
          TargetMachineMasterId: targetMachMasterId,
          StartDate: nowStr,
          UserName: userName,
          SourceMode: "MACHINE_FIRST_SINGLE",
        },
        { headers }
      );

      const d = res?.data?.Data || res?.data?.data || {};
      const newLineId = d.JobCardLineId ?? d.jobCardLineId ?? activeMach.ID;
      const switchType = d.SwitchType ?? d.switchType ?? null;
      const serverMsg = res?.data?.Message || "Machine started successfully!";

      const updatedData = {
        ...activeMach,
        ID: newLineId || activeMach.ID,
        F_MachineMaster: targetMachMasterId,
        StartTime: nowStr,
        StartDate: nowStr,
        _isAlternateSelection: false,
      };
      setMachineData(updatedData);
      setSelectedMachineId(String(newLineId || selectedMachineId));

      if (activeParsed) {
        await fetchJobCardData(activeParsed, true);
      }
      fetchMasterMachines();

      if (switchType === "ALTERNATE_MACHINE" || switchType === "SEQUENCE_SKIP") {
        toast.warning(tr(serverMsg), { autoClose: 5000 });
      } else {
        toast.success(tr(serverMsg));
      }
    } catch (err) {
      console.error("Error starting machine:", err);
      const errMsg =
        err?.response?.data?.Message ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to start machine. Please try again.";
      toast.error(tr(errMsg), { autoClose: 5000 });
    } finally {
      setActionLoading(false);
    }
  };

  const handleStopMachine = async () => {
    const activeMach = activeSession ? activeSession.machineData : machineData;
    const activeJc = activeSession ? activeSession.jobCardData : jobCardData;
    const activeParsed = activeSession ? activeSession.parsedIds : parsedIds;
    if (!activeMach || actionLoading) return;

    setActionLoading(true);
    try {
      const nowStr = getFormattedDateTime();
      const vFormData = new FormData();
      vFormData.append("F_JobCardMaster", activeMach.F_JobCardMaster || activeJc?.ID || activeParsed?.F_JobCardMaster || "");
      vFormData.append("F_MachineMaster", activeMach.F_MachineMaster || activeParsed?.F_MachineMaster || selectedMachineId || "");
      vFormData.append("NewDate", nowStr);
      vFormData.append("Type", "2");

      await Fn_AddEditData(
        dispatch,
        () => {},
        { arguList: { id: 0, formData: vFormData } },
        "UpdateTransferDateByJobCard/0/token",
        true,
        "Id",
        () => {},
        "#"
      );

      const updatedData = {
        ...activeMach,
        EndTime: nowStr,
        EndDate: nowStr
      };
      setMachineData(updatedData);
      setMachineList(prevList => prevList.map(m =>
        String(m.ID) === String(activeMach.ID) ? updatedData : m
      ));
      if (activeSessionId) {
        setScannedSessions(prev => prev.map(s =>
          s.id === activeSessionId
            ? { ...s, machineData: updatedData, machineList: s.machineList.map(m => String(m.ID) === String(activeMach.ID) ? updatedData : m) }
            : s
        ));
      }

      fetchMasterMachines();
      toast.success(tr("Machine stopped successfully!"));
    } catch (err) {
      console.error("Error stopping machine:", err);
      const errMsg =
        err?.response?.data?.Message ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to stop machine. Please try again.";
      toast.error(tr(errMsg));
    } finally {
      setActionLoading(false);
    }
  };

  // Initialize the Html5Qrcode scanner instance once on component mount with native hardware barcode detector
  useEffect(() => {
    try {
      qrCodeRef.current = new Html5Qrcode("reader", {
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false
      });
    } catch (e) {
      console.warn("Html5Qrcode init error:", e);
    }

    return () => {
      if (qrCodeRef.current) {
        try {
          if (isCameraActiveRef.current) {
            qrCodeRef.current.stop().catch(() => {});
          }
        } catch (e) {}
      }
    };
  }, []);

  // Copy to clipboard helper
  const handleCopy = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  // Fetch job card + machine data from scanned IDs
  const fetchJobCardData = useCallback(async (ids, isSilent = false) => {
    if (!ids) return;
    if (!isSilent) {
      setFetchLoading(true);
      setFetchError(null);
      setJobCardData(null);
      setMachineData(null);
      setMachineList([]);
      setSelectedMachineId("");
    }

    try {
      // When searching by exact JobCardMaster ID, JobCardNo, or component ID, pass "" for Categories
      // so all categories (W, SA, SSA, M, MD, J, SM) are eligible and legacy printed slips with
      // an incorrect category ID still resolve accurately to the matching component/card.
      const hasUniqueHint = Boolean(ids.F_JobCardMaster || ids.JobCardNo || ids.F_ComponentsMaster);
      const queryCategory = hasUniqueHint ? "" : (ids.F_CategoryMaster || "");

      let vformData = new FormData();
      vformData.append("F_ContainerMasterL", ids.F_ContainerMasterL || "0");
      vformData.append("Categories",         queryCategory);
      vformData.append("F_ItemMaster",        ids.F_ItemMaster || "0");
      if (ids.F_JobCardMaster) {
        vformData.append("F_JobCardMaster",   ids.F_JobCardMaster);
      }
      if (ids.JobCardNo) {
        vformData.append("JobCardNo",         ids.JobCardNo);
      }

      let jobCards = [];
      try {
        jobCards = await Fn_GetReport(
          dispatch,
          (data) => { jobCards = data; },
          "tenderData",
          API_URL_JOBCARD,
          { arguList: { id: 0, formData: vformData } },
          true
        );
      } catch (e) { /* no job cards */ }

      // Strict priority resolution across all job card types (never falls back blindly to jobCards[0]):
      // 1. Exact JobCardMaster.ID (new 6-part QR prints)
      // 2. Exact JobCardNo (manual search / Barcode gun / 6-part JobCardNo)
      // 3. Exact Component + Category match
      // 4. Component match across any category (rescues legacy 4-part slips with wrong category)
      // 5. Category-only match when no component/card identifier is present
      const norm = (v) => String(v ?? "").trim().toUpperCase();
      const matchingCard = Array.isArray(jobCards)
        ? (ids.F_JobCardMaster
            ? jobCards.find((c) => String(c.ID) === String(ids.F_JobCardMaster))
            : null) ||
          (ids.JobCardNo
            ? jobCards.find((c) => norm(c.JobCardNo) === norm(ids.JobCardNo))
            : null) ||
          (ids.F_ComponentsMaster && ids.F_CategoryMaster
            ? jobCards.find(
                (c) =>
                  String(c.F_ComponentsMaster) === String(ids.F_ComponentsMaster) &&
                  String(c.F_CategoryMaster) === String(ids.F_CategoryMaster)
              )
            : null) ||
          (ids.F_ComponentsMaster
            ? jobCards.find((c) => String(c.F_ComponentsMaster) === String(ids.F_ComponentsMaster))
            : null) ||
          (!ids.F_ComponentsMaster && !ids.JobCardNo && !ids.F_JobCardMaster && ids.F_CategoryMaster
            ? jobCards.find((c) => String(c.F_CategoryMaster) === String(ids.F_CategoryMaster))
            : null)
        : null;

      setJobCardData(matchingCard || null);

      let machines = [];
      const resolvedContainerL = matchingCard?.F_ContainerMasterL || ids.F_ContainerMasterL || "";
      const resolvedItem = matchingCard?.F_ItemMaster || ids.F_ItemMaster || "";
      const resolvedComponent = matchingCard?.F_ComponentsMaster || ids.F_ComponentsMaster || "";
      const effectiveCategory = matchingCard?.F_CategoryMaster || ids.F_CategoryMaster || "";
      const updatedParsedIds = {
        ...ids,
        F_ContainerMasterL: resolvedContainerL,
        F_ItemMaster: resolvedItem,
        F_ComponentsMaster: resolvedComponent,
        F_CategoryMaster: effectiveCategory,
        F_JobCardMaster: matchingCard?.ID || ids.F_JobCardMaster || ""
      };
      setParsedIds(updatedParsedIds);

      if (matchingCard) {
        // Prepare API call for GetJobCardL using resolved card details
        let vformDataL = new FormData();
        vformDataL.append("F_ContainerMasterL", resolvedContainerL);
        vformDataL.append("Categories",         effectiveCategory);
        vformDataL.append("F_ItemMaster",        resolvedItem);
        vformDataL.append("F_JobCardMaster",    matchingCard.ID);
        vformDataL.append("F_JobCardMasterH",   matchingCard.ID);

        try {
          machines = await Fn_GetReport(
            dispatch,
            (data) => { machines = data; },
            "tenderData",
            API_URL_JOBCARDL,
            { arguList: { id: 0, formData: vformDataL } },
            true
          );
        } catch (e) { /* no machines */ }
      }

      const fetchedMachines = Array.isArray(machines) ? machines : [];
      // Client-side filter to strictly match F_JobCardMaster with the scanned job card ID
      const jobCardMachines = matchingCard 
        ? fetchedMachines.filter((m) => String(m.F_JobCardMaster) === String(matchingCard.ID))
        : fetchedMachines;
      
      setMachineList(jobCardMachines);

      const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
      const preferredWorkingMasterId = String(workingMachineIdRef.current || authUser?.machineMaster || "");
      const lockedMasterObj = preferredWorkingMasterId
        ? (masterMachinesRef.current || []).find((m) => String(m.ID) === preferredWorkingMasterId) || null
        : null;

      // Category compatibility guard when Working Machine is locked BEFORE scanning
      if (matchingCard && !isSilent && lockedMasterObj) {
        const cardExpectedType = getExpectedMachineTypeForCard(matchingCard, updatedParsedIds);
        const lockedMachineType = Number(lockedMasterObj.F_MachineTypeMaster || 1);
        if (cardExpectedType !== lockedMachineType) {
          const catLabel = getCardCategoryLabel(matchingCard, updatedParsedIds);
          const machTypeLabel = lockedMachineType === 4 ? "Metal" : "Wood";
          const mismatchMsg = `Category mismatch: Job Card ${matchingCard.JobCardNo} (${catLabel}) cannot run on ${machTypeLabel} machine "${lockedMasterObj.Name}".`;
          setFetchError(tr(mismatchMsg));
          toast.error(tr(mismatchMsg), { autoClose: 5500 });
          setJobCardData(null);
          return;
        }
      }

      // Duplicate JobCard scan guard
      if (matchingCard && !isSilent) {
        const existingSession = (scannedSessionsRef.current || []).find(
          (s) => String(s.jobCardData?.ID) === String(matchingCard.ID)
        );
        if (existingSession) {
          toast.info(tr(`Job Card ${matchingCard.JobCardNo} is already queued in your session bar.`));
          setScannedSessions((prev) =>
            prev.map((s) => (s.id === existingSession.id ? { ...s, isMinimized: false } : s))
          );
          setActiveSessionId(existingSession.id);
          setJobCardData(existingSession.jobCardData);
          setMachineList(existingSession.machineList);
          setMachineData(existingSession.machineData);
          setSelectedMachineId(existingSession.selectedMachineId);
          setParsedIds(existingSession.parsedIds);
          return;
        }
      }

      // Resolve machine binding for this Job Card
      let resolvedSelId = "";
      let resolvedMachData = null;

      if (matchingCard && lockedMasterObj) {
        const binding = buildCardBindingForMasterMachine(lockedMasterObj, jobCardMachines);
        resolvedSelId = binding.selectedMachineId;
        resolvedMachData = binding.machineData;
      } else if (ids.F_MachineMaster) {
        const matched = jobCardMachines.find(
          (m) =>
            String(m.ID) === String(ids.F_MachineMaster) ||
            String(m.F_MachineMaster) === String(ids.F_MachineMaster)
        );
        if (matched) {
          resolvedSelId = String(matched.ID);
          resolvedMachData = {
            ...matched,
            _targetMachineMasterId: Number(matched.F_MachineMaster),
            _switchPreview: computeSwitchPreviewForMachine(
              { ID: matched.F_MachineMaster, Name: matched.MachineName },
              jobCardMachines
            ),
          };
        }
      } else if (jobCardMachines.length > 0) {
        // Default preview to first unstarted step if operator didn't pre-lock a machine
        const firstUnstarted = jobCardMachines.find((m) => !m.StartTime && !(m.IsBypassed === 1 || m.IsBypassed === true));
        if (firstUnstarted) {
          resolvedSelId = String(firstUnstarted.ID);
          resolvedMachData = {
            ...firstUnstarted,
            _targetMachineMasterId: Number(firstUnstarted.F_MachineMaster),
            _switchPreview: computeSwitchPreviewForMachine(
              { ID: firstUnstarted.F_MachineMaster, Name: firstUnstarted.MachineName },
              jobCardMachines
            ),
          };
        }
      }

      setMachineData(resolvedMachData);
      setSelectedMachineId(resolvedSelId);

      // ── Create / register new session OR update existing in silent mode ─────
      if (matchingCard && !isSilent) {
        const newSessionId = Date.now();
        const jcNo = matchingCard.JobCardNo || matchingCard.JobCard || matchingCard.ID || "?";
        const newSession = {
          id: newSessionId,
          jobCardData: matchingCard,
          machineList: jobCardMachines,
          machineData: resolvedMachData,
          selectedMachineId: resolvedSelId,
          parsedIds: updatedParsedIds,
          isMinimized: false,
          label: `JC-${jcNo}`
        };
        setScannedSessions(prev => [...prev, newSession]);
        setActiveSessionId(newSessionId);
      } else if (matchingCard && isSilent) {
        setScannedSessions(prev => prev.map(s => {
          if (String(s.jobCardData?.ID) === String(matchingCard.ID)) {
            const targetMasterForRefresh =
              workingMachineIdRef.current ||
              s.machineData?._targetMachineMasterId ||
              s.machineData?.F_MachineMaster;
            const refreshMasterObj = (masterMachinesRef.current || []).find(
              (m) => String(m.ID) === String(targetMasterForRefresh)
            );
            const refreshedBinding = refreshMasterObj
              ? buildCardBindingForMasterMachine(refreshMasterObj, jobCardMachines)
              : null;
            return {
              ...s,
              jobCardData: matchingCard,
              machineList: jobCardMachines,
              machineData: refreshedBinding ? refreshedBinding.machineData : (resolvedMachData || s.machineData),
              selectedMachineId: refreshedBinding ? refreshedBinding.selectedMachineId : (resolvedSelId || s.selectedMachineId),
              parsedIds: updatedParsedIds
            };
          }
          return s;
        }));
      }
      // ───────────────────────────────────────────────────────────────────────

      if (!matchingCard) {
        if (!isSilent) {
          setFetchError("Job card not found for the scanned QR code.");
        }
      }

    } catch (err) {
      console.error("Error fetching job card data:", err);
      if (!isSilent) {
        setFetchError("Failed to load job card. Please try again.");
      }
    } finally {
      if (!isSilent) {
        setFetchLoading(false);
      }
    }
  }, [dispatch]);

  const jobCardDataRef = useRef(null);
  const parsedIdsRef = useRef(null);
  const selectedMachineIdRef = useRef("");

  useEffect(() => {
    jobCardDataRef.current = jobCardData;
  }, [jobCardData]);

  useEffect(() => {
    parsedIdsRef.current = parsedIds;
  }, [parsedIds]);

  useEffect(() => {
    selectedMachineIdRef.current = selectedMachineId;
  }, [selectedMachineId]);

  // Keep skipMachineIdsRef in sync with state so callbacks always read latest value
  useEffect(() => {
    skipMachineIdsRef.current = skipMachineIds;
  }, [skipMachineIds]);

  // Load global options to find skip machine IDs list
  useEffect(() => {
    const fetchGlobalOptions = async () => {
      try {
        const user = JSON.parse(localStorage.getItem("authUser") || "{}");
        const userId = user.id || user.UserId || 0;
        // JWT sent via Authorization header by ApiHelper - use literal 'token' in path
        
        const dataList = await Fn_FillListData(
          dispatch,
          () => {},
          "gridData",
          `MachineDelayDashboard/GlobalOptions/${userId}/token`
        );
        console.log("[GlobalOptions] resolved dataList:", dataList);
        if (Array.isArray(dataList)) {
          console.log("[GlobalOptions] keys in first item:", dataList[0] ? Object.keys(dataList[0]) : "(empty array)");
          const skipOpt = dataList.find(opt => opt.OptionKey === "MachineDelayThresholdHours");
          console.log("[GlobalOptions] MachineDelayThresholdHours entry:", skipOpt);
          if (skipOpt) {
            const excludedIds = skipOpt.ExcludedMachineIds || "";
            setSkipMachineIds(excludedIds);
            skipMachineIdsRef.current = excludedIds; // set ref immediately — don't wait for useEffect
            console.log("[GlobalOptions] ✅ setSkipMachineIds called with:", excludedIds);
          } else {
            console.warn("[GlobalOptions] ❌ No entry found with OptionKey === 'MachineDelayThresholdHours'. Available keys:", dataList.map(o => o.OptionKey));
          }
        } else {
          console.warn("[GlobalOptions] ❌ dataList is not an array:", typeof dataList, dataList);
        }
      } catch (err) {
        console.error("Error fetching global options in QRScanner:", err);
      }
    };
    fetchGlobalOptions();
  }, []);

  // Establish SignalR connection for real-time background updates
  useEffect(() => {
    let connection = null;
    let debounceTimer = null;

    const triggerSilentRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const currentParsedIds = parsedIdsRef.current;
        if (currentParsedIds) {
          console.log("🔄 Syncing local scanner view silently with database...");
          fetchJobCardData(currentParsedIds, true);
        }
      }, 600);
    };

    const startSignalR = async () => {
      try {
        const hubUrl = API_WEB_URLS.BASE.replace("/api/V1/", "/qrScannerHub").replace("/api/v1/", "/qrScannerHub");
        console.log("🔌 Connecting to SignalR Hub at:", hubUrl);

        connection = new HubConnectionBuilder()
          .withUrl(hubUrl)
          .withAutomaticReconnect()
          .build();

        // 1. Job Card scan or machine update
        connection.on("ReceiveUpdate", (updatedJobCardId) => {
          console.log("⚡ SignalR 'ReceiveUpdate' received in QRScanner for JobCard:", updatedJobCardId);
          triggerSilentRefresh();
        });

        // 2. Machine Paused
        connection.on("MachinePaused", (payload) => {
          console.log("⚡ SignalR 'MachinePaused' received in QRScanner:", payload);
          triggerSilentRefresh();
        });

        // 3. Machine Resumed
        connection.on("MachineResumed", (payload) => {
          console.log("⚡ SignalR 'MachineResumed' received in QRScanner:", payload);
          triggerSilentRefresh();
        });

        await connection.start();
        console.log("✅ SignalR Connected Successfully with debounced background refresh!");
      } catch (err) {
        console.warn("❌ SignalR Connection Failed:", err);
      }
    };

    startSignalR();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      if (connection) {
        connection.stop().catch(err => console.warn("Error stopping SignalR connection:", err));
      }
    };
  }, [fetchJobCardData]);

  // Process any scanned or manually entered value (from camera, file, barcode gun, or manual search)
  const processScannedValue = useCallback(async (decodedText) => {
    if (!decodedText) return;
    const cleanText = String(decodedText).trim();
    if (!cleanText) return;

    console.log("Processing Scanned / Entered Value:", cleanText);
    playBeepSound();
    setLastScanned(cleanText);

    // Stop the camera if running
    if (qrCodeRef.current && isCameraActiveRef.current) {
      setIsTransitioning(true);
      try {
        await qrCodeRef.current.stop();
        setIsCameraActive(false);
        isCameraActiveRef.current = false;
      } catch (err) {
        console.error("Failed to stop camera after scan:", err);
      } finally {
        setIsTransitioning(false);
      }
    }

    // Parse IDs from the scanned value
    const ids = parseBarcodeValue(cleanText);
    console.log("Parsed IDs from Code:", ids);
    setParsedIds(ids);

    if (ids) {
      setFetchLoading(true);
      fetchJobCardData(ids);
    } else {
      setFetchLoading(false);
      setFetchError(`Could not identify Job Card from value: "${cleanText}". Please check the code or try manual search.`);
    }
  }, [fetchJobCardData]);

  // Handler for successful camera scans
  const handleScanSuccess = useCallback(async (decodedText) => {
    if (!isScanningRef.current) {
      console.log("Duplicate scan detected and ignored.");
      return;
    }
    isScanningRef.current = false;
    processScannedValue(decodedText);
  }, [processScannedValue]);

  // Handheld USB / Bluetooth Barcode Gun Scanner Support
  useEffect(() => {
    let barcodeBuffer = "";
    let lastKeyTime = Date.now();

    const handleKeyDown = (e) => {
      const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : "";
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") {
        return;
      }

      const currentTime = Date.now();
      // Hardware barcode scanners send characters in rapid bursts (< 80ms)
      if (currentTime - lastKeyTime > 150) {
        barcodeBuffer = "";
      }
      lastKeyTime = currentTime;

      if (e.key === "Enter") {
        if (barcodeBuffer.trim().length >= 3) {
          e.preventDefault();
          const scannedText = barcodeBuffer.trim();
          barcodeBuffer = "";
          processScannedValue(scannedText);
        }
      } else if (e.key.length === 1) {
        barcodeBuffer += e.key;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [processScannedValue]);

  // Toggle between Camera and File scan modes
  const handleModeChange = async (mode) => {
    if (mode === scanMode) return;
    setScanMode(mode);
    setFetchError(null);
    if (mode === "file" && isCameraActiveRef.current) {
      await stopCamera();
    }
  };

  // Extract QR code value from uploaded image file
  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setFetchError(null);

    // Reset file input so the same file can be re-selected next time
    if (event.target) event.target.value = "";

    try {
      // Html5Qrcode instance becomes stale after one scanFile() use.
      // Destroy the old instance and create a fresh one every time for file scanning.
      // We use a temporary element id so it doesn't conflict with the live camera "reader" div.
      const tempId = "qr-file-reader-temp";
      let tempEl = document.getElementById(tempId);
      if (!tempEl) {
        tempEl = document.createElement("div");
        tempEl.id = tempId;
        tempEl.style.display = "none";
        document.body.appendChild(tempEl);
      }

      // Always create a fresh instance for file scanning with hardware barcode detector
      const fileScanner = new Html5Qrcode(tempId, {
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false
      });

      isScanningRef.current = true;
      const decodedText = await fileScanner.scanFile(file, false);

      // Clean up the temp instance
      try { await fileScanner.clear(); } catch (_) {}

      await processScannedValue(decodedText);
    } catch (err) {
      console.error("Error scanning uploaded image:", err);
      isScanningRef.current = false;
      setFetchError("Could not find any valid QR code in the uploaded image. Please ensure the QR code is clear and try again.");
    }
  };


  // Start the camera
  // preserveSessions=true: don't clear the sessions array (called from minimize)
  const startCamera = async (preserveSessions = false, targetFacingMode = null) => {
    if (isTransitioning) return;
    setIsTransitioning(true);

    const mode = targetFacingMode || cameraFacingModeRef.current || "environment";
    setCameraFacingMode(mode);
    cameraFacingModeRef.current = mode;

    // If camera is somehow already running, stop it first to reset state
    try {
      if (qrCodeRef.current && (qrCodeRef.current.isScanning || qrCodeRef.current.getState)) {
        const isScanning = typeof qrCodeRef.current.isScanning === 'boolean'
          ? qrCodeRef.current.isScanning
          : (typeof qrCodeRef.current.getState === 'function' && qrCodeRef.current.getState() === 2);
        if (isScanning) {
          await qrCodeRef.current.stop();
        }
      }
    } catch (e) {
      console.warn("Error stopping active scanner session before restart:", e);
    }

    // Reset single-session state (sessions array is preserved)
    setJobCardData(null);
    setMachineData(null);
    setMachineList([]);
    setSelectedMachineId("");
    setFetchError(null);
    setParsedIds(null);
    setLastScanned(null);
    setActiveSessionId(null);

    // Make the reader element visible first so html5-qrcode can mount to it
    setIsCameraActive(true);
    isCameraActiveRef.current = true;

    // Wait a short moment (200ms) for React to render the visible reader container
    await new Promise((resolve) => setTimeout(resolve, 200));

    const getQrConfig = (includeHdConstraints) => {
      const cfg = {
        fps: 25,
        qrbox: (viewfinderWidth, viewfinderHeight) => {
          const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
          const size = Math.min(minEdge, Math.max(50, Math.floor(minEdge * 0.82)));
          return { width: size, height: size };
        }
      };
      if (includeHdConstraints) {
        // html5-qrcode requires custom resolution inside config.videoConstraints (2nd arg),
        // NOT in cameraIdOrConfig (1st arg, which strictly allows only 1 key).
        cfg.videoConstraints = {
          facingMode: mode,
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        };
      }
      return cfg;
    };

    const resetScannerInstance = () => {
      try {
        const readerEl = document.getElementById("reader");
        if (readerEl) readerEl.innerHTML = "";
        qrCodeRef.current = new Html5Qrcode("reader", {
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
          verbose: false
        });
      } catch (e) {
        console.warn("Could not recreate Html5Qrcode instance:", e);
      }
    };

    try {
      isScanningRef.current = true;

      // Ensure a clean, non-transitioning scanner instance before starting
      if (!qrCodeRef.current || (typeof qrCodeRef.current.getState === "function" && qrCodeRef.current.getState() !== 1)) {
        resetScannerInstance();
      }

      let started = false;
      let lastError = null;

      // Attempt 1: Start with facingMode + ideal HD videoConstraints (properly inside 2nd arg)
      try {
        await qrCodeRef.current.start(
          { facingMode: mode },
          getQrConfig(true),
          handleScanSuccess,
          () => {}
        );
        started = true;
      } catch (hdErr) {
        console.warn("Attempt 1 (HD videoConstraints) failed:", hdErr);
        lastError = hdErr;
      }

      // Attempt 2: Fallback with fresh instance and basic facingMode only
      if (!started) {
        try {
          resetScannerInstance();
          await qrCodeRef.current.start(
            { facingMode: mode },
            getQrConfig(false),
            handleScanSuccess,
            () => {}
          );
          started = true;
        } catch (basicErr) {
          console.warn("Attempt 2 (basic facingMode) failed:", basicErr);
          lastError = basicErr;
        }
      }

      // Attempt 3: Fallback by enumerating hardware cameras and starting via exact deviceId
      if (!started) {
        try {
          const cameras = await Html5Qrcode.getCameras();
          if (cameras && cameras.length > 0) {
            const preferredCam = mode === "environment"
              ? cameras.find((c) => /back|rear|environment/i.test(c.label || "")) || cameras[cameras.length - 1]
              : cameras.find((c) => /front|user|selfie/i.test(c.label || "")) || cameras[0];

            resetScannerInstance();
            await qrCodeRef.current.start(
              preferredCam.id,
              getQrConfig(false),
              handleScanSuccess,
              () => {}
            );
            started = true;
          }
        } catch (enumErr) {
          console.warn("Attempt 3 (camera enumeration) failed:", enumErr);
          lastError = enumErr;
        }
      }

      if (!started) {
        throw lastError || new Error("Unable to initialize camera.");
      }

      // Softly enable continuous autofocus if supported by mobile rear camera hardware
      try {
        const capabilities = qrCodeRef.current.getRunningTrackCapabilities?.();
        if (capabilities?.focusMode && capabilities.focusMode.includes("continuous")) {
          await qrCodeRef.current.applyVideoConstraints({
            advanced: [{ focusMode: "continuous" }]
          });
        }
      } catch (_) {
        // Ignore on devices that do not support focusMode constraint
      }
    } catch (err) {
      console.error("Failed to start camera:", err);
      setIsCameraActive(false);
      isCameraActiveRef.current = false;
      isScanningRef.current = false;
      const errMsg = typeof err === "string" ? err : (err?.message || String(err));
      if (/NotAllowedError|Permission denied|denied/i.test(errMsg)) {
        alert(tr("Camera permission denied. Please allow camera access in browser/app settings and try again."));
      } else if (/NotReadableError|TrackStartError|in use/i.test(errMsg)) {
        alert(tr("Camera is currently in use by another app or tab. Please close it and try again."));
      } else if (/NotFoundError|no camera|DevicesNotFound/i.test(errMsg)) {
        alert(tr("No camera found on this device."));
      } else if (!window.isSecureContext) {
        alert(tr("Camera requires a secure HTTPS connection."));
      } else {
        alert(`Could not access camera: ${errMsg}`);
      }
    } finally {
      setIsTransitioning(false);
    }
  };

  // Switch camera between Front and Back (environment / user)
  const handleSwitchFacingMode = async (newMode = null) => {
    const nextMode = newMode || (cameraFacingModeRef.current === "user" ? "environment" : "user");
    if (nextMode === cameraFacingModeRef.current && isCameraActiveRef.current) return;

    setCameraFacingMode(nextMode);
    cameraFacingModeRef.current = nextMode;

    if (isCameraActiveRef.current) {
      setIsTransitioning(true);
      try {
        if (qrCodeRef.current) {
          await qrCodeRef.current.stop();
        }
        isCameraActiveRef.current = false;
        isScanningRef.current = false;
        setIsCameraActive(false);

        // Short pause for html5-qrcode video element cleanup
        await new Promise((resolve) => setTimeout(resolve, 250));
        await startCamera(true, nextMode);
      } catch (err) {
        console.error("Failed to switch camera:", err);
        setIsTransitioning(false);
      }
    }
  };

  // Stop the camera manually
  const stopCamera = async () => {
    if (!qrCodeRef.current || isTransitioning) return;
    setIsTransitioning(true);

    try {
      if (isCameraActiveRef.current) {
        await qrCodeRef.current.stop();
      }
      setIsCameraActive(false);
      isCameraActiveRef.current = false;
      isScanningRef.current = false;
    } catch (err) {
      console.error("Failed to stop camera:", err);
    } finally {
      setIsTransitioning(false);
    }
  };

  const handleRescan = () => {
    // If this session was in the sessions array, remove it
    if (activeSessionId) {
      setScannedSessions(prev => prev.filter(s => s.id !== activeSessionId));
      setActiveSessionId(null);
    }
    setJobCardData(null);
    setMachineData(null);
    setMachineList([]);
    setSelectedMachineId("");
    setFetchError(null);
    setParsedIds(null);
    setLastScanned(null);
    // Automatically restart the camera when clicking rescan/try again
    startCamera();
  };

  // ── Minimized Sessions Bar ─────────────────────────────────────────────────
  const MinimizedSessionsBar = () => {
    if (scannedSessions.length === 0) return null;

    // ── Start All validation ──────────────────────────────────────────────────
    const allHaveMachine  = scannedSessions.every(s => !!s.machineData);
    const firstMachineId  = scannedSessions[0]?.machineData
      ? String(scannedSessions[0].machineData._targetMachineMasterId || scannedSessions[0].machineData.F_MachineMaster || scannedSessions[0].machineData.ID || "")
      : null;
    const allSameMachine  = allHaveMachine && scannedSessions.every(s => {
      const mid = String(s.machineData._targetMachineMasterId || s.machineData.F_MachineMaster || s.machineData.ID || "");
      return mid === firstMachineId;
    });
    const pendingToStart  = scannedSessions.filter(s =>
      s.machineData && (!s.machineData.StartTime || String(s.machineData.StartTime).trim() === "")
    );
    const canStartAll     = pendingToStart.length > 1 && allHaveMachine && allSameMachine;

    // Reason why Start All button is disabled (shown as tooltip)
    let disabledReason = "";
    if (scannedSessions.length <= 1) {
      disabledReason = "Need at least 2 sessions";
    } else if (!allHaveMachine) {
      disabledReason = "Select machine in all sessions first";
    } else if (!allSameMachine) {
      disabledReason = "All sessions must have same working machine";
    } else if (pendingToStart.length === 0) {
      disabledReason = "All sessions already started";
    }

    // ── Stop All validation ───────────────────────────────────────────────────
    const runningSessions = scannedSessions.filter(s => {
      if (!s.machineData) return false;
      const isStarted = !!(s.machineData.StartTime && String(s.machineData.StartTime).trim() !== "");
      const isStopped = !!(s.machineData.EndTime && String(s.machineData.EndTime).trim() !== "");
      return isStarted && !isStopped;
    });
    const canStopAll      = scannedSessions.length > 1 && runningSessions.length > 0;

    // Active unpaused running sessions eligible for Pause All at shift end
    const activeUnpausedRunningSessions = scannedSessions.filter(s => {
      if (!s.machineData) return false;
      const isStarted = !!(s.machineData.StartTime && String(s.machineData.StartTime).trim() !== "");
      const isStopped = !!(s.machineData.EndTime && String(s.machineData.EndTime).trim() !== "");
      const isPaused  = !!(s.machineData.IsPaused === 1 || s.machineData.IsPaused === true || s.machineData.IsPaused === "1");
      return isStarted && !isStopped && !isPaused;
    });

    // Reason why Stop All button is disabled (shown as tooltip)
    let stopDisabledReason = "";
    if (scannedSessions.length <= 1) {
      stopDisabledReason = "Need at least 2 sessions";
    } else if (runningSessions.length === 0) {
      const anyStarted = scannedSessions.some(s => !!(s.machineData?.StartTime && String(s.machineData.StartTime).trim() !== ""));
      if (!anyStarted) {
        stopDisabledReason = "No sessions running yet";
      } else {
        stopDisabledReason = "All running sessions already stopped";
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

    return (
      <div style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 1000,
        background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
        borderTop: "2px solid #34d399",
        padding: "10px 16px",
        display: "flex",
        alignItems: "center",
        gap: "8px",
        flexWrap: "wrap",
        boxShadow: "0 -4px 20px rgba(0,0,0,0.3)"
      }}>
        <span style={{ color: "#94a3b8", fontSize: "12px", fontWeight: 700, whiteSpace: "nowrap", marginRight: 4 }}>{tr("\n          📋 SESSIONS:\n        ")}</span>

        {scannedSessions.map((session, idx) => {
          const hasMachine = !!session.machineData;
          const isPaused   = !!(session.machineData?.IsPaused === 1 || session.machineData?.IsPaused === true || session.machineData?.IsPaused === "1");
          const isStarted  = !!(session.machineData?.StartTime && String(session.machineData.StartTime).trim() !== "");
          const isStopped  = !!(session.machineData?.EndTime && String(session.machineData.EndTime).trim() !== "");
          const isActive   = session.id === activeSessionId;

          return (
            <div key={session.id} style={{
              display: "flex",
              alignItems: "center",
              background: isActive
                ? "#34d399"
                : (isStopped
                  ? "#1e293b"
                  : (isPaused
                    ? "#7c2d12"
                    : (isStarted ? "#14532d" : (hasMachine ? "#1e3a2f" : "#3b1f0a")))),
              border: `1px solid ${isActive
                ? "#34d399"
                : (isStopped
                  ? "#475569"
                  : (isPaused
                    ? "#ea580c"
                    : (isStarted ? "#22c55e" : (hasMachine ? "#2d5a3d" : "#c2410c"))))}`,
              borderRadius: "20px",
              padding: "4px 10px 4px 12px",
              gap: "6px",
              cursor: "pointer",
              transition: "all 0.2s"
            }}>
              <span
                onClick={() => handleExpandSession(session.id)}
                style={{
                  color: isActive
                    ? "#0f172a"
                    : (isStopped
                      ? "#94a3b8"
                      : (isPaused
                        ? "#fdba74"
                        : (isStarted ? "#86efac" : (hasMachine ? "#34d399" : "#fb923c")))),
                  fontSize: "12px",
                  fontWeight: 700,
                  whiteSpace: "nowrap"
                }}
              >
                #{idx + 1} {session.label}
                {!hasMachine
                  ? tr(" ⚠️ Select machine")
                  : isStopped
                    ? " 🛑 Done"
                    : isPaused
                      ? " ⏸️ Paused"
                      : isStarted
                        ? " ⚡ Running"
                        : ` — ${session.machineData?.MachineName || "Machine"}${session.machineData?._switchPreview?.shortBadge ? ` (${session.machineData._switchPreview.shortBadge})` : " ⏳"}`
                }
              </span>
              <button
                onClick={(e) => { e.stopPropagation(); handleRemoveSession(session.id); }}
                style={{
                  background: "none",
                  border: "none",
                  color: isActive ? "#0f172a" : "#94a3b8",
                  cursor: "pointer",
                  padding: "0",
                  fontSize: "14px",
                  lineHeight: 1,
                  fontWeight: 700
                }}
                title={tr("Remove session")}
              >×</button>
            </div>
          );
        })}

        {/* Bulk Action Buttons (Start All, Pause All & Stop All) */}
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>

          {/* Start All button */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "2px" }}>
            {!canStartAll && disabledReason && (
              <span style={{ color: "#fb923c", fontSize: "10px", fontWeight: 600, whiteSpace: "nowrap" }}>
                ⚠️ {disabledReason}
              </span>
            )}
            <button
              onClick={canStartAll ? handleBulkStartAll : undefined}
              disabled={!canStartAll || bulkStartLoading || bulkStopLoading}
              title={canStartAll ? "Start all sessions" : disabledReason}
              style={{
                background: canStartAll
                  ? (bulkStartLoading ? "#374151" : "linear-gradient(135deg, #059669, #34d399)")
                  : "#1e293b",
                color: canStartAll ? "#fff" : "#475569",
                border: `1px solid ${canStartAll ? "transparent" : "#334155"}`,
                borderRadius: "20px",
                padding: "6px 16px",
                fontSize: "12px",
                fontWeight: 700,
                cursor: canStartAll && !bulkStartLoading && !bulkStopLoading ? "pointer" : "not-allowed",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                whiteSpace: "nowrap",
                boxShadow: canStartAll ? "0 2px 8px rgba(52,211,153,0.3)" : "none",
                transition: "all 0.3s",
                opacity: canStartAll ? 1 : 0.5
              }}
            >
              {bulkStartLoading ? (
                <><span className="spinner-border spinner-border-sm" role="status"></span>{tr(" Starting...")}</>
              ) : (
                <><FaPlayCircle />{tr(" Start All (")}{scannedSessions.length})</>
              )}
            </button>
          </div>

          {/* Pause All button (Shift End / Duty Off) */}
          {activeUnpausedRunningSessions.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "2px" }}>
              <button
                onClick={handleBulkPauseAll}
                disabled={bulkPauseLoading || bulkStartLoading || bulkStopLoading}
                title={`Pause all ${activeUnpausedRunningSessions.length} active running machine(s) for Duty Off / Shift End`}
                style={{
                  background: "linear-gradient(135deg, #d97706, #ea580c)",
                  color: "#fff",
                  border: "none",
                  borderRadius: "20px",
                  padding: "6px 16px",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: (bulkPauseLoading || bulkStartLoading || bulkStopLoading) ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  whiteSpace: "nowrap",
                  boxShadow: "0 2px 8px rgba(234,88,12,0.3)",
                  transition: "all 0.3s"
                }}
              >
                {bulkPauseLoading ? (
                  <><span className="spinner-border spinner-border-sm" role="status"></span>{tr(" Pausing...")}</>
                ) : (
                  <><FaPauseCircle />{tr(" Pause All (")}{activeUnpausedRunningSessions.length})</>
                )}
              </button>
            </div>
          )}

          {/* Stop All button */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "2px" }}>
            {!canStopAll && stopDisabledReason && (
              <span style={{ color: "#94a3b8", fontSize: "10px", fontWeight: 600, whiteSpace: "nowrap" }}>
                ℹ️ {stopDisabledReason}
              </span>
            )}
            <button
              onClick={canStopAll ? handleBulkStopAll : undefined}
              disabled={!canStopAll || bulkStopLoading || bulkStartLoading}
              title={canStopAll ? `Stop all running sessions (${runningSessions.length})` : stopDisabledReason}
              style={{
                background: canStopAll
                  ? (bulkStopLoading ? "#374151" : "linear-gradient(135deg, #b91c1c, #ef4444)")
                  : "#1e293b",
                color: canStopAll ? "#fff" : "#475569",
                border: `1px solid ${canStopAll ? "transparent" : "#334155"}`,
                borderRadius: "20px",
                padding: "6px 16px",
                fontSize: "12px",
                fontWeight: 700,
                cursor: canStopAll && !bulkStopLoading && !bulkStartLoading ? "pointer" : "not-allowed",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                whiteSpace: "nowrap",
                boxShadow: canStopAll ? "0 2px 8px rgba(239,68,68,0.3)" : "none",
                transition: "all 0.3s",
                opacity: canStopAll ? 1 : 0.5
              }}
            >
              {bulkStopLoading ? (
                <><span className="spinner-border spinner-border-sm" role="status"></span>{tr(" Stopping...")}</>
              ) : (
                <><FaStopCircle />{tr(" Stop All (")}{runningSessions.length})</>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  };


  // ── If we have a job card loaded, show the job card view ──────

  if (jobCardData) {
    return (
      <>
        <ToastContainer position="top-right" autoClose={3800} newestOnTop />
        <MinimizedSessionsBar />
        <div style={{ paddingBottom: scannedSessions.length > 0 ? "70px" : "0" }}>
          <div className="container-fluid pt-2">
            <WorkingMachineLockBar
              masterMachines={masterMachines}
              loading={masterMachinesLoading}
              typeFilter={workingMachineTypeFilter}
              onTypeFilterChange={setWorkingMachineTypeFilter}
              workingMachineId={workingMachineId}
              onSelectWorkingMachine={handleSelectWorkingMachine}
              isKioskLocked={isKioskLocked}
            />
          </div>
          <ScannedJobCardView
            jobCard={activeSession ? activeSession.jobCardData : jobCardData}
            parsedIds={parsedIds}
            machineList={machineList}
            selectedMachineId={activeSession ? activeSession.selectedMachineId : selectedMachineId}
            onMachineSelect={activeSession
              ? (machineId) => handleMachineSelectForSession(activeSession.id, machineId)
              : handleMachineSelect
            }
            machineData={activeSession ? activeSession.machineData : machineData}
            onStartMachine={handleStartMachine}
            onStopMachine={handleStopMachine}
            actionLoading={actionLoading}
            onRescan={handleRescan}
            skipMachineIds={skipMachineIds}
            onMinimize={activeSessionId ? () => handleMinimizeAndScanAnother(activeSessionId) : null}
            sessionCount={scannedSessions.length}
            onOpenLogsModal={handleOpenLogsModal}
            onOpenBypassModal={handleOpenBypassModal}
            onPauseMachine={handleOpenPauseModal}
            onResumeMachine={handleResumeMachine}
            masterMachines={masterMachines}
            workingMachineId={workingMachineId}
          />
        </div>

        <MachineBypassModal
          isOpen={isBypassModalOpen}
          onClose={handleCloseBypassModal}
          targetMachine={bypassTargetMachine}
          jobCard={jobCardData || activeSession?.jobCardData}
          precedingMachines={bypassPrecedingMachines}
          onSubmitBypass={handleSubmitMachineBypass}
          submitLoading={bypassSubmitLoading}
        />

        <MachinePauseModal
          isOpen={isPauseModalOpen}
          onClose={handleClosePauseModal}
          targetMachine={pauseTargetMachine}
          jobCard={jobCardData || activeSession?.jobCardData}
          onConfirmPause={handleConfirmPauseMachine}
          submitLoading={pauseSubmitLoading}
        />

        <MachineLogsModal
          isOpen={isLogsModalOpen}
          onClose={handleCloseLogsModal}
          jobCard={logsJobCard}
          logsList={machineLogsList}
          loading={logsLoading}
        />
      </>
    );
  }

  // ── Default: Camera Scanner View ─────────────────────────────────────────────
  return (
    <>
      <ToastContainer position="top-right" autoClose={3800} newestOnTop />
      <MinimizedSessionsBar />
      <div className="container-fluid" style={{ fontFamily: "Poppins, sans-serif", paddingBottom: scannedSessions.length > 0 ? "70px" : "0" }}>
      <WorkingMachineLockBar
        masterMachines={masterMachines}
        loading={masterMachinesLoading}
        typeFilter={workingMachineTypeFilter}
        onTypeFilterChange={setWorkingMachineTypeFilter}
        workingMachineId={workingMachineId}
        onSelectWorkingMachine={handleSelectWorkingMachine}
        isKioskLocked={isKioskLocked}
      />

      <style>{`
        @keyframes scan {
          0% { top: 15px; opacity: 0.8; }
          50% { top: calc(100% - 18px); opacity: 0.8; }
          100% { top: 15px; opacity: 0.8; }
        }
        .laser-line {
          position: absolute;
          left: 15px;
          width: calc(100% - 30px);
          height: 3px;
          background: linear-gradient(to right, transparent, #34d399, transparent);
          box-shadow: 0 0 8px #34d399, 0 0 15px #34d399;
          animation: scan 2.2s infinite linear;
          z-index: 10;
          pointer-events: none;
        }
        .viewfinder-corner {
          position: absolute;
          width: 24px;
          height: 24px;
          border-color: #34d399;
          border-style: solid;
          pointer-events: none;
          z-index: 10;
          filter: drop-shadow(0 0 2px rgba(52, 211, 153, 0.5));
        }
        .corner-tl { top: 15px; left: 15px; border-width: 3px 0 0 3px; border-top-left-radius: 6px; }
        .corner-tr { top: 15px; right: 15px; border-width: 3px 3px 0 0; border-top-right-radius: 6px; }
        .corner-bl { bottom: 15px; left: 15px; border-width: 0 0 3px 3px; border-bottom-left-radius: 6px; }
        .corner-br { bottom: 15px; right: 15px; border-width: 0 3px 3px 0; border-bottom-right-radius: 6px; }
      `}</style>

      <div className="row justify-content-center">
        <div className="col-12 col-md-8 col-lg-6 mb-4">
          <div className="card shadow-lg" style={{ border: "1px solid #065f46", borderRadius: "12px", overflow: "hidden" }}>
            <div className="card-header" style={{ backgroundColor: "#065f46", padding: "18px 20px" }}>
              <div className="d-flex justify-content-between align-items-center w-100">
                <h4 className="card-title text-white mb-0 font-w700" style={{ fontSize: "1.1rem" }}>
                  <FaQrcode className="mr-2" />{tr(" QR Code Scanner\n                ")}</h4>
                <span className={`badge px-3 py-1.5 fs-12 font-w600 ${isCameraActive ? "badge-success" : "badge-light"}`} style={isCameraActive ? { backgroundColor: "#34d399", color: "#065f46" } : {}}>
                  {isCameraActive ? "● SCANNING ACTIVE" : tr("● OFFLINE")}
                </span>
              </div>
            </div>
            <div className="card-body text-center d-flex flex-column justify-content-between align-items-center" style={{ minHeight: "440px", padding: "20px 20px", position: "relative" }}>
              {fetchError && (
                <div className="alert alert-danger w-100 mb-3 alert-dismissible fade show" role="alert" style={{ fontSize: "13px", borderRadius: "8px", textAlign: "left" }}>
                  <FaExclamationTriangle className="mr-2" />
                  <strong>{tr("Error:")}</strong> {fetchError}
                  <button type="button" className="btn-close" style={{ float: "right", background: "none", border: "none", color: "#721c24", fontWeight: "bold", fontSize: "16px", cursor: "pointer", padding: "0 5px" }} onClick={() => setFetchError(null)} aria-label={tr("Close")}>
                    &times;
                  </button>
                </div>
              )}

              {fetchLoading && (
                <div style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: "#ffffff",
                  zIndex: 99,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "20px",
                  borderRadius: "12px"
                }}>
                  <div className="spinner-border" role="status" style={{ color: "#065f46", width: "56px", height: "56px", borderWidth: "5px" }}>
                    <span className="sr-only">{tr("Loading...")}</span>
                  </div>
                  <div>
                    <h5 className="font-w700 text-dark mb-1" style={{ fontSize: "1.1rem" }}>{tr("Processing Scan")}</h5>
                    <p className="text-muted fs-13 text-center mb-0" style={{ maxWidth: "280px" }}>{tr("\n                      Retrieving Job Card and assigned machine details. Please wait...\n                    ")}</p>
                  </div>
                </div>
              )}

              {/* Scan Mode Segmented Control */}
              <div 
                style={{
                  display: "flex",
                  background: "#f1f5f9",
                  padding: "4px",
                  borderRadius: "8px",
                  width: "100%",
                  maxWidth: "400px",
                  marginBottom: "20px"
                }}
              >
                <button
                  style={{
                    flex: 1,
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "none",
                    fontWeight: 600,
                    fontSize: "13px",
                    transition: "all 0.2s",
                    background: scanMode === "camera" ? "#fff" : "transparent",
                    color: scanMode === "camera" ? "#0f172a" : "#64748b",
                    boxShadow: scanMode === "camera" ? "0 1px 3px rgba(0,0,0,0.1)" : "none"
                  }}
                  onClick={() => handleModeChange("camera")}
                >
                  <FaCamera style={{ marginRight: 6 }} />{tr("\n                  Live Camera\n                ")}</button>
                <button
                  style={{
                    flex: 1,
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "none",
                    fontWeight: 600,
                    fontSize: "13px",
                    transition: "all 0.2s",
                    background: scanMode === "file" ? "#fff" : "transparent",
                    color: scanMode === "file" ? "#0f172a" : "#64748b",
                    boxShadow: scanMode === "file" ? "0 1px 3px rgba(0,0,0,0.1)" : "none"
                  }}
                  onClick={() => handleModeChange("file")}
                >
                  <FaUpload style={{ marginRight: 6 }} />{tr("\n                  Upload Image\n                ")}</button>
              </div>

              {/* Camera Facing Selector (Front / Back) — visible in Live Camera mode */}
              {scanMode === "camera" && (
                <div 
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    width: "100%",
                    maxWidth: "400px",
                    marginBottom: "14px",
                    background: "#f8fafc",
                    padding: "6px 12px",
                    borderRadius: "8px",
                    border: "1px solid #e2e8f0"
                  }}
                >
                  <span style={{ fontSize: "12px", fontWeight: 700, color: "#334155" }}>
                    <FaVideo className="mr-1.5" style={{ color: "#065f46" }} />{tr("\n                    Camera: ")}<span style={{ color: "#065f46" }}>{cameraFacingMode === "user" ? "Front (Selfie)" : "Back (Rear)"}</span>
                  </span>

                  <div style={{ display: "flex", gap: "4px" }}>
                    <button
                      type="button"
                      onClick={() => handleSwitchFacingMode("user")}
                      disabled={isTransitioning}
                      style={{
                        padding: "4px 10px",
                        borderRadius: "6px",
                        border: "none",
                        fontSize: "12px",
                        fontWeight: 600,
                        background: cameraFacingMode === "user" ? "#065f46" : "#e2e8f0",
                        color: cameraFacingMode === "user" ? "#ffffff" : "#475569",
                        cursor: isTransitioning ? "not-allowed" : "pointer",
                        transition: "all 0.2s"
                      }}
                      title={tr("Select Front Camera")}
                    >
                      <FaUser className="mr-1" />{tr(" Front\n                    ")}</button>
                    <button
                      type="button"
                      onClick={() => handleSwitchFacingMode("environment")}
                      disabled={isTransitioning}
                      style={{
                        padding: "4px 10px",
                        borderRadius: "6px",
                        border: "none",
                        fontSize: "12px",
                        fontWeight: 600,
                        background: cameraFacingMode === "environment" ? "#065f46" : "#e2e8f0",
                        color: cameraFacingMode === "environment" ? "#ffffff" : "#475569",
                        cursor: isTransitioning ? "not-allowed" : "pointer",
                        transition: "all 0.2s"
                      }}
                      title={tr("Select Back Camera")}
                    >
                      <FaCamera className="mr-1" />{tr(" Back\n                    ")}</button>
                  </div>
                </div>
              )}

              {/* Hidden file input */}
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept="image/*"
                style={{ display: "none" }}
              />

              {/* Reader container: always in DOM so clientWidth is available */}
              <div
                style={{
                  position: "relative",
                  width: "100%",
                  maxWidth: "400px",
                  margin: "0 auto",
                  boxShadow: isCameraActive ? "0 10px 25px -5px rgba(0,0,0,0.1)" : "none",
                  display: scanMode === "camera" ? "block" : "none"
                }}
              >
                {isCameraActive && (
                  <>
                    <div className="laser-line"></div>
                    <div className="viewfinder-corner corner-tl"></div>
                    <div className="viewfinder-corner corner-tr"></div>
                    <div className="viewfinder-corner corner-bl"></div>
                    <div className="viewfinder-corner corner-br"></div>
                  </>
                )}

                <div
                  id="reader"
                  style={{
                    width: "100%",
                    border: isCameraActive ? "2px solid #065f46" : "none",
                    borderRadius: "12px",
                    overflow: "hidden",
                    backgroundColor: "#000000",
                    display: isCameraActive ? "block" : "none"
                  }}
                ></div>

                {!isCameraActive && (
                  <div style={{
                    width: "100%",
                    height: "280px",
                    border: "2px dashed #065f46",
                    borderRadius: "12px",
                    backgroundColor: "#f8f9fa",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "center",
                    padding: "20px"
                  }}>
                    <div className="mb-3 d-flex justify-content-center align-items-center" style={{ width: "70px", height: "70px", borderRadius: "50%", backgroundColor: "#e6f4ea" }}>
                      <FaCamera style={{ fontSize: "2rem", color: "#065f46" }} />
                    </div>
                    <h5 className="font-w700 text-dark mb-1" style={{ fontSize: "1.1rem" }}>{tr("Camera is Offline")}</h5>
                    <p className="text-muted fs-13 text-center mb-0" style={{ maxWidth: "260px" }}>{tr("\n                      Tap the button below to turn on the camera and scan a QR Code.\n                    ")}</p>
                  </div>
                )}
              </div>

              {/* Upload panel view */}
              {scanMode === "file" && (
                <div
                  onClick={() => fileInputRef.current && fileInputRef.current.click()}
                  style={{
                    width: "100%",
                    maxWidth: "400px",
                    height: "280px",
                    border: "2px dashed #0284c7",
                    borderRadius: "12px",
                    backgroundColor: "#f0f9ff",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "center",
                    padding: "20px",
                    cursor: "pointer",
                    transition: "all 0.2s",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = "#e0f2fe";
                    e.currentTarget.style.borderColor = "#0369a1";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = "#f0f9ff";
                    e.currentTarget.style.borderColor = "#0284c7";
                  }}
                >
                  <div className="mb-3 d-flex justify-content-center align-items-center" style={{ width: "70px", height: "70px", borderRadius: "50%", backgroundColor: "#e0f2fe" }}>
                    <FaCloudUploadAlt style={{ fontSize: "2rem", color: "#0284c7" }} />
                  </div>
                  <h5 className="font-w700 text-dark mb-1" style={{ fontSize: "1.1rem" }}>{tr("Upload QR Image")}</h5>
                  <p className="text-muted fs-13 text-center mb-0" style={{ maxWidth: "260px" }}>{tr("\n                    Click here to select an image from your device containing the QR Code.\n                  ")}</p>
                </div>
              )}

              <div className="w-100 mt-4" style={{ maxWidth: "400px" }}>
                {scanMode === "file" ? (
                  <button
                    className="btn btn-info btn-block py-2.5 font-w700 fs-16 shadow-sm text-white"
                    style={{ backgroundColor: "#0284c7", borderColor: "#0284c7", borderRadius: "6px", transition: "all 0.2s" }}
                    onClick={() => fileInputRef.current && fileInputRef.current.click()}
                  >
                    <FaImage className="mr-2" />{tr(" SELECT IMAGE FILE\n                  ")}</button>
                ) : !isCameraActive ? (
                  <button
                    className="btn btn-primary btn-block py-2.5 font-w700 fs-16 shadow-sm"
                    style={{ backgroundColor: "#065f46", borderColor: "#065f46", borderRadius: "6px", transition: "all 0.2s" }}
                    onClick={() => startCamera()}
                    disabled={isTransitioning}
                  >
                    {isTransitioning ? (
                      <>
                        <span className="spinner-border spinner-border-sm mr-2" role="status" aria-hidden="true"></span>{tr("\n                        Starting Camera...\n                      ")}</>
                    ) : (
                      <>
                        <FaPowerOff className="mr-2" />{tr(" TURN ON CAMERA\n                      ")}</>
                    )}
                  </button>
                ) : (
                  <div style={{ display: "flex", gap: "10px" }}>
                    <button
                      type="button"
                      className="btn py-2.5 font-w700 fs-14 shadow-sm"
                      style={{
                        flex: 1,
                        borderRadius: "6px",
                        border: "1px solid #065f46",
                        color: "#065f46",
                        backgroundColor: "#f0fdf4"
                      }}
                      onClick={() => handleSwitchFacingMode()}
                      disabled={isTransitioning}
                      title={`Switch to ${cameraFacingMode === "user" ? "Back" : "Front"} Camera`}
                    >
                      {isTransitioning ? (
                        <>
                          <span className="spinner-border spinner-border-sm mr-1.5" role="status" aria-hidden="true"></span>{tr("\n                          Switching...\n                        ")}</>
                      ) : (
                        <>
                          <FaSyncAlt className="mr-1.5" />
                          {cameraFacingMode === "user" ? "Switch to Back" : "Switch to Front"}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger py-2.5 font-w700 fs-14 shadow-sm"
                      style={{ flex: 1, borderRadius: "6px" }}
                      onClick={stopCamera}
                      disabled={isTransitioning}
                    >
                      {isTransitioning ? (
                        <>
                          <span className="spinner-border spinner-border-sm mr-2" role="status" aria-hidden="true"></span>{tr("\n                          Stopping...\n                        ")}</>
                      ) : (
                        <>
                          <FaStop className="mr-2" />{tr(" TURN OFF\n                        ")}</>
                      )}
                    </button>
                  </div>
                )}

                {/* Manual Search & Handheld Scanner Gun Input */}
                <div className="w-100 mt-3 pt-3" style={{ maxWidth: "400px", borderTop: "1px dashed #cbd5e1" }}>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!manualInputVal.trim()) return;
                      processScannedValue(manualInputVal.trim());
                    }}
                    className="d-flex gap-2"
                  >
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder={tr("Type Job Card No (or scan with gun)...")}
                      value={manualInputVal}
                      onChange={(e) => setManualInputVal(e.target.value)}
                      style={{ fontSize: "12px", borderRadius: "6px" }}
                      disabled={isTransitioning}
                    />
                    <button
                      type="submit"
                      className="btn btn-sm btn-dark px-3"
                      style={{ borderRadius: "6px", fontSize: "12px", whiteSpace: "nowrap" }}
                      disabled={!manualInputVal.trim() || isTransitioning}
                    >{tr("\n                      Find\n                    ")}</button>
                  </form>
                  <div className="mt-1 text-muted" style={{ fontSize: "11px", textAlign: "center" }}>{tr("\n                    💡 USB / Bluetooth barcode guns scan directly into this screen automatically.\n                  ")}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>



      <MachineBypassModal
        isOpen={isBypassModalOpen}
        onClose={handleCloseBypassModal}
        targetMachine={bypassTargetMachine}
        jobCard={jobCardData || activeSession?.jobCardData}
        precedingMachines={bypassPrecedingMachines}
        onSubmitBypass={handleSubmitMachineBypass}
        submitLoading={bypassSubmitLoading}
      />

      <MachinePauseModal
        isOpen={isPauseModalOpen}
        onClose={handleClosePauseModal}
        targetMachine={pauseTargetMachine}
        jobCard={jobCardData || activeSession?.jobCardData}
        onConfirmPause={handleConfirmPauseMachine}
        submitLoading={pauseSubmitLoading}
      />

      <MachineLogsModal
        isOpen={isLogsModalOpen}
        onClose={handleCloseLogsModal}
        jobCard={logsJobCard}
        logsList={machineLogsList}
        loading={logsLoading}
      />
    </>
  );
};

export default QRScanner;
