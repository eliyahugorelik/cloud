# My Cloud (Photos + Drive + Admin)

Username and password sign-in. Accounts are stored in the Firebase Realtime Database (chores-1a540) under `cloud/profiles`, so nothing needs switching on in Firebase. Files are saved in a GitHub repo.

## Setup
1. Drag this folder to app.netlify.com/drop.
2. Open the site and sign in as **eliyahug / 1874**. The first sign-in creates the admin account. Change the password straight away (avatar > Change password).
3. Admin > Settings: paste a GitHub fine-grained token for `eliyahugorelik/cloud` (Contents: Read and write). The repo must be public.
4. Admin > Users > Add user.

## If sign-in says the database refused
The database rules must allow reads and writes on `cloud`. If the chores app already works, they do. Otherwise in Firebase > Realtime Database > Rules, allow `cloud` (for example `"cloud": { ".read": true, ".write": true }`).

## Security (read this)
Without Firebase Auth the app cannot truly lock the database. The login keeps honest people out of the screens, but anyone who knows the database address can read or write `cloud`, including the stored GitHub token and password hashes. Use a token limited to one dedicated repo, and don't store anything private here.
