import { TaskSurface } from '../../shared/ui/dialog-shell';
import { useTaskActive } from '../../shared/model/workspace-tabs';
import { useI18n } from '../../shared/i18n';
import React, { useEffect, useRef, useState } from 'react';
import type { Session, RelationIndex, WorkspaceRelation, SourceLocation } from '@metis/contracts';
import '../../shared/styles/dialog.css';
import { RelatedView } from './related';
import { OperationStatus, type OperationPhase } from '../../shared/ui/operation-status';
export function Relations({ session, initialPath, initialMode = 'list', close, open, embedded = false }: { session: Session; initialPath?: string; initialMode?: 'list' | 'graph'; close(): void; open(source: SourceLocation, revision?: string): void; embedded?: boolean }) {
  const { t } = useI18n();
  const visible = useTaskActive(), visibleRef = useRef(visible); visibleRef.current = visible;
  const active = useRef(true), pending = useRef(false), token = useRef(0), paused = useRef(false);
  const [index, setIndex] = useState<RelationIndex>(), [selected, setSelected] = useState(initialPath ?? ''), [busy, setBusy] = useState(false), [status, setStatus] = useState(t('관계 조사 준비 중'));
  const [phase, setPhase] = useState<OperationPhase>('idle');
  const scope = () => ({ requestId: crypto.randomUUID(), workspaceId: session.workspaceId, workspaceEpoch: session.workspaceEpoch });
  useEffect(() => { if (initialPath) setSelected(initialPath); }, [initialPath]);
  async function rebuild() {
    if (pending.current) return;
    pending.current = true; const generation = ++token.current;
    setPhase('running'); setBusy(true); setStatus(t('저장본 관계 갱신 중 · 기존 결과는 이전 조사 기준입니다.'));
    try {
      const response = await window.metis.workspaceRelations(scope());
      if (!active.current || generation !== token.current) return;
      if (response.ok) { setPhase(response.value.partial ? 'partial' : 'complete'); setIndex(response.value); setSelected(value => value || response.value.documents[0] || ''); setStatus(response.value.partial ? t('일부 범위의 관계입니다. 경고를 확인하세요.') : t('관계 조사를 완료했습니다.')); }
      else { setPhase(response.error.code === 'CANCELLED' ? 'cancelled' : 'failed'); setStatus(response.error.message); }
    } catch { if (active.current && generation === token.current) { setPhase('failed'); setStatus(t('관계 조사 응답을 받지 못했습니다. 다시 조사해 주세요.')); } }
    finally { if (active.current && generation === token.current) { pending.current = false; setBusy(false); } }
  }
  function cancel() {
    paused.current = true; token.current++; pending.current = false; setPhase('cancelled'); setBusy(false); setStatus(t('관계 조사를 취소했습니다. 기존 결과는 이전 조사 기준입니다. 다시 조사하면 자동 갱신을 재개합니다.'));
    void window.metis.cancelRelations(scope()).catch(() => {});
  }
  useEffect(() => {
    active.current = true; void rebuild();
    const timer = setInterval(() => { if (visibleRef.current && !paused.current) void rebuild(); }, 5000);
    return () => { active.current = false; token.current++; clearInterval(timer); void window.metis.cancelRelations(scope()).catch(() => {}); };
  }, []);
  const edges = index?.edges ?? [];
  const backlinks = edges.filter(edge => edge.kind === 'xref' && edge.targetPath === selected && edge.relativePath !== selected);
  const outgoing = edges.filter(edge => edge.relativePath === selected);
  const parents = [...new Set(edges.filter(edge => edge.kind === 'include' && edge.targetPath === selected).map(edge => edge.documentPath))].filter(value => value !== selected);
  const choices = [...new Set([selected, ...(index?.documents ?? []), ...edges.flatMap(edge => edge.targetPath ? [edge.targetPath] : [])])].filter(Boolean).sort();
  function rows(items: WorkspaceRelation[]) { return items.length ? items.map((edge, i) => <article key={i}>
    <p>{edge.kind === 'xref' ? t('참조') : t('포함')} · {edge.target} · {{ resolved: t('연결됨'), missing: t('대상 없음'), blocked: t('차단됨'), unchecked: t('미확인') }[edge.state]}</p>
    <button onClick={() => { open({ relativePath: edge.relativePath, line: edge.revision ? edge.line : 1 }, edge.revision); }}>{t('출처: {path}:{line}', { path: edge.relativePath, line: edge.line })}</button>
    <small> · {t('해석 문서: {path}', { path: edge.documentPath })}</small>{edge.message && <p>{edge.message}</p>}
  </article>) : <p>{t('확인된 관계가 없습니다.')}{index?.partial ? ` ${t('전체 범위를 확인한 결과는 아닙니다.')}` : ''}</p>; }
  const content = <>
    <p>{t('저장본 기준 · 미저장 편집 제외 · 이 탭을 보는 동안 5초 간격으로 재조사합니다.')}</p>
    <div className="tools"><button disabled={busy} onClick={() => { paused.current = false; void rebuild(); }}>{t('관계 다시 조사')}</button>{busy && <button onClick={cancel}>{t('관계 조사 취소')}</button>}</div>
    <OperationStatus task={t('관계 조사')} phase={phase} message={status} next={phase === 'failed' || phase === 'cancelled' ? t('기존 결과는 이전 조사 기준입니다. 관계 다시 조사로 갱신하세요.') : phase === 'partial' ? t('조사 범위와 경고를 확인하세요.') : undefined} />
    <label>{t('대상 문서')}<select aria-label={t('대상 문서')} value={selected} onChange={event => setSelected(event.target.value)}>{choices.map(value => <option key={value}>{value}</option>)}</select></label>
    <RelatedView key={selected} index={index} selected={selected} initialMode={initialMode} open={(source, revision) => { open(source, revision); }} />
    {index && <><p>{t('{scanned}개 문서 해석 · {relations}개 관계 · {time} 기준', { scanned: index.scanned, relations: edges.length, time: new Date(index.completedAt).toLocaleTimeString() })}</p>
      {index.warnings.length > 0 && <details><summary>{t('조사 범위와 경고')}</summary>{index.warnings.map((warning, i) => <p key={i}>{warning}</p>)}</details>}
      <section aria-label={t('백링크')}><h3>{t('백링크')}</h3>{rows(backlinks)}</section>
      <section aria-label={t('참조와 포함')}><h3>{t('이 파일에서 선언한 참조·포함')}</h3>{rows(outgoing)}</section>
      <section aria-label={t('포함 변경 영향')}><h3>{t('포함 변경 영향 · 상위 문서')}</h3>{parents.length ? parents.map(value => <p key={value}>{value}</p>) : <p>{t('확인된 상위 문서가 없습니다.')}</p>}<p>{t('중첩 포함의 상위 문서도 표시합니다. 속성·조건과 조사 한도에 따라 누락될 수 있습니다.')}</p></section>
      <section aria-label={t('참조 검사')}><h3>{t('작업 공간 참조 검사')}</h3>{rows(edges.filter(edge => edge.state !== 'resolved'))}</section>
    </>}
  </>;
  return <TaskSurface title={t('그래프·관계')} className="graph-workspace" close={close}>{content}</TaskSurface>;
}
