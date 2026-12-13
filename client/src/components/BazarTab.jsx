import React, { useState, useMemo } from 'react';
import { Pencil, Trash2, Share2, Copy, Check } from 'lucide-react';
import { api } from '../api.js';
import { formatMoney, getMonthDays } from '../i18n.js';

function formatBazarList(rawItems) {
  return String(rawItems || '')
    .split(/[,\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `- ${part.replace(/\s*--\s*/g, ' -- ')}`);
}

export default function BazarTab({ summary, month, currentUser, t, onRefresh }) {
  const { members, bazarEntries, calculations, room } = summary;
  const days = useMemo(() => getMonthDays(month), [month]);

  const defaultDate = useMemo(() => {
    const today = new Date();
    const todayMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    return todayMonth === month
      ? `${month}-${String(today.getDate()).padStart(2, '0')}`
      : `${month}-01`;
  }, [month]);

  const [editingId, setEditingId] = useState(null);
  const [date, setDate] = useState(defaultDate);
  const [buyerUserId, setBuyerUserId] = useState(String(currentUser.id));
  const [items, setItems] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [lastWhatsappText, setLastWhatsappText] = useState('');
  const [copiedWa, setCopiedWa] = useState(false);

  function buildWhatsappMessage({ entryDate, buyerName, entryItems }) {
    const itemLines = formatBazarList(entryItems);
    return [
      `${t.bazarDate}: ${entryDate}`,
      `${t.whoDidBazar}: ${buyerName}`,
      ...itemLines,
    ].join('\n');
  }

  function resetForm() {
    setEditingId(null);
    setDate(defaultDate);
    setBuyerUserId(String(currentUser.id));
    setItems('');
    setAmount('');
    setError('');
  }

  function startEdit(entry) {
    setEditingId(entry.id);
    setDate(entry.date);
    setBuyerUserId(String(entry.buyer_user_id));
    setItems(entry.items);
    setAmount(String(entry.amount));
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        date,
        buyerUserId: Number(buyerUserId),
        items,
        amount: Number(amount),
      };
      if (editingId) {
        await api.updateBazar(room.id, editingId, payload);
      } else {
        await api.addBazar(room.id, payload);
      }
      const buyer = members.find((m) => m.user_id === Number(buyerUserId));
      setLastWhatsappText(
        buildWhatsappMessage({
          entryDate: date,
          buyerName: buyer?.name || currentUser.name,
          entryItems: items,
        })
      );
      resetForm();
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(entryId) {
    if (!window.confirm(t.confirmDeleteBazar)) return;
    try {
      await api.deleteBazar(room.id, entryId);
      if (editingId === entryId) resetForm();
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  function shareWhatsapp(text) {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  }

  function copyWhatsapp(text) {
    navigator.clipboard?.writeText(text);
    setCopiedWa(true);
    setTimeout(() => setCopiedWa(false), 1800);
  }

  const matrix = useMemo(() => {
    const map = {};
    const memberTotals = {};
    for (const m of members) memberTotals[m.user_id] = 0;

    for (const entry of bazarEntries) {
      if (!map[entry.date]) map[entry.date] = {};
      map[entry.date][entry.buyer_user_id] =
        (map[entry.date][entry.buyer_user_id] || 0) + Number(entry.amount || 0);
      if (memberTotals[entry.buyer_user_id] !== undefined) {
        memberTotals[entry.buyer_user_id] += Number(entry.amount || 0);
      }
    }
    return { map, memberTotals };
  }, [bazarEntries, members]);

  return (
    <div className="space-y-4">
      {/* Simple Bazar Upload Form */}
      <div className="rounded-xl border-2 border-slate-900 bg-white p-4">
        {error && (
          <div className="mb-3 rounded-lg border-2 border-rose-700 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-900">{t.bazarDate}</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border-2 border-slate-900 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:bg-sky-50"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-900">{t.whoDidBazar}</label>
            <select
              value={buyerUserId}
              onChange={(e) => setBuyerUserId(e.target.value)}
              className="w-full rounded-lg border-2 border-slate-900 bg-sky-50 px-2.5 py-2 text-sm font-bold outline-none focus:bg-sky-100"
            >
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-5">
            <label className="mb-1 block text-xs font-bold text-slate-900">{t.bazarItems}</label>
            <input
              type="text"
              required
              value={items}
              onChange={(e) => setItems(e.target.value)}
              placeholder="rice -- 120, mach -- 200"
              className="w-full rounded-lg border-2 border-slate-900 bg-white px-3 py-2 text-sm font-medium outline-none focus:bg-sky-50"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-900">{t.bazarAmount}</label>
            <input
              type="number"
              required
              min="0"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="500"
              className="w-full rounded-lg border-2 border-slate-900 bg-white px-3 py-2 text-sm font-bold outline-none focus:bg-sky-50"
            />
          </div>

          <div className="flex gap-1.5 sm:col-span-1">
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg border-2 border-slate-900 bg-orange-500 px-3 py-2 text-sm font-bold text-white hover:bg-orange-600 disabled:opacity-60"
            >
              {editingId ? t.updateBazar : t.saveBazar}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border-2 border-slate-900 bg-white px-2.5 py-2 text-xs font-bold"
              >
                {t.cancel}
              </button>
            )}
          </div>
        </form>

        {/* Clean WhatsApp Preview */}
        {lastWhatsappText && (
          <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border-2 border-slate-900 bg-sky-50 p-3.5 sm:flex-row sm:items-start">
            <pre className="whitespace-pre-wrap font-sans text-sm font-medium text-slate-900">
              {lastWhatsappText}
            </pre>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => copyWhatsapp(lastWhatsappText)}
                className="inline-flex items-center gap-1 rounded-lg border-2 border-slate-900 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-orange-100"
              >
                {copiedWa ? <Check className="h-3.5 w-3.5 text-sky-700" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedWa ? t.copied : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => shareWhatsapp(lastWhatsappText)}
                className="inline-flex items-center gap-1 rounded-lg border-2 border-slate-900 bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
              >
                <Share2 className="h-3.5 w-3.5" />
                WhatsApp
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Excel-Style BAZAR Sheet */}
      <div className="overflow-hidden rounded-xl border-2 border-slate-900 bg-white">
        <div className="flex items-center justify-between border-b-2 border-slate-900 bg-sky-100 px-3.5 py-2.5">
          <span className="text-base font-bold text-slate-900">{t.bazarSheetTitle}</span>
          <span className="text-base font-bold text-slate-900">
            {t.totalBazar}: {formatMoney(calculations.totalBazar)}
          </span>
        </div>

        <div className="max-h-[460px] overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-20 bg-orange-100 text-slate-900">
              <tr>
                <th className="sticky left-0 z-30 border-b-2 border-r-2 border-slate-900 bg-sky-200 px-3 py-2 text-left font-bold">
                  {t.dateCol}
                </th>
                {members.map((m) => (
                  <th
                    key={m.user_id}
                    className="min-w-[90px] border-b-2 border-r-2 border-slate-900 bg-orange-100 px-3 py-2 text-right font-bold"
                  >
                    {m.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((d) => {
                const rowMap = matrix.map[d.dateStr] || {};
                const isToday = d.dateStr === defaultDate;
                return (
                  <tr key={d.dateStr} className={isToday ? 'bg-orange-50' : 'hover:bg-sky-50/40'}>
                    <td className="sticky left-0 z-10 whitespace-nowrap border-b-2 border-r-2 border-slate-900 bg-sky-50 px-3 py-1.5 font-bold text-slate-900">
                      {d.shortLabel}
                    </td>
                    {members.map((m) => {
                      const val = rowMap[m.user_id];
                      return (
                        <td
                          key={m.user_id}
                          className="border-b-2 border-r-2 border-slate-900 px-3 py-1.5 text-right font-bold text-slate-900"
                        >
                          {val ? val : ''}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="sticky bottom-0 z-20 border-t-2 border-slate-900 font-bold text-slate-900">
              <tr>
                <td className="sticky left-0 z-30 border-r-2 border-slate-900 bg-sky-200 px-3 py-2.5">
                  {t.totalBazarRow}
                </td>
                {members.map((m) => (
                  <td
                    key={m.user_id}
                    className="border-r-2 border-slate-900 bg-orange-200 px-3 py-2.5 text-right"
                  >
                    {formatMoney(matrix.memberTotals[m.user_id] || 0)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Simple Bazar List */}
      {bazarEntries.length > 0 && (
        <div className="divide-y-2 divide-slate-800 rounded-xl border-2 border-slate-900 bg-white">
          {bazarEntries.map((entry) => {
            const canModify =
              room.is_admin ||
              entry.added_by_user_id === currentUser.id ||
              entry.buyer_user_id === currentUser.id;
            const waMsg = buildWhatsappMessage({
              entryDate: entry.date,
              buyerName: entry.buyer_name,
              entryItems: entry.items,
            });
            return (
              <div
                key={entry.id}
                className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="text-sm">
                  <span className="font-mono text-xs font-bold text-slate-700">{entry.date}</span>
                  <span className="mx-2 font-bold text-slate-900">{entry.buyer_name}</span>
                  <span className="font-bold text-sky-700">{formatMoney(entry.amount)}</span>
                  <div className="mt-0.5 text-xs font-medium text-slate-700">
                    {formatBazarList(entry.items).join(' · ')}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => shareWhatsapp(waMsg)}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-slate-900 bg-sky-500 px-2.5 py-1 text-xs font-bold text-white hover:bg-sky-600"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    WhatsApp
                  </button>
                  {canModify && (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(entry)}
                        title={t.edit}
                        className="rounded-lg border-2 border-slate-900 bg-orange-50 p-1.5 text-slate-900 hover:bg-orange-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(entry.id)}
                        title={t.delete}
                        className="rounded-lg border-2 border-slate-900 bg-white p-1.5 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
