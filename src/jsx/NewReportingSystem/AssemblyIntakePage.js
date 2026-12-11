/*
 * ASSEMBLY INTAKE page (menu: REPORTING ENTRY (INTAKE) -> ASSEMBLY INTAKE)
 * Select a shipment and an item, receive components into Assembly
 * quantity-wise, and see the whole shipment's Assembly intake.
 * Uses the same receive panel as the Closing Report.
 */
import React, { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Fn_FillListData } from '../../store/Functions';
import { API_WEB_URLS } from '../../constants/constAPI';
import { useTranslation } from 'react-i18next';
import { tr } from '../../i18n/phraseTranslator';
import { AssemblyReceivePanel, AssemblyIntakePanel } from './AssemblyIntake';

const AssemblyIntakePage = () => {
  useTranslation();
  const dispatch = useDispatch();
  const [State, setState] = useState({ FillArray: [], FillArray1: [] });
  const [containerId, setContainerId] = useState('');
  const [itemId, setItemId] = useState('');
  const [containerLId, setContainerLId] = useState('');
  const [overviewKey, setOverviewKey] = useState(0);

  const API_CONTAINERS = `${API_WEB_URLS.MASTER}/0/token/JobCardContainers`;
  const API_ITEMS = `${API_WEB_URLS.MASTER}/0/token/JobCardItems`;

  useEffect(() => {
    Fn_FillListData(dispatch, setState, 'FillArray', `${API_CONTAINERS}/Id/0`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  const onContainerChange = async (value) => {
    setContainerId(value);
    setItemId('');
    setContainerLId('');
    setState((p) => ({ ...p, FillArray1: [] }));
    if (value) {
      await Fn_FillListData(dispatch, setState, 'FillArray1', `${API_ITEMS}/Id/${value}`);
    }
  };

  const onItemChange = (value) => {
    setItemId(value);
    // eslint-disable-next-line eqeqeq
    const obj = (State.FillArray1 || []).find((x) => x.Id == value);
    setContainerLId(obj?.F_ContainerMasterL || '');
  };

  return (
    <div>
      <h4 className="card-title mb-3" style={{ fontFamily: 'Poppins' }}>{tr('Assembly Intake')}</h4>
      <div className="row mb-3">
        <div className="col-md-6">
          <label className="form-label">{tr('Select Shipment')}</label>
          <select className="form-control" value={containerId} onChange={(e) => onContainerChange(e.target.value)}>
            <option value="">{tr('Select Shipment')}</option>
            {(State.FillArray || []).map((o) => (
              <option key={o.Id} value={o.Id}>{o.Name}</option>
            ))}
          </select>
        </div>
        <div className="col-md-6">
          <label className="form-label">{tr('Select Item')}</label>
          <select className="form-control" value={itemId} onChange={(e) => onItemChange(e.target.value)} disabled={!containerId}>
            <option value="">{tr('Select Item')}</option>
            {(State.FillArray1 || []).map((o) => (
              <option key={o.Id} value={o.Id}>{o.Name}</option>
            ))}
          </select>
        </div>
      </div>

      {!containerId && (
        <div className="alert alert-info">{tr('Select a shipment to see and receive Assembly intake.')}</div>
      )}

      {containerId && (
        <AssemblyIntakePanel key={`ov-${containerId}-${overviewKey}`} containerId={containerId} />
      )}

      {containerId && itemId && containerLId && (
        <AssemblyReceivePanel containerLId={containerLId} onSaved={() => setOverviewKey((k) => k + 1)} />
      )}
    </div>
  );
};

export default AssemblyIntakePage;
