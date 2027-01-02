// The list of places, read once from our own address when a place is first asked for (apps/app/public/places.json, made by scripts/places.mjs).
// It is looked through here, on the device: what a person types is not sent anywhere. Without the list a place is simply typed.
import { useEffect, useState } from 'react';

import { config } from '@/lib/config';

import { placesFrom, type Place } from './find-places';

const FROM = /^https?:/.test(config.apiBase) ? new URL('/places.json', config.apiBase).href : '/places.json';
let list: Place[] | null = null, coming: Promise<Place[]> | null = null;
const load = () => (coming ??= fetch(FROM).then((r) => (r.ok ? r.json() : Promise.reject(new Error('no list')))).then((d: { places: (string | string[])[] }) => (list = placesFrom(d.places))).catch(() => { coming = null; return []; }));
/** The places, read when `on` first becomes true. Empty until then. */
export function usePlaces(on: boolean): Place[] {
  const [places, setPlaces] = useState(list ?? []);
  useEffect(() => { let gone = false; if (on && !places.length) load().then((p) => { if (!gone) setPlaces(p); }); return () => { gone = true; }; }, [on, places.length]);
  return places;
}
