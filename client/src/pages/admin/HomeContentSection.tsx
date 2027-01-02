import React, { useCallback, useEffect, useState } from 'react';
import {
  ImagePlus,
  Loader2,
  Megaphone,
  Plus,
  QrCode,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { adminFetch } from './adminApi';
import { AdminAnnouncementItem, AdminEventSlide, AdminHeroSlide } from './types';
import { useAdminRealtime } from './useAdminRealtime';
import { useToast } from './Toast';
import { compressImageToDataUrl } from '../../lib/imageUpload';
import { formatEventSchedule, toScheduleInputValue } from '../../lib/eventSchedule';

type HeroDraft = {
  desktop_image_url: string;
  mobile_image_url: string;
  primary_to: string;
  sort_order: string;
  is_active: boolean;
};

type EventDraft = {
  image_url: string;
  alt_text: string;
  title: string;
  description: string;
  date: string;
  link_url: string;
  sort_order: string;
  is_active: boolean;
};

type AnnouncementDraft = {
  text: string;
  text_km: string;
  icon: AdminAnnouncementItem['icon'];
  link_url: string;
  sort_order: string;
  is_active: boolean;
};

const emptyAnnouncementDraft: AnnouncementDraft = {
  text: '',
  text_km: '',
  icon: 'truck',
  link_url: '',
  sort_order: '0',
  is_active: true,
};

const emptyHeroDraft: HeroDraft = {
  desktop_image_url: '',
  mobile_image_url: '',
  primary_to: '',
  sort_order: '0',
  is_active: true,
};

const emptyEventDraft: EventDraft = {
  image_url: '',
  alt_text: '',
  title: '',
  description: '',
  date: '',
  link_url: '',
  sort_order: '0',
  is_active: true,
};

const ANNOUNCEMENT_ICON_OPTIONS: Array<{
  value: AdminAnnouncementItem['icon'];
  label: string;
}> = [
  { value: 'none', label: 'No icon' },
  { value: 'truck', label: 'Delivery' },
  { value: 'qrcode', label: 'QR Code' },
  { value: 'sparkles', label: 'Promo' },
  { value: 'tag', label: 'Sale' },
  { value: 'megaphone', label: 'News' },
];

function renderAnnouncementIcon(icon: AdminAnnouncementItem['icon'], index: number) {
  const accent = index % 2 === 1 ? 'text-brand-orange' : 'text-brand-volt';
  switch (icon) {
    case 'truck':
      return <Truck className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />;
    case 'qrcode':
      return <QrCode className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />;
    case 'tag':
      return <Tag className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />;
    case 'megaphone':
      return <Megaphone className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />;
    default:
      return null;
  }
}

async function uploadImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, WebP, etc.).');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Image is larger than 25MB. Please choose a smaller file.');
  }
  const base64Data = await compressImageToDataUrl(file);
  const cleanFileName = file.name.replace(/\.[^.]+$/, '.jpg');
  const data = await adminFetch<{ publicUrl: string }>('/admin/upload', {
    method: 'POST',
    body: JSON.stringify({ fileName: cleanFileName, contentType: 'image/jpeg', base64Data }),
  });
  return data.publicUrl;
}

const FieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <label className="block text-[11px] font-medium text-stone-500">{children}</label>
);

const TextInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className = '',
  ...props
}) => (
  <input
    {...props}
    className={`mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-brand-black transition placeholder:text-stone-400 focus:border-brand-black focus:outline-none ${className}`}
  />
);

const UploadButton: React.FC<{
  label: string;
  uploading: boolean;
  onFile: (file: File) => void;
}> = ({ label, uploading, onFile }) => (
  <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-stone-600 transition hover:border-stone-300 hover:text-brand-black">
    {uploading ? (
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
    ) : (
      <ImagePlus className="h-3.5 w-3.5" />
    )}
    {uploading ? 'Uploading...' : label}
    <input
      type="file"
      accept="image/*"
      className="hidden"
      disabled={uploading}
      onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) onFile(f);
      }}
    />
  </label>
);

