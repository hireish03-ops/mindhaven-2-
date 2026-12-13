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
          <h2 className="text-xl font-bold text-[#334B67]">
            {user.role === 'employee' ? 'Secure & Anonymous Communication Portal' : 'Protected Messaging Inbox'}
          </h2>
          <p className="text-xs text-[#52606D] mt-0.5">
            {user.role === 'employee'
              ? 'Communicate directly with HR or Workplace Counsellors while preserving anonymity when selected.'
              : 'Reply to anonymous or confidential threads. Anonymous sender identities are never exposed.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {user.role !== 'employee' && (
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E2E8E5] rounded-lg">
              {(['all', 'anonymous', 'identified'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setFilterMode(m)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize ${
                    filterMode === m ? 'bg-[#334B67] text-white' : 'text-[#52606D] hover:text-[#334B67]'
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
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#334B67] text-white text-sm font-medium rounded-lg hover:bg-[#293D54] whitespace-nowrap"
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
        <div className="grid lg:grid-cols-12 gap-4 min-h-[520px]">
          {/* Thread List */}
          <div className="lg:col-span-4 bg-white border border-[#E2E8E5] rounded-xl overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-[#E2E8E5] text-xs font-semibold text-[#52606D]">
              Conversations ({filteredConvs.length})
            </div>
            <div className="divide-y divide-[#E2E8E5] overflow-y-auto flex-1">
              {filteredConvs.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left p-4 hover:bg-[#F6F8F7] transition-colors ${
                    c.id === selectedId ? 'bg-[#F6F8F7]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#334B67] truncate">{c.counterpartyLabel}</span>
                    {c.unreadCount > 0 && (
                      <span className="text-[11px] font-mono-num font-bold text-[#78A99B]">{c.unreadCount} new</span>
                    )}
                  </div>
                  <div className="text-sm font-medium text-[#343B43] mt-0.5 truncate">{c.subject}</div>
                  <div className="text-xs text-[#64748B] mt-1 flex items-center gap-1.5">
                    {c.isAnonymous && <Lock className="w-3 h-3 text-[#78A99B] shrink-0" />}
                    <span className="truncate">{c.lastMessage}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Active Thread */}
          <div className="lg:col-span-8 bg-white border border-[#E2E8E5] rounded-xl flex flex-col overflow-hidden">
            {activeConv ? (
              <>
                <div className="px-5 py-3.5 border-b border-[#E2E8E5] flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-[#334B67]">{activeConv.subject}</div>
                    <div className="text-xs text-[#52606D] mt-0.5">
                      {activeConv.counterpartyLabel}
                      {activeConv.isAnonymous ? ' · Identity Masked' : ' · Confidential Thread'}
                      {activeConv.complaintRef ? ` · Ref: ${activeConv.complaintRef}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex-1 p-5 space-y-4 overflow-y-auto bg-[#F6F8F7]/40 max-h-[400px]">
                  {messages.map((m) => (
                    <div key={m.id} className={`flex flex-col ${m.is_mine === 1 ? 'items-end' : 'items-start'}`}>
                      <div className="text-[11px] text-[#64748B] mb-1">
                        {m.sender_display} · <span className="font-mono-num">{m.created_at}</span>
                      </div>
                      <div
                        className={`max-w-[80%] px-4 py-2.5 rounded-xl text-sm leading-relaxed ${
                          m.is_mine === 1
                            ? 'bg-[#334B67] text-white'
                            : 'bg-white border border-[#E2E8E5] text-[#343B43]'
                        }`}
                      >
                        {m.body}
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSendReply} className="p-4 border-t border-[#E2E8E5] flex gap-2 bg-white">
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a secure reply..."
                    className="flex-1 px-3.5 py-2 border border-[#CBD5E1] rounded-lg text-sm focus:outline-none focus:border-[#334B67]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#334B67] text-white text-sm font-medium rounded-lg hover:bg-[#293D54]"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-[#52606D] p-8">
                Select a conversation to read and reply.
              </div>
            )}
          </div>
        </div>
      )}

      <Modal open={newModal} title="Start Secure Conversation" onClose={() => setNewModal(false)} maxWidth="max-w-lg">
        <form onSubmit={handleStartConversation} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Recipient Team</label>
            <select
              value={newConv.targetRole}
              onChange={(e) => setNewConv({ ...newConv, targetRole: e.target.value as 'hr' | 'counsellor' })}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            >
              <option value="hr">HR People Relations</option>
              <option value="counsellor">Workplace Counsellor</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Subject *</label>
            <input
              required
              minLength={3}
              value={newConv.subject}
              onChange={(e) => setNewConv({ ...newConv, subject: e.target.value })}
              placeholder="Brief topic of conversation"
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Message *</label>
            <textarea
              required
              rows={4}
              value={newConv.body}
              onChange={(e) => setNewConv({ ...newConv, body: e.target.value })}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            />
          </div>
          <label className="flex items-start gap-2.5 p-3 bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg cursor-pointer">
            <input
              type="checkbox"
              checked={newConv.isAnonymous}
              onChange={(e) => setNewConv({ ...newConv, isAnonymous: e.target.checked })}
              className="mt-1"
            />
            <span className="text-xs text-[#343B43]">
              <strong>Send Anonymously</strong> — Mask my name and email from recipients using a protected voice alias.
            </span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNewModal(false)} className="px-4 py-2 text-sm border border-[#CBD5E1] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#334B67] text-white font-medium rounded-lg">
              Send Message
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
