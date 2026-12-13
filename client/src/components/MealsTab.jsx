import React, { useState, useEffect, useMemo } from 'react';
import { Save, Check, Download } from 'lucide-react';
import { api } from '../api.js';
import { getMonthDays, formatNumber } from '../i18n.js';
import { downloadFullHisabCsv } from '../lib/exportChart.js';

export default function MealsTab({ summary, month, currentUser, t, onRefresh }) {
  const { members, meals, room } = summary;
  const days = useMemo(() => getMonthDays(month), [month]);
  const mealMode = room.meal_mode || 'lunch_dinner';
  const showLunch = mealMode !== 'dinner_only';
  const showDinner = mealMode !== 'lunch_only';

  const defaultDay = useMemo(() => {
    const today = new Date();
    const todayMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    return todayMonth === month
      ? `${month}-${String(today.getDate()).padStart(2, '0')}`
      : `${month}-01`;
  }, [month]);

  const [rangeUserId, setRangeUserId] = useState(String(currentUser.id));
  const [fromDate, setFromDate] = useState(defaultDay);
  const [toDate, setToDate] = useState(defaultDay);
  const [rangeLunch, setRangeLunch] = useState(showLunch ? 1 : 0);
  const [rangeDinner, setRangeDinner] = useState(showDinner ? 1 : 0);

  const [grid, setGrid] = useState({});
  const [dirtyKeys, setDirtyKeys] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    setFromDate(defaultDay);
    setToDate(defaultDay);
  }, [defaultDay]);

  useEffect(() => {
    const next = {};
    for (const m of meals) {
      next[`${m.user_id}_${m.date}`] = {
        lunch: Math.round(Number(m.lunch || 0)),
        dinner: Math.round(Number(m.dinner || 0)),
      };
    }
    setGrid(next);
    setDirtyKeys(new Set());
  }, [meals, month, room.id]);

  function getCell(userId, dateStr) {
    return grid[`${userId}_${dateStr}`] || { lunch: 0, dinner: 0 };
  }

  function updateCell(userId, dateStr, field, value) {
    const cleanVal = Math.max(0, Math.round(Number(value) || 0));
    const key = `${userId}_${dateStr}`;
    setGrid((prev) => {
      const curr = prev[key] || { lunch: 0, dinner: 0 };
      return { ...prev, [key]: { ...curr, [field]: cleanVal } };
    });
    setDirtyKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setSavedMsg('');
  }

  async function handleRangeUpload(e) {
    e.preventDefault();
    const start = fromDate <= toDate ? fromDate : toDate;
    const end = fromDate <= toDate ? toDate : fromDate;
    const entries = days
      .filter((d) => d.dateStr >= start && d.dateStr <= end)
      .map((d) => ({
        userId: Number(rangeUserId),
        date: d.dateStr,
        lunch: showLunch ? Math.max(0, Math.round(Number(rangeLunch) || 0)) : 0,
        dinner: showDinner ? Math.max(0, Math.round(Number(rangeDinner) || 0)) : 0,
      }));

    if (entries.length === 0) return;
    setSaving(true);
    setSavedMsg('');
    try {
      await api.saveMeals(room.id, entries);
      setSavedMsg(t.savedSuccess);
      await onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSheet() {
    if (dirtyKeys.size === 0) return;
    setSaving(true);
    setSavedMsg('');
    try {
      const entries = Array.from(dirtyKeys).map((key) => {
        const [userIdStr, dateStr] = key.split('_');
        const cell = grid[key] || { lunch: 0, dinner: 0 };
        return {
          userId: Number(userIdStr),
          date: dateStr,
          lunch: showLunch ? Math.round(Number(cell.lunch || 0)) : 0,
          dinner: showDinner ? Math.round(Number(cell.dinner || 0)) : 0,
        };
      });
      await api.saveMeals(room.id, entries);
      setDirtyKeys(new Set());
      setSavedMsg(t.savedSuccess);
      await onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  const totals = useMemo(() => {
    const byMember = {};
    const byDay = {};
    let grand = 0;

    for (const m of members) byMember[m.user_id] = 0;

    for (const d of days) {
      let daySum = 0;
      for (const m of members) {
        const cell = getCell(m.user_id, d.dateStr);
        const val =
          (showLunch ? Number(cell.lunch || 0) : 0) + (showDinner ? Number(cell.dinner || 0) : 0);
        byMember[m.user_id] += val;
        daySum += val;
      }
      byDay[d.dateStr] = daySum;
      grand += daySum;
    }
    return { byMember, byDay, grand };
  }, [members, days, grid, showLunch, showDinner]);

  return (
    <div className="space-y-4">
      {/* Upper Quick Upload Bar */}
      <form
        onSubmit={handleRangeUpload}
        className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-800 bg-white p-4"
      >
        <div className="min-w-[140px] flex-1">
          <label className="mb-1 block text-xs font-bold text-slate-800">{t.forMember}</label>
          <select
            value={rangeUserId}
            onChange={(e) => setRangeUserId(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-sky-50 px-2.5 py-2 text-sm font-bold outline-none focus:bg-sky-100"
          >
            {members.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-800">{t.fromDate}</label>
          <input
            type="date"
            value={fromDate}
            min={`${month}-01`}
            max={days[days.length - 1]?.dateStr}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-700 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:bg-sky-50"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-800">{t.toDate}</label>
          <input
            type="date"
            value={toDate}
            min={`${month}-01`}
            max={days[days.length - 1]?.dateStr}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-700 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:bg-sky-50"
          />
        </div>

        {showLunch && (
          <div className="w-24">
            <label className="mb-1 block text-xs font-bold text-slate-800">{t.lunch}</label>
            <input
              type="number"
              min="0"
              step="1"
              value={rangeLunch}
              onChange={(e) => setRangeLunch(Math.max(0, Math.round(Number(e.target.value) || 0)))}
              className="w-full rounded-lg border border-slate-700 bg-white px-2.5 py-2 text-center text-sm font-bold outline-none focus:bg-sky-50"
            />
          </div>
        )}

        {showDinner && (
          <div className="w-24">
            <label className="mb-1 block text-xs font-bold text-slate-800">{t.dinner}</label>
            <input
              type="number"
              min="0"
              step="1"
              value={rangeDinner}
              onChange={(e) => setRangeDinner(Math.max(0, Math.round(Number(e.target.value) || 0)))}
              className="w-full rounded-lg border border-slate-700 bg-white px-2.5 py-2 text-center text-sm font-bold outline-none focus:bg-sky-50"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-orange-500 px-4 py-2 text-sm font-bold text-white hover:bg-orange-600 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          <span>{t.applyDays}</span>
        </button>

        {savedMsg && (
          <span className="inline-flex items-center gap-1 text-sm font-bold text-sky-700">
            <Check className="h-4 w-4" /> {savedMsg}
          </span>
        )}
      </form>

      {/* Excel-Style DAILY MEAL Sheet */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-sky-50 px-3.5 py-2.5">
          <div className="flex items-center gap-3">
            <span className="text-base font-bold tracking-wide text-slate-900">
              {t.dailyMealSheetTitle}
            </span>
            <span className="text-xs font-semibold text-slate-600">
              (
              {mealMode === 'lunch_dinner'
                ? 'L = ' + t.lunch + ', D = ' + t.dinner
                : mealMode === 'lunch_only'
                ? t.lunch
                : t.dinner}
              )
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadFullHisabCsv(summary)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-orange-50 px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-orange-100"
            >
              <Download className="h-3.5 w-3.5 text-orange-600" />
              <span>{t.downloadChart}</span>
            </button>

            {dirtyKeys.size > 0 && (
              <span className="text-xs font-bold text-orange-700">
                {dirtyKeys.size} {t.unsavedChanges}
              </span>
            )}
            <button
              type="button"
              disabled={saving || dirtyKeys.size === 0}
              onClick={handleSaveSheet}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-sky-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" />
              {t.saveSheetBtn}
            </button>
          </div>
        </div>

        <div className="max-h-[600px] overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-20 bg-orange-50 text-slate-900">
              <tr>
                <th className="sticky left-0 z-30 border-b border-r border-slate-700 bg-sky-100 px-3 py-2 text-left font-bold">
                  {t.dateCol}
                </th>
                {members.map((m) => (
                  <th
                    key={m.user_id}
                    className="min-w-[96px] border-b border-r border-slate-700 bg-orange-50 px-2 py-2 text-center font-bold"
                  >
                    <div>{m.name}</div>
                    {showLunch && showDinner && (
                      <div className="mt-0.5 flex justify-around text-xs font-semibold text-slate-600">
                        <span>L</span>
                        <span>D</span>
                      </div>
                    )}
                  </th>
                ))}
                <th className="border-b border-slate-700 bg-orange-100 px-3 py-2 text-center font-bold text-slate-900">
                  {t.mealPerDayCol}
                </th>
              </tr>
            </thead>

            <tbody>
              {days.map((d) => {
                const isToday = d.dateStr === defaultDay;
                return (
                  <tr key={d.dateStr} className={isToday ? 'bg-orange-50/60' : 'hover:bg-sky-50/40'}>
                    <td className="sticky left-0 z-10 whitespace-nowrap border-b border-r border-slate-700 bg-sky-50/80 px-3 py-1.5 font-semibold text-slate-900">
                      {d.shortLabel}
                    </td>

                    {members.map((m) => {
                      const cell = getCell(m.user_id, d.dateStr);
                      const isDirty = dirtyKeys.has(`${m.user_id}_${d.dateStr}`);
                      return (
                        <td
                          key={m.user_id}
                          className={`border-b border-r border-slate-700 p-1 text-center ${
                            isDirty ? 'bg-orange-50' : ''
                          }`}
                        >
                          <div className="flex items-center justify-center gap-1">
                            {showLunch && (
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={cell.lunch}
                                onChange={(e) => updateCell(m.user_id, d.dateStr, 'lunch', e.target.value)}
                                className="w-11 rounded border border-slate-600 bg-white py-1 text-center font-bold text-slate-900 outline-none focus:bg-sky-50"
                              />
                            )}
                            {showLunch && showDinner && <span className="font-semibold text-slate-500">|</span>}
                            {showDinner && (
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={cell.dinner}
                                onChange={(e) => updateCell(m.user_id, d.dateStr, 'dinner', e.target.value)}
                                className="w-11 rounded border border-slate-600 bg-white py-1 text-center font-bold text-slate-900 outline-none focus:bg-sky-50"
                              />
                            )}
                          </div>
                        </td>
                      );
                    })}

                    <td className="border-b border-slate-700 bg-orange-50/60 px-3 py-1.5 text-center font-bold text-slate-900">
                      {formatNumber(totals.byDay[d.dateStr] || 0)}
                    </td>
                  </tr>
                );
              })}
            </tbody>

            <tfoot className="sticky bottom-0 z-20 border-t border-slate-800 font-bold text-slate-900">
              <tr>
                <td className="sticky left-0 z-30 border-r border-slate-700 bg-sky-100 px-3 py-2.5">
                  {t.totalMealRow}
                </td>
                {members.map((m) => (
                  <td
                    key={m.user_id}
                    className="border-r border-slate-700 bg-orange-100 px-2 py-2.5 text-center"
                  >
                    {formatNumber(totals.byMember[m.user_id] || 0)}
                  </td>
                ))}
                <td className="bg-sky-100 px-3 py-2.5 text-center">{formatNumber(totals.grand)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
