import { supabase } from './supabase';

// Default settings used as fallback while loading or if a key is missing
export const DEFAULT_SETTINGS = {
  salon_name: 'Sanman Hair Art',
  whatsapp: '919724532480',
  first_slot: '10:00',
  last_slot: '20:30',
  slot_minutes: '30',
  max_advance_days: '60',
};

/**
 * Fetches key/value rows from the settings table and merges with defaults.
 */
export async function fetchSalonSettings() {
  const { data, error } = await supabase.from('settings').select('key, value');
  if (error) throw error;

  const merged = { ...DEFAULT_SETTINGS };
  for (const row of data || []) {
    if (row.key) {
      merged[row.key] = row.value;
    }
  }
  return merged;
}

/**
 * Fetches active services ordered by sort_order for booking forms.
 */
export async function fetchActiveServices() {
  const { data, error } = await supabase
    .from('services')
    .select('id, name, price, active, sort_order')
    .eq('active', true)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw error;
  return data || [];
}

/**
 * Fetches taken slots for a given 'YYYY-MM-DD' date from the public booked_slots view.
 * Returns a Set of 'HH:MM' strings (first 5 characters of slot).
 */
export async function fetchBookedSlotSet(bookingDate) {
  const { data, error } = await supabase
    .from('booked_slots')
    .select('slot')
    .eq('booking_date', bookingDate);

  if (error) throw error;

  const taken = new Set();
  for (const row of data || []) {
    if (row.slot) {
      taken.add(String(row.slot).slice(0, 5));
    }
  }
  return taken;
}
