import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { downloadCsv } from '../../lib/csv';
import { supabase } from '../../lib/supabase';
import {
  formatINR,
  formatShortDateIST,
  formatTimestampIST,
  getLastNDaysIST,
  getTodayIST,
} from '../../lib/time';

/**
 * Formats 'YYYY-MM' into 'Dec 2026'.
 */
function formatMonthLabel(monthStr) {
  const ym = String(monthStr || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(ym)) return String(monthStr || '');
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

/**
 * Returns previous calendar month 'YYYY-MM' from a 'YYYY-MM' string.
 */
function getPrevYearMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default function AnalyticsTab() {
  const [monthlyRevenue, setMonthlyRevenue] = useState([]);
  const [servicePopularity, setServicePopularity] = useState([]);
  const [customerStats, setCustomerStats] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');

  async function loadAnalytics() {
    setLoading(true);
    setError('');
    try {
      const [revRes, svcRes, custRes, bookRes] = await Promise.all([
        supabase
          .from('monthly_revenue')
          .select('month, bookings, revenue')
          .order('month', { ascending: true }),
        supabase
          .from('service_popularity')
          .select('service, times, revenue')
          .order('times', { ascending: false }),
        supabase
          .from('customer_stats')
          .select('id, name, phone, visits, total_spent, last_visit, no_shows'),
        supabase
          .from('bookings')
          .select(
            'id, booking_date, slot, items, total, advance_paid, status, notes, created_at, customers(name, phone)'
          )
          .order('booking_date', { ascending: false })
          .order('slot', { ascending: false }),
      ]);

      if (revRes.error) throw revRes.error;
      if (svcRes.error) throw svcRes.error;
      if (custRes.error) throw custRes.error;
      if (bookRes.error) throw bookRes.error;

      setMonthlyRevenue(revRes.data || []);
      setServicePopularity(svcRes.data || []);
      setCustomerStats(custRes.data || []);
      setBookings(bookRes.data || []);
    } catch (err) {
      setError(err?.message || 'Could not load analytics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAnalytics();
  }, []);

  const todayIST = getTodayIST();
  const currentMonthYM = todayIST.slice(0, 7);
  const lastMonthYM = getPrevYearMonth(currentMonthYM);

  // This month vs last month revenue
  const monthSummary = useMemo(() => {
    let thisMonth = { revenue: 0, bookings: 0 };
    let lastMonth = { revenue: 0, bookings: 0 };

    for (const row of monthlyRevenue) {
      const ym = String(row.month || '').slice(0, 7);
      if (ym === currentMonthYM) {
        thisMonth = {
          revenue: Number(row.revenue) || 0,
          bookings: Number(row.bookings) || 0,
        };
      } else if (ym === lastMonthYM) {
        lastMonth = {
          revenue: Number(row.revenue) || 0,
          bookings: Number(row.bookings) || 0,
        };
      }
    }
    return { thisMonth, lastMonth };
  }, [monthlyRevenue, currentMonthYM, lastMonthYM]);

  // Repeat customer rate (2+ visits)
  const repeatStats = useMemo(() => {
    const total = customerStats.length;
    const repeatCount = customerStats.filter((c) => (Number(c.visits) || 0) >= 2).length;
    const rate = total > 0 ? Math.round((repeatCount / total) * 100) : 0;
    return { total, repeatCount, rate };
  }, [customerStats]);

  // No-show rate
  const noShowStats = useMemo(() => {
    const validBookings = bookings.filter((b) => b.status !== 'cancelled');
    const total = validBookings.length;
    const noShows = validBookings.filter((b) => b.status === 'no_show').length;
    const rate = total > 0 ? Math.round((noShows / total) * 100) : 0;
    return { total, noShows, rate };
  }, [bookings]);

  // Monthly revenue chart data
  const monthlyChartData = useMemo(
    () =>
      monthlyRevenue.slice(-6).map((row) => ({
        label: formatMonthLabel(row.month),
        revenue: Number(row.revenue) || 0,
        bookings: Number(row.bookings) || 0,
      })),
    [monthlyRevenue]
  );

  // Bookings per day for the last 30 days (IST)
  const daily30Data = useMemo(() => {
    const last30 = getLastNDaysIST(30);
    const counts = new Map(last30.map((d) => [d, 0]));

    for (const b of bookings) {
      if (b.status === 'cancelled') continue;
      if (counts.has(b.booking_date)) {
        counts.set(b.booking_date, counts.get(b.booking_date) + 1);
      }
    }

    return last30.map((d) => ({
      date: formatShortDateIST(d),
      bookings: counts.get(d) || 0,
    }));
  }, [bookings]);

  // Busiest hours chart data
  const busiestHoursData = useMemo(() => {
    const hourCounts = new Map();
    for (const b of bookings) {
      if (b.status === 'cancelled' || !b.slot) continue;
      const hour = Number(String(b.slot).slice(0, 2));
      if (Number.isNaN(hour)) continue;
      hourCounts.set(hour, (hourCounts.get(hour) || 0) + 1);
    }

    return Array.from(hourCounts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([hour, count]) => {
        const period = hour >= 12 ? 'PM' : 'AM';
        const h12 = hour % 12 === 0 ? 12 : hour % 12;
        return {
          hourLabel: `${h12} ${period}`,
          bookings: count,
        };
      });
  }, [bookings]);

  // Top services chart data
  const topServicesData = useMemo(
    () =>
      servicePopularity.slice(0, 8).map((s) => ({
        service: s.service,
        times: Number(s.times) || 0,
        revenue: Number(s.revenue) || 0,
      })),
    [servicePopularity]
  );

  function handleDownloadBookingsCsv() {
    setExporting('bookings');
    try {
      const headers = [
        { key: 'booking_date', label: 'Date' },
        { key: 'slot', label: 'Time Slot' },
        { key: 'customer_name', label: 'Customer Name' },
        { key: 'customer_phone', label: 'Phone' },
        { key: 'services', label: 'Services' },
        { key: 'total', label: 'Total (INR)' },
        { key: 'advance_paid', label: 'Advance Paid (INR)' },
        { key: 'status', label: 'Status' },
        { key: 'notes', label: 'Notes' },
        { key: 'created_at', label: 'Created At (IST)' },
      ];

      const rows = bookings.map((b) => ({
        booking_date: b.booking_date,
        slot: String(b.slot || '').slice(0, 5),
        customer_name: b.customers?.name || '',
        customer_phone: b.customers?.phone || '',
        services: Array.isArray(b.items)
          ? b.items.map((i) => `${i.name} (${i.price})`).join('; ')
          : '',
        total: b.total ?? 0,
        advance_paid: b.advance_paid ?? 0,
        status: b.status,
        notes: b.notes || '',
        created_at: formatTimestampIST(b.created_at),
      }));

      downloadCsv(`sanman-bookings-${todayIST}.csv`, headers, rows);
    } finally {
      setExporting('');
    }
  }

  function handleDownloadCustomersCsv() {
    setExporting('customers');
    try {
      const headers = [
        { key: 'name', label: 'Name' },
        { key: 'phone', label: 'Phone' },
        { key: 'visits', label: 'Visits' },
        { key: 'total_spent', label: 'Total Spent (INR)' },
        { key: 'last_visit', label: 'Last Visit' },
        { key: 'no_shows', label: 'No Shows' },
      ];

      const rows = customerStats.map((c) => ({
        name: c.name,
        phone: c.phone,
        visits: c.visits ?? 0,
        total_spent: c.total_spent ?? 0,
        last_visit: c.last_visit ? String(c.last_visit).slice(0, 10) : '',
        no_shows: c.no_shows ?? 0,
      }));

      downloadCsv(`sanman-customers-${todayIST}.csv`, headers, rows);
    } finally {
      setExporting('');
    }
  }

  if (loading) {
    return (
      <div className="card">
        <p className="muted-text" style={{ margin: 0 }}>
          Loading salon analytics...
        </p>
      </div>
    );
  }

  if (error) {
    return <div className="alert alert-error">{error}</div>;
  }

  return (
    <div>
      {/* CSV Downloads & Refresh */}
      <section className="card">
        <div className="row-between">
          <h2 className="card-title" style={{ margin: 0 }}>
            Reports & Export
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-gold-outline btn-sm"
              disabled={exporting === 'bookings'}
              onClick={handleDownloadBookingsCsv}
            >
              Download Bookings CSV
            </button>
            <button
              type="button"
              className="btn btn-gold-outline btn-sm"
              disabled={exporting === 'customers'}
              onClick={handleDownloadCustomersCsv}
            >
              Download Customers CSV
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={loadAnalytics}
            >
              Refresh
            </button>
          </div>
        </div>
      </section>

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">This Month Revenue</div>
          <div className="kpi-value" style={{ color: 'var(--gold)' }}>
            {formatINR(monthSummary.thisMonth.revenue)}
          </div>
          <div className="kpi-sub">
            {monthSummary.thisMonth.bookings} completed/active
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Last Month Revenue</div>
          <div className="kpi-value">{formatINR(monthSummary.lastMonth.revenue)}</div>
          <div className="kpi-sub">
            {monthSummary.lastMonth.bookings} completed/active
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Repeat Customers</div>
          <div className="kpi-value">{repeatStats.rate}%</div>
          <div className="kpi-sub">
            {repeatStats.repeatCount} of {repeatStats.total} (2+ visits)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">No-Show Rate</div>
          <div className="kpi-value">{noShowStats.rate}%</div>
          <div className="kpi-sub">
            {noShowStats.noShows} of {noShowStats.total} bookings
          </div>
        </div>
      </div>

      {/* Monthly Revenue Chart */}
      <section className="card">
        <h3 className="card-title">Monthly Revenue</h3>
        {monthlyChartData.length === 0 ? (
          <p className="muted-text">No monthly revenue data yet.</p>
        ) : (
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="label" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(val) => formatINR(val)} />
                <Bar dataKey="revenue" name="Revenue" fill="#b8860b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Bookings Per Day (Last 30 Days) */}
      <section className="card">
        <h3 className="card-title">
          <span>Bookings Per Day (Last 30 Days)</span>
          <span className="muted-text">Excl. cancelled</span>
        </h3>
        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={daily30Data}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
              <XAxis dataKey="date" fontSize={11} interval={4} />
              <YAxis allowDecimals={false} fontSize={12} />
              <Tooltip />
              <Bar dataKey="bookings" name="Bookings" fill="#b8860b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Busiest Hours */}
      <section className="card">
        <h3 className="card-title">Busiest Hours</h3>
        {busiestHoursData.length === 0 ? (
          <p className="muted-text">No booking hour data yet.</p>
        ) : (
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={busiestHoursData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="hourLabel" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Bar dataKey="bookings" name="Bookings" fill="#b8860b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Top Services */}
      <section className="card">
        <h3 className="card-title">Top Services</h3>
        {topServicesData.length === 0 ? (
          <p className="muted-text">No service popularity data yet.</p>
        ) : (
          <>
            <div className="chart-box" style={{ marginBottom: 14 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topServicesData} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis type="number" allowDecimals={false} fontSize={12} />
                  <YAxis dataKey="service" type="category" width={110} fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="times" name="Times Booked" fill="#b8860b" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {servicePopularity.map((s) => (
                <div
                  key={s.service}
                  className="row-between"
                  style={{
                    padding: '6px 0',
                    borderBottom: '1px solid var(--border)',
                    fontSize: '0.92rem',
                  }}
                >
                  <span>{s.service}</span>
                  <span>
                    <strong>{s.times}</strong> bookings •{' '}
                    <strong style={{ color: 'var(--gold)' }}>
                      {formatINR(s.revenue)}
                    </strong>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
