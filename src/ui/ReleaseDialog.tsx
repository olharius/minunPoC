import { RELEASES } from '../data/releases'

/** What changed in the latest version. */
export function ReleaseDialog({ onClose }: { onClose: () => void }) {
  const [r] = RELEASES
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Mitä uutta" onClick={(e) => e.stopPropagation()}>
        <h2>Mitä uutta: {r.title}</h2>
        <p className="muted">Versio {r.version}</p>
        <ul className="release-list">
          {r.changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="row end">
          <button className="primary" onClick={onClose} autoFocus>
            Selvä
          </button>
        </div>
      </div>
    </div>
  )
}
