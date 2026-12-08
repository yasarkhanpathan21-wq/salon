import React, { useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, fetchSalonSettings } from '../../lib/salonData';
import { supabase } from '../../lib/supabase';
import { timeToMinutes } from '../../lib/time';

export default function SettingsTab() {
  const [form, setForm] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const data = await fetchSalonSettings();
        if (!cancelled) setForm(data);
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Could not load settings.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  function updateField(key, value) {
    setSavedMsg('');
    setError('');
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    setSavedMsg('');

    const whatsappDigits = String(form.whatsapp || '').replace(/\D/g, '');
    const slotMinutesNum = Number(form.slot_minutes);
    const maxAdvanceNum = Number(form.max_advance_days);

    if (!form.salon_name.trim()) {
      setError('Salon name cannot be empty.');
      return;
    }
    if (whatsappDigits.length < 10) {
      setError('Please enter a valid WhatsApp number (e.g. 919724532480).');
      return;
    }
    if (timeToMinutes(form.first_slot) >= timeToMinutes(form.last_slot)) {
      setError('First slot must be earlier than last slot.');
      return;
    }
    if (Number.isNaN(slotMinutesNum) || slotMinutesNum < 5 || slotMinutesNum > 180) {
      setError('Slot duration must be between 5 and 180 minutes.');
      return;
    }
    if (Number.isNaN(maxAdvanceNum) || maxAdvanceNum < 1 || maxAdvanceNum > 365) {
      setError('Advance booking days must be between 1 and 365.');
      return;
    }

    setSaving(true);
    try {
      const rows = [
        { key: 'salon_name', value: form.salon_name.trim() },
        { key: 'whatsapp', value: whatsappDigits },
        { key: 'first_slot', value: form.first_slot.slice(0, 5) },
        { key: 'last_slot', value: form.last_slot.slice(0, 5) },
        { key: 'slot_minutes', value: String(Math.round(slotMinutesNum)) },
        { key: 'max_advance_days', value: String(Math.round(maxAdvanceNum)) },
      ];

      const { error: upsertErr } = await supabase
        .from('settings')
        .upsert(rows, { onConflict: 'key' });

      if (upsertErr) throw upsertErr;
      setSavedMsg('Settings updated successfully.');
    } catch (err) {
      setError(err?.message || 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="card">
        <p className="muted-text" style={{ margin: 0 }}>
          Loading settings...
        </p>
      </div>
    );
  }

  return (
    <section className="card">
      <h2 className="card-title">Salon Settings</h2>

      {error && <div className="alert alert-error">{error}</div>}
      {savedMsg && <div className="alert alert-success">{savedMsg}</div>}

      <form onSubmit={handleSave}>
        <div className="field">
          <label htmlFor="set-salon-name" className="field-label">
            Salon Name
          </label>
          <input
            id="set-salon-name"
            type="text"
            className="input"
            value={form.salon_name}
            onChange={(e) => updateField('salon_name', e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="set-whatsapp" className="field-label">
            WhatsApp Number (with country code, e.g. 919724532480)
          </label>
          <input
            id="set-whatsapp"
            type="tel"
            inputMode="numeric"
            className="input"
            value={form.whatsapp}
            onChange={(e) => updateField('whatsapp', e.target.value)}
          />
        </div>

        <div className="grid-2">
          <div className="field">
            <label htmlFor="set-first-slot" className="field-label">
              First Slot (24h HH:MM)
            </label>
            <input
              id="set-first-slot"
              type="time"
              className="input"
              value={form.first_slot}
              onChange={(e) => updateField('first_slot', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="set-last-slot" className="field-label">
              Last Slot (24h HH:MM)
            </label>
            <input
              id="set-last-slot"
              type="time"
              className="input"
              value={form.last_slot}
              onChange={(e) => updateField('last_slot', e.target.value)}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label htmlFor="set-slot-minutes" className="field-label">
              Slot Minutes
            </label>
            <input
              id="set-slot-minutes"
              type="number"
              min="5"
              max="180"
              className="input"
              value={form.slot_minutes}
              onChange={(e) => updateField('slot_minutes', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="set-advance-days" className="field-label">
              Max Advance Days
            </label>
            <input
              id="set-advance-days"
              type="number"
              min="1"
              max="365"
              className="input"
              value={form.max_advance_days}
              onChange={(e) => updateField('max_advance_days', e.target.value)}
            />
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-block"
          style={{ marginTop: 8 }}
          disabled={saving}
        >
          {saving ? 'Saving Settings...' : 'Save Settings'}
        </button>
      </form>
    </section>
  );
}
