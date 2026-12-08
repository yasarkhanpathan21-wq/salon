import React, { useEffect, useState } from 'react';
import { toWhatsAppDigits } from '../../lib/bookingErrors';
import { supabase } from '../../lib/supabase';
import {
  addDaysToDateStr,
  formatDateIST,
  formatINR,
  formatSlot12h,
  getTodayIST,
} from '../../lib/time';

const STATUS_OPTIONS = ['pending', 'confirmed', 'done', 'cancelled', 'no_show'];

export default function TodayTab() {
  const todayIST = getTodayIST();
  const [selectedDate, setSelectedDate] = useState(todayIST);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Local editable drafts keyed by booking.id: { advance_paid, notes }
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState('');
  const [savedId, setSavedId] = useState('');
  const [actionError, setActionError] = useState('');

  async function loadBookings(dateStr) {
    setLoading(true);
    setError('');
    setActionError('');
    try {
      const { data, error: fetchErr } = await supabase
        .from('bookings')
        .select(
          'id, customer_id, booking_date, slot, items, total, advance_paid, status, notes, created_at, customers(name, phone)'
        )
        .eq('booking_date', dateStr)
        .order('slot', { ascending: true });

      if (fetchErr) throw fetchErr;

      const list = data || [];
      setBookings(list);

      const initialDrafts = {};
      for (const b of list) {
        initialDrafts[b.id] = {
          advance_paid: b.advance_paid ?? 0,
          notes: b.notes || '',
        };
      }
      setDrafts(initialDrafts);
    } catch (err) {
      setError(err?.message || 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBookings(selectedDate);
  }, [selectedDate]);

  async function handleStatusChange(bookingId, newStatus) {
    setSavingId(bookingId);
    setActionError('');
    try {
      const { error: updateErr } = await supabase
        .from('bookings')
        .update({ status: newStatus })
        .eq('id', bookingId);

      if (updateErr) throw updateErr;

      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: newStatus } : b))
      );
    } catch (err) {
      setActionError(err?.message || 'Could not update booking status.');
    } finally {
      setSavingId('');
    }
  }

  async function handleSaveDetails(bookingId) {
    const draft = drafts[bookingId] || { advance_paid: 0, notes: '' };
    const advanceValue = Math.max(0, Number(draft.advance_paid) || 0);

    setSavingId(bookingId);
    setActionError('');
    setSavedId('');
    try {
      const { error: updateErr } = await supabase
        .from('bookings')
        .update({
          advance_paid: advanceValue,
          notes: draft.notes.trim(),
        })
        .eq('id', bookingId);

      if (updateErr) throw updateErr;

      setBookings((prev) =>
        prev.map((b) =>
          b.id === bookingId
            ? { ...b, advance_paid: advanceValue, notes: draft.notes.trim() }
            : b
        )
      );
      setSavedId(bookingId);
      setTimeout(() => {
        setSavedId((curr) => (curr === bookingId ? '' : curr));
      }, 2000);
    } catch (err) {
      setActionError(err?.message || 'Could not save booking details.');
    } finally {
      setSavingId('');
    }
  }

  function updateDraft(bookingId, field, value) {
    setDrafts((prev) => ({
      ...prev,
      [bookingId]: {
        ...(prev[bookingId] || { advance_paid: 0, notes: '' }),
        [field]: value,
      },
    }));
  }

  const activeBookings = bookings.filter((b) => b.status !== 'cancelled');
  const expectedTotal = activeBookings.reduce(
    (sum, b) => sum + (Number(b.total) || 0),
    0
  );

  return (
    <div>
      {/* Date controls */}
      <section className="card">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <h2 className="card-title" style={{ marginBottom: 2 }}>
              Appointments
            </h2>
            <p className="muted-text" style={{ margin: 0 }}>
              {formatDateIST(selectedDate)} • {activeBookings.length} active •{' '}
              {formatINR(expectedTotal)}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => loadBookings(selectedDate)}
            disabled={loading}
          >
            Refresh
          </button>
        </div>

        <div className="row-between">
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setSelectedDate(addDaysToDateStr(selectedDate, -1))}
            >
              Prev
            </button>
            <button
              type="button"
              className="btn btn-gold-outline btn-sm"
              onClick={() => setSelectedDate(todayIST)}
            >
              Today
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setSelectedDate(addDaysToDateStr(selectedDate, 1))}
            >
              Next
            </button>
          </div>
          <input
            type="date"
            aria-label="Filter date"
            className="input"
            style={{ width: 'auto', minHeight: 38, padding: '4px 10px' }}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value || todayIST)}
          />
        </div>
      </section>

      {error && <div className="alert alert-error">{error}</div>}
      {actionError && <div className="alert alert-error">{actionError}</div>}

      {loading ? (
        <div className="card">
          <p className="muted-text" style={{ margin: 0 }}>
            Loading bookings...
          </p>
        </div>
      ) : bookings.length === 0 ? (
        <div className="card">
          <p className="muted-text" style={{ margin: 0 }}>
            No bookings for {formatDateIST(selectedDate)}.
          </p>
        </div>
      ) : (
        bookings.map((booking) => {
          const customerName = booking.customers?.name || 'Customer';
          const customerPhone = booking.customers?.phone || '';
          const waDigits = toWhatsAppDigits(customerPhone);
          const draft = drafts[booking.id] || {
            advance_paid: booking.advance_paid ?? 0,
            notes: booking.notes || '',
          };
          const items = Array.isArray(booking.items) ? booking.items : [];
          const isSaving = savingId === booking.id;

          return (
            <article key={booking.id} className="card">
              <div className="row-between" style={{ marginBottom: 8 }}>
                <div>
                  <strong style={{ fontSize: '1.1rem', color: 'var(--gold)' }}>
                    {formatSlot12h(booking.slot)}
                  </strong>
                  <span style={{ margin: '0 8px', color: 'var(--muted)' }}>•</span>
                  <strong>{customerName}</strong>
                </div>
                <span className={`status-pill status-${booking.status}`}>
                  {booking.status.replace('_', ' ')}
                </span>
              </div>

              {/* Call & WhatsApp buttons */}
              {customerPhone && (
                <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                  <a
                    href={`tel:+${waDigits}`}
                    className="btn btn-outline btn-sm"
                  >
                    Call {customerPhone}
                  </a>
                  <a
                    href={`https://wa.me/${waDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-gold-outline btn-sm"
                  >
                    WhatsApp
                  </a>
                </div>
              )}

              {/* Services & Total */}
              <div
                style={{
                  background: 'var(--bg)',
                  padding: '8px 10px',
                  borderRadius: 10,
                  marginBottom: 10,
                  fontSize: '0.92rem',
                }}
              >
                {items.map((item, idx) => (
                  <div key={idx} className="row-between" style={{ padding: '2px 0' }}>
                    <span>{item.name}</span>
                    <span>{formatINR(item.price)}</span>
                  </div>
                ))}
                <div
                  className="row-between"
                  style={{
                    borderTop: '1px solid var(--border)',
                    marginTop: 6,
                    paddingTop: 6,
                    fontWeight: 700,
                  }}
                >
                  <span>Total</span>
                  <span>{formatINR(booking.total)}</span>
                </div>
              </div>

              {/* Status quick buttons */}
              <div className="status-btn-row" role="group" aria-label="Booking status">
                {STATUS_OPTIONS.map((status) => (
                  <button
                    key={status}
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleStatusChange(booking.id, status)}
                    className={`status-chip ${
                      booking.status === status ? 'is-current' : ''
                    }`}
                  >
                    {status.replace('_', ' ')}
                  </button>
                ))}
              </div>

              {/* Editable advance_paid and notes */}
              <div className="grid-2" style={{ marginTop: 12 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label
                    htmlFor={`adv-${booking.id}`}
                    className="field-label"
                  >
                    Advance Paid (₹)
                  </label>
                  <input
                    id={`adv-${booking.id}`}
                    type="number"
                    min="0"
                    className="input"
                    value={draft.advance_paid}
                    onChange={(e) =>
                      updateDraft(booking.id, 'advance_paid', e.target.value)
                    }
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label
                    htmlFor={`notes-${booking.id}`}
                    className="field-label"
                  >
                    Notes
                  </label>
                  <input
                    id={`notes-${booking.id}`}
                    type="text"
                    className="input"
                    placeholder="Optional note..."
                    value={draft.notes}
                    onChange={(e) =>
                      updateDraft(booking.id, 'notes', e.target.value)
                    }
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 10,
                  marginTop: 10,
                }}
              >
                {savedId === booking.id && (
                  <span style={{ color: 'var(--success)', fontSize: '0.88rem', fontWeight: 600 }}>
                    Saved
                  </span>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={isSaving}
                  onClick={() => handleSaveDetails(booking.id)}
                >
                  {isSaving ? 'Saving...' : 'Save Details'}
                </button>
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}
