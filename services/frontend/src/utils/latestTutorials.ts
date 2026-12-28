import type { TutorialSection } from '../types/tutorial';
import { loadTranslatedTitleMap } from './fileSystem';

const LATEST_TUTORIALS_PLACEHOLDER = '<!-- latest-tutorials -->';
const DEFAULT_LIMIT = 8;

export interface LatestTutorialItem {
  title: string;
  path: string;
  href: string;
  publishedDate: string;
  publishedLabel: string;
  section: string;
}

function isJapanese(lang: string): boolean {
  return lang === 'ja' || lang === 'ja-jp';
}

function isChinese(lang: string): boolean {
  return lang === 'zh-cn';
}

export function formatPublishedDate(isoDate: string, lang: string = 'en'): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return isoDate;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (isJapanese(lang) || isChinese(lang)) {
    return `${year}年${month}月${day}日`;
  }

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  return `${months[month - 1]} ${day}, ${year}`;
}

function tutorialHref(pathWithoutExt: string, lang: string): string {
  const encoded = pathWithoutExt.split('/').map(encodeURIComponent).join('/');
  const suffix = lang && lang !== 'en' ? `?lang=${encodeURIComponent(lang)}` : '';
  return `/tutorials/${encoded}${suffix}`;
}

function escapeTableCell(value: string): string {
  return value.replace(/\|/g, '\\|');
}

export function getLatestTutorials(
  sections: TutorialSection[],
  lang: string = 'en',
  limit: number = DEFAULT_LIMIT
): LatestTutorialItem[] {
  const translatedTitles = loadTranslatedTitleMap(lang);
  const items: LatestTutorialItem[] = [];

  for (const section of sections) {
    if (section.path === 'Overview' || section.name === 'Overview') {
      continue;
    }

    for (const file of section.files) {
      const publishedDate = file.metadata.publishedDate || file.metadata.lastUpdated;
      if (!publishedDate) {
        continue;
      }

      const pathWithoutExt = file.path.replace(/\.(md|mdx|ipynb)$/i, '');
      const translatedTitle = translatedTitles[pathWithoutExt];
      const title = (lang !== 'en' && translatedTitle) ? translatedTitle : file.metadata.title;

      items.push({
        title,
        path: pathWithoutExt,
        href: tutorialHref(pathWithoutExt, lang),
        publishedDate,
        publishedLabel: formatPublishedDate(publishedDate, lang),
        section: section.name
      });
    }
  }

  items.sort((a, b) => {
    if (a.publishedDate !== b.publishedDate) {
      return b.publishedDate.localeCompare(a.publishedDate);
    }
    return a.title.localeCompare(b.title);
  });

  return items.slice(0, limit);
}

export function renderLatestTutorialsMarkdown(
  sections: TutorialSection[],
  lang: string = 'en',
  limit: number = DEFAULT_LIMIT
): string {
  const items = getLatestTutorials(sections, lang, limit);
  const tutorialHeader = isJapanese(lang) ? 'チュートリアル' : isChinese(lang) ? '教程' : 'Tutorial';
  const publishedHeader = isJapanese(lang) ? '公開日' : isChinese(lang) ? '发布日期' : 'Published';

  if (items.length === 0) {
    if (isJapanese(lang)) {
      return '公開済みのチュートリアルはまだありません。';
    }
    if (isChinese(lang)) {
      return '目前还没有已发布的教程。';
    }
    return 'No published tutorials are available yet.';
  }

  const rows = items.map((item) =>
    `| [${escapeTableCell(item.title)}](${item.href}) | ${item.publishedLabel} |`
  );

  return [
    `| ${tutorialHeader} | ${publishedHeader} |`,
    '| --- | --- |',
    ...rows
  ].join('\n');
}

export function injectLatestTutorials(
  content: string,
  sections: TutorialSection[],
  lang: string = 'en'
): string {
  const table = renderLatestTutorialsMarkdown(sections, lang);

  if (content.includes(LATEST_TUTORIALS_PLACEHOLDER)) {
    return content.replace(LATEST_TUTORIALS_PLACEHOLDER, table);
  }

  const categoryHeadings = ['## Tutorial Categories', '## チュートリアルカテゴリ', '## 教程类别'];
  for (const heading of categoryHeadings) {
    if (content.includes(heading)) {
      const intro = isJapanese(lang)
        ? '## 最新のチュートリアル\n\n公開日つきの最新チュートリアルです。\n\n'
        : isChinese(lang)
          ? '## 最新教程\n\n以下是最新发布的教程及其发布日期。\n\n'
          : '## Latest Tutorials\n\nThe newest tutorials, with the date each one was published.\n\n';
      return content.replace(heading, `${intro}${table}\n\n${heading}`);
    }
  }

  return `${content.trim()}\n\n## Latest Tutorials\n\n${table}\n`;
}

export function isOverviewTutorial(path: string | undefined): boolean {
  if (!path) return false;
  return /(^|\/)tutorial_overview\.(md|mdx)$/.test(path);
}

function maxIsoDate(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return a.localeCompare(b) >= 0 ? a : b;
}

/**
 * Overview "Last updated" tracks the newest tutorial shown in Latest Tutorials,
 * without going backwards if the Overview page itself was edited more recently.
 */
export function getOverviewLastUpdated(
  overviewLastUpdated: string | undefined,
  sections: TutorialSection[],
  lang: string = 'en'
): string {
  const newestPublished = getLatestTutorials(sections, lang)[0]?.publishedDate;
  return maxIsoDate(overviewLastUpdated, newestPublished) || overviewLastUpdated || newestPublished || '2025-01-01';
}
