# Library Management System

[![CI](https://github.com/SuhaibMalam/Library-Management/actions/workflows/test.yml/badge.svg)](https://github.com/SuhaibMalam/Library-Management/actions/workflows/test.yml)

A full-stack web app for running a small library: a searchable catalogue, check out and check in with due dates, renewals and late fines, and separate views for admins, librarians and members.

**Live demo:** https://library-management-tau-one.vercel.app

| Role | Email | Password |
|---|---|---|
| Admin | `admin@library.com` | `password123` |
| Librarian | `librarian@library.com` | `password123` |
| Member | `member@library.com` | `password123` |

> The API runs on a free hosting tier that sleeps when idle, so the first sign-in can take up to a minute. Demo data resets every week.

![Overview dashboard](docs/screenshots/overview.png)

| Catalogue | Book details |
|---|---|
| ![Catalogue](docs/screenshots/catalogue.png) | ![Book details](docs/screenshots/book-detail.png) |

## Features

**Members**
- Search the catalogue by title, author or ISBN, filter by category or availability
- Borrow books (up to 3 at a time) for 14 days, renew twice, return online
- See who currently has a book and when the next copy is due back

**Librarians**
- Add, edit and remove books; copy counts stay consistent with books on loan
- Check out books to members and check them in, with fines of ₹10 per full day late
- Overview with stock, overdue loans, loans per week and the most borrowed titles
- Per-book page with current borrowers and full borrowing history

**Admins**
- Everything a librarian can do
- Manage user accounts and promote members to librarian or admin

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, React Router, Tailwind CSS, Vite |
| Backend | Node.js, Express 5 |
| Database | MySQL 8 with Sequelize ORM |
| Auth | JWT (7-day tokens), bcrypt password hashing |
| Testing | Node test runner + Supertest against a real MySQL database, GitHub Actions |
| Hosting | Vercel (client), Render (API), TiDB Cloud (MySQL-compatible) |

## How it works

```
React app (Vercel)  ──HTTPS/JSON──>  Express API (Render)  ──TLS──>  MySQL (TiDB Cloud)
     JWT in header                    auth + role checks
```

A few decisions worth pointing out:

- **All lending goes through one module.** `server/src/lending.js` makes every change to loans and copies. Each borrow, return, renew and copy edit runs in a transaction that locks the rows it depends on (`SELECT … FOR UPDATE`), so two requests at the same moment cannot both take the last copy, pass the three-book limit or exceed the renewal limit. Tests cover each race.
- **Copies on the shelf are counted, not stored.** A book's available copies are its total minus its active loans, worked out whenever the book is read, so the number cannot drift out of step with the loans.
- **Roles are checked on the server, not just hidden in the UI.** Every route goes through `requireAuth`, and what each role may do is listed once, in the permissions table in `auth.js`. Public sign-up always creates a member, whatever the request body says.
- **The user is reloaded on every request**, so a changed role or a deleted account takes effect immediately instead of when the token expires.
- **Integrity in the database.** Unique email and ISBN, and foreign keys with `RESTRICT`, so a book or user with borrowing history cannot be deleted.
- **Fines count full days only**, so returning a book a few hours late is not charged.

## API

All routes are under `/api` and, apart from auth and health, need an `Authorization: Bearer <token>` header.

| Method | Route | Access |
|---|---|---|
| POST | `/auth/register`, `/auth/login` | Public |
| GET | `/auth/me` | Signed in |
| GET | `/books?q=&category=&available=&page=` | Signed in |
| GET | `/books/:id` | Signed in |
| POST, PUT, DELETE | `/books`, `/books/:id` | Librarian, admin |
| GET | `/loans?status=active\|overdue\|returned&bookId=` | Own loans for members, all for staff |
| POST | `/loans` | Members borrow for themselves, staff for any member |
| PATCH | `/loans/:id/renew`, `/loans/:id/return` | Borrower or staff |
| GET | `/users?q=&role=` | Librarian (members only), admin |
| PATCH, DELETE | `/users/:id/role`, `/users/:id` | Admin |
| GET | `/stats` | Librarian, admin |
| GET | `/health` | Public |

## Running locally

Requirements: Node.js 20+ and MySQL 8.

```bash
git clone https://github.com/SuhaibMalam/Library-Management.git
cd Library-Management
npm run install:all
```

Create two databases, `library_dev` and `library_test`, then copy `server/.env.example` to `server/.env` and fill in your MySQL user and password.

```bash
npm run seed      # sample books, users and loans
npm run server    # API on http://localhost:5000
npm run client    # app on http://localhost:5173 (in a second terminal)
npm test          # API tests (uses library_test)
```

## Project structure

```
server/
  src/
    app.js          Express app, routes, error handling
    auth.js         JWT, requireAuth, permissions table (can, allow)
    lending.js      borrow, return, renew, copy edits: transactions and locks
    models.js       User, Book, Loan, loan rules and constants
    routes/         auth, books, loans, users, stats
    seed.js         sample data
  test/api.test.js
client/
  src/
    api.js          fetch wrapper
    lending.js      borrow, renew, return calls and their messages
    hooks.js        useApi (load data), useFeedback (run actions)
    AuthContext.jsx
    components/     layout and shared UI
    pages/          Login, Register, Dashboard, Books, BookDetail, BookForm, Loans, Users
```
