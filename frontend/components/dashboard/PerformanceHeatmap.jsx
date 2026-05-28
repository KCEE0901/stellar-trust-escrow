'use client';

import { useMemo, useState } from 'react';

// ── Helpers ───────────────────────────────────────────────────────────────────

function getDaysInYear(year) {
  const days = [];
  const start = new Date(year, 0, 1);
  const end = new Date(year, 11, 31);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    days.push(new Date(d));
  }
  return days;
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Map a count to a Tailwind bg class (glassmorphic intensity scale).
 */
function intensityClass(count, max) {
  if (!count || max === 0) return 'bg-slate-800/60';
  const ratio = count / max;
  if (ratio < 0.2) return 'bg-indigo-900/70';
  if (ratio < 0.4) return 'bg-indigo-700/80';
  if (ratio < 0.6) return 'bg-indigo-600';
  if (ratio < 0.8) return 'bg-indigo-500';
  return 'bg-indigo-400';
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * PerformanceHeatmap
 *
 * @param {object}  props
 * @param {Array<{ date: string, escrows: number, milestones: number, disputes: number }>} props.data
 *   Array of daily activity records. `date` is ISO 8601 (YYYY-MM-DD).
 * @param {number}  [props.year]  — defaults to current year
 * @param {string}  [props.metric='escrows'] — 'escrows' | 'milestones' | 'disputes'
 */
export default function PerformanceHeatmap({ data = [], year, metric: defaultMetric = 'escrows' }) {
  const currentYear = year || new Date().getFullYear();
  const [metric, setMetric] = useState(defaultMetric);
  const [tooltip, setTooltip] = useState(null); // { date, x, y, stats }

  // Build a lookup map: date string → stats
  const dataMap = useMemo(() => {
    const map = {};
    for (const entry of data) map[entry.date] = entry;
    return map;
  }, [data]);

  // All days in the year, grouped into weeks (columns)
  const { weeks, monthOffsets } = useMemo(() => {
    const days = getDaysInYear(currentYear);
    // Pad start so week starts on Sunday
    const firstDow = days[0].getDay();
    const padded = Array(firstDow).fill(null).concat(days);

    const wks = [];
    for (let i = 0; i < padded.length; i += 7) {
      wks.push(padded.slice(i, i + 7));
    }

    // Month label positions (week index where month starts)
    const offsets = {};
    for (let wi = 0; wi < wks.length; wi++) {
      for (const d of wks[wi]) {
        if (d && d.getDate() === 1) offsets[d.getMonth()] = wi;
      }
    }

    return { weeks: wks, monthOffsets: offsets };
  }, [currentYear]);

  const maxCount = useMemo(() => {
    return Math.max(1, ...data.map((d) => d[metric] || 0));
  }, [data, metric]);

  const METRICS = [
    { key: 'escrows', label: 'Escrows Created' },
    { key: 'milestones', label: 'Milestones Released' },
    { key: 'disputes', label: 'Disputes' },
  ];

  const CELL_SIZE = 13; // px — used for aria descriptions only; layout is CSS grid

  return (
    <section
      aria-label={`Activity heatmap for ${currentYear}`}
      className="bg-gray-900/80 border border-gray-800 rounded-2xl p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-base font-semibold text-white">{currentYear} Activity</h2>

        {/* Metric selector */}
        <div role="group" aria-label="Select metric" className="flex gap-2 flex-wrap">
          {METRICS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setMetric(key)}
              aria-pressed={metric === key}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors focus:outline-none
                          focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2
                          focus-visible:ring-offset-gray-900
                          ${metric === key
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-800 text-gray-400 hover:text-white hover:bg-slate-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-0.5 relative" style={{ minWidth: 'max-content' }}>
          {/* Day-of-week labels */}
          <div className="flex flex-col gap-0.5 mr-1 pt-5">
            {DAY_LABELS.map((d, i) => (
              <span
                key={d}
                className={`text-[10px] text-gray-600 h-[13px] leading-[13px] ${i % 2 === 0 ? 'invisible' : ''}`}
                aria-hidden="true"
              >
                {d}
              </span>
            ))}
          </div>

          <div>
            {/* Month labels */}
            <div className="flex mb-1 relative h-4">
              {Object.entries(monthOffsets).map(([month, weekIdx]) => (
                <span
                  key={month}
                  className="absolute text-[10px] text-gray-500"
                  style={{ left: `${weekIdx * 14}px` }}
                  aria-hidden="true"
                >
                  {MONTH_LABELS[month]}
                </span>
              ))}
            </div>

            {/* Heatmap cells */}
            <div className="flex gap-0.5">
              {weeks.map((week, wi) => (
                <div key={wi} className="flex flex-col gap-0.5">
                  {week.map((day, di) => {
                    if (!day) {
                      return <div key={di} className="w-[13px] h-[13px]" aria-hidden="true" />;
                    }
                    const dateStr = formatDate(day);
                    const stats = dataMap[dateStr];
                    const count = stats?.[metric] || 0;
                    const label = `${dateStr}: ${count} ${metric}${stats ? `, escrows ${stats.escrows}, milestones ${stats.milestones}, disputes ${stats.disputes}` : ''}`;

                    return (
                      <div
                        key={dateStr}
                        role="gridcell"
                        tabIndex={0}
                        aria-label={label}
                        className={`w-[13px] h-[13px] rounded-sm cursor-pointer transition-all
                                    hover:ring-1 hover:ring-indigo-400 focus:outline-none
                                    focus-visible:ring-2 focus-visible:ring-indigo-500
                                    ${intensityClass(count, maxCount)}`}
                        onMouseEnter={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setTooltip({ dateStr, stats, x: rect.left, y: rect.top });
                        }}
                        onMouseLeave={() => setTooltip(null)}
                        onFocus={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setTooltip({ dateStr, stats, x: rect.left, y: rect.top });
                        }}
                        onBlur={() => setTooltip(null)}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-2 text-[10px] text-gray-500" aria-hidden="true">
        <span>Less</span>
        {['bg-slate-800/60', 'bg-indigo-900/70', 'bg-indigo-700/80', 'bg-indigo-600', 'bg-indigo-500', 'bg-indigo-400'].map((cls) => (
          <div key={cls} className={`w-[13px] h-[13px] rounded-sm ${cls}`} />
        ))}
        <span>More</span>
      </div>

      {/* Tooltip (portal-free, fixed position) */}
      {tooltip && (
        <div
          role="tooltip"
          className="fixed z-50 pointer-events-none bg-gray-800 border border-gray-700
                     rounded-xl px-3 py-2 text-xs text-white shadow-xl space-y-1"
          style={{ top: tooltip.y - 90, left: tooltip.x - 60 }}
        >
          <p className="font-semibold text-gray-300">{tooltip.dateStr}</p>
          {tooltip.stats ? (
            <>
              <p>Escrows: <span className="text-indigo-400 font-medium">{tooltip.stats.escrows}</span></p>
              <p>Milestones: <span className="text-indigo-400 font-medium">{tooltip.stats.milestones}</span></p>
              <p>Disputes: <span className="text-indigo-400 font-medium">{tooltip.stats.disputes}</span></p>
            </>
          ) : (
            <p className="text-gray-500">No activity</p>
          )}
        </div>
      )}
    </section>
  );
}
