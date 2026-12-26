import React, { useCallback, useEffect, useState } from 'react';
import {
  ImagePlus,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  QrCode,
  Save,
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

const ANNOUNCEMENT_ICON_OPTIONS: Array<{
  value: AdminAnnouncementItem['icon'];
  label: string;
}> = [
  { value: 'none', label: 'No icon' },
  { value: 'truck', label: 'Truck (Delivery)' },
  { value: 'qrcode', label: 'QR Code (Payment)' },
  { value: 'sparkles', label: 'Sparkles (Promo)' },
  { value: 'tag', label: 'Tag (Sale)' },
  { value: 'megaphone', label: 'Megaphone (News)' },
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

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="block text-[11px] font-bold text-stone-600">{children}</label>;
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-brand-black focus:border-brand-black focus:outline-none ${props.className || ''}`}
    />
  );
}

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
            error: err?.message || 'Failed to load top announcement bar items.',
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
      if (showLoader) {
        setError(err?.message || 'Failed to load home content.');
      }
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
    const setUploading = field === 'desktop_image_url' ? setUploadingHeroDesktop : setUploadingHeroMobile;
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
        const updated = await adminFetch<AdminHeroSlide>(`/admin/home/hero-slides/${editingHeroId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setHeroSlides((prev) => prev.map((s) => (s.id === updated.id ? updated : s)).sort((a, b) => a.sort_order - b.sort_order));
        showToast('Hero slide updated.');
      } else {
        const created = await adminFetch<AdminHeroSlide>('/admin/home/hero-slides', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setHeroSlides((prev) => [...prev, created].sort((a, b) => a.sort_order - b.sort_order));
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
        const updated = await adminFetch<AdminEventSlide>(`/admin/home/event-slides/${editingEventId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setEventSlides((prev) => prev.map((s) => (s.id === updated.id ? updated : s)).sort((a, b) => a.sort_order - b.sort_order));
        showToast('Event slide updated.');
      } else {
        const created = await adminFetch<AdminEventSlide>('/admin/home/event-slides', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setEventSlides((prev) => [...prev, created].sort((a, b) => a.sort_order - b.sort_order));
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-brand-black">Home Content</h1>
        <p className="mt-1 text-sm text-stone-500">
          Manage the top announcement bar, Hero Carousel, and Upcoming Event carousel slides.
        </p>
      </div>

      {/* Top announcement bar */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-base font-black text-brand-black">Top Announcement Bar</h2>
          <p className="mt-0.5 text-xs text-stone-500">
            Messages displayed in the black bar above the navigation header. Visitors can dismiss the bar with the close button. Hide or delete all items to turn it off.
          </p>
        </div>

        {/* Live preview */}
        {(() => {
          const activePreview = announcementItems.filter((item) => item.is_active);
          if (activePreview.length === 0) return null;
          return (
            <div className="mt-4 overflow-hidden rounded-xl bg-brand-black text-white">
              <div className="relative flex items-center justify-center gap-3 overflow-x-auto whitespace-nowrap px-9 py-2 text-[10px] font-semibold tracking-wide sm:text-[11px]">
                {activePreview.map((item, idx) => (
                  <React.Fragment key={item.id}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="shrink-0 text-brand-volt">
                        •
                      </span>
                    )}
                    <span className="inline-flex shrink-0 items-center gap-1.5">
                      {renderAnnouncementIcon(item.icon, idx)}
                      {item.text}
                    </span>
                  </React.Fragment>
                ))}
                <span
                  aria-hidden="true"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400"
                >
                  <X className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          );
        })()}

        {announcementError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800"
          >
            {announcementError}
          </div>
        )}

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="space-y-3">
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-stone-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading...
              </div>
            ) : announcementItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-4 text-xs text-stone-500">
                No announcement items yet. Add one to show the top bar on the storefront.
              </div>
            ) : (
              announcementItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-brand-black">
                        Order: {item.sort_order}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          item.is_active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-stone-100 text-stone-500'
                        }`}
                      >
                        {item.is_active ? 'Active' : 'Hidden'}
                      </span>
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-600">
                        Icon: {item.icon}
                      </span>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-brand-black">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-brand-black">
                        {renderAnnouncementIcon(item.icon, idx) || (
                          <span className="h-1.5 w-1.5 rounded-full bg-brand-volt" />
                        )}
                      </span>
                      <span className="truncate">{item.text}</span>
                    </p>
                    {item.text_km && (
                      <p className="mt-0.5 truncate text-[11px] text-stone-500">{item.text_km}</p>
                    )}
                    {item.link_url && (
                      <p className="mt-0.5 truncate text-[11px] text-stone-400">
                        Link: {item.link_url}
                      </p>
                    )}
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => startEditAnnouncement(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-50"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteAnnouncement(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={saveAnnouncement}
            className="rounded-xl border border-stone-200 bg-stone-50/60 p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-brand-black">
                {editingAnnouncementId ? 'Edit Announcement' : 'Add Announcement'}
              </h3>
              {editingAnnouncementId && (
                <button
                  type="button"
                  onClick={resetAnnouncementForm}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500 hover:text-brand-black"
                >
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              )}
            </div>

            <div className="mt-3 space-y-3">
              <div>
                <FieldLabel>Message (English) *</FieldLabel>
                <TextInput
                  required
                  value={announcementDraft.text}
                  onChange={(e) =>
                    setAnnouncementDraft((p) => ({ ...p, text: e.target.value }))
                  }
                  placeholder="Flat $2.00 delivery across Cambodia"
                />
              </div>

              <div>
                <FieldLabel>Message (Khmer, optional)</FieldLabel>
                <TextInput
                  value={announcementDraft.text_km}
                  onChange={(e) =>
                    setAnnouncementDraft((p) => ({ ...p, text_km: e.target.value }))
                  }
                  placeholder="ថ្លៃដឹកជញ្ជូនថេរ $2.00 ពាសពេញកម្ពុជា"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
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
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-brand-black focus:border-brand-black focus:outline-none"
                  >
                    {ANNOUNCEMENT_ICON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <FieldLabel>Sort order</FieldLabel>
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
                <FieldLabel>Click link URL (optional)</FieldLabel>
                <TextInput
                  value={announcementDraft.link_url}
                  onChange={(e) =>
                    setAnnouncementDraft((p) => ({ ...p, link_url: e.target.value }))
                  }
                  placeholder="/catalog or https://..."
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-700">
                <input
                  type="checkbox"
                  checked={announcementDraft.is_active}
                  onChange={(e) =>
                    setAnnouncementDraft((p) => ({ ...p, is_active: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-stone-300"
                />
                Active
              </label>

              <div>
                <button
                  type="submit"
                  disabled={savingAnnouncement}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
                >
                  {savingAnnouncement ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : editingAnnouncementId ? (
                    <Save className="h-4 w-4" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  {savingAnnouncement
                    ? 'Saving...'
                    : editingAnnouncementId
                      ? 'Save changes'
                      : 'Add item'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
          <p className="font-bold">Could not load home content</p>
          <p className="mt-1 text-xs">{error}</p>
          <button type="button" onClick={() => void load()} className="mt-3 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-50">
            Retry
          </button>
        </div>
      )}

      {/* Hero slides */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-brand-black">Hero Carousel</h2>
            <p className="mt-0.5 text-xs text-stone-500">Desktop image is required. Mobile image is optional (falls back to desktop).</p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="space-y-3">
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-stone-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading...</div>
            ) : heroSlides.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-4 text-xs text-stone-500">
                No hero slides yet. Add one to show the hero carousel on the homepage.
              </div>
            ) : (
              heroSlides.map((slide) => (
                <div key={slide.id} className="flex gap-3 rounded-xl border border-stone-200 p-3">
                  <img src={slide.desktop_image_url} alt="" className="h-20 w-32 shrink-0 rounded-lg bg-stone-100 object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-brand-black">Order: {slide.sort_order}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${slide.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>
                        {slide.is_active ? 'Active' : 'Hidden'}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-stone-500">{slide.desktop_image_url}</p>
                    {slide.mobile_image_url && <p className="truncate text-[11px] text-stone-400">Mobile: {slide.mobile_image_url}</p>}
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => startEditHero(slide)} className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-50">
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button type="button" onClick={() => void deleteHero(slide.id)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-50">
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={saveHero} className="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-brand-black">{editingHeroId ? 'Edit Hero Slide' : 'Add Hero Slide'}</h3>
              {editingHeroId && (
                <button type="button" onClick={resetHeroForm} className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500 hover:text-brand-black">
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              )}
            </div>

            <div className="mt-3 space-y-3">
              <div>
                <FieldLabel>Desktop image URL *</FieldLabel>
                <TextInput value={heroDraft.desktop_image_url} onChange={(e) => setHeroDraft((p) => ({ ...p, desktop_image_url: e.target.value }))} placeholder="https://... or upload" />
                <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-50">
                  {uploadingHeroDesktop ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                  {uploadingHeroDesktop ? 'Uploading...' : 'Upload desktop image'}
                  <input type="file" accept="image/*" className="hidden" disabled={uploadingHeroDesktop} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void handleHeroUpload(f, 'desktop_image_url'); }} />
                </label>
              </div>

              <div>
                <FieldLabel>Mobile image URL (optional)</FieldLabel>
                <TextInput value={heroDraft.mobile_image_url} onChange={(e) => setHeroDraft((p) => ({ ...p, mobile_image_url: e.target.value }))} placeholder="https://... or upload" />
                <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-50">
                  {uploadingHeroMobile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                  {uploadingHeroMobile ? 'Uploading...' : 'Upload mobile image'}
                  <input type="file" accept="image/*" className="hidden" disabled={uploadingHeroMobile} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void handleHeroUpload(f, 'mobile_image_url'); }} />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel>Sort order</FieldLabel>
                  <TextInput type="number" value={heroDraft.sort_order} onChange={(e) => setHeroDraft((p) => ({ ...p, sort_order: e.target.value }))} />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-700">
                    <input type="checkbox" checked={heroDraft.is_active} onChange={(e) => setHeroDraft((p) => ({ ...p, is_active: e.target.checked }))} className="h-4 w-4 rounded border-stone-300" />
                    Active
                  </label>
                </div>
              </div>

              <div>
                <FieldLabel>Click link URL (optional)</FieldLabel>
                <TextInput value={heroDraft.primary_to} onChange={(e) => setHeroDraft((p) => ({ ...p, primary_to: e.target.value }))} placeholder="https://... or /catalog?department=APPAREL" />
                <p className="mt-1 text-[10px] text-stone-400">Clicking the hero image opens this link. Leave blank to disable.</p>
              </div>

              <button type="submit" disabled={savingHero} className="inline-flex items-center gap-2 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50">
                {savingHero ? <Loader2 className="h-4 w-4 animate-spin" /> : editingHeroId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {savingHero ? 'Saving...' : editingHeroId ? 'Save changes' : 'Add slide'}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Event slides */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-base font-black text-brand-black">Upcoming Event Carousel</h2>
          <p className="mt-0.5 text-xs text-stone-500">Slides for the upcoming event card on the home page. Clicking the card opens its event link.</p>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="space-y-3">
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-stone-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading...</div>
            ) : eventSlides.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-4 text-xs text-stone-500">
                No event slides yet. Add one to show the upcoming event card on the homepage.
              </div>
            ) : (
              eventSlides.map((slide) => (
                <div key={slide.id} className="flex gap-3 rounded-xl border border-stone-200 p-3">
                  <img src={slide.image_url} alt="" className="h-20 w-32 shrink-0 rounded-lg bg-stone-100 object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-brand-black">Order: {slide.sort_order}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${slide.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>
                        {slide.is_active ? 'Active' : 'Hidden'}
                      </span>
                    </div>
                    {slide.title && <p className="mt-1 truncate text-xs font-extrabold text-brand-black">{slide.title}</p>}
                    {slide.date && <p className="truncate text-[11px] font-bold text-brand-orange">{formatEventSchedule(slide.date)}</p>}
                    {slide.description && <p className="truncate text-[11px] text-stone-500">{slide.description}</p>}
                    <p className="mt-1 truncate text-[11px] text-stone-500">{slide.image_url}</p>
                    {slide.alt_text && <p className="truncate text-[11px] text-stone-400">Alt: {slide.alt_text}</p>}
                    {slide.link_url && <p className="truncate text-[11px] text-stone-400">Link: {slide.link_url}</p>}
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => startEditEvent(slide)} className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-50">
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button type="button" onClick={() => void deleteEvent(slide.id)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-50">
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={saveEvent} className="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-brand-black">{editingEventId ? 'Edit Event Slide' : 'Add Event Slide'}</h3>
              {editingEventId && (
                <button type="button" onClick={resetEventForm} className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500 hover:text-brand-black">
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              )}
            </div>

            <div className="mt-3 space-y-3">
              <div>
                <FieldLabel>Image URL *</FieldLabel>
                <TextInput value={eventDraft.image_url} onChange={(e) => setEventDraft((p) => ({ ...p, image_url: e.target.value }))} placeholder="https://... or upload" />
                <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-50">
                  {uploadingEvent ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                  {uploadingEvent ? 'Uploading...' : 'Upload image'}
                  <input type="file" accept="image/*" className="hidden" disabled={uploadingEvent} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void handleEventUpload(f); }} />
                </label>
              </div>

              <div>
                <FieldLabel>Event title (optional)</FieldLabel>
                <TextInput value={eventDraft.title} onChange={(e) => setEventDraft((p) => ({ ...p, title: e.target.value }))} placeholder="Phnom Penh Morning Run Series" />
              </div>

              <div>
                <FieldLabel>Event schedule (optional)</FieldLabel>
                <TextInput
                  type="datetime-local"
                  value={eventDraft.date}
                  onChange={(e) => setEventDraft((p) => ({ ...p, date: e.target.value }))}
                />
                <p className="mt-1 text-[10px] text-stone-400">Select the event date and time from the schedule picker.</p>
              </div>

              <div>
                <FieldLabel>Description (optional, shown on hover)</FieldLabel>
                <textarea
                  value={eventDraft.description}
                  onChange={(e) => setEventDraft((p) => ({ ...p, description: e.target.value }))}
                  placeholder="5K · 10K · 21K · Riverside"
                  rows={2}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-brand-black focus:border-brand-black focus:outline-none"
                />
              </div>

              <div>
                <FieldLabel>Alt text (optional)</FieldLabel>
                <TextInput value={eventDraft.alt_text} onChange={(e) => setEventDraft((p) => ({ ...p, alt_text: e.target.value }))} placeholder="Upcoming run event" />
              </div>

              <div>
                <FieldLabel>Event link URL (optional)</FieldLabel>
                <TextInput value={eventDraft.link_url} onChange={(e) => setEventDraft((p) => ({ ...p, link_url: e.target.value }))} placeholder="https://... or /catalog" />
                <p className="mt-1 text-[10px] text-stone-400">Clicking anywhere on the event card opens this link. Leave blank to disable.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel>Sort order</FieldLabel>
                  <TextInput type="number" value={eventDraft.sort_order} onChange={(e) => setEventDraft((p) => ({ ...p, sort_order: e.target.value }))} />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-700">
                    <input type="checkbox" checked={eventDraft.is_active} onChange={(e) => setEventDraft((p) => ({ ...p, is_active: e.target.checked }))} className="h-4 w-4 rounded border-stone-300" />
                    Active
                  </label>
                </div>
              </div>

              <button type="submit" disabled={savingEvent} className="inline-flex items-center gap-2 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50">
                {savingEvent ? <Loader2 className="h-4 w-4 animate-spin" /> : editingEventId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {savingEvent ? 'Saving...' : editingEventId ? 'Save changes' : 'Add slide'}
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
};
