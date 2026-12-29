import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Facebook,
  Mail,
  MapPin,
  Music2,
  Phone,
  Send,
  ShoppingBag,
  UserRound,
  Users,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Footer } from '../components/Footer';

const CONTACT_EMAIL = 'glitstore.info@gmail.com';
const CONTACT_PHONE_DISPLAY = '+855 88 437 1042';
const CONTACT_PHONE_HREF = 'tel:+855884371042';

interface FormState {
  name: string;
  email: string;
  subject: string;
  message: string;
}

const INITIAL_FORM: FormState = {
  name: '',
  email: '',
  subject: '',
  message: '',
};

export const Contact: React.FC = () => {
  const { t } = useLanguage();
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const updateField =
    (field: keyof FormState) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setForm((prev) => ({ ...prev, [field]: event.target.value }));
      if (error) setError(null);
      if (sent) setSent(false);
    };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const name = form.name.trim();
    const email = form.email.trim();
    const subject = form.subject.trim() || t('contact.defaultSubject');
    const message = form.message.trim();

    if (!name || !email || !message) {
      setError(t('contact.errorRequired'));
      setSent(false);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(t('contact.errorEmail'));
      setSent(false);
      return;
    }

    const body = [
      `${t('contact.formName')}: ${name}`,
      `${t('contact.formEmail')}: ${email}`,
      '',
      message,
    ].join('\n');

    setError(null);
    setSent(true);
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
      subject,
    )}&body=${encodeURIComponent(body)}`;
  };

  const inputClass =
    'mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-brand-black placeholder:text-stone-400 transition focus:border-brand-black focus:outline-none';

  const infoCards = [
    {
      icon: MapPin,
      title: t('contact.info.locationTitle'),
      value: t('contact.info.locationValue'),
      note: t('contact.info.locationNote'),
      href: 'https://maps.google.com/?q=Phnom+Penh,+Cambodia',
      external: true,
    },
    {
      icon: Phone,
      title: t('contact.info.phoneTitle'),
      value: CONTACT_PHONE_DISPLAY,
      note: t('contact.info.phoneNote'),
      href: CONTACT_PHONE_HREF,
      external: false,
    },
    {
      icon: Mail,
      title: t('contact.info.emailTitle'),
      value: CONTACT_EMAIL,
      note: t('contact.info.emailNote'),
      href: `mailto:${CONTACT_EMAIL}`,
      external: false,
    },
    {
      icon: Clock,
      title: t('contact.info.hoursTitle'),
      value: t('contact.info.hoursValue'),
      note: t('contact.info.hoursNote'),
      href: undefined,
      external: false,
    },
  ] as const;

  return (
    <>
      <div className="bg-stone-50">
        {/* Hero */}
        <section className="bg-brand-black text-white">
          <div className="mx-auto w-full max-w-[1400px] px-4 py-12 sm:px-6 sm:py-16 lg:px-10 lg:py-20 xl:px-16">
            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-brand-volt">
              {t('contact.eyebrow')}
            </span>
            <h1 className="mt-5 max-w-3xl text-3xl font-black leading-tight tracking-tight sm:text-5xl">
              {t('contact.title')}
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-stone-300 sm:text-base">
              {t('contact.subtitle')}
            </p>
          </div>
        </section>

        {/* Contact info + form */}
        <section className="mx-auto w-full max-w-[1400px] px-4 py-12 sm:px-6 sm:py-16 lg:px-10 xl:px-16">
          <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-8">
            {/* Info cards */}
            <div className="space-y-3">
              {infoCards.map((card) => {
                const Icon = card.icon;
                const content = (
                  <>
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-black text-brand-volt">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[10px] font-extrabold uppercase tracking-[0.18em] text-stone-400">
                        {card.title}
                      </span>
                      <span className="mt-0.5 block break-words text-sm font-extrabold text-brand-black">
                        {card.value}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-stone-500">
                        {card.note}
                      </span>
                    </span>
                  </>
                );

                if (!card.href) {
                  return (
                    <div
                      key={card.title}
                      className="flex items-start gap-3.5 rounded-2xl border border-stone-200 bg-white p-4"
                    >
                      {content}
                    </div>
                  );
                }

                return (
                  <a
                    key={card.title}
                    href={card.href}
                    {...(card.external
                      ? { target: '_blank', rel: 'noopener noreferrer' }
                      : {})}
                    className="flex items-start gap-3.5 rounded-2xl border border-stone-200 bg-white p-4 transition hover:border-brand-black/20 hover:shadow-sm"
                  >
                    {content}
                  </a>
                );
              })}

              {/* Socials */}
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-stone-400">
                  {t('contact.socialTitle')}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-stone-500">
                  {t('contact.socialBody')}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <a
                    href="https://t.me/glitstoresupport"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Telegram @glitstoresupport"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 text-stone-700 transition hover:border-brand-black hover:text-brand-black"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href="https://www.facebook.com/share/18G6q3PibS/?mibextid=wwXIfr"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Facebook"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 text-stone-700 transition hover:border-brand-black hover:text-brand-black"
                  >
                    <Facebook className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href="https://www.tiktok.com/@glit.store1"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="TikTok"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 text-stone-700 transition hover:border-brand-black hover:text-brand-black"
                  >
                    <Music2 className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
                <a
                  href="https://t.me/glitstoresupport"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-block text-xs font-bold text-brand-black underline decoration-brand-volt decoration-2 underline-offset-2"
                >
                  @glitstoresupport
                </a>
              </div>
            </div>

            {/* Form */}
            <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8">
              <h2 className="text-xl font-black tracking-tight text-brand-black sm:text-2xl">
                {t('contact.formTitle')}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-stone-600">
                {t('contact.formSubtitle')}
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-5 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700"
                >
                  {error}
                </div>
              )}
              {sent && (
                <div
                  role="status"
                  className="mt-5 rounded-xl bg-emerald-50 p-3 text-xs font-semibold leading-relaxed text-emerald-800"
                >
                  {t('contact.formSuccess')}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="block text-xs font-bold text-stone-700"
                    >
                      {t('contact.formName')}
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      autoComplete="name"
                      required
                      value={form.name}
                      onChange={updateField('name')}
                      placeholder={t('contact.formNamePlaceholder')}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-email"
                      className="block text-xs font-bold text-stone-700"
                    >
                      {t('contact.formEmail')}
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={form.email}
                      onChange={updateField('email')}
                      placeholder={t('contact.formEmailPlaceholder')}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-subject"
                    className="block text-xs font-bold text-stone-700"
                  >
                    {t('contact.formSubject')}
                  </label>
                  <input
                    id="contact-subject"
                    type="text"
                    value={form.subject}
                    onChange={updateField('subject')}
                    placeholder={t('contact.formSubjectPlaceholder')}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-bold text-stone-700"
                  >
                    {t('contact.formMessage')}
                  </label>
                  <textarea
                    id="contact-message"
                    rows={5}
                    required
                    value={form.message}
                    onChange={updateField('message')}
                    placeholder={t('contact.formMessagePlaceholder')}
                    className={`${inputClass} resize-y`}
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-black px-5 py-3 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate sm:w-auto"
                >
                  {t('contact.formSend')}
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
                <p className="text-[11px] leading-relaxed text-stone-500">
                  {t('contact.formNote')}
                </p>
              </form>
            </div>
          </div>
        </section>

        {/* Quick links */}
        <section className="mx-auto w-full max-w-[1400px] px-4 pb-14 sm:px-6 sm:pb-20 lg:px-10 xl:px-16">
          <div className="rounded-3xl border border-stone-200 bg-white p-5 sm:p-6">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
              {t('contact.quickEyebrow')}
            </p>
            <h2 className="mt-2 text-xl font-black tracking-tight text-brand-black sm:text-2xl">
              {t('contact.quickTitle')}
            </h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <Link
                to="/account"
                className="group rounded-2xl border border-stone-200 bg-stone-50 p-4 transition hover:border-brand-black/20 hover:bg-white hover:shadow-sm"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-black text-brand-volt">
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="mt-3 text-sm font-extrabold text-brand-black">
                  {t('contact.quickOrderTitle')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  {t('contact.quickOrderBody')}
                </p>
                <span className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-brand-black group-hover:text-brand-orange">
                  {t('contact.quickOrderCta')}
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>

              <Link
                to="/catalog"
                className="group rounded-2xl border border-stone-200 bg-stone-50 p-4 transition hover:border-brand-black/20 hover:bg-white hover:shadow-sm"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-orange text-white">
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="mt-3 text-sm font-extrabold text-brand-black">
                  {t('contact.quickCatalogTitle')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  {t('contact.quickCatalogBody')}
                </p>
                <span className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-brand-black group-hover:text-brand-orange">
                  {t('contact.quickCatalogCta')}
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>

              <Link
                to="/about"
                className="group rounded-2xl border border-stone-200 bg-stone-50 p-4 transition hover:border-brand-black/20 hover:bg-white hover:shadow-sm"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-volt text-brand-black">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="mt-3 text-sm font-extrabold text-brand-black">
                  {t('contact.quickAboutTitle')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  {t('contact.quickAboutBody')}
                </p>
                <span className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-brand-black group-hover:text-brand-orange">
                  {t('contact.quickAboutCta')}
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            </div>
          </div>
        </section>
      </div>

      <Footer />
    </>
  );
};
