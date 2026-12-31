import React, { useEffect, useRef, useState } from 'react';
import { Lock, Send, Trash2 } from 'lucide-react';
import {
  checkClientActionRateLimit,
  formatChatTime,
  getHermandadRoleMeta,
  isSafeImageSrc,
} from '../lib/hermandadUtils';
import {
  deleteHermandadChatMessage,
  sendHermandadChatMessage,
  subscribeHermandadChat,
} from '../services/hermandadesService';
import type { HermandadChatMessage, HermandadRole } from '../types/unilife';
import { FacultyBadge } from './FacultyBadge';

interface HermandadChatPanelProps {
  hermandadId: string;
  hermandadName: string;
  currentUid: string;
  currentName: string;
  currentRole: HermandadRole;
  currentPhoto?: string;
  currentFaculty?: string;
  isPresident: boolean;
  onAccessLost?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const PAGE_STEP = 40;

export default function HermandadChatPanel({
  hermandadId,
  hermandadName,
  currentUid,
  currentName,
  currentRole,
  currentPhoto,
  currentFaculty,
  isPresident,
  onAccessLost,
  onNotify,
}: HermandadChatPanelProps) {
  const [messages, setMessages] = useState<HermandadChatMessage[]>([]);
  const [pageSize, setPageSize] = useState(PAGE_STEP);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const listEndRef = useRef<HTMLDivElement>(null);
  const initialScrollDoneRef = useRef(false);

  useEffect(() => {
    setLoading(true);
    setAccessDenied(false);
    const unsub = subscribeHermandadChat(
      hermandadId,
      pageSize,
      (items, more) => {
        setMessages(items);
        setHasMore(more);
        setLoading(false);
        if (!initialScrollDoneRef.current) {
          initialScrollDoneRef.current = true;
          window.setTimeout(() => {
            listEndRef.current?.scrollIntoView({ behavior: 'auto' });
          }, 50);
        }
      },
      (err) => {
        setLoading(false);
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code.includes('permission-denied')) {
          setAccessDenied(true);
          onAccessLost?.();
        }
      }
    );
    return () => unsub();
  }, [hermandadId, pageSize, onAccessLost]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;

    const rl = checkClientActionRateLimit(`herm-chat:${hermandadId}`, 10, 30_000);
    if (!rl.allowed) {
      onNotify(`Espera ${rl.waitSeconds} s antes de enviar más mensajes.`, 'info');
      return;
    }

    setSending(true);
    try {
      await sendHermandadChatMessage({
        hermandadId,
        userId: currentUid,
        authorName: currentName,
        authorRole: currentRole,
        authorPhoto: currentPhoto,
        authorFaculty: currentFaculty,
        text: clean,
      });
      setText('');
      window.setTimeout(() => {
        listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } catch {
      onNotify('No se pudo enviar el mensaje. Comprueba tu pertenencia a la hermandad.', 'error');
    } finally {
      setSending(false);
    }
  };

  if (accessDenied) {
    return (
      <div className="rounded-[12px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] p-6 text-center space-y-2">
        <Lock className="w-6 h-6 text-[var(--color-error)] mx-auto" aria-hidden="true" />
        <p className="text-sm font-bold text-[var(--color-error)]">
          Acceso al chat privado revocado
        </p>
        <p className="text-xs text-[var(--text-secondary)]">
          Solo los miembros activos de esta hermandad pueden leer o escribir aquí.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Lock className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
              Chat privado · {hermandadName}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Solo visible para miembros activos de tu hermandad.
            </p>
          </div>
        </div>
      </div>

      {/* Messages Viewport */}
      <div className="h-[340px] sm:h-[400px] overflow-y-auto p-3.5 sm:p-4 space-y-3 bg-[var(--bg-page)]">
        {hasMore && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setPageSize((prev) => prev + PAGE_STEP)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-[999px] border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)] text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
            >
              Cargar mensajes anteriores
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-3 py-4">
            <div className="h-14 rounded-[12px] ds-skeleton" />
            <div className="h-14 rounded-[12px] ds-skeleton w-4/5 ml-auto" />
            <div className="h-14 rounded-[12px] ds-skeleton w-3/4" />
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <p className="font-display text-base font-extrabold text-[var(--text-primary)]">
              Estrena el chat de {hermandadName}
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-xs">
              Organizad quedadas, planes de fin de semana o apuntes entre miembros.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.userId === currentUid;
            const roleMeta = getHermandadRoleMeta(msg.authorRole);
            const canDelete = isMine || isPresident;
            const safePhoto = msg.authorPhoto && isSafeImageSrc(msg.authorPhoto) ? msg.authorPhoto : '';

            return (
              <div
                key={msg.id}
                className={`flex items-end gap-2.5 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}
              >
                {safePhoto ? (
                  <img
                    src={safePhoto}
                    alt=""
                    loading="lazy"
                    className="w-8 h-8 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] text-xs font-extrabold flex items-center justify-center shrink-0"
                  >
                    {(msg.authorName || 'E').charAt(0).toUpperCase()}
                  </span>
                )}

                <div
                  className={`max-w-[82%] sm:max-w-[74%] rounded-[12px] px-3.5 py-2.5 border space-y-1 ${
                    isMine
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                      : 'bg-[var(--bg-card)] border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-bold text-[var(--text-primary)]">{msg.authorName}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${roleMeta.badgeClass}`}
                    >
                      {roleMeta.shortLabel}
                    </span>
                    {msg.authorFaculty && <FacultyBadge faculty={msg.authorFaculty} compact />}
                    <span className="text-[var(--text-secondary)] tabular-nums ml-auto">
                      {formatChatTime(msg.createdAt)}
                    </span>
                    {canDelete && (
                      <button
                        type="button"
                        aria-label="Eliminar mensaje"
                        onClick={async () => {
                          try {
                            await deleteHermandadChatMessage(hermandadId, msg.id);
                          } catch {
                            onNotify('No se pudo eliminar el mensaje.', 'error');
                          }
                        }}
                        className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--color-error)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap break-words leading-relaxed">
                    {msg.text}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="p-2.5 sm:p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-card)] flex items-center gap-2"
      >
        <input
          type="text"
          maxLength={600}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escribe un mensaje a tu hermandad..."
          aria-label="Mensaje para el chat privado de la hermandad"
          className="flex-1 min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          aria-label="Enviar mensaje"
          className="min-h-[44px] min-w-[44px] px-4 rounded-[12px] ds-btn-primary text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Enviar</span>
        </button>
      </form>
    </div>
  );
}
