import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Download,
  ExternalLink,
  ListTree,
  RefreshCw,
  X,
} from 'lucide-react';
import type { DocPage, MajorInfo, SyncConfig } from '../types/content';
import { renderMarkdownDocument } from '../services/markdownParser';

interface DocReaderProps {
  doc: DocPage;
  majors: Record<string, MajorInfo>;
  bundledAssets: Set<string>;
  syncConfig: SyncConfig;
  isBookmarked: boolean;
  isRefreshing: boolean;
  onToggleBookmark: (path: string) => void;
  onRefreshDoc: (path: string) => void;
  onOpenDoc: (path: string, hash?: string) => void;
  pendingHash?: string | null;
  onClearHash?: () => void;
}

export function DocReader({
  doc,
  majors,
  bundledAssets,
  syncConfig,
  isBookmarked,
  isRefreshing,
  onToggleBookmark,
  onRefreshDoc,
  onOpenDoc,
  pendingHash,
  onClearHash,
}: DocReaderProps) {
  const proseRef = useRef<HTMLDivElement>(null);
  const [activeHeading, setActiveHeading] = useState<string>('');
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  // For course pages, strip duplicate leading H1 matching the course title since Course Meta Sheet displays it
  const normalizedBody = useMemo(() => {
    if (!doc.isCourse) return doc.body;
    const escaped = doc.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return doc.body.replace(new RegExp(`^\\s*#\\s+${escaped}\\s*\\r?\\n`), '');
  }, [doc.body, doc.isCourse, doc.title]);

  const rendered = useMemo(
    () => renderMarkdownDocument(normalizedBody, doc.path, bundledAssets, syncConfig),
    [normalizedBody, doc.path, bundledAssets, syncConfig]
  );

  // Scroll to hash if navigated with an anchor
  useEffect(() => {
    if (!pendingHash) return;
    const target = document.getElementById(pendingHash);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    onClearHash?.();
  }, [pendingHash, doc.path, onClearHash]);

  // Track active heading on scroll
  useEffect(() => {
    if (rendered.headings.length === 0) {
      setActiveHeading('');
      return;
    }
    setActiveHeading(rendered.headings[0].id);

    const elements = rendered.headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveHeading(visible[0].target.id);
        }
      },
      { rootMargin: '-12% 0px -70% 0px', threshold: 0.1 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [rendered.headings, doc.path]);

  // Delegated click handler for interactive tabs, code copy, internal doc links, and image lightbox
  function handleProseClick(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;

    const tabBtn = target.closest<HTMLButtonElement>('.md-tab-btn');
    if (tabBtn) {
      const group = tabBtn.dataset.tabGroup;
      const index = tabBtn.dataset.tabIndex;
      if (group && index !== undefined && proseRef.current) {
        proseRef.current
          .querySelectorAll<HTMLButtonElement>(`.md-tab-btn[data-tab-group="${group}"]`)
          .forEach((btn) => {
            const active = btn.dataset.tabIndex === index;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', String(active));
          });
        proseRef.current
          .querySelectorAll<HTMLElement>(`.md-tab-panel[data-tab-group="${group}"]`)
          .forEach((panel) => {
            panel.classList.toggle('is-active', panel.dataset.tabIndex === index);
          });
      }
      return;
    }

    const copyBtn = target.closest<HTMLButtonElement>('.md-code-copy');
    if (copyBtn) {
      const code = copyBtn.closest('.md-code-wrap')?.querySelector('pre code')?.textContent || '';
      if (code && navigator.clipboard) {
        navigator.clipboard.writeText(code).then(() => {
          copyBtn.textContent = '已复制';
          window.setTimeout(() => {
            copyBtn.textContent = '复制';
          }, 1500);
        });
      }
      return;
    }

    const internalLink = target.closest<HTMLAnchorElement>('a[data-doc-path]');
    if (internalLink) {
      event.preventDefault();
      const targetPath = internalLink.dataset.docPath;
      const hash = internalLink.dataset.docHash;
      if (targetPath) {
        onOpenDoc(targetPath, hash);
      }
      return;
    }

    const img = target.closest<HTMLImageElement>('img[data-lightbox]');
    if (img && img.src) {
      setLightboxSrc(img.src);
    }
  }

  function scrollToHeading(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveHeading(id);
    }
    setMobileTocOpen(false);
  }

  const githubUrl = `https://github.com/${syncConfig.owner}/${syncConfig.repo}/blob/${syncConfig.branch}/docs/${doc.path
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/')}`;

  const hasToc = rendered.headings.length > 0;

  return (
    <div className={`reader-layout${hasToc ? '' : ' no-toc'}`}>
      <article className="reader-column">
        {doc.isCourse && (
          <section className="course-meta-sheet" aria-label="课程基本信息">
            <div className="course-meta-kicker">
              <span>{doc.category || '本科生课程'} · {doc.path}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className={`icon-btn${isBookmarked ? ' is-active' : ''}`}
                  onClick={() => onToggleBookmark(doc.path)}
                >
                  <Bookmark size={13} fill={isBookmarked ? 'currentColor' : 'none'} />
                  {isBookmarked ? '已收藏' : '收藏'}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={isRefreshing}
                  onClick={() => onRefreshDoc(doc.path)}
                  title="从原仓库拉取本页最新内容"
                >
                  <RefreshCw size={13} className={isRefreshing ? 'spin' : ''} />
                  <span className="hide-mobile">{isRefreshing ? '同步中' : '刷新本页'}</span>
                </button>
                {hasToc && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setMobileTocOpen(true)}
                    title="目录大纲"
                  >
                    <ListTree size={13} />
                  </button>
                )}
              </div>
            </div>

            <h1 className="course-meta-heading">{doc.title}</h1>

            {doc.offerings && doc.offerings.length > 0 && (
              <div style={{ overflowX: 'auto' }}>
                <table className="offerings-table">
                  <thead>
                    <tr>
                      <th>专业 / 学院</th>
                      <th>开课学期</th>
                      <th>学分</th>
                      <th>修读性质</th>
                      <th>资料情况</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doc.offerings.map((o, idx) => {
                      const info = majors[o.major];
                      return (
                        <tr key={`${o.major}-${o.semester}-${idx}`}>
                          <td>
                            <strong>{o.major}</strong>
                            {info ? ` · ${info.name}（${info.college}）` : ''}
                          </td>
                          <td>{o.semester || '—'}</td>
                          <td>{o.credits || '—'}</td>
                          <td>{o.requirement || '—'}</td>
                          <td>{o.resources || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {!doc.isCourse && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              marginBottom: 18,
              paddingBottom: 12,
              borderBottom: '1px solid var(--border-hairline)',
              fontSize: 12,
              color: 'var(--text-muted)',
            }}
          >
            <span>{doc.channel} · {doc.path}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className={`icon-btn${isBookmarked ? ' is-active' : ''}`}
                onClick={() => onToggleBookmark(doc.path)}
              >
                <Bookmark size={13} fill={isBookmarked ? 'currentColor' : 'none'} />
                {isBookmarked ? '已收藏' : '收藏'}
              </button>
              <button
                type="button"
                className="icon-btn"
                disabled={isRefreshing}
                onClick={() => onRefreshDoc(doc.path)}
              >
                <RefreshCw size={13} />
                <span className="hide-mobile">{isRefreshing ? '同步中' : '刷新本页'}</span>
              </button>
              {hasToc && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setMobileTocOpen(true)}
                  title="目录大纲"
                >
                  <ListTree size={13} />
                </button>
              )}
            </div>
          </div>
        )}

        <div
          ref={proseRef}
          className="prose"
          onClick={handleProseClick}
          dangerouslySetInnerHTML={{ __html: rendered.html }}
        />

        {rendered.attachments.length > 0 && (
          <section className="attachments-box" aria-label="本页课程附件">
            <h3 className="attachments-title">本页附件与资料下载</h3>
            <div className="attachments-list">
              {rendered.attachments.map((att) => (
                <a
                  key={att.rawPath}
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="attachment-chip"
                >
                  <Download size={14} />
                  <span>{att.label}</span>
                  <span className="attachment-ext">{att.ext}</span>
                </a>
              ))}
            </div>
          </section>
        )}

        <footer
          style={{
            marginTop: 40,
            paddingTop: 16,
            borderTop: '1px solid var(--border-hairline)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            fontSize: 12.5,
            color: 'var(--text-muted)',
          }}
        >
          <span>
            {doc.syncedAt
              ? `上次同步：${new Date(doc.syncedAt).toLocaleString('zh-CN')}`
              : '当前显示内置离线快照'}
          </span>
          <a href={githubUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            在 GitHub 查看 / 纠错
            <ExternalLink size={12} />
          </a>
        </footer>
      </article>

      {hasToc && (
        <aside className="reader-toc" aria-label="本文目录">
          <h2 className="reader-toc-title">本文目录</h2>
          <ul className="toc-list">
            {rendered.headings.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  className={`toc-link level-${h.level}${activeHeading === h.id ? ' is-active' : ''}`}
                  onClick={() => scrollToHeading(h.id)}
                >
                  {h.text}
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}

      {mobileTocOpen && hasToc && (
        <div className="modal-backdrop" onClick={() => setMobileTocOpen(false)}>
          <div className="modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">本文目录</h2>
              <button type="button" className="icon-btn" onClick={() => setMobileTocOpen(false)}>
                <X size={14} />
              </button>
            </div>
            <div className="modal-body">
              <ul className="toc-list">
                {rendered.headings.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      className={`toc-link level-${h.level}${activeHeading === h.id ? ' is-active' : ''}`}
                      onClick={() => scrollToHeading(h.id)}
                    >
                      {h.text}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {lightboxSrc && (
        <div className="lightbox-backdrop" onClick={() => setLightboxSrc(null)}>
          <img src={lightboxSrc} alt="图片放大预览" className="lightbox-img" />
        </div>
      )}
    </div>
  );
}
