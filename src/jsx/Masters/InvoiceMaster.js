import React from 'react';
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";

function getValue(data, key) {
  const found = data.find((d) => d.key === key);
  return found ? found.value : '';
}

function InvoiceMaster({
  companyData = [],
  buyerData = [],
  invoiceData = [],
  itemsData = [],
  bankData = [],
  gstRate = 12,
}) {
  useTranslation();
  // Calculate totals
  const subTotal = itemsData.reduce((sum, item) => sum + (item.amount || 0), 0);
  const gstAmount = (subTotal * gstRate) / 100;
  const total = subTotal + gstAmount;

  return (
    <div style={{ maxWidth: 800, margin: '0 auto', fontFamily: 'Arial, sans-serif', border: '1px solid #ccc', padding: 24 }}>
      <h2 style={{ textAlign: 'center', marginBottom: 0 }}>{getValue(companyData, 'name')}</h2>
      <div style={{ textAlign: 'center', fontSize: 14 }}>{getValue(companyData, 'address')}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, margin: '8px 0' }}>
        <div>{tr("GSTIN: ")}{getValue(companyData, 'gstin')}</div>
        <div>{tr("Mobile: ")}{getValue(companyData, 'mobile')}</div>
      </div>
      <hr />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
        <div>
          <b>{tr("BUYER")}</b><br />
          {getValue(buyerData, 'name')}<br />
          {getValue(buyerData, 'address')}
        </div>
        <div>
          <div>{tr("Invoice No.: ")}{getValue(invoiceData, 'number')}</div>
          <div>{tr("Invoice Date: ")}{getValue(invoiceData, 'date')}</div>
          <div>{tr("Challan No.: ")}{getValue(invoiceData, 'challanNo')}</div>
          <div>{tr("Challan Date: ")}{getValue(invoiceData, 'challanDate')}</div>
          <div>{tr("VEHICLES: ")}{getValue(invoiceData, 'vehicle')}</div>
          <div>{tr("P.O. No.: ")}{getValue(invoiceData, 'poNo')}</div>
          <div>{tr("GST No: ")}{getValue(invoiceData, 'gstNo')}</div>
        </div>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 16, fontSize: 13 }} border="1">
        <thead>
          <tr>
            <th>{tr("SN")}</th>
            <th>{tr("Style")}</th>
            <th>{tr("Description")}</th>
            <th>{tr("Ply")}</th>
            <th>{tr("Calc")}</th>
            <th>{tr("Qty")}</th>
            <th>{tr("Rate")}</th>
            <th>{tr("Amount")}</th>
          </tr>
        </thead>
        <tbody>
          {itemsData.length === 0 ? (
            <tr><td colSpan="8" style={{ textAlign: 'center' }}>{tr("No items")}</td></tr>
          ) : (
            itemsData.map((item, idx) => (
              <tr key={idx}>
                <td>{idx + 1}</td>
                <td>{item.style || ''}</td>
                <td>{item.description || ''}</td>
                <td>{item.ply || ''}</td>
                <td>{item.calc || ''}</td>
                <td>{item.qty || ''}</td>
                <td>{item.rate || ''}</td>
                <td>{item.amount?.toFixed(2) || ''}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
        <table style={{ minWidth: 250, fontSize: 13 }}>
          <tbody>
            <tr>
              <td>{tr("Sub Total")}</td>
              <td style={{ textAlign: 'right' }}>{subTotal.toFixed(2)}</td>
            </tr>
            <tr>
              <td>{tr("GST @")}{gstRate}%</td>
              <td style={{ textAlign: 'right' }}>{gstAmount.toFixed(2)}</td>
            </tr>
            <tr>
              <td><b>{tr("Grand Total")}</b></td>
              <td style={{ textAlign: 'right' }}><b>{total.toFixed(2)}</b></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 24, fontSize: 12 }}>
        <b>{tr("Bank Details:")}</b><br />
        {getValue(bankData, 'name') && <>{tr("Bank: ")}{getValue(bankData, 'name')}<br /></>}
        {getValue(bankData, 'account') && <>{tr("A/C No.: ")}{getValue(bankData, 'account')}<br /></>}
        {getValue(bankData, 'ifsc') && <>{tr("IFSC: ")}{getValue(bankData, 'ifsc')}<br /></>}
      </div>
      <div style={{ marginTop: 16, fontSize: 12 }}>
        <b>{tr("Note:")}</b>{tr(" This is a system generated invoice.")}<br />
        <b>{tr("For:")}</b> {getValue(companyData, 'name')}
      </div>
    </div>
  );
}

export default InvoiceMaster;