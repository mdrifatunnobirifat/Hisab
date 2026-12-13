import React, { useState, useEffect } from 'react';
import { PlusCircle, DoorOpen, Shield, Clock, Users, ArrowRight, KeyRound, Home, LayoutTemplate } from 'lucide-react';
import { api } from '../api.js';

export default function RoomLobby({
  roomsData,
  selectedRoomId,
  onSelectRoom,
  onRefreshRooms,
  initialSection,
  initialTemplateId,
  initialJoinName,
  t,
  lang,
}) {
  const { myRooms = [], discoverRooms = [] } = roomsData || {};
  const [section, setSection] = useState(
    initialSection || (initialTemplateId ? 'create' : initialJoinName ? 'join' : myRooms.length > 0 ? 'my' : 'create')
  );
  const [templates, setTemplates] = useState([]);

  const [roomName, setRoomName] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [mealMode, setMealMode] = useState('lunch_dinner');
  const [templateId, setTemplateId] = useState(initialTemplateId ? String(initialTemplateId) : '');

  const [joinIdentifier, setJoinIdentifier] = useState(initialJoinName || '');
  const [joinPassword, setJoinPassword] = useState('');
  const [joinNote, setJoinNote] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .getPublicHome()
      .then((d) => setTemplates(d.templates || []))
      .catch(() => { });
  }, []);

  useEffect(() => {
    if (initialTemplateId) {
      setTemplateId(String(initialTemplateId));
      setSection('create');
    }
  }, [initialTemplateId]);

  useEffect(() => {
    if (initialJoinName) {
      setJoinIdentifier(initialJoinName);
      setSection('join');
    }
  }, [initialJoinName]);

  function handlePickTemplate(tid) {
    setTemplateId(tid);
    const tpl = templates.find((item) => String(item.id) === String(tid));
    if (tpl) {
      setMealMode(tpl.meal_mode);
    }
  }

  async function handleCreateRoom(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      const res = await api.createRoom({
        name: roomName,
        roomPassword,
        mealMode,
        templateId: templateId ? Number(templateId) : null,
      });
      setRoomName('');
      setRoomPassword('');
      await onRefreshRooms(res.room.id);
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinSubmit(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      await api.joinRoom({
        roomIdentifier: joinIdentifier,
        roomPassword: joinPassword,
        note: joinNote,
      });
      setJoinIdentifier('');
      setJoinPassword('');
      setJoinNote('');
      setMsg(t.pendingApprovalBanner);
      setSection('my');
      await onRefreshRooms();
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5">
        <button
          type="button"
          onClick={() => {
            setSection('my');
            setErr('');
          }}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold transition ${section === 'my'
            ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-slate-200'
            : 'text-slate-600 hover:text-slate-900'
            }`}
        >
          <Home className="h-4 w-4" />
          <span>{t.myRooms}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSection('create');
            setErr('');
          }}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold transition ${section === 'create'
            ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-slate-200'
            : 'text-slate-600 hover:text-slate-900'
            }`}
        >
          <PlusCircle className="h-4 w-4" />
          <span>{t.createRoom}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSection('join');
            setErr('');
          }}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold transition ${section === 'join'
            ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-slate-200'
            : 'text-slate-600 hover:text-slate-900'
            }`}
        >
          <DoorOpen className="h-4 w-4" />
          <span>{t.joinRoom}</span>
        </button>
      </div>

      {err && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {err}
        </div>
      )}
      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {msg}
        </div>
      )}

      {/* My Rooms */}
      {section === 'my' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-4 text-lg font-bold text-slate-900">{t.myRooms}</h3>
          {myRooms.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              {lang === 'bn'
                ? 'কোনো রুম নেই। উপরে "রুম তৈরি" অথবা "জয়েন রুম" বাটনে ক্লিক করুন।'
                : 'No rooms yet. Click "Create Room" or "Join Room" above.'}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {myRooms.map((r) => {
                const isSelected = r.id === selectedRoomId;
                const isApproved = r.my_status === 'approved';
                return (
                  <div
                    key={r.id}
                    className={`flex flex-col justify-between rounded-2xl border p-5 transition ${isSelected
                      ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-100'
                      : 'border-slate-200 bg-white'
                      }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-lg font-bold text-slate-900">{r.name}</h4>
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-700">
                          {r.room_code}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {r.my_role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                            <Shield className="h-3.5 w-3.5" />
                            {t.roleAdmin}
                          </span>
                        ) : r.my_status === 'approved' ? (
                          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                            {t.roleMember}
                          </span>
                        ) : r.my_status === 'pending' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                            <Clock className="h-3.5 w-3.5" />
                            {t.rolePending}
                          </span>
                        ) : (
                          <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700">
                            {t.rejectedBanner}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 text-sm text-slate-600">
                          <Users className="h-4 w-4" /> {r.member_count}
                        </span>

                        {r.my_role === 'admin' && r.pending_count > 0 && (
                          <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-white">
                            {r.pending_count} {lang === 'bn' ? 'রিকোয়েস্ট' : 'pending'}
                          </span>
                        )}
                      </div>
                    </div>

                    {isApproved ? (
                      <button
                        type="button"
                        onClick={() => onSelectRoom(r.id)}
                        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
                      >
                        <span>{lang === 'bn' ? 'শীট খুলুন' : 'Open Sheet'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <div className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800">
                        {r.my_status === 'pending' ? t.pendingApprovalBanner : t.rejectedBanner}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create Room */}
      {section === 'create' && (
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="mb-5 flex items-center gap-2 text-lg font-bold text-slate-900">
            <PlusCircle className="h-5 w-5 text-emerald-600" />
            {t.createRoom}
          </h3>
          <form onSubmit={handleCreateRoom} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-800">{t.roomName}</label>
              <input
                type="text"
                required
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder={lang === 'bn' ? 'যেমন: শরিফ ফ্ল্যাট ৪বি' : 'e.g. Sharif Flat 4B'}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <KeyRound className="h-4 w-4 text-emerald-600" />
                {t.roomPassword}
              </label>
              <input
                type="password"
                required
                minLength={3}
                value={roomPassword}
                onChange={(e) => setRoomPassword(e.target.value)}
                placeholder={t.enterRoomPassword}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-800">{t.mealModeLabel}</label>
              <select
                value={mealMode}
                onChange={(e) => setMealMode(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold outline-none focus:border-emerald-500"
              >
                <option value="lunch_dinner">{t.mealModeLunchDinner}</option>
                <option value="lunch_only">{t.mealModeLunchOnly}</option>
                <option value="dinner_only">{t.mealModeDinnerOnly}</option>
              </select>
            </div>

            {templates.length > 0 && (
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                  <LayoutTemplate className="h-4 w-4 text-emerald-600" />
                  {t.homeTemplatesTitle}
                </label>
                <select
                  value={templateId}
                  onChange={(e) => handlePickTemplate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-emerald-500"
                >
                  <option value="">
                    {lang === 'bn' ? 'ডিফল্ট (নিজের মতো তৈরি)' : 'Blank / Custom'}
                  </option>
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {lang === 'bn' && tpl.title_bn ? tpl.title_bn : tpl.title} ({tpl.creator_name})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-600 px-5 py-3 text-base font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {t.createRoom}
            </button>
          </form>
        </div>
      )}

      {/* Join Room */}
      {section === 'join' && (
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="mb-5 flex items-center gap-2 text-lg font-bold text-slate-900">
            <DoorOpen className="h-5 w-5 text-emerald-600" />
            {t.joinRoom}
          </h3>
          <form onSubmit={handleJoinSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-800">{t.roomNameOrCode}</label>
              <input
                type="text"
                required
                value={joinIdentifier}
                onChange={(e) => setJoinIdentifier(e.target.value)}
                placeholder={t.enterRoomCode}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-800">{t.roomPassword}</label>
              <input
                type="password"
                required
                value={joinPassword}
                onChange={(e) => setJoinPassword(e.target.value)}
                placeholder={t.joinRoomPassword}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-800">{t.joinNote}</label>
              <input
                type="text"
                value={joinNote}
                onChange={(e) => setJoinNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-600 px-5 py-3 text-base font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {t.sendJoinRequest}
            </button>
          </form>

          {discoverRooms.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-4">
              <div className="mb-2 text-xs font-bold uppercase text-slate-500">
                {t.homeBrowseTitle}
              </div>
              <div className="space-y-2">
                {discoverRooms.map((dr) => (
                  <button
                    key={dr.id}
                    type="button"
                    onClick={() => setJoinIdentifier(dr.name)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left hover:border-emerald-400"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">{dr.name}</div>
                      <div className="text-xs text-slate-500">
                        {dr.room_code} · Admin: {dr.admin_name}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-emerald-700">{t.openWithPassword}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
