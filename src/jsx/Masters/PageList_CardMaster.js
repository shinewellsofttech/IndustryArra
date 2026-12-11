import React, { useEffect, useState, useMemo } from "react"
import { FormControl } from "react-bootstrap"
import { useDispatch } from "react-redux"
import { useNavigate } from "react-router-dom"
import {
  Table,
  Spinner,
  Input,
  Container,
  Row,
  Col,
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
} from "reactstrap"
import { Button } from "react-bootstrap"
import Select from "react-select"
import { Fn_AddEditData, Fn_FillListData, Fn_GetReport } from "../../store/Functions";
import { API_WEB_URLS } from "../../constants/constAPI";
import axios from "axios";
import * as XLSX from "xlsx";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import usePagePermissions from "../../helpers/usePagePermissions";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";
const PageList_CardMaster = () => {
  useTranslation();
  const [State, setState] = useState({
    id: 0,
    FillArray: [],
    FillArray1: [],
    formData: {},
    OtherDataScore: [],
    isProgress: true,
  });
  const [gridData, setGridData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [excelData, setExcelData] = useState(null);
  const [fileName, setFileName] = useState("");
  const [F_ItemMaster, setItemMaster] = useState(0);
  const [selectedCML, setSelectedCML] = useState(0); // tracks F_ContainerMasterL for dropdown uniqueness
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [F_ContainerMaster, setContainerMaster] = useState(0);
  const [totals, setTotals] = useState({
    netAmount: 0,
    grossAmount: 0,
    taxAmount: 0,
    netExpense: 0,
    cashTotal: 0,
    onlineTotal: 0
  });
  const [expenseArr, setExpenseArr] = useState([]);
  const [Amount, setAmount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [IsSample, setIsSample] = useState(false);
  const [partQty, setPartQty] = useState("");
  const [itemOrderQty, setItemOrderQty] = useState(0);
  const [creationResults, setCreationResults] = useState([]);

  const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
  const authUserId = authUser?.id || authUser?.UserId || 1;
  const authToken = localStorage.getItem("token") || authUser?.token || "";
  const baseRoot = (API_WEB_URLS.BASE || "").endsWith("/") ? API_WEB_URLS.BASE : `${API_WEB_URLS.BASE}/`;

  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { canAdd, canEdit } = usePagePermissions('CardMaster');
  const API_URL = API_WEB_URLS.MASTER + "/0/token/MainMaster";
  // const API_URL1 = `${API_WEB_URLS.MASTER}/0/token/Items`;
  const API_URL3 = `${API_WEB_URLS.MASTER}/0/token/ItemsForJobCard`;
  const API_URL2 = `${API_WEB_URLS.MASTER}/0/token/ContainerMaster`;
  const API_URL_SAVE = "MainMasterExcel/0/token";
  const API_URL_SAVE1 = "MultiJobCard/0/token";
  const rtPage_Add = "/AddCard";
  const rtPage_Edit = "/AddCard";
  const rtPage_Job = "/jobcardform";

  useEffect(() => {
    fetchData();
  }, [dispatch]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // await Fn_FillListData(dispatch, setState, "FillArray", `${API_URL1}/Id/0`);
      await Fn_FillListData(dispatch, setState, "FillArray1", `${API_URL2}/Id/0`);

    } catch (error) {
      console.error("Error fetching data:", error);
      setGridData([]);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckboxChange = id => {
    setSelectedIds(prev =>
      prev.includes(id)
        ? prev.filter(selectedId => selectedId !== id)
        : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    const selectableIds = (gridData || [])
      .filter(item => selectedCML === 0 || Number(item?.RemainingQty ?? 1) > 0)
      .map(item => item?.Id);
    setSelectedIds(prev =>
      prev.length === selectableIds.length && selectableIds.length > 0 ? [] : selectableIds
    );
  };

  const btnAddOnClick = () => {
    navigate(rtPage_Add, { state: { Id: 0 } });
  };

  const btnEditOnClick = (Id) => {
    navigate(rtPage_Edit, { state: { Id } });
  };

  const fetchComponentStatusForCML = async (cml, itemIdFallback = 0) => {
    if (!cml) {
      setItemOrderQty(0);
      setPartQty("");
      await Fn_FillListData(dispatch, setGridData, "gridData", API_URL + "/Id/" + (itemIdFallback || 0));
      return;
    }
    try {
      const res = await axios.get(
        `${baseRoot}MultiJobCard/ComponentStatus/${authUserId || 0}/token/${cml}`,
        { headers: authToken ? { Authorization: `Bearer ${authToken}` } : {} }
      );
      const payload = res?.data?.data || {};
      const list = payload?.dataList || payload?.DataList || [];
      const lineQty = Number(payload?.header?.ItemOrderQty || 0);
      setItemOrderQty(lineQty);
      setGridData(list);
      const maxRem = list.reduce((mx, r) => Math.max(mx, Number(r.RemainingQty || 0)), 0);
      setPartQty(maxRem > 0 ? String(maxRem) : "");
    } catch (err) {
      console.error("Failed to fetch component card status:", err);
      await Fn_FillListData(dispatch, setGridData, "gridData", API_URL + "/Id/" + (itemIdFallback || 0));
    }
  };

  const btnCreateJobCard = async () => {
    if (!IsSample && selectedIds.length === 0) {
      alert(tr("Please select at least one row"));
      return;
    }

    const obj = State?.FillArray?.find(item => item.F_ContainerMasterL == selectedCML);
    if (!obj) {
      toast.error(tr("Please select a valid item before continuing."));
      return;
    }

    let effPartQty = null;
    if (!IsSample) {
      effPartQty = Number(partQty);
      if (!Number.isFinite(effPartQty) || effPartQty <= 0) {
        toast.error(tr("Please enter a valid Job Card quantity greater than 0."));
        return;
      }
      if (itemOrderQty > 0 && itemOrderQty % 1 === 0 && effPartQty % 1 !== 0) {
        toast.error(tr("Job Card quantity must be a whole number."));
        return;
      }
      const selectedRows = (gridData || []).filter(r => selectedIds.includes(r?.Id));
      const tooHighRow = selectedRows.find(r => effPartQty > Number(r.RemainingQty ?? itemOrderQty));
      if (tooHighRow) {
        toast.error(`${tooHighRow.ComponentName}: ${tr("Requested qty exceeds remaining qty")} (${tooHighRow.RemainingQty}).`);
        return;
      }
    }

    const vformData = new FormData();
    vformData.append("F_ContainerMasterL", obj.F_ContainerMasterL);
    vformData.append("IsSample", IsSample);
    vformData.append("UserId", authUserId || 1);

    if (!IsSample) {
      const selectedIdsString = (selectedIds || []).join(',');
      vformData.append("IdList", selectedIdsString);
      vformData.append("PartQty", String(effPartQty));
    }

    setIsSubmitting(true);
    setCreationResults([]);
    const navigateToJobCardForm = () => {
      navigate(rtPage_Job, {
        state: {
          prefillContainerId: F_ContainerMaster,
          prefillItemId: F_ItemMaster,
        },
      });
    };

    try {
      const res = await axios.post(
        `${baseRoot}MultiJobCard/${authUserId || 0}/token`,
        vformData,
        { headers: authToken ? { Authorization: `Bearer ${authToken}` } : {} }
      );
      const resData = res?.data;
      const results = resData?.data?.results || resData?.Data?.results || [];
      setCreationResults(Array.isArray(results) ? results : []);

      toast.success(({ closeToast }) => (
        <div>{resData?.message || tr("Job cards created successfully.")}{" "}
          <button
            type="button"
            onClick={() => {
              closeToast();
              navigateToJobCardForm();
            }}
            style={{
              border: "none",
              background: "transparent",
              textDecoration: "underline",
              color: "#0d6efd",
              cursor: "pointer",
              padding: 0,
              fontWeight: 600,
            }}
          >{tr("Click here to go to JobCardForm")}</button>
        </div>
      ), {
        closeOnClick: false,
      });
      setSelectedIds([]);
      await fetchComponentStatusForCML(obj.F_ContainerMasterL, obj.Id);
    } catch (error) {
      console.error("Error while creating job cards", error);
      const errMsg = error?.response?.data?.message || error?.response?.data?.Message || tr("Unable to create job cards. Please try again.");
      const results = error?.response?.data?.data?.results || error?.response?.data?.Data?.results || [];
      if (Array.isArray(results) && results.length > 0) setCreationResults(results);
      toast.error(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };









  const handleSaveExcelData = async (event) => {
    event.preventDefault();
    try {
      const formData = new FormData();

      formData.append("UserId", 1);
      formData.append("F_ItemMaster", F_ItemMaster);
      formData.append("Data", JSON.stringify(excelData));

      await Fn_AddEditData(
        dispatch,
        setState,
        { arguList: { id: State.id, formData } },
        API_URL_SAVE,
        true,
        "memberid",
        navigate,
        "/CardMaster"
      );
    } catch (error) {
      console.error("Error submitting form:", error);
      alert(tr("An error occurred while submitting the form. Please try again."));
    }
  };

  const handleAmountSubmit = async () => {
    try {
      const ExpenseIds = (expenseArr || []).map(item => item.Id).join(',');
      const SaleInvoiceIds = selectedIds;

      let vformData = new FormData();
      vformData.append("ExpenseIds", ExpenseIds);
      vformData.append("SaleInvoiceIds", SaleInvoiceIds);
      vformData.append("IsClear", true);
      vformData.append("F_ItemMaster", F_ItemMaster);
      vformData.append("IsFirstClear", true);
      vformData.append("Amount", Amount);

      await Fn_AddEditData(
        dispatch,
        setState,
        { arguList: { id: State.id, formData: vformData } },
        API_URL_SAVE,
        true,
        "memberid"
      );

      setIsModalOpen(false);
      setAmount(0);
      setExpenseArr([]);
      fetchData();
    } catch (error) {
      console.error("Error submitting amount:", error);
      alert(tr("Error submitting amount"));
    }
  };

  // Pagination calculations
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = (gridData || []).slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil((gridData?.length || 0) / itemsPerPage);

  const changePage = pageNumber => {
    setCurrentPage(Math.max(1, Math.min(pageNumber, totalPages)));
  };

  const handleItemMasterChange = async (selectedOption) => {
    const cml = selectedOption ? selectedOption.value : 0;
    setSelectedCML(cml);
    const foundItem = State?.FillArray?.find(item => item.F_ContainerMasterL == cml);
    const itemId = foundItem ? foundItem.Id : 0;
    setItemMaster(itemId);
    setSelectedIds([]);
    setCreationResults([]);
    setCurrentPage(1);
    await fetchComponentStatusForCML(cml, itemId);
  };

  const handleContainerMasterChange = async (e) => {
    const value = e.target.value;
    setContainerMaster(value);
    setSelectedIds([]); // Clear selected rows when dropdown changes
    setItemMaster(0); // Reset Item Master dropdown
    setSelectedCML(0); // Reset F_ContainerMasterL tracking
    // Call API to get data related to the selected container
    // const obj = State.FillArray1.find(item => item.Id == value);
    if (value) {
      setLoading(true);
      try {
        await Fn_FillListData(dispatch, setState, "FillArray", `${API_URL3}/Id/${value}`);
        await Fn_FillListData(dispatch, setGridData, "gridData", API_URL + "/Id/0");
      } catch (error) {
        console.error("Error fetching container data:", error);
        setGridData([]);
      } finally {
        setLoading(false);
      }
    }
  };

  // Memoize item options for react-select
  // Use F_ContainerMasterL as value so items with the same Id (but different quantities/lines) are treated as distinct
  const itemOptions = useMemo(() => {
    return State?.FillArray?.length > 0
      ? State.FillArray.map((option) => ({
        value: option.F_ContainerMasterL,
        label: `${option.Name} - ${option.ItemCode}`,
      }))
      : [];
  }, [State?.FillArray]);

  // Memoize selected item value for react-select
  // Match by F_ContainerMasterL (selectedCML) to correctly highlight the unique row
  const selectedItem = useMemo(() => {
    if (!selectedCML || !State?.FillArray?.length) return null;
    const foundOption = State.FillArray.find((option) => option.F_ContainerMasterL == selectedCML);
    return foundOption
      ? {
        value: foundOption.F_ContainerMasterL,
        label: `${foundOption.Name} - ${foundOption.ItemCode}`,
      }
      : null;
  }, [selectedCML, State?.FillArray]);

  return (
    <Container fluid className="page-content">
      <ToastContainer position="top-right" autoClose={3000} />
      {isSubmitting && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0, 0, 0, 0.45)",
            zIndex: 2000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div style={{ textAlign: "center", color: "#fff" }}>
            <Spinner color="light" />
            <div className="mt-2">{tr("Processing...")}</div>
          </div>
        </div>
      )}
      {/* <Breadcrumbs title={breadCrumbTitle} breadcrumbItem={breadcrumbItem} /> */}
      <Row className="mb-3 align-items-center">
        <Col md="2">
          <h4 className="page-title mb-0" style={{ fontFamily: 'Poppins' }}>{tr("Card Master")}</h4>
        </Col>
        <Col md="2">
          <div>
            <label className="form-label mb-1 small">{tr("Shipment")}</label>
            <select
              className="form-control form-control-sm"
              name="F_ContainerMaster"
              onChange={handleContainerMasterChange}
              value={F_ContainerMaster}
            >
              <option value="">{tr("Select Shipment")}</option>
              {State?.FillArray1?.length > 0 &&
                State.FillArray1.map((option) => (
                  <option key={option.Id} value={option.Id}>
                    {option.Name}
                  </option>
                ))}
            </select>
          </div>
        </Col>
        <Col md="2">
          <div>
            <label className="form-label mb-1 small">{tr("Item")}</label>
            <Select
              isSearchable
              name="F_ItemMaster"
              options={itemOptions}
              value={selectedItem}
              onChange={handleItemMasterChange}
              placeholder={tr("Select Item")}
              isClearable
              styles={{
                control: (base) => ({
                  ...base,
                  minHeight: "31px",
                  fontSize: "14px",
                }),
                menu: (base) => ({
                  ...base,
                  zIndex: 9999,
                }),
                placeholder: (base) => ({
                  ...base,
                  fontSize: "14px",
                }),
                option: (base) => ({
                  ...base,
                  fontSize: "14px",
                }),
              }}
              classNamePrefix="react-select"
            />
          </div>
        </Col>
        <Col md="2">
          {excelData && F_ItemMaster && (
            <Button
              type="button"
              onClick={handleSaveExcelData}
              variant="primary"
              size="sm"
              className="w-100"
            >{tr("\n              Save Excel\n            ")}</Button>
          )}
        </Col>
        <Col md="1">
          {canAdd && (
            <Button
              type="button"
              onClick={btnAddOnClick}
              variant="success"
              size="sm"
            >{tr("\n              Add New\n            ")}</Button>
          )}
        </Col>
      </Row>

      <Row className="mb-2 align-items-center">
        <Col md="3">
          <div className="d-flex align-items-center">
            <Button
              type="button"
              onClick={btnCreateJobCard}
              variant="warning"
              disabled={(!canAdd && !canEdit) || (!IsSample && selectedIds.length === 0)}
              size="sm"
              className="me-2"
            >{tr("Create Job Card")}</Button>
            {selectedIds.length > 0 && (
              <span className="badge bg-primary">
                {selectedIds.length}{tr(" selected")}
              </span>
            )}
          </div>
        </Col>
        {selectedCML > 0 && !IsSample && (
          <Col md="4">
            <div className="d-flex align-items-center gap-2">
              <label className="form-label mb-0 small fw-semibold text-nowrap">
                {tr("Qty for this Job Card")}:
              </label>
              <FormControl
                type="number"
                size="sm"
                min="1"
                step="1"
                value={partQty}
                onChange={(e) => setPartQty(e.target.value)}
                style={{ width: "100px", fontWeight: 700 }}
                disabled={!canAdd && !canEdit}
              />
              {itemOrderQty > 0 && (
                <span className="badge bg-info text-dark text-nowrap">
                  {tr("Item Qty")}: {itemOrderQty}
                </span>
              )}
            </div>
          </Col>
        )}
        <Col md="2">
          <div className="d-flex align-items-center">
            <Input
              type="checkbox"
              checked={IsSample}
              onChange={(e) => setIsSample(e.target.checked)}
              disabled={!canAdd && !canEdit}
              className="me-2"
            />
            <label className="form-label mb-0 small">{tr("Is Sample")}</label>
          </div>
        </Col>
      </Row>
      {creationResults.length > 0 && (
        <Row className="mb-2">
          <Col>
            <div className="alert alert-light border py-2 px-3 mb-0 small d-flex flex-wrap gap-2 align-items-center">
              <strong className="me-1">{tr("Result")}:</strong>
              {creationResults.map((r, idx) => (
                <span
                  key={idx}
                  className={`badge ${r.Status === "CREATED" ? "bg-success" : r.Status === "SKIPPED" ? "bg-secondary" : "bg-danger"}`}
                >
                  {r.ComponentName}: {r.Message}
                </span>
              ))}
            </div>
          </Col>
        </Row>
      )}

      <Row>
        <Col>
          {loading ? (
            <div className="text-center my-4">
              <Spinner color="primary" />
              <p>{tr("Loading data...")}</p>
            </div>
          ) : (
            <div
              style={{
                overflowX: "auto",
                height: "calc(100vh - 250px)",
                overflowY: "auto",
                width: "100%",
                margin: "0",
                padding: "0",
              }}
            >
              <Table
                bordered
                hover
                responsive
                className="table-striped"
                style={{
                  width: "100%",
                  margin: "0",
                  fontSize: "14px",
                }}
              >
                <thead style={{ position: "sticky", top: 0, zIndex: 1 }}>
                  <tr>
                    <th>
                      <Input
                        type="checkbox"
                        onChange={handleSelectAll}
                        checked={
                          selectedIds.length === (gridData?.length || 0) &&
                          (gridData?.length || 0) > 0
                        }
                        disabled={(!canAdd && !canEdit) || (gridData?.length || 0) === 0}
                      />
                    </th>
                    <th>{tr("Id")}</th>
                    <th>{tr("Category")}</th>
                    <th>{tr("Component")}</th>
                    {selectedCML > 0 && (
                      <>
                        <th>{tr("Item Qty")}</th>
                        <th>{tr("Already Carded")}</th>
                        <th>{tr("Remaining")}</th>
                        <th>{tr("Parts")}</th>
                      </>
                    )}
                    <th>{tr("Job Card No")}</th>
                    <th>{tr("Length 1")}</th>
                    <th>{tr("Width 1")}</th>
                    <th>{tr("Thickness 1")}</th>
                    <th>{tr("Qty 1")}</th>
                    <th>{tr("Length 2")}</th>
                    <th>{tr("Width 2")}</th>
                    <th>{tr("Thickness 2")}</th>
                    <th>{tr("Qty 2")}</th>
                    <th>{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {currentItems.length > 0 ? (
                    currentItems.map(item => {
                      const remQty = selectedCML > 0 ? Number(item?.RemainingQty ?? 0) : 1;
                      const isFullyCarded = selectedCML > 0 && remQty <= 0;
                      return (
                      <tr key={item?.Id || Math.random()} style={isFullyCarded ? { backgroundColor: "#f0fdf4" } : undefined}>
                        <td>
                          <Input
                            type="checkbox"
                            checked={selectedIds.includes(item?.Id)}
                            onChange={() => handleCheckboxChange(item?.Id)}
                            disabled={(!canAdd && !canEdit) || isFullyCarded}
                          />
                        </td>
                        <td>{item?.Id || "N/A"}</td>
                        <td>{item?.CategoryName || "N/A"}</td>
                        <td>{item?.ComponentName || "N/A"}</td>
                        {selectedCML > 0 && (
                          <>
                            <td className="fw-semibold">{Number(item?.ItemOrderQty || 0)}</td>
                            <td>{Number(item?.CardedQty || 0)}</td>
                            <td>
                              {isFullyCarded ? (
                                <span className="badge bg-success">{tr("Fully Carded")}</span>
                              ) : (
                                <span className="badge bg-warning text-dark">{remQty}</span>
                              )}
                            </td>
                            <td style={{ maxWidth: "220px", fontSize: "12px" }}>
                              {item?.PartsSummary ? (
                                <span className="text-primary fw-semibold">{item.PartsSummary}</span>
                              ) : (
                                <span className="text-muted">-</span>
                              )}
                            </td>
                          </>
                        )}
                        <td>{item?.JobCardNo || "N/A"}</td>
                        <td>{item?.L1?.toFixed(2) || "0.00"}</td>
                        <td>{item?.W1?.toFixed(2) || "0.00"}</td>
                        <td>{item?.T1?.toFixed(2) || "0.00"}</td>
                        <td>{item?.Qty1?.toFixed(2) || "0.00"}</td>
                        <td>{item?.L2?.toFixed(2) || "0.00"}</td>
                        <td>{item?.W2?.toFixed(2) || "0.00"}</td>
                        <td>{item?.T2?.toFixed(2) || "0.00"}</td>
                        <td>{item?.Qty2?.toFixed(2) || "0.00"}</td>
                        <td>
                          {canEdit && (
                            <Button
                              variant="warning"
                              size="sm"
                              onClick={() => btnEditOnClick(item?.Id)}
                            >{tr("Edit")}</Button>
                          )}
                        </td>
                      </tr>
                    )})
                  ) : (
                    <tr>
                      <td colSpan={selectedCML > 0 ? "18" : "14"} className="text-center">{tr("No data available")}</td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </div>
          )}
        </Col>
      </Row>

      <Row className="mt-3">
        <Col>
          <Button onClick={() => changePage(1)} disabled={currentPage === 1}>
            {"<<"}
          </Button>{" "}
          <Button
            onClick={() => changePage(currentPage - 1)}
            disabled={currentPage === 1}
          >
            {"<"}
          </Button>{" "}
          <Button
            onClick={() => changePage(currentPage + 1)}
            disabled={currentPage === totalPages}
          >
            {">"}
          </Button>{" "}
          <Button
            onClick={() => changePage(totalPages)}
            disabled={currentPage === totalPages}
          >
            {">>"}
          </Button>{" "}
          <span>{tr("\n            Page")}{" "}
            <strong>
              {currentPage}{tr(" of ")}{totalPages}
            </strong>{" "}
          </span>
          <span>{tr("\n            | Go to page:")}{" "}
            <input
              type="number"
              value={currentPage}
              onChange={e => changePage(Number(e.target.value))}
              style={{ width: "50px" }}
            />
          </span>
        </Col>
      </Row>

      {/* Modal for showing totals */}
      <Modal
        isOpen={isModalOpen}
        toggle={() => setIsModalOpen(!isModalOpen)}
        size="xl"
        centered
      >
        <ModalHeader toggle={() => setIsModalOpen(!isModalOpen)}>{tr("\n          Collected Amount Details\n        ")}</ModalHeader>
        <ModalBody>
          <Row>
            <Col lg="6">
              <Table
                bordered
                hover
                responsive
                style={{
                  maxHeight: "400px", /* Adjust the height as needed */
                  overflowY: "auto", /* Vertical scroll */
                  overflowX: "auto", /* Horizontal scroll */
                  display: "block",
                  border: "2px solid black", /* Black border around the table */
                }}
              >
                <thead className="thead-dark">
                  <tr>
                    <th>{tr("SalesPersonName")}</th>
                    <th>{tr("Remarks")}</th>
                    <th>{tr("Amount")}</th>
                    <th>{tr("DateOfCreation")}</th>
                  </tr>
                </thead>
                <tbody>
                  {expenseArr?.length > 0 ? (
                    expenseArr.map(item => (
                      <tr key={item?.Id || Math.random()}>
                        <td>{item?.SalesPersonName || "N/A"}</td>
                        <td>{item?.Remarks || "N/A"}</td>
                        <td>{item?.Amount || "N/A"}</td>
                        <td>{item?.DateOfCreation || "N/A"}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="11" className="text-center">{tr("\n                        No data available\n                      ")}</td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </Col>

            <Col lg="6" > {/* Vertical line between tables */}
              <Row>
                <Table
                  bordered
                  hover
                  responsive
                  style={{
                    border: "2px solid black", /* Black border around the table */
                  }}
                >
                  <thead className="thead-dark">
                    <tr>
                      <th>{tr("Net Amount")}</th>
                      <th>{tr("Total Amount")}</th>
                      <th>{tr("Tax Amount")}</th>
                      <th>{tr("Total Expense")}</th>
                      <th>{tr("Cash Amount")}</th>
                      <th>{tr("Online Amount")}</th>
                      <th>{tr("Net-Expense")}</th>
                      <th>{tr("Total - Expense")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{totals.netAmount.toFixed(2)}</td>
                      <td>{totals.grossAmount.toFixed(2)}</td>
                      <td>{totals.taxAmount.toFixed(2)}</td>
                      <td>{parseFloat(totals.netExpense ?? 0).toFixed(2)}</td>
                      <td>{parseFloat(totals.cashTotal ?? 0).toFixed(2)}</td>
                      <td>{parseFloat(totals.onlineTotal ?? 0).toFixed(2)}</td>
                      <td>
                        {(totals.grossAmount - (parseFloat(totals.netExpense) || 0)).toFixed(2)}
                      </td>
                    </tr>
                  </tbody>
                </Table>
              </Row>
              <Row className="mb-2">
                <Col md="3">
                  <FormControl
                    type="number"
                    value={Amount}
                    onChange={e => setAmount(e.target.value)}
                    className="mb-2"
                  />
                </Col>

                <Col md="3">
                  <Button
                    type="button"
                    onClick={handleAmountSubmit}
                    variant="success"
                    className="mb-2"
                  >{tr("\n                    Submit\n                  ")}</Button>
                </Col>
              </Row>
            </Col>
          </Row>

        </ModalBody>
        <ModalFooter>
          <Button color="secondary" onClick={() => setIsModalOpen(false)}>{tr("\n            Close\n          ")}</Button>
        </ModalFooter>
      </Modal>
    </Container>
  )
}

export default PageList_CardMaster
