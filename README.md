# My Cloud (Firebase + GitHub): setup, about 20 minutes

How it works: file records, folders and the storage limit live in **Firebase**. The files themselves
live in a **GitHub repo**. Everyone who opens the site can see and download files; only the **admin**
(you) can upload, change or delete. The default storage limit is **5 GB** and the admin can change it
from the sidebar (Admin > Change limit).

IMPORTANT: the GitHub repo must be **public**, so anyone with a file's link can open it, and anyone
who visits your site sees everything in it. Don't put private files here.

## 1. Firebase (records + admin sign-in)
1. console.firebase.google.com > **Add project** (turn off Google Analytics).
2. **Build > Realtime Database > Create database**. Pick a location, start in **locked mode**.
3. **Build > Authentication > Get started > Email/Password > Enable**.
4. Authentication > **Users > Add user**. Enter YOUR email and a strong password. This is the admin login.
   Copy the **User UID** shown in the list.
5. Realtime Database > **Rules** tab. Paste the contents of `database.rules.json`,
   replace `PASTE_ADMIN_USER_UID_HERE` with that UID, and click **Publish**.
6. Authentication > **Settings > User actions**: untick **Enable create (sign-up)** so nobody can make accounts.
7. Project settings (gear) > **Your apps > Web (</>)** > register an app. Copy `apiKey`, `authDomain`,
   `databaseURL`, `projectId` and `appId` into `config.js`.

## 2. GitHub (file storage)
1. Your repo eliyahugorelik/cloud is already set up (public, main branch). Files go in a files/ folder, so your existing files are untouched.
2. Settings (your account) > Developer settings > Personal access tokens > **Fine-grained tokens > Generate**.
   Repository access: **Only select repositories**, pick your new repo.
   Permissions > Repository permissions > **Contents: Read and write**. Generate and copy the token.
3. Your GitHub username and repo are already filled in `config.js`.
   The token does NOT go in config.js. You type it in the Admin box.

## 3. Put it online
Go to app.netlify.com/drop and drag this whole folder in.

## 4. Use it
Open your site, press **Admin** (top right), and enter your Firebase email, password and the GitHub token.
Your browser remembers the token. **Lock** forgets it.

## Good to know
- Limit: GitHub blocks files over 100 MB and recommends repos stay under 5 GB. The default per-file
  cap is 50 MB (`maxFileMB` in config.js, never above 95).
- The storage limit is enforced by the admin's browser. It stops you uploading past the limit.
- Photos and videos get previews. Videos, audio and PDFs may not play in the viewer on some browsers,
  because GitHub's raw file links aren't built for streaming. They always download or open in a new tab.
- New uploads can take up to a minute to appear for other visitors.
- Deleting from the bin removes the file from the repo. Old copies stay in GitHub's history.
- Keep your token private. If it leaks, delete it in GitHub and make a new one.
