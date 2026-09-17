import { useEffect, useState } from 'react';

function relativeTime(iso) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays}d ago`;
}

function ConversationRow({ conversation, isSelected, onSelect, onDelete }) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), 3000);
    return () => clearTimeout(timer);
  }, [confirming]);

  function handleDeleteClick(e) {
    e.stopPropagation();
    if (confirming) {
      onDelete(conversation.id);
    } else {
      setConfirming(true);
    }
  }

  return (
    <div
      className={`conversation-row ${isSelected ? 'selected' : ''}`}
      onClick={() => onSelect(conversation.id)}
    >
      <div className="conversation-info">
        <div className="conversation-title">{conversation.title || 'Untitled conversation'}</div>
        <div className="conversation-time">{relativeTime(conversation.updated_at)}</div>
      </div>
      <button
        type="button"
        className={`delete-btn ${confirming ? 'confirming' : ''}`}
        onClick={handleDeleteClick}
        title={confirming ? 'Click again to confirm' : 'Delete conversation'}
      >
        {confirming ? 'Confirm?' : '✕'}
      </button>
    </div>
  );
}

export default function ConversationList({ conversations, selectedId, onSelect, onNew, onDelete }) {
  return (
    <div className="conversation-list">
      <button type="button" className="new-conversation-btn" onClick={onNew}>
        + New conversation
      </button>
      <div className="conversation-items">
        {conversations.length === 0 && (
          <div className="conversation-empty">No conversations yet</div>
        )}
        {conversations.map((c) => (
          <ConversationRow
            key={c.id}
            conversation={c}
            isSelected={c.id === selectedId}
            onSelect={onSelect}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  );
}
