import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) {
    return null;
  }

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/dashboard" className="brand">
          FixFlow
        </Link>

        <nav className="nav-links">
          <NavLink to="/dashboard">Dashboard</NavLink>
          <NavLink to="/requests">Requests</NavLink>
          {user.role === 'REQUESTER' && (
            <NavLink to="/requests/new">New Request</NavLink>
          )}
          {user.role === 'DISPATCHER' && (
            <NavLink to="/categories">Categories</NavLink>
          )}
        </nav>

        <div className="nav-user">
          <span className="role-pill">{user.role}</span>
          <span className="user-name">{user.fullName}</span>
          <button type="button" className="btn btn-outline" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
