import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  Search,
  Trash2,
} from 'lucide-react';
import { SelectedLocation } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface GoogleMapLocationPickerProps {
  value: SelectedLocation;
  onChange: (next: SelectedLocation) => void;
}

const DEFAULT_CENTER = { lat: 11.5564, lng: 104.9282 }; // Phnom Penh, Cambodia
const GOOGLE_MAPS_API_KEY = String(
  (import.meta as ImportMeta & { env: { VITE_GOOGLE_MAPS_API_KEY?: string } }).env
    ?.VITE_GOOGLE_MAPS_API_KEY || ''
).trim();

const GOOGLE_MAPS_SCRIPT_ID = 'google-maps-js-api-script';

declare global {
  interface Window {
    google?: any;
  }
}

export function buildGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

function isValidCoordPair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function isAllowedGoogleMapsUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'maps.app.goo.gl' ||
      host === 'goo.gl' ||
      host === 'maps.google.com' ||
      host === 'www.google.com' ||
      host === 'google.com' ||
      host.endsWith('.google.com')
    );
  } catch {
    return false;
  }
}

export function parseGoogleMapsInput(
  raw: string
): { lat: number | null; lng: number | null; mapUrl: string } | null {
  const input = raw.trim();
  if (!input) return null;

  // Raw coordinates: "11.5564, 104.9282" or "11.5564 104.9282"
  const rawCoordMatch = input.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (rawCoordMatch) {
    const lat = Number(rawCoordMatch[1]);
    const lng = Number(rawCoordMatch[2]);
    if (isValidCoordPair(lat, lng)) {
      return { lat, lng, mapUrl: buildGoogleMapsUrl(lat, lng) };
    }
    return null;
  }

  if (!isAllowedGoogleMapsUrl(input)) {
    return null;
  }

  // Extract coordinates from common Google Maps URL patterns
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|center)=(-?\d+(?:\.\d+)?)(?:%2C|,)\s*(-?\d+(?:\.\d+)?)/i,
  ];

  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (isValidCoordPair(lat, lng)) {
        return { lat, lng, mapUrl: input };
      }
    }
  }

  // Valid short/share Google Maps URL without embedded coordinates
  return { lat: null, lng: null, mapUrl: input };
}

function loadGoogleMapsScript(apiKey: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.maps) {
      resolve();
      return;
    }

    const existing = document.getElementById(GOOGLE_MAPS_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Google Maps failed to load')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.id = GOOGLE_MAPS_SCRIPT_ID;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.maps) {
        resolve();
      } else {
        reject(new Error('Google Maps API unavailable after load'));
      }
    };
    script.onerror = () => reject(new Error('Google Maps failed to load'));
    document.head.appendChild(script);
  });
}

