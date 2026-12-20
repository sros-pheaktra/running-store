import React, { useState } from 'react';
import { X, Ruler, Backpack } from 'lucide-react';
import { Department } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { hasTranslation } from '../i18n';
import { getCategoryLabel } from '../lib/catalog';

interface SizeGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  department: Department;
  productName: string;
  sizeGuideJson: Record<string, Record<string, string | number>>;
}

export const SizeGuideModal: React.FC<SizeGuideModalProps> = ({
  isOpen,
  onClose,
  department,
  productName,
  sizeGuideJson,
}) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'APPAREL' | 'ACCESSORIES'>(
    department === 'ACCESSORIES' ? 'ACCESSORIES' : 'APPAREL'
  );

  React.useEffect(() => {
    setActiveTab(department === 'ACCESSORIES' ? 'ACCESSORIES' : 'APPAREL');
  }, [department, isOpen]);

  if (!isOpen) return null;

  const entries = Object.entries(sizeGuideJson || {});

  const metricLabel = (metric: string) => {
    const key = `sizeGuide.metric.${metric}`;
    return hasTranslation(key) ? t(key) : metric.replace(/_/g, ' ');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-stone-200 pb-4">
          <div>
            <h3 className="text-lg font-extrabold text-brand-black">{t('sizeGuide.title')}</h3>
            <p className="text-xs text-stone-500">{productName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close size guide"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Contextual Tabs */}
        <div className="mt-4 flex gap-2 rounded-xl bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('APPAREL')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition ${
              activeTab === 'APPAREL' ? 'bg-white text-brand-black shadow-sm' : 'text-stone-600'
            }`}
          >
            <Ruler className="h-3.5 w-3.5 shrink-0" />
            {t('sizeGuide.apparelTab')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ACCESSORIES')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition ${
              activeTab === 'ACCESSORIES'
                ? 'bg-white text-brand-black shadow-sm'
                : 'text-stone-600'
            }`}
          >
            <Backpack className="h-3.5 w-3.5 shrink-0" />
            {t('sizeGuide.accessoriesTab')}
          </button>
        </div>

        <div className="mt-4 max-h-80 overflow-y-auto">
          {entries.length > 0 ? (
            <div className="space-y-3">
              {entries.map(([sizeKey, specs]) => (
                <div
                  key={sizeKey}
                  className="rounded-xl border border-stone-200 bg-stone-50/60 p-3.5"
                >
                  <div className="text-xs font-extrabold uppercase tracking-wider text-brand-orange">
                    {t('sizeGuide.sizeFit')}: {sizeKey === 'OS' ? t('product.oneSize') : sizeKey}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                    {Object.entries(specs || {}).map(([metric, val]) => (
                      <div
                        key={metric}
                        className="rounded-lg border border-stone-100 bg-white px-2.5 py-1.5"
                      >
                        <span className="block text-[11px] capitalize text-stone-400">
                          {metricLabel(metric)}
                        </span>
                        <span className="font-bold text-brand-black">{String(val)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-xs leading-relaxed text-stone-500">
              {activeTab === 'APPAREL'
                ? t('sizeGuide.fallbackApparel')
                : t('sizeGuide.fallbackAccessories')}
            </div>
          )}
        </div>

        <p className="mt-4 text-center text-[11px] text-stone-400">
          {getCategoryLabel(activeTab === 'APPAREL' ? 'Running Apparel' : 'Accessories & Belts', t)}
        </p>
      </div>
    </div>
  );
};
