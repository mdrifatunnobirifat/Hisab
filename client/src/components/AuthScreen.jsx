import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet,
  Languages,
  LogIn,
  UserPlus,
  Lock,
  LayoutTemplate,
  Users,
  ArrowRight,
} from 'lucide-react';
import { api } from '../api.js';

export default function AuthScreen({
  lang,
  setLang,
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

  const [publicData, setPublicData] = useState({ rooms: [], templates: [] });

  useEffect(() => {
    api
      .getPublicHome()
      .then((d) => setPublicData({ rooms: d.rooms || [], templates: d.templates || [] }))
      .catch(() => {});
  }, []);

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

  const mealLabel = (m) =>
    m === 'lunch_only'
      ? t.mealModeLunchOnly
      : m === 'dinner_only'
      ? t.mealModeDinnerOnly
      : t.mealModeLunchDinner;

  return (
    <div className={`min-h-screen bg-gradient-to-b from-sky-50 via-white to-orange-50/40 text-slate-900 ${lang === 'bn' ? 'font-bn' : ''}`}>
      {/* Header */}
      <header className="border-b-2 border-slate-900 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-slate-900 bg-sky-500 text-white">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">{t.appName}</h1>
              <p className="text-xs font-medium text-slate-600">{t.appTagline}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-900 bg-orange-100 px-4 py-2 text-sm font-bold text-slate-900 hover:bg-orange-200"
          >
            <Languages className="h-4 w-4 text-orange-600" />
            <span>{t.switchLang}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Browse Public Pages & Templates */}
        <div className="space-y-6 lg:col-span-7">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t.welcomeTitle}</h2>
            <p className="mt-1.5 text-sm text-slate-700">{t.welcomeSubtitle}</p>
          </div>

          {/* Password-Protected Pages Directory */}
          <section className="overflow-hidden rounded-xl border-2 border-slate-900 bg-white">
            <div className="flex items-center justify-between border-b-2 border-slate-900 bg-sky-100 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Lock className="h-4 w-4 text-sky-700" />
                <span>{t.homeBrowseTitle}</span>
              </div>
              <span className="rounded-md border border-slate-900 bg-white px-2 py-0.5 text-xs font-bold text-slate-900">
                {publicData.rooms.length}
              </span>
            </div>
            <div className="divide-y-2 divide-slate-800">
              {publicData.rooms.length === 0 ? (
                <div className="px-4 py-5 text-sm text-slate-600">
                  {lang === 'bn'
                    ? 'কোনো পাবলিক রুম নেই। নতুন অ্যাকাউন্ট খুলে নিজের রুম তৈরি করুন।'
                    : 'No listed rooms yet. Create an account to create your own room.'}
                </div>
              ) : (
                publicData.rooms.map((rm) => (
                  <div key={rm.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{rm.name}</span>
                        <span className="rounded border border-slate-900 bg-sky-50 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                          {rm.room_code}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span>Admin: {rm.admin_name}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" /> {rm.member_count}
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
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border-2 border-slate-900 bg-sky-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-600"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>{t.openWithPassword}</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Calculation Templates */}
          <section className="overflow-hidden rounded-xl border-2 border-slate-900 bg-white">
            <div className="flex items-center justify-between border-b-2 border-slate-900 bg-orange-100 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <LayoutTemplate className="h-4 w-4 text-orange-600" />
                <span>{t.homeTemplatesTitle}</span>
              </div>
              <span className="rounded-md border border-slate-900 bg-white px-2 py-0.5 text-xs font-bold text-slate-900">
                {publicData.templates.length}
              </span>
            </div>
            <div className="divide-y-2 divide-slate-800">
              {publicData.templates.map((tpl) => (
                <div key={tpl.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="font-bold text-slate-900">
                      {lang === 'bn' && tpl.title_bn ? tpl.title_bn : tpl.title}
                    </div>
                    <p className="text-xs text-slate-600">
                      {lang === 'bn' && tpl.description_bn ? tpl.description_bn : tpl.description}
                    </p>
                    <div className="mt-1 text-xs font-semibold text-slate-500">
                      By {tpl.creator_name} · {mealLabel(tpl.meal_mode)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTemplateBeforeAuth(tpl.id);
                      document.getElementById('hisab-auth-phone')?.focus();
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border-2 border-slate-900 bg-orange-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-orange-500 hover:text-white"
                  >
                    <span>{t.useTemplate}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Clean Login / Create Account */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border-2 border-slate-900 bg-white p-6">
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border-2 border-slate-900 bg-sky-50 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition ${
                  mode === 'login'
                    ? 'border-2 border-slate-900 bg-sky-500 text-white'
                    : 'text-slate-800 hover:bg-sky-100'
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
                className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition ${
                  mode === 'register'
                    ? 'border-2 border-slate-900 bg-orange-500 text-white'
                    : 'text-slate-800 hover:bg-orange-100'
                }`}
              >
                <UserPlus className="h-4 w-4" />
                {t.register}
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border-2 border-rose-700 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-slate-900">{t.fullName}</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: শরিফ' : 'e.g. Sharif'}
                    className="w-full rounded-xl border-2 border-slate-900 bg-white px-3.5 py-2.5 text-base font-medium outline-none focus:bg-sky-50/40"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-900">{t.phone}</label>
                <input
                  id="hisab-auth-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full rounded-xl border-2 border-slate-900 bg-white px-3.5 py-2.5 text-base font-medium outline-none focus:bg-sky-50/40"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-900">{t.password}</label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl border-2 border-slate-900 bg-white px-3.5 py-2.5 text-base font-medium outline-none focus:bg-sky-50/40"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className={`w-full rounded-xl border-2 border-slate-900 px-4 py-3 text-base font-bold text-white disabled:opacity-60 ${
                  mode === 'login' ? 'bg-sky-600 hover:bg-sky-700' : 'bg-orange-500 hover:bg-orange-600'
                }`}
              >
                {loading ? '...' : mode === 'login' ? t.login : t.register}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