export const GoogleMapLocationPicker: React.FC<GoogleMapLocationPickerProps> = ({
  value,
  onChange,
}) => {
  const { t } = useLanguage();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const geocoderRef = useRef<any>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const [mapsReady, setMapsReady] = useState(false);
  const [mapsLoading, setMapsLoading] = useState(Boolean(GOOGLE_MAPS_API_KEY));
  const [mapsFailed, setMapsFailed] = useState(false);

  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const hasCoords =
    typeof value.lat === 'number' &&
    typeof value.lng === 'number' &&
    Number.isFinite(value.lat) &&
    Number.isFinite(value.lng);

  const hasLocation = hasCoords || Boolean(value.mapUrl);
  const useInteractiveMap = Boolean(GOOGLE_MAPS_API_KEY) && !mapsFailed;

  const reverseGeocodeAndEmit = useCallback((lat: number, lng: number) => {
    const mapUrl = buildGoogleMapsUrl(lat, lng);
    const baseUpdate: SelectedLocation = {
      address: valueRef.current.address,
      lat,
      lng,
      mapUrl,
    };
    onChangeRef.current(baseUpdate);

    if (!geocoderRef.current) return;
    geocoderRef.current.geocode({ location: { lat, lng } }, (results: any, status: string) => {
      if (status === 'OK' && Array.isArray(results) && results[0]?.formatted_address) {
        onChangeRef.current({
          address: results[0].formatted_address,
          lat,
          lng,
          mapUrl,
        });
      }
    });
  }, []);

  const placePin = useCallback(
    (lat: number, lng: number, shouldPan = true) => {
      const maps = window.google?.maps;
      const map = mapRef.current;
      if (!maps || !map) return;

      const pos = { lat, lng };
      if (!markerRef.current) {
        const marker = new maps.Marker({
          position: pos,
          map,
          draggable: true,
        });
        marker.addListener('dragend', () => {
          const updated = marker.getPosition();
          if (!updated) return;
          reverseGeocodeAndEmit(updated.lat(), updated.lng());
        });
        markerRef.current = marker;
      } else {
        markerRef.current.setPosition(pos);
        markerRef.current.setMap(map);
      }

      if (shouldPan) {
        map.panTo(pos);
        if ((map.getZoom() || 0) < 15) {
          map.setZoom(16);
        }
      }
    },
    [reverseGeocodeAndEmit]
  );

  // Load Google Maps JS API if key is configured
  useEffect(() => {
    if (!GOOGLE_MAPS_API_KEY) {
      setMapsLoading(false);
      return;
    }

    let cancelled = false;
    setMapsLoading(true);
    setMapsFailed(false);

    loadGoogleMapsScript(GOOGLE_MAPS_API_KEY)
      .then(() => {
        if (!cancelled) {
          setMapsReady(true);
          setMapsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMapsFailed(true);
          setMapsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Initialize interactive map instance
  useEffect(() => {
    if (!mapsReady || !mapContainerRef.current || mapRef.current) return;

    const maps = window.google?.maps;
    if (!maps) return;

    const initialCenter =
      typeof valueRef.current.lat === 'number' && typeof valueRef.current.lng === 'number'
        ? { lat: valueRef.current.lat, lng: valueRef.current.lng }
        : DEFAULT_CENTER;

    const map = new maps.Map(mapContainerRef.current, {
      center: initialCenter,
      zoom: typeof valueRef.current.lat === 'number' ? 16 : 12,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
    });

    geocoderRef.current = new maps.Geocoder();
    mapRef.current = map;

    if (typeof valueRef.current.lat === 'number' && typeof valueRef.current.lng === 'number') {
      placePin(valueRef.current.lat, valueRef.current.lng, false);
    }

    map.addListener('click', (event: any) => {
      const lat = event?.latLng?.lat?.();
      const lng = event?.latLng?.lng?.();
      if (typeof lat !== 'number' || typeof lng !== 'number') return;
      setFeedbackError(null);
      placePin(lat, lng, false);
      reverseGeocodeAndEmit(lat, lng);
    });

    if (searchInputRef.current && maps.places?.Autocomplete) {
      const autocomplete = new maps.places.Autocomplete(searchInputRef.current, {
        componentRestrictions: { country: 'kh' },
        fields: ['geometry', 'formatted_address', 'name'],
      });

      autocomplete.addListener('place_changed', () => {
        const place = autocomplete.getPlace();
        const loc = place?.geometry?.location;
        if (!loc) return;
        const lat = loc.lat();
        const lng = loc.lng();
        const formattedAddress =
          place.formatted_address || place.name || valueRef.current.address;
        setFeedbackError(null);
        placePin(lat, lng, true);
        onChangeRef.current({
          address: formattedAddress,
          lat,
          lng,
          mapUrl: buildGoogleMapsUrl(lat, lng),
        });
      });
    }
  }, [mapsReady, placePin, reverseGeocodeAndEmit]);

  // Keep marker synced if cleared externally
  useEffect(() => {
    if (!hasCoords && markerRef.current) {
      markerRef.current.setMap(null);
    }
  }, [hasCoords]);

  const handleUseCurrentLocation = () => {
    setFeedbackError(null);
    if (!navigator.geolocation) {
      setFeedbackError(t('checkout.locationError'));
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setLocating(false);

        if (mapsReady && mapRef.current) {
          placePin(lat, lng, true);
          reverseGeocodeAndEmit(lat, lng);
        } else {
          onChange({
            address: value.address,
            lat,
            lng,
            mapUrl: buildGoogleMapsUrl(lat, lng),
          });
        }
      },
      () => {
        setLocating(false);
        setFeedbackError(t('checkout.locationError'));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSearchAddress = () => {
    const query = searchQuery.trim();
    if (!query || !geocoderRef.current) return;

    setSearching(true);
    setFeedbackError(null);
    geocoderRef.current.geocode(
      { address: query, region: 'kh' },
      (results: any, status: string) => {
        setSearching(false);
        if (status === 'OK' && Array.isArray(results) && results[0]?.geometry?.location) {
          const result = results[0];
          const lat = result.geometry.location.lat();
          const lng = result.geometry.location.lng();
          placePin(lat, lng, true);
          onChange({
            address: result.formatted_address || query,
            lat,
            lng,
            mapUrl: buildGoogleMapsUrl(lat, lng),
          });
        } else {
          setFeedbackError(t('checkout.mapSearchNotFound'));
        }
      }
    );
  };

  const handleApplyLink = () => {
    setFeedbackError(null);
    const parsed = parseGoogleMapsInput(linkInput);
    if (!parsed) {
      setFeedbackError(t('checkout.invalidMapLink'));
      return;
    }

    onChange({
      address: value.address,
      lat: parsed.lat,
      lng: parsed.lng,
      mapUrl: parsed.mapUrl,
    });
    setLinkInput('');
  };

  const handleClear = () => {
    setFeedbackError(null);
    if (markerRef.current) {
      markerRef.current.setMap(null);
    }
    onChange({
      address: value.address,
      lat: null,
      lng: null,
      mapUrl: null,
    });
  };

  const embedQuery = hasCoords
    ? `${value.lat},${value.lng}`
    : `${DEFAULT_CENTER.lat},${DEFAULT_CENTER.lng}`;
  const embedZoom = hasCoords ? 15 : 12;
  const embedSrc = `https://maps.google.com/maps?q=${encodeURIComponent(
    embedQuery
  )}&z=${embedZoom}&output=embed`;

  const resolvedMapUrl =
    value.mapUrl || (hasCoords ? buildGoogleMapsUrl(value.lat as number, value.lng as number) : null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-stone-700">{t('checkout.mapLocation')} *</span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 transition hover:border-brand-black hover:text-brand-black disabled:opacity-50"
          >
            {locating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Crosshair className="h-3.5 w-3.5" />
            )}
            {locating ? t('checkout.locating') : t('checkout.useMyLocation')}
          </button>
          <a
            href={resolvedMapUrl || `https://www.google.com/maps/@${DEFAULT_CENTER.lat},${DEFAULT_CENTER.lng},13z`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 transition hover:border-brand-black hover:text-brand-black"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {t('checkout.openGoogleMapsToPick')}
          </a>
        </div>
      </div>

      {useInteractiveMap ? (
        <div className="space-y-2.5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSearchAddress();
                  }
                }}
                placeholder={t('checkout.mapSearchPlaceholder')}
                className="w-full rounded-xl border border-stone-300 py-2 pl-9 pr-3 text-xs focus:border-brand-black focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleSearchAddress}
              disabled={searching || !searchQuery.trim()}
              className="shrink-0 rounded-xl bg-brand-black px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-slate disabled:opacity-50"
            >
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : t('checkout.mapSearchBtn')}
            </button>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
            <div ref={mapContainerRef} className="h-72 w-full sm:h-80" />
            {mapsLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-stone-100/90 text-xs font-semibold text-stone-600">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t('checkout.mapLoading')}
              </div>
            )}
          </div>
          <p className="text-[11px] text-stone-500">{t('checkout.mapPickHint')}</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
            <iframe
              title={t('checkout.mapLocation')}
              src={embedSrc}
              className="h-64 w-full border-0 sm:h-72"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
            <label
              className="flex items-center gap-1.5 text-[11px] font-bold text-stone-700"
              htmlFor="google-maps-link-input"
            >
              <Link2 className="h-3.5 w-3.5 text-stone-500" />
              {t('checkout.pasteMapLinkLabel')}
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="google-maps-link-input"
                type="text"
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyLink();
                  }
                }}
                placeholder={t('checkout.pasteMapLinkPlaceholder')}
                className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs focus:border-brand-black focus:outline-none"
              />
              <button
                type="button"
                onClick={handleApplyLink}
                disabled={!linkInput.trim()}
                className="shrink-0 rounded-lg bg-brand-black px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-slate disabled:opacity-50"
              >
                {t('checkout.applyMapLink')}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500">
              {mapsFailed ? t('checkout.mapLoadError') : t('checkout.mapNoKeyNotice')}
            </p>
          </div>
        </div>
      )}

      {feedbackError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
        >
          {feedbackError}
        </div>
      )}

      {hasLocation && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
          <div className="flex min-w-0 items-center gap-2 text-emerald-900">
            <MapPin className="h-4 w-4 shrink-0 text-emerald-700" />
            <div className="min-w-0">
              <span className="font-bold">{t('checkout.selectedPin')}</span>
              {hasCoords ? (
                <span className="ml-1.5 font-mono text-[11px] text-emerald-800">
                  {Number(value.lat).toFixed(5)}, {Number(value.lng).toFixed(5)}
                </span>
              ) : (
                <span className="ml-1.5 text-[11px] text-emerald-800">
                  {t('checkout.mapLinkSaved')}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {resolvedMapUrl && (
              <a
                href={resolvedMapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100"
              >
                <ExternalLink className="h-3 w-3" />
                {t('checkout.openInGoogleMaps')}
              </a>
            )}
            <button
              type="button"
              onClick={handleClear}
              aria-label={t('checkout.clearLocation')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-stone-500 transition hover:bg-white hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t('checkout.clearLocation')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
