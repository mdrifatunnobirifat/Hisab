import React, { useState, useMemo } from 'react';
import { Plus, Pencil, Trash2, Share2, Copy, Check, ExternalLink } from 'lucide-react';
import { api } from '../api.js';
import { formatMoney, formatNumber, getMonthDays } from '../i18n.js';

export default function BazarTab({ summary, month, currentUser, t, lang, onRefresh }) {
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

  function buildWhatsappMessage({ entryDate, buyerName, entryItems, entryAmount }) {
    const lines = [
      `🛒 *${t.appName} - ${t.bazarSheetTitle}*`,
      `🏠 ${room.name}`,
      `📅 ${t.bazarDate}: ${entryDate}`,
      `👤 ${t.whoDidBazar}: ${buyerName}`,
      `📝 ${t.bazarItems}: ${entryItems}`,
      `💰 ${t.bazarAmount}: ${formatMoney(entryAmount)}`,
      `------------------`,
      `📊 ${t.totalBazar}: ${formatMoney(calculations.totalBazar)} | ${t.totalMeals}: ${formatNumber(
        calculations.totalMeals
      )} | ${t.mealRate}: ${formatMoney(calculations.mealRate)}`,
    ];
    return lines.join('\n');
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
          entryAmount: Number(amount),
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
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function copyWhatsapp(text) {
    navigator.clipboard?.writeText(text);
    setCopiedWa(true);
    setTimeout(() => setCopiedWa(false), 1800);
  }

  // Build Excel Matrix: matrix[dateStr][userId] = total amount on that date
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
      {/* Upper Upload Field (Date, Member, What was bought, Amount, Save + WhatsApp) */}
      <div className="rounded-xl border border-slate-300 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            {editingId ? t.updateBazar : t.bazarUploadTitle}
          </h3>
          {room.whatsapp_group_url && (
            <a
              href={room.whatsapp_group_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {t.openWhatsappGroup}
            </a>
          )}
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">{t.bazarDate}</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-emerald-600"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">{t.whoDidBazar}</label>
            <select
              value={buyerUserId}
              onChange={(e) => setBuyerUserId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-emerald-600"
            >
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-5">
            <label className="mb-1 block text-xs font-bold text-slate-600">{t.bazarItems}</label>
            <input
              type="text"
              required
              value={items}
              onChange={(e) => setItems(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: চাল, ডাল, মুরগি, তেল' : 'e.g. Rice 5kg, Chicken, Oil'}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">{t.bazarAmount}</label>
            <input
              type="number"
              required
              min="0"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="950"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-emerald-600"
            />
          </div>

          <div className="flex gap-1.5 sm:col-span-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              <span className="sm:hidden">{editingId ? t.updateBazar : t.saveBazar}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
              >
                {t.cancel}
              </button>
            )}
          </div>
        </form>

        {/* Instant WhatsApp Share Box after saving bazar */}
        {lastWhatsappText && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-800">{t.bazarItemsLogTitle}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyWhatsapp(lastWhatsappText)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                >
                  {copiedWa ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedWa ? t.whatsappCopied : t.copyForWhatsapp}
                </button>
                <button
                  type="button"
                  onClick={() => shareWhatsapp(lastWhatsappText)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  {t.sendToWhatsapp}
                </button>
              </div>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700">{lastWhatsappText}</pre>
          </div>
        )}
      </div>

      {/* Excel-Style BAZAR Matrix Table (Date in 1st column, Members & Admin across columns) */}
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
        <div className="flex items-center justify-between border-b border-slate-300 bg-slate-50 px-3 py-2">
          <span className="text-sm font-bold tracking-wide text-slate-900">{t.bazarSheetTitle}</span>
          <span className="text-sm font-bold text-emerald-700">
            {t.totalBazar}: {formatMoney(calculations.totalBazar)}
          </span>
        </div>

        <div className="max-h-[480px] overflow-auto">
          <table className="w-full border-collapse text-xs sm:text-sm">
            <thead className="sticky top-0 z-20 bg-slate-100 text-slate-900">
              <tr>
                <th className="sticky left-0 z-30 border-b border-r border-slate-300 bg-emerald-100 px-2.5 py-2 text-left font-bold">
                  {t.dateCol}
                </th>
                {members.map((m) => (
                  <th
                    key={m.user_id}
                    className="min-w-[80px] border-b border-r border-slate-300 bg-slate-100 px-2.5 py-2 text-right font-bold"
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
                  <tr key={d.dateStr} className={isToday ? 'bg-amber-50/40' : 'hover:bg-slate-50'}>
                    <td className="sticky left-0 z-10 whitespace-nowrap border-b border-r border-slate-300 bg-emerald-50/80 px-2.5 py-1.5 font-semibold text-slate-800">
                      {d.shortLabel}
                    </td>
                    {members.map((m) => {
                      const val = rowMap[m.user_id];
                      return (
                        <td
                          key={m.user_id}
                          className="border-b border-r border-slate-200 px-2.5 py-1.5 text-right font-medium text-slate-900"
                        >
                          {val ? val : ''}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="sticky bottom-0 z-20 border-t-2 border-slate-400 font-bold text-slate-900">
              <tr>
                <td className="sticky left-0 z-30 border-r border-slate-300 bg-emerald-200 px-2.5 py-2">
                  {t.totalBazarRow}
                </td>
                {members.map((m) => (
                  <td
                    key={m.user_id}
                    className="border-r border-slate-300 bg-emerald-100 px-2.5 py-2 text-right"
                  >
                    {formatMoney(matrix.memberTotals[m.user_id] || 0)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Itemized Bazar Lists + WhatsApp Share per Entry */}
      <div className="rounded-xl border border-slate-300 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-900">
          {t.bazarItemsLogTitle} ({bazarEntries.length})
        </div>
        {bazarEntries.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">{t.noBazarYet}</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {bazarEntries.map((entry) => {
              const canModify =
                room.is_admin ||
                entry.added_by_user_id === currentUser.id ||
                entry.buyer_user_id === currentUser.id;
              const waMsg = buildWhatsappMessage({
                entryDate: entry.date,
                buyerName: entry.buyer_name,
                entryItems: entry.items,
                entryAmount: entry.amount,
              });
              return (
                <div
                  key={entry.id}
                  className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                        {entry.date}
                      </span>
                      <span className="font-bold text-slate-900">{entry.buyer_name}</span>
                      <span className="font-bold text-emerald-700">{formatMoney(entry.amount)}</span>
                    </div>
                    <p className="mt-0.5 text-sm text-slate-600">{entry.items}</p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => shareWhatsapp(waMsg)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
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
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-emerald-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(entry.id)}
                          title={t.delete}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-rose-700"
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
    </div>
  );
}
