import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { BarChart3, CheckCircle2, Clock, Loader2, RotateCcw, Users } from 'lucide-react';
import {
  castPollVote,
  getPollTimestampMillis,
  isPollExpired,
  subscribeActivePolls,
  subscribeUserPollVote,
} from '../services/firestoreService';
import type { AppFocusMode, Poll } from '../types/unilife';

interface LivePollsFeedProps {
  user: User | null;
  focusMode: AppFocusMode;
  studyCardClass: string;
  studyAccentText: string;
  studyAccentBar: string;
  studyAccentPill: string;
  onOpenAuth: () => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info' | 'penalty') => void;
}

function formatExpirationLabel(expiresAt: unknown): string | null {
  const ms = getPollTimestampMillis(expiresAt);
  if (!ms) return null;
  const diffMs = ms - Date.now();
  if (diffMs <= 0) return 'Cerrada';
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) return `Cierra en ${totalMinutes} min`;
  const totalHours = Math.ceil(diffMs / 3600000);
  if (totalHours < 24) return `Cierra en ${totalHours} h`;
  const days = Math.ceil(totalHours / 24);
  return `Cierra en ${days} ${days === 1 ? 'día' : 'días'}`;
}

export function LivePollsFeed({
  user,
  focusMode,
  studyCardClass,
  studyAccentText,
  studyAccentBar,
  studyAccentPill,
  onOpenAuth,
  onNotify,
}: LivePollsFeedProps) {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [userVotesByPoll, setUserVotesByPoll] = useState<Record<string, string | null>>({});
  const [optimisticChoiceByPoll, setOptimisticChoiceByPoll] = useState<Record<string, string | null>>({});
  const [votingPollId, setVotingPollId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // 1. Live subscription to active polls
  useEffect(() => {
    const unsubscribe = subscribeActivePolls((list) => {
      setPolls(list);
    });
    return () => unsubscribe();
  }, []);

  // Periodic expiration check so expired polls drop off cleanly without refresh
  useEffect(() => {
    const hasExpiring = polls.some((p) => Boolean(p.expiresAt));
    if (!hasExpiring) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, [polls]);

  const activePolls = useMemo(
    () => polls.filter((p) => p.isActive && !isPollExpired(p, nowMs)),
    [polls, nowMs]
  );

  const activePollIdsKey = useMemo(
    () => activePolls.map((p) => p.id).join('|'),
    [activePolls]
  );

  // 2. Per-poll live listener for current user's vote document polls/{pollId}/votes/{uid}
  useEffect(() => {
    if (!user?.uid || activePolls.length === 0) {
      setUserVotesByPoll({});
      setOptimisticChoiceByPoll({});
      return;
    }

    const unsubscribers = activePolls.map((poll) =>
      subscribeUserPollVote(poll.id, user.uid, (vote) => {
        setUserVotesByPoll((prev) => ({
          ...prev,
          [poll.id]: vote?.optionId ?? null,
        }));
      })
    );

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, activePollIdsKey]);

  // Clear optimistic override once Firestore snapshot confirms the exact state
  useEffect(() => {
    setOptimisticChoiceByPoll((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const pollId of Object.keys(prev)) {
        const serverChoice = userVotesByPoll[pollId] ?? null;
        if (prev[pollId] === serverChoice) {
          delete next[pollId];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [userVotesByPoll]);

  if (activePolls.length === 0) {
    return null;
  }

  const isParty = focusMode === 'party';

  const clearOptimisticChoice = (pollId: string) => {
    setOptimisticChoiceByPoll((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, pollId)) return prev;
      const next = { ...prev };
      delete next[pollId];
      return next;
    });
  };

  const handleVoteAction = async (poll: Poll, targetOptionId: string | null) => {
    if (!user) {
      onNotify?.('Inicia sesión para votar en las encuestas del campus', 'info');
      onOpenAuth();
      return;
    }

    if (!poll.isActive || isPollExpired(poll, Date.now())) {
      onNotify?.('Esta encuesta ya está cerrada', 'info');
      return;
    }

    if (votingPollId === poll.id) {
      return;
    }

    const hasOptimistic = Object.prototype.hasOwnProperty.call(optimisticChoiceByPoll, poll.id);
    const currentChoice = hasOptimistic
      ? optimisticChoiceByPoll[poll.id]
      : (userVotesByPoll[poll.id] ?? null);

    // Clicking the already-selected option or passing null withdraws the vote
    const nextChoice = targetOptionId === currentChoice ? null : targetOptionId;
    if (currentChoice === null && nextChoice === null) {
      return;
    }

    // Optimistic UI update for immediate zero-flicker feedback
    setOptimisticChoiceByPoll((prev) => ({ ...prev, [poll.id]: nextChoice }));
    setVotingPollId(poll.id);

    try {
      const result = await castPollVote(poll.id, user.uid, nextChoice);
      if (result.action === 'voted') {
        onNotify?.('¡Voto registrado en tiempo real!', 'success');
      } else if (result.action === 'changed') {
        onNotify?.('Voto actualizado en tiempo real', 'success');
      } else {
        onNotify?.('Voto anulado correctamente', 'info');
      }
    } catch (err) {
      clearOptimisticChoice(poll.id);
      const code = err instanceof Error ? err.message : '';
      if (code === 'POLL_CLOSED') {
        onNotify?.('Esta encuesta acaba de cerrarse', 'info');
      } else if (code === 'VOTE_NOT_FOUND') {
        onNotify?.('Tu voto ya había sido retirado', 'info');
      } else {
        onNotify?.('No se pudo actualizar tu voto. Inténtalo de nuevo.', 'error');
      }
    } finally {
      setVotingPollId(null);
    }
  };

  return (
    <div className="space-y-3">
      {activePolls.map((poll) => {
        const isPollOpen = poll.isActive && !isPollExpired(poll, nowMs);
        const serverVote = userVotesByPoll[poll.id] ?? null;
        const hasOptimistic = Object.prototype.hasOwnProperty.call(
          optimisticChoiceByPoll,
          poll.id
        );
        const selectedOptionId = hasOptimistic ? optimisticChoiceByPoll[poll.id] : serverVote;
        const hasVoted = Boolean(selectedOptionId);

        // Compute exact optimistic deltas relative to the current server snapshot
        let totalDelta = 0;
        if (hasOptimistic && selectedOptionId !== serverVote) {
          if (serverVote === null && selectedOptionId !== null) totalDelta = 1;
          else if (serverVote !== null && selectedOptionId === null) totalDelta = -1;
        }
        const effectiveTotalVotes = Math.max(0, poll.totalVotes + totalDelta);

        const expiryText = formatExpirationLabel(poll.expiresAt);
        const isSubmittingThisPoll = votingPollId === poll.id;

        return (
          <section
            key={poll.id}
            aria-label={`Encuesta: ${poll.question}`}
            className={`theme-card rounded-2xl border p-4 sm:p-5 space-y-3.5 ${
              isParty ? 'party-card-box' : studyCardClass
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${
                      isParty
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400/50'
                        : studyAccentPill
                    }`}
                  >
                    <BarChart3 className="w-3 h-3" />
                    <span>Encuesta en vivo</span>
                  </span>

                  {expiryText && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Clock className="w-3 h-3" />
                      <span>{expiryText}</span>
                    </span>
                  )}
                </div>

                <h3
                  className={
                    isParty
                      ? 'font-party font-bold text-base sm:text-lg text-slate-900 leading-snug'
                      : 'font-display font-bold text-sm sm:text-base text-slate-900 leading-snug'
                  }
                >
                  {poll.question}
                </h3>
              </div>

              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                <Users className={`w-3.5 h-3.5 ${isParty ? 'text-pink-500' : studyAccentText}`} />
                <span>
                  {effectiveTotalVotes} {effectiveTotalVotes === 1 ? 'voto' : 'votos'}
                </span>
              </div>
            </div>

            {!hasVoted ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {poll.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!isPollOpen || isSubmittingThisPoll}
                    onClick={() => handleVoteAction(poll, opt.id)}
                    className={`group w-full text-left px-3.5 py-2.5 rounded-xl border transition-all flex items-center justify-between gap-2.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                      isParty
                        ? 'border-amber-200/80 dark:border-amber-500/30 bg-white/80 dark:bg-slate-900/50 hover:border-pink-400 hover:bg-pink-50/50 dark:hover:bg-pink-500/15'
                        : 'border-slate-200 bg-white/85 dark:bg-slate-900/50 hover:border-[#2563EB] hover:bg-blue-50/50 dark:hover:bg-blue-500/15'
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
                      {opt.text}
                    </span>
                    <span
                      className={`w-4 h-4 rounded-full border-2 shrink-0 transition-colors ${
                        isParty
                          ? 'border-pink-300 group-hover:border-pink-500'
                          : 'border-slate-300 group-hover:border-[#2563EB]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="space-y-2">
                  {poll.options.map((opt) => {
                    const isChosen = selectedOptionId === opt.id;
                    let optionDelta = 0;
                    if (hasOptimistic && selectedOptionId !== serverVote) {
                      if (opt.id === selectedOptionId) optionDelta += 1;
                      if (opt.id === serverVote) optionDelta -= 1;
                    }
                    const effectiveVotes = Math.max(0, opt.votes + optionDelta);
                    const pct =
                      effectiveTotalVotes > 0
                        ? Math.round((effectiveVotes / effectiveTotalVotes) * 100)
                        : 0;

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!isPollOpen || isSubmittingThisPoll}
                        onClick={() => handleVoteAction(poll, isChosen ? null : opt.id)}
                        title={
                          !isPollOpen
                            ? 'Encuesta cerrada'
                            : isChosen
                              ? 'Haz clic para anular tu voto'
                              : 'Haz clic para cambiar tu voto a esta opción'
                        }
                        className={`group w-full text-left relative overflow-hidden rounded-xl border px-3.5 py-2.5 transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-75 ${
                          isChosen
                            ? isParty
                              ? 'border-pink-400 dark:border-pink-500/60 bg-pink-50/40 dark:bg-pink-500/10 ring-1 ring-pink-400/30'
                              : 'border-[#2563EB] dark:border-blue-400/70 bg-blue-50/40 dark:bg-blue-500/10 ring-1 ring-[#2563EB]/25'
                            : isParty
                              ? 'border-slate-200/90 bg-slate-50/70 dark:bg-slate-900/45 hover:border-pink-300 dark:hover:border-pink-500/50'
                              : 'border-slate-200/90 bg-slate-50/70 dark:bg-slate-900/45 hover:border-blue-300 dark:hover:border-blue-400/60'
                        }`}
                      >
                        <div
                          className={`absolute inset-y-0 left-0 transition-all duration-500 ease-out ${
                            isChosen
                              ? isParty
                                ? 'bg-gradient-to-r from-amber-400/25 via-pink-500/25 to-violet-500/25'
                                : `${studyAccentBar} opacity-20 dark:opacity-30`
                              : 'bg-slate-300/35 dark:bg-slate-600/35'
                          }`}
                          style={{ width: `${pct}%` }}
                        />

                        <div className="relative z-10 flex items-center justify-between gap-3 text-xs sm:text-sm">
                          <div className="flex items-center gap-2 min-w-0">
                            {isChosen && (
                              <CheckCircle2
                                className={`w-4 h-4 shrink-0 ${
                                  isParty ? 'text-pink-500' : studyAccentText
                                }`}
                              />
                            )}
                            <span
                              className={`truncate ${
                                isChosen
                                  ? 'font-bold text-slate-900'
                                  : 'font-medium text-slate-700 group-hover:text-slate-900'
                              }`}
                            >
                              {opt.text}
                            </span>
                            {isChosen && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                  isParty
                                    ? 'bg-pink-500/15 text-pink-600 dark:text-pink-300'
                                    : 'bg-blue-500/15 text-[#2563EB] dark:text-blue-300'
                                }`}
                              >
                                Tu voto
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0 tabular-nums">
                            {isSubmittingThisPoll && isChosen && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
                            )}
                            <span className="text-[11px] text-slate-500 font-medium">
                              {effectiveVotes} {effectiveVotes === 1 ? 'voto' : 'votos'}
                            </span>
                            <span
                              className={`font-bold text-xs sm:text-sm min-w-[2.5rem] text-right ${
                                isChosen ? 'text-slate-900' : 'text-slate-700'
                              }`}
                            >
                              {pct}%
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {isPollOpen && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                    <span>Pulsa otra opción para cambiar tu voto</span>
                    <button
                      type="button"
                      disabled={isSubmittingThisPoll}
                      onClick={() => handleVoteAction(poll, null)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-500/50 hover:bg-rose-50/70 dark:hover:bg-rose-500/10 font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isSubmittingThisPoll ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3 h-3" />
                      )}
                      <span>Anular voto</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
