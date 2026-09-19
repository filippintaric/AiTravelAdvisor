import { useCallback, useEffect, useState } from 'react';
import MessageList from './components/MessageList.jsx';
import ChatInput from './components/ChatInput.jsx';
import ConversationList from './components/ConversationList.jsx';
import TripPlanPanel from './components/TripPlanPanel.jsx';
import SettingsPage from './components/SettingsPage.jsx';
import { sendMessage } from './api/chat.js';
import { listConversations, getConversation, deleteConversation } from './api/conversations.js';

// Best-effort guess at what the advisor is likely doing, based on the
// traveler's own wording - the backend runs any tool calls internally before
// a single response comes back, so this can't know for certain which (if
// any) tool actually gets called; it's a UI nicety, not a real signal.
function guessPendingText(message) {
  const lower = message.toLowerCase();
  if (/\b(weather|temperature|forecast|rain|snow|climate)\b/.test(lower)) {
    return 'Checking the weather…';
  }
  if (
    /\b(exchange rate|currency|convert|exchange|usd|eur|gbp|jpy|chf|cad|aud|dollars?|euros?|pounds?|yen)\b/.test(
      lower,
    )
  ) {
    return 'Looking up the exchange rate…';
  }
  if (/\b(visa|visas|passport requirement)\b/.test(lower)) {
    return 'Checking visa requirements…';
  }
  return 'Thinking…';
}

// Per-viewer convenience only (which side panels are collapsed) - safe to no-op
// if storage is unavailable (private browsing, etc.), never anything load-bearing.
function readStoredBool(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : raw === 'true';
  } catch {
    return fallback;
  }
}

function writeStoredBool(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // ignore - collapse state just won't survive a reload
  }
}

export default function App() {
  const [view, setView] = useState('chat'); // 'chat' | 'settings'
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [pendingText, setPendingText] = useState('');
  const [tripPlanRefreshKey, setTripPlanRefreshKey] = useState(0);
  const [leftPanelCollapsed, setLeftPanelCollapsed] = useState(() =>
    readStoredBool('leftPanelCollapsed', false),
  );
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState(() =>
    readStoredBool('rightPanelCollapsed', false),
  );

  function toggleLeftPanel() {
    setLeftPanelCollapsed((prev) => {
      const next = !prev;
      writeStoredBool('leftPanelCollapsed', next);
      return next;
    });
  }

  function toggleRightPanel() {
    setRightPanelCollapsed((prev) => {
      const next = !prev;
      writeStoredBool('rightPanelCollapsed', next);
      return next;
    });
  }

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
    setPendingText(guessPendingText(content));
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
      setPendingText('');
    }
  }

  return (
    <div className="app-shell">
      <nav className="top-nav">
        <h1>AI Travel Advisor</h1>
        <div className="nav-links">
          <button
            type="button"
            className={view === 'chat' ? 'active' : ''}
            onClick={() => setView('chat')}
          >
            Chat
          </button>
          <button
            type="button"
            className={view === 'settings' ? 'active' : ''}
            onClick={() => setView('settings')}
          >
            Settings
          </button>
        </div>
      </nav>

      {view === 'settings' ? (
        <SettingsPage />
      ) : (
        <div className="app">
          <div className={`side-panel side-panel-left ${leftPanelCollapsed ? 'collapsed' : ''}`}>
            {!leftPanelCollapsed && (
              <ConversationList
                conversations={conversations}
                selectedId={conversationId}
                onSelect={handleSelect}
                onNew={handleNew}
                onDelete={handleDelete}
              />
            )}
            <button
              type="button"
              className="panel-toggle"
              onClick={toggleLeftPanel}
              title={leftPanelCollapsed ? 'Show conversations' : 'Hide conversations'}
            >
              {leftPanelCollapsed ? '›' : '‹'}
            </button>
          </div>

          <div className="chat-pane">
            <MessageList messages={messages} pendingText={pendingText} />
            <ChatInput onSend={handleSend} disabled={sending} />
          </div>

          <div className={`side-panel side-panel-right ${rightPanelCollapsed ? 'collapsed' : ''}`}>
            <button
              type="button"
              className="panel-toggle"
              onClick={toggleRightPanel}
              title={rightPanelCollapsed ? 'Show trip plan' : 'Hide trip plan'}
            >
              {rightPanelCollapsed ? '‹' : '›'}
            </button>
            {!rightPanelCollapsed && (
              <TripPlanPanel conversationId={conversationId} refreshKey={tripPlanRefreshKey} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
