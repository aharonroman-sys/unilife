import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, PartyPopper, Users } from 'lucide-react';
import {
  disablePushNotifications,
  enablePushNotifications,
  getPushStatus,
  updatePushTopics,
  type PushStatus,
  type PushTopic,
} from '../lib/pushNotifications';

interface PushNotificationsCardProps {
  userId: string;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function PushNotificationsCard({ userId, onNotify }: PushNotificationsCardProps) {
  const [status, setStatus] = useState<PushStatus>('loading');
  const [topics, setTopics] = useState<PushTopic[]>(['quedadas', 'fiestas']);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await getPushStatus(userId);
      if (!active) return;
      setStatus(result.status);
      setTopics(result.prefs.topics);
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const handleEnable = async () => {
    setBusy(true);
    try {
      const res = await enablePushNotifications(userId, topics);
      setStatus(res.status);
      setTopics(res.prefs.topics);
      if (res.status === 'enabled') {
        onNotify(res.message, 'success');
      } else {
        onNotify(res.message, 'info');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    try {
      const res = await disablePushNotifications(userId);
      setStatus(res.status);
      setTopics(res.prefs.topics);
      onNotify('Avisos push desactivados en este dispositivo.', 'info');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTopic = async (topic: PushTopic) => {
    const hasTopic = topics.includes(topic);
    const next = hasTopic ? topics.filter((t) => t !== topic) : [...topics, topic];
    if (next.length === 0) {
      onNotify('Mantén al menos una categoría activa o desactiva los avisos.', 'info');
      return;
    }
    setTopics(next);
    await updatePushTopics(userId, next);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/12 border border-blue-500/20 text-[#2563EB] flex items-center justify-center shrink-0">
            {status === 'enabled' ? (
              <BellRing className="w-5 h-5" />
            ) : status === 'denied' ? (
              <BellOff className="w-5 h-5 text-slate-500" />
            ) : (
              <Bell className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-0.5">
            <h2 className="font-display font-bold text-base text-slate-900">
              Avisos push de quedadas y fiestas
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-xl">
              {status === 'enabled'
                ? 'Activados en este dispositivo. Te avisaremos cuando se publique una nueva quedada o fiesta.'
                : status === 'denied'
                ? 'Las notificaciones están bloqueadas en tu navegador. Puedes permitirlas desde los ajustes del sitio.'
                : status === 'unsupported'
                ? 'Este navegador o dispositivo no admite notificaciones push en segundo plano.'
                : status === 'not_configured'
                ? 'Los avisos push en segundo plano se están preparando. Mientras tanto seguirás viendo todas las novedades dentro de la app.'
                : 'Recibe un aviso inmediato en el móvil o navegador cuando salga una nueva quedada o fiesta universitaria.'}
            </p>
          </div>
        </div>

        {(status === 'default' || status === 'disabled') && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnable()}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{busy ? 'Activando...' : 'Activar avisos'}</span>
          </button>
        )}

        {status === 'enabled' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDisable()}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <BellOff className="w-3.5 h-3.5" />
            <span>{busy ? 'Desactivando...' : 'Desactivar'}</span>
          </button>
        )}
      </div>

      {(status === 'enabled' || status === 'default' || status === 'disabled') && (
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          <span className="text-[11px] font-semibold text-slate-500 mr-1">
            Recibir avisos de:
          </span>
          <button
            type="button"
            onClick={() => void handleToggleTopic('quedadas')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              topics.includes('quedadas')
                ? 'bg-[#2563EB]/10 border-[#2563EB]/30 text-[#2563EB]'
                : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Quedadas</span>
          </button>
          <button
            type="button"
            onClick={() => void handleToggleTopic('fiestas')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              topics.includes('fiestas')
                ? 'bg-pink-500/10 border-pink-500/30 text-pink-700 dark:text-pink-300'
                : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
            }`}
          >
            <PartyPopper className="w-3.5 h-3.5" />
            <span>Fiestas</span>
          </button>
        </div>
      )}
    </div>
  );
}
