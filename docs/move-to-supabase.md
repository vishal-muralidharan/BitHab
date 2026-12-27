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

## Decide before the final import

- **Unconfirmed emails.** BitHab never checked that a password account owns its email address. The import marks every address as confirmed, because Supabase lets nobody in otherwise. The risk: when someone registered with another person's address, and that person later signs in with Google, both share one account. The import prints how many password accounts never confirmed their email.
- **Terms.** The Privacy Policy now names Supabase and Vercel. To ask every user to agree again, raise `CURRENT_TERMS_VERSION` in `src/config/legal.js` before the merge.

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

## Part 3: the move (plan about an hour, BitHab is offline meanwhile)

The old site has to be offline during the export. The Firestore rules do not stop sign-ups, password changes or account deletions, and whatever happens there after the export would be lost, or a deleted account would come back. The check in step 7 cannot see that: it compares Supabase with the export.

1. **Stop Netlify builds** (Project configuration > Build & deploy > Stop builds). Otherwise the merge would put the new code on the old site.
2. **Take the old site offline:** make a folder with one file `index.html` that says "BitHab is moving and will be back soon", and drop it on the Deploys page of the Netlify project. This also takes the old account deletion offline.
3. **Freeze Firebase,** for tabs that are still open: in the Firebase console, turn off sign-up and account deletion under Authentication > Settings > User actions. Then open Firestore > Rules, copy the current rules somewhere, and publish the content of `scripts/migrate/freeze.rules`. Wait 5 minutes.
4. Sign out of the new site and close every tab of it, on every device you tested with. A tab left open could write rehearsal data over the final data.
5. Export again, into a new folder:

   ```bash
   GOOGLE_APPLICATION_CREDENTIALS="$HOME/bithab-move/service-account.json" node scripts/migrate/export.js --project bithab-12345 --out "$HOME/bithab-move/final"
   ```

6. Replace the rehearsal. `--discard-changes` drops what you changed in the new site while testing. Use it only now, before other people use the new site:

   ```bash
   node --env-file=.env scripts/migrate/import.js --from "$HOME/bithab-move/final" --apply --replace --discard-changes
   ```

7. Check every account and every document again. It has to end with "Everything is the same.":

   ```bash
   node --env-file=.env scripts/migrate/verify.js --from "$HOME/bithab-move/final"
   ```

8. Merge the pull request, and check that Vercel published `main` and that you can sign in.
9. **Send people to the new address:** make a folder with one file named `_redirects` that holds the line below, and drop it on the Deploys page of the Netlify project.

   ```text
   /* https://<new address>/:splat 301!
   ```

**The way back**, until people have used the new site: publish the old Firestore rules again, turn sign-up and account deletion on again, and publish the last real deploy in Netlify again. No data in Firebase was changed. Later, what people changed in Supabase would be missing there.

## Part 4: clean up, after a few weeks

- Delete the service account key in Google Cloud and the file on this computer.
- Delete the dumps and the Firebase project when you no longer need the way back. Until then, an account that a user deletes in the new BitHab still has its old copy there.
- Fill in the open places in the Privacy Policy, such as the region of the Supabase project.
