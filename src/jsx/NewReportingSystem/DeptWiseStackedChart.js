import React, { useMemo, useRef } from 'react';
import ReactApexChart from 'react-apexcharts';
import { useTranslation } from 'react-i18next';
import { tr } from '../../i18n/phraseTranslator';

const DEPT_PALETTE = [
  { bg: '#1f77b4', fg: '#ffffff' },
  { bg: '#aec7e8', fg: '#0f172a' },
  { bg: '#ff7f0e', fg: '#ffffff' },
  { bg: '#ffbb78', fg: '#0f172a' },
  { bg: '#2ca02c', fg: '#ffffff' },
  { bg: '#98df8a', fg: '#0f172a' },
  { bg: '#d62728', fg: '#ffffff' },
  { bg: '#ff9896', fg: '#0f172a' },
  { bg: '#9467bd', fg: '#ffffff' },
  { bg: '#c5b0d5', fg: '#0f172a' },
  { bg: '#8c564b', fg: '#ffffff' },
  { bg: '#c49c94', fg: '#0f172a' },
  { bg: '#e377c2', fg: '#0f172a' },
  { bg: '#f7b6d2', fg: '#0f172a' }
];

/**
 * Shared Item-Wise Department Stacked Bar Chart.
 * Renders all started departments (> 0 pcs) per container with smooth horizontal scroll
 * and a centered bottom legend outside the scroll viewport.
 */
