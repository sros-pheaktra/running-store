import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Clock,
  MapPin,
  Package,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Footer } from '../components/Footer';

const STEPS = [
  {
    number: '01',
    icon: Search,
    titleKey: 'howToOrder.step1.title',
    bodyKey: 'howToOrder.step1.body',
  },
  {
    number: '02',
    icon: ShoppingBag,
    titleKey: 'howToOrder.step2.title',
    bodyKey: 'howToOrder.step2.body',
  },
  {
    number: '03',
    icon: MapPin,
    titleKey: 'howToOrder.step3.title',
    bodyKey: 'howToOrder.step3.body',
  },
  {
    number: '04',
    icon: QrCode,
    titleKey: 'howToOrder.step4.title',
    bodyKey: 'howToOrder.step4.body',
  },
  {
    number: '05',
    icon: Upload,
    titleKey: 'howToOrder.step5.title',
    bodyKey: 'howToOrder.step5.body',
  },
  {
    number: '06',
    icon: Package,
    titleKey: 'howToOrder.step6.title',
    bodyKey: 'howToOrder.step6.body',
  },
] as const;

const INFO_CARDS = [
  {
    icon: Package,
    titleKey: 'howToOrder.info.shippingTitle',
    bodyKey: 'howToOrder.info.shippingBody',
    iconBox: 'bg-brand-black text-brand-volt',
  },
  {
    icon: ShieldCheck,
    titleKey: 'howToOrder.info.paymentTitle',
    bodyKey: 'howToOrder.info.paymentBody',
    iconBox: 'bg-brand-volt text-brand-black',
  },
  {
    icon: Clock,
    titleKey: 'howToOrder.info.trackingTitle',
    bodyKey: 'howToOrder.info.trackingBody',
    iconBox: 'bg-brand-orange text-white',
  },
] as const;

const FAQS = [
  { questionKey: 'howToOrder.faq.q1', answerKey: 'howToOrder.faq.a1' },
  { questionKey: 'howToOrder.faq.q2', answerKey: 'howToOrder.faq.a2' },
  { questionKey: 'howToOrder.faq.q3', answerKey: 'howToOrder.faq.a3' },
  { questionKey: 'howToOrder.faq.q4', answerKey: 'howToOrder.faq.a4' },
] as const;

export const HowToOrder: React.FC = () => {
  const { t } = useLanguage();

  return (
    <>
      <div className="bg-stone-50">
        {/* Hero */}
        <section className="relative overflow-hidden bg-brand-black text-white">
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-volt/15 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-brand-orange/10 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative mx-auto w-full max-w-[1400px] px-4 py-12 sm:px-6 sm:py-16 lg:px-10 lg:py-20 xl:px-16">
            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-brand-volt">
              {t('howToOrder.eyebrow')}
            </span>
            <h1 className="mt-5 max-w-3xl text-3xl font-black leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              {t('howToOrder.title')}
            </h1>
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-stone-300 sm:text-base">
              {t('howToOrder.subtitle')}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/catalog"
                className="inline-flex items-center gap-2 rounded-full bg-brand-volt px-5 py-3 text-xs font-extrabold text-brand-black transition hover:bg-white sm:text-sm"
              >
                {t('howToOrder.shopCta')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-xs font-extrabold text-white transition hover:border-brand-volt hover:text-brand-volt sm:text-sm"
              >
                {t('howToOrder.contactCta')}
              </Link>
            </div>
          </div>
        </section>

        {/* Steps */}
        <section className="bg-white">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
            <div className="max-w-2xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
                {t('howToOrder.stepsEyebrow')}
              </p>
              <h2 className="mt-3 text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
                {t('howToOrder.stepsTitle')}
              </h2>
            </div>

            <ol className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
              {STEPS.map(({ number, icon: Icon, titleKey, bodyKey }) => (
                <li
                  key={number}
                  className="group relative overflow-hidden rounded-3xl border border-stone-200 bg-stone-50 p-5 transition hover:border-brand-black/20 hover:bg-white hover:shadow-sm sm:p-6"
                >
                  <div className="flex items-start justify-between gap-4">
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-black text-brand-volt">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span
                      className="text-3xl font-black leading-none tracking-tight text-stone-200 transition group-hover:text-brand-volt sm:text-4xl"
                      aria-hidden="true"
                    >
                      {number}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-black tracking-tight text-brand-black sm:text-lg">
                    {t(titleKey)}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-stone-600">
                    {t(bodyKey)}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Good to know */}
        <section className="bg-stone-50">
          <div className="mx-auto w-full max-w-[1400px] px-4 py-14 sm:px-6 sm:py-20 lg:px-10 xl:px-16">
            <div className="max-w-2xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
                {t('howToOrder.info.eyebrow')}
              </p>
              <h2 className="mt-3 text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
                {t('howToOrder.info.title')}
              </h2>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
              {INFO_CARDS.map(({ icon: Icon, titleKey, bodyKey, iconBox }) => (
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

        {/* FAQ */}
        <section className="bg-white">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
            <div className="max-w-2xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
                {t('howToOrder.faq.eyebrow')}
              </p>
              <h2 className="mt-3 text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
                {t('howToOrder.faq.title')}
              </h2>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-2">
              {FAQS.map(({ questionKey, answerKey }) => (
                <details
                  key={questionKey}
                  className="group rounded-2xl border border-stone-200 bg-stone-50 px-5 py-4 open:bg-white open:shadow-sm"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-extrabold text-brand-black">
                    {t(questionKey)}
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-stone-400 transition group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-stone-600">
                    {t(answerKey)}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="bg-brand-black text-white">
          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 py-12 sm:px-6 sm:py-14 lg:flex-row lg:items-center lg:justify-between lg:px-10 xl:px-16">
            <div className="max-w-2xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-volt">
                {t('howToOrder.cta.eyebrow')}
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
                {t('howToOrder.cta.title')}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-stone-300 sm:text-base">
                {t('howToOrder.cta.body')}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link
                to="/catalog"
                className="inline-flex items-center gap-2 rounded-full bg-brand-volt px-5 py-3 text-xs font-extrabold text-brand-black transition hover:bg-white sm:text-sm"
              >
                {t('howToOrder.shopCta')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-xs font-extrabold text-white transition hover:border-brand-volt hover:text-brand-volt sm:text-sm"
              >
                {t('howToOrder.contactCta')}
              </Link>
            </div>
          </div>
        </section>
      </div>

      <Footer />
    </>
  );
};
