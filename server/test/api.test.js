process.env.NODE_ENV = 'test';

import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcrypt';

const { default: app } = await import('../src/app.js');
const { sequelize } = await import('../src/db.js');
const { User, Book, Loan, calcFine } = await import('../src/models.js');
const { borrow, updateBook } = await import('../src/lending.js');

const tokens = {};
let book;

async function loginAs(role) {
  const res = await request(app).post('/api/auth/login').send({ email: `${role}@test.com`, password: 'secret123' });
  assert.equal(res.status, 200);
  return res.body.token;
}

const as = (role) => ({ Authorization: `Bearer ${tokens[role]}` });

before(async () => {
  await sequelize.sync({ force: true });
  const passwordHash = await bcrypt.hash('secret123', 10);
  await User.bulkCreate(['admin', 'librarian', 'member'].map((role) => ({ name: role, email: `${role}@test.com`, role, passwordHash })));
  for (const role of ['admin', 'librarian', 'member']) tokens[role] = await loginAs(role);
});

after(() => sequelize.close());

describe('auth', () => {
  it('rejects a wrong password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'member@test.com', password: 'nope' });
    assert.equal(res.status, 401);
  });

  it('registers new users as members even if a role is sent', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'New', email: 'new@test.com', password: 'secret123', role: 'admin' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'member');
    assert.equal(res.body.user.passwordHash, undefined);
  });

  it('requires passwords of at least 8 characters', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Short', email: 'short@test.com', password: 'abc1234' });
    assert.equal(res.status, 400);
  });

  it('rejects duplicate emails', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Dup', email: 'NEW@test.com', password: 'secret123' });
    assert.equal(res.status, 409);
  });

  it('requires a token', async () => {
    assert.equal((await request(app).get('/api/books')).status, 401);
  });
});

describe('role based access', () => {
  it('stops members from adding books', async () => {
    const res = await request(app).post('/api/books').set(as('member')).send({ title: 'X', author: 'Y', isbn: '9780000000001' });
    assert.equal(res.status, 403);
  });

  it('lets librarians add books', async () => {
    const res = await request(app).post('/api/books').set(as('librarian'))
      .send({ title: 'Clean Code', author: 'Robert C. Martin', isbn: '978-0132350884', totalCopies: 1 });
    assert.equal(res.status, 201);
    assert.equal(res.body.availableCopies, 1);
    book = res.body;
  });

  it('only lets admins change roles', async () => {
    const member = await User.findOne({ where: { email: 'new@test.com' } });
    const denied = await request(app).patch(`/api/users/${member.id}/role`).set(as('librarian')).send({ role: 'admin' });
    assert.equal(denied.status, 403);
    const ok = await request(app).patch(`/api/users/${member.id}/role`).set(as('admin')).send({ role: 'librarian' });
    assert.equal(ok.body.role, 'librarian');
  });

  it('lists admins first, then librarians, then members', async () => {
    const res = await request(app).get('/api/users').set(as('admin'));
    const rank = res.body.map((u) => ['admin', 'librarian', 'member'].indexOf(u.role));
    assert.deepEqual(rank, [...rank].sort());
  });

  it('hides staff accounts from librarians', async () => {
    const res = await request(app).get('/api/users').set(as('librarian'));
    assert.ok(res.body.every((u) => u.role === 'member'));
  });
});

