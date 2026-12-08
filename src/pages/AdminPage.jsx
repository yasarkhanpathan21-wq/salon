import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AnalyticsTab from '../components/admin/AnalyticsTab';
import CustomersTab from '../components/admin/CustomersTab';
import NewBookingTab from '../components/admin/NewBookingTab';
import ServicesTab from '../components/admin/ServicesTab';
import SettingsTab from '../components/admin/SettingsTab';
import TodayTab from '../components/admin/TodayTab';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const ADMIN_TABS = [
  { id: 'today', label: 'Today' },
  { id: 'new_booking', label: 'New Booking' },
  { id: 'services', label: 'Services' },
  { id: 'customers', label: 'Customers' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'settings', label: 'Settings' },
];

export default function AdminPage() {
  const [adminUser, setAdminUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState('today');

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  /**
   * Checks whether the given Supabase Auth user exists in the admins table.
   * Signs out and returns false if not authorised.
   */
  async function verifyAdminAccess(user) {
    if (!user) return false;

    const { data, error } = await supabase
      .from('admins')
      .select('user_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error || !data) {
      await supabase.auth.signOut();
      return false;
    }

    return true;
  }

  // Restore existing session on page load
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setCheckingAuth(false);
      return;
    }

    let cancelled = false;

    async function restoreSession() {
      setCheckingAuth(true);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.user) {
          if (!cancelled) setAdminUser(null);
          return;
        }

        const isAdmin = await verifyAdminAccess(session.user);
        if (cancelled) return;

        if (!isAdmin) {
          setAdminUser(null);
          setAuthError('Not authorised');
        } else {
          setAdminUser(session.user);
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError(err?.message || 'Could not verify login session.');
        }
      } finally {
        if (!cancelled) setCheckingAuth(false);
      }
    }

    restoreSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setAdminUser(null);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setAuthError('Please enter both email and password.');
      return;
    }

    setSigningIn(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        setAuthError(error.message || 'Login failed.');
        return;
      }

      const isAdmin = await verifyAdminAccess(data.user);
      if (!isAdmin) {
        setAdminUser(null);
        setAuthError('Not authorised');
        return;
      }

      setAdminUser(data.user);
      setPassword('');
    } catch (err) {
      setAuthError(err?.message || 'Unable to sign in right now.');
    } finally {
      setSigningIn(false);
    }
  }

  async function handleLogout() {
    setAuthError('');
    await supabase.auth.signOut();
    setAdminUser(null);
  }

  // Loading state while verifying initial auth session
  if (checkingAuth) {
    return (
      <main className="page-shell">
        <div className="card">
          <p className="muted-text" style={{ margin: 0 }}>
            Checking admin session...
          </p>
        </div>
      </main>
    );
  }

  // Login screen when not signed in as an admin
  if (!adminUser) {
    return (
      <main className="page-shell">
        <header className="card salon-header">
          <h1 className="salon-title">Sanman Hair Art</h1>
          <p className="salon-subtitle" style={{ marginBottom: 0 }}>
            Owner Dashboard Login
          </p>
        </header>

        {!isSupabaseConfigured && (
          <div className="alert alert-error">
            Supabase key is missing. Please paste your anon/publishable key into{' '}
            <code>.env</code> as <code>VITE_SUPABASE_ANON_KEY</code> and restart the
            dev server.
          </div>
        )}

        <section className="card">
          <h2 className="card-title">Sign In</h2>

          {authError && <div className="alert alert-error">{authError}</div>}

          <form onSubmit={handleLogin}>
            <div className="field">
              <label htmlFor="admin-email" className="field-label">
                Owner Email
              </label>
              <input
                id="admin-email"
                type="email"
                className="input"
                autoComplete="email"
                placeholder="owner@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="admin-password" className="field-label">
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                className="input"
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={signingIn || !isSupabaseConfigured}
            >
              {signingIn ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </section>

        <footer className="footer-link">
          <Link to="/">Back to Customer Booking Page</Link>
        </footer>
      </main>
    );
  }

  // Authenticated owner dashboard
  return (
    <main className="page-shell page-shell--admin">
      <header className="card admin-topbar">
        <div>
          <h1 className="salon-title" style={{ fontSize: '1.45rem', margin: 0 }}>
            Sanman Hair Art
          </h1>
          <div className="muted-text" style={{ fontSize: '0.84rem' }}>
            Owner Dashboard • {adminUser.email}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link to="/" className="btn btn-outline btn-sm">
            Public Page
          </Link>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={handleLogout}
          >
            Logout
          </button>
        </div>
      </header>

      {/* Scrollable tab bar */}
      <nav className="admin-tabs" aria-label="Dashboard sections">
        {ADMIN_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`tab-btn ${activeTab === tab.id ? 'is-active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === 'today' && <TodayTab />}
      {activeTab === 'new_booking' && (
        <NewBookingTab onBookingCreated={() => setActiveTab('today')} />
      )}
      {activeTab === 'services' && <ServicesTab />}
      {activeTab === 'customers' && <CustomersTab />}
      {activeTab === 'analytics' && <AnalyticsTab />}
      {activeTab === 'settings' && <SettingsTab />}
    </main>
  );
}
