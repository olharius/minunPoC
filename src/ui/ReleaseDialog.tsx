import type { Release } from '../data/releases'

/** What changed in the given versions, newest first. */
export function ReleaseDialog({ releases, onClose }: { releases: Release[]; onClose: () => void }) {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Mitä uutta" onClick={(e) => e.stopPropagation()}>
        <h2>Mitä uutta</h2>
        {releases.map((r) => (
          <section key={r.version}>
            <h3>
              {r.version} {r.title}
            </h3>
            <ul className="release-list">
              {r.changes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
        ))}
        <div className="row end">
          <button className="primary" onClick={onClose} autoFocus>
            Selvä
          </button>
        </div>
      </div>
    </div>
  )
}
