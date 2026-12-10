import React, { useEffect, useState } from 'react';
import { supabase, requireSupabase, errorMessage } from '../lib/supabase';
import { useCatalog } from '../context/CatalogContext';

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatRegistrationError(err: unknown): string {
  const raw = errorMessage(err);
  if (/admin_registration_settings|registration_open|registration_closes_at|schema cache/i.test(raw)) {
    return `Database update required: run supabase/migrations/202612110001_registration_toggle.sql in your Supabase SQL Editor, then refresh. (${raw})`;
  }
  return raw;
}

export default function AdminRegistrationSettings({ readOnly = true }: { readOnly?: boolean }) {
  const { refresh } = useCatalog();
  const [open, setOpen] = useState(true);
  const [closesAtInput, setClosesAtInput] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    if (!supabase) return;
    try {
      const { data, error: loadError } = await supabase
        .from('shop_settings')
        .select('registration_open,registration_closes_at')
        .eq('id', true)
        .single();
      if (loadError) throw loadError;
      const row = data as { registration_open?: boolean; registration_closes_at?: string | null };
      setOpen(row.registration_open ?? true);
      setClosesAtInput(toDatetimeLocalValue(row.registration_closes_at ?? null));
      setReady(true);
    } catch (e) {
      setError(formatRegistrationError(e));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function save(nextOpen: boolean, localDateStr: string, noticeText: string) {
    if (readOnly) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      let closesAtIso: string | null = null;
      if (localDateStr.trim()) {
        const parsed = new Date(localDateStr);
        if (Number.isNaN(parsed.getTime())) {
          throw new Error('Choose a valid closing date and time.');
        }
        closesAtIso = parsed.toISOString();
      }
      const { error: rpcError } = await requireSupabase().rpc('admin_registration_settings', {
        p_open: nextOpen,
        p_closes_at: closesAtIso,
      });
      if (rpcError) throw rpcError;
      await load();
      await refresh();
      setMessage(noticeText);
    } catch (e) {
      setError(formatRegistrationError(e));
    } finally {
      setBusy(false);
    }
  }

  const parsedClose = closesAtInput ? Date.parse(closesAtInput) : NaN;
  const scheduleExpired = Number.isFinite(parsedClose) && Date.now() >= parsedClose;
  const isLive = open && !scheduleExpired;

  return (
    <section className="admin-merch" aria-label="Delegate registration status">
      {error && (
        <div className="admin-error" role="alert">
          {error}
          {!ready && <button type="button" onClick={() => void load()}>Retry</button>}
        </div>
      )}
      {message && <p className="admin-merch-message" role="status">{message}</p>}

      <div className="admin-shop-control admin-merch-early-bird">
        <div className="min-w-0">
          <span className="admin-eyebrow">DELEGATE REGISTRATION</span>
          <h2>{isLive ? 'Registration is open' : 'Registration is closed'}</h2>
          <p>
            {isLive
              ? 'Visitors can access /register and see Register buttons across the site. Turn this off or set a closing time below to close registration everywhere.'
              : 'All Register buttons are hidden across the website, /register is closed, and new registration submissions are blocked.'}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isLive}
          aria-label="Open or close delegate registration"
          className={`admin-shop-switch ${isLive ? 'on' : ''}`}
          disabled={readOnly || !ready || busy}
          onClick={() =>
            void save(
              !isLive,
              !isLive && scheduleExpired ? '' : closesAtInput,
              !isLive
                ? 'Registration is now open. The website updates within about 10 seconds.'
                : 'Registration is now closed. Register links are hidden and /register is blocked.'
            )
          }
        >
          <span />
        </button>

        <div className="admin-merch-early-bird-controls">
          <label className="admin-merch-early-bird-date" style={{ fontSize: 12, fontWeight: 600 }}>
            Close automatically at (optional)
            <input
              type="datetime-local"
              readOnly={readOnly}
              disabled={readOnly || !ready || busy}
              value={closesAtInput}
              onChange={(e) => setClosesAtInput(e.target.value)}
              style={{ minHeight: 44, background: '#fff' }}
            />
          </label>
          {!readOnly && (
            <div className="admin-merch-early-bird-actions">
              <button
                type="button"
                disabled={!ready || busy || !closesAtInput.trim()}
                onClick={() =>
                  void save(
                    open,
                    closesAtInput,
                    'Registration closing schedule updated.'
                  )
                }
                style={{ border: '1px solid #252321', background: '#fff', color: '#252321' }}
              >
                Save schedule
              </button>
              {closesAtInput && (
                <button
                  type="button"
                  disabled={!ready || busy}
                  onClick={() => {
                    setClosesAtInput('');
                    void save(open, '', 'Registration closing schedule cleared.');
                  }}
                  style={{ border: 'none', background: '#B51E23', color: '#fff' }}
                >
                  Clear schedule
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
