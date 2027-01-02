import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { getPublicStoreSettings } from '../services/storeSettings';

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asOptionalText(value: unknown): string | null {
  const text = asText(value);
  return text ? text : null;
}

function asSortOrder(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function asBool(value: unknown, fallback = true): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

function isMissingTable(error: any, table: string): boolean {
  const msg = String(error?.message || '');
  return new RegExp(table, 'i').test(msg) && /relation|does not exist|schema cache/i.test(msg);
}

const ALLOWED_ANNOUNCEMENT_ICONS = ['none', 'truck', 'qrcode', 'sparkles', 'tag', 'megaphone'];

function asAnnouncementIcon(value: unknown): string {
  const icon = asText(value).toLowerCase();
  return ALLOWED_ANNOUNCEMENT_ICONS.includes(icon) ? icon : 'none';
}

function asOptionalSafeLink(value: unknown): string | null {
  const text = asText(value);
  if (!text) return null;
  if (text.startsWith('/') || /^https?:\/\//i.test(text)) return text;
  return null;
}

export async function getHomeContent(_req: Request, res: Response) {
  try {
    const [heroRes, eventRes, announceRes, storeSettings] = await Promise.all([
      supabaseAdmin
        .from('hero_slides')
        .select('id, desktop_image_url, mobile_image_url, primary_to, sort_order, is_active')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('event_slides')
        .select('id, image_url, alt_text, link_url, title, description, date, sort_order, is_active')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('announcement_items')
        .select('id, text, text_km, icon, link_url, sort_order, is_active, updated_at')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      getPublicStoreSettings(),
    ]);

    const announcementMissing = Boolean(
      announceRes.error && isMissingTable(announceRes.error, 'announcement_items')
    );
    if (announceRes.error && !announcementMissing) {
      throw new Error(announceRes.error.message);
    }

    // If migrations haven't been applied yet, return empty arrays so the client falls back.
    if (heroRes.error && isMissingTable(heroRes.error, 'hero_slides')) {
      return res.json({
        success: true,
        data: {
          hero_slides: [],
          event_slides: [],
          store_settings: storeSettings,
          ...(announcementMissing ? {} : { announcement_items: announceRes.data || [] }),
        },
      });
    }
    if (eventRes.error && isMissingTable(eventRes.error, 'event_slides')) {
      return res.json({
        success: true,
        data: {
          hero_slides: heroRes.data || [],
          event_slides: [],
          store_settings: storeSettings,
          ...(announcementMissing ? {} : { announcement_items: announceRes.data || [] }),
        },
      });
    }
    if (heroRes.error) throw new Error(heroRes.error.message);
    if (eventRes.error) throw new Error(eventRes.error.message);

    return res.json({
      success: true,
      data: {
        hero_slides: heroRes.data || [],
        event_slides: eventRes.data || [],
        store_settings: storeSettings,
        ...(announcementMissing ? {} : { announcement_items: announceRes.data || [] }),
      },
    });
  } catch (err: any) {
    console.error('Get home content error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

// -------------------- Admin: Hero slides --------------------

export async function listAdminHeroSlides(_req: AuthenticatedRequest, res: Response) {
  try {
    const { data, error } = await supabaseAdmin
      .from('hero_slides')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return res.json({ success: true, data: data || [] });
  } catch (err: any) {
    console.error('List hero slides error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function createHeroSlide(req: AuthenticatedRequest, res: Response) {
  try {
    const desktop_image_url = asText(req.body?.desktop_image_url);
    const mobile_image_url = asOptionalText(req.body?.mobile_image_url);
    const primary_to = asOptionalText(req.body?.primary_to);
    const sort_order = asSortOrder(req.body?.sort_order, 0);
    const is_active = asBool(req.body?.is_active, true);

    if (!desktop_image_url) {
      return res.status(400).json({ success: false, message: 'desktop_image_url is required' });
    }

    const { data, error } = await supabaseAdmin
      .from('hero_slides')
      .insert({ desktop_image_url, mobile_image_url, primary_to, sort_order, is_active })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return res.status(201).json({ success: true, data });
  } catch (err: any) {
    console.error('Create hero slide error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateHeroSlide(req: AuthenticatedRequest, res: Response) {
  try {
    const { id } = req.params;
    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (req.body?.desktop_image_url !== undefined) {
      const value = asText(req.body.desktop_image_url);
      if (!value) return res.status(400).json({ success: false, message: 'desktop_image_url cannot be empty' });
      payload.desktop_image_url = value;
    }
    if (req.body?.mobile_image_url !== undefined) payload.mobile_image_url = asOptionalText(req.body.mobile_image_url);
    if (req.body?.primary_to !== undefined) payload.primary_to = asOptionalText(req.body.primary_to);
    if (req.body?.sort_order !== undefined) payload.sort_order = asSortOrder(req.body.sort_order, 0);
    if (req.body?.is_active !== undefined) payload.is_active = asBool(req.body.is_active, true);

    const { data, error } = await supabaseAdmin
      .from('hero_slides')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return res.json({ success: true, data });
  } catch (err: any) {
    console.error('Update hero slide error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteHeroSlide(req: AuthenticatedRequest, res: Response) {
  try {
    const { id } = req.params;
    const { error } = await supabaseAdmin.from('hero_slides').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return res.json({ success: true, data: { id } });
  } catch (err: any) {
    console.error('Delete hero slide error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

// -------------------- Admin: Event slides --------------------

export async function listAdminEventSlides(_req: AuthenticatedRequest, res: Response) {
  try {
    const { data, error } = await supabaseAdmin
      .from('event_slides')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return res.json({ success: true, data: data || [] });
  } catch (err: any) {
    console.error('List event slides error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function createEventSlide(req: AuthenticatedRequest, res: Response) {
  try {
    const image_url = asText(req.body?.image_url);
    const alt_text = asOptionalText(req.body?.alt_text);
    const link_url = asOptionalText(req.body?.link_url);
    const title = asOptionalText(req.body?.title);
    const description = asOptionalText(req.body?.description);
    const date = asOptionalText(req.body?.date);
    const sort_order = asSortOrder(req.body?.sort_order, 0);
    const is_active = asBool(req.body?.is_active, true);

    if (!image_url) {
      return res.status(400).json({ success: false, message: 'image_url is required' });
    }

    const { data, error } = await supabaseAdmin
      .from('event_slides')
      .insert({ image_url, alt_text, link_url, title, description, date, sort_order, is_active })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return res.status(201).json({ success: true, data });
  } catch (err: any) {
    console.error('Create event slide error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateEventSlide(req: AuthenticatedRequest, res: Response) {
  try {
    const { id } = req.params;
    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (req.body?.image_url !== undefined) {
      const value = asText(req.body.image_url);
      if (!value) return res.status(400).json({ success: false, message: 'image_url cannot be empty' });
      payload.image_url = value;
    }
    if (req.body?.alt_text !== undefined) payload.alt_text = asOptionalText(req.body.alt_text);
    if (req.body?.link_url !== undefined) payload.link_url = asOptionalText(req.body.link_url);
    if (req.body?.title !== undefined) payload.title = asOptionalText(req.body.title);
    if (req.body?.description !== undefined) payload.description = asOptionalText(req.body.description);
    if (req.body?.date !== undefined) payload.date = asOptionalText(req.body.date);
    if (req.body?.sort_order !== undefined) payload.sort_order = asSortOrder(req.body.sort_order, 0);
    if (req.body?.is_active !== undefined) payload.is_active = asBool(req.body.is_active, true);

    const { data, error } = await supabaseAdmin
      .from('event_slides')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return res.json({ success: true, data });
  } catch (err: any) {
    console.error('Update event slide error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteEventSlide(req: AuthenticatedRequest, res: Response) {
  try {
    const { id } = req.params;
    const { error } = await supabaseAdmin.from('event_slides').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return res.json({ success: true, data: { id } });
  } catch (err: any) {
    console.error('Delete event slide error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

// -------------------- Admin: Top announcement bar items --------------------

export async function listAdminAnnouncementItems(_req: AuthenticatedRequest, res: Response) {
  try {
    const { data, error } = await supabaseAdmin
      .from('announcement_items')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return res.json({ success: true, data: data || [] });
  } catch (err: any) {
    console.error('List announcement items error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function createAnnouncementItem(req: AuthenticatedRequest, res: Response) {
  try {
    const text = asText(req.body?.text);
    const text_km = asOptionalText(req.body?.text_km);
    const icon = asAnnouncementIcon(req.body?.icon);
    const link_url = asOptionalSafeLink(req.body?.link_url);
    const sort_order = asSortOrder(req.body?.sort_order, 0);
    const is_active = asBool(req.body?.is_active, true);

    if (!text) {
      return res.status(400).json({ success: false, message: 'text is required' });
    }
    if (req.body?.link_url && asText(req.body.link_url) && !link_url) {
      return res.status(400).json({
        success: false,
        message: 'link_url must start with "/" or "http://" / "https://"',
      });
    }

    const { data, error } = await supabaseAdmin
      .from('announcement_items')
      .insert({ text, text_km, icon, link_url, sort_order, is_active })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return res.status(201).json({ success: true, data });
  } catch (err: any) {
    console.error('Create announcement item error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateAnnouncementItem(req: AuthenticatedRequest, res: Response) {
  try {
    const { id } = req.params;
    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (req.body?.text !== undefined) {
      const value = asText(req.body.text);
      if (!value) {
        return res.status(400).json({ success: false, message: 'text cannot be empty' });
      }
      payload.text = value;
    }
    if (req.body?.text_km !== undefined) payload.text_km = asOptionalText(req.body.text_km);
    if (req.body?.icon !== undefined) payload.icon = asAnnouncementIcon(req.body.icon);
    if (req.body?.link_url !== undefined) {
      const rawLink = asText(req.body.link_url);
      const safeLink = asOptionalSafeLink(rawLink);
      if (rawLink && !safeLink) {
        return res.status(400).json({
          success: false,
          message: 'link_url must start with "/" or "http://" / "https://"',
        });
      }
      payload.link_url = safeLink;
    }
    if (req.body?.sort_order !== undefined) payload.sort_order = asSortOrder(req.body.sort_order, 0);
    if (req.body?.is_active !== undefined) payload.is_active = asBool(req.body.is_active, true);

    const { data, error } = await supabaseAdmin
      .from('announcement_items')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return res.json({ success: true, data });
  } catch (err: any) {
    console.error('Update announcement item error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteAnnouncementItem(req: AuthenticatedRequest, res: Response) {
  try {
    const { id } = req.params;
    const { error } = await supabaseAdmin.from('announcement_items').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return res.json({ success: true, data: { id } });
  } catch (err: any) {
    console.error('Delete announcement item error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
