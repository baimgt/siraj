import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  Check,
  ChevronDown,
  LocateFixed,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { webApi } from '../services/api';

export interface SelectedRegionLocation {
  label: string;
  provinceName?: string;
  lat: number;
  lon: number;
}

interface ProvinceItem {
  code: string;
  name: string;
}

interface RegencyItem {
  code: string;
  name: string;
  type?: 'kota' | 'kabupaten';
}

interface Props {
  valueLabel: string;
  onSelect: (loc: SelectedRegionLocation) => void;
  onUseGps?: () => void;
  gpsBusy?: boolean;
  variant?: 'default' | 'hero' | 'input';
  placeholder?: string;
}

const POPULAR_CITIES: SelectedRegionLocation[] = [
  { label: 'Jakarta Pusat', provinceName: 'DKI Jakarta', lat: -6.1805, lon: 106.8284 },
  { label: 'Kota Bandung', provinceName: 'Jawa Barat', lat: -6.9175, lon: 107.6191 },
  { label: 'Kota Surabaya', provinceName: 'Jawa Timur', lat: -7.2575, lon: 112.7521 },
  { label: 'Kota Yogyakarta', provinceName: 'DI Yogyakarta', lat: -7.7956, lon: 110.3695 },
  { label: 'Kota Semarang', provinceName: 'Jawa Tengah', lat: -6.9667, lon: 110.4167 },
  { label: 'Kota Medan', provinceName: 'Sumatera Utara', lat: 3.5952, lon: 98.6722 },
  { label: 'Kota Makassar', provinceName: 'Sulawesi Selatan', lat: -5.1477, lon: 119.4327 },
  { label: 'Kota Palembang', provinceName: 'Sumatera Selatan', lat: -2.9761, lon: 104.7754 },
  { label: 'Kota Banda Aceh', provinceName: 'Aceh', lat: 5.5483, lon: 95.3238 },
  { label: 'Kota Balikpapan', provinceName: 'Kalimantan Timur', lat: -1.2379, lon: 116.8529 },
  { label: 'Kota Pontianak', provinceName: 'Kalimantan Barat', lat: -0.0263, lon: 109.3425 },
  { label: 'Kota Denpasar', provinceName: 'Bali', lat: -8.65, lon: 115.2167 },
  { label: 'Kota Mataram', provinceName: 'Nusa Tenggara Barat', lat: -8.5833, lon: 116.1167 },
  { label: 'Kota Manado', provinceName: 'Sulawesi Utara', lat: 1.4748, lon: 124.8421 },
  { label: 'Kota Jayapura', provinceName: 'Papua', lat: -2.5337, lon: 140.7181 },
];

const PROV_CACHE_KEY = 'siraj_id_provinces_v1';
const GEO_CACHE_KEY = 'siraj_id_geo_cache_v1';

function formatTitle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bDki\b/g, 'DKI')
    .replace(/\bDi\b/g, 'DI')
    .replace(/^Kab\.\s+/i, 'Kabupaten ');
}

function readJsonCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJsonCache(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota errors
  }
}

