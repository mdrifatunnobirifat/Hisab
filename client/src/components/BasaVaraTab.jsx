import React, { useState, useEffect } from 'react';
import { Building2, Lock, Save, Check } from 'lucide-react';
import { api } from '../api.js';
import { formatMoney } from '../i18n.js';

export default function BasaVaraTab({ summary, month, t, onRefresh }) {
  const { room, basaVara, calculations } = summary;
  const isAdmin = room.is_admin;

  const [form, setForm] = useState({
    house_rent: 0,
    electricity: 0,
    gas: 0,
    water: 0,
    internet: 0,
    maid: 0,
    service_charge: 0,
    other_cost: 0,
    other_label: '',
    split_mode: 'equal',
  });
  const [memberShares, setMemberShares] = useState([]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    setForm({
      house_rent: Number(basaVara.house_rent || 0),
      electricity: Number(basaVara.electricity || 0),
      gas: Number(basaVara.gas || 0),
      water: Number(basaVara.water || 0),
      internet: Number(basaVara.internet || 0),
      maid: Number(basaVara.maid || 0),
      service_charge: Number(basaVara.service_charge || 0),
      other_cost: Number(basaVara.other_cost || 0),
      other_label: basaVara.other_label || '',
      split_mode: basaVara.split_mode || 'equal',
    });
    setMemberShares(
      calculations.memberSummaries.map((m) => ({
        userId: m.userId,
        name: m.name,
        custom_rent: m.customRent || 0,
        paid_amount: m.paidAmount || 0,
        is_settled: m.isSettled || false,
      }))
    );
    setSavedMsg('');
  }, [basaVara, calculations.memberSummaries, month, room.id]);

  const totalUtilities =
    Number(form.electricity || 0) +
    Number(form.gas || 0) +
    Number(form.water || 0) +
    Number(form.internet || 0) +
    Number(form.maid || 0) +
    Number(form.service_charge || 0) +
    Number(form.other_cost || 0);

  const effectiveHouseRent =
    form.split_mode === 'custom_rent'
      ? memberShares.reduce((s, m) => s + Number(m.custom_rent || 0), 0)
      : Number(form.house_rent || 0);

  const totalAll = effectiveHouseRent + totalUtilities;
  const memberCount = memberShares.length || 1;
  const perMemberUtilities = totalUtilities / memberCount;
  const equalRentPerMember = effectiveHouseRent / memberCount;

  function updateField(key, val) {
    setForm((prev) => ({ ...prev, [key]: val }));
    setSavedMsg('');
  }

  function updateMemberShare(userId, key, val) {
    setMemberShares((prev) =>
      prev.map((m) => (m.userId === userId ? { ...m, [key]: val } : m))
    );
    setSavedMsg('');
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setSavedMsg('');
    try {
      await api.saveBasaVara(room.id, {
        month,
        ...form,
        house_rent: effectiveHouseRent,
        memberShares,
      });
      setSavedMsg(t.savedSuccess);
      await onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  const billFields = [
    { key: 'electricity', label: t.electricityBill },
    { key: 'gas', label: t.gasBill },
    { key: 'water', label: t.waterBill },
    { key: 'internet', label: t.internetBill },
    { key: 'maid', label: t.maidBill },
    { key: 'service_charge', label: t.serviceCharge },
    { key: 'other_cost', label: t.otherCost },
  ];

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Header & Admin Notice */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">{t.basaVaraTitle}</h3>
              <p className="text-xs text-slate-500">
                {t.totalBasaVara}: <strong className="text-slate-900">{formatMoney(totalAll)}</strong> (
                {t.houseRent}: {formatMoney(effectiveHouseRent)} + {t.totalUtilitiesLabel}:{' '}
                {formatMoney(totalUtilities)})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
              <Lock className="h-3.5 w-3.5 text-slate-500" />
              {t.adminOnlyBadge}
            </span>
            {savedMsg && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <Check className="h-3.5 w-3.5" />
                {savedMsg}
              </span>
            )}
          </div>
        </div>

        {!isAdmin && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs font-medium text-amber-800">
            {t.memberViewOnlyHint}
          </div>
        )}

        {/* Split Mode & Rent Inputs */}
        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t.splitMode}</label>
              <select
                disabled={!isAdmin}
                value={form.split_mode}
                onChange={(e) => updateField('split_mode', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 disabled:bg-slate-50 disabled:text-slate-600"
              >
                <option value="equal">{t.splitEqual}</option>
                <option value="custom_rent">{t.splitCustom}</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t.houseRent}</label>
              <input
                type="number"
                min="0"
                step="any"
                disabled={!isAdmin || form.split_mode === 'custom_rent'}
                value={form.split_mode === 'custom_rent' ? effectiveHouseRent : form.house_rent}
                onChange={(e) => updateField('house_rent', Number(e.target.value || 0))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500 disabled:bg-slate-50 disabled:text-slate-600"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t.otherLabel}</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.other_label}
                onChange={(e) => updateField('other_label', e.target.value)}
                placeholder="Water filter, repairs..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 disabled:bg-slate-50 disabled:text-slate-600"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
            {billFields.map((bf) => (
              <div key={bf.key}>
                <label className="mb-1 block text-xs font-semibold text-slate-700">{bf.label}</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  disabled={!isAdmin}
                  value={form[bf.key]}
                  onChange={(e) => updateField(bf.key, Number(e.target.value || 0))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Per Member Breakdown */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
          <h3 className="text-base font-bold text-slate-900">{t.perMemberRentTitle}</h3>
          {isAdmin && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {t.saveBasaVara}
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">{t.member}</th>
                <th className="px-4 py-3 text-right">
                  {form.split_mode === 'custom_rent' ? t.customRentCol : t.houseRent}
                </th>
                <th className="px-4 py-3 text-right">{t.utilitiesShareCol}</th>
                <th className="px-4 py-3 text-right">{t.totalRentDueCol}</th>
                <th className="px-4 py-3 text-right">{t.paidAmountCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {memberShares.map((ms) => {
                const rentPart =
                  form.split_mode === 'custom_rent' ? Number(ms.custom_rent || 0) : equalRentPerMember;
                const totalPart = rentPart + perMemberUtilities;
                return (
                  <tr key={ms.userId} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-semibold text-slate-900">{ms.name}</td>
                    <td className="px-4 py-3 text-right">
                      {form.split_mode === 'custom_rent' && isAdmin ? (
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={ms.custom_rent}
                          onChange={(e) =>
                            updateMemberShare(ms.userId, 'custom_rent', Number(e.target.value || 0))
                          }
                          className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-sm font-medium outline-none focus:border-emerald-500"
                        />
                      ) : (
                        <span>{formatMoney(rentPart)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {formatMoney(perMemberUtilities)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {formatMoney(totalPart)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isAdmin ? (
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={ms.paid_amount}
                          onChange={(e) =>
                            updateMemberShare(ms.userId, 'paid_amount', Number(e.target.value || 0))
                          }
                          className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-sm font-medium outline-none focus:border-emerald-500"
                        />
                      ) : (
                        <span className="text-emerald-700 font-semibold">{formatMoney(ms.paid_amount)}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </form>
  );
}
