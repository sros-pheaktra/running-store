import React from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "../context/LanguageContext";
import {
  Send,
  Facebook,
  Music2,
  MapPin,
  Phone,
  Mail,
  Clock,
  QrCode,
} from "lucide-react";
import glitLogoWhite from "../glit-logo-white.svg";
export const Footer: React.FC = () => {
  const { t } = useLanguage();

  return (
    <footer className="w-full border-t border-stone-800 bg-black px-4 py-14 text-stone-300 sm:px-6 sm:py-16 lg:px-10 lg:py-20 xl:px-16">
      <div className="mx-auto w-full max-w-[1600px]">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-5">
          {/* Brand + Follow us */}
          <div>
            <Link to="/" className="inline-block">
              <img
                src="/glit-logo-white.svg"
                alt="Glit"
                className="h-14 w-auto"
              />
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-stone-400">
              {t("footer.about")}
            </p>

            <div className="mt-6">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.18em] text-white">
                {t("footer.followUs")}
              </h3>
              <div className="mt-3 flex items-center gap-2">
                <a
                  href="https://t.me/glitstore"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Telegram @glitstoresupport"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-700 text-stone-300 transition hover:border-brand-orange hover:text-brand-orange"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="https://www.facebook.com/share/18G6q3PibS/?mibextid=wwXIfr"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-700 text-stone-300 transition hover:border-brand-orange hover:text-brand-orange"
                >
                  <Facebook className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="https://www.tiktok.com/@glit.store1"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="TikTok"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-700 text-stone-300 transition hover:border-brand-orange hover:text-brand-orange"
                >
                  <Music2 className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          {/* Shop */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.18em] text-white">
              {t("footer.shop")}
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  to="/catalog"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  {t("footer.shopAll")}
                </Link>
              </li>
              <li>
                <Link
                  to="/catalog?department=APPAREL"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  {t("footer.apparel")}
                </Link>
              </li>
              <li>
                <Link
                  to="/catalog?department=FOOTWEAR"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  {t("footer.footwear")}
                </Link>
              </li>
              <li>
                <Link
                  to="/catalog?department=ACCESSORIES"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  {t("footer.accessories")}
                </Link>
              </li>
              <li>
                <Link
                  to="/catalog?department=SUPPORT"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  {t("footer.support")}
                </Link>
              </li>
              <li>
                <Link
                  to="/catalog?sort=newest"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  {t("footer.newArrivals")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Help & info */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.18em] text-white">
              {t("footer.helpInfo")}
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  to="/how-to-order"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  {t("footer.howToOrder")}
                </Link>
              </li>
              <li>
                <Link
                  to="/about"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  {t("footer.aboutus")}
                </Link>
              </li>
              <li>
                <Link
                  to="/contact"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  {t("footer.contactus")}
                </Link>
              </li>
              <li>
                <Link
                  to="/account"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  {t("footer.trackOrder")}
                </Link>
              </li>
              <li>
                <Link
                  to="/cart"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  {t("nav.cart")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.18em] text-white">
              {t("footer.contact")}
            </h3>
            <ul className="mt-4 space-y-3 text-sm">
              <li className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange"
                  aria-hidden="true"
                />
                <span className="text-stone-400">{t("footer.location")}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange"
                  aria-hidden="true"
                />
                <a
                  href="tel:+855884371042"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  +855 88 437 1042
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Send
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange"
                  aria-hidden="true"
                />
                <a
                  href="https://t.me/glitstoresupport"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-stone-300 transition hover:text-brand-orange"
                >
                  @glitstoresupport
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange"
                  aria-hidden="true"
                />
                <a
                  href="mailto:glitstore.info@gmail.com"
                  className="break-all text-stone-300 transition hover:text-brand-orange"
                >
                  glitstore.info@gmail.com
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange"
                  aria-hidden="true"
                />
                <span className="text-stone-400">{t("footer.hours")}</span>
              </li>
            </ul>
          </div>

          {/* Payments */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.18em] text-white">
              {t("footer.payments")}
            </h3>
            <div className="mt-4 space-y-2">
              <div className="flex items-center gap-3 rounded-xl border border-stone-800 bg-stone-900 px-3.5 py-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-800 text-brand-volt">
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-white">
                    Bakong KHQR
                  </p>
                  <p className="text-[10px] text-stone-400">Quick KHQR Scan</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-stone-800 pt-6 text-xs text-stone-400 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} Glit. {t("footer.rights")}
          </p>
        </div>
      </div>
    </footer>
  );
};
