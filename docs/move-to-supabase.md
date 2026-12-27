# Moving BitHab from Firebase and Netlify to Supabase and Vercel

The code is ready for Supabase and Vercel. These steps move the accounts and the data. They need the owner's sign-ins, so the owner runs them. Firebase and Netlify stay as they are until the last step, so there is always a way back.

What users notice: they sign in once more, with the same password or the same Google account. Everything else is as before.

## What moves, and how

| Firebase | Supabase |
| :--- | :--- |
| Account with a password | Same email, same password. The hash moves; nobody ever sees the password |
| Account with Google | Same email. Google connects to it at the first sign-in |
| User ID | A new UUID, made from the old one. The old one is kept in the account |
| Admin right, name, picture, join date, blocked account | Same |
| Firestore documents | The same documents, unchanged, as JSON. Only a Firestore date becomes a text with the same time |

A document of an account that no longer exists has no place in Supabase. The import names each one, and it stays in the dump.

## Part 1: set up (the live site is not touched)

### Supabase

1. Create a project at supabase.com. Choose the region close to your users; it cannot be changed later. On the Free plan a project pauses after a week without use and has no automatic backups.
2. **SQL Editor:** paste the whole of `supabase/migrations/20261227000000_documents.sql` and run it once.
3. **Authentication > Sign In / Providers > Email:** turn **Confirm email** off (BitHab never asked for it), and keep the minimum password length at 6.
4. **Authentication > Sign In / Providers > Google:** turn it on. It needs a client ID and a client secret from Google Cloud (APIs & Services > Credentials). The Firebase project has a "Web client" there already. Add `https://<project ref>.supabase.co/auth/v1/callback` to its authorized redirect URIs, and keep the ones that are there.
5. **Authentication > Emails > SMTP Settings:** add a mail service. Without one, Supabase sends 2 emails an hour, and only to members of your team, so "Forgot password" would not work.

### Vercel

6. Import the GitHub repository as a new project. Under **Settings > Environment Variables** set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` (and `SENTRY_DSN` when you use it). `.env.example` says where they are. Set them for Production and for Preview. The first deployment builds `main`, which is still the Firebase version; ignore it.
7. Deploy the branch `feat/vercel-supabase`. It gets an address of its own.
8. Back in Supabase, **Authentication > URL Configuration:** set the Site URL to the address of the new site, and add these redirect URLs for each address you use: `https://<address>/login`, `https://<address>/settings`, `https://<address>/reset-password`.

### Keys on this computer

9. Copy `.env.example` to `.env` and fill it in.
10. Firebase console, project `bithab-12345` > Project settings > Service accounts > **Generate new private key**. Save the file outside of the repository.

## Part 2: rehearsal (the live site is not touched)

Choose a folder outside of the repository for the dump. It holds emails, password hashes and notes.

```bash
GOOGLE_APPLICATION_CREDENTIALS="$HOME/bithab-move/service-account.json" node scripts/migrate/export.js --project bithab-12345 --out "$HOME/bithab-move/rehearsal"
```

```bash
node --env-file=.env scripts/migrate/import.js --from "$HOME/bithab-move/rehearsal"
```

The second command only says what it would do. When it looks right:

```bash
node --env-file=.env scripts/migrate/import.js --from "$HOME/bithab-move/rehearsal" --apply
```

Then open the new site and check, with your own account:

- sign in with your old password, and in another browser with Google
- notes, goals, lists, schedule, focus sessions and theme are there
- a change on one device shows on another
- a new throwaway account can sign up, reset its password by email, and be deleted
- `/admin/login` works for an admin

Do not go on when the password sign-in fails.

## Part 3: the move (plan about 30 minutes)

1. **Netlify:** stop automatic publishing (Project configuration > Build & deploy > Stop builds). Without this, merging would put the new code on the old site.
2. **Freeze Firebase:** Firebase console > Firestore > Rules. Copy the current rules somewhere, then publish the content of `scripts/migrate/freeze.rules`. People can still read, but not change anything.
3. Export again, into a new folder:

   ```bash
   GOOGLE_APPLICATION_CREDENTIALS="$HOME/bithab-move/service-account.json" node scripts/migrate/export.js --project bithab-12345 --out "$HOME/bithab-move/final"
   ```

4. Replace the rehearsal. `--discard-changes` drops what you changed in the new site while testing. Use it only now, before other people use the new site:

   ```bash
   node --env-file=.env scripts/migrate/import.js --from "$HOME/bithab-move/final" --apply --replace --discard-changes
   ```

5. Check every account and every document again. It has to end with "Everything is the same.":

   ```bash
   node --env-file=.env scripts/migrate/verify.js --from "$HOME/bithab-move/final"
   ```

6. Merge the pull request, and check that Vercel published `main`.
7. **Send people to the new address:** make a folder with one file named `_redirects` that holds the line below, and drop the folder on the Deploys page of the Netlify project.

   ```text
   /* https://<new address>/:splat 301!
   ```

**The way back**, until people have used the new site: publish the old Firestore rules again and publish the last deploy in Netlify again. Nothing in Firebase was changed. Later, what people changed in Supabase would be missing there.

## Part 4: clean up, after a few weeks

- Delete the service account key in Google Cloud and the file on this computer.
- Delete the dumps and the Firebase project when you no longer need the way back. Until then, an account that a user deletes in the new BitHab still has its old copy there.
- Fill in the open places in the Privacy Policy, such as the region of the Supabase project.
