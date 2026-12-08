// Lending: the only module that changes Loans or how many copies a Book has.
// Each function takes the acting user, runs in one transaction, and returns the Loan or Book as the client sees it.
// Rules about a single loan (status, fines, renewals) live in models.js; this module enforces them and owns the locking.
import { Op, Transaction } from 'sequelize';
import { sequelize } from './db.js';
import { Book, Loan, User, LOAN_DAYS, MAX_ACTIVE_LOANS, addDays, calcFine, loanState } from './models.js';
import { HttpError, can } from './auth.js';

const details = [
  { model: Book, attributes: ['id', 'title', 'author', 'isbn'] },
  { model: User, attributes: ['id', 'name', 'email'] },
];

const withDetails = (id) => Loan.findByPk(id, { include: details });

// Staff see every loan and may filter by member; members only ever see their own.
// status: 'active' | 'overdue' | 'returned' | undefined for all.
export function listLoans(actor, { userId, bookId, status } = {}) {
  const where = {};
  if (!can(actor, 'lendForOthers')) where.userId = actor.id;
  else if (userId) where.userId = userId;
  if (bookId) where.bookId = bookId;
  if (status === 'returned') where.returnedAt = { [Op.ne]: null };
  if (status === 'active') where.returnedAt = null;
  if (status === 'overdue') Object.assign(where, { returnedAt: null, dueDate: { [Op.lt]: new Date() } });

  return Loan.findAll({ where, include: details, order: [['borrowedAt', 'DESC']], limit: 200 });
}

// READ COMMITTED: reads after a lock see everything other transactions have committed. Today every function
// locks before any other read, which MySQL's default isolation also handles; this keeps counts current even if
// a future change reads something first.
const inTransaction = (work) =>
  sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, work);

const lockOpts = (transaction) => ({ transaction, lock: transaction.LOCK.UPDATE });

async function lockActiveLoan(actor, loanId, action, transaction) {
  const loan = await Loan.findByPk(loanId, lockOpts(transaction));
  if (!loan) throw new HttpError(404, 'Loan not found');
  if (!can(actor, 'lendForOthers') && loan.userId !== actor.id) throw new HttpError(403, `You can only ${action} your own loans`);
  if (loan.returnedAt) throw new HttpError(409, 'This loan has already been returned');
  return loan;
}

// Members borrow for themselves; staff may lend to any member by passing memberId.
export async function borrow(actor, { bookId, memberId }) {
  const userId = can(actor, 'lendForOthers') && memberId ? Number(memberId) : actor.id;

  const loan = await inTransaction(async (transaction) => {
    // Locks are always taken member first, then book, so two transactions can't wait on each other.
    // The member lock stops two borrows at once slipping past the loan limit;
    // the book lock stops two borrows at once taking the last copy.
    const member = await User.findByPk(userId, lockOpts(transaction));
    if (!member) throw new HttpError(404, 'Member not found');
    const book = await Book.findByPk(bookId, lockOpts(transaction));
    if (!book) throw new HttpError(404, 'Book not found');

    const active = await Loan.findAll({ where: { userId, returnedAt: null }, transaction });
    if (active.some((l) => l.bookId === book.id)) throw new HttpError(409, 'This book is already borrowed by the member');
    if (active.length >= MAX_ACTIVE_LOANS) {
      throw new HttpError(409, `Borrowing limit reached (${MAX_ACTIVE_LOANS} books at a time)`);
    }
    const onLoan = await Loan.count({ where: { bookId: book.id, returnedAt: null }, transaction });
    if (onLoan >= book.totalCopies) throw new HttpError(409, 'No copies of this book are currently available');

    return Loan.create({ userId, bookId: book.id, dueDate: addDays(new Date(), LOAN_DAYS) }, { transaction });
  });

  return withDetails(loan.id);
}

export async function returnLoan(actor, loanId) {
  await inTransaction(async (transaction) => {
    const loan = await lockActiveLoan(actor, loanId, 'return', transaction);
    const returnedAt = new Date();
    await loan.update({ returnedAt, fine: calcFine(loan.dueDate, returnedAt) }, { transaction });
  });
  return withDetails(loanId);
}

export async function renew(actor, loanId) {
  await inTransaction(async (transaction) => {
    const loan = await lockActiveLoan(actor, loanId, 'renew', transaction);
    const { renewBlocker } = loanState(loan);
    if (renewBlocker) throw new HttpError(409, renewBlocker);
    await loan.update({ dueDate: addDays(loan.dueDate, LOAN_DAYS), renewals: loan.renewals + 1 }, { transaction });
  });
  return withDetails(loanId);
}

// Edits a book. Total copies can't drop below the number currently on loan.
export async function updateBook(bookId, changes) {
  await inTransaction(async (transaction) => {
    const book = await Book.findByPk(bookId, lockOpts(transaction));
    if (!book) throw new HttpError(404, 'Book not found');
    if (changes.totalCopies !== undefined) {
      const onLoan = await Loan.count({ where: { bookId: book.id, returnedAt: null }, transaction });
      if (changes.totalCopies < onLoan) throw new HttpError(409, `Cannot reduce copies below the ${onLoan} currently on loan`);
    }
    await book.update(changes, { transaction });
  });
  return Book.findByPk(bookId);
}
