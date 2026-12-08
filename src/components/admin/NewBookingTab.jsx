import React, { useEffect, useMemo, useState } from 'react';
import { normalizePhone10, parseBookingError } from '../../lib/bookingErrors';
import {
  DEFAULT_SETTINGS,
  fetchActiveServices,
  fetchBookedSlotSet,
  fetchSalonSettings,
} from '../../lib/salonData';
import { supabase } from '../../lib/supabase';
import {
  addDaysToDateStr,
  formatDateIST,
  formatINR,
  formatSlot12h,
  generateTimeSlots,
  getNowMinutesIST,
  getTodayIST,
  timeToMinutes,
} from '../../lib/time';
import SlotGrid from '../SlotGrid';

export default function NewBookingTab({ onBookingCreated }) {
  const todayIST = getTodayIST();

  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedServiceIds, setSelectedServiceIds] = useState([]);
  const [bookingDate, setBookingDate] = useState(todayIST);
  const [bookedSet, setBookedSet] = useState(new Set());
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const [loadedSettings, loadedServices] = await Promise.all([
          fetchSalonSettings(),
          fetchActiveServices(),
        ]);
        if (cancelled) return;
        setSettings(loadedSettings);
        setServices(loadedServices);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err?.message || 'Could not load services or settings.');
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

  async function refreshSlots(dateStr) {
    setSlotsLoading(true);
    try {
      const taken = await fetchBookedSlotSet(dateStr);
      setBookedSet(taken);
      return taken;
    } catch (err) {
      setSubmitError(err?.message || 'Could not load slots.');
      return new Set();
    } finally {
      setSlotsLoading(false);
    }
  }

  useEffect(() => {
    setSelectedSlot('');
    refreshSlots(bookingDate);
  }, [bookingDate]);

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

  // For today, hide slots that are fully over (the slot running right now stays)
  const visibleSlots = useMemo(() => {
    if (bookingDate !== todayIST) return allSlots;
    const nowMin = getNowMinutesIST();
    const step = Math.max(5, Number(settings.slot_minutes) || 30);
    return allSlots.filter((slot) => timeToMinutes(slot) + step > nowMin);
  }, [allSlots, bookingDate, todayIST, settings.slot_minutes]);

  const liveTotal = useMemo(
    () =>
      services
        .filter((s) => selectedServiceIds.includes(s.id))
        .reduce((sum, s) => sum + (Number(s.price) || 0), 0),
    [services, selectedServiceIds]
  );

  function toggleService(id) {
    setSubmitError('');
    setSuccessMsg('');
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');
    setSuccessMsg('');

    const cleanName = customerName.trim();
    const cleanPhone = normalizePhone10(customerPhone);

    if (selectedServiceIds.length === 0) {
      setSubmitError('Please select at least one service.');
      return;
    }
    if (!bookingDate || bookingDate < todayIST || bookingDate > maxDateIST) {
      setSubmitError('Please choose a valid appointment date.');
      return;
    }
    if (!selectedSlot) {
      setSubmitError('Please select a time slot.');
      return;
    }
    if (cleanName.length < 2) {
      setSubmitError('Please enter customer name.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setSubmitError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const latestBooked = await refreshSlots(bookingDate);
      if (latestBooked.has(selectedSlot)) {
        setSelectedSlot('');
        setSubmitError(
          'This time slot was just booked. Please pick another time.'
        );
        return;
      }

      const { error } = await supabase.rpc('create_booking', {
        p_name: cleanName,
        p_phone: cleanPhone,
        p_date: bookingDate,
        p_slot: selectedSlot,
        p_service_ids: selectedServiceIds,
      });

      if (error) {
        const parsed = parseBookingError(error);
        if (parsed.code === 'SLOT_TAKEN') {
          await refreshSlots(bookingDate);
          setSelectedSlot('');
        }
        setSubmitError(parsed.message);
        return;
      }

      await refreshSlots(bookingDate);
      setSuccessMsg(
        `Walk-in / phone booking created for ${cleanName} on ${formatDateIST(
          bookingDate
        )} at ${formatSlot12h(selectedSlot)}.`
      );
      setSelectedServiceIds([]);
      setSelectedSlot('');
      setCustomerName('');
      setCustomerPhone('');
    } catch (err) {
      setSubmitError(parseBookingError(err).message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="card">
        <p className="muted-text" style={{ margin: 0 }}>
          Loading walk-in booking form...
        </p>
      </div>
    );
  }

  if (loadError) {
    return <div className="alert alert-error">{loadError}</div>;
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {successMsg && (
        <div className="alert alert-success">
          <div className="row-between">
            <span>{successMsg}</span>
            {onBookingCreated && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={onBookingCreated}
              >
                View Today
              </button>
            )}
          </div>
        </div>
      )}

      <section className="card">
        <h2 className="card-title">Walk-in / Phone Booking</h2>

        <div className="grid-2">
          <div className="field">
            <label htmlFor="admin-cust-name" className="field-label">
              Customer Name
            </label>
            <input
              id="admin-cust-name"
              type="text"
              className="input"
              placeholder="Customer name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="admin-cust-phone" className="field-label">
              10-Digit Mobile
            </label>
            <input
              id="admin-cust-phone"
              type="tel"
              inputMode="numeric"
              maxLength={14}
              className="input"
              placeholder="9876543210"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="admin-book-date" className="field-label">
            Date (IST)
          </label>
          <input
            id="admin-book-date"
            type="date"
            className="input"
            value={bookingDate}
            min={todayIST}
            max={maxDateIST}
            onChange={(e) => setBookingDate(e.target.value || todayIST)}
          />
        </div>
      </section>

      <section className="card">
        <h3 className="card-title">Services</h3>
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
                <span className="service-price">{formatINR(service.price)}</span>
              </label>
            );
          })}
        </div>
        <div className="total-bar">
          <span>Total</span>
          <span style={{ color: 'var(--gold)' }}>{formatINR(liveTotal)}</span>
        </div>
      </section>

      <section className="card">
        <h3 className="card-title">Time Slot (IST)</h3>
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

      {submitError && <div className="alert alert-error">{submitError}</div>}

      <button
        type="submit"
        className="btn btn-primary btn-block"
        disabled={submitting}
      >
        {submitting ? 'Creating Booking...' : 'Create Booking'}
      </button>
    </form>
  );
}