export const HomeContentSection: React.FC = () => {
  const { showToast } = useToast();

  const [announcementItems, setAnnouncementItems] = useState<AdminAnnouncementItem[]>([]);
  const [heroSlides, setHeroSlides] = useState<AdminHeroSlide[]>([]);
  const [eventSlides, setEventSlides] = useState<AdminEventSlide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [announcementError, setAnnouncementError] = useState<string | null>(null);

  const [announcementDraft, setAnnouncementDraft] = useState<AnnouncementDraft>(
    emptyAnnouncementDraft
  );
  const [editingAnnouncementId, setEditingAnnouncementId] = useState<string | null>(null);
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);

  const [heroDraft, setHeroDraft] = useState<HeroDraft>(emptyHeroDraft);
  const [eventDraft, setEventDraft] = useState<EventDraft>(emptyEventDraft);
  const [editingHeroId, setEditingHeroId] = useState<string | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [savingHero, setSavingHero] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const [uploadingHeroDesktop, setUploadingHeroDesktop] = useState(false);
  const [uploadingHeroMobile, setUploadingHeroMobile] = useState(false);
  const [uploadingEvent, setUploadingEvent] = useState(false);

  const load = useCallback(async (showLoader = true) => {
    if (showLoader) {
      setLoading(true);
      setError(null);
    }
    try {
      const [hero, event, announceResult] = await Promise.all([
        adminFetch<AdminHeroSlide[]>('/admin/home/hero-slides'),
        adminFetch<AdminEventSlide[]>('/admin/home/event-slides'),
        adminFetch<AdminAnnouncementItem[]>('/admin/home/announcements')
          .then((data) => ({ data, error: null as string | null }))
          .catch((err: any) => ({
            data: null,
            error: err?.message || 'Failed to load announcement bar items.',
          })),
      ]);
      setHeroSlides(hero);
      setEventSlides(event);
      if (announceResult.data) {
        setAnnouncementItems(announceResult.data);
        setAnnouncementError(null);
      } else if (showLoader) {
        setAnnouncementError(announceResult.error);
      }
      if (showLoader) setError(null);
    } catch (err: any) {
      if (showLoader) setError(err?.message || 'Failed to load home content.');
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
  }, [load]);

  useAdminRealtime({
    channel: 'home-content',
    tables: ['announcement_items', 'hero_slides', 'event_slides'],
    onUpdate: () => load(false),
  });

  const resetAnnouncementForm = () => {
    setEditingAnnouncementId(null);
    setAnnouncementDraft(emptyAnnouncementDraft);
  };

  const startEditAnnouncement = (item: AdminAnnouncementItem) => {
    setEditingAnnouncementId(item.id);
    setAnnouncementDraft({
      text: item.text || '',
      text_km: item.text_km || '',
      icon: item.icon || 'none',
      link_url: item.link_url || '',
      sort_order: String(item.sort_order ?? 0),
      is_active: item.is_active,
    });
  };

  const saveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcementDraft.text.trim()) {
      showToast('English message text is required.', 'error');
      return;
    }
    setSavingAnnouncement(true);
    try {
      const payload = {
        text: announcementDraft.text.trim(),
        text_km: announcementDraft.text_km.trim() || null,
        icon: announcementDraft.icon,
        link_url: announcementDraft.link_url.trim() || null,
        sort_order: Number(announcementDraft.sort_order || 0),
        is_active: announcementDraft.is_active,
      };
      if (editingAnnouncementId) {
        const updated = await adminFetch<AdminAnnouncementItem>(
          `/admin/home/announcements/${editingAnnouncementId}`,
          { method: 'PATCH', body: JSON.stringify(payload) }
        );
        setAnnouncementItems((prev) =>
          prev
            .map((item) => (item.id === updated.id ? updated : item))
            .sort((a, b) => a.sort_order - b.sort_order)
        );
        showToast('Announcement updated.');
      } else {
        const created = await adminFetch<AdminAnnouncementItem>('/admin/home/announcements', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setAnnouncementItems((prev) =>
          [...prev, created].sort((a, b) => a.sort_order - b.sort_order)
        );
        showToast('Announcement added.');
      }
      resetAnnouncementForm();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save announcement.', 'error');
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const deleteAnnouncement = async (id: string) => {
    if (!window.confirm('Delete this announcement item?')) return;
    try {
      await adminFetch(`/admin/home/announcements/${id}`, { method: 'DELETE' });
      setAnnouncementItems((prev) => prev.filter((item) => item.id !== id));
      if (editingAnnouncementId === id) resetAnnouncementForm();
      showToast('Announcement deleted.');
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete announcement.', 'error');
    }
  };

  const handleHeroUpload = async (
    file: File,
    field: 'desktop_image_url' | 'mobile_image_url'
  ) => {
    const setUploading =
      field === 'desktop_image_url' ? setUploadingHeroDesktop : setUploadingHeroMobile;
    setUploading(true);
    try {
      const url = await uploadImage(file);
      setHeroDraft((prev) => ({ ...prev, [field]: url }));
      showToast('Image uploaded.');
    } catch (err: any) {
      showToast(err?.message || 'Image upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleEventUpload = async (file: File) => {
    setUploadingEvent(true);
    try {
      const url = await uploadImage(file);
      setEventDraft((prev) => ({ ...prev, image_url: url }));
      showToast('Image uploaded.');
    } catch (err: any) {
      showToast(err?.message || 'Image upload failed.', 'error');
    } finally {
      setUploadingEvent(false);
    }
  };

  const resetHeroForm = () => {
    setEditingHeroId(null);
    setHeroDraft(emptyHeroDraft);
  };

  const resetEventForm = () => {
    setEditingEventId(null);
    setEventDraft(emptyEventDraft);
  };

  const startEditHero = (slide: AdminHeroSlide) => {
    setEditingHeroId(slide.id);
    setHeroDraft({
      desktop_image_url: slide.desktop_image_url || '',
      mobile_image_url: slide.mobile_image_url || '',
      primary_to: slide.primary_to || '',
      sort_order: String(slide.sort_order ?? 0),
      is_active: slide.is_active,
    });
  };

  const startEditEvent = (slide: AdminEventSlide) => {
    setEditingEventId(slide.id);
    setEventDraft({
      image_url: slide.image_url || '',
      alt_text: slide.alt_text || '',
      title: slide.title || '',
      description: slide.description || '',
      date: toScheduleInputValue(slide.date),
      link_url: slide.link_url || '',
      sort_order: String(slide.sort_order ?? 0),
      is_active: slide.is_active,
    });
  };

  const saveHero = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!heroDraft.desktop_image_url.trim()) {
      showToast('Desktop image is required.', 'error');
      return;
    }
    setSavingHero(true);
    try {
      const payload = {
        desktop_image_url: heroDraft.desktop_image_url.trim(),
        mobile_image_url: heroDraft.mobile_image_url.trim() || null,
        primary_to: heroDraft.primary_to.trim() || null,
        sort_order: Number(heroDraft.sort_order || 0),
        is_active: heroDraft.is_active,
      };
      if (editingHeroId) {
        const updated = await adminFetch<AdminHeroSlide>(
          `/admin/home/hero-slides/${editingHeroId}`,
          { method: 'PATCH', body: JSON.stringify(payload) }
        );
        setHeroSlides((prev) =>
          prev.map((s) => (s.id === updated.id ? updated : s)).sort((a, b) => a.sort_order - b.sort_order)
        );
        showToast('Hero slide updated.');
      } else {
        const created = await adminFetch<AdminHeroSlide>('/admin/home/hero-slides', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setHeroSlides((prev) =>
          [...prev, created].sort((a, b) => a.sort_order - b.sort_order)
        );
        showToast('Hero slide added.');
      }
      resetHeroForm();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save hero slide.', 'error');
    } finally {
      setSavingHero(false);
    }
  };

  const saveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventDraft.image_url.trim()) {
      showToast('Image is required.', 'error');
      return;
    }
    setSavingEvent(true);
    try {
      const payload = {
        image_url: eventDraft.image_url.trim(),
        alt_text: eventDraft.alt_text.trim() || null,
        title: eventDraft.title.trim() || null,
        description: eventDraft.description.trim() || null,
        date: toScheduleInputValue(eventDraft.date) || null,
        link_url: eventDraft.link_url.trim() || null,
        sort_order: Number(eventDraft.sort_order || 0),
        is_active: eventDraft.is_active,
      };
      if (editingEventId) {
        const updated = await adminFetch<AdminEventSlide>(
          `/admin/home/event-slides/${editingEventId}`,
          { method: 'PATCH', body: JSON.stringify(payload) }
        );
        setEventSlides((prev) =>
          prev.map((s) => (s.id === updated.id ? updated : s)).sort((a, b) => a.sort_order - b.sort_order)
        );
        showToast('Event slide updated.');
      } else {
        const created = await adminFetch<AdminEventSlide>('/admin/home/event-slides', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setEventSlides((prev) =>
          [...prev, created].sort((a, b) => a.sort_order - b.sort_order)
        );
        showToast('Event slide added.');
      }
      resetEventForm();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save event slide.', 'error');
    } finally {
      setSavingEvent(false);
    }
  };

  const deleteHero = async (id: string) => {
    if (!window.confirm('Delete this hero slide?')) return;
    try {
      await adminFetch(`/admin/home/hero-slides/${id}`, { method: 'DELETE' });
      setHeroSlides((prev) => prev.filter((s) => s.id !== id));
      if (editingHeroId === id) resetHeroForm();
      showToast('Hero slide deleted.');
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete hero slide.', 'error');
    }
  };

  const deleteEvent = async (id: string) => {
    if (!window.confirm('Delete this event slide?')) return;
    try {
      await adminFetch(`/admin/home/event-slides/${id}`, { method: 'DELETE' });
      setEventSlides((prev) => prev.filter((s) => s.id !== id));
      if (editingEventId === id) resetEventForm();
      showToast('Event slide deleted.');
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete event slide.', 'error');
    }
  };

  const activeAnnouncements = announcementItems.filter((item) => item.is_active);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-brand-black">Home Content</h1>
        <p className="mt-1 text-xs text-stone-500">
          Announcement bar, hero carousel, and event slides.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          <p className="font-semibold">Could not load home content</p>
          <p className="mt-0.5">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-2.5 rounded-lg bg-white px-3 py-1.5 font-medium text-red-700 ring-1 ring-red-200"
          >
            Retry
          </button>
        </div>
      )}

      {/* 1. Announcement Bar */}
      <section className="rounded-xl border border-stone-200/80 bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-brand-black">Announcement bar</h2>
            <p className="mt-0.5 text-xs text-stone-400">
              Shown above the header. Hide or delete all items to disable.
            </p>
          </div>
          <span className="text-xs text-stone-400">{announcementItems.length} items</span>
        </div>

        {activeAnnouncements.length > 0 && (
          <div className="mt-4 overflow-hidden rounded-lg bg-brand-black text-white">
            <div className="relative flex items-center justify-center gap-3 overflow-x-auto whitespace-nowrap px-8 py-2 text-[11px]">
              {activeAnnouncements.map((item, idx) => (
                <React.Fragment key={item.id}>
                  {idx > 0 && <span className="text-brand-volt">•</span>}
                  <span className="inline-flex items-center gap-1.5">
                    {renderAnnouncementIcon(item.icon, idx)}
                    {item.text}
                  </span>
                </React.Fragment>
              ))}
              <X className="absolute right-2.5 h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
            </div>
          </div>
        )}

        {announcementError && (
          <div role="alert" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {announcementError}
          </div>
        )}

        <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="divide-y divide-stone-100 rounded-xl border border-stone-100">
            {loading ? (
              <div className="flex items-center gap-2 p-4 text-xs text-stone-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading...
              </div>
            ) : announcementItems.length === 0 ? (
              <div className="p-4 text-xs text-stone-400">No announcement items yet.</div>
            ) : (
              announcementItems.map((item, idx) => (
                <div key={item.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-brand-black">
                        {renderAnnouncementIcon(item.icon, idx) || (
                          <span className="h-1.5 w-1.5 rounded-full bg-brand-volt" />
                        )}
                      </span>
                      <p className="truncate text-xs font-medium text-brand-black">{item.text}</p>
                      <span className="text-[10px] text-stone-400">#{item.sort_order}</span>
                      {!item.is_active && (
                        <span className="text-[10px] text-stone-400">(hidden)</span>
                      )}
                    </div>
                    {item.text_km && (
                      <p className="mt-0.5 truncate pl-7 text-[11px] text-stone-500">{item.text_km}</p>
                    )}
                    {item.link_url && (
                      <p className="mt-0.5 truncate pl-7 text-[10px] text-stone-400">{item.link_url}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEditAnnouncement(item)}
                      className="rounded-md px-2 py-1 text-[11px] font-medium text-stone-500 transition hover:bg-stone-100 hover:text-brand-black"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteAnnouncement(item.id)}
                      aria-label="Delete announcement"
                      className="rounded-md p-1 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={saveAnnouncement} className="space-y-3 rounded-xl border border-stone-100 bg-stone-50/50 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-brand-black">
                {editingAnnouncementId ? 'Edit announcement' : 'New announcement'}
              </h3>
              {editingAnnouncementId && (
                <button
                  type="button"
                  onClick={resetAnnouncementForm}
                  className="text-[11px] text-stone-400 hover:text-brand-black"
                >
                  Cancel
                </button>
              )}
            </div>

            <div>
              <FieldLabel>English text *</FieldLabel>
              <TextInput
                required
                value={announcementDraft.text}
                onChange={(e) => setAnnouncementDraft((p) => ({ ...p, text: e.target.value }))}
                placeholder="Flat $2.00 delivery across Cambodia"
              />
            </div>

            <div>
              <FieldLabel>Khmer text</FieldLabel>
              <TextInput
                value={announcementDraft.text_km}
                onChange={(e) => setAnnouncementDraft((p) => ({ ...p, text_km: e.target.value }))}
                placeholder="ថ្លៃដឹកជញ្ជូនថេរ $2.00"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <FieldLabel>Icon</FieldLabel>
                <select
                  value={announcementDraft.icon}
                  onChange={(e) =>
                    setAnnouncementDraft((p) => ({
                      ...p,
                      icon: e.target.value as AdminAnnouncementItem['icon'],
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs text-brand-black focus:border-brand-black focus:outline-none"
                >
                  {ANNOUNCEMENT_ICON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel>Order</FieldLabel>
                <TextInput
                  type="number"
                  value={announcementDraft.sort_order}
                  onChange={(e) =>
                    setAnnouncementDraft((p) => ({ ...p, sort_order: e.target.value }))
                  }
                />
              </div>
            </div>

            <div>
              <FieldLabel>Link URL</FieldLabel>
              <TextInput
                value={announcementDraft.link_url}
                onChange={(e) => setAnnouncementDraft((p) => ({ ...p, link_url: e.target.value }))}
                placeholder="/catalog"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-stone-600">
                <input
                  type="checkbox"
                  checked={announcementDraft.is_active}
                  onChange={(e) =>
                    setAnnouncementDraft((p) => ({ ...p, is_active: e.target.checked }))
                  }
                  className="h-3.5 w-3.5 rounded border-stone-300"
                />
                Active
              </label>

              <button
                type="submit"
                disabled={savingAnnouncement}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-black px-3.5 py-2 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
              >
                {savingAnnouncement ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                {editingAnnouncementId ? 'Save' : 'Add'}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* 2. Hero Carousel */}
      <section className="rounded-xl border border-stone-200/80 bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-brand-black">Hero carousel</h2>
            <p className="mt-0.5 text-xs text-stone-400">
              Desktop image required; mobile falls back to desktop.
            </p>
          </div>
          <span className="text-xs text-stone-400">{heroSlides.length} slides</span>
        </div>

        <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="divide-y divide-stone-100 rounded-xl border border-stone-100">
            {loading ? (
              <div className="flex items-center gap-2 p-4 text-xs text-stone-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading...
              </div>
            ) : heroSlides.length === 0 ? (
              <div className="p-4 text-xs text-stone-400">No hero slides yet.</div>
            ) : (
              heroSlides.map((slide) => (
                <div key={slide.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={slide.desktop_image_url}
                      alt=""
                      className="h-12 w-20 shrink-0 rounded-md bg-stone-100 object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-brand-black">#{slide.sort_order}</span>
                        {!slide.is_active && (
                          <span className="text-[10px] text-stone-400">(hidden)</span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-stone-400">
                        {slide.primary_to || slide.desktop_image_url}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEditHero(slide)}
                      className="rounded-md px-2 py-1 text-[11px] font-medium text-stone-500 transition hover:bg-stone-100 hover:text-brand-black"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteHero(slide.id)}
                      aria-label="Delete hero slide"
                      className="rounded-md p-1 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={saveHero} className="space-y-3 rounded-xl border border-stone-100 bg-stone-50/50 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-brand-black">
                {editingHeroId ? 'Edit hero slide' : 'New hero slide'}
              </h3>
              {editingHeroId && (
                <button
                  type="button"
                  onClick={resetHeroForm}
                  className="text-[11px] text-stone-400 hover:text-brand-black"
                >
                  Cancel
                </button>
              )}
            </div>

            <div>
              <FieldLabel>Desktop image *</FieldLabel>
              <div className="flex items-start gap-2.5">
                <div className="flex-1">
                  <TextInput
                    value={heroDraft.desktop_image_url}
                    onChange={(e) =>
                      setHeroDraft((p) => ({ ...p, desktop_image_url: e.target.value }))
                    }
                    placeholder="https://..."
                  />
                  <UploadButton
                    label="Upload desktop"
                    uploading={uploadingHeroDesktop}
                    onFile={(f) => void handleHeroUpload(f, 'desktop_image_url')}
                  />
                </div>
                {heroDraft.desktop_image_url && (
                  <img
                    src={heroDraft.desktop_image_url}
                    alt=""
                    className="mt-1 h-12 w-20 shrink-0 rounded-md border border-stone-200 object-cover"
                  />
                )}
              </div>
            </div>

            <div>
              <FieldLabel>Mobile image</FieldLabel>
              <div className="flex items-start gap-2.5">
                <div className="flex-1">
                  <TextInput
                    value={heroDraft.mobile_image_url}
                    onChange={(e) =>
                      setHeroDraft((p) => ({ ...p, mobile_image_url: e.target.value }))
                    }
                    placeholder="Optional"
                  />
                  <UploadButton
                    label="Upload mobile"
                    uploading={uploadingHeroMobile}
                    onFile={(f) => void handleHeroUpload(f, 'mobile_image_url')}
                  />
                </div>
                {heroDraft.mobile_image_url && (
                  <img
                    src={heroDraft.mobile_image_url}
                    alt=""
                    className="mt-1 h-12 w-12 shrink-0 rounded-md border border-stone-200 object-cover"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-[1fr_80px] gap-2.5">
              <div>
                <FieldLabel>Target route</FieldLabel>
                <TextInput
                  value={heroDraft.primary_to}
                  onChange={(e) => setHeroDraft((p) => ({ ...p, primary_to: e.target.value }))}
                  placeholder="/catalog"
                />
              </div>
              <div>
                <FieldLabel>Order</FieldLabel>
                <TextInput
                  type="number"
                  value={heroDraft.sort_order}
                  onChange={(e) => setHeroDraft((p) => ({ ...p, sort_order: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-stone-600">
                <input
                  type="checkbox"
                  checked={heroDraft.is_active}
                  onChange={(e) => setHeroDraft((p) => ({ ...p, is_active: e.target.checked }))}
                  className="h-3.5 w-3.5 rounded border-stone-300"
                />
                Active
              </label>

              <button
                type="submit"
                disabled={savingHero}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-black px-3.5 py-2 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
              >
                {savingHero ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                {editingHeroId ? 'Save' : 'Add'}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* 3. Event Carousel */}
      <section className="rounded-xl border border-stone-200/80 bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-brand-black">Event slides</h2>
            <p className="mt-0.5 text-xs text-stone-400">
              Upcoming runs, community drops, and promotions.
            </p>
          </div>
          <span className="text-xs text-stone-400">{eventSlides.length} slides</span>
        </div>

        <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="divide-y divide-stone-100 rounded-xl border border-stone-100">
            {loading ? (
              <div className="flex items-center gap-2 p-4 text-xs text-stone-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading...
              </div>
            ) : eventSlides.length === 0 ? (
              <div className="p-4 text-xs text-stone-400">No event slides yet.</div>
            ) : (
              eventSlides.map((slide) => (
                <div key={slide.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={slide.image_url}
                      alt=""
                      className="h-12 w-16 shrink-0 rounded-md bg-stone-100 object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-medium text-brand-black">
                          {slide.title || slide.alt_text || 'Untitled event'}
                        </span>
                        {!slide.is_active && (
                          <span className="text-[10px] text-stone-400">(hidden)</span>
                        )}
                      </div>
                      {slide.date && (
                        <p className="truncate text-[11px] text-stone-400">
                          {formatEventSchedule(slide.date)}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEditEvent(slide)}
                      className="rounded-md px-2 py-1 text-[11px] font-medium text-stone-500 transition hover:bg-stone-100 hover:text-brand-black"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteEvent(slide.id)}
                      aria-label="Delete event slide"
                      className="rounded-md p-1 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={saveEvent} className="space-y-3 rounded-xl border border-stone-100 bg-stone-50/50 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-brand-black">
                {editingEventId ? 'Edit event slide' : 'New event slide'}
              </h3>
              {editingEventId && (
                <button
                  type="button"
                  onClick={resetEventForm}
                  className="text-[11px] text-stone-400 hover:text-brand-black"
                >
                  Cancel
                </button>
              )}
            </div>

            <div>
              <FieldLabel>Image *</FieldLabel>
              <div className="flex items-start gap-2.5">
                <div className="flex-1">
                  <TextInput
                    value={eventDraft.image_url}
                    onChange={(e) => setEventDraft((p) => ({ ...p, image_url: e.target.value }))}
                    placeholder="https://..."
                  />
                  <UploadButton
                    label="Upload image"
                    uploading={uploadingEvent}
                    onFile={(f) => void handleEventUpload(f)}
                  />
                </div>
                {eventDraft.image_url && (
                  <img
                    src={eventDraft.image_url}
                    alt=""
                    className="mt-1 h-12 w-16 shrink-0 rounded-md border border-stone-200 object-cover"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <FieldLabel>Title</FieldLabel>
                <TextInput
                  value={eventDraft.title}
                  onChange={(e) => setEventDraft((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Morning Run"
                />
              </div>
              <div>
                <FieldLabel>Schedule</FieldLabel>
                <TextInput
                  type="datetime-local"
                  value={eventDraft.date}
                  onChange={(e) => setEventDraft((p) => ({ ...p, date: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <FieldLabel>Description</FieldLabel>
              <TextInput
                value={eventDraft.description}
                onChange={(e) => setEventDraft((p) => ({ ...p, description: e.target.value }))}
                placeholder="Short summary"
              />
            </div>

            <div className="grid grid-cols-[1fr_80px] gap-2.5">
              <div>
                <FieldLabel>Link URL</FieldLabel>
                <TextInput
                  value={eventDraft.link_url}
                  onChange={(e) => setEventDraft((p) => ({ ...p, link_url: e.target.value }))}
                  placeholder="https://..."
                />
              </div>
              <div>
                <FieldLabel>Order</FieldLabel>
                <TextInput
                  type="number"
                  value={eventDraft.sort_order}
                  onChange={(e) => setEventDraft((p) => ({ ...p, sort_order: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-stone-600">
                <input
                  type="checkbox"
                  checked={eventDraft.is_active}
                  onChange={(e) => setEventDraft((p) => ({ ...p, is_active: e.target.checked }))}
                  className="h-3.5 w-3.5 rounded border-stone-300"
                />
                Active
              </label>

              <button
                type="submit"
                disabled={savingEvent}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-black px-3.5 py-2 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
              >
                {savingEvent ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                {editingEventId ? 'Save' : 'Add'}
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
};