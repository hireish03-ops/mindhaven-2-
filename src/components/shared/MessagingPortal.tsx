import React, { useEffect, useState } from 'react';
import { Lock, Plus, Send } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { AuthUser, ConversationItem, MessageItem } from '../../types.ts';
import { EmptyState, Modal } from '../ui/Primitives.tsx';

export function MessagingPortal({
  user,
  onNotify,
}: {
  user: AuthUser;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [replyText, setReplyText] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'anonymous' | 'identified'>('all');
  const [newModal, setNewModal] = useState(false);

  const [newConv, setNewConv] = useState({
    targetRole: 'hr' as 'hr' | 'counsellor',
    subject: '',
    body: '',
    isAnonymous: true,
  });

  async function loadConversations() {
    try {
      const data = await apiFetch<{ conversations: ConversationItem[] }>('/api/conversations');
      setConversations(data.conversations);
      if (!selectedId && data.conversations.length > 0) {
        setSelectedId(data.conversations[0].id);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load conversations.');
    }
  }

  async function loadMessages(convId: number) {
    try {
      const data = await apiFetch<{ messages: MessageItem[] }>(`/api/conversations/${convId}/messages`);
      setMessages(data.messages);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (selectedId) loadMessages(selectedId);
  }, [selectedId]);

  async function handleStartConversation(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ id: number; message: string }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify(newConv),
      });
      onNotify('success', res.message);
      setNewModal(false);
      setNewConv({ targetRole: 'hr', subject: '', body: '', isAnonymous: true });
      await loadConversations();
      setSelectedId(res.id);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to send message.');
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    try {
      await apiFetch(`/api/conversations/${selectedId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: replyText.trim() }),
      });
      setReplyText('');
      await loadMessages(selectedId);
      await loadConversations();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to send reply.');
    }
  }

  const filteredConvs = conversations.filter((c) => {
    if (filterMode === 'anonymous') return c.isAnonymous;
    if (filterMode === 'identified') return !c.isAnonymous;
    return true;
  });

  const activeConv = conversations.find((c) => c.id === selectedId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#3730A3]">
            {user.role === 'employee' ? 'Secure & Anonymous Communication Portal' : 'Protected Messaging Inbox'}
          </h2>
          <p className="text-xs text-[#565472] mt-0.5">
            {user.role === 'employee'
              ? 'Communicate directly with HR or Workplace Counsellors while preserving anonymity when selected.'
              : 'Reply to anonymous or confidential threads. Anonymous sender identities are never exposed.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {user.role !== 'employee' && (
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E3F1] rounded-xl shadow-xs">
              {(['all', 'anonymous', 'identified'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setFilterMode(m)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-all ${
                    filterMode === m ? 'bg-[#3730A3] text-white shadow-xs' : 'text-[#565472] hover:text-[#3730A3]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}

          {user.role === 'employee' && (
            <button
              onClick={() => setNewModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white text-sm font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3] shadow-sm whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>New Message</span>
            </button>
          )}
        </div>
      </div>

      {conversations.length === 0 ? (
        <EmptyState
          title="No messages yet"
          description="Start a secure anonymous or confidential conversation with HR or a Workplace Counsellor."
          actionLabel={user.role === 'employee' ? 'Start Conversation' : undefined}
          onAction={user.role === 'employee' ? () => setNewModal(true) : undefined}
        />
      ) : (
        <div className="grid lg:grid-cols-12 gap-5 min-h-[520px]">
          {/* Thread List */}
          <div className="lg:col-span-4 bg-white border border-[#E5E3F1] rounded-2xl overflow-hidden flex flex-col shadow-[0_2px_12px_rgba(37,36,58,0.03)]">
            <div className="px-4 py-3 border-b border-[#E5E3F1] bg-[#F8F7FC] text-xs font-semibold text-[#565472]">
              Conversations ({filteredConvs.length})
            </div>
            <div className="divide-y divide-[#E5E3F1] overflow-y-auto flex-1">
              {filteredConvs.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left p-4 hover:bg-[#F8F7FC] transition-colors ${
                    c.id === selectedId ? 'bg-[#EEF2FF]/75' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#3730A3] truncate">{c.counterpartyLabel}</span>
                    {c.unreadCount > 0 && (
                      <span className="text-[11px] font-mono-num font-bold text-[#C2412D]">{c.unreadCount} new</span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-[#25243A] mt-0.5 truncate">{c.subject}</div>
                  <div className="text-xs text-[#787596] mt-1 flex items-center gap-1.5">
                    {c.isAnonymous && <Lock className="w-3 h-3 text-[#0D9488] shrink-0" />}
                    <span className="truncate">{c.lastMessage}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Active Thread */}
          <div className="lg:col-span-8 bg-white border border-[#E5E3F1] rounded-2xl flex flex-col overflow-hidden shadow-[0_2px_12px_rgba(37,36,58,0.03)]">
            {activeConv ? (
              <>
                <div className="px-5 py-3.5 border-b border-[#E5E3F1] bg-[#F8F7FC]/70 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-[#3730A3]">{activeConv.subject}</div>
                    <div className="text-xs text-[#565472] mt-0.5">
                      {activeConv.counterpartyLabel}
                      {activeConv.isAnonymous ? ' · Identity Masked' : ' · Confidential Thread'}
                      {activeConv.complaintRef ? ` · Ref: ${activeConv.complaintRef}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex-1 p-5 space-y-4 overflow-y-auto bg-[#F8F7FC]/60 max-h-[400px]">
                  {messages.map((m) => (
                    <div key={m.id} className={`flex flex-col ${m.is_mine === 1 ? 'items-end' : 'items-start'}`}>
                      <div className="text-[11px] text-[#787596] mb-1">
                        {m.sender_display} · <span className="font-mono-num">{m.created_at}</span>
                      </div>
                      <div
                        className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                          m.is_mine === 1
                            ? 'bg-gradient-to-br from-[#3730A3] to-[#4338CA] text-white shadow-sm'
                            : 'bg-white border border-[#E5E3F1] text-[#25243A] shadow-xs'
                        }`}
                      >
                        {m.body}
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSendReply} className="p-4 border-t border-[#E5E3F1] flex gap-2 bg-white">
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a secure reply..."
                    className="flex-1 px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white text-sm font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3] shadow-sm"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-[#565472] p-8">
                Select a conversation to read and reply.
              </div>
            )}
          </div>
        </div>
      )}

      <Modal open={newModal} title="Start Secure Conversation" onClose={() => setNewModal(false)} maxWidth="max-w-lg">
        <form onSubmit={handleStartConversation} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#25243A] mb-1">Recipient Team</label>
            <select
              value={newConv.targetRole}
              onChange={(e) => setNewConv({ ...newConv, targetRole: e.target.value as 'hr' | 'counsellor' })}
              className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
            >
              <option value="hr">HR People Relations</option>
              <option value="counsellor">Workplace Counsellor</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#25243A] mb-1">Subject *</label>
            <input
              required
              minLength={3}
              value={newConv.subject}
              onChange={(e) => setNewConv({ ...newConv, subject: e.target.value })}
              placeholder="Brief topic of conversation"
              className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#25243A] mb-1">Message *</label>
            <textarea
              required
              rows={4}
              value={newConv.body}
              onChange={(e) => setNewConv({ ...newConv, body: e.target.value })}
              className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
            />
          </div>
          <label className="flex items-start gap-2.5 p-3.5 bg-[#F0FDFA] border border-[#0D9488]/25 rounded-xl cursor-pointer">
            <input
              type="checkbox"
              checked={newConv.isAnonymous}
              onChange={(e) => setNewConv({ ...newConv, isAnonymous: e.target.checked })}
              className="mt-1"
            />
            <span className="text-xs text-[#25243A]">
              <strong>Send Anonymously</strong> — Mask my name and email from recipients using a protected voice alias.
            </span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNewModal(false)} className="px-4 py-2 text-sm font-medium border border-[#D3CFE6] text-[#3730A3] rounded-xl hover:bg-[#F8F7FC]">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3] shadow-sm">
              Send Message
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
