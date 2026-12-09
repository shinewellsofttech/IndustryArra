import React, { useEffect, useState, useCallback, useRef } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Fn_FillListData } from "../../store/Functions";
import { API_WEB_URLS } from "../../constants/constAPI";
import { HubConnectionBuilder } from "@microsoft/signalr";
import usePagePermissions from "../../helpers/usePagePermissions";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";

const PageList_UserMasterCrud = () => {
  useTranslation();
  const [state, setState] = useState({ FillArray: [], isProgress: true });
  const [visiblePasswords, setVisiblePasswords] = useState({});
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const connectionRef = useRef(null);
  const { canAdd, canEdit } = usePagePermissions('UserMasterCrud');

  const API_URL = `${API_WEB_URLS.MASTER}/0/token/UserMaster`;

  const fetchData = useCallback(async () => {
    await Fn_FillListData(dispatch, setState, "FillArray", `${API_URL}/Id/0`);
    setState(prev => ({ ...prev, isProgress: false }));
  }, [dispatch, API_URL]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    let connection = null;

    const startHub = async () => {
      try {
        const hubUrl = API_WEB_URLS.BASE.replace("/api/V1/", "/userStatusHub").replace("/api/v1/", "/userStatusHub");
        connection = new HubConnectionBuilder()
          .withUrl(hubUrl)
          .withAutomaticReconnect()
          .build();

        connectionRef.current = connection;

        connection.on("UserStatusChanged", (userId, isOnline) => {
          console.log(`⚡ Live status change received for User ID: ${userId}, Online: ${isOnline}. Refreshing list...`);
          fetchData();
        });

        await connection.start();
        console.log("✅ User List SignalR listener connected.");
      } catch (err) {
        console.warn("❌ User List SignalR listener connection failed:", err);
      }
    };

    startHub();

    return () => {
      if (connection) {
        connection.stop().catch(err => console.warn("Error stopping list SignalR connection:", err));
      }
    };
  }, [fetchData]);

  const handleForceLogout = async (connectionId) => {
    if (connectionRef.current && connectionId) {
      if (window.confirm("Are you sure you want to force logout this session?")) {
        try {
          await connectionRef.current.invoke("ForceLogoutSession", connectionId);
          console.log("⚡ Sent force logout request for connection:", connectionId);
        } catch (err) {
          console.error("❌ Failed to send force logout command:", err);
        }
      }
    } else {
      console.warn("⚠️ SignalR connection not ready or invalid Connection ID");
    }
  };

  const handleAdd = () => {
    navigate("/AddUserMasterCrud", { state: { Id: 0 } });
  };

  const handleEdit = (Id) => {
    navigate("/AddUserMasterCrud", { state: { Id } });
  };

  return (
    <div className="row">
      <div className="col-lg-12">
        <div className="card">
          <div className="card-header d-flex justify-content-between align-items-center">
            <h4 className="card-title">{tr("User Master")}</h4>
            {canAdd && <button className="btn btn-primary" onClick={handleAdd}>{tr("Add User")}</button>}
          </div>
          <div className="card-body">
            <div className="table-responsive">
              <table className="table table-striped">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{tr("Name")}</th>
                    <th>{tr("User Name")}</th>
                    <th>{tr("Password")}</th>
                    <th>{tr("Mobile No")}</th>
                    <th>{tr("Email")}</th>
                    <th>{tr("Role ID")}</th>
                    <th>{tr("Is Active")}</th>
                    <th>{tr("Status")}</th>
                    <th>{tr("Login Details")}</th>
                    <th>{tr("Action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.FillArray && state.FillArray.length > 0 ? (
                    state.FillArray.map((row, idx) => (
                      <tr key={row.Id || row.UserId || idx}>
                        <td>{idx + 1}</td>
                        <td>{row.Name}</td>
                        <td>{row.UserName}</td>
                        <td>
                          <div className="d-flex align-items-center justify-content-between">
                            <span>
                              {visiblePasswords[row.Id || row.UserId || idx]
                                ? row.PasswordHash
                                : "••••••••"}
                            </span>
                            <button
                              type="button"
                              className="btn btn-xs btn-link p-0 ms-2"
                              style={{ border: "none", background: "none", color: "#6c757d" }}
                              onClick={() =>
                                setVisiblePasswords((prev) => ({
                                  ...prev,
                                  [row.Id || row.UserId || idx]: !prev[row.Id || row.UserId || idx],
                                }))
                              }
                            >
                              {visiblePasswords[row.Id || row.UserId || idx] ? (
                                <FaEye />
                              ) : (
                                <FaEyeSlash />
                              )}
                            </button>
                          </div>
                        </td>
                        <td>{row.MobileNo}</td>
                        <td>{row.Email}</td>
                        <td>{row.F_UserRole}</td>
                        <td>{row.IsActive ? tr("Yes") : tr("No")}</td>
                        <td>
                          {(row.IsOnline || row.isOnline) ? (
                            <span className="badge badge-success light">{tr("Online")}</span>
                          ) : (
                            <span className="badge badge-danger light">{tr("Offline")}</span>
                          )}
                        </td>
                        <td>
                          {(row.ActiveSessions || row.activeSessions) && (row.ActiveSessions || row.activeSessions).length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              {(row.ActiveSessions || row.activeSessions).map((session, sIdx) => (
                                <div key={sIdx} className="p-1 border rounded bg-light d-flex justify-content-between align-items-center" style={{ fontSize: '11px', lineHeight: '1.2' }}>
                                  <div>
                                    <strong>{tr("Device:")}</strong> {session.DeviceName || session.deviceName || "Unknown"}<br />
                                    <strong>{tr("IP:")}</strong> {session.IpAddress || session.ipAddress || "Unknown"}<br />
                                    <strong>{tr("MAC:")}</strong> {session.MacId || session.macId || "Unknown"}
                                  </div>
                                  {(session.ConnectionId || session.connectionId) && canEdit && (
                                    <button 
                                      className="btn btn-xs btn-danger p-1 ms-2" 
                                      style={{ fontSize: '9px', padding: '2px 5px', minWidth: '50px' }}
                                      onClick={() => handleForceLogout(session.ConnectionId || session.connectionId)}
                                      title={tr("Force Logout Device")}
                                    >{tr("\n                                      Logout\n                                    ")}</button>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted" style={{ fontSize: '11px' }}>{tr("No active sessions")}</span>
                          )}
                        </td>
                        <td>
                          {canEdit && <button className="btn btn-sm btn-secondary me-2" onClick={() => handleEdit(row.Id || row.UserId)}>{tr("Edit")}</button>}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={10} className="text-center">{tr("No records found")}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PageList_UserMasterCrud;