async function fetchProvincesWithFallback(): Promise<ProvinceItem[]> {
  const cached = readJsonCache<{ items: ProvinceItem[]; exp: number }>(PROV_CACHE_KEY);
  if (cached && cached.exp > Date.now() && cached.items.length >= 30) {
    return cached.items;
  }

  try {
    const res = await webApi.getProvinces();
    if (res.data?.length) {
      writeJsonCache(PROV_CACHE_KEY, { items: res.data, exp: Date.now() + 7 * 86400_000 });
      return res.data;
    }
  } catch {
    // Backend may not be restarted yet -> use CORS-enabled emsifa directly
  }

  const r2 = await fetch('https://www.emsifa.com/api-wilayah-indonesia/api/provinces.json', {
    signal: AbortSignal.timeout(7000),
  });
  if (!r2.ok) return [];
  const raw = (await r2.json()) as Array<{ id: string; name: string }>;
  const items = raw
    .map((p) => ({ code: String(p.id), name: formatTitle(p.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  if (items.length > 0) {
    writeJsonCache(PROV_CACHE_KEY, { items, exp: Date.now() + 7 * 86400_000 });
  }
  return items;
}

async function fetchRegenciesWithFallback(provinceCode: string): Promise<RegencyItem[]> {
  const key = `siraj_id_reg_${provinceCode}`;
  const cached = readJsonCache<{ items: RegencyItem[]; exp: number }>(key);
  if (cached && cached.exp > Date.now() && cached.items.length > 0) {
    return cached.items;
  }

  try {
    const res = await webApi.getRegencies(provinceCode);
    if (res.data?.length) {
      writeJsonCache(key, { items: res.data, exp: Date.now() + 7 * 86400_000 });
      return res.data;
    }
  } catch {
    // Direct CORS-enabled fallback
  }

  const r2 = await fetch(
    `https://www.emsifa.com/api-wilayah-indonesia/api/regencies/${encodeURIComponent(provinceCode)}.json`,
    { signal: AbortSignal.timeout(7000) },
  );
  if (!r2.ok) return [];
  const raw = (await r2.json()) as Array<{ id: string; name: string }>;
  const items: RegencyItem[] = raw
    .map((r) => {
      const pretty = formatTitle(r.name);
      return {
        code: String(r.id),
        name: pretty,
        type: /^kota\b/i.test(pretty) ? ('kota' as const) : ('kabupaten' as const),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  if (items.length > 0) {
    writeJsonCache(key, { items, exp: Date.now() + 7 * 86400_000 });
  }
  return items;
}

async function geocodeWithFallback(
  query: string,
): Promise<Array<{ label: string; lat: number; lon: number; displayName: string }>> {
  const cache = readJsonCache<Record<string, Array<{ label: string; lat: number; lon: number; displayName: string }>>>(GEO_CACHE_KEY) || {};
  const qKey = query.trim().toLowerCase();
  if (cache[qKey]?.length) return cache[qKey];

  let results: Array<{ label: string; lat: number; lon: number; displayName: string }> = [];
  try {
    const res = await webApi.geocodeRegion(query);
    if (res.data?.length) results = res.data;
  } catch {
    // fallback direct Nominatim (CORS *)
  }

  if (results.length === 0) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=6&countrycodes=id&q=${encodeURIComponent(query)}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (r.ok) {
        const data = (await r.json()) as Array<{
          lat: string;
          lon: string;
          name?: string;
          display_name: string;
        }>;
        results = data
          .map((d) => ({
            label: (d.name || d.display_name.split(',')[0] || query).trim(),
            lat: Number(d.lat),
            lon: Number(d.lon),
            displayName: d.display_name,
          }))
          .filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lon));
      }
    } catch {
      results = [];
    }
  }

  if (results.length > 0) {
    cache[qKey] = results;
    writeJsonCache(GEO_CACHE_KEY, cache);
  }
  return results;
}

export const RegionCityPicker: React.FC<Props> = ({
  valueLabel,
  onSelect,
  onUseGps,
  gpsBusy,
  variant = 'default',
  placeholder = 'Pilih Kota / Kabupaten',
}) => {
  const [open, setOpen] = useState(false);
  const [provinces, setProvinces] = useState<ProvinceItem[]>([]);
  const [selectedProvCode, setSelectedProvCode] = useState<string>('32'); // Jawa Barat default browse
  const [regencies, setRegencies] = useState<RegencyItem[]>([]);
  const [loadingProv, setLoadingProv] = useState(false);
  const [loadingReg, setLoadingReg] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const [provSearch, setProvSearch] = useState('');
  const [search, setSearch] = useState('');
  const [livePlaces, setLivePlaces] = useState<
    Array<{ label: string; lat: number; lon: number; displayName: string }>
  >([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  // Lock background scroll & support Escape key while picker modal is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open || provinces.length > 0) return;
    setLoadingProv(true);
    fetchProvincesWithFallback()
      .then((list) => {
        setProvinces(list);
        if (list.length > 0 && !list.some((p) => p.code === selectedProvCode)) {
          setSelectedProvCode(list[0].code);
        }
      })
      .catch(() => setErrMsg('Gagal memuat daftar provinsi. Coba cari langsung di kolom pencarian.'))
      .finally(() => setLoadingProv(false));
  }, [open, provinces.length, selectedProvCode]);

  useEffect(() => {
    if (!open || !selectedProvCode) return;
    setLoadingReg(true);
    fetchRegenciesWithFallback(selectedProvCode)
      .then(setRegencies)
      .catch(() => setRegencies([]))
      .finally(() => setLoadingReg(false));
  }, [open, selectedProvCode]);

  // Live OpenStreetMap geocoding search for any city/kabupaten/kecamatan in Indonesia
  useEffect(() => {
    if (!open) return;
    const q = search.trim();
    if (q.length < 3) {
      setLivePlaces([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearchingPlaces(true);
      geocodeWithFallback(`${q}, Indonesia`)
        .then(setLivePlaces)
        .finally(() => setSearchingPlaces(false));
    }, 360);
    return () => clearTimeout(timer);
  }, [open, search]);

  const selectedProv = useMemo(
    () => provinces.find((p) => p.code === selectedProvCode),
    [provinces, selectedProvCode],
  );

  const filteredProvinces = useMemo(() => {
    const pq = provSearch.trim().toLowerCase();
    if (!pq) return provinces;
    return provinces.filter((p) => p.name.toLowerCase().includes(pq));
  }, [provinces, provSearch]);

  const filteredRegencies = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return regencies;
    return regencies.filter((r) => r.name.toLowerCase().includes(q));
  }, [regencies, search]);

  const handlePickRegency = useCallback(
    async (reg: RegencyItem) => {
      setErrMsg('');
      setResolving(reg.code);
      try {
        const provName = selectedProv?.name || '';
        const found = await geocodeWithFallback(`${reg.name}, ${provName}, Indonesia`);
        if (found[0]) {
          onSelect({
            label: reg.name,
            provinceName: provName,
            lat: found[0].lat,
            lon: found[0].lon,
          });
          setOpen(false);
          setSearch('');
        } else {
          setErrMsg(`Koordinat ${reg.name} belum ditemukan. Coba ketik di kolom pencarian atas.`);
        }
      } finally {
        setResolving(null);
      }
    },
    [selectedProv, onSelect],
  );

  const triggerStyle: React.CSSProperties =
    variant === 'hero'
      ? {
          background: 'rgba(255,255,255,0.16)',
          color: '#fff',
          border: '1px solid rgba(255,255,255,0.32)',
          borderRadius: 999,
          padding: '7px 12px',
          fontSize: 12.5,
          fontWeight: 700,
          backdropFilter: 'blur(12px)',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          maxWidth: 220,
        }
      : variant === 'input'
        ? {
            width: '100%',
            justifyContent: 'space-between',
            borderRadius: 12,
            padding: '11px 14px',
            marginTop: 5,
            fontSize: 14,
            fontWeight: 600,
          }
        : {
            borderRadius: 999,
            padding: '9px 15px',
            gap: 8,
            fontWeight: 800,
          };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={variant === 'hero' ? undefined : 'btn btn-outline'}
        style={triggerStyle}
        title="Pilih dari seluruh 38 Provinsi & 514 Kota/Kabupaten di Indonesia"
      >
        <MapPin size={15} color={variant === 'hero' ? '#f2d06b' : 'var(--primary)'} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {valueLabel || placeholder}
        </span>
        <ChevronDown size={14} style={{ opacity: 0.75, flexShrink: 0 }} />
      </button>

      {open
        ? createPortal(
            <div
              className="modal-backdrop"
              style={{ zIndex: 9999 }}
              onClick={() => setOpen(false)}
            >
              <div
                className="modal-box"
                onClick={(e) => e.stopPropagation()}
                style={{
                  maxWidth: 820,
                  width: '100%',
                  maxHeight: '88vh',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                  overflowX: 'hidden',
                }}
              >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <span className="badge badge-gold" style={{ marginBottom: 6 }}>
                  <Sparkles size={11} /> Seluruh Indonesia · {provinces.length || 38} Provinsi
                </span>
                <h2 style={{ margin: 0, fontSize: 20 }}>Pilih Kota, Kabupaten, atau Kecamatan</h2>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  Pilih provinsi untuk menelusuri semua kota &amp; kabupaten, atau ketik nama daerah langsung.
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setOpen(false)}>
                <X size={16} />
              </button>
            </div>

            {/* Search + GPS */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
                <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 13, top: 13 }} />
                <input
                  className="input"
                  autoFocus
                  style={{ paddingLeft: 38 }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Ketik kota / kabupaten / kecamatan (mis. Garut, Banyuwangi, Jayapura)..."
                />
              </div>
              {onUseGps ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={gpsBusy}
                  onClick={() => {
                    onUseGps();
                    setOpen(false);
                  }}
                  style={{ borderRadius: 12, padding: '0 14px' }}
                >
                  <LocateFixed size={15} /> {gpsBusy ? 'Mencari...' : 'Pakai GPS'}
                </button>
              ) : null}
            </div>

            {errMsg ? (
              <div className="badge badge-warning" style={{ padding: 9, borderRadius: 10, width: '100%' }}>
                {errMsg}
              </div>
            ) : null}

            {/* Live Global Search Results (any city/kabupaten/kecamatan in Indonesia!) */}
            {search.trim().length >= 3 ? (
              <div style={{ padding: 12, borderRadius: 16, background: 'var(--primary-soft)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--primary)', marginBottom: 8 }}>
                  {searchingPlaces
                    ? 'Mencari lokasi di seluruh Indonesia...'
                    : `Hasil Pencarian Lokasi Indonesia (${livePlaces.length})`}
                </div>
                {livePlaces.length > 0 ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
                    {livePlaces.map((pl, idx) => (
                      <button
                        key={`${pl.lat}-${pl.lon}-${idx}`}
                        type="button"
                        className="card card-interactive"
                        style={{ padding: '10px 12px', textAlign: 'left', color: 'inherit' }}
                        onClick={() => {
                          onSelect({ label: pl.label, lat: pl.lat, lon: pl.lon });
                          setOpen(false);
                          setSearch('');
                        }}
                      >
                        <div style={{ fontWeight: 800, fontSize: 13 }}>{pl.label}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.35 }}>
                          {pl.displayName}
                        </div>
                      </button>
                    ))}
                  </div>
                ) : !searchingPlaces ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    Belum ketemu dari pencarian peta. Coba pilih dari daftar provinsi di bawah.
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Quick Popular Cities */}
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 6, letterSpacing: '0.04em' }}>
                KOTA POPULER (KLIK CEPAT)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {POPULAR_CITIES.map((c) => {
                  const active = valueLabel.toLowerCase() === c.label.toLowerCase();
                  return (
                    <button
                      key={c.label}
                      type="button"
                      className={`btn btn-sm ${active ? 'btn-primary' : 'btn-outline'}`}
                      style={{ borderRadius: 999, padding: '5px 11px', fontSize: 11.5 }}
                      onClick={() => {
                        onSelect(c);
                        setOpen(false);
                        setSearch('');
                      }}
                    >
                      {active ? <Check size={12} /> : null} {c.label.replace(/^Kota\s+/i, '')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2-Column Province -> Kota/Kabupaten Explorer */}
            <div className="region-picker-grid">
              {/* Provinces */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, overflow: 'hidden' }}>
                <input
                  className="input"
                  style={{ padding: '8px 11px', fontSize: 12.5 }}
                  value={provSearch}
                  onChange={(e) => setProvSearch(e.target.value)}
                  placeholder="Filter provinsi..."
                />
                <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, paddingRight: 4, maxHeight: 290 }}>
                  {loadingProv ? (
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: 10 }}>Memuat 38 provinsi...</div>
                  ) : (
                    filteredProvinces.map((p) => {
                      const active = p.code === selectedProvCode;
                      return (
                        <button
                          key={p.code}
                          type="button"
                          onClick={() => setSelectedProvCode(p.code)}
                          style={{
                            border: '1px solid transparent',
                            borderColor: active ? 'var(--primary)' : 'transparent',
                            background: active ? 'var(--primary-soft)' : 'transparent',
                            color: active ? 'var(--primary)' : 'var(--text-secondary)',
                            fontWeight: active ? 800 : 600,
                            padding: '8px 10px',
                            borderRadius: 10,
                            textAlign: 'left',
                            cursor: 'pointer',
                            fontSize: 12.5,
                            transition: 'all 0.15s ease',
                          }}
                        >
                          {p.name}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Regencies & Cities */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, overflow: 'hidden' }}>
                <div style={{ fontSize: 12.5, fontWeight: 800, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>
                    <Building2 size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    {selectedProv?.name || 'Daftar Daerah'} ({filteredRegencies.length})
                  </span>
                </div>
                <div style={{ overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: 8, paddingRight: 4, maxHeight: 290, alignContent: 'start' }}>
                  {loadingReg ? (
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: 10 }}>Memuat kota &amp; kabupaten...</div>
                  ) : filteredRegencies.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: 10 }}>Tidak ada daerah cocok di provinsi ini.</div>
                  ) : (
                    filteredRegencies.map((reg) => {
                      const isKota = reg.type === 'kota' || /^kota\b/i.test(reg.name);
                      const isSelected = valueLabel.toLowerCase() === reg.name.toLowerCase();
                      const isBusy = resolving === reg.code;
                      return (
                        <button
                          key={reg.code}
                          type="button"
                          disabled={Boolean(resolving)}
                          onClick={() => void handlePickRegency(reg)}
                          style={{
                            border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--border)'}`,
                            background: isSelected ? 'var(--primary-soft)' : 'var(--bg-soft)',
                            borderRadius: 12,
                            padding: '10px 12px',
                            textAlign: 'left',
                            cursor: resolving ? 'wait' : 'pointer',
                            color: 'var(--text)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                            transition: 'transform 0.14s ease, border-color 0.14s ease',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                            <span className={`badge ${isKota ? 'badge-emerald' : 'badge-gold'}`} style={{ fontSize: 9.5, padding: '2px 7px' }}>
                              {isKota ? 'KOTA' : 'KAB'}
                            </span>
                            {isSelected ? <Check size={13} color="var(--primary)" /> : null}
                          </div>
                          <div style={{ fontWeight: 700, fontSize: 12.5, lineHeight: 1.3 }}>
                            {isBusy ? 'Mengambil lokasi...' : reg.name.replace(/^(Kota|Kabupaten)\s+/i, '')}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>,
            document.body,
          )
        : null}
    </>
  );
};
