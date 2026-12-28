import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, ExternalLink, MapPin } from 'lucide-react';
import { SelectedLocation } from '../types';

type Props = {
  value: SelectedLocation;
  onChange: (next: SelectedLocation) => void;
  label: string;
  hint: string;
  openMapLabel: string;
  useMyLocationLabel: string;
  locatingLabel: string;
  mapUnavailableLabel: string;
};

declare global {
  interface Window {
    google?: any;
    __kpGoogleMapsLoading?: Promise<void>;
  }
}

const DEFAULT_CENTER = { lat: 11.5564, lng: 104.9282 }; // Phnom Penh

function buildMapUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

function buildEmbedUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}&z=15&output=embed`;
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

function parseCoordsFromText(raw: string): { lat: number; lng: number } | null {
  const text = raw.trim();
  if (!text) return null;

  // Plain "lat, lng"
  const plain = text.match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (plain) {
    const lat = Number(plain[1]);
    const lng = Number(plain[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }

  // @lat,lng
  const at = text.match(/@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (at) {
    const lat = Number(at[1]);
    const lng = Number(at[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }

  // !3dlat!4dlng
  const d = text.match(/!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/);
  if (d) {
    const lat = Number(d[1]);
    const lng = Number(d[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }

  // q= / query= / ll=
  const q = text.match(/[?&](?:q|query|ll)=(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (q) {
    const lat = Number(q[1]);
    const lng = Number(q[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }

  try {
    const url = new URL(text);
    for (const key of ['q', 'query', 'll']) {
      const v = url.searchParams.get(key);
      if (!v) continue;
      const m = v.match(/^(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)$/);
      if (m) {
        const lat = Number(m[1]);
        const lng = Number(m[2]);
        if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
      }
    }
  } catch {
    // not a URL
  }

  return null;
}

let mapsPromise: Promise<void> | null = null;
function loadGoogleMaps(apiKey: string): Promise<void> {
  if (window.google?.maps) return Promise.resolve();
  if (mapsPromise) return mapsPromise;
  mapsPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-google-maps="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Google Maps failed to load')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.defer = true;
    script.dataset.googleMaps = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Google Maps failed to load'));
    document.head.appendChild(script);
  });
  return mapsPromise;
}

export const LocationPicker: React.FC<Props> = ({
  value,
  onChange,
  label,
  hint,
  openMapLabel,
  useMyLocationLabel,
  locatingLabel,
  mapUnavailableLabel,
}) => {
  const apiKey = (import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapObj = useRef<any>(null);
  const markerObj = useRef<any>(null);
  const geocodeTimer = useRef<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [linkInput, setLinkInput] = useState(value.mapUrl || '');
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
  }, [value, onChange]);

  const lat = typeof value.lat === 'number' ? value.lat : DEFAULT_CENTER.lat;
  const lng = typeof value.lng === 'number' ? value.lng : DEFAULT_CENTER.lng;
  const hasCoords = typeof value.lat === 'number' && typeof value.lng === 'number';

  useEffect(() => {
    // Keep input in sync when coords are set via map click / my-location.
    if (value.mapUrl && value.mapUrl !== linkInput) {
      setLinkInput(value.mapUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.mapUrl]);

  const applyCoords = (nextLat: number, nextLng: number, address?: string) => {
    const roundedLat = Number(nextLat.toFixed(6));
    const roundedLng = Number(nextLng.toFixed(6));
    const nextUrl = buildMapUrl(roundedLat, roundedLng);
    setLinkInput(nextUrl);
    onChangeRef.current({
      address: address ?? valueRef.current.address,
      lat: roundedLat,
      lng: roundedLng,
      mapUrl: nextUrl,
    });
  };

  const reverseGeocode = (nextLat: number, nextLng: number) => {
    if (!window.google?.maps?.Geocoder) return;
    if (geocodeTimer.current) window.clearTimeout(geocodeTimer.current);
    geocodeTimer.current = window.setTimeout(() => {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: nextLat, lng: nextLng } }, (results: any[], status: string) => {
        if (status === 'OK' && results?.[0]?.formatted_address) {
          const nextUrl = buildMapUrl(nextLat, nextLng);
          setLinkInput(nextUrl);
          onChangeRef.current({
            address: results[0].formatted_address,
            lat: Number(nextLat.toFixed(6)),
            lng: Number(nextLng.toFixed(6)),
            mapUrl: nextUrl,
          });
        }
      });
    }, 250);
  };

  const applyCoordsRef = useRef(applyCoords);
  const reverseGeocodeRef = useRef(reverseGeocode);
  useEffect(() => {
    applyCoordsRef.current = applyCoords;
    reverseGeocodeRef.current = reverseGeocode;
  });

  useEffect(() => {
    if (!apiKey || !mapRef.current) return;
    let cancelled = false;
    loadGoogleMaps(apiKey)
      .then(() => {
        if (cancelled || !mapRef.current || !window.google?.maps) return;
        const center = { lat, lng };
        if (!mapObj.current) {
          mapObj.current = new window.google.maps.Map(mapRef.current, {
            center,
            zoom: hasCoords ? 15 : 12,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
          });
          markerObj.current = new window.google.maps.Marker({
            position: center,
            map: mapObj.current,
            draggable: true,
          });
          mapObj.current.addListener('click', (e: any) => {
            if (!e.latLng) return;
            const nextLat = e.latLng.lat();
            const nextLng = e.latLng.lng();
            markerObj.current?.setPosition({ lat: nextLat, lng: nextLng });
            applyCoordsRef.current(nextLat, nextLng);
            reverseGeocodeRef.current(nextLat, nextLng);
          });
          markerObj.current.addListener('dragend', (e: any) => {
            if (!e.latLng) return;
            const nextLat = e.latLng.lat();
            const nextLng = e.latLng.lng();
            applyCoordsRef.current(nextLat, nextLng);
            reverseGeocodeRef.current(nextLat, nextLng);
          });
        }
      })
      .catch((err) => {
        if (!cancelled) setMapError(err?.message || 'Map failed to load');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  useEffect(() => {
    if (!mapObj.current || !markerObj.current) return;
    const pos = { lat, lng };
    markerObj.current.setPosition(pos);
    mapObj.current.panTo(pos);
  }, [lat, lng]);

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setMapError(mapUnavailableLabel);
      return;
    }
    setLocating(true);
    setMapError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        applyCoords(nextLat, nextLng);
        reverseGeocode(nextLat, nextLng);
        setLocating(false);
      },
      () => {
        setMapError(mapUnavailableLabel);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleLinkChange = (raw: string) => {
    setLinkInput(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      onChange({ ...value, lat: null, lng: null, mapUrl: null });
      return;
    }
    const coords = parseCoordsFromText(trimmed);
    if (coords) {
      const roundedLat = Number(coords.lat.toFixed(6));
      const roundedLng = Number(coords.lng.toFixed(6));
      const nextUrl = isHttpUrl(trimmed) ? trimmed : buildMapUrl(roundedLat, roundedLng);
      onChange({
        ...value,
        lat: roundedLat,
        lng: roundedLng,
        mapUrl: nextUrl,
      });
      if (isHttpUrl(trimmed)) {
        // keep the pasted link visible
        setLinkInput(trimmed);
      }
      return;
    }
    // No coords parsed (e.g. maps.app.goo.gl short link) — still save the link for the rider.
    onChange({
      ...value,
      mapUrl: isHttpUrl(trimmed) ? trimmed : trimmed,
    });
  };

  const openHref = isHttpUrl(linkInput)
    ? linkInput
    : hasCoords
      ? buildMapUrl(lat, lng)
      : 'https://www.google.com/maps';

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label className="block text-xs font-bold text-stone-700">{label}</label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={useMyLocation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-50"
          >
            <Crosshair className="h-3.5 w-3.5" />
            {locating ? locatingLabel : useMyLocationLabel}
          </button>
          <a
            href={openHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {openMapLabel}
          </a>
        </div>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-stone-500">{hint}</p>

      <div className="mt-3 overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
        {apiKey && !mapError ? (
          <div ref={mapRef} className="h-64 w-full sm:h-72" aria-label="Google map location picker" />
        ) : (
          <iframe
            title="Delivery location map"
            src={buildEmbedUrl(lat, lng)}
            className="h-64 w-full sm:h-72"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        )}
      </div>

      {mapError && (
        <p className="mt-2 text-[11px] font-medium text-amber-700">
          {mapError}. {mapUnavailableLabel}
        </p>
      )}

      <div className="mt-3">
        <label className="block text-[11px] font-bold text-stone-500" htmlFor="shipping-map-link">
          Google Maps link (optional)
        </label>
        <input
          id="shipping-map-link"
          type="url"
          value={linkInput}
          onChange={(e) => handleLinkChange(e.target.value)}
          placeholder="Optional: paste a Google Maps link (e.g. https://maps.google.com/?q=11.5564,104.9282)"
          className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-brand-black focus:outline-none"
        />
        <p className="mt-1.5 text-[11px] text-stone-500">
          Optional. Paste a Google Maps share link if you want to help the rider locate you. If the link contains coordinates, the map pin will update automatically.
        </p>
      </div>

      {hasCoords && (
        <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-stone-500">
          <MapPin className="h-3.5 w-3.5 text-brand-orange" />
          <span>Pin: {lat.toFixed(6)}, {lng.toFixed(6)}</span>
        </div>
      )}
    </div>
  );
};
