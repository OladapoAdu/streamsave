export default function MediaPreview({ info }) {
  if (!info) return null;

  const formatDuration = (seconds) => {
    if (!seconds) return '';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="preview-card">
      {info.thumbnail && (
        <img src={info.thumbnail} alt={info.title} className="preview-thumb" />
      )}
      <div className="preview-details">
        <h3 className="preview-title">{info.title}</h3>
        <p className="preview-meta">
          {info.uploader} {info.duration ? `• ${formatDuration(info.duration)}` : ''}
        </p>
      </div>
    </div>
  );
}
