# Glossary

Words used in the code and in architecture reviews. One meaning each.

**Book**: a title in the catalogue, with a number of **copies** (`totalCopies`).

**Loan**: one copy of a Book lent to one Member, from `borrowedAt` until `returnedAt`. A loan is **active** until returned and **overdue** when active past its `dueDate`.

**Copies on the shelf** (`availableCopies`): total copies minus active loans. Never stored; counted from loans whenever a Book is read (`server/src/models.js`).

**Lending**: the module that makes every change to Loans and to a Book's copies: borrow, return, renew, edit copies, and listing loans as the actor may see them. Server: `server/src/lending.js` (owns transactions and locks). Client: `client/src/lending.js` (the only code that knows the loan endpoints).

**Loan state**: what a loan allows right now (status, days late, renewals left, can it be renewed), decided by `loanState()` in `server/src/models.js` and sent with every loan.

**Member**: an account with the `member` role. Borrows, renews and returns their own books.

**Staff**: admins and librarians. What each role may do is listed once, in the permissions table in `server/src/auth.js`.

**Actor**: the signed-in user a Lending call acts for. Lending checks the actor's permissions itself.
