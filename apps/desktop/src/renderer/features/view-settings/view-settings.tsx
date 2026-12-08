import React, { useEffect, useRef, useState } from 'react';
import type { PreviewStylesheet } from '@metis/contracts';
import { supportedLocales, useI18n, type LocalePreference } from '../../shared/i18n';
import { DialogShell } from '../../shared/ui/dialog-shell';
import { defaultLayout, type WorkspaceLayoutV3 } from '../../shared/model/layout';
import { defaultAppearance, documentFontPresets, uiFontPresets, validFontFamily, type WorkspaceAppearanceV1 } from '../../shared/model/appearance';
import './view-settings.css';

export type SettingsCategory = 'layout' | 'editor' | 'preview' | 'extensions' | 'external';
export interface SettingsTarget { category: SettingsCategory; settingId?: string }
export const settingsCategories: { id: SettingsCategory; label: string; description: string }[] = [
  { id: 'layout', label: '화면과 배치', description: '파일 검색 즐겨찾기 좌측 우측 사이드바 목차 관계 진단 패널 표시 너비' },
  { id: 'editor', label: '글꼴과 편집기', description: '폰트 UI AsciiDoc 문서 글꼴 크기 font-family' },
  { id: 'preview', label: '미리보기', description: '갱신 대기 시간 지연 자동 위치 맞춤 커서 스크롤 테마 기본 다크 세피아 CSS 스타일 PDF' },
  { id: 'extensions', label: '확장', description: '플러그인 설치 활성 비활성 제거 Mermaid D2 YouTube GitHub' },
  { id: 'external', label: '외부 도구', description: '외부 편집기 실행 파일 연결 관리 AI 서버' }
];
const settingsItems: { id: string; category: SettingsCategory; label: string; keywords: string }[] = [
  { id: 'language', category: 'layout', label: '화면 언어', keywords: '언어 한국어 중국어 language locale' },
  { id: 'left-panel', category: 'layout', label: '좌측 사이드바', keywords: '파일 검색 즐겨찾기 패널 표시 너비' },
  { id: 'right-panel', category: 'layout', label: '우측 사이드바', keywords: '목차 관계 진단 패널 표시 너비' },
  { id: 'fonts', category: 'editor', label: '글꼴과 크기', keywords: 'UI AsciiDoc 문서 폰트 크기 font-family' },
  { id: 'preview-theme', category: 'preview', label: '미리보기 테마', keywords: 'CSS 스타일 기본 다크 세피아' },
  { id: 'preview-delay', category: 'preview', label: '미리보기 갱신 대기 시간', keywords: '렌더링 입력 지연 간격 debounce' },
  { id: 'preview-align', category: 'preview', label: '미리보기 위치 자동 맞춤', keywords: '커서 편집 위치 동기화 스크롤 이동' },
  { id: 'extensions', category: 'extensions', label: '확장 관리', keywords: '설치 활성 비활성 제거 Mermaid D2 YouTube GitHub 플러그인' },
  { id: 'external-editor', category: 'external', label: '외부 편집기', keywords: '실행 파일 연결 도구' }
];
interface Undo { layout?: WorkspaceLayoutV3; appearance?: Partial<WorkspaceAppearanceV1> }
export function ViewSettings({ value, update, appearance, updateAppearance, workspace, stylesheet, selectStylesheet, reloadStylesheet, clearStylesheet, close, warning, target, extensions, extensionsBusy = false, configureEditor, localePreference, setLocalePreference }: {
  value: WorkspaceLayoutV3; update(value: WorkspaceLayoutV3): void;
  appearance: WorkspaceAppearanceV1; updateAppearance(value: WorkspaceAppearanceV1): void;
  workspace: boolean; stylesheet: PreviewStylesheet;
  selectStylesheet(): Promise<void>; reloadStylesheet(): Promise<void>; clearStylesheet(): Promise<void>;
  close(): void; warning: string; target?: SettingsTarget; extensions?: React.ReactNode; extensionsBusy?: boolean; configureEditor?(): Promise<void>;
  localePreference: LocalePreference; setLocalePreference(preference: LocalePreference): void;
}) {
  const { t } = useI18n();
  const [category, setCategory] = useState<SettingsCategory>(target?.category ?? 'layout');
  const [query, setQuery] = useState(''), [previous, setPrevious] = useState<Undo>();
  const [detail, setDetail] = useState(false), [pending, setPending] = useState(false), [actionError, setActionError] = useState('');
  const [uiDraft, setUiDraft] = useState(appearance.uiFontFamily), [documentDraft, setDocumentDraft] = useState(appearance.documentFontFamily), [fontError, setFontError] = useState('');
  const [advanced, setAdvanced] = useState(false), content = useRef<HTMLDivElement>(null);
  const [focusId, setFocusId] = useState(target?.settingId);
  useEffect(() => { setUiDraft(appearance.uiFontFamily); setDocumentDraft(appearance.documentFontFamily); }, [appearance.uiFontFamily, appearance.documentFontFamily]);
  useEffect(() => { if (target) { setCategory(target.category); setFocusId(target.settingId); setDetail(!!target.settingId); } }, [target]);
  useEffect(() => { if (!focusId) return; const node = content.current?.querySelector<HTMLElement>(`[data-setting="${focusId}"]`); node?.scrollIntoView({ block: 'nearest' }); node?.focus(); setFocusId(undefined); }, [category, focusId, query]);
  function changeLayout(next: WorkspaceLayoutV3) { setPrevious({ layout: structuredClone(value) }); update(next); }
  function changeAppearance(patch: Partial<WorkspaceAppearanceV1>) {
    const before = Object.fromEntries(Object.keys(patch).map(key => [key, appearance[key as keyof WorkspaceAppearanceV1]]));
    if (Object.entries(patch).every(([key, next]) => appearance[key as keyof WorkspaceAppearanceV1] === next)) return;
    setPrevious({ appearance: before }); updateAppearance({ ...appearance, ...patch });
  }
  function resetCategory() {
    if (category === 'layout') changeLayout(structuredClone(defaultLayout));
    if (category === 'editor') changeAppearance({ uiFontFamily: defaultAppearance.uiFontFamily, uiFontSize: defaultAppearance.uiFontSize, documentFontFamily: defaultAppearance.documentFontFamily, documentFontSize: defaultAppearance.documentFontSize });
    if (category === 'preview') changeAppearance({ previewTheme: defaultAppearance.previewTheme, customCssEnabled: false, previewDelayMs: defaultAppearance.previewDelayMs, previewAutoAlign: defaultAppearance.previewAutoAlign });
  }
  function undo() { if (previous?.layout) update(previous.layout); if (previous?.appearance) updateAppearance({ ...appearance, ...previous.appearance, ...(!stylesheet.name ? { customCssEnabled: false } : {}) }); setPrevious(undefined); }
  const commitFont = (kind: 'ui' | 'document') => {
    const draft = (kind === 'ui' ? uiDraft : documentDraft).trim();
    if (!validFontFamily(draft)) { setFontError(t('글꼴 이름·따옴표·쉼표만 입력하세요.')); return; }
    setFontError(''); changeAppearance({ [kind === 'ui' ? 'uiFontFamily' : 'documentFontFamily']: draft });
  };
  async function perform(action: () => Promise<void>) { setPending(true); setActionError(''); try { await action(); } catch (error) { setActionError(error instanceof Error ? error.message : t('변경을 완료하지 못했습니다. 다시 시도해 주세요.')); } finally { setPending(false); } }
  function navigate(next: SettingsCategory, id?: string) { setCategory(next); setQuery(''); setDetail(true); setFocusId(id); content.current?.scrollTo(0, 0); }
  const preset = (font: string, presets: Record<string, string>) => Object.values(presets).includes(font) ? font : 'custom';
  const found = settingsItems.filter(item => { const text = `${t(item.label)} ${item.keywords} ${t(settingsCategories.find(c => c.id === item.category)?.label ?? '')}`.toLocaleLowerCase(); return query.trim().toLocaleLowerCase().split(/\s+/).every(word => text.includes(word)); });
  const resettable = ['layout', 'editor', 'preview'].includes(category);
  return <DialogShell title={t('설정')} size="large" className={`view-settings ${detail ? 'settings-detail-open' : ''}`} description={workspace ? t('현재 작업 공간 · 변경 즉시 적용') : t('작업 공간을 열면 글꼴과 미리보기 설정을 저장할 수 있습니다.')} close={close} canClose={!pending && !extensionsBusy}
    auxiliary={<>{resettable && <button disabled={pending || (!workspace && category !== 'layout')} onClick={resetCategory}>{t('이 범주 기본값 복원')}</button>}<button disabled={!previous || pending} onClick={undo}>{t('직전 변경 되돌리기')}</button></>}
    status={warning || actionError || (pending || extensionsBusy ? t('변경 중…') : t('설정 저장됨 · 변경 즉시 반영'))}>
    <div className="settings-layout"><nav className="settings-nav" aria-label={t('설정 카테고리')}>
      <label className="settings-search">{t('설정 검색')}<input autoFocus data-dialog-initial-focus disabled={extensionsBusy} type="search" placeholder={t('항목 이름으로 찾기')} value={query} onChange={e => { setQuery(e.target.value); setDetail(false); }} /></label>
      {settingsCategories.map(item => <button key={item.id} disabled={extensionsBusy} aria-current={!query && category === item.id ? 'page' : undefined} onClick={() => navigate(item.id)}>{t(item.label)}</button>)}
    </nav><div className="settings-content" ref={content}>
      <button className="settings-back" onClick={() => setDetail(false)}>{t('‹ 설정 카테고리')}</button>
      {query.trim() ? <section aria-label={t('설정 검색 결과')}><h3>{t('검색 결과')}</h3>{found.length ? found.map(item => <button className="settings-result" key={item.id} onClick={() => navigate(item.category, item.id)}><strong>{t(item.label)}</strong><span>{t(settingsCategories.find(c => c.id === item.category)?.label ?? '')}</span></button>) : <p role="status">{t('일치하는 설정이 없습니다. 패널·글꼴·테마·확장으로 검색하세요.')}</p>}</section> : <>
      <h3>{t(settingsCategories.find(item => item.id === category)?.label ?? '')}</h3>
      {category === 'layout' && <><p>{t('사이드바는 경계선을 드래그해서도 조절할 수 있습니다.')}</p>
        <fieldset data-setting="language" tabIndex={-1}><legend>{t('화면 언어')}</legend>
          <label>{t('화면 언어')}<select value={localePreference} onChange={event => setLocalePreference(event.target.value as LocalePreference)}>{supportedLocales.map(item => <option key={item.id} value={item.id}>{t(item.label)}</option>)}</select></label>
          <p>{t('시스템 언어 설정을 따릅니다.')} {t('앱을 다시 시작하지 않아도 바로 적용됩니다.')} {t('번역되지 않은 문구는 원래 언어로 표시됩니다.')}</p>
        </fieldset>
        <fieldset data-setting="left-panel" tabIndex={-1}><legend>{t('좌측 사이드바')}</legend><label><input type="checkbox" checked={value.left.open} onChange={e => changeLayout({ ...value, left: { ...value.left, open: e.target.checked } })} />{t('넓은 창에서 좌측 사이드바 표시')}</label><label>{t('너비 {value}px', { value: value.left.width })}<input type="range" min="240" max="420" step="10" value={value.left.width} onChange={e => changeLayout({ ...value, left: { ...value.left, width: Number(e.target.value) } })} /></label></fieldset>
        <fieldset data-setting="right-panel" tabIndex={-1}><legend>{t('우측 사이드바')}</legend><label><input type="checkbox" checked={value.right.open} onChange={e => changeLayout({ ...value, right: { ...value.right, open: e.target.checked } })} />{t('넓은 창에서 우측 사이드바 표시')}</label><label>{t('너비 {value}px', { value: value.right.width })}<input type="range" min="220" max="420" step="10" value={value.right.width} onChange={e => changeLayout({ ...value, right: { ...value.right, width: Number(e.target.value) } })} /></label></fieldset>
      </>}
      {category === 'editor' && <fieldset data-setting="fonts" tabIndex={-1} disabled={!workspace}><legend>{t('글꼴과 크기')}</legend>
        <label>{t('UI 글꼴 프리셋')}<select value={preset(appearance.uiFontFamily, uiFontPresets)} onChange={e => { if (e.target.value === 'custom') setAdvanced(true); else changeAppearance({ uiFontFamily: e.target.value }); }}><option value={uiFontPresets.system}>{t('기본 산세리프')}</option><option value={uiFontPresets.native}>{t('시스템 UI')}</option><option value={uiFontPresets.serif}>{t('세리프')}</option><option value="custom">{t('직접 입력')}</option></select></label>
        <label>{t('UI 크기 {value}px', { value: appearance.uiFontSize })}<input type="range" min="12" max="22" step="1" value={appearance.uiFontSize} onChange={e => changeAppearance({ uiFontSize: Number(e.target.value) })} /></label>
        <label>{t('AsciiDoc 글꼴 프리셋')}<select value={preset(appearance.documentFontFamily, documentFontPresets)} onChange={e => { if (e.target.value === 'custom') setAdvanced(true); else changeAppearance({ documentFontFamily: e.target.value }); }}><option value={documentFontPresets.code}>{t('코드 글꼴')}</option><option value={documentFontPresets.system}>{t('시스템 본문')}</option><option value={documentFontPresets.serif}>{t('세리프 본문')}</option><option value="custom">{t('직접 입력')}</option></select></label>
        <label>{t('AsciiDoc 크기 {value}px', { value: appearance.documentFontSize })}<input type="range" min="10" max="32" step="1" value={appearance.documentFontSize} onChange={e => changeAppearance({ documentFontSize: Number(e.target.value) })} /></label>
        <details open={advanced} onToggle={e => setAdvanced(e.currentTarget.open)}><summary>{t('고급: 글꼴 이름 직접 입력')}</summary><label>UI font-family<input value={uiDraft} maxLength={256} onChange={e => setUiDraft(e.target.value)} onBlur={() => commitFont('ui')} /></label><label>AsciiDoc font-family<input value={documentDraft} maxLength={256} onChange={e => setDocumentDraft(e.target.value)} onBlur={() => commitFont('document')} /></label></details>
        <div className="font-example" style={{ fontFamily: appearance.documentFontFamily, fontSize: appearance.documentFontSize }}>{t('문서를 읽고, 생각을 연결하세요.')}<br />{t('= 나의 첫 문서')}</div>{fontError && <p role="alert">{fontError}</p>}
      </fieldset>}
      {category === 'preview' && <><fieldset data-setting="preview-delay" tabIndex={-1} disabled={!workspace}><legend>{t('미리보기 갱신')}</legend>
        <label>{t('갱신 대기 시간: {value}ms', { value: appearance.previewDelayMs })}<input aria-label={t('미리보기 갱신 대기 시간')} type="range" min="200" max="5000" step="100" value={appearance.previewDelayMs} onChange={e => changeAppearance({ previewDelayMs: Number(e.target.value) })} /></label>
        <p>{t('마지막 입력 후 기다리는 시간입니다. 200~5,000ms, 기본 800ms. 미리보기가 꺼져 있으면 렌더링하지 않습니다.')}</p>
      </fieldset><fieldset data-setting="preview-align" tabIndex={-1} disabled={!workspace}><legend>{t('편집 위치')}</legend>
        <label><input type="checkbox" checked={appearance.previewAutoAlign} onChange={e => changeAppearance({ previewAutoAlign: e.target.checked })} />{t('미리보기 위치 자동 맞춤')}</label>
        <p>{t('편집 커서가 있는 문단·다이어그램을 따라갑니다. 끄면 현재 스크롤 위치를 유지하며, 목차의 ‘편집 위치와 맞추기’ 버튼으로 직접 이동할 수 있습니다.')}</p>
      </fieldset><fieldset data-setting="preview-theme" tabIndex={-1} disabled={!workspace || pending}><legend>{t('AsciiDoc 미리보기 테마')}</legend>
        <label>{t('내장 테마')}<select value={appearance.previewTheme} onChange={e => changeAppearance({ previewTheme: e.target.value as WorkspaceAppearanceV1['previewTheme'] })}><option value="default">{t('기본')}</option><option value="dark">{t('다크')}</option><option value="sepia">{t('세피아')}</option></select></label>
        <label><input type="checkbox" checked={appearance.customCssEnabled} disabled={!stylesheet.name} onChange={e => changeAppearance({ customCssEnabled: e.target.checked })} />{t('사용자 CSS를 내장 테마 위에 적용')}</label>
        <p>{stylesheet.name ? t('연결된 CSS: {name}', { name: stylesheet.name }) : t('연결된 사용자 CSS가 없습니다.')}{stylesheet.warning && ` · ${stylesheet.warning}`}</p>
        <div className="tools"><button onClick={() => void perform(selectStylesheet)}>{t('CSS 파일 선택')}</button><button disabled={!stylesheet.name} onClick={() => void perform(reloadStylesheet)}>{t('다시 읽기')}</button><button disabled={!stylesheet.name} onClick={() => void perform(clearStylesheet)}>{t('CSS 연결 해제')}</button></div>
        <p>{t('사용자 CSS는 미리보기에만 적용됩니다. 기본값 복원은 CSS 적용을 끄며 파일 연결은 유지합니다.')}</p>
      </fieldset></>}
      {category === 'extensions' && <section data-setting="extensions" tabIndex={-1}>{extensions}</section>}
      {category === 'external' && <section data-setting="external-editor" tabIndex={-1}><h4>{t('외부 편집기')}</h4><p>{t('AsciiDoc 문서를 함께 편집할 프로그램의 실행 파일을 선택하세요.')}</p><button disabled={pending} onClick={() => configureEditor && void perform(configureEditor)}>{t('외부 편집기 선택')}</button><h4>{t('확장 연결')}</h4><p>{t('설치한 확장의 연결은 확장 관리에서 설정할 수 있습니다.')}</p><button onClick={() => navigate('extensions')}>{t('확장 관리로 이동')}</button><h4>{t('AI와 외부 Agent')}</h4><p>{t('모델과 서버는 문서 근거 탐색·변경 제안에서 요청마다 확인합니다. 전송은 해당 화면에서 승인한 뒤 실행합니다.')}</p></section>}
      </>}{actionError && <p role="alert">{actionError}</p>}{warning && <p role="alert">{warning}</p>}
    </div></div>
  </DialogShell>;
}
