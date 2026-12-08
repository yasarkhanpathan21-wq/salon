/**
 * Maps error messages from the create_booking RPC (or network) to friendly English messages.
 * Returns { code, message } so the UI can react specifically to SLOT_TAKEN.
 */
export function parseBookingError(error) {
  const raw = [error?.message, error?.details, error?.hint]
    .filter(Boolean)
    .join(' ')
    .toUpperCase();

  if (raw.includes('SLOT_TAKEN')) {
    return {
      code: 'SLOT_TAKEN',
      message: 'This time slot was just booked by someone else. Please pick another time.',
    };
  }
  if (raw.includes('INVALID_PHONE')) {
    return {
      code: 'INVALID_PHONE',
      message: 'Please enter a valid 10-digit mobile number.',
    };
  }
  if (raw.includes('INVALID_NAME')) {
    return {
      code: 'INVALID_NAME',
      message: 'Please enter the customer name (at least 2 characters).',
    };
  }
  if (raw.includes('INVALID_DATE')) {
    return {
      code: 'INVALID_DATE',
      message: 'Please choose a valid appointment date within the allowed booking window.',
    };
  }
  if (raw.includes('NO_SERVICES')) {
    return {
      code: 'NO_SERVICES',
      message: 'Please select at least one service.',
    };
  }

  return {
    code: 'UNKNOWN',
    message: error?.message || 'Could not save booking. Please try again.',
  };
}

/**
 * Cleans user input down to digits and checks that it is a 10-digit Indian mobile number.
 */
export function normalizePhone10(value) {
  const digits = String(value || '').replace(/\D/g, '');
  // If someone enters +91 or 91 before 10 digits, keep the last 10 digits if 12 digits starting with 91
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

/**
 * Formats a WhatsApp number (e.g. 919724532480 or 10-digit local) into digits with country code.
 */
export function toWhatsAppDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}
