import React from 'react';
import { formatSlot12h } from '../lib/time';

/**
 * Reusable 4-column time slot grid.
 * Shows taken slots greyed out, disabled, and labeled "Booked".
 */
export default function SlotGrid({
  slots,
  bookedSet,
  selectedSlot,
  onSelectSlot,
  loading,
}) {
  if (loading) {
    return <p className="muted-text">Loading available time slots...</p>;
  }

  if (!slots.length) {
    return <p className="muted-text">No time slots left for this day. Please pick another date.</p>;
  }

  return (
    <div className="slot-grid" role="group" aria-label="Time slots">
      {slots.map((slot) => {
        const isBooked = bookedSet.has(slot);
        const isSelected = selectedSlot === slot && !isBooked;

        return (
          <button
            key={slot}
            type="button"
            disabled={isBooked}
            onClick={() => onSelectSlot(slot)}
            className={`slot-btn ${isBooked ? 'is-booked' : ''} ${
              isSelected ? 'is-selected' : ''
            }`}
            aria-pressed={isSelected}
          >
            <span>{formatSlot12h(slot)}</span>
            {isBooked && <span className="slot-booked-tag">Booked</span>}
          </button>
        );
      })}
    </div>
  );
}
