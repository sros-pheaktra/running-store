import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Droplets,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Footer } from '../components/Footer';

const STATS = [
  { valueKey: 'about.stat1.value', labelKey: 'about.stat1.label', bodyKey: 'about.stat1.body' },
  { valueKey: 'about.stat2.value', labelKey: 'about.stat2.label', bodyKey: 'about.stat2.body' },
  { valueKey: 'about.stat3.value', labelKey: 'about.stat3.label', bodyKey: 'about.stat3.body' },
] as const;

const VALUES = [
  {
    icon: Droplets,
    titleKey: 'about.value1.title',
    bodyKey: 'about.value1.body',
    iconBox: 'bg-brand-black text-brand-volt',
  },
  {
    icon: ShieldCheck,
    titleKey: 'about.value2.title',
    bodyKey: 'about.value2.body',
    iconBox: 'bg-brand-orange text-white',
  },
  {
    icon: Users,
    titleKey: 'about.value3.title',
    bodyKey: 'about.value3.body',
    iconBox: 'bg-brand-volt text-brand-black',
  },
] as const;

const PROMISES = [
  'about.promise.1',
  'about.promise.2',
  'about.promise.3',
  'about.promise.4',
] as const;

export const About: React.FC = () => {
  const { t } = useLanguage();

  return (
    <>
      <div className="bg-stone-50">
        {/* Hero */}
        <section className="relative overflow-hidden bg-brand-black text-white">
          <div className="mx-auto grid w-full max-w-[1600px] items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-14 lg:px-10 lg:py-20 xl:px-16">
            <div>
              <span className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-brand-volt">
                {t('about.eyebrow')}
              </span>
              <h1 className="mt-5 max-w-2xl text-3xl font-black leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                {t('about.title')}
              </h1>
              <p className="mt-5 max-w-xl text-sm leading-relaxed text-stone-300 sm:text-base">
                {t('about.subtitle')}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to="/catalog"
                  className="inline-flex items-center gap-2 rounded-full bg-brand-volt px-5 py-3 text-xs font-extrabold text-brand-black transition hover:bg-white sm:text-sm"
                >
                  {t('about.shopCta')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-xs font-extrabold text-white transition hover:border-brand-volt hover:text-brand-volt sm:text-sm"
                >
                  {t('about.contactCta')}
                </Link>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/5">
              <img
                src="/home/run-community.jpeg"
                alt={t('about.heroImageAlt')}
                className="h-64 w-full object-cover sm:h-80 lg:h-[420px]"
              />
              <div className="absolute bottom-4 left-4 right-4 rounded-2xl bg-white/95 p-4 text-brand-black shadow-xl backdrop-blur-sm sm:bottom-6 sm:left-6 sm:right-auto sm:max-w-xs">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-brand-orange">
                  {t('about.badgeTitle')}
                </p>
                <p className="mt-1 text-sm font-bold leading-snug">
                  {t('about.badgeBody')}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Story + stats */}
        <section className="bg-white">
          <div className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
              {t('about.storyEyebrow')}
            </p>
            <h2 className="mt-3 text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
              {t('about.storyTitle')}
            </h2>
            <div className="mt-5 space-y-4 text-sm leading-relaxed text-stone-600 sm:text-base">
              <p>{t('about.storyBody1')}</p>
              <p>{t('about.storyBody2')}</p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
              {STATS.map((stat) => (
                <div
                  key={stat.valueKey}
                  className="rounded-2xl border border-stone-200 bg-stone-50 p-5"
                >
                  <p className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
                    {t(stat.valueKey)}
                  </p>
                  <p className="mt-1 text-sm font-extrabold text-brand-black">
                    {t(stat.labelKey)}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-stone-600">
                    {t(stat.bodyKey)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Values */}
        <section className="bg-stone-50">
          <div className="mx-auto w-full max-w-[1400px] px-4 py-14 sm:px-6 sm:py-20 lg:px-10 xl:px-16">
            <div className="max-w-2xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
                {t('about.valuesEyebrow')}
              </p>
              <h2 className="mt-3 text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
                {t('about.valuesTitle')}
              </h2>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
              {VALUES.map(({ icon: Icon, titleKey, bodyKey, iconBox }) => (
                <article
                  key={titleKey}
                  className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm"
                >
                  <span
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl ${iconBox}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-black tracking-tight text-brand-black sm:text-lg">
                    {t(titleKey)}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-stone-600">
                    {t(bodyKey)}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Promise */}
        <section className="bg-white">
          <div className="mx-auto grid w-full max-w-[1400px] items-center gap-8 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-2 lg:gap-12 lg:px-10 xl:px-16">
            <div className="overflow-hidden rounded-3xl bg-stone-100">
              <img
                src="/home/run-mood.webp"
                alt={t('about.promiseImageAlt')}
                loading="lazy"
                className="h-64 w-full object-cover sm:h-80 lg:h-[420px]"
              />
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
                {t('about.promiseEyebrow')}
              </p>
              <h2 className="mt-3 text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
                {t('about.promiseTitle')}
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-stone-600 sm:text-base">
                {t('about.promiseBody')}
              </p>
              <ul className="mt-6 space-y-3">
                {PROMISES.map((key) => (
                  <li key={key} className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-black text-brand-volt">
                      <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold leading-relaxed text-stone-700">
                      {t(key)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="bg-brand-black text-white">
          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 py-12 sm:px-6 sm:py-14 lg:flex-row lg:items-center lg:justify-between lg:px-10 xl:px-16">
            <div className="max-w-2xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-volt">
                {t('about.ctaEyebrow')}
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
                {t('about.ctaTitle')}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-stone-300 sm:text-base">
                {t('about.ctaBody')}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link
                to="/catalog"
                className="inline-flex items-center gap-2 rounded-full bg-brand-volt px-5 py-3 text-xs font-extrabold text-brand-black transition hover:bg-white sm:text-sm"
              >
                {t('about.shopCta')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-xs font-extrabold text-white transition hover:border-brand-volt hover:text-brand-volt sm:text-sm"
              >
                {t('about.contactCta')}
              </Link>
            </div>
          </div>
        </section>
      </div>

      <Footer />
    </>
  );
};
