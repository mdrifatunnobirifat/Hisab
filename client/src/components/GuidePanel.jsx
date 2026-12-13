import React from 'react';
import { BookOpen, X } from 'lucide-react';

export default function GuidePanel({ t, onClose }) {
  const steps = [
    { title: t.guideStep1Title, body: t.guideStep1Body },
    { title: t.guideStep2Title, body: t.guideStep2Body },
    { title: t.guideStep3Title, body: t.guideStep3Body },
    { title: t.guideStep4Title, body: t.guideStep4Body },
  ];

  return (
    <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-emerald-900">
          <BookOpen className="h-5 w-5 text-emerald-600" />
          <h3 className="text-base font-bold">{t.howToUse}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <X className="h-3.5 w-3.5" />
          {t.hideGuide}
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, idx) => (
          <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3.5">
            <h4 className="mb-1 text-sm font-semibold text-slate-900">{s.title}</h4>
            <p className="text-xs leading-relaxed text-slate-600">{s.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
