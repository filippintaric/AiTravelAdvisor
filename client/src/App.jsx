import { useCallback, useEffect, useState } from 'react';
import MessageList from './components/MessageList.jsx';
import ChatInput from './components/ChatInput.jsx';
import ConversationList from './components/ConversationList.jsx';
import TripPlanPanel from './components/TripPlanPanel.jsx';
import { sendMessage } from './api/chat.js';
import { listConversations, getConversation, deleteConversation } from './api/conversations.js';

export default function App() {
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [tripPlanRefreshKey, setTripPlanRefreshKey] = useState(0);

  const refreshConversations = useCallback(async () => {
    try {
      setConversations(await listConversations());
    } catch (err) {
      console.error('Failed to load conversations', err);
    }
  }, []);

  useEffect(() => {
    refreshConversations();
  }, [refreshConversations]);

  async function handleSelect(id) {
    try {
      const conversation = await getConversation(id);
      setConversationId(conversation.id);
      setMessages(conversation.messages.map((m) => ({ role: m.role, content: m.content })));
    } catch (err) {
      console.error('Failed to open conversation', err);
    }
  }

  function handleNew() {
    setConversationId(null);
    setMessages([]);
  }

  async function handleDelete(id) {
    try {
      await deleteConversation(id);
      if (id === conversationId) {
        handleNew();
      }
      await refreshConversations();
    } catch (err) {
      console.error('Failed to delete conversation', err);
    }
  }

  async function handleSend(content) {
    setMessages((prev) => [...prev, { role: 'user', content }]);
    setSending(true);
    try {
      const data = await sendMessage(conversationId, content);
      setConversationId(data.conversationId);
      setMessages((prev) => [...prev, data.reply]);
      await refreshConversations();
      // The advisor may update memory/trip-plan facts in the background after
      // replying, so refresh the panel shortly after instead of only once now.
      setTripPlanRefreshKey((k) => k + 1);
      setTimeout(() => setTripPlanRefreshKey((k) => k + 1), 4000);
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'assistant', content: `Error: ${err.message}` }]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="app">
      <ConversationList
        conversations={conversations}
        selectedId={conversationId}
        onSelect={handleSelect}
        onNew={handleNew}
        onDelete={handleDelete}
      />
      <div className="chat-pane">
        <header>
          <h1>AI Travel Advisor</h1>
        </header>
        <MessageList messages={messages} />
        <ChatInput onSend={handleSend} disabled={sending} />
      </div>
      <TripPlanPanel conversationId={conversationId} refreshKey={tripPlanRefreshKey} />
    </div>
  );
}
