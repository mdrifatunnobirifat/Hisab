import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Lock,
  Save,
  Check,
  SlidersHorizontal,
  LayoutTemplate,
  Download,
  Printer,
} from 'lucide-react';
import { api } from '../api.js';
import { formatMoney, formatNumber } from '../i18n.js';
import { downloadFullHisabCsv } from '../lib/exportChart.js';

export default function OverviewTab({ summary, month, t, lang, currentUser, onRefresh }) {
  const { room, basaVara, calculations } = summary;
  const { totalBazar, totalMeals, mealRate, totalBasaVara, memberSummaries } = calculations;
  const isAdmin = room.is_admin;

  const [showDetailedBills, setShowDetailedBills] = useState(false);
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

  const [tplTitle, setTplTitle] = useState('');
  const [tplSaved, setTplSaved] = useState(false);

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
      memberSummaries.map((m) => ({
        userId: m.userId,
        name: m.name,
        custom_rent: m.customRent || 0,
        paid_amount: m.paidAmount || 0,
        is_settled: m.isSettled || false,
      }))
    );
    setSavedMsg('');
  }, [basaVara, memberSummaries, month, room.id]);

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

  function updateField(key, val) {
    setForm((prev) => ({ ...prev, [key]: val }));
    setSavedMsg('');
  }

  function updateSimpleUtilitiesTotal(newTotal) {
    const clean = Math.max(0, Number(newTotal) || 0);
    setForm((prev) => ({
      ...prev,
      electricity: 0,
      gas: 0,
      water: 0,
      internet: 0,
      maid: 0,
      service_charge: 0,
      other_cost: clean,
    }));
    setSavedMsg('');
  }

  function updateMemberShare(userId, key, val) {
    setMemberShares((prev) =>
      prev.map((m) => (m.userId === userId ? { ...m, [key]: val } : m))
    );
    setSavedMsg('');
  }

  async function handleSaveBasaVara(e) {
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

  async function handlePublishTemplate(e) {
    e.preventDefault();
    if (!tplTitle.trim()) return;
    try {
      await api.createTemplate({
        title: tplTitle.trim(),
        meal_mode: room.meal_mode || 'lunch_dinner',
        default_house_rent: effectiveHouseRent,
        default_utilities: totalUtilities,
        split_mode: form.split_mode,
        description: `${memberSummaries.length}-member template from ${room.name}`,
      });
      setTplTitle('');
      setTplSaved(true);
      setTimeout(() => setTplSaved(false), 3000);
    } catch (err) {
      alert(err.message);
    }
  }

  const renderBadge = (amount) => {
    if (Math.abs(amount) < 0.01) {
      return (
        <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {t.settled}
        </span>
      );
    }
    if (amount > 0) {
      return (
        <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-sky-100 px-2 py-0.5 text-xs font-bold text-slate-900">
          <TrendingUp className="h-3.5 w-3.5 text-sky-700" />
          +{formatMoney(amount)} {t.willGetBack}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-orange-100 px-2 py-0.5 text-xs font-bold text-slate-900">
        <TrendingDown className="h-3.5 w-3.5 text-orange-700" />
        -{formatMoney(Math.abs(amount))} {t.needsToPay}
      </span>
    );
  };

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
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-sky-50/70 p-3.5">
          <div className="text-xs font-bold text-slate-700">{t.totalBazar}</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{formatMoney(totalBazar)}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-orange-50/70 p-3.5">
          <div className="text-xs font-bold text-slate-700">{t.totalMeals}</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{formatNumber(totalMeals)}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-sky-100 p-3.5">
          <div className="text-xs font-bold text-slate-800">{t.mealRate}</div>
          <div className="mt-1 text-2xl font-bold text-slate-950">{formatMoney(mealRate)}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-orange-100 p-3.5">
          <div className="text-xs font-bold text-slate-800">{t.totalBasaVara}</div>
          <div className="mt-1 text-2xl font-bold text-slate-950">{formatMoney(totalBasaVara)}</div>
        </div>
      </div>

      {/* Calculation Table + Download / Print Actions */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-sky-50 px-4 py-2.5">
          <span className="text-base font-bold text-slate-900">{t.settlementTitle}</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadFullHisabCsv(summary)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-orange-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-orange-600"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t.downloadChart}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-sky-100"
            >
              <Printer className="h-3.5 w-3.5 text-sky-700" />
              <span>{t.printChart}</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-orange-50 text-slate-900">
              <tr>
                <th className="border-b border-r border-slate-700 px-3 py-2.5 font-bold">{t.member}</th>
                <th className="border-b border-r border-slate-700 px-3 py-2.5 text-right font-bold">
                  {t.bazarSpent}
                </th>
                <th className="border-b border-r border-slate-700 px-3 py-2.5 text-center font-bold">
                  {t.totalMealCol}
                </th>
                <th className="border-b border-r border-slate-700 px-3 py-2.5 text-right font-bold">
                  {t.mealCost}
                </th>
                <th className="border-b border-r border-slate-700 px-3 py-2.5 text-right font-bold">
                  {t.mealBalance}
                </th>
                <th className="border-b border-r border-slate-700 px-3 py-2.5 text-right font-bold">
                  {t.basaVaraShare}
                </th>
                <th className="border-b border-r border-slate-700 px-3 py-2.5 text-right font-bold">
                  {t.paidAmount}
                </th>
                <th className="border-b border-slate-700 px-3 py-2.5 text-right font-bold">
                  {t.finalStatus}
                </th>
              </tr>
            </thead>
            <tbody>
              {memberSummaries.map((m) => (
                <tr
                  key={m.userId}
                  className={m.userId === currentUser.id ? 'bg-sky-50/70' : 'hover:bg-orange-50/40'}
                >
                  <td className="border-b border-r border-slate-700 px-3 py-2 font-bold text-slate-900">
                    {m.name}
                  </td>
                  <td className="border-b border-r border-slate-700 px-3 py-2 text-right font-bold">
                    {formatMoney(m.bazarSpent)}
                  </td>
                  <td className="border-b border-r border-slate-700 px-3 py-2 text-center font-bold">
                    {formatNumber(m.totalMeals)}
                  </td>
                  <td className="border-b border-r border-slate-700 px-3 py-2 text-right font-medium">
                    {formatMoney(m.mealCost)}
                  </td>
                  <td className="border-b border-r border-slate-700 px-3 py-2 text-right">
                    {renderBadge(m.mealBalance)}
                  </td>
                  <td className="border-b border-r border-slate-700 px-3 py-2 text-right font-medium">
                    {formatMoney(m.totalBasaVaraShare)}
                  </td>
                  <td className="border-b border-r border-slate-700 px-3 py-2 text-right font-medium">
                    {formatMoney(m.paidAmount)}
                  </td>
                  <td className="border-b border-slate-700 px-3 py-2 text-right">
                    {renderBadge(m.netTotalBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Basa Vara & Bills */}
      <form onSubmit={handleSaveBasaVara} className="rounded-xl border border-slate-800 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-900">{t.basaVaraTitle}</h3>
            <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-orange-50 px-2 py-0.5 text-xs font-bold text-slate-900">
              <Lock className="h-3 w-3" /> {t.adminOnlyBadge}
            </span>
          </div>
          {savedMsg && (
            <span className="inline-flex items-center gap-1 text-sm font-bold text-sky-700">
              <Check className="h-4 w-4" /> {savedMsg}
            </span>
          )}
        </div>

        {!isAdmin && (
          <p className="mb-3 text-xs font-bold text-orange-700">{t.memberViewOnlyHint}</p>
        )}

        <div className="mb-3 rounded-lg border border-slate-700 bg-sky-50 px-3 py-2 text-xs font-semibold text-slate-800">
          {t.basaVaraTotalHint}
        </div>

        {!showDetailedBills ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-900">{t.houseRent}</label>
              <input
                type="number"
                min="0"
                step="any"
                disabled={!isAdmin || form.split_mode === 'custom_rent'}
                value={form.split_mode === 'custom_rent' ? effectiveHouseRent : form.house_rent}
                onChange={(e) => updateField('house_rent', Number(e.target.value || 0))}
                className="w-full rounded-lg border border-slate-700 bg-white px-3 py-2 text-base font-bold disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-900">
                {t.otherUtilitiesTotal}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                disabled={!isAdmin}
                value={totalUtilities}
                onChange={(e) => updateSimpleUtilitiesTotal(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-white px-3 py-2 text-base font-bold disabled:bg-slate-100"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-900">{t.splitMode}</label>
                <select
                  disabled={!isAdmin}
                  value={form.split_mode}
                  onChange={(e) => updateField('split_mode', e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-white px-2.5 py-2 text-xs font-bold disabled:bg-slate-100"
                >
                  <option value="equal">{t.splitEqual}</option>
                  <option value="custom_rent">{t.splitCustom}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-900">{t.houseRent}</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  disabled={!isAdmin || form.split_mode === 'custom_rent'}
                  value={form.split_mode === 'custom_rent' ? effectiveHouseRent : form.house_rent}
                  onChange={(e) => updateField('house_rent', Number(e.target.value || 0))}
                  className="w-full rounded-lg border border-slate-700 bg-white px-2.5 py-2 text-sm font-bold disabled:bg-slate-100"
                />
              </div>
              {billFields.map((bf) => (
                <div key={bf.key}>
                  <label className="mb-1 block text-xs font-bold text-slate-900">{bf.label}</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    disabled={!isAdmin}
                    value={form[bf.key]}
                    onChange={(e) => updateField(bf.key, Number(e.target.value || 0))}
                    className="w-full rounded-lg border border-slate-700 bg-white px-2.5 py-2 text-sm font-bold disabled:bg-slate-100"
                  />
                </div>
              ))}
            </div>

            {isAdmin && (
              <div className="grid gap-2 sm:grid-cols-4">
                {memberShares.map((ms) => (
                  <div key={ms.userId} className="rounded-lg border border-slate-700 bg-sky-50/70 p-2.5">
                    <div className="mb-1.5 text-xs font-bold text-slate-900">{ms.name}</div>
                    {form.split_mode === 'custom_rent' && (
                      <div className="mb-1.5">
                        <label className="block text-[11px] font-bold text-slate-700">{t.customRentCol}</label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={ms.custom_rent}
                          onChange={(e) =>
                            updateMemberShare(ms.userId, 'custom_rent', Number(e.target.value || 0))
                          }
                          className="w-full rounded border border-slate-700 bg-white px-2 py-1 text-xs font-bold"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">{t.paidAmountCol}</label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={ms.paid_amount}
                        onChange={(e) =>
                          updateMemberShare(ms.userId, 'paid_amount', Number(e.target.value || 0))
                        }
                        className="w-full rounded border border-slate-700 bg-white px-2 py-1 text-xs font-bold"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 pt-3">
          <button
            type="button"
            onClick={() => setShowDetailedBills((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-sky-50 px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-sky-100"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {showDetailedBills ? t.hideBillDetails : t.showBillDetails}
          </button>

          {isAdmin && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-orange-500 px-4 py-2 text-xs font-bold text-white hover:bg-orange-600 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {t.saveBasaVara}
            </button>
          )}
        </div>
      </form>

      {/* Publish Template */}
      {isAdmin && (
        <form
          onSubmit={handlePublishTemplate}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-800 bg-orange-50/70 p-4"
        >
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <LayoutTemplate className="h-3.5 w-3.5 text-orange-600" />
              {t.publishTemplate}
            </label>
            <input
              type="text"
              value={tplTitle}
              onChange={(e) => setTplTitle(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: ৮ জনের ফ্ল্যাট টেমপ্লেট' : 'e.g. 8-Person Flat Template'}
              className="w-full rounded-lg border border-slate-700 bg-white px-3 py-2 text-sm font-medium outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-800 bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700"
          >
            {t.publishTemplate}
          </button>
          {tplSaved && <span className="text-xs font-bold text-sky-800">{t.templateSaved}</span>}
        </form>
      )}
    </div>
  );
}
