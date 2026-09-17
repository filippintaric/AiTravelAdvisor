import { useState } from 'react';
import MessageList from './components/MessageList.jsx';
import ChatInput from './components/ChatInput.jsx';
import { sendMessage } from './api/chat.js';

export default function App() {
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [sending, setSending] = useState(false);

  async function handleSend(content) {
    setMessages((prev) => [...prev, { role: 'user', content }]);
    setSending(true);
    try {
      const data = await sendMessage(conversationId, content);
      setConversationId(data.conversationId);
      setMessages((prev) => [...prev, data.reply]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Error: ${err.message}` },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="app">
      <header>
        <h1>AI Travel Advisor</h1>
      </header>
      <MessageList messages={messages} />
      <ChatInput onSend={handleSend} disabled={sending} />
    </div>
  );
}
