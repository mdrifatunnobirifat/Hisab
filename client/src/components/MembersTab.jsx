import React, { useState, useEffect } from 'react';
import { Users, UserCheck, UserX, Copy, Check, Shield, Trash2, Save } from 'lucide-react';
import { api } from '../api.js';

export default function MembersTab({ summary, t, onRefresh }) {
  const { room, members, pendingRequests } = summary;
  const [copied, setCopied] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [mealMode, setMealMode] = useState(room.meal_mode || 'lunch_dinner');
  const [whatsappUrl, setWhatsappUrl] = useState(room.whatsapp_group_url || '');
  const [settingsSaved, setSettingsSaved] = useState(false);

  useEffect(() => {
    setMealMode(room.meal_mode || 'lunch_dinner');
    setWhatsappUrl(room.whatsapp_group_url || '');
  }, [room.id, room.meal_mode, room.whatsapp_group_url]);

  function copyCode() {
    navigator.clipboard?.writeText(room.room_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleDecide(memberId, decision) {
    setBusyId(memberId);
    try {
      await api.decideRequest(room.id, memberId, decision);
      await onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(memberId) {
    if (!window.confirm(t.confirmRemoveMember)) return;
    setBusyId(memberId);
    try {
      await api.removeMember(room.id, memberId);
      await onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    try {
      await api.updateRoomSettings(room.id, {
        meal_mode: mealMode,
        whatsapp_group_url: whatsappUrl,
      });
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2000);
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-5">
      {/* Room Code Share Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-slate-900 bg-sky-100 p-4">
        <div>
          <div className="text-xs font-bold uppercase text-slate-700">{t.roomCode}</div>
          <div className="text-base font-bold text-slate-900">{room.name}</div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-lg border-2 border-slate-900 bg-white px-3 py-1.5 font-mono text-sm font-bold text-slate-900">
            {room.room_code}
          </span>
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-slate-900 bg-orange-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-orange-600"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? t.copied : t.copyCode}
          </button>
        </div>
      </div>

      {/* Admin Room Settings */}
      {room.is_admin && (
        <form
          onSubmit={handleSaveSettings}
          className="grid gap-3 rounded-xl border-2 border-slate-900 bg-white p-4 sm:grid-cols-12 sm:items-end"
        >
          <div className="sm:col-span-4">
            <label className="mb-1 block text-xs font-bold text-slate-900">{t.mealModeLabel}</label>
            <select
              value={mealMode}
              onChange={(e) => setMealMode(e.target.value)}
              className="w-full rounded-lg border-2 border-slate-900 bg-sky-50 px-3 py-2 text-sm font-bold"
            >
              <option value="lunch_dinner">{t.mealModeLunchDinner}</option>
              <option value="lunch_only">{t.mealModeLunchOnly}</option>
              <option value="dinner_only">{t.mealModeDinnerOnly}</option>
            </select>
          </div>

          <div className="sm:col-span-6">
            <label className="mb-1 block text-xs font-bold text-slate-900">
              {t.whatsappGroupUrlLabel}
            </label>
            <input
              type="url"
              value={whatsappUrl}
              onChange={(e) => setWhatsappUrl(e.target.value)}
              placeholder="https://chat.whatsapp.com/..."
              className="w-full rounded-lg border-2 border-slate-900 bg-white px-3 py-2 text-sm font-medium"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border-2 border-slate-900 bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700"
            >
              <Save className="h-3.5 w-3.5" />
              {settingsSaved ? t.savedSuccess : t.saveRoomSettings}
            </button>
          </div>
        </form>
      )}

      {/* Pending Requests */}
      {room.is_admin && (
        <div className="overflow-hidden rounded-xl border-2 border-slate-900 bg-white">
          <div className="flex items-center justify-between border-b-2 border-slate-900 bg-orange-100 px-4 py-2.5">
            <h3 className="text-sm font-bold text-slate-900">{t.pendingRequestsTitle}</h3>
            <span className="rounded-full border border-slate-900 bg-white px-2.5 py-0.5 text-xs font-bold text-slate-900">
              {pendingRequests.length}
            </span>
          </div>

          {pendingRequests.length === 0 ? (
            <div className="p-5 text-center text-sm font-medium text-slate-600">{t.noPendingRequests}</div>
          ) : (
            <div className="divide-y-2 divide-slate-800">
              {pendingRequests.map((req) => (
                <div
                  key={req.membership_id}
                  className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="font-bold text-slate-900">{req.name}</div>
                    <div className="text-xs font-semibold text-slate-600">{req.phone}</div>
                    {req.note && <div className="mt-0.5 text-xs text-slate-700">“{req.note}”</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === req.membership_id}
                      onClick={() => handleDecide(req.membership_id, 'approved')}
                      className="inline-flex items-center gap-1 rounded-lg border-2 border-slate-900 bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {t.accept}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.membership_id}
                      onClick={() => handleDecide(req.membership_id, 'rejected')}
                      className="inline-flex items-center gap-1 rounded-lg border-2 border-slate-900 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                    >
                      <UserX className="h-3.5 w-3.5" />
                      {t.reject}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Approved Members */}
      <div className="overflow-hidden rounded-xl border-2 border-slate-900 bg-white">
        <div className="flex items-center justify-between border-b-2 border-slate-900 bg-sky-100 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Users className="h-4 w-4 text-sky-700" />
            <span>{t.approvedMembersTitle}</span>
          </div>
          <span className="text-xs font-bold text-slate-900">{members.length}</span>
        </div>

        <div className="divide-y-2 divide-slate-800">
          {members.map((m) => (
            <div key={m.membership_id} className="flex items-center justify-between px-4 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{m.name}</span>
                  {m.role === 'admin' ? (
                    <span className="inline-flex items-center gap-1 rounded border border-slate-900 bg-sky-200 px-2 py-0.5 text-xs font-bold text-slate-900">
                      <Shield className="h-3 w-3" /> {t.roleAdmin}
                    </span>
                  ) : (
                    <span className="rounded border border-slate-900 bg-orange-100 px-2 py-0.5 text-xs font-bold text-slate-900">
                      {t.roleMember}
                    </span>
                  )}
                </div>
                <div className="text-xs font-semibold text-slate-600">{m.phone}</div>
              </div>

              {room.is_admin && m.role !== 'admin' && (
                <button
                  type="button"
                  disabled={busyId === m.membership_id}
                  onClick={() => handleRemove(m.membership_id)}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-slate-900 bg-white px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.removeMember}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
