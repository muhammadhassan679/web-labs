import { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function CategoriesPage() {
  const { token } = useAuth();
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadCategories() {
    setLoading(true);
    try {
      const data = await apiRequest('/categories/manage', { token });
      setCategories(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCategories();
  }, [token]);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await apiRequest('/categories', {
        method: 'POST',
        token,
        body: { name, description },
      });
      setName('');
      setDescription('');
      setMessage('Category created');
      await loadCategories();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleActive(cat) {
    setError('');
    setMessage('');
    try {
      await apiRequest(`/categories/${cat.id}`, {
        method: 'PATCH',
        token,
        body: { active: !cat.active },
      });
      setMessage(
        `Category "${cat.name}" ${cat.active ? 'deactivated' : 'activated'}`,
      );
      await loadCategories();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Manage Service Categories</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <h3>Create New Category</h3>
        <form onSubmit={handleCreate}>
          <div className="form-row">
            <div className="form-group">
              <label>Name (3–50 chars)</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="HVAC"
                required
              />
            </div>
            <div className="form-group">
              <label>Description (10–300 chars)</label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Heating, ventilation, and air conditioning systems"
                required
              />
            </div>
          </div>
          <button type="submit" className="btn">
            Create Category
          </button>
        </form>
      </div>

      <div className="card">
        <h3>All Categories</h3>
        {loading ? (
          <p>Loading categories...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Description</th>
                  <th>Active</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td>#{cat.id}</td>
                    <td>{cat.name}</td>
                    <td>{cat.description}</td>
                    <td>{cat.active ? 'Active' : 'Inactive'}</td>
                    <td>
                      <button
                        type="button"
                        className={`btn btn-sm ${cat.active ? 'btn-danger' : 'btn-success'}`}
                        onClick={() => toggleActive(cat)}
                      >
                        {cat.active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
