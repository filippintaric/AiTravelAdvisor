export default function TypingIndicator({ text }) {
  return (
    <div className="message message-assistant typing-indicator">
      <span className="typing-text">{text}</span>
      <span className="typing-dots">
        <span />
        <span />
        <span />
      </span>
    </div>
  );
}
