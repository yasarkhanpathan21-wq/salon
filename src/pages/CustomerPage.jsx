import React, { useEffect, useMemo, useState } from 'react';
import SlotGrid from '../components/SlotGrid';
import {
  normalizePhone10,
  parseBookingError,
  toWhatsAppDigits,
} from '../lib/bookingErrors';
import {
  DEFAULT_SETTINGS,
  fetchActiveServices,
  fetchBookedSlotSet,
  fetchSalonSettings,
} from '../lib/salonData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  addDaysToDateStr,
  formatDateIST,
  formatINR,
  formatSlot12h,
  generateTimeSlots,
  getNowMinutesIST,
  getTodayIST,
  timeToMinutes,
} from '../lib/time';

const DIRECTIONS_URL = 'https://maps.app.goo.gl/NuuiCuzy15fkiFgR6?g_st=ac';

export default function CustomerPage() {
  const todayIST = getTodayIST();

  // Salon settings & services state
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [services, setServices] = useState([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState('');

  // Booking form state
  const [selectedServiceIds, setSelectedServiceIds] = useState([]);
  const [bookingDate, setBookingDate] = useState(todayIST);
  const [bookedSet, setBookedSet] = useState(new Set());
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Submission & confirmation state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  // Load salon settings and active services once on mount
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setInitialLoading(false);
      return;
    }

    let cancelled = false;

    async function loadInitialData() {
      setInitialLoading(true);
      setInitialError('');
      try {
        const [loadedSettings, loadedServices] = await Promise.all([
          fetchSalonSettings(),
          fetchActiveServices(),
        ]);
        if (cancelled) return;
        setSettings(loadedSettings);
        setServices(loadedServices);
      } catch (err) {
        if (cancelled) return;
        setInitialError(
          err?.message || 'Unable to load salon services right now. Please try again.'
        );
      } finally {
        if (!cancelled) setInitialLoading(false);
      }
    }

    loadInitialData();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load taken slots whenever bookingDate changes
  async function loadSlotsForDate(targetDate) {
    if (!isSupabaseConfigured || !targetDate) return new Set();
    setSlotsLoading(true);
    setSlotsError('');
    try {
      const taken = await fetchBookedSlotSet(targetDate);
      setBookedSet(taken);
      return taken;
    } catch (err) {
      setSlotsError(err?.message || 'Could not load time slots.');
      return new Set();
    } finally {
      setSlotsLoading(false);
    }
  }

  useEffect(() => {
    setSelectedSlot('');
    loadSlotsForDate(bookingDate);
  }, [bookingDate]);

  // Derived date range and generated slot list
  const maxAdvanceDays = Math.max(1, Number(settings.max_advance_days) || 60);
  const maxDateIST = addDaysToDateStr(todayIST, maxAdvanceDays);

  const allSlots = useMemo(
    () =>
      generateTimeSlots(
        settings.first_slot,
        settings.last_slot,
        settings.slot_minutes
      ),
    [settings.first_slot, settings.last_slot, settings.slot_minutes]
  );

  // For today, hide time slots that have already passed (IST)
  const visibleSlots = useMemo(() => {
    if (bookingDate !== todayIST) return allSlots;
    const nowMin = getNowMinutesIST();
    return allSlots.filter((slot) => timeToMinutes(slot) > nowMin);
  }, [allSlots, bookingDate, todayIST]);

  // Selected service objects and live total
  const selectedServices = useMemo(
    () => services.filter((s) => selectedServiceIds.includes(s.id)),
    [services, selectedServiceIds]
  );

  const liveTotal = useMemo(
    () => selectedServices.reduce((sum, s) => sum + (Number(s.price) || 0), 0),
    [selectedServices]
  );

  function toggleService(serviceId) {
    setSubmitError('');
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [...prev, serviceId]
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');

    const cleanName = customerName.trim();
    const cleanPhone = normalizePhone10(customerPhone);

    if (selectedServiceIds.length === 0) {
      setSubmitError('Please select at least one service.');
      return;
    }
    if (!bookingDate || bookingDate < todayIST || bookingDate > maxDateIST) {
      setSubmitError('Please select a valid appointment date.');
      return;
    }
    if (!selectedSlot) {
      setSubmitError('Please pick an available time slot.');
      return;
    }
    if (cleanName.length < 2) {
      setSubmitError('Please enter your name.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setSubmitError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      // Re-fetch taken slots right before submitting to catch recent bookings early
      const latestBooked = await fetchBookedSlotSet(bookingDate);
      setBookedSet(latestBooked);

      if (latestBooked.has(selectedSlot)) {
        setSelectedSlot('');
        setSubmitError(
          'This time slot was just booked by someone else. Please pick another time.'
        );
        return;
      }

      // Create booking strictly via the server-side RPC
      const { data: bookingId, error } = await supabase.rpc('create_booking', {
        p_name: cleanName,
        p_phone: cleanPhone,
        p_date: bookingDate,
        p_slot: selectedSlot,
        p_service_ids: selectedServiceIds,
      });

      if (error) {
        const parsed = parseBookingError(error);
        if (parsed.code === 'SLOT_TAKEN') {
          await loadSlotsForDate(bookingDate);
          setSelectedSlot('');
        }
        setSubmitError(parsed.message);
        return;
      }

      // Refresh slots so the newly booked slot immediately appears as Booked
      await loadSlotsForDate(bookingDate);

      setConfirmedBooking({
        id: bookingId,
        name: cleanName,
        phone: cleanPhone,
        date: bookingDate,
        slot: selectedSlot,
        services: selectedServices.map((s) => ({
          name: s.name,
          price: s.price,
        })),
        total: liveTotal,
      });
    } catch (err) {
      const parsed = parseBookingError(err);
      setSubmitError(parsed.message);
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetForNewBooking() {
    setConfirmedBooking(null);
    setSelectedServiceIds([]);
    setSelectedSlot('');
    setSubmitError('');
    loadSlotsForDate(bookingDate);
  }

  // Build pre-filled WhatsApp confirmation link
  function buildWhatsAppUrl(booking) {
    const salonWhatsApp = toWhatsAppDigits(settings.whatsapp);
    const serviceLines = booking.services
      .map((s) => `- ${s.name} (${formatINR(s.price)})`)
      .join('\n');

    const message = [
      `Hello ${settings.salon_name}, I have booked an appointment:`,
      `Name: ${booking.name}`,
      `Phone: ${booking.phone}`,
      `Date: ${formatDateIST(booking.date)}`,
      `Time: ${formatSlot12h(booking.slot)} (IST)`,
      `Services:\n${serviceLines}`,
      `Total: ${formatINR(booking.total)}`,
    ].join('\n');

    return `https://wa.me/${salonWhatsApp}?text=${encodeURIComponent(message)}`;
  }

  const callHref = `tel:+${toWhatsAppDigits(settings.whatsapp)}`;

  return (
    <main className="page-shell">
      {/* 1. Salon Header */}
      <header className="card salon-header">
        <h1 className="salon-title">{settings.salon_name || 'Sanman Hair Art'}</h1>
        <p className="salon-subtitle">Vadodara, India • Book your appointment</p>

        <div className="header-actions">
          <a
            href={DIRECTIONS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline"
          >
            Get Directions
          </a>
          <a href={callHref} className="btn btn-gold-outline">
            Call Salon
          </a>
        </div>
      </header>

      {!isSupabaseConfigured && (
        <div className="alert alert-error">
          Supabase key is missing. Please paste your anon/publishable key into the{' '}
          <code>.env</code> file as <code>VITE_SUPABASE_ANON_KEY</code> and restart the
          dev server.
        </div>
      )}

      {initialError && <div className="alert alert-error">{initialError}</div>}

      {/* Confirmation Card */}
      {confirmedBooking ? (
        <section className="card confirm-card" aria-live="polite">
          <h2 className="card-title">Booking Confirmed</h2>
          <p className="muted-text" style={{ marginTop: 0 }}>
            Thank you, {confirmedBooking.name}! Your slot is reserved.
          </p>

          <div className="confirm-row">
            <span className="muted-text">Date</span>
            <strong>{formatDateIST(confirmedBooking.date)}</strong>
          </div>
          <div className="confirm-row">
            <span className="muted-text">Time</span>
            <strong>{formatSlot12h(confirmedBooking.slot)}</strong>
          </div>

          <ul className="confirm-list">
            {confirmedBooking.services.map((item, idx) => (
              <li key={`${item.name}-${idx}`}>
                <span>{item.name}</span>
                <strong>{formatINR(item.price)}</strong>
              </li>
            ))}
          </ul>

          <div className="confirm-row" style={{ fontSize: '1.1rem', marginBottom: 14 }}>
            <strong>Total</strong>
            <strong style={{ color: 'var(--gold)' }}>
              {formatINR(confirmedBooking.total)}
            </strong>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <a
              href={buildWhatsAppUrl(confirmedBooking)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-block"
            >
              Send on WhatsApp
            </a>
            <button
              type="button"
              className="btn btn-outline btn-block"
              onClick={handleResetForNewBooking}
            >
              Book Another Appointment
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          {/* 2. Services Selection */}
          <section className="card">
            <h2 className="card-title">
              <span>
                <span className="step-badge">1</span>
                Choose Services
              </span>
              {selectedServices.length > 0 && (
                <span className="muted-text">
                  {selectedServices.length} selected
                </span>
              )}
            </h2>

            {initialLoading ? (
              <p className="muted-text">Loading services...</p>
            ) : services.length === 0 ? (
              <p className="muted-text">No active services available right now.</p>
            ) : (
              <div className="service-list">
                {services.map((service) => {
                  const checked = selectedServiceIds.includes(service.id);
                  return (
                    <label
                      key={service.id}
                      className={`service-item ${checked ? 'is-selected' : ''}`}
                    >
                      <span className="service-left">
                        <input
                          type="checkbox"
                          className="service-checkbox"
                          checked={checked}
                          onChange={() => toggleService(service.id)}
                        />
                        <span className="service-name">{service.name}</span>
                      </span>
                      <span className="service-price">
                        {formatINR(service.price)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="total-bar">
              <span>Estimated Total</span>
              <span style={{ color: 'var(--gold)' }}>{formatINR(liveTotal)}</span>
            </div>
          </section>

          {/* 3. Date Picker */}
          <section className="card">
            <h2 className="card-title">
              <span>
                <span className="step-badge">2</span>
                Pick a Date
              </span>
            </h2>

            <div className="field">
              <label htmlFor="booking-date" className="field-label">
                Appointment Date (IST)
              </label>
              <input
                id="booking-date"
                type="date"
                className="input"
                value={bookingDate}
                min={todayIST}
                max={maxDateIST}
                onChange={(e) => {
                  setSubmitError('');
                  setBookingDate(e.target.value || todayIST);
                }}
              />
            </div>
            <p className="muted-text" style={{ margin: '6px 0 0' }}>
              Selected: <strong>{formatDateIST(bookingDate)}</strong>
            </p>
          </section>

          {/* 4. Time Slots */}
          <section className="card">
            <h2 className="card-title">
              <span>
                <span className="step-badge">3</span>
                Pick a Time
              </span>
              <span className="muted-text">IST</span>
            </h2>

            {slotsError && <div className="alert alert-error">{slotsError}</div>}

            <SlotGrid
              slots={visibleSlots}
              bookedSet={bookedSet}
              selectedSlot={selectedSlot}
              onSelectSlot={(slot) => {
                setSubmitError('');
                setSelectedSlot(slot);
              }}
              loading={slotsLoading}
            />
          </section>

          {/* 5. Customer Details */}
          <section className="card">
            <h2 className="card-title">
              <span>
                <span className="step-badge">4</span>
                Your Details
              </span>
            </h2>

            <div className="field">
              <label htmlFor="customer-name" className="field-label">
                Full Name
              </label>
              <input
                id="customer-name"
                type="text"
                className="input"
                placeholder="e.g. Rahul Patel"
                autoComplete="name"
                value={customerName}
                onChange={(e) => {
                  setSubmitError('');
                  setCustomerName(e.target.value);
                }}
              />
            </div>

            <div className="field">
              <label htmlFor="customer-phone" className="field-label">
                10-Digit Mobile Number
              </label>
              <input
                id="customer-phone"
                type="tel"
                inputMode="numeric"
                maxLength={14}
                className="input"
                placeholder="e.g. 9876543210"
                autoComplete="tel"
                value={customerPhone}
                onChange={(e) => {
                  setSubmitError('');
                  setCustomerPhone(e.target.value);
                }}
              />
            </div>
          </section>

          {submitError && <div className="alert alert-error">{submitError}</div>}

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={submitting || initialLoading || !isSupabaseConfigured}
          >
            {submitting
              ? 'Booking your slot...'
              : `Confirm Booking${liveTotal > 0 ? ` • ${formatINR(liveTotal)}` : ''}`}
          </button>
        </form>
      )}

    </main>
  );
}
