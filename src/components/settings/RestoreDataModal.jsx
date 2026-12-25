import { useState } from 'react';
import Modal from '../common/Modal';
import { previewRestore, restoreUserData } from '../../api/user';
import { readExportFile } from '../../utils/restore';
import { useAsyncAction } from '../../hooks/useAsyncAction';

const items = (count) => `${count} ${count === 1 ? 'item' : 'items'}`;

/** Choose an export file, see what it would add, then confirm. Nothing is written before the last step. */
export default function RestoreDataModal({ onClose }) {
  // { name, file, plan } once a file is read
  const [chosen, setChosen] = useState(null);
  const [busy, setBusy] = useState(null); // null | 'reading' | 'restoring'
  const [restored, setRestored] = useState(null);
  const { run, error } = useAsyncAction();

  async function choose(event) {
    const [picked] = event.target.files;
    if (!picked) return;
    setChosen(null);
    setBusy('reading');
    await run(async () => {
      const file = await readExportFile(picked);
      setChosen({ name: picked.name, file, plan: await previewRestore(file) });
    }, 'Could not check this file. Please try again.');
    setBusy(null);
  }

  async function restore() {
    setBusy('restoring');
    await run(
      async () => setRestored(await restoreUserData(chosen.file)),
      'The restore did not finish. Try again to add the rest. Nothing is added twice.'
    );
    setBusy(null);
  }

  const plan = chosen?.plan;
  const isDone = restored !== null;

  return (
    <Modal title="Restore from a file" onClose={() => { if (busy !== 'restoring') onClose(); }}>
      <div className="custom-modal-body account-form restore-form">
        {!isDone && (
          <>
            <p>
              Choose a file that you downloaded with &quot;Download My Data&quot;. Only items that are not here are added.
              An item that is here stays as it is, even if the file has more in it. Your profile, theme and timer length
              are not changed.
            </p>
            <div>
              <label htmlFor="restore-file">Export file (.json)</label>
              <input
                id="restore-file"
                type="file"
                accept=".json,application/json"
                // So that choosing the same file again counts as a change
                onClick={e => { e.target.value = ''; }}
                onChange={choose}
                disabled={busy !== null}
              />
            </div>
          </>
        )}

        <div role="status">
          {busy === 'reading' && <p>Checking the file...</p>}
          {isDone && <p>{restored > 0 ? `Done. ${items(restored)} restored.` : 'Done. There was nothing to add.'}</p>}
          {plan && !isDone && (
            <>
              <p>
                <strong>{chosen.name}</strong>
                {plan.total > 0 ? ` would add ${items(plan.total)}.` : ' would add nothing. Items that are here already are not compared.'}
              </p>
              {plan.isOtherAccount && <p>This file comes from another account.</p>}
            </>
          )}
        </div>

        {plan && !isDone && plan.rows.length > 0 && (
          <table className="restore-table">
            <thead>
              <tr><th scope="col">In the file</th><th scope="col">To add</th><th scope="col">Already here</th></tr>
            </thead>
            <tbody>
              {plan.rows.map(row => (
                <tr key={row.label}><th scope="row">{row.label}</th><td>{row.added}</td><td>{row.present}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        {plan && !isDone && plan.unreadable > 0 && (
          <p>{items(plan.unreadable)} in the file cannot be read and will be left out.</p>
        )}

        {error && (
          <div role="alert" className="form-error">
            <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
            <span>{error}</span>
          </div>
        )}
      </div>
      <div className="custom-modal-footer">
        <button type="button" className="custom-modal-btn custom-modal-btn-secondary" onClick={onClose} disabled={busy === 'restoring'}>
          {isDone ? 'Close' : 'Cancel'}
        </button>
        {plan?.total > 0 && !isDone && (
          <button type="button" className="custom-modal-btn custom-modal-btn-primary" onClick={restore} disabled={busy !== null}>
            {busy === 'restoring' ? 'Restoring...' : `Restore ${items(plan.total)}`}
          </button>
        )}
      </div>
    </Modal>
  );
}
