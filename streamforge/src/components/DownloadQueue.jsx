export default function DownloadQueue({ queue, onRemove, onClearCompleted }) {
  if (queue.length === 0) return null;

  const hasCompleted = queue.some(
    (job) => job.status === 'done' || job.status === 'error'
  );

  return (
    <section className="queue-section">
      <div className="queue-header">
        <h2>Downloads ({queue.length})</h2>
        {hasCompleted && (
          <button type="button" className="text-btn" onClick={onClearCompleted}>
            Clear finished
          </button>
        )}
      </div>

      <div className="queue-list">
        {queue.map((job) => (
          <div key={job.id} className={`queue-item status-${job.status}`}>
            <div className="queue-item-top">
              <span className="queue-title" title={job.title}>
                {job.title}
              </span>
              <span className="badge">{job.badgeLabel}</span>
              {job.status !== 'downloading' && (
                <button
                  type="button"
                  className="remove-btn"
                  onClick={() => onRemove(job.id)}
                  title="Remove from list"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${job.progress}%` }}
              />
            </div>

            <p className="queue-status-text">{job.statusText}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
