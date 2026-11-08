import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { API } from '../api';
import { useAuth } from '../AuthContext';
import './ChatBot.css';

// ===== Clean SVG Icons =====
function SparklesIcon({ size = 20, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>
    </svg>
  );
}

function MenuIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="12" x2="21" y2="12"></line>
      <line x1="3" y1="6" x2="21" y2="6"></line>
      <line x1="3" y1="18" x2="21" y2="18"></line>
    </svg>
  );
}

function PlusIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19"></line>
      <line x1="5" y1="12" x2="19" y2="12"></line>
    </svg>
  );
}

function SearchIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"></circle>
      <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
    </svg>
  );
}

function EditIcon({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9"></path>
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
    </svg>
  );
}

function TrashIcon({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6"></polyline>
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
    </svg>
  );
}

function SendIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13"></line>
      <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
    </svg>
  );
}

function CopyIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
    </svg>
  );
}

function CheckIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  );
}

function ThumbsUpIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path>
    </svg>
  );
}

function ThumbsDownIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"></path>
    </svg>
  );
}

function RefreshIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
    </svg>
  );
}

function ChevronDownIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9"></polyline>
    </svg>
  );
}

function DownloadIcon({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
      <polyline points="7 10 12 15 17 10"></polyline>
      <line x1="12" y1="15" x2="12" y2="3"></line>
    </svg>
  );
}

// ===== Code Block Component with Copy Header =====
function CodeBlock({ code, language }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="ptit-codeblock">
      <div className="ptit-codeblock__header">
        <span>{language || 'code'}</span>
        <button type="button" className="ptit-codeblock__copybtn" onClick={handleCopy} title="Sao chép đoạn mã">
          {copied ? <><CheckIcon size={12} /> Đã chép</> : <><CopyIcon size={12} /> Sao chép</>}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

// ===== Inline and Full Markdown Renderer =====
function InlineText({ text }) {
  const pieces = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g);
  return pieces.map((piece, index) => {
    if (piece.startsWith('`') && piece.endsWith('`')) {
      return <code key={index} className="inline-code">{piece.slice(1, -1)}</code>;
    }
    if (piece.startsWith('**') && piece.endsWith('**')) {
      return <strong key={index}>{piece.slice(2, -2)}</strong>;
    }
    if (piece.startsWith('*') && piece.endsWith('*') && piece.length > 2) {
      return <em key={index}>{piece.slice(1, -1)}</em>;
    }
    return <React.Fragment key={index}>{piece}</React.Fragment>;
  });
}

function SafeMarkdown({ content }) {
  if (!content) return null;
  const blocks = content.split(/(```[\s\S]*?```)/g);

  return blocks.map((block, bIdx) => {
    if (block.startsWith('```') && block.endsWith('```')) {
      const raw = block.slice(3, -3);
      const firstBreak = raw.indexOf('\n');
      const language = firstBreak >= 0 ? raw.slice(0, firstBreak).trim() : '';
      const code = firstBreak >= 0 ? raw.slice(firstBreak + 1) : raw;
      return <CodeBlock key={bIdx} code={code} language={language} />;
    }

    // Process normal text lines
    const lines = block.split('\n');
    const elements = [];
    let currentList = [];
    let isOrdered = false;

    const flushList = () => {
      if (currentList.length > 0) {
        if (isOrdered) {
          elements.push(
            <ol key={`ol-${elements.length}`}>
              {currentList.map((li, i) => <li key={i}><InlineText text={li} /></li>)}
            </ol>
          );
        } else {
          elements.push(
            <ul key={`ul-${elements.length}`}>
              {currentList.map((li, i) => <li key={i}><InlineText text={li} /></li>)}
            </ul>
          );
        }
        currentList = [];
      }
    };

    lines.forEach((line, lIdx) => {
      const trimmed = line.trim();
      if (!trimmed) {
        flushList();
        return;
      }

      // Check headings
      if (trimmed.startsWith('### ')) {
        flushList();
        elements.push(<h3 key={`h3-${lIdx}`}><InlineText text={trimmed.slice(4)} /></h3>);
      } else if (trimmed.startsWith('## ')) {
        flushList();
        elements.push(<h2 key={`h2-${lIdx}`}><InlineText text={trimmed.slice(3)} /></h2>);
      } else if (trimmed.startsWith('# ')) {
        flushList();
        elements.push(<h1 key={`h1-${lIdx}`}><InlineText text={trimmed.slice(2)} /></h1>);
      } else if (trimmed.startsWith('> ')) {
        flushList();
        elements.push(<blockquote key={`bq-${lIdx}`}><InlineText text={trimmed.slice(2)} /></blockquote>);
      } else if (/^(\*|-)\s+/.test(trimmed)) {
        if (isOrdered) flushList();
        isOrdered = false;
        currentList.push(trimmed.replace(/^(\*|-)\s+/, ''));
      } else if (/^\d+\.\s+/.test(trimmed)) {
        if (!isOrdered) flushList();
        isOrdered = true;
        currentList.push(trimmed.replace(/^\d+\.\s+/, ''));
      } else {
        flushList();
        elements.push(
          <p key={`p-${lIdx}`}>
            <InlineText text={trimmed} />
          </p>
        );
      }
    });

    flushList();

    return (
      <div key={bIdx} className="ptit-chat__markdown">
        {elements}
      </div>
    );
  });
}

