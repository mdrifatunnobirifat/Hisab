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

  const handleSetLang = async (nextLang) => {
    setLang(nextLang);
    localStorage.setItem('hisab_lang', nextLang);
    if (user) {
      api.setLang(nextLang).catch(() => {});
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
      <div className="flex min-h-screen items-center justify-center bg-sky-50 text-base font-bold text-slate-800">
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        lang={lang}
        setLang={handleSetLang}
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
    <div className={`min-h-screen bg-gradient-to-b from-sky-50/60 via-white to-orange-50/40 text-slate-900 ${lang === 'bn' ? 'font-bn' : ''}`}>
      {/* Single Clean Header */}
      <header className="sticky top-0 z-30 border-b-2 border-slate-900 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowLobby(false)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-900 bg-sky-500 text-white"
            >
              <FileSpreadsheet className="h-5 w-5" />
            </button>
            <div>
              <span className="text-lg font-bold text-slate-900">{t.appName}</span>
              <span className="ml-2 text-xs font-semibold text-slate-600">{user.name}</span>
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
                  className="appearance-none rounded-xl border-2 border-slate-900 bg-sky-50 py-1.5 pl-3 pr-8 text-sm font-bold text-slate-900 outline-none focus:bg-sky-100"
                >
                  {approvedRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-900" />
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setPendingTemplateId(null);
                setPendingJoinName('');
                setShowLobby((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-900 px-3 py-1.5 text-sm font-bold ${
                showLobby || !selectedRoomId
                  ? 'bg-orange-500 text-white'
                  : 'bg-orange-100 text-slate-900 hover:bg-orange-200'
              }`}
            >
              <DoorOpen className="h-4 w-4" />
              <span>{t.myRooms}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSetLang(lang === 'en' ? 'bn' : 'en')}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-900 bg-sky-100 px-3 py-1.5 text-sm font-bold text-slate-900 hover:bg-sky-200"
            >
              <Languages className="h-4 w-4 text-sky-700" />
              <span>{t.switchLang}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title={t.logout}
              className="inline-flex items-center rounded-xl border-2 border-slate-900 bg-white p-2 text-slate-900 hover:bg-rose-100 hover:text-rose-800"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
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
            {/* Single Combined Tabs + Month Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-900 pb-3">
              <div className="flex gap-2 overflow-x-auto">
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex shrink-0 items-center gap-2 rounded-xl border-2 border-slate-900 px-4 py-2 text-sm font-bold transition ${
                        active
                          ? 'bg-sky-600 text-white'
                          : 'bg-white text-slate-900 hover:bg-orange-100'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{tab.label}</span>
                      {tab.badge > 0 && (
                        <span className="rounded-full border border-slate-900 bg-orange-400 px-1.5 py-0.5 text-xs font-bold text-slate-950">
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-xl border-2 border-slate-900 bg-orange-50 px-3 py-1.5 text-sm font-bold text-slate-900 outline-none focus:bg-orange-100"
              />
            </div>

            {summaryLoading && !summary ? (
              <div className="rounded-xl border-2 border-slate-900 bg-white p-8 text-center text-base font-semibold text-slate-700">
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
