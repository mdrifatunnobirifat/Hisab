import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet,
  Languages,
  LogIn,
  UserPlus,
  Type,
  Lock,
  LayoutTemplate,
  Users,
  ChevronDown,
  ArrowRight,
} from 'lucide-react';
import { api } from '../api.js';

const DEMO_USERS = [
  { name: 'Sharif (Admin)', phone: '01700000001', roleEn: 'Admin · 8-Person Flat', roleBn: 'অ্যাডমিন · ৮ জনের ফ্ল্যাট' },
  { name: 'Mehedi', phone: '01700000002', roleEn: 'Roommate', roleBn: 'রুমমেট' },
  { name: 'Jakir', phone: '01700000003', roleEn: 'Roommate', roleBn: 'রুমমেট' },
  { name: 'Sakib', phone: '01700000009', roleEn: 'Pending Request', roleBn: 'পেন্ডিং রিকোয়েস্ট' },
];

export default function AuthScreen({
  lang,
  setLang,
  textSize,
  onCycleTextSize,
  t,
  onAuthenticated,
  onSelectTemplateBeforeAuth,
  onSelectRoomBeforeAuth,
}) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  const [publicData, setPublicData] = useState({ rooms: [], templates: [] });

  useEffect(() => {
    api
      .getPublicHome()
      .then((d) => setPublicData({ rooms: d.rooms || [], templates: d.templates || [] }))
      .catch(() => {});
  }, []);

  const sizeBadge = textSize === 'normal' ? 'A' : textSize === 'large' ? 'A+' : 'A++';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data =
        mode === 'login'
          ? await api.login({ phone, password })
          : await api.register({ name, phone, password, preferred_lang: lang });
      onAuthenticated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(demoPhone) {
    setError('');
    setLoading(true);
    try {
      const data = await api.login({ phone: demoPhone, password: '123456' });
      onAuthenticated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const mealLabel = (m) =>
    m === 'lunch_only' ? t.mealModeLunchOnly : m === 'dinner_only' ? t.mealModeDinnerOnly : t.mealModeLunchDinner;

  return (
    <div className={`min-h-screen bg-white text-slate-900 ${lang === 'bn' ? 'font-bn' : ''}`}>
      {/* Minimal Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">{t.appName}</h1>
              <p className="text-xs text-slate-500">{t.appTagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCycleTextSize}
              title={t.textSizeBtn}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Type className="h-4 w-4 text-emerald-600" />
              <span>{sizeBadge}</span>
            </button>

            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50"
            >
              <Languages className="h-4 w-4 text-emerald-600" />
              <span>{t.switchLang}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Browse Public Pages & Templates */}
        <div className="space-y-6 lg:col-span-7">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">{t.welcomeTitle}</h2>
            <p className="mt-1.5 text-sm text-slate-600">{t.welcomeSubtitle}</p>
          </div>

          {/* Password-Protected Pages Directory */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Lock className="h-4 w-4 text-emerald-600" />
                <span>{t.homeBrowseTitle}</span>
              </div>
              <span className="text-xs text-slate-500">{publicData.rooms.length}</span>
            </div>
            <div className="divide-y divide-slate-100">
              {publicData.rooms.map((rm) => (
                <div key={rm.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{rm.name}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                        {rm.room_code}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>Admin: {rm.admin_name}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3" /> {rm.member_count}
                      </span>
                      <span>·</span>
                      <span>{mealLabel(rm.meal_mode)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectRoomBeforeAuth(rm.name);
                      document.getElementById('hisab-auth-phone')?.focus();
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:border-emerald-400 hover:bg-emerald-50"
                  >
                    <Lock className="h-3 w-3" />
                    <span>{t.openWithPassword}</span>
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Calculation Templates */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <LayoutTemplate className="h-4 w-4 text-emerald-600" />
                <span>{t.homeTemplatesTitle}</span>
              </div>
              <span className="text-xs text-slate-500">{publicData.templates.length}</span>
            </div>
            <div className="divide-y divide-slate-100">
              {publicData.templates.map((tpl) => (
                <div key={tpl.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="font-bold text-slate-900">
                      {lang === 'bn' && tpl.title_bn ? tpl.title_bn : tpl.title}
                    </div>
                    <p className="text-xs text-slate-500">
                      {lang === 'bn' && tpl.description_bn ? tpl.description_bn : tpl.description}
                    </p>
                    <div className="mt-1 text-[11px] font-medium text-slate-400">
                      By {tpl.creator_name} · {mealLabel(tpl.meal_mode)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTemplateBeforeAuth(tpl.id);
                      document.getElementById('hisab-auth-phone')?.focus();
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                  >
                    <span>{t.useTemplate}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Minimal Login / Create Account */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-bold transition ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <LogIn className="h-4 w-4" />
                {t.login}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-bold transition ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <UserPlus className="h-4 w-4" />
                {t.register}
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-800">{t.fullName}</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: শরিফ' : 'e.g. Sharif'}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-800">{t.phone}</label>
                <input
                  id="hisab-auth-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01700000001"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-800">{t.password}</label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-base font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {loading ? '...' : mode === 'login' ? t.login : t.register}
              </button>
            </form>
          </div>

          {/* Demo Quick Login */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <button
              type="button"
              onClick={() => setShowDemo((v) => !v)}
              className="flex w-full items-center justify-between text-left text-sm font-semibold text-slate-700"
            >
              <span>{t.demoAccountsTitle}</span>
              <ChevronDown className={`h-4 w-4 transition ${showDemo ? 'rotate-180' : ''}`} />
            </button>

            {showDemo && (
              <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
                <p className="text-xs text-slate-500">{t.demoPassNote}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {DEMO_USERS.map((d) => (
                    <button
                      key={d.phone}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoLogin(d.phone)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left hover:border-emerald-400"
                    >
                      <div className="text-sm font-bold text-slate-900">{d.name}</div>
                      <div className="text-xs text-slate-500">
                        {d.phone} · {lang === 'bn' ? d.roleBn : d.roleEn}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
