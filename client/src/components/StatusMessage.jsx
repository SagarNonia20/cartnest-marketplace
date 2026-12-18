const StatusMessage = ({ message, type = 'success', onClose }) => {
  if (!message) return null;

  return (
    <div className="container">
      <div className={`status-banner ${type}`} role="status">
        <span>{message}</span>
        <button
          type="button"
          className="status-close"
          onClick={onClose}
          aria-label="Close notification"
        >
          ×
        </button>
      </div>
    </div>
  );
};

export default StatusMessage;
