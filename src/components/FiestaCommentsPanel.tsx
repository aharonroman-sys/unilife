import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { MessageSquare, Send, Trash2 } from 'lucide-react';
import {
  DEFAULT_AVATAR_CONFIG,
  getGestureCatalogItem,
  normalizeAvatarConfig,
} from '../data/avatarCatalog';
import {
  createFiestaComment,
  deleteFiestaComment,
  subscribeFiestaComments,
} from '../services/firestoreService';
import type {
  AvatarConfig,
  AvatarGestureId,
  AvatarUsuario,
  FiestaComment,
  UserProfile,
} from '../types/unilife';
import { useOptionalAvatar } from '../context/AvatarContext';
import { Avatar3DViewerModal } from './avatar3d/Avatar3DViewerModal';
import { AvatarPortraitSvg } from './avatar3d/AvatarPortraitSvg';

interface FiestaCommentsPanelProps {
  fiestaId: string;
  fiestaTitle: string;
  user: User | null;
  userProfile: UserProfile | null;
  userAvatarConfig?: AvatarConfig;
  avatarsByUid?: Record<string, AvatarUsuario>;
  isModerator?: boolean;
  isPartyStyle?: boolean;
  onOpenAuth: () => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function FiestaCommentsPanel({
  fiestaId,
  fiestaTitle,
  user,
  userProfile,
  userAvatarConfig,
  avatarsByUid = {},
  isModerator = false,
  isPartyStyle = false,
  onOpenAuth,
  onNotify,
}: FiestaCommentsPanelProps) {
  const avatarCtx = useOptionalAvatar();
  const effectiveAvatarsMap = avatarCtx?.avatarsByUid || avatarsByUid;
  const effectiveSelfAvatar = avatarCtx?.avatarConfig || userAvatarConfig;
  const [expanded, setExpanded] = useState(false);
  const [comments, setComments] = useState<FiestaComment[]>([]);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [inspectedAvatar, setInspectedAvatar] = useState<{
    studentName: string;
    faculty?: string;
    reputationPoints?: number;
    avatarConfig: AvatarConfig;
    gestureId: AvatarGestureId;
  } | null>(null);

  useEffect(() => {
    if (!fiestaId) return;
    const unsub = subscribeFiestaComments(fiestaId, setComments);
    return () => unsub();
  }, [fiestaId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const clean = text.trim();
    if (clean.length < 2) {
      onNotify?.('Escribe un comentario más largo antes de enviarlo', 'info');
      return;
    }
    setSubmitting(true);
    try {
      const effectiveAvatar = normalizeAvatarConfig(
        effectiveAvatarsMap[user.uid]?.avatarConfig ||
          effectiveSelfAvatar ||
          userProfile?.avatarConfig ||
          DEFAULT_AVATAR_CONFIG
      );
      await createFiestaComment(fiestaId, {
        userId: user.uid,
        authorName: userProfile?.name || user.displayName || 'Estudiante UCA',
        authorFaculty: userProfile?.faculty,
        avatarConfig: effectiveAvatar,
        equippedGestureId: effectiveAvatar.gestoEquipadoId,
        text: clean,
      });
      setText('');
      onNotify?.('Comentario publicado con tu Avatar 3D', 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'No se pudo publicar el comentario',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const myPreviewAvatar = normalizeAvatarConfig(
    (user && effectiveAvatarsMap[user.uid]?.avatarConfig) ||
      effectiveSelfAvatar ||
      userProfile?.avatarConfig ||
      DEFAULT_AVATAR_CONFIG
  );

  return (
    <div
      className={`pt-2.5 border-t ${
        isPartyStyle ? 'border-amber-200/70 dark:border-slate-700/80' : 'border-slate-200/80'
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-pink-500 shrink-0" />
          <span>Comentarios y ambiente 3D</span>
        </span>
        <span className="tabular-nums font-bold text-[11px] px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
          {comments.length}
        </span>
      </button>

      {expanded && (
        <div className="mt-3 space-y-3 animate-fade-in">
          {user ? (
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl overflow-hidden border border-slate-200 shrink-0 bg-slate-900">
                <AvatarPortraitSvg
                  config={myPreviewAvatar}
                  gestureId={myPreviewAvatar.gestoEquipadoId}
                  showGestureBadge={false}
                />
              </div>
              <input
                type="text"
                maxLength={320}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Comenta el ambiente de ${fiestaTitle}...`}
                className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-pink-500"
              />
              <button
                type="submit"
                disabled={submitting || text.trim().length < 2}
                aria-label="Enviar comentario"
                className="min-h-[38px] min-w-[38px] px-3 rounded-xl bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="w-full py-2 px-3 rounded-xl border border-dashed border-slate-300 text-xs font-semibold text-[#2563EB] hover:bg-blue-50/50 cursor-pointer"
            >
              Inicia sesión para comentar con tu Avatar 3D
            </button>
          )}

          {comments.length === 0 ? (
            <p className="text-[11px] text-slate-500 text-center py-2">
              Nadie ha comentado aún. ¡Rompe el hielo con tu Avatar 3D!
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {comments.map((comment) => {
                const liveAuthor = effectiveAvatarsMap[comment.userId];
                const resolvedConfig = normalizeAvatarConfig(
                  liveAuthor?.avatarConfig || comment.avatarConfig || DEFAULT_AVATAR_CONFIG
                );
                const resolvedGesture =
                  liveAuthor?.avatarConfig?.gestoEquipadoId ||
                  comment.equippedGestureId ||
                  resolvedConfig.gestoEquipadoId;
                const gestureMeta = getGestureCatalogItem(resolvedGesture);
                const canDelete = Boolean(user && (user.uid === comment.userId || isModerator));

                return (
                  <div
                    key={comment.id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/85 dark:bg-slate-900/60 p-2.5 flex items-start gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setInspectedAvatar({
                          studentName: comment.authorName,
                          faculty: comment.authorFaculty,
                          reputationPoints: liveAuthor?.puntosUnilife,
                          avatarConfig: resolvedConfig,
                          gestureId: resolvedGesture,
                        })
                      }
                      title={`Ver Avatar 3D animado de ${comment.authorName}`}
                      className="w-11 h-11 rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 shrink-0 bg-slate-950 hover:ring-2 hover:ring-pink-500 transition-all cursor-pointer"
                    >
                      <AvatarPortraitSvg
                        config={resolvedConfig}
                        reputationPoints={liveAuthor?.puntosUnilife}
                        gestureId={resolvedGesture}
                        showGestureBadge
                      />
                    </button>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {comment.authorName}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-900 text-white shrink-0">
                            {gestureMeta.emoji} {gestureMeta.nombre}
                          </span>
                        </div>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteFiestaComment(fiestaId, comment.id);
                                onNotify?.('Comentario eliminado', 'info');
                              } catch {
                                onNotify?.('No se pudo eliminar el comentario', 'error');
                              }
                            }}
                            aria-label="Eliminar comentario"
                            className="p-1 text-rose-500 hover:text-rose-600 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-slate-700 leading-snug break-words">
                        {comment.text}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {inspectedAvatar && (
        <Avatar3DViewerModal
          isOpen={Boolean(inspectedAvatar)}
          onClose={() => setInspectedAvatar(null)}
          studentName={inspectedAvatar.studentName}
          faculty={inspectedAvatar.faculty}
          reputationPoints={inspectedAvatar.reputationPoints}
          avatarConfig={inspectedAvatar.avatarConfig}
          gestureId={inspectedAvatar.gestureId}
        />
      )}
    </div>
  );
}
