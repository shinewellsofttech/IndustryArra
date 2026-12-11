import React, { useEffect, useState } from "react";
import { Row, Col, Button } from "react-bootstrap";
import { Fn_AddEditData, Fn_FillListData, Fn_GetReport } from "../../store/Functions";
import { API_WEB_URLS } from "../../constants/constAPI";
import axios from "axios";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { generateQRCodeSVG, getBarcodeValue } from "./BarcodeHelper";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";

const MetalJobCard = ({F_ItemMaster, F_CategoryMaster, F_ContainerMaster, F_ContainerMasterL}) => {
  useTranslation();
  const [State, setState] = useState({
    id: 0,
    FillArray: [],
    FillArray1: [],
    formData: {},
    OtherDataScore: [],
    isProgress: true,
  });
  const [gridData, setGridData] = useState();
  const [loading, setLoading] = useState(true);
const [jobCardArray, setJobCardArray] = useState([]);

  // Add dummy machine array data

const [machineArray, setMachineArray] = useState( []);
const API_URL = `${API_WEB_URLS.MASTER}/0/token/ContainerMaster`;
const API_URL_SAVE = "GetJobCard/0/token";
const API_URL_SAVE1 = "GetJobCardL/0/token";
const dispatch = useDispatch();
const navigate = useNavigate();

const [isPdfGenerating, setIsPdfGenerating] = useState(false);
const [pdfProgress, setPdfProgress] = useState({ current: 0, total: 0 });

  const [selectedJobCardIds, setSelectedJobCardIds] = useState([]);
  const [drawingsData, setDrawingsData] = useState({});
  const [drawingsLoading, setDrawingsLoading] = useState({});

const authUser = JSON.parse(localStorage.getItem("authUser") || "{}");
const authUserId = authUser?.id || authUser?.UserId || 1;
const authToken = localStorage.getItem("token") || authUser?.token || "";
const baseRoot = (API_WEB_URLS.BASE || "").endsWith("/") ? API_WEB_URLS.BASE : `${API_WEB_URLS.BASE}/`;

const isPartialCard = (jc) =>
  Boolean(jc?.IsPartial) || Number(jc?.PartNo || 1) > 1 || (Number(jc?.ItemOrderQty || 0) > 0 && Number(jc?.OrderQty || 0) < Number(jc?.ItemOrderQty || 0));

const handleDeleteUnstartedPart = async (jc) => {
  if (!window.confirm(`Delete unstarted Part ${jc.PartNo || 1} (${jc.JobCardNo}, Qty ${jc.OrderQty})? Remaining qty will be freed.`)) return;
  try {
    const res = await axios.delete(
      `${baseRoot}MultiJobCard/Part/${authUserId || 0}/token/${jc.ID}`,
      { headers: authToken ? { Authorization: `Bearer ${authToken}` } : {} }
    );
    alert(res?.data?.message || tr("Part deleted successfully."));
    await fetchData();
  } catch (err) {
    alert(err?.response?.data?.message || tr("Unable to delete part."));
  }
};

useEffect(() => {
  fetchData();
}, [dispatch, F_ContainerMaster, F_CategoryMaster, F_ItemMaster, F_ContainerMasterL]);

// Fetch drawings for all job cards
useEffect(() => {
  const fetchDrawingsForJobCards = async () => {
    if (jobCardArray.length === 0) return;

    const API_URL_DRAWINGS = `${API_WEB_URLS.MASTER}/0/token/ComponentPhoto`;
    
    for (const jobCard of jobCardArray) {
      if (jobCard.F_ComponentsMaster && !drawingsData[jobCard.F_ComponentsMaster]) {
        setDrawingsLoading(prev => ({ ...prev, [jobCard.F_ComponentsMaster]: true }));
        
        try {
          const result = await Fn_FillListData(dispatch, setState, "FillArray5", `${API_URL_DRAWINGS}/Id/${jobCard.F_ComponentsMaster}`);
          
          setDrawingsData(prev => ({
            ...prev,
            [jobCard.F_ComponentsMaster]: Array.isArray(result) && result.length > 0 ? result : []
          }));
        } catch (error) {
          console.error(`Error fetching drawings for component ${jobCard.F_ComponentsMaster}:`, error);
          setDrawingsData(prev => ({
            ...prev,
            [jobCard.F_ComponentsMaster]: []
          }));
        } finally {
          setDrawingsLoading(prev => ({ ...prev, [jobCard.F_ComponentsMaster]: false }));
        }
      }
    }
  };

  fetchDrawingsForJobCards();
}, [jobCardArray, dispatch]);

const fetchData = async () => {
  setLoading(true);
  try {
    await Fn_FillListData(dispatch, setState, "FillArray", `${API_URL}/Id/0`);
    try {
        let vformData = new FormData();
        vformData.append("F_ContainerMasterL", F_ContainerMasterL);
        vformData.append("Categories", F_CategoryMaster);
        vformData.append("F_ItemMaster", F_ItemMaster);
  
        // Fetch job cards and machines for selected container
        await Fn_GetReport(
          dispatch,
          setJobCardArray,
          "tenderData",
          API_URL_SAVE,
          { arguList: { id: 0, formData: vformData } },
          true
        );
        
        await Fn_GetReport(
          dispatch,
          setMachineArray,
          "tenderData",
          API_URL_SAVE1,
          { arguList: { id: 0, formData: vformData } },
          true
        );
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }

  
  // await Fn_GetReport(dispatch,setJobCardArray,"tenderData", API_URL_SAVE, { arguList: { id: 0, formData: vformData } }  , true);
  // await Fn_GetReport(dispatch,setMachineArray,"tenderData", API_URL_SAVE1, { arguList: { id: 0, formData: vformData } }  , true);
  } catch (error) {
    console.error("Error fetching data:", error);
    setGridData([]);
  } finally {
    setLoading(false);
  }
};

  const handleChange = (machineId, event) => {
    const { name, value } = event.target;
    const updatedMachineArray = machineArray.map(machine => 
      machine.ID === machineId ? { ...machine, [name]: value } : machine
    );
    setMachineArray(updatedMachineArray);
  };

  // Function to find machine details for a specific job card
  const getMachineDetails = (jobCardId) => {
    return machineArray.filter(machine => machine.F_JobCardMaster === jobCardId) || [];
  };

  // Handle individual job card selection
  const handleJobCardSelect = (jobCardId) => {
    setSelectedJobCardIds((prev) =>
      prev.includes(jobCardId)
        ? prev.filter((id) => id !== jobCardId)
        : [...prev, jobCardId]
    );
  };

  // Handle select all
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedJobCardIds(jobCardArray.map((card) => card.ID));
    } else {
      setSelectedJobCardIds([]);
    }
  };

  // Check if all are selected
  const isAllSelected = jobCardArray.length > 0 && selectedJobCardIds.length === jobCardArray.length;

  const handlePrintPDF = async () => {
    try {
      setIsPdfGenerating(true);
      const pdf = new jsPDF('p', 'mm', 'a4');
      const jobCards = document.getElementsByClassName('job-card');

      // Only include selected job cards
      const selectedIndexes = jobCardArray
        .map((card, idx) => (selectedJobCardIds.includes(card.ID) ? idx : -1))
        .filter((idx) => idx !== -1);

      // A4 dimensions in mm
      const pageWidth = 210; // Proper A4 width
      const margin = 10; // Increased margin to ensure borders are visible
      const usableWidth = pageWidth - (margin * 2);

      setPdfProgress({ current: 0, total: selectedIndexes.length });

      for (let i = 0; i < selectedIndexes.length; i++) {
        setPdfProgress(prev => ({ ...prev, current: i + 1 }));

        await new Promise(resolve => setTimeout(resolve, 500));

        const cardIdx = selectedIndexes[i];
        const canvas = await html2canvas(jobCards[cardIdx], {
          scale: 2,
          useCORS: true,
          logging: true,
          backgroundColor: '#ffffff',
          width: jobCards[cardIdx].offsetWidth,
          height: jobCards[cardIdx].offsetHeight,
          onclone: (document) => {
            const element = document.getElementsByClassName('job-card')[cardIdx];
            if (element) {
              // Ensure proper width with border consideration
              element.style.width = 'calc(100% - 20px)'; // Account for borders and padding
              element.style.maxWidth = 'calc(100% - 20px)';
              element.style.margin = '10px';
              element.style.padding = '15px';
              element.style.boxSizing = 'border-box';

              // Ensure borders are preserved
              element.style.border = '1px solid #000000';

              // Adjust table width with border consideration
              const tables = element.getElementsByTagName('table');
              for (let table of tables) {
                table.style.width = '100%';
                table.style.maxWidth = '100%';
                table.style.tableLayout = 'fixed';
                table.style.border = '1px solid #000000';
                table.style.borderCollapse = 'collapse';
                table.style.boxSizing = 'border-box';
              }

              // Adjust all columns and rows
              const cols = element.getElementsByClassName('col');
              for (let col of cols) {
                col.style.padding = '8px';
                col.style.boxSizing = 'border-box';
                // Ensure borders are maintained
                if (col.style.borderRight) {
                  col.style.borderRight = col.style.borderRight;
                }
                if (col.style.borderBottom) {
                  col.style.borderBottom = col.style.borderBottom;
                }
              }

              // Adjust row spacing
              const rows = element.getElementsByClassName('row');
              for (let row of rows) {
                row.style.marginLeft = '0';
                row.style.marginRight = '0';
                row.style.boxSizing = 'border-box';
              }

              // Ensure all table cells maintain their borders
              const tableCells = element.querySelectorAll('td, th');
              for (let cell of tableCells) {
                cell.style.border = '1px solid #000000';
                cell.style.boxSizing = 'border-box';
              }

              // Let height be determined by content
              element.style.height = 'auto';
              element.style.minHeight = 'auto';
              element.style.maxHeight = 'none';
            }
          }
        });

        const imgData = canvas.toDataURL('image/jpeg', 1.0);

        if (i > 0) {
          pdf.addPage();
        }

        const imgRatio = canvas.height / canvas.width;
        const imgWidth = usableWidth;
        const imgHeight = imgWidth * imgRatio;
        const xPos = margin;
        const yPos = margin;

        pdf.addImage(imgData, 'JPEG', xPos, yPos, imgWidth, imgHeight, undefined, 'FAST');
      }

      pdf.save(`JobCards_Container_${F_ContainerMaster}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
    } finally {
      setIsPdfGenerating(false);
      setPdfProgress({ current: 0, total: 0 });
    }
  };

  const generatePrintHTML = (selectedJobCards) => {
    const jobCards = jobCardArray.filter(card => selectedJobCards.includes(card.ID));
    
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          @page {
            size: A4;
            margin: 10mm;
          }
          @media print {
            body {
              margin: 0;
              padding: 0;
            }
            .job-card {
              width: 190mm;
              height: 277mm;
              padding: 5mm;
              box-sizing: border-box;
              margin: 0 auto;
              font-family: Arial, sans-serif;
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              position: relative;
              display: flex;
              flex-direction: column;
              overflow: hidden;
            }

            .page-break-before {
              page-break-before: always !important;
              break-before: page !important;
            }

            .header {
              height: 11mm;
              text-align: center;
              font-size: 14px;
              font-weight: bold;
              margin-bottom: 2mm;
              color: #000000;
            }

            .top-info {
              height: 45mm;
              margin-bottom: 2mm;
            }

            .dimensions-section {
              height: 40mm;
              margin-bottom: 2mm;
            }

            .drawing-section {
              height: 180mm;
              margin: 2mm 0;
              border: 1px solid #000;
              padding: 2mm;
              display: flex;
              flex-direction: column;
              align-items: center;
            }

            .drawing-section .label {
              height: 5mm;
              font-size: 11px;
              margin-bottom: 1mm;
              font-weight: bold;
            }

            .drawing-container {
              flex: 1;
              width: 100%;
              display: flex;
              flex-direction: column;
              align-items: center;
              overflow: hidden;
            }

            .drawing-image {
              max-width: 100%;
              max-height: 100%;
              object-fit: contain;
            }

            .small-drawings {
              height: 25%;
              width: 100%;
              display: flex;
              justify-content: center;
              gap: 2mm;
              margin-top: 1mm;
            }

            .small-drawing {
              max-width: 30%;
              height: 100%;
              object-fit: contain;
            }

            .machine-table-section {
              height: 35mm;
              margin: 2mm 0;
            }

            .job-card[data-machine-rows="6"] .machine-table-section { height: 40mm; }
            .job-card[data-machine-rows="7"] .machine-table-section { height: 45mm; }
            .job-card[data-machine-rows="8"] .machine-table-section { height: 50mm; }
            .job-card[data-machine-rows="9"] .machine-table-section { height: 55mm; }
            .job-card[data-machine-rows="10"] .machine-table-section { height: 60mm; }

            .machine-table {
              width: 100%;
              border-collapse: collapse;
              table-layout: fixed;
            }

            .machine-table th:first-child,
            .machine-table td:first-child {
              width: 12mm;
            }

            .machine-table th:nth-child(2),
            .machine-table td:nth-child(2) {
              width: 18mm;
            }

            .machine-table th:nth-child(3),
            .machine-table td:nth-child(3) {
              width: auto;
              white-space: normal;
              word-break: break-word;
              text-align: left;
              padding: 1.5mm 2mm;
            }

            .machine-table th:nth-child(4),
            .machine-table td:nth-child(4) {
              width: 15mm;
            }

            .machine-table th:nth-child(5),
            .machine-table td:nth-child(5) {
              width: 12mm;
            }

            .machine-table th:nth-child(6),
            .machine-table td:nth-child(6) {
              width: 12mm;
            }

            .machine-table th:nth-child(7),
            .machine-table td:nth-child(7) {
              width: 24mm;
            }

            .machine-table th:nth-child(8),
            .machine-table td:nth-child(8) {
              width: 24mm;
            }

            .machine-table th:nth-child(9),
            .machine-table td:nth-child(9) {
              width: 20mm;
            }

            .machine-table th:nth-child(10),
            .machine-table td:nth-child(10) {
              width: 22mm;
            }

            .machine-table td:nth-child(3) {
              text-align: left !important;
              padding-left: 2mm !important;
              padding-right: 2mm !important;
              font-size: 10px !important;
              white-space: normal !important;
              word-wrap: break-word !important;
            }

            .machine-table th {
              padding: 1.5mm 1mm;
              font-size: 9px;
              text-align: center;
              line-height: 1.4;
              background-color: #f0f0f0;
              white-space: normal;
              word-wrap: break-word;
              vertical-align: middle;
              font-weight: 700;
              height: 8mm;
              border: 1px solid #000;
            }

            .machine-table td {
              padding: 1.5mm 1mm;
              font-size: 9px;
              text-align: center;
              line-height: 1.3;
              vertical-align: middle;
              height: 9mm;
              border: 1px solid #000;
            }

            .machine-table td:first-child {
              font-size: 11px !important;
              font-weight: 600 !important;
            }

            .notes-section {
              margin-top: 2mm;
              border: 1px solid #000;
              padding: 2mm;
            }

            .notes-section .label {
              font-size: 11px;
              margin-bottom: 1mm;
              font-weight: bold;
            }

            .notes-content {
              font-size: 10px;
              line-height: 1.2;
              overflow: auto;
              padding: 2mm;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 1mm;
            }

            th, td {
              border: 1px solid #000;
              padding: 1mm;
              text-align: left;
              font-size: 10px;
              line-height: 1.5;
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }

            th {
              background-color: #f0f0f0;
              font-weight: bold;
            }
          }
        </style>
      </head>
      <body>
        ${jobCards.map(jobCard => {
          const machineDetails = getMachineDetails(jobCard.ID);
          return `
            <div class="job-card" data-machine-rows="${machineDetails.length}">
              <div class="header" style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #000000; padding-bottom: 1px; height: 20mm; margin-bottom: 2mm; overflow: visible;">
                <span style="font-family: 'Copperplate Gothic Light'; font-size: 16px; font-weight: bold;">AARA DESIGN</span>
                <div style="display: flex; align-items: center; padding-right: 2mm; background: #ffffff; padding: 1mm; border-radius: 2px;">
                  ${generateQRCodeSVG(getBarcodeValue(jobCard, F_ContainerMasterL, F_ItemMaster, F_CategoryMaster))}
                </div>
              </div>
              
              <table>
                <tr class="info-row">
                  <td class="label" style="width: 25%">WOOD MACHINE CENTRE</td>
                  <td class="label" style="width: 15%">JOB CARD</td>
                  <td class="label" style="width: 10%">NO.</td>
                  <td style="width: 50%">${jobCard.JobCardNo || 'N/A'}${isPartialCard(jobCard) ? ` <span style="background:#dbeafe;color:#1e40af;padding:1px 5px;border-radius:3px;font-size:10px;">PART ${jobCard.PartNo || 1} · QTY ${jobCard.OrderQty}/${jobCard.ItemOrderQty || jobCard.OrderQty}</span>` : ''}</td>
                </tr>
              </table>

              <table>
                <tr class="info-row">
                  <td class="label" style="width: 20%">SHIPMENT NO</td>
                  <td style="width: 50%">${jobCard.ContainerNumber || 'N/A'}</td>
                  <td class="label" style="width: 15%">INSPECTION DATE</td>
                  <td style="width: 15%">${jobCard.InspectionDate || 'N/A'}</td>
                </tr>
                <tr class="info-row">
                  <td class="label">ITEM</td>
                  <td colspan="2">${jobCard.ItemName || 'N/A'}</td>
                  <td class="label">ORDER QTY: ${jobCard.OrderQty || 'N/A'}${isPartialCard(jobCard) && jobCard.ItemOrderQty ? ` (of ${jobCard.ItemOrderQty})` : ''}</td>
                </tr>
                <tr class="info-row">
                  <td class="label">BATCH CODE OF MATERIAL</td>
                  <td>${jobCard.BatchCode || ''}</td>
                  <td class="label">BATCH CODE OF POWDER</td>
                  <td>${jobCard.PowderBatchCode || ''}</td>
                </tr>
                <tr class="info-row">
                  <td class="label">COMPONENT</td>
                  <td>${jobCard.ComponentsName || 'N/A'}</td>
                  <td class="label">COMPONENT QTY.</td>
                  <td>${jobCard.ComponentQty || 'N/A'}</td>
                </tr>
              </table>

              <table class="dimensions-table">
                <tr>
                  <th colspan="4" class="label">Final Dimension (in mm)</th>
                </tr>
                <tr>
                  <td class="label" style="width: 25%">Length</td>
                  <td class="label" style="width: 25%">Width</td>
                  <td class="label" style="width: 25%">Thickness</td>
                  <td class="label" style="width: 25%"></td>
                </tr>
                <tr>
                  <td>${jobCard.F1 ? (jobCard.F1 % 1 === 0 ? Math.round(jobCard.F1) : jobCard.F1.toFixed(2)) : 'N/A'}</td>
                  <td>${jobCard.F2 ? (jobCard.F2 % 1 === 0 ? Math.round(jobCard.F2) : jobCard.F2.toFixed(2)) : 'N/A'}</td>
                  <td>${jobCard.F3 ? (jobCard.F3 % 1 === 0 ? Math.round(jobCard.F3) : jobCard.F3.toFixed(2)) : 'N/A'}</td>
                  <td></td>
                </tr>
              </table>

              <table class="machine-table" data-rows="${machineDetails.length}">
                <tr>
                  <th colspan="10" class="label">MACHINE SEQUENCING</th>
                </tr>
                <tr>
                  <th>M/C NO</th>
                  <th>DATE</th>
                  <th>M/C NAME</th>
                  <th>PROCESS</th>
                  <th>QTY</th>
                  <th>REJ</th>
                  <th>START TIME</th>
                  <th>END TIME</th>
                  <th>ALLOCATED TIME</th>
                  <th>OPERATOR NAME</th>
                </tr>
                ${machineDetails.map(machine => `
                  <tr>
                    <td>${machine.MachineNo || ''}</td>
                    <td>${machine.Date || ''}</td>
                    <td>${machine.MachineName || ''}</td>
                    <td>${machine.Process || ''}</td>
                    <td>${machine.Quantity || ''}</td>
                    <td>${machine.Rejection || ''}</td>
                    <td>${machine.StartTime || ''}</td>
                    <td>${machine.EndTime || ''}</td>
                    <td>${machine.AllocatedTime || ''}</td>
                    <td>${machine.UserName || ''}</td>
                  </tr>
                `).join('')}
              </table>

              <div class="notes-section">
                <div class="label">NOTES</div>
                <div class="notes-content">${jobCard.Notes || ''}</div>
              </div>
            </div>

            <!-- Page 2 -->
            <div class="job-card page-break-before">
              <div class="header" style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #000000; padding-bottom: 1px; height: 20mm; margin-bottom: 2mm; overflow: visible;">
                <span style="font-family: 'Copperplate Gothic Light'; font-size: 16px; font-weight: bold;">AARA DESIGN</span>
                <div style="display: flex; align-items: center; padding-right: 2mm; background: #ffffff; padding: 1mm; border-radius: 2px;">
                  ${generateQRCodeSVG(getBarcodeValue(jobCard, F_ContainerMasterL, F_ItemMaster, F_CategoryMaster))}
                </div>
              </div>
              
              <!-- Component Name - Centered Sub-header -->
              <table>
                <tr>
                  <td style="text-align: center; padding: 0.75rem; border-bottom: 1px solid #000000; font-weight: 700; font-size: 0.9rem;">
                    ${jobCard.ComponentsName || 'N/A'}
                  </td>
                </tr>
              </table>

              <!-- Dimensions Table -->
              <table class="dimensions-table">
                <tr>
                  <th style="border: 1px solid #000000; padding: 0.75rem; text-align: center; background-color: #f8f9fa; font-weight: 700;">Length (in mm)</th>
                  <th style="border: 1px solid #000000; padding: 0.75rem; text-align: center; background-color: #f8f9fa; font-weight: 700;">Width (in mm)</th>
                  <th style="border: 1px solid #000000; padding: 0.75rem; text-align: center; background-color: #f8f9fa; font-weight: 700;">Thickness (in mm)</th>
                </tr>
                <tr>
                  <td style="border: 1px solid #000000; padding: 0.75rem; text-align: center; font-weight: 600;">${jobCard.F1 ? (jobCard.F1 % 1 === 0 ? Math.round(jobCard.F1) : jobCard.F1.toFixed(2)) : 'N/A'}</td>
                  <td style="border: 1px solid #000000; padding: 0.75rem; text-align: center; font-weight: 600;">${jobCard.F2 ? (jobCard.F2 % 1 === 0 ? Math.round(jobCard.F2) : jobCard.F2.toFixed(2)) : 'N/A'}</td>
                  <td style="border: 1px solid #000000; padding: 0.75rem; text-align: center; font-weight: 600;">${jobCard.F3 ? (jobCard.F3 % 1 === 0 ? Math.round(jobCard.F3) : jobCard.F3.toFixed(2)) : 'N/A'}</td>
                </tr>
              </table>

              <div class="drawing-section" style="flex: 1; min-height: 400px; display: flex; flex-direction: column;">
                <div class="label">COMPONENT DRAWING</div>
                <div style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;">
                  ${drawingsData[jobCard.F_ComponentsMaster] && drawingsData[jobCard.F_ComponentsMaster].length > 0 ? `
                    <div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 2mm; width: 100%;">
                      ${drawingsData[jobCard.F_ComponentsMaster].map((drawing, index) => {
                        const imageCount = drawingsData[jobCard.F_ComponentsMaster].length;
                        let imageSize, containerSize;
                        
                        if (imageCount === 1) {
                          imageSize = "max-width: 150mm; max-height: 100mm;";
                          containerSize = "max-width: 160mm; min-width: 120mm; width: 100%;";
                        } else if (imageCount === 2) {
                          imageSize = "max-width: 80mm; max-height: 60mm;";
                          containerSize = "max-width: 90mm; min-width: 70mm; width: 48%;";
                        } else if (imageCount === 3) {
                          imageSize = "max-width: 60mm; max-height: 45mm;";
                          containerSize = "max-width: 70mm; min-width: 50mm; width: 32%;";
                        } else if (imageCount === 4) {
                          imageSize = "max-width: 50mm; max-height: 38mm;";
                          containerSize = "max-width: 60mm; min-width: 40mm; width: 24%;";
                        } else {
                          imageSize = "max-width: 40mm; max-height: 30mm;";
                          containerSize = "max-width: 50mm; min-width: 30mm; width: 20%;";
                        }
                        
                        return `
                          <div style="text-align: center; border: 1px solid #e2e8f0; padding: 1mm; border-radius: 2mm; background-color: #f8f9fa; ${containerSize}; flex: 1;">
                            <img src="${API_WEB_URLS.IMAGEURL}/${drawing.ImageDataNew}" style="width: 100%; ${imageSize} height: auto; object-fit: contain; border-radius: 1mm;" />
                          </div>
                        `;
                      }).join('')}
                    </div>
                  ` : '<div style="height: 60mm; display: flex; align-items: center; justify-content: center; color: #666;">No drawings available</div>'}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </body>
      </html>
    `;
  };

  const handlePrintJobCards = () => {
    if (selectedJobCardIds.length === 0) {
      alert(tr("Please select at least one job card to print"));
      return;
    }

    const printWindow = window.open('', '_blank');
    printWindow.document.write(generatePrintHTML(selectedJobCardIds));
    printWindow.document.close();

    // Wait for images to load before printing
    printWindow.onload = () => {
      printWindow.print();
      // Close the window after print dialog is closed (optional)
      printWindow.onafterprint = () => {
        printWindow.close();
      };
    };
  };

  // Replace the dummyJobCards array with the real data


  // Add dummy machine array data for each job card
 

  const handleBatchCodeChange = async (e, jobCardId, field) => {
    try {
      const newBatchCode = e.target.value;
      // Update local state
      const updatedJobCards = jobCardArray.map(card => 
        card.ID == jobCardId 
          ? { ...card, [field]: newBatchCode } 
          : card
      );
      setJobCardArray(updatedJobCards);
    } catch (error) {
      console.error('Error updating batch code:', error);
    }
  };

  const handleBulkBatchCodeChange = (e, field) => {
    const newBatchCode = e.target.value;
    // Update all job cards with the new batch code
    const updatedJobCards = jobCardArray.map(card => ({
      ...card,
      [field]: newBatchCode
    }));
    setJobCardArray(updatedJobCards);
  };

  const handleBatchCodeSubmit = async (batchCodesArray) => {
    try {
      const userData = JSON.parse(localStorage.getItem("authUser"));
      let vformData = new FormData();
      // Convert array to JSON string containing ID, BatchCode, and PowderBatchCode
      const batchCodeData = batchCodesArray.map(item => ({
        Id: item.ID,
        BatchCode: item.BatchCode || '',
        BatchCodePowder: item.PowderBatchCode || ''
      }));
      
      vformData.append("Data", JSON.stringify(batchCodeData));


      // Make API call to update batch codes
   await Fn_AddEditData(
    dispatch,
    setState,
    { arguList: { id: 0, formData : vformData } },
    'UpdateBatchCode/0/token',
    true,
    "memberid",
    navigate,
    "/JobCardForm"
   );
    } catch (error) {
      console.error('Error submitting batch codes:', error);
      alert(tr("Error updating batch codes. Please try again."));
    }
  };

  const handleBulkBatchCodeSubmit = async () => {
    try {
      // Filter and create array of job cards that have either BatchCode or PowderBatchCode
      const batchCodesArray = jobCardArray
        .filter(card => 
          (card.BatchCode && card.BatchCode.trim() !== '') || 
          (card.PowderBatchCode && card.PowderBatchCode.trim() !== '')
        );

      // Only proceed with API call if there are batch codes to update
      if (batchCodesArray.length > 0) {
        await handleBatchCodeSubmit(batchCodesArray);
      } else {
        alert(tr("No batch codes to update. Please enter at least one batch code."));
      }
    } catch (error) {
      console.error('Error submitting bulk batch codes:', error);
    }
  };

  return (
   <div className="print-safe-page">
    {isPdfGenerating && (
      <div className="no-print" style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 9999
      }}>
        <div style={{
          backgroundColor: '#fff',
          padding: '20px',
          borderRadius: '8px',
          textAlign: 'center',
          minWidth: '300px'
        }}>
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">{tr("Loading...")}</span>
          </div>
          <div style={{
            marginTop: '10px',
            color: '#000000',
            fontWeight: '500'
          }}>{tr("\n            Generating PDF...\n            ")}<br />{tr("\n            Processing Job Card ")}{pdfProgress.current}{tr(" out of ")}{pdfProgress.total}
            <br />
            <div style={{
              marginTop: '10px',
              height: '4px',
              backgroundColor: '#e2e8f0',
              borderRadius: '2px'
            }}>
              <div style={{
                width: `${(pdfProgress.current / pdfProgress.total) * 100}%`,
                height: '100%',
                backgroundColor: '#000000',
                borderRadius: '2px',
                transition: 'width 0.3s ease'
              }} />
            </div>
            
          </div>
        </div>
      </div>
    )}
    <Row className="mb-3" style={{ padding: "0 20px" }}>
      <Col xs={12} md={6}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          backgroundColor: '#f8f9fa',
          padding: '1rem',
          borderRadius: '4px',
          border: '1px solid #000000',
          marginBottom: '10px'
        }}>
          <label 
            htmlFor="bulkMaterialBatchCode" 
            style={{
              fontWeight: '700',
              marginBottom: '0',
              whiteSpace: 'nowrap'
            }}
          >{tr("\n            Bulk Material Batch Code:\n          ")}</label>
          <input
            id="bulkMaterialBatchCode"
            type="text"
            onChange={(e) => handleBulkBatchCodeChange(e, 'BatchCode')}
            style={{
              padding: '0.5rem',
              border: '1px solid #000000',
              borderRadius: '4px',
              color: '#000000',
              width: '100%'
            }}
            placeholder=""
          />
        </div>
      </Col>
      <Col xs={12} md={6}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          backgroundColor: '#f8f9fa',
          padding: '1rem',
          borderRadius: '4px',
          border: '1px solid #000000',
          marginBottom: '10px'
        }}>
          <label 
            htmlFor="bulkPowderBatchCode" 
            style={{
              fontWeight: '700',
              marginBottom: '0',
              whiteSpace: 'nowrap'
            }}
          >{tr("\n            Bulk Powder Batch Code:\n          ")}</label>
          <input
            id="bulkPowderBatchCode"
            type="text"
            onChange={(e) => handleBulkBatchCodeChange(e, 'PowderBatchCode')}
            style={{
              padding: '0.5rem',
              border: '1px solid #000000',
              borderRadius: '4px',
              color: '#000000',
              width: '100%'
            }}
            placeholder=""
          />
        </div>
      </Col>
    </Row>

    <Row className="mb-3" style={{ padding: "0 20px" }}>
      <Col>
        {/* Select All Checkbox */}
        <div style={{ marginBottom: '10px' }}>
          <input
            type="checkbox"
            id="selectAllJobCards"
            checked={isAllSelected}
            onChange={handleSelectAll}
            style={{ marginRight: '8px' }}
          />
          <label htmlFor="selectAllJobCards" style={{ fontWeight: 700 }}>{tr("\n            Select All Job Cards\n          ")}</label>
        </div>
        <Button 
          onClick={handlePrintPDF}
          style={{
            backgroundColor: "#065f46",
            border: "none",
            padding: "10px 20px",
            marginRight: "10px"
          }}
        >{tr("\n          Print PDF\n        ")}</Button>
        <Button 
          onClick={handlePrintJobCards}
          style={{
            backgroundColor: "#1d4ed8",
            border: "none",
            padding: "10px 20px",
            marginRight: "10px"
          }}
        >{tr("\n          Print\n        ")}</Button>
        <Button 
          onClick={handleBulkBatchCodeSubmit}
          style={{
            backgroundColor: "#065f46",
            border: "none",
            padding: "10px 20px",
            marginLeft: "10px"
          }}
        >{tr("\n          Save All Batch Codes\n        ")}</Button>
      </Col>
    </Row>
 
<div 
  id="jobCardsContainer"
  style={{ 
    padding: "30px", 
    border: "1px solid #000000", 
    margin: "20px", 
    backgroundColor: "#fff",
    width: 'auto',
    minHeight: '100%',
    position: 'relative',
    overflow: 'visible'
  }}
>
      {jobCardArray.map((jobCard) => (
        <React.Fragment key={jobCard.ID}>
        <div 
          className="job-card"
          style={{
            border: "1px solid #000000",
            marginBottom: "30px",
            backgroundColor: "#fff",
            width: '100%',
            maxWidth: '100%',
            padding: '0px',
            margin: '0'
          }}
        >
          {/* Checkbox for this job card */}
          <div style={{ padding: '10px', borderBottom: '1px solid #000000', background: '#f8f9fa' }}>
            <input
              type="checkbox"
              checked={selectedJobCardIds.includes(jobCard.ID)}
              onChange={() => handleJobCardSelect(jobCard.ID)}
              style={{ marginRight: '8px' }}
            />
            <span style={{ fontWeight: 600 }}>{tr("Select this Job Card")}</span>
            {isPartialCard(jobCard) && (
              <span className="badge bg-info text-dark ms-2">
                PART {jobCard.PartNo || 1} · QTY {jobCard.OrderQty} / {jobCard.ItemOrderQty || jobCard.OrderQty}
              </span>
            )}
            {isPartialCard(jobCard) && !jobCard.HasStartedMachines && (
              <Button
                variant="outline-danger"
                size="sm"
                className="ms-2 py-0 px-2"
                onClick={() => handleDeleteUnstartedPart(jobCard)}
              >
                {tr("Delete Unstarted Part")}
              </Button>
            )}
          </div>
          {/* Header Row - AARA DESIGN */}
          <Row className="g-0 align-items-center">
            <Col xs={8} style={{
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center"
            }}>
              <span style={{
                fontWeight: "700",
                fontSize: "1.25rem"
              }}>{tr("AARA DESIGN")}</span>
            </Col>
            <Col xs={4} style={{
              borderBottom: "1px solid #000000",
              borderLeft: "1px solid #000000",
              padding: "4px",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              backgroundColor: "#f8f9fa",
              minHeight: "44px"
            }}>
              <div style={{ background: "#ffffff", padding: "1mm", borderRadius: "2px", display: "inline-block" }} dangerouslySetInnerHTML={{ __html: generateQRCodeSVG(getBarcodeValue(jobCard, F_ContainerMasterL, F_ItemMaster, F_CategoryMaster)) }} />
            </Col>
          </Row>

          {/* Wood Machine Centre & Job Card No Row */}
          <Row className="g-0">
            <Col xs={4} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px"
            }}>
              <span style={{
                fontWeight: "700"
              }}>{tr("WOOD MACHINE CENTRE")}</span>
            </Col>
            <Col xs={2} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center",
              fontWeight: "700"
            }}>{tr("JOB CARD")}</Col>
            <Col xs={2} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center",
              fontWeight: "700"
            }}>{tr("NO.")}</Col>
            <Col xs={4} style={{
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center"
            }}>{jobCard.JobCardNo}{isPartialCard(jobCard) ? ` (PART ${jobCard.PartNo || 1} · QTY ${jobCard.OrderQty}/${jobCard.ItemOrderQty || jobCard.OrderQty})` : ""}</Col>
          </Row>

          {/* Container No Row */}
          <Row className="g-0">
            <Col xs={2} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              fontWeight: "700"
            }}>{tr("\n              SHIPMENT NO\n            ")}</Col>
            <Col xs={6} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px"
            }}>
              {jobCard.ContainerNumber}
            </Col>
            <Col xs={2} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center",
              fontWeight: "700"
            }}>{tr("INSPECTION DATE")}</Col>
            <Col xs={2} style={{
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center"
            }}>{jobCard.InspectionDate}</Col>
          </Row>

          {/* Item Row */}
          <Row className="g-0">
            <Col xs={2} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              fontWeight: "700"
            }}>{tr("\n              ITEM\n            ")}</Col>
            <Col xs={7} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center"
            }}>
              {jobCard.ItemName}
            </Col>
            <Col xs={2} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              fontWeight: "700",
              textAlign: "center"
            }}>{tr("\n              ORDER QTY\n            ")}</Col>
            <Col xs={1} style={{
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center"
            }}>
              {jobCard.OrderQty}{isPartialCard(jobCard) && jobCard.ItemOrderQty ? ` (of ${jobCard.ItemOrderQty})` : ""}
            </Col>
          </Row>

          {/* Batch Code Row */}
          <Row className="g-0">
            <Col xs={4} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              fontWeight: "700"
            }}>{tr("\n              BATCH CODE OF MATERIAL\n            ")}</Col>
            <Col xs={4} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px"
            }}>
              <input
                type="text"
                value={jobCard.BatchCode || ""}
                onChange={(e) => handleBatchCodeChange(e, jobCard.ID, 'BatchCode')}
                style={{
                  width: "100%",
                  padding: "0.5rem",
                  border: "1px solid #000000",
                  borderRadius: "4px",
                  color: "#000000"
                }}
                placeholder={tr("Enter material batch code")}
              />
            </Col>
            <Col xs={2} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              fontWeight: "700"
            }}>{tr("\n              BATCH CODE OF POWDER\n            ")}</Col>
            <Col xs={2} style={{
              borderBottom: "1px solid #000000",
              padding: "10px"
            }}>
              <input
                type="text"
                value={jobCard.PowderBatchCode || ""}
                onChange={(e) => handleBatchCodeChange(e, jobCard.ID, 'PowderBatchCode')}
                style={{
                  width: "100%",
                  padding: "0.5rem",
                  border: "1px solid #000000",
                  borderRadius: "4px",
                  color: "#000000"
                }}
                placeholder={tr("Enter powder batch code")}
              />
            </Col>
          </Row>

          {/* Component Row */}
          <Row className="g-0">
            <Col xs={2} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              fontWeight: "700"
            }}>{tr("\n              COMPONENT\n            ")}</Col>
            <Col xs={6} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center"
            }}>
              {jobCard.ComponentsName}
            </Col>
            <Col xs={2} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              fontWeight: "700"
            }}>{tr("\n              COMPONENT QTY.\n            ")}</Col>
            <Col xs={2} style={{
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center"
            }}>
              {jobCard.ComponentQty}
            </Col>
          </Row>

          {/* Final Dimension Row */}
          <Row className="g-0">
            <Col xs={2} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              fontWeight: "700",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center"
            }}>{tr("\n              Final Dimension (in mm)\n            ")}</Col>
            <Col xs={1} style={{
              borderRight: "1px solid #000000",
              borderBottom: "1px solid #000000",
              padding: "10px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}>
              <div style={{
                width: "24px",
                height: "24px",
                border: "1px solid #000000",
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "18px"
              }}>
                ⊕
              </div>
            </Col>
            <Col xs={3} style={{
              borderBottom: "1px solid #000000",
              padding: "0"
            }}>
              <Row className="g-0">
                <Col xs={12} style={{
                  borderRight: "1px solid #000000",
                  borderBottom: "1px solid #000000",
                  padding: "10px",
                  fontWeight: "700",
                  textAlign: "center"
                }}>{tr("\n                  Length\n                ")}</Col>
                <Col xs={12} style={{
                  borderRight: "1px solid #000000",
                  padding: "10px",
                  textAlign: "center"
                }}>
                  {jobCard.F1 ? (jobCard.F1 % 1 === 0 ? Math.round(jobCard.F1) : jobCard.F1.toFixed(2)) : "N/A"}
                </Col>
              </Row>
            </Col>
            <Col xs={3} style={{
              borderBottom: "1px solid #000000",
              padding: "0"
            }}>
              <Row className="g-0">
                <Col xs={12} style={{
                  borderRight: "1px solid #000000",
                  borderBottom: "1px solid #000000",
                  padding: "10px",
                  fontWeight: "700",
                  textAlign: "center"
                }}>{tr("\n                  Width\n                ")}</Col>
                <Col xs={12} style={{
                  borderRight: "1px solid #000000",
                  padding: "10px",
                  textAlign: "center"
                }}>
                  {jobCard.F2 ? (jobCard.F2 % 1 === 0 ? Math.round(jobCard.F2) : jobCard.F2.toFixed(2)) : "N/A"}
                </Col>
              </Row>
            </Col>
            <Col xs={3} style={{
              borderBottom: "1px solid #000000",
              padding: "0"
            }}>
              <Row className="g-0">
                <Col xs={12} style={{
                  borderBottom: "1px solid #000000",
                  padding: "10px",
                  fontWeight: "700",
                  textAlign: "center"
                }}>{tr("\n                  Thickness\n                ")}</Col>
                <Col xs={12} style={{
                  padding: "10px",
                  textAlign: "center"
                }}>
                  {jobCard.F3 ? (jobCard.F3 % 1 === 0 ? Math.round(jobCard.F3) : jobCard.F3.toFixed(2)) : "N/A"}
                </Col>
              </Row>
            </Col>
          </Row>

          {/* Keep the existing machine details section */}
          <div style={{
            marginTop: "1.5rem",
            padding: "1rem",
            border: "2px solid #2d3748",
            borderRadius: "4px"
          }}>
            <p style={{
              color: "#065f46",
              fontWeight: "700",
              marginBottom: "0.5rem"
            }}>{tr("MACHINE SEQUENCING")}</p>
            <div style={{ 
              width: '100%',
              margin: '0',
              padding: '0'
            }}>
              <table style={{
                width: "100%",
                borderCollapse: "collapse",
                marginTop: "0.5rem",
                border: "2px solid #000000",
                tableLayout: 'fixed'
              }}>
                <thead>
                  <tr>
                    <th style={{
                      border: "2px solid #000000",
                      padding: "0.75rem",
                      backgroundColor: "#f8f9fa",
                      color: "#065f46",
                      fontWeight: "700",
                      width: "80px"
                    }}>{tr("MACHINE NO")}</th>
                    <th style={{
                      border: "2px solid #000000",
                      padding: "0.75rem",
                      backgroundColor: "#f8f9fa",
                      color: "#065f46",
                      fontWeight: "700"
                    }}>{tr("DATE")}</th>
                    <th style={{
                      border: "2px solid #000000",
                      padding: "0.75rem",
                      backgroundColor: "#f8f9fa",
                      color: "#065f46",
                      fontWeight: "700"
                    }}>{tr("MACHINE NAME")}</th>
                    <th style={{
                      border: "2px solid #000000",
                      padding: "0.75rem",
                      backgroundColor: "#f8f9fa",
                      color: "#065f46",
                      fontWeight: "700"
                    }}>{tr("PROCESS")}</th>
                    <th style={{
                      border: "2px solid #000000",
                      padding: "0.75rem",
                      backgroundColor: "#f8f9fa",
                      color: "#065f46",
                      fontWeight: "700"
                    }}>{tr("QUANTITY")}</th>
                    <th style={{
                      border: "2px solid #000000",
                      padding: "0.75rem",
                      backgroundColor: "#f8f9fa",
                      color: "#065f46",
                      fontWeight: "700"
                    }}>{tr("REJECTION")}</th>
                    <th style={{
                      border: "2px solid #000000",
                      padding: "0.75rem",
                      backgroundColor: "#f8f9fa",
                      color: "#065f46",
                      fontWeight: "700"
                    }}>{tr("START TIME")}</th>
                    <th style={{
                      border: "2px solid #000000",
                      padding: "0.75rem",
                      backgroundColor: "#f8f9fa",
                      color: "#065f46",
                      fontWeight: "700"
                    }}>{tr("END TIME")}</th>
                    <th style={{
                      border: "2px solid #000000",
                      padding: "0.75rem",
                      backgroundColor: "#f8f9fa",
                      color: "#065f46",
                      fontWeight: "700"
                    }}>{tr("ALLOCATED TIME")}</th>
                    <th style={{
                      border: "2px solid #000000",
                      padding: "0.75rem",
                      backgroundColor: "#f8f9fa",
                      color: "#065f46",
                      fontWeight: "700",
                      width: "200px"
                    }}>{tr("OPERATOR NAME")}</th>

                  </tr>
                </thead>
                <tbody>
                  {getMachineDetails(jobCard.ID).map((machine) => (
                    <tr key={machine.ID}>
                      <td style={{
                        border: "2px solid #000000",
                        padding: "0.75rem",
                        color: "#000000"
                      }}>{machine.MachineNo}</td>
                      <td style={{
                        border: "2px solid #000000",
                        padding: "0.75rem",
                        color: "#000000"
                      }}>{machine.Date}</td>
                      <td style={{
                        border: "2px solid #000000",
                        padding: "0.75rem",
                        color: "#000000"
                      }}>{machine.MachineName}</td>
                      <td style={{
                        border: "2px solid #000000",
                        padding: "0.75rem"
                      }}>
                        <input
                          style={{
                            width: "100%",
                            padding: "0.5rem",
                            border: "1px solid #000000",
                            borderRadius: "4px",
                            color: "#000000"
                          }}
                          name="Process"
                          value={machine.Process || ""}
                          onChange={(e) => handleChange(machine.ID, e)}
                        />
                      </td>
                      <td style={{
                        border: "2px solid #000000",
                        padding: "0.75rem"
                      }}>
                        <input
                          style={{
                            width: "100%",
                            padding: "0.5rem",
                            border: "1px solid #000000",
                            borderRadius: "4px",
                            color: "#000000"
                          }}
                          name="Quantity"
                          value={machine.Quantity || ""}
                          onChange={(e) => handleChange(machine.ID, e)}
                        />
                      </td>
                      <td style={{
                        border: "2px solid #000000",
                        padding: "0.75rem"
                      }}>
                        <input
                          style={{
                            width: "100%",
                            padding: "0.5rem",
                            border: "1px solid #000000",
                            borderRadius: "4px",
                            color: "#000000"
                          }}
                          name="Rejection"
                          value={machine.Rejection || ""}
                          onChange={(e) => handleChange(machine.ID, e)}
                        />
                      </td>
                      <td style={{
                        border: "2px solid #000000",
                        padding: "0.75rem"
                      }}>
                        <input
                          style={{
                            width: "100%",
                            padding: "0.5rem",
                            border: "1px solid #000000",
                            borderRadius: "4px",
                            color: "#000000"
                          }}
                          name="StartTime"
                          value={machine.StartTime || ""}
                          onChange={(e) => handleChange(machine.ID, e)}
                        />
                      </td>
                      <td style={{
                        border: "2px solid #000000",
                        padding: "0.75rem"
                      }}>
                        <input
                          style={{
                            width: "100%",
                            padding: "0.5rem",
                            border: "1px solid #000000",
                            borderRadius: "4px",
                            color: "#000000"
                          }}
                          name="EndTime"
                          value={machine.EndTime || ""}
                          onChange={(e) => handleChange(machine.ID, e)}
                        />
                      </td>
                      <td style={{
                        border: "2px solid #000000",
                        padding: "0.75rem"
                      }}>
                        <input
                          style={{
                            width: "100%",
                            padding: "0.5rem",
                            border: "1px solid #000000",
                            borderRadius: "4px",
                            color: "#000000"
                          }}
                          name="AllocatedTime"
                          value={machine.AllocatedTime || ""}
                          onChange={(e) => handleChange(machine.ID, e)}
                        />
                      </td>
                      <td style={{
                        border: "2px solid #000000",
                        padding: "0.75rem"
                      }}>
                        <input
                          style={{
                            width: "100%",
                            padding: "0.5rem",
                            border: "1px solid #000000",
                            borderRadius: "4px",
                            color: "#000000"
                          }}
                          name="UserName"
                          value={machine.UserName || ""}
                          onChange={(e) => handleChange(machine.ID, e)}
                        />
                      </td>

                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Keep the existing notes section */}
          <div style={{
            marginTop: "1.5rem",
            padding: "1rem",
            border: "2px solid #000000",
            borderRadius: "4px"
          }}>
            <p style={{
              fontWeight: "700",
              marginBottom: "0.5rem"
            }}>{tr("NOTES")}</p>
            <div style={{
              padding: "0.5rem",
              border: "1px solid #cbd5e0",
              borderRadius: "4px",
              overflow: "auto"
            }}>{jobCard.Notes || ""}</div>
          </div>
        </div>

        {/* Second Page - Component Drawings and Dimensions */}
        <div 
          key={`${jobCard.ID}-page2`}
          className="job-card-page-2"
          style={{
            border: "1px solid #000000",
            marginTop: "30px",
            backgroundColor: "#fff",
            width: '100%',
            maxWidth: '100%',
            padding: '0px',
            margin: '0',
            position: 'relative'
          }}
        >
          {/* Header Row - AARA DESIGN */}
          <Row className="g-0 align-items-center">
            <Col xs={8} style={{
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center"
            }}>
              <span style={{
                fontWeight: "700",
                fontSize: "1.25rem"
              }}>{tr("AARA DESIGN")}</span>
            </Col>
            <Col xs={4} style={{
              borderBottom: "1px solid #000000",
              borderLeft: "1px solid #000000",
              padding: "4px",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              backgroundColor: "#f8f9fa",
              minHeight: "44px"
            }}>
              <div style={{ background: "#ffffff", padding: "1mm", borderRadius: "2px", display: "inline-block" }} dangerouslySetInnerHTML={{ __html: generateQRCodeSVG(getBarcodeValue(jobCard, F_ContainerMasterL, F_ItemMaster, F_CategoryMaster)) }} />
            </Col>
          </Row>

          {/* Component Name - Centered Sub-header */}
          <Row className="g-0">
            <Col xs={12} style={{
              borderBottom: "1px solid #000000",
              padding: "10px",
              textAlign: "center"
            }}>
              <span style={{
                fontWeight: "700",
                fontSize: "0.9rem"
              }}>{jobCard.ComponentsName || "N/A"}</span>
            </Col>
          </Row>

          {/* Dimensions Table */}
          <Row className="g-0">
            <Col xs={12} style={{
              borderBottom: "1px solid #000000",
              padding: "0"
            }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={{ 
                      border: "1px solid #000000", 
                      padding: "10px", 
                      textAlign: "center",
                      backgroundColor: "#f8f9fa",
                      fontWeight: "700",
                      width: "33.33%"
                    }}>{tr("\n                      Length (in mm)\n                    ")}</th>
                    <th style={{ 
                      border: "1px solid #000000", 
                      padding: "10px", 
                      textAlign: "center",
                      backgroundColor: "#f8f9fa",
                      fontWeight: "700",
                      width: "33.33%"
                    }}>{tr("\n                      Width (in mm)\n                    ")}</th>
                    <th style={{ 
                      border: "1px solid #000000", 
                      padding: "10px", 
                      textAlign: "center",
                      backgroundColor: "#f8f9fa",
                      fontWeight: "700",
                      width: "33.33%"
                    }}>{tr("\n                      Thickness (in mm)\n                    ")}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ 
                      border: "1px solid #000000", 
                      padding: "10px", 
                      textAlign: "center",
                      fontWeight: "600"
                    }}>
                      {jobCard.F1 ? (jobCard.F1 % 1 === 0 ? Math.round(jobCard.F1) : jobCard.F1.toFixed(2)) : "N/A"}
                    </td>
                    <td style={{ 
                      border: "1px solid #000000", 
                      padding: "10px", 
                      textAlign: "center",
                      fontWeight: "600"
                    }}>
                      {jobCard.F2 ? (jobCard.F2 % 1 === 0 ? Math.round(jobCard.F2) : jobCard.F2.toFixed(2)) : "N/A"}
                    </td>
                    <td style={{ 
                      border: "1px solid #000000", 
                      padding: "10px", 
                      textAlign: "center",
                      fontWeight: "600"
                    }}>
                      {jobCard.F3 ? (jobCard.F3 % 1 === 0 ? Math.round(jobCard.F3) : jobCard.F3.toFixed(2)) : "N/A"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </Col>
          </Row>

          {/* Component Drawing Section */}
          <div style={{
            border: "1px solid #000000",
            borderRadius: "0",
            width: "100%",
            padding: "1rem",
            marginTop: "0",
            display: "flex",
            flexDirection: "column",
            minHeight: "600px"
          }}>
            <div style={{
              fontWeight: "700",
              marginBottom: "1rem",
              textAlign: "center",
              fontSize: "1.1rem"
            }}>{tr("\n              COMPONENT DRAWING\n            ")}</div>
            
            <div style={{
              width: "100%",
              padding: "0.5rem",
              border: "1px solid #cbd5e0",
              borderRadius: "4px",
              overflowX: "auto",
              marginTop: "0.5rem",
              flex: "1",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center"
            }}>
              {drawingsLoading[jobCard.F_ComponentsMaster] ? (
                <div style={{ 
                  textAlign: "center", 
                  padding: "2rem",
                  fontSize: "1.1rem",
                  color: "#666",
                  minHeight: "200px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center"
                }}>{tr("\n                  Loading drawings...\n                ")}</div>
              ) : !drawingsData[jobCard.F_ComponentsMaster] || drawingsData[jobCard.F_ComponentsMaster].length === 0 ? (
                <div style={{ 
                  textAlign: "center", 
                  padding: "2rem",
                  fontSize: "1.1rem",
                  color: "#666",
                  minHeight: "200px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center"
                }}>{tr("\n                  No drawings available.\n                ")}</div>
              ) : (
                <div style={{ 
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "center",
                  gap: "1rem",
                  width: "100%"
                }}>
                  {drawingsData[jobCard.F_ComponentsMaster].map((drawing, index) => {
                    const imageCount = drawingsData[jobCard.F_ComponentsMaster].length;
                    let imageSize, containerSize;
                    
                    if (imageCount === 1) {
                      imageSize = { maxWidth: "800px", maxHeight: "600px" };
                      containerSize = { maxWidth: "850px", minWidth: "600px", width: "100%" };
                    } else if (imageCount === 2) {
                      imageSize = { maxWidth: "500px", maxHeight: "400px" };
                      containerSize = { maxWidth: "550px", minWidth: "400px", width: "48%" };
                    } else if (imageCount === 3) {
                      imageSize = { maxWidth: "350px", maxHeight: "300px" };
                      containerSize = { maxWidth: "400px", minWidth: "300px", width: "32%" };
                    } else if (imageCount === 4) {
                      imageSize = { maxWidth: "280px", maxHeight: "250px" };
                      containerSize = { maxWidth: "320px", minWidth: "250px", width: "24%" };
                    } else {
                      imageSize = { maxWidth: "220px", maxHeight: "200px" };
                      containerSize = { maxWidth: "260px", minWidth: "200px", width: "20%" };
                    }
                    
                    return (
                      <div 
                        key={drawing.Id}
                        style={{ 
                          textAlign: "center",
                          border: "2px solid #e2e8f0", 
                          padding: "0.75rem", 
                          borderRadius: "12px",
                          backgroundColor: "#f8f9fa",
                          boxShadow: "0 4px 8px rgba(0, 0, 0, 0.15)",
                          ...containerSize,
                          flex: "1",
                          transition: "transform 0.2s ease, box-shadow 0.2s ease"
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.transform = "scale(1.02)";
                          e.currentTarget.style.boxShadow = "0 6px 12px rgba(0, 0, 0, 0.2)";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform = "scale(1)";
                          e.currentTarget.style.boxShadow = "0 4px 8px rgba(0, 0, 0, 0.15)";
                        }}
                      >
                        <img
                          src={`${API_WEB_URLS.IMAGEURL}/${drawing.ImageDataNew}`}
                          alt={drawing.Name || `Drawing ${index + 1}`}
                          style={{
                            width: "100%",
                            ...imageSize,
                            height: "auto",
                            objectFit: "contain",
                            borderRadius: "8px",
                            cursor: "pointer"
                          }}
                          onClick={() => {
                            const newWindow = window.open();
                            newWindow.document.write(`
                              <html>
                                <head>
                                  <title>${drawing.Name || `Drawing ${index + 1}`}</title>
                                  <style>
                                    body { 
                                      margin: 0; 
                                      padding: 20px; 
                                      background: #f5f5f5; 
                                      display: flex; 
                                      justify-content: center; 
                                      align-items: center; 
                                      min-height: 100vh; 
                                    }
                                    img { 
                                      max-width: 90vw; 
                                      max-height: 90vh; 
                                      object-fit: contain; 
                                      border-radius: 8px; 
                                      box-shadow: 0 8px 24px rgba(0,0,0,0.3);
                                    }
                                  </style>
                                </head>
                                <body>
                                  <img src="${API_WEB_URLS.IMAGEURL}/${drawing.ImageDataNew}" alt="${drawing.Name || `Drawing ${index + 1}`}" />
                                </body>
                              </html>
                            `);
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
        </React.Fragment>
      ))}
    </div>

   
  </div>
);
};

export default MetalJobCard;
