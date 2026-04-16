import { NextResponse } from 'next/server';

type GoogleGeocodeResponse = {
  results?: Array<{
    geometry?: {
      location?: { lat?: number; lng?: number };
    };
  }>;
};

type NominatimResult = { lat?: string; lon?: string };

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as null | {
    address?: string;
    city?: string;
    cap?: string;
  };

  const address = (body?.address ?? '').trim();
  const city = (body?.city ?? '').trim();
  const cap = (body?.cap ?? '').trim();

  const qParts = [address, cap, city].filter(Boolean);
  const query = qParts.join(', ');

  if (!query) {
    return NextResponse.json({ error: 'Query vuota' }, { status: 400 });
  }

  const googleKey = process.env.GOOGLE_MAPS_API_KEY;
  const provider = (process.env.GEOCODING_PROVIDER ?? '').toLowerCase();

  if (provider === 'google' && googleKey) {
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('address', query);
    url.searchParams.set('key', googleKey);
    const resp = await fetch(url.toString(), { cache: 'no-store' });
    const json = (await resp.json().catch(() => null)) as GoogleGeocodeResponse | null;
    const first = json?.results?.[0];
    const loc = first?.geometry?.location;
    if (!loc?.lat || !loc?.lng) {
      return NextResponse.json({ error: 'Nessun risultato' }, { status: 404 });
    }
    return NextResponse.json({ lat: loc.lat, lng: loc.lng, provider: 'google', query });
  }

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '1');
  url.searchParams.set('q', query);

  const resp = await fetch(url.toString(), {
    cache: 'no-store',
    headers: {
      'User-Agent': 'sol-promotion-otb/1.0',
      Accept: 'application/json',
    },
  });

  const json = (await resp.json().catch(() => null)) as unknown;
  const first = Array.isArray(json) ? (json[0] as NominatimResult) : null;
  const lat = first?.lat ? Number(first.lat) : null;
  const lng = first?.lon ? Number(first.lon) : null;

  if (!lat || !lng) {
    return NextResponse.json({ error: 'Nessun risultato' }, { status: 404 });
  }

  return NextResponse.json({ lat, lng, provider: 'nominatim', query });
}
