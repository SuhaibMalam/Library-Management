import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarClock, Pencil, Trash2 } from 'lucide-react';
import { MAX_RENEWALS, api, formatDate, isPastDue } from '../api';
import { useAuth } from '../AuthContext';
import { useFeedback } from '../hooks';
import { Alert, Avatar, Cover, Empty, Feedback, Fine, LoanStatus, MemberCell, SectionHeader, Spinner } from '../components/ui';

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 font-semibold text-ink tabular-nums">{children}</dd>
    </div>
  );
}

export default function BookDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isStaff } = useAuth();
  const [book, setBook] = useState(null);
  const [loans, setLoans] = useState([]);
  const feedback = useFeedback();
  const { error, busy } = feedback;

  const load = () =>
    Promise.all([api(`/books/${id}`), isStaff ? api(`/loans?bookId=${id}`) : Promise.resolve([])])
      .then(([b, l]) => {
        setBook(b);
        setLoans(l);
      })
      .catch((err) => feedback.setError(err.message));

  useEffect(() => {
    load();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = (action, say) => feedback.run(action, say, { reload: load });

  const borrow = () =>
    run(
      () => api('/loans', { method: 'POST', body: { bookId: book.id } }),
      (loan) => `Borrowed. Please return it by ${formatDate(loan.dueDate)}.`
    );
  const renew = () =>
    run(
      () => api(`/loans/${book.myLoan.id}/renew`, { method: 'PATCH' }),
      (loan) => `Renewed. New due date: ${formatDate(loan.dueDate)}.`
    );
  const giveBack = (loanId) =>
    run(
      () => api(`/loans/${loanId}/return`, { method: 'PATCH' }),
      (loan) => `Returned.${loan.fine ? ` Late fine: ₹${loan.fine}.` : ''}`
    );

  function remove() {
    if (!window.confirm(`Delete "${book.title}" from the catalogue?`)) return;
    feedback.run(async () => {
      await api(`/books/${book.id}`, { method: 'DELETE' });
      navigate('/books', { replace: true });
    });
  }

  if (!book) return error ? <Alert>{error}</Alert> : <Spinner />;

  const onLoan = book.totalCopies - book.availableCopies;
  const active = loans.filter((l) => !l.returnedAt);
  const history = loans.filter((l) => l.returnedAt);
  const myLoan = book.myLoan;
  const myLoanOverdue = myLoan && isPastDue(myLoan.dueDate);

  return (
    <>
      <Link to="/books" className="btn btn-ghost mb-4 -ml-3"><ArrowLeft /> Back to catalogue</Link>

      <Feedback {...feedback} />

      <div className="card mb-8 flex flex-col gap-8 p-6 sm:flex-row sm:p-8">
        <Cover book={book} className="aspect-[2/3] w-44 shrink-0 self-start shadow-md" />

        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="text-3xl">{book.title}</h1>
          <p className="mt-2 text-lg text-body">{book.author}</p>

          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-4 sm:grid-cols-5">
            <Detail label="Category">{book.category}</Detail>
            <Detail label="ISBN">{book.isbn}</Detail>
            <Detail label="Published">{book.publishedYear || '—'}</Detail>
            <Detail label="Copies">{book.totalCopies}</Detail>
            <Detail label="On shelf">
              {book.availableCopies > 0 ? (
                <span className="text-brand">{book.availableCopies} available</span>
              ) : (
                <span className="text-danger">None</span>
              )}
            </Detail>
          </dl>

          {!isStaff && myLoan && (
            <div className={`mt-5 flex items-start gap-3 rounded-lg p-3.5 ${myLoanOverdue ? 'bg-danger-soft text-danger' : 'bg-brand-soft text-brand-dark'}`}>
              <CalendarClock className="mt-px size-4 shrink-0" />
              <span>
                {myLoanOverdue
                  ? `You have this book and it was due on ${formatDate(myLoan.dueDate)}. Please return it as soon as possible.`
                  : `You have this book. It's due back on ${formatDate(myLoan.dueDate)}.`}
              </span>
            </div>
          )}

          {!myLoan && book.nextDueBack && (
            <p className="mt-5 flex items-center gap-2 text-sm text-muted">
              <CalendarClock className="size-4" />
              All copies are out. The next one is due back on {formatDate(book.nextDueBack)}.
            </p>
          )}

          <div className="mt-auto flex flex-wrap gap-2 pt-6">
            {!isStaff && !myLoan && (
              <button className="btn btn-primary" disabled={busy || book.availableCopies < 1} onClick={borrow}>
                {book.availableCopies < 1 ? 'Unavailable' : busy ? 'Borrowing…' : 'Borrow this book'}
              </button>
            )}
            {!isStaff && myLoan && (
              <>
                <button className="btn btn-primary" disabled={busy} onClick={() => giveBack(myLoan.id)}>Return book</button>
                {!myLoanOverdue && myLoan.renewals < MAX_RENEWALS && (
                  <button className="btn btn-secondary" disabled={busy} onClick={renew}>
                    Renew ({MAX_RENEWALS - myLoan.renewals} left)
                  </button>
                )}
              </>
            )}
            {isStaff && (
              <>
                <Link to={`/books/${book.id}/edit`} className="btn btn-secondary"><Pencil /> Edit book</Link>
                <button className="btn btn-danger" onClick={remove}><Trash2 /> Delete</button>
              </>
            )}
          </div>
        </div>
      </div>

      {!isStaff && book.borrowers.length > 0 && (
        <section className="card overflow-hidden">
          <SectionHeader title="Currently borrowed by" subtitle={`${onLoan} of ${book.totalCopies} copies are with members`} />
          <ul className="divide-y divide-line">
            {book.borrowers.map((b, i) => (
              <li key={i} className="flex items-center gap-3 px-5 py-3">
                <Avatar name={b.name} className="size-8 text-xs" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">{b.name}</p>
                  <p className="text-sm text-muted">Borrowed {formatDate(b.borrowedAt)}</p>
                </div>
                <span className={`badge ${isPastDue(b.dueDate) ? 'badge-red' : 'badge-gray'}`}>
                  {isPastDue(b.dueDate) ? 'Overdue since' : 'Due'} {formatDate(b.dueDate)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isStaff && (
        <>
          <section className="card mb-6 overflow-hidden">
            <SectionHeader title="Currently checked out" subtitle={`${onLoan} of ${book.totalCopies} copies are with members`} />
            {active.length === 0 ? (
              <Empty title="All copies are on the shelf" />
            ) : (
              <div className="overflow-x-auto">
                <table className="table min-w-[560px]">
                  <thead>
                    <tr><th>Member</th><th>Checked out</th><th>Due</th><th>Status</th><th /></tr>
                  </thead>
                  <tbody>
                    {active.map((l) => (
                      <tr key={l.id}>
                        <td><MemberCell user={l.User} /></td>
                        <td>{formatDate(l.borrowedAt)}</td>
                        <td>{formatDate(l.dueDate)}</td>
                        <td><LoanStatus loan={l} /></td>
                        <td className="text-right">
                          <button className="btn btn-primary" disabled={busy} onClick={() => giveBack(l.id)}>Check in</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card overflow-hidden">
            <SectionHeader title="Borrowing history" subtitle={`Borrowed ${loans.length} times in total`} />
            {history.length === 0 ? (
              <Empty title="No past loans" />
            ) : (
              <div className="overflow-x-auto">
                <table className="table min-w-[560px]">
                  <thead>
                    <tr><th>Member</th><th>Checked out</th><th>Returned</th><th>Fine</th></tr>
                  </thead>
                  <tbody>
                    {history.map((l) => (
                      <tr key={l.id}>
                        <td>{l.User.name}</td>
                        <td>{formatDate(l.borrowedAt)}</td>
                        <td>{formatDate(l.returnedAt)}</td>
                        <td><Fine amount={l.fine} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
