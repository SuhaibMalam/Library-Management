import { DataTypes, literal } from 'sequelize';
import { sequelize } from './db.js';

export const ROLES = ['admin', 'librarian', 'member'];
export const DAY = 86_400_000;
export const addDays = (date, days) => new Date(new Date(date).getTime() + days * DAY);
export const LOAN_DAYS = 14;
export const MAX_ACTIVE_LOANS = 3;
export const FINE_PER_DAY = 10;
export const MAX_RENEWALS = 2;

export const User = sequelize.define(
  'User',
  {
    name: { type: DataTypes.STRING(100), allowNull: false, validate: { notEmpty: true } },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
      validate: { isEmail: true },
      set(v) {
        this.setDataValue('email', String(v).trim().toLowerCase());
      },
    },
    passwordHash: { type: DataTypes.STRING, allowNull: false },
    role: { type: DataTypes.ENUM(...ROLES), allowNull: false, defaultValue: 'member' },
  },
  {
    defaultScope: { attributes: { exclude: ['passwordHash'] } },
    scopes: { withPassword: {} },
  }
);

const ACTIVE_LOANS = '(SELECT COUNT(*) FROM `Loans` WHERE `Loans`.`bookId` = `Book`.`id` AND `Loans`.`returnedAt` IS NULL)';
const ON_SHELF = literal(`(\`Book\`.\`totalCopies\` - ${ACTIVE_LOANS})`);
// Where-clause for "at least one copy on the shelf", for catalogue filters
export const HAS_COPY_ON_SHELF = literal(`\`Book\`.\`totalCopies\` > ${ACTIVE_LOANS}`);

export const Book = sequelize.define(
  'Book',
  {
    title: { type: DataTypes.STRING(200), allowNull: false, validate: { notEmpty: true } },
    author: { type: DataTypes.STRING(150), allowNull: false, validate: { notEmpty: true } },
    isbn: {
      type: DataTypes.STRING(17),
      allowNull: false,
      unique: true,
      validate: { is: /^[0-9-]{10,17}X?$/i },
    },
    category: { type: DataTypes.STRING(60), allowNull: false, defaultValue: 'General' },
    publishedYear: { type: DataTypes.INTEGER, validate: { min: 1000, max: 2100 } },
    totalCopies: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, validate: { min: 1 } },
  },
  {
    // Copies on the shelf are not stored: every Book read counts its active loans, so the number can't drift
    defaultScope: { attributes: { include: [[ON_SHELF, 'availableCopies']] } },
  }
);

// Everything a loan allows right now. The routes enforce these rules and the client only displays them,
// so the rules exist in this one place.
export function loanState({ dueDate, returnedAt, renewals }, now = new Date()) {
  const overdue = !returnedAt && new Date(dueDate) < now;
  let renewBlocker = null;
  if (returnedAt) renewBlocker = 'This loan has already been returned';
  else if (overdue) renewBlocker = 'Overdue loans cannot be renewed, please return the book';
  else if (renewals >= MAX_RENEWALS) renewBlocker = `Renewal limit reached (${MAX_RENEWALS})`;

  return {
    status: returnedAt ? 'returned' : overdue ? 'overdue' : 'active',
    // A loan late by part of a day already counts as 1 day late (fines only count full days)
    daysLate: overdue ? Math.max(1, Math.floor((now - new Date(dueDate)) / DAY)) : 0,
    renewalsLeft: Math.max(0, MAX_RENEWALS - renewals),
    canRenew: !renewBlocker,
    renewBlocker,
  };
}

// Read-only fields computed from loanState, sent with every full loan in the API's JSON
const computed = (key) => ({
  type: DataTypes.VIRTUAL,
  get() {
    return loanState(this)[key];
  },
});

export const Loan = sequelize.define('Loan', {
  borrowedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  dueDate: { type: DataTypes.DATE, allowNull: false },
  returnedAt: { type: DataTypes.DATE },
  fine: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  renewals: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  status: computed('status'),
  daysLate: computed('daysLate'),
  renewalsLeft: computed('renewalsLeft'),
  canRenew: computed('canRenew'),
});

const fk = { allowNull: false };
User.hasMany(Loan, { foreignKey: { name: 'userId', ...fk }, onDelete: 'RESTRICT' });
Loan.belongsTo(User, { foreignKey: { name: 'userId', ...fk } });
Book.hasMany(Loan, { foreignKey: { name: 'bookId', ...fk }, onDelete: 'RESTRICT' });
Loan.belongsTo(Book, { foreignKey: { name: 'bookId', ...fk } });

export function calcFine(dueDate, returnedAt = new Date()) {
  // Only full days count, so a book returned a few hours late is not fined
  const lateDays = Math.floor((returnedAt - new Date(dueDate)) / DAY);
  return Math.max(0, lateDays) * FINE_PER_DAY;
}
