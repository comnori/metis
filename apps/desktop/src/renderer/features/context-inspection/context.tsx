import { useI18n } from '../../shared/i18n';
import { TaskSurface } from '../../shared/ui/dialog-shell';
import { useReviewApi, useBundleCurrent, useReviewJob } from '../../shared/model/workspace-tabs';
import { EvidenceSearch } from './evidence';
import { AiSearch } from './ai';
import { ValidationResults } from './validation';
import React, { useEffect, useRef, useState } from 'react';
import type { Session, Entry, ContextBundle, SourceLocation } from '@metis/contracts';
import '../../shared/styles/dialog.css';
import '../../shared/styles/inspector.css';
export function ContextPanel({ session, initialPath, close, open, validationOnly = false, evidenceOnly = false }: { session: Session; initialPath?: string; validationOnly?: boolean; evidenceOnly?: boolean; close(): void; open(source: SourceLocation, revision?: string): void }) {
  const { t } = useI18n();
  const api = useReviewApi(), job = useReviewJob();
  const title = evidenceOnly ? t('문서 근거 탐색') : validationOnly ? t('문서 집합 검증') : t('문서 맥락 검토');
  const serial = useRef(0), listing = useRef(0), alive = useRef(true);
  const [paths, setPaths] = useState<string[]>(initialPath ? [initialPath] : []), [roots, setRoots] = useState<string[]>(initialPath ? [initialPath] : []);
  const [folder, setFolder] = useState(''), [entries, setEntries] = useState<Entry[]>([]), [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false), [bundle, setBundle] = useState<ContextBundle>(), [message, setMessage] = useState(t('사용할 파일과 해석 기준 문서를 선택하세요.'));
  const scope = () => ({ requestId: crypto.randomUUID(), workspaceId: session.workspaceId, workspaceEpoch: session.workspaceEpoch });
  async function browse(relativePath: string) {
    const token = ++listing.current; setLoading(true);
    try { const result = await api.listDirectory({ ...scope(), relativePath }); if (!alive.current || token !== listing.current) return;
      if (result.ok) { setFolder(relativePath); setEntries(result.value.filter(entry => !entry.name.startsWith('.'))); } else setMessage(result.error.message);
    } catch { if (alive.current && token === listing.current) setMessage(t('파일 목록을 읽지 못했습니다.')); }
    finally { if (alive.current && token === listing.current) setLoading(false); }
  }
  useEffect(() => {
    alive.current = true; void browse('');
    return () => { alive.current = false; serial.current++; listing.current++; void api.cancelContext(scope()).catch(() => {});  };
  }, []);
  function select(path: string, checked: boolean) {
    setBundle(undefined);
    if (checked) { setPaths(value => [...value, path]); if (!roots.length) setRoots([path]); }
    else { setPaths(value => value.filter(item => item !== path)); setRoots(value => value.filter(item => item !== path)); }
  }
  async function build() {
    const token = ++serial.current; setBusy(true); setBundle(undefined); setMessage(validationOnly ? t('선택한 저장본을 검증하고 있습니다.') : t('선택한 저장본에서 맥락을 구성하고 있습니다.'));
    try { const result = await api.buildContext({ ...scope(), paths, roots }); if (!alive.current || token !== serial.current) return;
      if (result.ok) { setBundle(result.value); setMessage(validationOnly ? t('문서 검증을 완료했습니다. 외부 전송 없음.') : t('맥락 구성을 완료했습니다. 외부 전송 없음.')); } else setMessage(result.error.message);
    } catch { if (alive.current && token === serial.current) setMessage(t('맥락 응답을 받지 못했습니다. 다시 구성해 주세요.')); }
    finally { if (alive.current && token === serial.current) setBusy(false); }
  }
  async function cancel() { const token = ++serial.current; setMessage(t('맥락 구성 취소 중…')); try { const result = await api.cancelContext(scope()); if (!alive.current || token !== serial.current) return; setMessage(result.ok ? t('맥락 구성을 취소했습니다.') : result.error.message); } catch { if (alive.current) setMessage(t('취소 결과를 확인하지 못했습니다.')); } finally { if (alive.current && token === serial.current) setBusy(false); } }
  const source = (where: SourceLocation) => <button onClick={() => { const revision = bundle?.sources.find(item => item.relativePath === where.relativePath)?.revision; open(where, revision); }}>{t('출처: {path}:{line}', { path: where.relativePath, line: where.line })}</button>;
  const bundleCurrent = useBundleCurrent(bundle?.createdAt);
  return <TaskSurface title={title} className="context-dialog" close={close} actions={<><button disabled={busy || !!job || !roots.length || !paths.length} className="primary" onClick={build}>{validationOnly ? t('문서 검증') : t('맥락 구성')}</button>{busy && <button onClick={cancel}>{t('구성 취소')}</button>}</>}><p>{evidenceOnly ? t('맥락 구성·단어 검색은 로컬 처리 · AI 조회는 별도 전송 승인 필요') : t('로컬 전용 · 외부 전송 없음')} · {t('저장본 기준 · 미저장 편집 제외')}</p>
    <p>{t('파일을 최대 16개 선택하고, 조합의 기준이 되는 상위 문서를 최대 4개 지정하세요. 포함 파일도 직접 선택해야 합니다. 참조 대상은 자동으로 읽지 않습니다.')}</p>
    <fieldset disabled={busy || !!job}><legend>{t('사용 문서 범위')}</legend>
      <p>{t('폴더: /{folder}', { folder })}</p><div className="tools">{folder && <button disabled={loading} onClick={() => browse(folder.split('/').slice(0, -1).join('/'))}>{t('상위 폴더')}</button>}<button disabled={loading} onClick={() => browse(folder)}>{t('목록 새로 고침')}</button></div>
      <div className="context-files">{entries.map(entry => entry.kind === 'directory' ? <button key={entry.relativePath} disabled={loading} onClick={() => browse(entry.relativePath)}>{t('폴더: {name}', { name: entry.name })}</button> : <label key={entry.relativePath}><input type="checkbox" checked={paths.includes(entry.relativePath)} disabled={!paths.includes(entry.relativePath) && paths.length >= 16} onChange={event => select(entry.relativePath, event.target.checked)} />{entry.relativePath}</label>)}</div>
      <h3>{t('선택 파일 · 해석 기준')}</h3>{paths.length === 0 && <p>{t('선택한 파일이 없습니다.')}</p>}
      {paths.map(path => <div key={path} className="context-selection"><label><input type="checkbox" aria-label={t('해석 기준: {path}', { path })} checked={roots.includes(path)} disabled={!roots.includes(path) && roots.length >= 4} onChange={event => { setBundle(undefined); setRoots(value => event.target.checked ? [...value, path] : value.filter(item => item !== path)); }} />{path}</label><button aria-label={t('범위에서 제외: {path}', { path })} onClick={() => select(path, false)}>{t('제외')}</button></div>)}
    </fieldset>

    <p role="status">{busy && <progress aria-label={t('맥락 구성 진행')} />}{message}</p>
    {bundle && evidenceOnly && !bundleCurrent && <p className="notice" role="status">{t('다른 탭에서 맥락을 구성하여 AI 근거가 만료되었습니다. 이 탭에서 맥락을 다시 구성하세요. 기존 조회 결과는 유지됩니다.')}</p>}
    {bundle && <section aria-label={t('검토 결과')}><p>{t('생성: {date} · 자동 갱신 없음. 최신 원본은 다시 구성해 확인하세요.', { date: new Date(bundle.createdAt).toLocaleString() })}</p>
      <ul>{bundle.warnings.map(warning => <li key={warning}>{evidenceOnly ? `${t('맥락 구성 단계')}: ` : ''}{warning}</li>)}</ul>
      {evidenceOnly && <EvidenceSearch key={bundle.createdAt} bundle={bundle} source={source} />}
      {evidenceOnly && <AiSearch key={`ai-${bundle.createdAt}`} bundle={bundle} session={session} source={source} />}
      {validationOnly && <ValidationResults report={bundle.validation} documents={bundle.documents.map(doc => doc.documentPath)} source={source} />}<h3>{t('사용한 저장본')}</h3>{bundle.sources.map(item => <details key={item.relativePath}><summary>{item.relativePath} · {item.byteLength} bytes</summary><p>{t('리비전: {revision}', { revision: item.revision })}</p>{source({ relativePath: item.relativePath, line: 1 })}<pre>{item.text}</pre></details>)}
      {!validationOnly && !evidenceOnly && bundle.documents.map(doc => <section key={doc.documentPath} aria-label={t('해석 맥락: {path}', { path: doc.documentPath })}><h3>{t('해석 기준: {path}', { path: doc.documentPath })}</h3>
        <h4>{t('절과 출처')}</h4>{doc.model.outline.map((item, i) => <p key={i}>{item.title} · {source(item)}</p>)}
        <details><summary>{t('블록 원문 · {count}개', { count: doc.blocks.length })}</summary>{doc.blocks.map((item, i) => <article key={i}><p>{item.kind} · {item.title} · {source(item)}</p><pre>{item.text || t('(본문은 선택 원문에서 확인)')}</pre></article>)}</details>
        <details><summary>{t('속성·조건·참조·진단')}</summary>
          {doc.model.attributes.map((item, i) => <p key={`a${i}`}>{t('속성 {name}: {value}', { name: item.name, value: item.value })} · {t(item.applied ? '적용' : '미적용')} · {source(item)}</p>)}
          {doc.model.attributeUses.map((item, i) => <p key={`u${i}`}>{t('사용 {name}: {value}', { name: item.name, value: item.value ?? t('미정의') })} · {source(item)}</p>)}
          {doc.model.conditions.map((item, i) => <p key={`c${i}`}>{t('조건 {expression}: {state}', { expression: item.expression, state: t(({ active: '활성', inactive: '비활성', unknown: '미확인' } as Record<string, string>)[item.state]) })} · {item.reason} · {source(item)}</p>)}
          {doc.model.relations.map((item, i) => <p key={`r${i}`}>{t(item.kind === 'include' ? '포함' : '참조')} {item.target}: {t(({ resolved: '연결됨', missing: '대상 없음', blocked: '차단됨', unchecked: '미확인' } as Record<string, string>)[item.state])} · {item.message} · {source(item)}</p>)}
          {doc.model.diagnostics.map((item, i) => <p key={`d${i}`}>{t('진단')}: {item.message} · {source(item)}</p>)}
        </details></section>)}
    </section>}
  </TaskSurface>;
}
