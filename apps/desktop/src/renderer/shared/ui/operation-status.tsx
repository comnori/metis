import React from 'react';
import { useI18n } from '../i18n';
import './operation-status.css';
export type OperationPhase = 'idle' | 'running' | 'complete' | 'partial' | 'failed' | 'cancelled';
const labels: Record<OperationPhase, string> = { idle: '대기', running: '진행 중', complete: '완료', partial: '일부 완료', failed: '실패', cancelled: '취소됨' };
export function OperationStatus({ task, phase, message, next, progressLabel }: { task: string; phase: OperationPhase; message: string; next?: string; progressLabel?: string }) {
  const { t } = useI18n();
  return <div className="operation-status" data-phase={phase}>
    <p role={phase === 'failed' ? 'alert' : 'status'}>{phase === 'running' && <progress aria-label={progressLabel ?? t('{task} 진행', { task })} />}<strong>{task} · {t(labels[phase])}</strong> — {message}</p>
    {next && <p>{t('다음 행동: {next}', { next })}</p>}
  </div>;
}
export function ChangeScope({ target, basis, effect, recovery }: { target: string; basis: string; effect: string; recovery: string }) {
  const { t } = useI18n();
  return <section className="change-scope" aria-label={t('변경 범위와 복구')}><h3>{t('변경 범위와 복구')}</h3><dl>
    <dt>{t('대상')}</dt><dd>{target}</dd><dt>{t('비교 기준')}</dt><dd>{basis}</dd><dt>{t('반영 결과')}</dt><dd>{effect}</dd><dt>{t('복구')}</dt><dd>{recovery}</dd>
  </dl></section>;
}
