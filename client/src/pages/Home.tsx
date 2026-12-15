import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Wind, Shield, Truck, Ruler } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { SizeGuideModal } from '../components/SizeGuideModal';
import { Department } from '../types';
import { getCategoryLabel } from '../lib/catalog';

const CATEGORIES = [
  { name: 'Running Apparel', dept: 'APPAREL' as Department },
  { name: 'Running Shorts', dept: 'APPAREL' as Department },
  { name: 'Accessories & Belts', dept: 'ACCESSORIES' as Department },
  { name: 'Hydration & Packs', dept: 'ACCESSORIES' as Department },
];

export const Home: React.FC = () => {
  const { t } = useLanguage();
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-brand-black text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-volt/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-brand-orange/10 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-8 lg:py-24">
          <div>
            <span className="inline-flex items-start gap-2 rounded-2xl border border-brand-volt/25 bg-brand-volt/10 px-3.5 py-2 text-xs font-bold leading-relaxed text-brand-volt sm:text-sm">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-volt" />
              {t('brandTagline')}
            </span>

            <h1 className="mt-5 text-4xl font-black leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              {t('hero.headline')}
            </h1>

            <p className="mt-5 max-w-xl text-sm leading-relaxed text-stone-300 sm:text-base">
              {t('hero.body')}
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/catalog"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-volt px-5 py-3 text-sm font-extrabold text-brand-black transition hover:brightness-95"
              >
                {t('hero.ctaPrimary')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-stone-700 bg-brand-slate px-5 py-3 text-sm font-bold text-white transition hover:border-stone-500"
              >
                <Ruler className="h-4 w-4 text-brand-volt" />
                {t('hero.ctaSecondary')}
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-stone-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-volt" />
                ABA PayWay KHQR
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-orange" />
                $1.50 Phnom Penh · $2.00 Provinces
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-2xl border border-stone-800 bg-brand-slate/90 p-5">
              <Wind className="h-6 w-6 text-brand-volt" />
              <h2 className="mt-3 text-sm font-bold">{t('hero.feature1.title')}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-400">
                {t('hero.feature1.body')}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-800 bg-brand-slate/90 p-5">
              <Shield className="h-6 w-6 text-brand-orange" />
              <h2 className="mt-3 text-sm font-bold">{t('hero.feature2.title')}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-400">
                {t('hero.feature2.body')}
              </p>
            </div>
            <div className="col-span-2 rounded-2xl border border-stone-800 bg-gradient-to-br from-brand-slate to-stone-900 p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-volt/15">
                  <Truck className="h-5 w-5 text-brand-volt" />
                </span>
                <div>
                  <h2 className="text-sm font-bold">{t('hero.feature3.title')}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-stone-400">
                    {t('hero.feature3.body')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Categories Strip */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
              {t('home.shopByCategory')}
            </h2>
            <p className="mt-1 text-sm text-stone-500">{t('home.categorySubtitle')}</p>
          </div>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1 text-sm font-bold text-brand-orange hover:underline"
          >
            {t('home.viewAll')}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORIES.map((cat, index) => (
            <Link
              key={cat.name}
              to={`/catalog?category=${encodeURIComponent(cat.name)}`}
              className="group relative overflow-hidden rounded-2xl border border-stone-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-brand-black hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                  {t(`department.${cat.dept}`)}
                </span>
                <span className="text-xs font-black text-stone-300">
                  {String(index + 1).padStart(2, '0')}
                </span>
              </div>
              <div className="mt-8 text-lg font-black leading-snug text-brand-black transition group-hover:text-brand-orange">
                {getCategoryLabel(cat.name, t)}
              </div>
              <div className="mt-4 flex items-center gap-1.5 text-xs font-bold text-stone-500 group-hover:text-brand-black">
                {t('home.viewAll')}
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </div>
              <span className="absolute inset-x-0 bottom-0 h-1 origin-left scale-x-0 bg-brand-volt transition group-hover:scale-x-100" />
            </Link>
          ))}
        </div>
      </section>

      <SizeGuideModal
        isOpen={sizeGuideOpen}
        onClose={() => setSizeGuideOpen(false)}
        department="APPAREL"
        productName={t('sizeGuide.generalProduct')}
        sizeGuideJson={{}}
      />
    </div>
  );
};
