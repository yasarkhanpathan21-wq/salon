import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { formatINR } from '../../lib/time';

export default function ServicesTab() {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState('');

  // New service form state
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [adding, setAdding] = useState(false);

  // Editable drafts keyed by service.id
  const [drafts, setDrafts] = useState({});

  async function loadServices() {
    setLoading(true);
    setError('');
    try {
      const { data, error: fetchErr } = await supabase
        .from('services')
        .select('id, name, price, active, sort_order')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (fetchErr) throw fetchErr;
      const list = data || [];
      setServices(list);

      const initialDrafts = {};
      for (const s of list) {
        initialDrafts[s.id] = {
          name: s.name,
          price: String(s.price),
          sort_order: String(s.sort_order ?? 0),
        };
      }
      setDrafts(initialDrafts);
    } catch (err) {
      setError(err?.message || 'Could not load services.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadServices();
  }, []);

  async function handleAddService(e) {
    e.preventDefault();
    setError('');

    const cleanName = newName.trim();
    const priceNum = Number(newPrice);
    if (!cleanName) {
      setError('Please enter a service name.');
      return;
    }
    if (Number.isNaN(priceNum) || priceNum < 0) {
      setError('Please enter a valid price.');
      return;
    }

    const nextSortOrder =
      services.length > 0
        ? Math.max(...services.map((s) => Number(s.sort_order) || 0)) + 10
        : 10;

    setAdding(true);
    try {
      const { error: insertErr } = await supabase.from('services').insert({
        name: cleanName,
        price: Math.round(priceNum),
        active: true,
        sort_order: nextSortOrder,
      });

      if (insertErr) throw insertErr;
      setNewName('');
      setNewPrice('');
      await loadServices();
    } catch (err) {
      setError(err?.message || 'Could not add service.');
    } finally {
      setAdding(false);
    }
  }

  async function handleSaveService(serviceId) {
    const draft = drafts[serviceId];
    if (!draft) return;

    const cleanName = draft.name.trim();
    const priceNum = Number(draft.price);
    const sortNum = Number(draft.sort_order);

    if (!cleanName) {
      setError('Service name cannot be empty.');
      return;
    }
    if (Number.isNaN(priceNum) || priceNum < 0) {
      setError('Service price must be 0 or more.');
      return;
    }

    setSavingId(serviceId);
    setError('');
    try {
      const { error: updateErr } = await supabase
        .from('services')
        .update({
          name: cleanName,
          price: Math.round(priceNum),
          sort_order: Number.isNaN(sortNum) ? 0 : Math.round(sortNum),
        })
        .eq('id', serviceId);

      if (updateErr) throw updateErr;
      await loadServices();
    } catch (err) {
      setError(err?.message || 'Could not update service.');
    } finally {
      setSavingId('');
    }
  }

  async function handleToggleActive(service) {
    setSavingId(service.id);
    setError('');
    try {
      const { error: updateErr } = await supabase
        .from('services')
        .update({ active: !service.active })
        .eq('id', service.id);

      if (updateErr) throw updateErr;
      setServices((prev) =>
        prev.map((s) =>
          s.id === service.id ? { ...s, active: !s.active } : s
        )
      );
    } catch (err) {
      setError(err?.message || 'Could not toggle service visibility.');
    } finally {
      setSavingId('');
    }
  }

  async function handleMove(index, direction) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= services.length) return;

    const current = services[index];
    const neighbor = services[targetIndex];
    const currentOrder = Number(current.sort_order) || index * 10;
    const neighborOrder = Number(neighbor.sort_order) || targetIndex * 10;

    // Ensure distinct sort_order values if both happened to be equal
    const newCurrentOrder =
      currentOrder === neighborOrder ? targetIndex * 10 : neighborOrder;
    const newNeighborOrder =
      currentOrder === neighborOrder ? index * 10 : currentOrder;

    setSavingId(current.id);
    setError('');
    try {
      const [resA, resB] = await Promise.all([
        supabase
          .from('services')
          .update({ sort_order: newCurrentOrder })
          .eq('id', current.id),
        supabase
          .from('services')
          .update({ sort_order: newNeighborOrder })
          .eq('id', neighbor.id),
      ]);

      if (resA.error) throw resA.error;
      if (resB.error) throw resB.error;
      await loadServices();
    } catch (err) {
      setError(err?.message || 'Could not reorder services.');
    } finally {
      setSavingId('');
    }
  }

  function updateDraft(id, field, value) {
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] || { name: '', price: '0', sort_order: '0' }),
        [field]: value,
      },
    }));
  }

  return (
    <div>
      {error && <div className="alert alert-error">{error}</div>}

      {/* Add Service Card */}
      <section className="card">
        <h2 className="card-title">Add New Service</h2>
        <form onSubmit={handleAddService}>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="new-svc-name" className="field-label">
                Service Name
              </label>
              <input
                id="new-svc-name"
                type="text"
                className="input"
                placeholder="e.g. Haircut + Beard"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="new-svc-price" className="field-label">
                Price (₹)
              </label>
              <input
                id="new-svc-price"
                type="number"
                min="0"
                className="input"
                placeholder="250"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
              />
            </div>
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={adding}
          >
            {adding ? 'Adding...' : 'Add Service'}
          </button>
        </form>
      </section>

      {/* Services List */}
      <section className="card">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <h2 className="card-title" style={{ margin: 0 }}>
            Manage Services ({services.length})
          </h2>
          <span className="muted-text">Hidden services stay in history</span>
        </div>

        {loading ? (
          <p className="muted-text">Loading services...</p>
        ) : services.length === 0 ? (
          <p className="muted-text">No services added yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {services.map((service, index) => {
              const draft = drafts[service.id] || {
                name: service.name,
                price: String(service.price),
                sort_order: String(service.sort_order ?? 0),
              };
              const isBusy = savingId === service.id;

              return (
                <div
                  key={service.id}
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'var(--bg)',
                    opacity: service.active ? 1 : 0.72,
                  }}
                >
                  <div className="row-between" style={{ marginBottom: 8 }}>
                    <strong>
                      {service.name} ({formatINR(service.price)})
                    </strong>
                    <span
                      className={`status-pill ${
                        service.active ? 'status-done' : 'status-cancelled'
                      }`}
                    >
                      {service.active ? 'Visible' : 'Hidden'}
                    </span>
                  </div>

                  <div className="grid-2" style={{ marginBottom: 8 }}>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">Name</label>
                      <input
                        type="text"
                        className="input"
                        value={draft.name}
                        onChange={(e) =>
                          updateDraft(service.id, 'name', e.target.value)
                        }
                      />
                    </div>
                    <div className="grid-2" style={{ gap: 8 }}>
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label className="field-label">Price (₹)</label>
                        <input
                          type="number"
                          min="0"
                          className="input"
                          value={draft.price}
                          onChange={(e) =>
                            updateDraft(service.id, 'price', e.target.value)
                          }
                        />
                      </div>
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label className="field-label">Order</label>
                        <input
                          type="number"
                          className="input"
                          value={draft.sort_order}
                          onChange={(e) =>
                            updateDraft(service.id, 'sort_order', e.target.value)
                          }
                        />
                      </div>
                    </div>
                  </div>

                  <div className="row-between">
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={isBusy || index === 0}
                        onClick={() => handleMove(index, -1)}
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={isBusy || index === services.length - 1}
                        onClick={() => handleMove(index, 1)}
                      >
                        Down
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={isBusy}
                        onClick={() => handleToggleActive(service)}
                      >
                        {service.active ? 'Hide' : 'Show'}
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isBusy}
                      onClick={() => handleSaveService(service.id)}
                    >
                      {isBusy ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
