import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import {
  Send,
  Instagram,
  Music2,
  MapPin,
  Phone,
  Mail,
  Clock,
  QrCode,
  Smartphone,
} from 'lucide-react';

export const Footer: React.FC = () => {
  const { t } = useLanguage();

  return (
    <footer className="w-full bg-brand-black text-stone-300">
      <div className="mx-auto w-full max-w-[1600px] px-4 py-14 sm:px-6 lg:px-10 lg:py-16 xl:px-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_1fr_1fr]">
          {/* Brand */}
          <div>
            <Link
              to="/"
              aria-label="Glit home"
              className="inline-flex rounded-2xl bg-white px-4 py-2"
            >
              <img
                src="/glit-logo.svg"
                alt="Glit"
                className="h-10 w-auto object-contain sm:h-11"
              />
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-stone-400">
              {t('footer.about')}
            </p>
            <div className="mt-5">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-stone-500">
                {t('footer.followUs')}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <a
                  href="https://t.me/glit"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Telegram"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-stone-300 transition hover:border-brand-volt hover:text-brand-volt"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="https://www.instagram.com/glit"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-stone-300 transition hover:border-brand-volt hover:text-brand-volt"
                >
                  <Instagram className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="https://www.tiktok.com/@glit"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="TikTok"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-stone-300 transition hover:border-brand-volt hover:text-brand-volt"
                >
                  <Music2 className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          {/* Quick links */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.18em] text-white">
              {t('footer.quickLinks')}
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/catalog" className="transition hover:text-brand-volt">
                  {t('footer.product')}
                </Link>
              </li>
              <li>
                <Link to="/catalog?DEPARTMENT=APPAREL" className="transition hover:text-brand-volt">
                  {t('footer.apparel')}
                </Link>
              </li>
              <li>
                <Link to="/catalog?DEPARTMENT=FOOTWEAR" className="transition hover:text-brand-volt">
                  {t('footer.footwear')}
                </Link>
              </li>
              <li>
                <Link to="/catalog?DEPARTMENT=ACCESSORIES" className="transition hover:text-brand-volt">
                  {t('footer.accessories')}
                </Link>
              </li>
              <li>
                <Link to="/catalog?DEPARTMENT=SUPPORT" className="transition hover:text-brand-volt">
                  {t('footer.support')}
                </Link>
              </li>
              <li>
                <Link to="/about" className="transition hover:text-brand-volt">
                  {t('footer.aboutus')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.18em] text-white">
              {t('footer.contact')}
            </h3>
            <ul className="mt-4 space-y-3 text-sm">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-volt" aria-hidden="true" />
                <span className="text-stone-300">{t('footer.location')}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-brand-volt" aria-hidden="true" />
                <a href="tel:+85512345678" className="transition hover:text-brand-volt">
                  +855 12 345 678
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand-volt" aria-hidden="true" />
                <a
                  href="mailto:hello@glit.com"
                  className="break-all transition hover:text-brand-volt"
                >
                  hello@glit.com
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-volt" aria-hidden="true" />
                <span className="text-stone-300">{t('footer.hours')}</span>
              </li>
            </ul>
          </div>

          {/* Payments */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.18em] text-white">
              {t('footer.payments')}
            </h3>
            <div className="mt-4 space-y-2">
              <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3.5 py-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-volt">
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-white">Bakong KHQR</p>
                  <p className="text-[10px] text-stone-400">Dynamic QR · National Bank of Cambodia</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3.5 py-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-volt">
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-white">KHQR Banking Apps</p>
                  <p className="text-[10px] text-stone-400">Bakong · ABA · All KHQR wallets</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-stone-400 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} Glit. {t('footer.rights')}
          </p>
        </div>
      </div>
    </footer>
  );
};