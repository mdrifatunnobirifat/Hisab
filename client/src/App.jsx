import React, { useState, useEffect, useCallback } from 'react';
import {
  FileSpreadsheet,
  Languages,
  LogOut,
  Calculator,
  ShoppingBag,
  Utensils,
  Users,
  ChevronDown,
  DoorOpen,
  Type,
} from 'lucide-react';
import { api, getToken, setToken } from './api.js';
import { translations } from './i18n.js';
import AuthScreen from './components/AuthScreen.jsx';
import RoomLobby from './components/RoomLobby.jsx';
import OverviewTab from './components/OverviewTab.jsx';
import BazarTab from './components/BazarTab.jsx';
import MealsTab from './components/MealsTab.jsx';
import MembersTab from './components/MembersTab.jsx';

function getCurrentMonthStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [lang, setLang] = useState(() => localStorage.getItem('hisab_lang') || 'en');
  const [textSize, setTextSize] = useState(() => localStorage.getItem('hisab_text_size') || 'large');

  const [roomsData, setRoomsData] = useState({ myRooms: [], discoverRooms: [] });
  const [selectedRoomId, setSelectedRoomId] = useState(null);
  const [showLobby, setShowLobby] = useState(false);
  const [pendingTemplateId, setPendingTemplateId] = useState(null);
  const [pendingJoinName, setPendingJoinName] = useState('');

  const [month, setMonth] = useState(getCurrentMonthStr);
  const [activeTab, setActiveTab] = useState('meals');
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const t = translations[lang] || translations.en;

  useEffect(() => {
    document.documentElement.dataset.textSize = textSize;
    localStorage.setItem('hisab_text_size', textSize);
  }, [textSize]);

  const cycleTextSize = () => {
    setTextSize((prev) => (prev === 'normal' ? 'large' : prev === 'large' ? 'xlarge' : 'normal'));
  };

  const sizeBadge = textSize === 'normal' ? 'A' : textSize === 'large' ? 'A+' : 'A++';

  const handleSetLang = async (nextLang) => {
    setLang(nextLang);
    localStorage.setItem('hisab_lang', nextLang);
    if (user) {
      api.setLang(nextLang).catch(() => { });
    }
  };

  const loadRooms = useCallback(async (preferRoomId = null, keepLobby = false) => {
    const data = await api.getRooms();
    setRoomsData(data);

    const approved = data.myRooms.filter((r) => r.my_status === 'approved');
    if (preferRoomId && approved.some((r) => r.id === preferRoomId)) {
      setSelectedRoomId(preferRoomId);
      setShowLobby(false);
      return;
    }

    setSelectedRoomId((prev) => {
      if (prev && approved.some((r) => r.id === prev)) return prev;
      return approved.length > 0 ? approved[0].id : null;
    });
    if (keepLobby) setShowLobby(true);
  }, []);

  const loadSummary = useCallback(async () => {
    if (!selectedRoomId) {
      setSummary(null);
      return;
    }
    setSummaryLoading(true);
    try {
      const data = await api.getRoomSummary(selectedRoomId, month);
      setSummary(data);
    } catch {
      setSummary(null);
    } finally {
      setSummaryLoading(false);
    }
  }, [selectedRoomId, month]);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setAuthLoading(false);
      return;
    }
    api
      .me()
      .then((res) => {
        setUser(res.user);
        if (res.user.preferred_lang) {
          setLang(res.user.preferred_lang);
          localStorage.setItem('hisab_lang', res.user.preferred_lang);
        }
        return loadRooms();
      })
      .catch(() => {
        setToken('');
      })
      .finally(() => setAuthLoading(false));
  }, [loadRooms]);

  useEffect(() => {
    if (user && selectedRoomId && !showLobby) {
      loadSummary();
    }
  }, [user, selectedRoomId, month, showLobby, loadSummary]);

  async function handleAuthenticated({ token, user: loggedUser }) {
    setToken(token);
    setUser(loggedUser);
    if (loggedUser.preferred_lang) {
      setLang(loggedUser.preferred_lang);
      localStorage.setItem('hisab_lang', loggedUser.preferred_lang);
    }
    const openLobby = Boolean(pendingTemplateId || pendingJoinName);
    await loadRooms(null, openLobby);
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setToken('');
    setUser(null);
    setSummary(null);
    setSelectedRoomId(null);
    setShowLobby(false);
    setPendingTemplateId(null);
    setPendingJoinName('');
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-base text-slate-500">
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        lang={lang}
        setLang={handleSetLang}
        textSize={textSize}
        onCycleTextSize={cycleTextSize}
        t={t}
        onAuthenticated={handleAuthenticated}
        onSelectTemplateBeforeAuth={(tplId) => {
          setPendingTemplateId(tplId);
          setPendingJoinName('');
        }}
        onSelectRoomBeforeAuth={(roomName) => {
          setPendingJoinName(roomName);
          setPendingTemplateId(null);
        }}
      />
    );
  }

  const approvedRooms = roomsData.myRooms.filter((r) => r.my_status === 'approved');
  const pendingCount = summary?.pendingRequests?.length || 0;

  const tabs = [
    { id: 'meals', label: t.tabMeals, icon: Utensils },
    { id: 'bazar', label: t.tabBazar, icon: ShoppingBag },
    { id: 'summary', label: t.tabSummary, icon: Calculator },
    { id: 'members', label: t.tabMembers, icon: Users, badge: pendingCount },
  ];

  return (
    <div className={`min-h-screen bg-white text-slate-900 ${lang === 'bn' ? 'font-bn' : ''}`}>
      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowLobby(false)}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white"
            >
              <FileSpreadsheet className="h-5 w-5" />
            </button>
            <div>
              <span className="text-lg font-bold text-slate-900">{t.appName}</span>
              <span className="ml-2 text-xs font-medium text-slate-500">{user.name}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {approvedRooms.length > 0 && (
              <div className="relative">
                <select
                  value={selectedRoomId || ''}
                  onChange={(e) => {
                    setSelectedRoomId(Number(e.target.value));
                    setShowLobby(false);
                  }}
                  className="appearance-none rounded-lg border border-slate-300 bg-white py-1.5 pl-3 pr-8 text-sm font-bold text-slate-800 outline-none focus:border-emerald-600"
                >
                  {approvedRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setPendingTemplateId(null);
                setPendingJoinName('');
                setShowLobby((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold ${showLobby || !selectedRoomId
                ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
            >
              <DoorOpen className="h-4 w-4 text-emerald-600" />
              <span>{t.myRooms}</span>
            </button>

            <button
              type="button"
              onClick={cycleTextSize}
              title={t.textSizeBtn}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              <Type className="h-4 w-4 text-emerald-600" />
              <span>{sizeBadge}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSetLang(lang === 'en' ? 'bn' : 'en')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-emerald-50"
            >
              <Languages className="h-4 w-4 text-emerald-600" />
              <span>{t.switchLang}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title={t.logout}
              className="inline-flex items-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
        {showLobby || !selectedRoomId ? (
          <RoomLobby
            roomsData={roomsData}
            selectedRoomId={selectedRoomId}
            onSelectRoom={(id) => {
              setSelectedRoomId(id);
              setShowLobby(false);
            }}
            onRefreshRooms={loadRooms}
            initialTemplateId={pendingTemplateId}
            initialJoinName={pendingJoinName}
            t={t}
            lang={lang}
          />
        ) : (
          <div className="space-y-4">
            {/* Compact Room & Month Bar + Sheet Tabs */}
            {summary && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">{summary.room.name}</h2>
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                    {summary.room.room_code}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    ({summary.members.length} {lang === 'bn' ? 'জন' : 'members'})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-600">{t.selectMonth}:</label>
                  <input
                    type="month"
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-bold text-slate-900"
                  />
                </div>
              </div>
            )}

            {/* Excel Sheet Tabs */}
            <div className="flex gap-1.5 overflow-x-auto border-b border-slate-200 pb-2">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${active
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{tab.label}</span>
                    {tab.badge > 0 && (
                      <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-xs font-bold text-slate-900">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {summaryLoading && !summary ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Loading...
              </div>
            ) : summary ? (
              <>
                {activeTab === 'meals' && (
                  <MealsTab
                    summary={summary}
                    month={month}
                    currentUser={user}
                    t={t}
                    onRefresh={loadSummary}
                  />
                )}
                {activeTab === 'bazar' && (
                  <BazarTab
                    summary={summary}
                    month={month}
                    currentUser={user}
                    t={t}
                    lang={lang}
                    onRefresh={loadSummary}
                  />
                )}
                {activeTab === 'summary' && (
                  <OverviewTab
                    summary={summary}
                    month={month}
                    t={t}
                    lang={lang}
                    currentUser={user}
                    onRefresh={loadSummary}
                  />
                )}
                {activeTab === 'members' && (
                  <MembersTab summary={summary} t={t} onRefresh={loadSummary} />
                )}
              </>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
