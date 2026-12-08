import React, { useEffect, useMemo, useState } from 'react';
import { toWhatsAppDigits } from '../../lib/bookingErrors';
import { supabase } from '../../lib/supabase';
import { formatDateIST, formatINR, formatSlot12h } from '../../lib/time';

export default function CustomersTab() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  // Selected customer history state
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);
  const [historyByCustomer, setHistoryByCustomer] = useState({});
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  async function loadCustomers() {
    setLoading(true);
    setError('');
    try {
      const { data, error: fetchErr } = await supabase
        .from('customer_stats')
        .select('id, name, phone, visits, total_spent, last_visit, no_shows')
        .order('last_visit', { ascending: false, nullsFirst: false });

      if (fetchErr) throw fetchErr;
      setCustomers(data || []);
    } catch (err) {
      setError(err?.message || 'Could not load customers.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCustomers();
  }, []);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => {
      const name = String(c.name || '').toLowerCase();
      const phone = String(c.phone || '').toLowerCase();
      return name.includes(q) || phone.includes(q);
    });
  }, [customers, search]);

  async function handleSelectCustomer(customerId) {
    if (selectedCustomerId === customerId) {
      setSelectedCustomerId(null);
      return;
    }

    setSelectedCustomerId(customerId);
    setHistoryError('');

    if (historyByCustomer[customerId]) {
      return;
    }

    setHistoryLoading(true);
    try {
      const { data, error: histErr } = await supabase
        .from('bookings')
        .select('id, booking_date, slot, items, total, advance_paid, status, notes')
        .eq('customer_id', customerId)
        .order('booking_date', { ascending: false })
        .order('slot', { ascending: false });

      if (histErr) throw histErr;

      setHistoryByCustomer((prev) => ({
        ...prev,
        [customerId]: data || [],
      }));
    } catch (err) {
      setHistoryError(err?.message || 'Could not load booking history.');
    } finally {
      setHistoryLoading(false);
    }
  }

  return (
    <div>
      <section className="card">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <h2 className="card-title" style={{ margin: 0 }}>
            Customers ({customers.length})
          </h2>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadCustomers}
            disabled={loading}
          >
            Refresh
          </button>
        </div>

        <input
          type="search"
          className="input"
          placeholder="Search by name or 10-digit phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </section>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card">
          <p className="muted-text" style={{ margin: 0 }}>
            Loading customers...
          </p>
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="card">
          <p className="muted-text" style={{ margin: 0 }}>
            No matching customers found.
          </p>
        </div>
      ) : (
        filteredCustomers.map((customer) => {
          const isOpen = selectedCustomerId === customer.id;
          const history = historyByCustomer[customer.id] || [];
          const waDigits = toWhatsAppDigits(customer.phone);

          return (
            <article key={customer.id} className="card">
              <div
                role="button"
                tabIndex={0}
                onClick={() => handleSelectCustomer(customer.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectCustomer(customer.id);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <div className="row-between">
                  <div>
                    <strong style={{ fontSize: '1.05rem' }}>{customer.name}</strong>
                    <div className="muted-text">{customer.phone}</div>
                  </div>
                  <strong style={{ color: 'var(--gold)' }}>
                    {formatINR(customer.total_spent)}
                  </strong>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 12,
                    marginTop: 8,
                    fontSize: '0.86rem',
                    color: 'var(--muted)',
                  }}
                >
                  <span>Visits: <strong>{customer.visits ?? 0}</strong></span>
                  <span>No-shows: <strong>{customer.no_shows ?? 0}</strong></span>
                  <span>
                    Last visit:{' '}
                    <strong>
                      {customer.last_visit
                        ? formatDateIST(String(customer.last_visit).slice(0, 10))
                        : '—'}
                    </strong>
                  </span>
                </div>
              </div>

              {isOpen && (
                <div
                  style={{
                    marginTop: 12,
                    paddingTop: 12,
                    borderTop: '1px solid var(--border)',
                  }}
                >
                  <div className="row-between" style={{ marginBottom: 10 }}>
                    <strong>Booking History</strong>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <a
                        href={`tel:+${waDigits}`}
                        className="btn btn-outline btn-sm"
                      >
                        Call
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
                  </div>

                  {historyError && (
                    <div className="alert alert-error">{historyError}</div>
                  )}

                  {historyLoading && !historyByCustomer[customer.id] ? (
                    <p className="muted-text">Loading history...</p>
                  ) : history.length === 0 ? (
                    <p className="muted-text">No bookings found for this customer.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {history.map((b) => {
                        const items = Array.isArray(b.items) ? b.items : [];
                        return (
                          <div
                            key={b.id}
                            style={{
                              padding: 10,
                              borderRadius: 10,
                              background: 'var(--bg)',
                              border: '1px solid var(--border)',
                              fontSize: '0.9rem',
                            }}
                          >
                            <div className="row-between">
                              <strong>
                                {formatDateIST(b.booking_date)} • {formatSlot12h(b.slot)}
                              </strong>
                              <span className={`status-pill status-${b.status}`}>
                                {b.status.replace('_', ' ')}
                              </span>
                            </div>
                            <div className="muted-text" style={{ marginTop: 4 }}>
                              {items.map((i) => i.name).join(', ') || 'Services'} —{' '}
                              <strong>{formatINR(b.total)}</strong>
                              {Number(b.advance_paid) > 0 &&
                                ` (Adv: ${formatINR(b.advance_paid)})`}
                            </div>
                            {b.notes && (
                              <div className="muted-text" style={{ marginTop: 2 }}>
                                Note: {b.notes}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}
