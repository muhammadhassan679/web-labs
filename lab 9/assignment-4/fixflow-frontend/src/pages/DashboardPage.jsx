import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function DashboardPage() {
  const { token, user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await apiRequest('/dashboard', { token });
        if (!cancelled) setData(res);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (loading) return <div className="card">Loading dashboard...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return null;

  const statuses = Object.entries(data.countsByStatus || {});

  return (
    <div>
      <div className="page-header">
        <h1>Dashboard ({user.role})</h1>
        <div className="actions-bar">
          <Link to="/requests" className="btn btn-outline">
            View Requests
          </Link>
          {user.role === 'REQUESTER' && (
            <Link to="/requests/new" className="btn">
              + New Request
            </Link>
          )}
        </div>
      </div>

      <div className="stats-grid">
        {data.totalRequests !== undefined && (
          <div className="stat-box">
            <div className="stat-label">Total Requests</div>
            <div className="stat-value">{data.totalRequests}</div>
          </div>
        )}
        {data.activeRequests !== undefined && (
          <div className="stat-box">
            <div className="stat-label">Active (Max 5)</div>
            <div className="stat-value">{data.activeRequests} / 5</div>
          </div>
        )}
        {data.currentWorkload !== undefined && (
          <div className="stat-box">
            <div className="stat-label">Active Workload (Max 3)</div>
            <div className="stat-value">{data.currentWorkload} / 3</div>
          </div>
        )}
        {statuses.map(([status, count]) => (
          <div className="stat-box" key={status}>
            <div className="stat-label">{status.replace('_', ' ')}</div>
            <div className="stat-value">{count}</div>
          </div>
        ))}
      </div>

      {data.countsByCategory && (
        <div className="card">
          <h2>Requests by Category</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Requests</th>
                </tr>
              </thead>
              <tbody>
                {data.countsByCategory.map((c) => (
                  <tr key={c.categoryId}>
                    <td>#{c.categoryId}</td>
                    <td>{c.categoryName}</td>
                    <td>{c.active ? 'Active' : 'Inactive'}</td>
                    <td>{c.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data.technicians && (
        <div className="card">
          <h2>Technician Workload &amp; Ratings</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Technician</th>
                  <th>Email</th>
                  <th>Supported Categories</th>
                  <th>Active Jobs</th>
                  <th>Feedback Count</th>
                  <th>Avg Rating</th>
                </tr>
              </thead>
              <tbody>
                {data.technicians.map((t) => (
                  <tr key={t.technicianId}>
                    <td>{t.fullName}</td>
                    <td>{t.email}</td>
                    <td>[{t.supportedCategoryIds.join(', ')}]</td>
                    <td>{t.activeWorkload} / 3</td>
                    <td>{t.feedbackCount}</td>
                    <td>{t.averageRating ?? 'No ratings yet'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
