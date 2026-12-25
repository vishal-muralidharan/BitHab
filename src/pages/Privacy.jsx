export default function PrivacyPage() {
  return (
    <article className="legal-document">
      <title>Privacy Policy - BitHab</title>
      <meta name="description" content="BitHab Privacy Policy. Learn how we collect, store, and protect your personal productivity data." />

      <header className="legal-page-header">
        <h1 className="legal-page-title">Privacy Policy</h1>
        <p className="legal-page-meta">Last Updated: [TODO: Insert Last Updated date]</p>
      </header>

      <div className="legal-document-body">
        <section className="legal-page-section">
          <h2>1. Information We Collect</h2>
          <p>
            BitHab collects only the information necessary to provide you with seamless habit tracking, goal setting, and productivity analytics. In accordance with our data inventory, this includes:
          </p>
          <ul>
            <li><strong>Account Credentials:</strong> Email address, Firebase Auth user identifier (UID), authentication provider type (Email/Password or Google OAuth), and terms consent timestamps.</li>
            <li><strong>Habit and Activity Records:</strong> Custom habit titles, subactivities, category groupings, theme color assignments, and completion check-in histories.</li>
            <li><strong>Goals & Milestones:</strong> Target metrics, milestone descriptions, and incremental progress logs.</li>
            <li><strong>Productivity Logs & Focus Sessions:</strong> Focus subjects and tasks, your chosen timer length, completed focus sessions, and productivity statistics.</li>
            <li><strong>Notes & Journals:</strong> Daily reflection entries, markdown notes, pinned items, and general scratchpad documents.</li>
            <li><strong>Custom Lists:</strong> Todo items, grocery lists, reading trackers, and interactive checkboxes.</li>
            <li><strong>User Interface Preferences:</strong> Active visual theme selection (e.g. Oceanic Depths, Cyberpunk Neon) and Dark/Light mode state.</li>
          </ul>
        </section>

        <section className="legal-page-section">
          <h2>2. How We Use Data</h2>
          <p>We process your personal information exclusively to:</p>
          <ul>
            <li>Authenticate your identity and provide secure access to your account.</li>
            <li>Store, calculate, and synchronize your productivity statistics, streaks, and reflections across your devices in real-time.</li>
            <li>Deliver in-app notifications and scheduled habit reminders configured by you.</li>
            <li>Maintain service security, debug application exceptions, and prevent unauthorized access.</li>
          </ul>
          <p>
            We do not sell, rent, monetize, or disclose your personal data to third-party data brokers or behavioral advertisers.
          </p>
        </section>

        <section className="legal-page-section">
          <h2>3. Third-Party Service Providers and Processors</h2>
          <p>
            BitHab relies on trusted cloud infrastructure providers to host and operate the service. These data processors process information strictly on our instructions:
          </p>
          <ul>
            <li>
              <strong>Google Firebase (Google Cloud Platform):</strong> Provides user authentication (Firebase Authentication) and cloud database storage (Cloud Firestore).
              Database servers are located in [CONFIRM: Firebase project region, e.g. asia-south1]. Google's privacy commitments comply with international data security standards.
            </li>
            <li>
              <strong>Netlify:</strong> Provides application edge hosting, static asset delivery (CDN), and secure serverless function execution (used for server-side account deletion).
            </li>
            <li>
              <strong>Sentry (Functional Software, Inc.):</strong> Receives a report when something in the app fails, so that we can fix it. It also receives the log lines of the account deletion function, including when a deletion succeeds; these do not include your account identifier. A report holds the type and message of the error, where in our code it happened, the page address without its query, and your browser type. Email addresses, account identifiers in document paths and text in double quotes are removed from the message before it is sent. We do not attach your notes, and there is no session recording. Sentry sees your IP address when it receives a report, as any server does, and may derive an approximate location from it. We instruct it not to store the address with the report. Sentry keeps reports for up to 90 days.
            </li>
          </ul>
        </section>

        <section className="legal-page-section">
          <h2>4. Data Retention</h2>
          <p>
            We retain your personal data for as long as your BitHab account remains active. When you delete your account via the Danger Zone in Settings, your personal documents and subcollections (notes, logs, focus sessions) are permanently erased from Cloud Firestore first, and your sign-in record is then removed from Firebase Auth. If your data cannot be erased, your account is not deleted. If your data is erased but the sign-in record cannot be removed, you are told so. In either case you can try again.
          </p>
          <p>
            System diagnostic logs generated by cloud providers are retained for a minimal period: [TODO: specify retention period for server logs / backups if any].
          </p>
        </section>

        <section className="legal-page-section">
          <h2>5. Habit Reminders and In-App Notifications</h2>
          <p>
            BitHab features time-based habit reminders. These reminders are scheduled and evaluated strictly client-side inside your web browser. We do not dispatch your reminders through external advertising networks, third-party marketing clouds, or commercial push notification brokers.
          </p>
        </section>

        <section className="legal-page-section">
          <h2>6. Cookies and Local Storage</h2>
          <p>
            BitHab does not use third-party tracking cookies, cross-site analytics beacons, or advertising pixels.
          </p>
          <p>We utilize client-side browser storage exclusively for functional purposes:</p>
          <ul>
            <li><strong>localStorage:</strong> Stores your active theme palette and Dark/Light mode preference so your interface renders instantly without visual flash. It also stores which of your reminders have already been shown, or are snoozed, on this device; this record is removed when you sign out.</li>
            <li><strong>Firebase Auth Token Storage (IndexedDB / Web Storage):</strong> Stores encrypted cryptographic session tokens to keep you safely logged in between browser sessions.</li>
          </ul>
        </section>

        <section className="legal-page-section">
          <h2>7. Security Measures</h2>
          <p>
            We implement comprehensive technical and organizational safeguards to protect your personal data against unauthorized access, loss, or alteration:
          </p>
          <ul>
            <li><strong>Encryption in Transit:</strong> All communications between your browser, Netlify edge servers, and Google Cloud Firestore are encrypted using modern Transport Layer Security (TLS 1.2 / 1.3).</li>
            <li><strong>Owner-Only Security Rules:</strong> Cloud Firestore security rules strictly enforce that only the authenticated user matching the document owner ID (`request.auth.uid == userId`) can read or write their personal collections.</li>
            <li><strong>Server-Side Deletion:</strong> Account deletion runs on an authenticated server function, which erases your stored data before it removes your sign-in record.</li>
            <li>[TODO: confirm any additional security certifications or measures].</li>
          </ul>
        </section>

        <section className="legal-page-section">
          <h2>8. Children's Privacy</h2>
          <p>
            BitHab is intended for general audiences and is not directed at children under [CONFIRM: minimum age, e.g. 13 or 18 under DPDP Act]. We do not knowingly solicit or collect personal information from individuals below this age threshold without verified parental consent.
          </p>
          <p>
            If we learn that a user below the permitted age has provided personal data, we will immediately delete the account and associated records. If you believe a minor has registered without appropriate consent, please contact us.
          </p>
        </section>

        <section className="legal-page-section">
          <h2>9. Contact Us and Grievances</h2>
          <p>
            If you have questions, feedback, or requests regarding this Privacy Policy or your personal data rights, please reach out to:
          </p>
          <p>
            <strong>Privacy & Grievance Contact:</strong>{' '}
            <a href="mailto:[TODO: insert privacy / grievance contact email]" style={{ color: 'var(--primary-color)' }}>
              [TODO: insert privacy / grievance contact email]
            </a>
          </p>
        </section>
      </div>
    </article>
  );
}
