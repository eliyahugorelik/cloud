# My Cloud (Photos + Drive + Admin)

Username and password sign-in. Accounts are stored in the Firebase Realtime Database (chores-1a540) under `cloud/profiles`, so nothing needs switching on in Firebase. Files are saved in a GitHub repo.

## Setup
1. Drag this folder to app.netlify.com/drop.
2. Open the site and sign in as **eliyahug / 1874**. The first sign-in creates the admin account. Change the password straight away (avatar > Change password).
3. Admin > Settings: paste a GitHub fine-grained token for `eliyahugorelik/cloud` (Contents: Read and write). The repo must be public.
4. Admin > Users > Add user.

## Publish a website from a zip (Admin > Website)
1. Zip your website so `index.html` is at the top (or inside one folder) and open **Admin > Website**.
2. Choose the zip (or drop it on the box). You see how many files are new, replaced and removed, then press **Publish**.
3. The files are saved to the top of the GitHub repo (`index.html`, `css/…` and so on). Publishing again replaces the old version and removes files you dropped from it.
4. To put it online press **Turn on hosting** (GitHub Pages). If the token isn't allowed to do that, turn it on by hand: repo > Settings > Pages > Deploy from a branch > `main` / root. The address is shown on the page.

Your uploaded photos and files live in the repo's `files/` folder. A website zip can never touch it, and a zip containing a `files/` folder is refused. The token needs **Contents: Read and write** (and **Pages: Read and write** only if you want the Turn on hosting button to work). Anything in the repo is public.

## If sign-in says the database refused
The database rules must allow reads and writes on `cloud`. If the chores app already works, they do. Otherwise in Firebase > Realtime Database > Rules, allow `cloud` (for example `"cloud": { ".read": true, ".write": true }`).

## Security (read this)
Without Firebase Auth the app cannot truly lock the database. The login keeps honest people out of the screens, but anyone who knows the database address can read or write `cloud`, including the stored GitHub token and password hashes. Use a token limited to one dedicated repo, and don't store anything private here.
