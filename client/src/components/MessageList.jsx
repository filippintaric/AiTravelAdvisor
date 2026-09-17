export default function MessageList({ messages }) {
  if (messages.length === 0) {
    return <div className="message-list empty">Ask me anything about your next trip.</div>;
  }

  return (
    <div className="message-list">
      {messages.map((m, i) => (
        <div key={i} className={`message message-${m.role}`}>
          {m.content}
        </div>
      ))}
    </div>
  );
}
