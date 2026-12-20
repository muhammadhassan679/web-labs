import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export function RequestDetailPage() {
  const { id } = useParams();
  const { token, user } = useAuth();

  const [details, setDetails] = useState(null);
  const [technicians, setTechnicians] = useState([]);
  const [selectedTechId, setSelectedTechId] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({ title: '', description: '', building: '', room: '', priority: 'MEDIUM' });

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function loadDetails() {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/requests/${id}`, { token });
      setDetails(data);
      setEditForm({
        title: data.request.title,
        description: data.request.description,
        building: data.request.building,
        room: data.request.room,
        priority: data.request.priority,
      });

      if (user.role === 'DISPATCHER') {
        const dash = await apiRequest('/dashboard', { token });
        const techs = dash.technicians || [];
        setTechnicians(techs);
        const eligible = techs.find((t) =>
          t.supportedCategoryIds.includes(data.request.categoryId),
        );
        if (eligible) setSelectedTechId(String(eligible.technicianId));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetails();
  }, [id, token]);

  async function runAction(path, method = 'POST', body = undefined, successMsg = 'Updated!') {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiRequest(path, { method, token, body });
      setMessage(successMsg);
      setEditMode(false);
      await loadDetails();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="card">Loading request details...</div>;
  if (!details) {
    return (
      <div>
        <div className="alert alert-error">{error || 'Request not found'}</div>
        <Link to="/requests" className="btn btn-outline">
          Back to Requests
        </Link>
      </div>
    );
  }

  const { request: req, assignment, history, feedback } = details;
  const isOwner = user.role === 'REQUESTER' && req.requesterId === user.sub;
  const isAssignedTech =
    user.role === 'TECHNICIAN' && req.assignedTechnicianId === user.sub;

  return (
    <div>
      <div className="page-header">
        <h1>
          Request #{req.id}: {req.title}
        </h1>
        <Link to="/requests" className="btn btn-outline">
          Back to List
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <div className="actions-bar" style={{ marginBottom: '0.75rem' }}>
          <StatusBadge value={req.status} />
          <StatusBadge value={req.priority} />
          <span className="muted">
            Category #{req.categoryId} • {req.building}, Room {req.room}
          </span>
        </div>

        <p>{req.description}</p>

        {req.resolutionNote && (
          <div className="alert alert-success" style={{ marginTop: '0.75rem' }}>
            <strong>Resolution Note:</strong> {req.resolutionNote}
          </div>
        )}

        {assignment && (
          <p className="muted">
            Assigned to Technician #{assignment.technicianId} on{' '}
            {new Date(assignment.assignedAt).toLocaleString()}
          </p>
        )}

        {feedback && (
          <div className="card" style={{ background: '#f8fafc', marginTop: '1rem' }}>
            <strong>Requester Feedback:</strong> {feedback.rating} / 5
            {feedback.comment && <p style={{ margin: '0.25rem 0 0' }}>{feedback.comment}</p>}
          </div>
        )}
      </div>

      {/* Role-specific Actions */}
      {isOwner && req.status === 'OPEN' && (
        <div className="card">
          <h3>Requester Actions</h3>
          <div className="actions-bar">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setEditMode(!editMode)}
            >
              {editMode ? 'Close Editor' : 'Edit Request'}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={busy}
              onClick={() =>
                runAction(`/requests/${req.id}/cancel`, 'POST', undefined, 'Request cancelled')
              }
            >
              Cancel Request
            </button>
          </div>

          {editMode && (
            <form
              style={{ marginTop: '1rem' }}
              onSubmit={(e) => {
                e.preventDefault();
                runAction(`/requests/${req.id}`, 'PATCH', editForm, 'Request updated');
              }}
            >
              <div className="form-group">
                <label>Title</label>
                <input
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  rows={3}
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm({ ...editForm, description: e.target.value })
                  }
                  required
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Building</label>
                  <input
                    value={editForm.building}
                    onChange={(e) =>
                      setEditForm({ ...editForm, building: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Room</label>
                  <input
                    value={editForm.room}
                    onChange={(e) => setEditForm({ ...editForm, room: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Priority</label>
                  <select
                    value={editForm.priority}
                    onChange={(e) =>
                      setEditForm({ ...editForm, priority: e.target.value })
                    }
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                  </select>
                </div>
              </div>
              <button type="submit" className="btn" disabled={busy}>
                Save Changes
              </button>
            </form>
          )}
        </div>
      )}

      {user.role === 'DISPATCHER' && req.status === 'OPEN' && (
        <div className="card">
          <h3>Assign Technician</h3>
          <form
            className="actions-bar"
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                `/requests/${req.id}/assign`,
                'POST',
                { technicianId: Number(selectedTechId) },
                'Technician assigned',
              );
            }}
          >
            <select
              value={selectedTechId}
              onChange={(e) => setSelectedTechId(e.target.value)}
              style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)' }}
              required
            >
              {technicians.map((t) => (
                <option key={t.technicianId} value={t.technicianId}>
                  {t.fullName} (Cats: [{t.supportedCategoryIds.join(', ')}] • Load:{' '}
                  {t.activeWorkload}/3)
                </option>
              ))}
            </select>
            <button type="submit" className="btn" disabled={busy || !selectedTechId}>
              Assign
            </button>
          </form>
        </div>
      )}

      {isAssignedTech && req.status === 'ASSIGNED' && (
        <div className="card">
          <h3>Technician Action</h3>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() =>
              runAction(`/requests/${req.id}/start`, 'POST', undefined, 'Work started')
            }
          >
            Start Work
          </button>
        </div>
      )}

      {isAssignedTech && req.status === 'IN_PROGRESS' && (
        <div className="card">
          <h3>Complete &amp; Resolve Work</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                `/requests/${req.id}/resolve`,
                'POST',
                { resolutionNote },
                'Request marked as RESOLVED',
              );
            }}
          >
            <div className="form-group">
              <label>Resolution Note (20–1000 chars)</label>
              <textarea
                rows={3}
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder="Describe the repair completed..."
                required
              />
            </div>
            <button type="submit" className="btn btn-success" disabled={busy}>
              Mark Resolved
            </button>
          </form>
        </div>
      )}

      {isOwner && req.status === 'RESOLVED' && (
        <div className="card">
          <h3>Confirm Completion or Reopen</h3>
          <div style={{ marginBottom: '1rem' }}>
            <button
              type="button"
              className="btn btn-success"
              disabled={busy}
              onClick={() =>
                runAction(`/requests/${req.id}/close`, 'POST', undefined, 'Request closed')
              }
            >
              Confirm &amp; Close Request
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                `/requests/${req.id}/reopen`,
                'POST',
                { reason: reopenReason },
                'Request reopened',
              );
            }}
          >
            <div className="form-group">
              <label>Reopen Reason (10–500 chars)</label>
              <input
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Explain why the issue needs more work..."
                required
              />
            </div>
            <button type="submit" className="btn btn-danger" disabled={busy}>
              Reopen Request
            </button>
          </form>
        </div>
      )}

      {isOwner && req.status === 'CLOSED' && !feedback && (
        <div className="card">
          <h3>Submit Feedback</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                `/requests/${req.id}/feedback`,
                'POST',
                {
                  rating: Number(rating),
                  ...(comment.trim() ? { comment: comment.trim() } : {}),
                },
                'Thank you for your feedback!',
              );
            }}
          >
            <div className="form-row">
              <div className="form-group">
                <label>Rating (1–5)</label>
                <select value={rating} onChange={(e) => setRating(e.target.value)}>
                  <option value="5">5 - Excellent</option>
                  <option value="4">4 - Good</option>
                  <option value="3">3 - Average</option>
                  <option value="2">2 - Poor</option>
                  <option value="1">1 - Very Poor</option>
                </select>
              </div>
              <div className="form-group">
                <label>Comment (optional)</label>
                <input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Optional feedback comment"
                />
              </div>
            </div>
            <button type="submit" className="btn" disabled={busy}>
              Submit Feedback
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <h3>Audit History</h3>
        <ul className="timeline">
          {history.map((h) => (
            <li key={h.id}>
              <div>
                <strong>
                  {h.oldStatus ? `${h.oldStatus} → ` : ''}
                  {h.newStatus}
                </strong>{' '}
                <span className="muted">
                  by Actor #{h.actorId} at {new Date(h.timestamp).toLocaleString()}
                </span>
              </div>
              {h.note && <div className="muted">{h.note}</div>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