describe('borrowing', () => {
  let loan;

  it('checks out a book and decrements copies', async () => {
    const res = await request(app).post('/api/loans').set(as('member')).send({ bookId: book.id });
    assert.equal(res.status, 201);
    loan = res.body;
    assert.equal((await Book.findByPk(book.id)).get('availableCopies'), 0);
  });

  it('shows the borrower their loan and others when it is due back', async () => {
    const own = await request(app).get(`/api/books/${book.id}`).set(as('member'));
    assert.equal(own.body.myLoan.id, loan.id);
    const other = await request(app).get(`/api/books/${book.id}`).set(as('librarian'));
    assert.equal(other.body.myLoan, null);
    assert.ok(other.body.nextDueBack);
    assert.deepEqual(Object.keys(other.body.borrowers[0]).sort(), ['borrowedAt', 'dueDate', 'name', 'status']);
    assert.equal(own.body.myLoan.canRenew, true);
  });

  it('refuses when no copies are left', async () => {
    const res = await request(app).post('/api/loans').set(as('admin')).send({ bookId: book.id });
    assert.equal(res.status, 409);
  });

  it('blocks deleting a book with loan history', async () => {
    const res = await request(app).delete(`/api/books/${book.id}`).set(as('librarian'));
    assert.equal(res.status, 409);
  });

  it('only shows members their own loans', async () => {
    const staff = await request(app).get('/api/loans').set(as('librarian'));
    assert.equal(staff.body.length, 1);
    const other = await request(app).post('/api/auth/register').send({ name: 'Other', email: 'other@test.com', password: 'secret123' });
    const res = await request(app).get('/api/loans').set({ Authorization: `Bearer ${other.body.token}` });
    assert.equal(res.body.length, 0);
  });

  it('sends each loan with its status and what it allows', async () => {
    const [listed] = (await request(app).get('/api/loans').set(as('member'))).body;
    assert.deepEqual(
      { status: listed.status, daysLate: listed.daysLate, renewalsLeft: listed.renewalsLeft, canRenew: listed.canRenew },
      { status: 'active', daysLate: 0, renewalsLeft: 2, canRenew: true }
    );
  });

  it('renews an active loan up to the limit', async () => {
    const res = await request(app).patch(`/api/loans/${loan.id}/renew`).set(as('member'));
    assert.equal(res.status, 200);
    assert.equal(res.body.renewals, 1);
    assert.equal(res.body.renewalsLeft, 1);

    const [second, third] = await Promise.all([
      request(app).patch(`/api/loans/${loan.id}/renew`).set(as('member')),
      request(app).patch(`/api/loans/${loan.id}/renew`).set(as('member')),
    ]);
    assert.deepEqual([second.status, third.status].sort(), [200, 409]);
    assert.equal((await Loan.findByPk(loan.id)).renewals, 2);
  });

  it('returns a book with a fine when overdue', async () => {
    await Loan.update({ dueDate: new Date(Date.now() - 3 * 86_400_000) }, { where: { id: loan.id } });
    const overdue = (await request(app).get('/api/loans?status=overdue').set(as('librarian'))).body[0];
    assert.equal(overdue.daysLate, 3);
    assert.equal(overdue.canRenew, false);
    const res = await request(app).patch(`/api/loans/${loan.id}/return`).set(as('member'));
    assert.equal(res.status, 200);
    assert.equal(res.body.fine, 30);
    assert.equal(res.body.status, 'returned');
    assert.equal((await Book.findByPk(book.id)).get('availableCopies'), 1);
  });

  it('does not return the same loan twice', async () => {
    const res = await request(app).patch(`/api/loans/${loan.id}/return`).set(as('member'));
    assert.equal(res.status, 409);
  });
});

// These call the Lending module directly: its interface is the test surface for the rules and the locking
describe('lending', () => {
  let n = 0;
  const member = () => User.create({ name: `m${++n}`, email: `m${n}@test.com`, passwordHash: 'x', role: 'member' });
  const newBook = (totalCopies) => Book.create({ title: `B${++n}`, author: 'A', isbn: `978-10000000${String(n).padStart(2, '0')}`, totalCopies });
  const outcomes = (results) => results.map((r) => (r.status === 'fulfilled' ? 'ok' : r.reason.status)).sort();

  it('lets only one of two simultaneous borrowers take the last copy', async () => {
    const book = await newBook(1);
    const results = await Promise.allSettled([borrow(await member(), { bookId: book.id }), borrow(await member(), { bookId: book.id })]);
    assert.deepEqual(outcomes(results), [409, 'ok']);
    assert.equal((await Book.findByPk(book.id)).get('availableCopies'), 0);
  });

  it('stops simultaneous borrows from passing the three-book limit', async () => {
    const reader = await member();
    for (const copies of [1, 1]) await borrow(reader, { bookId: (await newBook(copies)).id });
    const [x, y] = [await newBook(1), await newBook(1)];
    const results = await Promise.allSettled([borrow(reader, { bookId: x.id }), borrow(reader, { bookId: y.id })]);
    assert.deepEqual(outcomes(results), [409, 'ok']);
    assert.equal(await Loan.count({ where: { userId: reader.id, returnedAt: null } }), 3);
  });

  it('will not cut total copies below the number on loan', async () => {
    const book = await newBook(2);
    await borrow(await member(), { bookId: book.id });
    await borrow(await member(), { bookId: book.id });
    await assert.rejects(updateBook(book.id, { totalCopies: 1 }), { status: 409 });
    const grown = await updateBook(book.id, { totalCopies: 3 });
    assert.equal(grown.get('availableCopies'), 1);
  });
});

describe('calcFine', () => {
  it('charges nothing when on time and ₹10 per late day', () => {
    const due = new Date('2026-01-10T12:00:00Z');
    assert.equal(calcFine(due, new Date('2026-01-09T12:00:00Z')), 0);
    assert.equal(calcFine(due, new Date('2026-01-12T12:00:00Z')), 20);
  });
});
