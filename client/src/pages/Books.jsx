import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, formatDate } from '../api';
import { useAuth } from '../AuthContext';
import { useFeedback } from '../hooks';
import { Cover, Empty, Feedback, Spinner, categoryColor } from '../components/ui';

export default function Books() {
  const { isStaff } = useAuth();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [query, setQuery] = useState(params.get('q') || '');
  const feedback = useFeedback();

  const page = Number(params.get('page')) || 1;
  const category = params.get('category') || '';
  const available = params.get('available') === 'true';

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries({ page: 1, ...changes }).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next);
  };

  const load = () =>
    api(`/books?${params.toString()}`)
      .then(setData)
      .catch((err) => feedback.setError(err.message));

  useEffect(() => {
    setData(null);
    load();
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api('/books/categories').then(setCategories).catch(() => {});
  }, []);

  const borrow = (book) =>
    feedback.run(
      () => api('/loans', { method: 'POST', body: { bookId: book.id } }),
      (loan) => `"${book.title}" is checked out to you. Due back ${formatDate(loan.dueDate)}.`,
      { key: book.id, reload: load }
    );

  function remove(book) {
    if (!window.confirm(`Delete "${book.title}" from the catalogue?`)) return;
    feedback.run(() => api(`/books/${book.id}`, { method: 'DELETE' }), () => `"${book.title}" was removed.`, { reload: load });
  }

  return (
    <>
      <section className="mb-5 rounded-xl bg-brand-dark p-6 text-white sm:p-8">
        <div>
          <h1 className="text-3xl text-white sm:text-4xl">What will you read next?</h1>
          <p className="mt-2 text-white/75">{data ? `${data.total} titles to browse` : 'Browse the collection'}</p>
          <form
            className="mt-5 flex max-w-xl gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              update({ q: query.trim() });
            }}
          >
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
              <input
                className="input h-12 pl-10 focus:ring-accent/70"
                placeholder="Title, author or ISBN"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search by title, author or ISBN"
              />
            </div>
            <button className="btn h-12 border-accent bg-accent px-5 text-ink hover:brightness-95">Search</button>
          </form>
        </div>
      </section>

      <div className="mb-4 flex gap-2 overflow-x-auto p-1 sm:flex-wrap" role="group" aria-label="Category">
        {['', ...categories].map((c) => (
          <button
            key={c}
            onClick={() => update({ category: c })}
            aria-pressed={category === c}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap hover:brightness-95 ${
              category === c ? 'bg-ink text-white' : c ? categoryColor(c) : 'bg-subtle text-ink'
            }`}
          >
            {c || 'All'}
          </button>
        ))}
      </div>

      <div className="mb-6 flex min-h-9 flex-wrap items-center justify-between gap-3 px-1">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-ink">
          <input
            type="checkbox"
            className="size-4 accent-brand"
            checked={available}
            onChange={(e) => update({ available: e.target.checked && 'true' })}
          />
          Available only
        </label>
        {isStaff && <Link to="/books/new" className="btn btn-primary"><Plus /> Add book</Link>}
      </div>

      <Feedback {...feedback} />

      {!data ? (
        <Spinner />
      ) : data.books.length === 0 ? (
        <div className="card"><Empty title="No books found">Try a different search or category.</Empty></div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))]">
          {data.books.map((book) => (
            <li key={book.id} className="flex flex-col">
              <Link to={`/books/${book.id}`} aria-label={`View ${book.title}`}>
                <Cover book={book} className="aspect-[2/3] w-full shadow-md hover:shadow-lg" />
              </Link>
              <div className="mt-3 flex flex-1 flex-col">
                <h2 className="line-clamp-2 leading-snug font-semibold">
                  <Link to={`/books/${book.id}`} className="hover:text-brand">{book.title}</Link>
                </h2>
                <p className="truncate text-sm text-muted">
                  {book.author}
                  {book.publishedYear ? `, ${book.publishedYear}` : ''}
                </p>
                <p className={`mt-1 text-sm font-medium ${book.availableCopies > 0 ? 'text-brand' : 'text-danger'}`}>
                  {book.availableCopies > 0 ? `${book.availableCopies} of ${book.totalCopies} on the shelf` : 'All copies out'}
                </p>
                <div className="mt-auto flex gap-1.5 pt-3">
                  {!isStaff && (
                    <button
                      className="btn btn-primary w-full"
                      disabled={book.availableCopies < 1 || feedback.busy === book.id}
                      onClick={() => borrow(book)}
                    >
                      {feedback.busy === book.id ? 'Borrowing…' : book.availableCopies < 1 ? 'Unavailable' : 'Borrow'}
                    </button>
                  )}
                  {isStaff && (
                    <>
                      <Link to={`/books/${book.id}/edit`} className="btn btn-secondary flex-1"><Pencil /> Edit</Link>
                      <button className="btn btn-danger px-2.5" onClick={() => remove(book)} aria-label={`Delete ${book.title}`}>
                        <Trash2 />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {data && data.pages > 1 && (
        <div className="mt-6 flex items-center justify-between">
          <button className="btn btn-secondary" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>
            Previous
          </button>
          <span className="text-sm text-muted">Page {page} of {data.pages}</span>
          <button className="btn btn-secondary" disabled={page >= data.pages} onClick={() => update({ page: page + 1 })}>
            Next
          </button>
        </div>
      )}
    </>
  );
}