// ===== Default Starters for PTIT AI =====
const STARTERS = [
  'Gợi ý hướng tiếp cận cho một bài toán phân loại ảnh',
  'Cách xử lý dữ liệu mất cân bằng khi huấn luyện',
  'Overfitting là gì và khắc phục thế nào?',
  'Tối ưu hóa mô hình LightGBM / XGBoost',
  'Cách chọn Metric đánh giá (F1, AUC, RMSE) phù hợp'
];

// Local Storage Keys Generator (Scoped by User)
function getStorageKey(user) {
  const userIdentifier = user?.id || user?.username || 'user';
  return `aijudge_chat_conversations_${userIdentifier}`;
}

function getActiveConvKey(user) {
  const userIdentifier = user?.id || user?.username || 'user';
  return `aijudge_chat_active_conv_${userIdentifier}`;
}

export default function ChatBotPage() {
  const { user, token, loading: authLoading } = useAuth();

  // Load conversations from localStorage
  const loadConversationsFromStorage = useCallback(() => {
    if (!user) return [];
    try {
      const key = getStorageKey(user);
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Lỗi đọc lịch sử chat từ localStorage:', e);
    }
    const newId = 'conv_' + Date.now();
    return [{
      id: newId,
      title: 'Hội thoại mới',
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    }];
  }, [user]);

  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [inputQuestion, setInputQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [errorNotice, setErrorNotice] = useState(null);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState(null);
  const [storageStatusMsg, setStorageStatusMsg] = useState('Đã lưu');

  const messagesEndRef = useRef(null);
  const messagesViewportRef = useRef(null);
  const textareaRef = useRef(null);

  // Initialize and load conversations when user is authenticated
  useEffect(() => {
    if (user) {
      const convs = loadConversationsFromStorage();
      setConversations(convs);

      const activeKey = getActiveConvKey(user);
      const lastActiveId = localStorage.getItem(activeKey);
      if (lastActiveId && convs.some(c => c.id === lastActiveId)) {
        setActiveConvId(lastActiveId);
      } else {
        setActiveConvId(convs[0]?.id || '');
      }
    }
  }, [user, loadConversationsFromStorage]);

  // Save conversations to localStorage whenever they change
  useEffect(() => {
    if (!user || conversations.length === 0) return;
    try {
      const key = getStorageKey(user);
      localStorage.setItem(key, JSON.stringify(conversations));
      if (activeConvId) {
        localStorage.setItem(getActiveConvKey(user), activeConvId);
      }
      setStorageStatusMsg('Đã lưu cục bộ');
    } catch (e) {
      console.error('Lỗi khi lưu lịch sử chat vào localStorage:', e);
      setStorageStatusMsg('Lỗi lưu trữ');
    }
  }, [conversations, activeConvId, user]);

  // Current active conversation
  const activeConversation = useMemo(() => {
    return conversations.find(c => c.id === activeConvId) || conversations[0];
  }, [conversations, activeConvId]);

  const activeMessages = activeConversation?.messages || [];

  // Tính toán số token đã dùng và còn lại trong phiên chat này (mỗi phiên được cấp 2.000 tokens)
  const sessionTokenInfo = useMemo(() => {
    const total = 2000;
    let used = 0;
    for (const m of activeMessages) {
      if (m.role === 'assistant' && m.usage?.total_tokens) {
        used += m.usage.total_tokens;
      } else if (m.role === 'assistant' && m.content) {
        used += Math.ceil(m.content.length / 3.5);
      }
    }
    const remaining = Math.max(0, total - used);
    const isExhausted = remaining <= 0;
    return { total, used, remaining, isExhausted };
  }, [activeMessages]);

  // Filtered conversation list
  const filteredConversations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(c => c.title.toLowerCase().includes(q));
  }, [conversations, searchTerm]);

  // Auto-scroll on messages change
  const scrollToBottom = (smooth = true) => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    }
  };

  useEffect(() => {
    scrollToBottom(false);
  }, [activeConvId]);

  useEffect(() => {
    if (activeMessages.length > 0) {
      scrollToBottom(true);
    }
  }, [activeMessages.length, sending]);

  // Handle scroll detection
  const handleScroll = () => {
    const el = messagesViewportRef.current;
    if (!el) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distanceToBottom > 160);
  };

  // Adjust textarea height dynamically
  const handleTextareaChange = (e) => {
    const val = e.target.value.slice(0, 4000);
    setInputQuestion(val);
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = Math.min(textarea.scrollHeight, 160) + 'px';
    }
  };

  // Start new conversation
  const handleNewConversation = () => {
    const newId = 'conv_' + Date.now();
    const newConv = {
      id: newId,
      title: 'Hội thoại mới',
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    const updated = [newConv, ...conversations];
    setConversations(updated);
    setActiveConvId(newId);
    setMobileSidebarOpen(false);
    setErrorNotice(null);
    setInputQuestion('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.focus();
    }
  };

  // Rename conversation
  const handleRename = (conv, e) => {
    e.stopPropagation();
    const currentTitle = conv.title || 'Hội thoại mới';
    const newTitle = window.prompt('Đổi tên cuộc trò chuyện:', currentTitle);
    if (newTitle && newTitle.trim() && newTitle.trim() !== currentTitle) {
      setConversations(prev => prev.map(c => c.id === conv.id ? { ...c, title: newTitle.trim(), updatedAt: Date.now() } : c));
    }
  };

  // Delete conversation
  const handleDelete = (convId, e) => {
    e.stopPropagation();
    if (conversations.length <= 1) {
      // Just reset the single conversation
      const resetId = 'conv_' + Date.now();
      const resetConvs = [{
        id: resetId,
        title: 'Hội thoại mới',
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      }];
      setConversations(resetConvs);
      setActiveConvId(resetId);
      return;
    }
    if (window.confirm('Bạn có chắc muốn xóa cuộc trò chuyện này khỏi Local Storage?')) {
      const remaining = conversations.filter(c => c.id !== convId);
      setConversations(remaining);
      if (activeConvId === convId) {
        setActiveConvId(remaining[0].id);
      }
    }
  };

  // Clear all conversations from Local Storage
  const handleClearAllHistory = () => {
    if (window.confirm('Bạn có chắc chắn muốn xóa TOÀN BỘ lịch sử chat đã lưu trong Local Storage?')) {
      try {
        if (user) {
          localStorage.removeItem(getStorageKey(user));
          localStorage.removeItem(getActiveConvKey(user));
        }
      } catch (e) {
        console.error(e);
      }
      const resetId = 'conv_' + Date.now();
      setConversations([{
        id: resetId,
        title: 'Hội thoại mới',
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      }]);
      setActiveConvId(resetId);
    }
  };

  // Export chat history as JSON
  const handleExportHistory = () => {
    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(conversations, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `aijudge_chat_backup_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    } catch (e) {
      console.error('Không thể xuất lịch sử chat:', e);
    }
  };

  // Send message
  const sendMessage = async (customPrompt) => {
    const query = (customPrompt || inputQuestion).trim();
    if (!query || sending) return;

    if (sessionTokenInfo.isExhausted) {
      setErrorNotice("Phiên chat này đã dùng hết 2.000 tokens. Bạn không thể hỏi tiếp trong phiên này nữa, vui lòng bấm 'Trò chuyện mới' để bắt đầu phiên mới (+2.000 tokens).");
      return;
    }

    setSending(true);
    setErrorNotice(null);
    setInputQuestion('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    const userMsg = {
      id: 'msg_' + Date.now(),
      role: 'user',
      content: query,
      timestamp: Date.now()
    };

    // Update conversation with user message
    const targetConvId = activeConvId;
    setConversations(prev => prev.map(c => {
      if (c.id === targetConvId) {
        const isFirstMessage = c.messages.length === 0;
        const newTitle = isFirstMessage ? (query.length > 32 ? query.slice(0, 32) + '...' : query) : c.title;
        return {
          ...c,
          title: newTitle,
          messages: [...c.messages, userMsg],
          updatedAt: Date.now()
        };
      }
      return c;
    }));

    try {
      const result = await API.chatWithAI(query, token, sessionTokenInfo.used);
      const assistantMsg = {
        id: 'msg_asst_' + Date.now(),
        role: 'assistant',
        content: result.answer,
        provider: result.provider,
        usage: result.usage,
        attempts: result.attempts,
        fallbackUsed: result.fallback_used,
        feedback: null,
        timestamp: Date.now()
      };

      setConversations(prev => prev.map(c => {
        if (c.id === targetConvId) {
          return {
            ...c,
            messages: [...c.messages, assistantMsg],
            updatedAt: Date.now()
          };
        }
        return c;
      }));
    } catch (err) {
      setErrorNotice(err.message || 'Không thể kết nối trợ lý AI.');
    } finally {
      setSending(false);
      setTimeout(() => {
        if (textareaRef.current) textareaRef.current.focus();
      }, 50);
    }
  };

  // Copy assistant message
  const handleCopyMessage = (msgId, content) => {
    navigator.clipboard.writeText(content);
    setCopiedMsgId(msgId);
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  // Feedback (like/dislike)
  const handleFeedback = (msgId, type) => {
    setConversations(prev => prev.map(c => {
      if (c.id === activeConvId) {
        return {
          ...c,
          messages: c.messages.map(m => {
            if (m.id === msgId) {
              const current = m.feedback;
              return { ...m, feedback: current === type ? null : type };
            }
            return m;
          }),
          updatedAt: Date.now()
        };
      }
      return c;
    }));
  };

  // Regenerate last response
  const handleRegenerate = () => {
    const userMsgs = activeMessages.filter(m => m.role === 'user');
    if (!userMsgs.length || sending) return;
    const lastUserPrompt = userMsgs[userMsgs.length - 1].content;
    sendMessage(lastUserPrompt);
  };

  // Auth checks
  if (authLoading) {
    return (
      <main id="page-container" className="ptit-chat-page-wrapper">
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
          <div className="ptit-chat__dots" style={{ justifyContent: 'center', marginBottom: 12 }}>
            <span></span><span></span><span></span>
          </div>
          Đang kết nối hệ thống trợ lý...
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main id="page-container" className="ptit-chat-page-wrapper">
        <section style={{ maxWidth: 640, margin: '80px auto', padding: '36px 28px', textAlign: 'center', background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', borderRadius: 10 }}>
          <div className="ptit-chat__welcomemark" style={{ margin: '0 auto 20px' }}>
            <SparklesIcon size={32} />
          </div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: 12, color: 'var(--text-primary)' }}>Trợ lý HAU AI</h1>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 24, fontSize: 14 }}>
            Vui lòng đăng nhập để bắt đầu trò chuyện và tự động lưu lịch sử hội thoại trên trình duyệt của bạn.
          </p>
          <Link className="btn btn-primary" to="/login" style={{ padding: '8px 24px', fontSize: 14 }}>
            Đăng nhập ngay
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main id="page-container" className="ptit-chat-page-wrapper">
      <div className="ptit-chat">
        <div className={`ptit-chat__workspace ${sidebarCollapsed ? 'is-collapsed' : ''}`}>

          {/* Mobile backdrop overlay */}
          {mobileSidebarOpen && (
            <div className="ptit-chat__backdrop" onClick={() => setMobileSidebarOpen(false)} />
          )}

          {/* ===== Left Sidebar ===== */}
          <aside className={`ptit-chat__sidebar ${mobileSidebarOpen ? 'is-open' : ''}`}>
            <div className="ptit-chat__sidehead">
              <button
                type="button"
                className="ptit-chat__menubtn"
                onClick={() => setSidebarCollapsed(prev => !prev)}
                title={sidebarCollapsed ? "Mở rộng danh sách hội thoại" : "Thu gọn danh sách hội thoại"}
                aria-label="Thu gọn hoặc mở rộng danh sách hội thoại"
              >
                <MenuIcon size={18} />
              </button>
              <button
                type="button"
                className="ptit-chat__new"
                onClick={handleNewConversation}
                disabled={sending}
                title="Trò chuyện mới"
              >
                <PlusIcon size={16} />
                <span>Trò chuyện mới</span>
              </button>
            </div>

            <div className="ptit-chat__search">
              <SearchIcon size={15} />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Tìm hội thoại..."
                aria-label="Tìm kiếm hội thoại"
              />
            </div>

            <div className="ptit-chat__conversationlist">
              {filteredConversations.length === 0 ? (
                <div className="ptit-chat__sideempty">
                  {searchTerm ? 'Không tìm thấy cuộc trò chuyện phù hợp.' : 'Chưa có hội thoại nào.\nBấm "Trò chuyện mới" để bắt đầu.'}
                </div>
              ) : (
                filteredConversations.map(conv => (
                  <div
                    key={conv.id}
                    className={`ptit-chat__conversation ${conv.id === activeConvId ? 'is-active' : ''}`}
                    onClick={() => {
                      setActiveConvId(conv.id);
                      setMobileSidebarOpen(false);
                    }}
                  >
                    <button type="button" className="ptit-chat__conversationname" title={conv.title}>
                      {conv.title || 'Hội thoại mới'}
                    </button>
                    <button
                      type="button"
                      className="ptit-chat__mini"
                      onClick={(e) => handleRename(conv, e)}
                      title="Đổi tên hội thoại"
                    >
                      <EditIcon size={13} />
                    </button>
                    <button
                      type="button"
                      className="ptit-chat__mini is-danger"
                      onClick={(e) => handleDelete(conv.id, e)}
                      title="Xóa hội thoại khỏi Local Storage"
                    >
                      <TrashIcon size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="ptit-chat__sidebar-footer">
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: '#00b300' }}></span>
                <span>{storageStatusMsg} ({conversations.length})</span>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="ptit-chat__mini"
                  onClick={handleExportHistory}
                  title="Xuất lịch sử chat (JSON file)"
                  style={{ opacity: 1 }}
                >
                  <DownloadIcon size={12} />
                </button>
                <button
                  type="button"
                  className="ptit-chat__mini is-danger"
                  onClick={handleClearAllHistory}
                  title="Xóa toàn bộ lịch sử trong Local Storage"
                  style={{ opacity: 1 }}
                >
                  <TrashIcon size={12} />
                </button>
              </div>
            </div>
          </aside>

          {/* ===== Main Chat Viewport ===== */}
          <section className="ptit-chat__main">
            {/* Top Toolbar */}
            <div className="ptit-chat__toolbar">
              <div className="ptit-chat__toolbar-left">
                <button
                  type="button"
                  className="ptit-chat__openbtn"
                  onClick={() => setMobileSidebarOpen(true)}
                  title="Mở danh sách hội thoại"
                >
                  <MenuIcon size={18} />
                </button>
                <div className="ptit-chat__badge">
                  <div className="ptit-chat__badge-icon">
                    <SparklesIcon size={18} />
                  </div>
                  <div className="ptit-chat__badge-info">
                    <div className="ptit-chat__badge-title">HAU AI</div>
                    <div className="ptit-chat__badge-status">Sẵn sàng phản hồi</div>
                  </div>
                </div>
              </div>

              <div className="ptit-chat__quota">
                <div className="ptit-chat__quota-row">
                  <span>Token phiên này:</span>
                  {sessionTokenInfo.isExhausted ? (
                    <strong style={{ color: '#ef4444' }}>Đã hết (0 / 2.000 tokens)</strong>
                  ) : (
                    <strong style={{ color: sessionTokenInfo.remaining > 800 ? '#00cc66' : sessionTokenInfo.remaining > 200 ? '#ffaa00' : '#ff4444' }}>
                      {sessionTokenInfo.remaining.toLocaleString('vi-VN')} / 2.000 tokens
                    </strong>
                  )}
                </div>
                <small>{sessionTokenInfo.isExhausted ? 'Phiên đã khóa, hãy mở đoạn chat mới' : 'Bấm "Trò chuyện mới" để nhận 2.000 tokens mới'}</small>
              </div>
            </div>

            {/* Messages Scroll Area */}
            <div
              className="ptit-chat__messages"
              ref={messagesViewportRef}
              onScroll={handleScroll}
            >
              {sessionTokenInfo.isExhausted ? (
                <div style={{
                  margin: '10px 16px',
                  padding: '12px 16px',
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid #ef4444',
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  fontSize: '0.84rem',
                  color: 'var(--text-primary)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: '1.4rem' }}>🛑</span>
                    <div>
                      <strong style={{ color: '#ef4444', display: 'block', fontSize: '0.92rem' }}>
                        Phiên HAU AI đã dùng hết 2.000 tokens!
                      </strong>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                        Bạn không thể gửi thêm câu hỏi trong phiên này. Vui lòng bấm nút bên cạnh để bắt đầu phiên mới (+2.000 tokens).
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '6px 14px', fontSize: '0.82rem', whiteSpace: 'nowrap', fontWeight: 600 }}
                    onClick={handleNewConversation}
                  >
                    + Trò chuyện mới (+2.000 tokens)
                  </button>
                </div>
              ) : sessionTokenInfo.remaining <= 200 && (
                <div style={{
                  margin: '10px 16px',
                  padding: '10px 14px',
                  background: 'rgba(255, 170, 0, 0.12)',
                  border: '1px solid #ffaa00',
                  borderRadius: 6,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  fontSize: '0.82rem',
                  color: 'var(--text-primary)'
                }}>
                  <span>
                    ⚠️ <strong>Phiên HAU AI sắp hết token</strong> ({sessionTokenInfo.remaining.toLocaleString('vi-VN')} tokens còn lại). Bạn có thể bấm để nhận ngay 2.000 tokens mới!
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '4px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
                    onClick={handleNewConversation}
                  >
                    + Trò chuyện mới (+2.000 tokens)
                  </button>
                </div>
              )}

              {errorNotice && (
                <div className="ptit-chat__notice" role="alert">
                  <span>{errorNotice}</span>
                  <button type="button" onClick={() => setErrorNotice(null)} title="Đóng">✕</button>
                </div>
              )}

              {activeMessages.length === 0 ? (
                /* Welcome Screen */
                <div className="ptit-chat__welcome">
                  <div className="ptit-chat__welcomemark">
                    <SparklesIcon size={32} />
                  </div>
                  <h2>HAU AI - Bạn muốn tìm hiểu điều gì?</h2>
                  <p>Trợ lý AI thông minh Đại học Kiến trúc Hà Nội (HAU). Hỏi thuật toán, tối ưu model học máy, gỡ lỗi code hoặc chuẩn bị file nộp bài CSV.</p>
                  
                  <div className="ptit-chat__welcomenote">
                    💾 <strong>Lưu trữ an toàn:</strong> Toàn bộ lịch sử hội thoại được tự động lưu vào <strong>Local Storage</strong> trên trình duyệt của bạn, giúp bạn xem lại các giải pháp bất cứ lúc nào mà vẫn đảm bảo tính riêng tư.
                  </div>

                  <div className="ptit-chat__starters">
                    {STARTERS.map((starter, sIdx) => (
                      <button
                        key={sIdx}
                        type="button"
                        className="ptit-chat__starter"
                        onClick={() => sendMessage(starter)}
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                /* Message Stream */
                activeMessages.map((msg) => (
                  <article
                    key={msg.id}
                    className={`ptit-chat__message ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`}
                  >
                    {msg.role !== 'user' && (
                      <div className="ptit-chat__role">
                        <div className="ptit-chat__role-avatar">
                          <SparklesIcon size={18} />
                        </div>
                      </div>
                    )}

                    <div className="ptit-chat__bubble">
                      {msg.role === 'user' ? (
                        msg.content
                      ) : (
                        <>
                          <SafeMarkdown content={msg.content} />
                          
                          {/* Assistant Actions Bar */}
                          <div className="ptit-chat__actions">
                            <button
                              type="button"
                              className="ptit-chat__action-btn"
                              onClick={() => handleCopyMessage(msg.id, msg.content)}
                              title="Sao chép toàn bộ câu trả lời"
                            >
                              {copiedMsgId === msg.id ? (
                                <><CheckIcon size={13} /> Đã sao chép</>
                              ) : (
                                <><CopyIcon size={13} /> Sao chép</>
                              )}
                            </button>

                            <button
                              type="button"
                              className={`ptit-chat__action-btn ${msg.feedback === 'like' ? 'is-active' : ''}`}
                              onClick={() => handleFeedback(msg.id, 'like')}
                              title="Câu trả lời hữu ích"
                            >
                              <ThumbsUpIcon size={13} /> Hữu ích
                            </button>

                            <button
                              type="button"
                              className={`ptit-chat__action-btn ${msg.feedback === 'dislike' ? 'is-active' : ''}`}
                              onClick={() => handleFeedback(msg.id, 'dislike')}
                              title="Chưa hữu ích"
                            >
                              <ThumbsDownIcon size={13} /> Chưa rõ
                            </button>

                            <button
                              type="button"
                              className="ptit-chat__action-btn"
                              onClick={handleRegenerate}
                              title="Tạo lại câu trả lời"
                              disabled={sending}
                            >
                              <RefreshIcon size={13} /> Thử lại
                            </button>
                          </div>

                          {/* Metadata footer */}
                          {msg.usage && (
                            <div className="ptit-chat__meta">
                              <span className="ptit-chat__meta-tag">Mô hình: {msg.provider || 'AI Core'}</span>
                              <span>Tokens: {msg.usage.input_tokens} vào + {msg.usage.output_tokens} ra = {msg.usage.total_tokens}/{msg.usage.limit}</span>
                              {msg.fallbackUsed && <span style={{ color: '#f59e0b' }}>· Đã dùng dự phòng</span>}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {msg.role === 'user' && (
                      <div className="ptit-chat__role">
                        <div className="ptit-chat__role-avatar">
                          {user.username ? user.username.slice(0, 2).toUpperCase() : 'U'}
                        </div>
                      </div>
                    )}
                  </article>
                ))
              )}

              {/* Thinking / Typing animation */}
              {sending && (
                <article className="ptit-chat__message is-assistant">
                  <div className="ptit-chat__role">
                    <div className="ptit-chat__role-avatar">
                      <SparklesIcon size={18} />
                    </div>
                  </div>
                  <div className="ptit-chat__bubble">
                    <div className="ptit-chat__typing">
                      <div className="ptit-chat__dots">
                        <span></span><span></span><span></span>
                      </div>
                      <span>PTIT.AI đang phân tích và giải đáp...</span>
                    </div>
                  </div>
                </article>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Scroll Down Floating Button */}
            {showScrollDown && (
              <button
                type="button"
                className="ptit-chat__scrolldown"
                onClick={() => scrollToBottom(true)}
                title="Xuống tin nhắn mới nhất"
                aria-label="Cuộn xuống tin nhắn mới nhất"
              >
                <ChevronDownIcon size={18} />
              </button>
            )}

            {/* ===== Bottom Composer ===== */}
            <div className="ptit-chat__composerwrap">
              {sessionTokenInfo.isExhausted && (
                <div style={{
                  padding: '10px 14px',
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  fontSize: '0.84rem'
                }}>
                  <span>🚫 <strong>Phiên chat đã bị khóa:</strong> Bạn đã dùng hết hạn mức 2.000 tokens của phiên này.</span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleNewConversation}
                    style={{ whiteSpace: 'nowrap', padding: '5px 12px', fontSize: '0.8rem', fontWeight: 600 }}
                  >
                    + Đoạn chat mới (+2.000 tokens)
                  </button>
                </div>
              )}

              {activeMessages.length > 0 && !sessionTokenInfo.isExhausted && (
                <div className="ptit-chat__suggestions">
                  <button
                    type="button"
                    className="ptit-chat__suggestion-pill"
                    onClick={() => sendMessage("Giải thích chi tiết hơn về cách cài đặt và giải thuật này")}
                    disabled={sending || sessionTokenInfo.isExhausted}
                  >
                    🔍 Giải thích chi tiết hơn
                  </button>
                  <button
                    type="button"
                    className="ptit-chat__suggestion-pill"
                    onClick={() => sendMessage("Viết thêm các ca kiểm thử (unit tests / edge cases) cho mã trên")}
                    disabled={sending || sessionTokenInfo.isExhausted}
                  >
                    🧪 Viết unit tests & edge cases
                  </button>
                  <button
                    type="button"
                    className="ptit-chat__suggestion-pill"
                    onClick={() => sendMessage("Cách tối ưu độ phức tạp thời gian và bộ nhớ cho giải pháp này?")}
                    disabled={sending || sessionTokenInfo.isExhausted}
                  >
                    ⚡ Tối ưu thời gian & bộ nhớ
                  </button>
                </div>
              )}

              <form
                className={`ptit-chat__composer ${sessionTokenInfo.isExhausted ? 'ptit-chat__composer--disabled' : ''}`}
                style={sessionTokenInfo.isExhausted ? { opacity: 0.6, cursor: 'not-allowed', background: 'rgba(239, 68, 68, 0.04)', borderColor: 'rgba(239, 68, 68, 0.3)' } : {}}
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
              >
                <textarea
                  ref={textareaRef}
                  value={inputQuestion}
                  onChange={handleTextareaChange}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={sessionTokenInfo.isExhausted ? "Phiên chat này đã hết 2.000 tokens. Bấm '+ Đoạn chat mới' ở trên để tiếp tục..." : "Nhập câu hỏi về thuật toán, sửa code, bài thi... (Shift+Enter để xuống dòng)"}
                  rows={1}
                  disabled={sending || sessionTokenInfo.isExhausted}
                  aria-label="Nhập câu hỏi cho trợ lý AI"
                />

                <button
                  type="submit"
                  className="ptit-chat__send"
                  disabled={sending || !inputQuestion.trim() || sessionTokenInfo.isExhausted}
                  title={sessionTokenInfo.isExhausted ? "Phiên chat đã hết token" : "Gửi câu hỏi"}
                  aria-label="Gửi câu hỏi"
                  style={sessionTokenInfo.isExhausted ? { background: '#888888', cursor: 'not-allowed' } : {}}
                >
                  <SendIcon size={16} />
                </button>
              </form>

              <div className="ptit-chat__inputfoot">
                <span>
                  <kbd>↵</kbd> gửi · <kbd>⇧↵</kbd> xuống dòng
                </span>
                <span className="ptit-chat__inputfoot-note">
                  AI có thể mắc lỗi. Lịch sử đã được tự động lưu trong Local Storage.
                </span>
                <span style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                  {inputQuestion.length}/4000
                </span>
              </div>
            </div>

          </section>
        </div>
      </div>
    </main>
  );
}