const DeptWiseStackedChart = ({
  containers = [],
  deptWiseRows = [],
  isDark = false,
  height = 640,
  minSlotWidth = 122,
  valueMode = 'REMAINING',
  onBarClick,
  scrollContainerRef,
  emptyMessage = 'No started departments to display for current selection.'
}) => {
  const { i18n: _i18nLang } = useTranslation();
  const _uiLang = _i18nLang.language;
  const fallbackRef = useRef(null);
  const resolvedScrollRef = scrollContainerRef || fallbackRef;

  const isRemainingMode = valueMode === 'REMAINING';

  const textColor = isDark ? '#e2e8f0' : '#0f172a';
  const mutedTextColor = isDark ? '#94a3b8' : '#475569';
  const gridColor = isDark ? '#2f2f46' : '#e2e8f0';
  const axisLineColor = isDark ? '#64748b' : '#475569';

  const chartModel = useMemo(() => {
    const rows = Array.isArray(deptWiseRows) ? deptWiseRows : [];
    const metaRows = rows
      .filter(r => r.RowType === 'DEPT_META' && r.BucketKey !== 'NOT_STARTED')
      .sort((a, b) => Number(a.Sequence || 0) - Number(b.Sequence || 0));

    const dataMap = {};
    rows.forEach(r => {
      if (r.RowType !== 'DATA' || r.BucketKey === 'NOT_STARTED') return;
      const cid = Number(r.ContainerMasterId || 0);
      if (!cid) return;
      if (!dataMap[cid]) dataMap[cid] = {};
      const completed = Number(r.Pieces || 0);
      const ord = Number(r.TotalOrderQty || 0);
      const remaining = Math.max(0, ord - completed);
      dataMap[cid][r.BucketKey] = {
        completed,
        remaining,
        val: isRemainingMode ? remaining : completed
      };
    });

    // Exclude containers that have 0 total value across started departments in the active mode
    const visibleContainers = containers.filter(c => {
      const cMap = dataMap[Number(c.ContainerMasterId)] || {};
      return metaRows.some(m => Number(cMap[m.BucketKey]?.val || 0) > 0);
    });

    const series = [];
    const colors = [];
    const labelColors = [];
    const stackTotals = visibleContainers.map(() => 0);
    const metaBucketBySeries = [];

    metaRows.forEach((m, deptIdx) => {
      const hasAnyPieces = visibleContainers.some(
        c => Number(dataMap[Number(c.ContainerMasterId)]?.[m.BucketKey]?.val || 0) > 0
      );
      if (!hasAnyPieces) return;

      const style = DEPT_PALETTE[deptIdx % DEPT_PALETTE.length];
      colors.push(style.bg);
      labelColors.push(style.fg);
      metaBucketBySeries.push(m.BucketKey);

      const dataArr = visibleContainers.map((c, idx) => {
        const val = Number(dataMap[Number(c.ContainerMasterId)]?.[m.BucketKey]?.val || 0);
        stackTotals[idx] += val;
        return val;
      });

      series.push({
        name: m.DepartmentName,
        color: style.bg,
        data: dataArr
      });
    });

    const maxBarQty = Math.max(0, ...stackTotals);
    const yStep = maxBarQty <= 400 ? 100 : maxBarQty <= 1200 ? 200 : 500;
    const yMax = maxBarQty > 0 ? Math.ceil((maxBarQty * 1.1) / yStep) * yStep : undefined;
    return { visibleContainers, series, colors, labelColors, maxBarQty, yMax, stackTotals, dataMap, metaBucketBySeries };
  }, [deptWiseRows, containers, isRemainingMode]);

  const options = useMemo(() => ({
    chart: {
      type: 'bar',
      stacked: true,
      background: 'transparent',
      foreColor: textColor,
      toolbar: { show: false },
      events: {
        dataPointSelection: (_e, _ctx, cfg) => {
          const c = chartModel.visibleContainers[cfg.dataPointIndex];
          if (c && typeof onBarClick === 'function') onBarClick(c);
        }
      }
    },
    plotOptions: {
      bar: {
        horizontal: false,
        borderRadius: 0,
        columnWidth: '68%',
        dataLabels: {
          total: {
            enabled: true,
            offsetY: -8,
            formatter: (_val, opts) => {
              const idx = opts?.dataPointIndex;
              const c = chartModel.visibleContainers[idx];
              if (!c) return '';
              const ord = Number(c.TotalOrderQty || 0);
              if (isRemainingMode) {
                const remSum = Number(chartModel.stackTotals[idx] || 0);
                return `Rem: ${remSum.toLocaleString()} (${ord.toLocaleString()} pcs)`;
              }
              const pct = Math.round(Number(c.CompletionPercentage || 0));
              return `Order: ${ord.toLocaleString()} pcs (${pct}%)`;
            },
            style: { fontSize: '11px', fontWeight: 700, color: textColor }
          }
        }
      }
    },
    stroke: { width: 1, colors: [isDark ? '#1e1e2f' : '#ffffff'] },
    colors: chartModel.colors.length ? chartModel.colors : ['#1f77b4'],
    theme: { mode: isDark ? 'dark' : 'light' },
    legend: { show: false },
    dataLabels: {
      enabled: true,
      formatter: (val, opts) => {
        const qty = Number(val || 0);
        if (qty <= 0) return '';
        const heightRatio = chartModel.maxBarQty > 0 ? qty / chartModel.maxBarQty : 0;
        if (heightRatio < 0.026) return '';
        const c = chartModel.visibleContainers[opts?.dataPointIndex];
        const ord = Number(c?.TotalOrderQty || 0);
        const pct = ord > 0 ? Math.round((qty * 100) / ord) : 0;
        return `${qty.toLocaleString()} pcs (${pct}%)`;
      },
      style: {
        fontSize: '10px',
        fontWeight: 600,
        colors: chartModel.labelColors.length ? chartModel.labelColors : ['#ffffff']
      }
    },
    xaxis: {
      categories: chartModel.visibleContainers.map(c => c.ContainerNumber),
      title: { text: tr("Container No."), style: { color: mutedTextColor, fontSize: '12px', fontWeight: 600 } },
      axisBorder: { show: true, color: axisLineColor, height: 1.5 },
      axisTicks: { show: true, color: axisLineColor, height: 6 },
      labels: { style: { colors: textColor, fontWeight: 700, fontSize: '12px' }, rotate: 0 }
    },
    yaxis: {
      min: 0,
      max: chartModel.yMax,
      forceNiceScale: true,
      title: {
        text: isRemainingMode ? tr("Remaining Item-Wise PCS") : tr("Completed Item-Wise PCS"),
        style: { color: mutedTextColor, fontSize: '12px', fontWeight: 600 }
      },
      axisBorder: { show: true, color: axisLineColor, width: 1.5 },
      axisTicks: { show: true, color: axisLineColor, width: 6 },
      labels: { style: { colors: textColor }, formatter: (v) => Math.round(Number(v || 0)).toLocaleString() }
    },
    grid: { borderColor: gridColor, strokeDashArray: 3, xaxis: { lines: { show: false } }, yaxis: { lines: { show: true } } },
    tooltip: {
      theme: isDark ? 'dark' : 'light',
      shared: true,
      intersect: false,
      x: {
        formatter: (_val, opts) => {
          const c = chartModel.visibleContainers[opts?.dataPointIndex];
          return c ? `${c.ContainerNumber} — Order: ${Number(c.TotalOrderQty || 0).toLocaleString()} pcs (${Number(c.CompletionPercentage || 0).toFixed(1)}% overall)` : '';
        }
      },
      y: {
        formatter: (val, opts) => {
          const qty = Number(val || 0);
          if (qty <= 0) return undefined;
          const c = chartModel.visibleContainers[opts?.dataPointIndex];
          const ord = Number(c?.TotalOrderQty || 0);
          const pct = ord > 0 ? Math.round((qty * 100) / ord) : 0;
          const bKey = chartModel.metaBucketBySeries[opts?.seriesIndex];
          const entry = chartModel.dataMap[Number(c?.ContainerMasterId)]?.[bKey];
          if (isRemainingMode) {
            return `${qty.toLocaleString()} rem (${pct}% left • ${Number(entry?.completed || 0).toLocaleString()}/${ord.toLocaleString()} done)`;
          }
          return `${qty.toLocaleString()} / ${ord.toLocaleString()} pcs (${pct}%)`;
        }
      }
    }
  }), [chartModel, isRemainingMode, isDark, textColor, mutedTextColor, gridColor, axisLineColor, onBarClick, _uiLang]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!chartModel.visibleContainers.length || !chartModel.series.length) {
    return <div className="text-center text-muted py-4">{tr(emptyMessage)}</div>;
  }

  const apexSeries = chartModel.series.map(({ name, data }) => ({ name, data }));

  return (
    <div>
      <div
        ref={resolvedScrollRef}
        style={{
          overflowX: 'auto',
          overflowY: 'hidden',
          paddingBottom: '4px'
        }}
      >
        <div style={{ minWidth: `${Math.max(820, chartModel.visibleContainers.length * minSlotWidth)}px` }}>
          <ReactApexChart
            options={options}
            series={apexSeries}
            type="bar"
            height={height}
          />
        </div>
      </div>

      {/* Stationary centered department legend below the scroll viewport */}
      <div className="d-flex flex-wrap justify-content-center align-items-center gap-3 pt-2 mt-1 border-top" style={{ borderColor: gridColor }}>
        {chartModel.series.map(s => (
          <div key={s.name} className="d-flex align-items-center gap-1" style={{ fontSize: '11.5px', fontWeight: 600, color: textColor }}>
            <span
              style={{
                display: 'inline-block',
                width: '13px',
                height: '10px',
                borderRadius: '2px',
                backgroundColor: s.color
              }}
            />
            <span>{s.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default DeptWiseStackedChart;
