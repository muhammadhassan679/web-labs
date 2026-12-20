import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function CreateRequestPage() {
  const { token } = useAuth();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    title: '',
    description: '',
    categoryId: '',
    building: '',
    room: '',
    priority: 'MEDIUM',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiRequest('/categories', { token })
      .then((cats) => {
        setCategories(cats);
        if (cats.length > 0) {
          setForm((prev) => ({ ...prev, categoryId: String(cats[0].id) }));
        }
      })
      .catch((err) => setError(err.message));
  }, [token]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const created = await apiRequest('/requests', {
        method: 'POST',
        token,
        body: {
          ...form,
          categoryId: Number(form.categoryId),
        },
      });
      navigate(`/requests/${created.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card" style={{ maxWidth: '680px', margin: '0 auto' }}>
      <h1>Submit Service Request</h1>
      <p className="muted">You may have at most 5 active requests at a time.</p>

      {error && <div className="alert alert-error">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="title">Title (5–100 chars)</label>
          <input
            id="title"
            type="text"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Projector not turning on"
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="description">Description (20–1000 chars)</label>
          <textarea
            id="description"
            rows={4}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Describe the issue clearly..."
            required
          />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="categoryId">Category</label>
            <select
              id="categoryId"
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              required
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="priority">Priority</label>
            <select
              id="priority"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="building">Building (2–80 chars)</label>
            <input
              id="building"
              type="text"
              value={form.building}
              onChange={(e) => setForm({ ...form, building: e.target.value })}
              placeholder="Academic Block A"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="room">Room (1–30 chars)</label>
            <input
              id="room"
              type="text"
              value={form.room}
              onChange={(e) => setForm({ ...form, room: e.target.value })}
              placeholder="101"
              required
            />
          </div>
        </div>

        <div className="actions-bar">
          <button type="submit" className="btn" disabled={loading}>
            {loading ? 'Submitting...' : 'Submit Request'}
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => navigate('/requests')}
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
