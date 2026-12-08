import { describe, expect, it } from 'vitest';
import { resolveLocale, translate, supportedLocales } from './index';

describe('i18n', () => {
  it('keeps Korean source strings as the fallback', () => {
    expect(translate('ko', '폴더 열기')).toBe('폴더 열기');
    expect(translate('zh-CN', '번역되지 않은 문구')).toBe('번역되지 않은 문구');
  });

  it('translates known strings to Simplified Chinese', () => {
    expect(translate('zh-CN', '폴더 열기')).toBe('打开文件夹');
    expect(translate('zh-CN', '새 문서')).toBe('新建文档');
  });

  it('interpolates named parameters and preserves unknown placeholders', () => {
    expect(translate('zh-CN', '{path}: 즐겨찾기에 추가했습니다.', { path: 'notes/a.adoc' })).toBe('notes/a.adoc：已添加到收藏。');
    expect(translate('ko', '{path}: 즐겨찾기에 추가했습니다.', { path: 'a.adoc' })).toBe('a.adoc: 즐겨찾기에 추가했습니다.');
    expect(translate('ko', '{missing}', {})).toBe('{missing}');
  });

  it('resolves system preference from the browser language', () => {
    expect(resolveLocale('system', 'zh-CN')).toBe('zh-CN');
    expect(resolveLocale('system', 'zh-TW')).toBe('zh-CN');
    expect(resolveLocale('system', 'en-US')).toBe('ko');
    expect(resolveLocale('ko', 'zh-CN')).toBe('ko');
  });

  it('exposes system default, Korean and Simplified Chinese as selectable preferences', () => {
    expect(supportedLocales.map(item => item.id)).toEqual(['system', 'ko', 'zh-CN']);
  });
});
