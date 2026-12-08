import { useState } from 'react';
import { api, formatDate } from '../api';
import { useAuth } from '../AuthContext';
import { Search } from 'lucide-react';
import { useApi, useFeedback } from '../hooks';
import { Alert, Avatar, Empty, Feedback, PageHeader, Spinner } from '../components/ui';

const ROLES = ['member', 'librarian', 'admin'];

export default function Users() {
  const { user: me } = useAuth();
  const isAdmin = me.role === 'admin';
  const [q, setQ] = useState('');
  // The list follows the last submitted search, not every keystroke
  const [search, setSearch] = useState('');
  const request = useApi(`/users${search ? `?q=${encodeURIComponent(search)}` : ''}`);
  const users = request.data;
  const feedback = useFeedback();

  const changeRole = (user, role) => {
    // The select is controlled by user.role, so cancelling leaves it unchanged
    if (role === 'admin' && !window.confirm(`Give ${user.name} full admin access?`)) return;
    return feedback.run(
      async () => {
        await api(`/users/${user.id}/role`, { method: 'PATCH', body: { role } });
        return `${user.name} is now ${role === 'admin' ? 'an' : 'a'} ${role}.`;
      },
      { reload: request.reload }
    );
  };

  function remove(user) {
    if (!window.confirm(`Delete the account for ${user.name}?`)) return;
    feedback.run(
      async () => {
        await api(`/users/${user.id}`, { method: 'DELETE' });
        return `${user.name}'s account was deleted.`;
      },
      { reload: request.reload }
    );
  }

  return (
    <>
      <PageHeader
        title={isAdmin ? 'Users' : 'Members'}
        subtitle={isAdmin ? 'Manage accounts and staff roles' : 'Registered library members'}
      />

      <form
        className="mb-6 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
        }}
      >
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" placeholder="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        </div>
        <button className="btn btn-secondary h-10">Search</button>
      </form>

      <Feedback {...feedback} />
      <Alert>{request.error}</Alert>

      <div className="card">
        {!users ? (
          !request.error && <Spinner />
        ) : users.length === 0 ? (
          <Empty title="No users found">Try a different name or email.</Empty>
        ) : (
          <table className="table table-stack">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Joined</th>
                {isAdmin && <th />}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="max-xl:basis-full">
                    <div className="flex items-center gap-3">
                      <Avatar name={u.name} className="size-8 text-xs" />
                      <span className="font-semibold text-ink">{u.name}</span>
                      {u.id === me.id && <span className="badge badge-gray">You</span>}
                    </div>
                  </td>
                  <td className="max-xl:basis-full max-xl:text-sm max-xl:text-muted">{u.email}</td>
                  <td>
                    {isAdmin && u.id !== me.id ? (
                      <select className="input h-8 w-32 capitalize" value={u.role} onChange={(e) => changeRole(u, e.target.value)} aria-label={`Role for ${u.name}`}>
                        {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    ) : (
                      <span className={`badge capitalize ${u.role === 'member' ? 'badge-gray' : 'badge-green'}`}>{u.role}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap max-xl:text-sm"><span className="xl:hidden">Joined </span>{formatDate(u.createdAt)}</td>
                  {isAdmin && (
                    <td className="text-right max-xl:ml-auto">
                      {u.id !== me.id && <button className="btn btn-danger" onClick={() => remove(u)}>Delete</button>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
