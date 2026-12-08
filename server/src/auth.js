import jwt from 'jsonwebtoken';
import { User } from './models.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const signToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, SECRET, { expiresIn: '7d' });

export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'Authentication required');

  let payload;
  try {
    payload = jwt.verify(token, SECRET);
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }
  // Load the user so deleted accounts and role changes take effect immediately
  req.user = await User.findByPk(payload.sub);
  if (!req.user) throw new HttpError(401, 'Account no longer exists');
  next();
}

// Who may do what: the one place to answer "what can a librarian do?".
// Members can always browse the catalogue and borrow, renew and return their own books.
const STAFF = ['admin', 'librarian'];
const PERMISSIONS = {
  manageCatalogue: STAFF, // add, edit and delete books
  lendForOthers: STAFF, // see every loan; check out, renew and check in any member's books
  viewMembers: STAFF, // list member accounts
  viewStats: STAFF, // the overview dashboard
  manageAccounts: ['admin'], // see staff accounts, change roles, delete accounts
};

export const can = (user, action) => PERMISSIONS[action].includes(user.role);

// Route guard: allow('manageCatalogue')
export const allow = (action) => (req, res, next) => {
  if (!can(req.user, action)) throw new HttpError(403, 'You do not have permission for this action');
  next();
};
