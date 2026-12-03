import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Compass,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import snapshotData from './generated/snapshot.json';
import type {
  DocPage,
  MajorInfo,
  ReaderSettings,
  ReadingHistoryItem,
  RepoSnapshot,
  SyncConfig,
  SyncState,
} from './types/content';
import {
  clearSyncedOverlay,
  loadBookmarks,
  loadReaderSettings,
  loadReadingHistory,
  loadSyncConfig,
  loadSyncedOverlay,
  loadSyncState,
  saveBookmarks,
  saveReaderSettings,
  saveReadingHistory,
  saveSyncConfig,
} from './services/storage';
import { syncRepository, syncSingleDoc } from './services/syncService';
import { CourseCatalog } from './components/CourseCatalog';
import { ChannelDirectory } from './components/ChannelDirectory';
import { DocReader } from './components/DocReader';
import { LibraryView } from './components/LibraryView';
import { SearchModal } from './components/SearchModal';
import { ReaderSettingsModal } from './components/ReaderSettingsModal';
import { SyncModal } from './components/SyncModal';

const BUNDLED_SNAPSHOT = snapshotData as RepoSnapshot;

type ActiveView =
  | { type: 'courses' }
  | { type: 'channels'; channel: string | null }
  | { type: 'library' }
  | { type: 'doc'; path: string };

const SIDEBAR_CHANNELS = [
  '新生专区',
  '学院汇总',
  '本科生课程',
  '竞赛指南',
  '升学与就业',
  '校园生活',
  '书籍资料',
  '课外拓展',
  '关于与指南',
];

export function App() {
  const [documents, setDocuments] = useState<DocPage[]>(BUNDLED_SNAPSHOT.documents);
  const [majors, setMajors] = useState<Record<string, MajorInfo>>(BUNDLED_SNAPSHOT.majors);
  const [view, setView] = useState<ActiveView>({ type: 'courses' });
  const [previousView, setPreviousView] = useState<ActiveView>({ type: 'courses' });
  const [pendingHash, setPendingHash] = useState<string | null>(null);

  const [settings, setSettings] = useState<ReaderSettings>(loadReaderSettings);
  const [bookmarks, setBookmarks] = useState<string[]>(loadBookmarks);
  const [history, setHistory] = useState<ReadingHistoryItem[]>(loadReadingHistory);
  const [syncConfig, setSyncConfig] = useState<SyncConfig>(loadSyncConfig);
  const [syncState, setSyncState] = useState<SyncState>(loadSyncState);

  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [refreshingPath, setRefreshingPath] = useState<string | null>(null);
  const [syncProgress, setSyncProgress] = useState('');
  const [syncError, setSyncError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  const bundledAssets = useMemo(() => new Set(BUNDLED_SNAPSHOT.assets), []);
  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks]);

  const documentsByPath = useMemo(() => {
    const map = new Map<string, DocPage>();
    for (const d of documents) map.set(d.path, d);
    return map;
  }, [documents]);

  const courses = useMemo(
    () => documents.filter((d) => d.isCourse).sort((a, b) => a.title.localeCompare(b.title, 'zh-Hans-CN')),
    [documents]
  );

  const channelCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of documents) {
      if (d.isCourse) continue;
      map.set(d.channel, (map.get(d.channel) || 0) + 1);
    }
    return map;
  }, [documents]);

  // Apply reader typography & theme tokens
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.theme);
    root.style.setProperty(
      '--reader-font',
      settings.fontFamily === 'serif' ? 'var(--font-serif)' : 'var(--font-sans)'
    );
    root.style.setProperty('--reader-font-size', `${settings.fontSize}px`);
    root.style.setProperty('--reader-line-height', String(settings.lineHeight));
    const widthMap = { narrow: '640px', standard: '740px', wide: '880px' };
    root.style.setProperty('--reader-max-width', widthMap[settings.contentWidth]);
    saveReaderSettings(settings);
  }, [settings]);

  // Hydrate cached remote overlay from IndexedDB
  useEffect(() => {
    let active = true;
    loadSyncedOverlay().then(({ docs, majors: cachedMajors }) => {
      if (!active) return;
      if (docs.length > 0) {
        const merged = new Map<string, DocPage>();
        for (const d of BUNDLED_SNAPSHOT.documents) merged.set(d.path, d);
        for (const d of docs) merged.set(d.path, d);
        setDocuments(Array.from(merged.values()));
      }
      if (cachedMajors) {
        setMajors(cachedMajors);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setSettingsOpen(false);
        setSyncOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openDoc = useCallback(
    (rawPath: string, hash?: string) => {
      const normalized = rawPath.replace(/^\/+/, '');
      const target =
        documentsByPath.get(normalized) ||
        documentsByPath.get(`${normalized}/index.md`) ||
        documentsByPath.get(`${normalized}.md`);
      if (!target) return;

      if (view.type !== 'doc') {
        setPreviousView(view);
      }
      setView({ type: 'doc', path: target.path });
      setPendingHash(hash || null);
      scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });

      setHistory((prev) => {
        const next: ReadingHistoryItem[] = [
          {
            path: target.path,
            title: target.title,
            channel: target.channel,
            visitedAt: new Date().toISOString(),
          },
          ...prev.filter((item) => item.path !== target.path),
        ];
        saveReadingHistory(next);
        return next;
      });
    },
    [documentsByPath, view]
  );

  const toggleBookmark = useCallback((path: string) => {
    setBookmarks((prev) => {
      const next = prev.includes(path) ? prev.filter((p) => p !== path) : [path, ...prev];
      saveBookmarks(next);
      return next;
    });
  }, []);

  const handleSaveSyncConfig = useCallback((next: SyncConfig) => {
    setSyncConfig(next);
    saveSyncConfig(next);
  }, []);

  const handleSyncNow = useCallback(
    async (config: SyncConfig) => {
      setIsSyncing(true);
      setSyncError(null);
      setSyncProgress('正在连接原仓库获取文档目录…');
      try {
        const fallbackPaths = BUNDLED_SNAPSHOT.documents.map((d) => d.path);
        const { docs, majors: nextMajors } = await syncRepository(
          config,
          fallbackPaths,
          (done, total, current) => {
            setSyncProgress(`正在同步 (${done}/${total})：${current}`);
          }
        );
        setDocuments((prev) => {
          const merged = new Map<string, DocPage>();
          for (const d of prev) merged.set(d.path, d);
          for (const d of docs) merged.set(d.path, d);
          return Array.from(merged.values());
        });
        if (nextMajors) setMajors(nextMajors);
        setSyncState(loadSyncState());
        setSyncProgress(`同步完成，共更新 ${docs.length} 篇文档。`);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : '同步失败，请检查网络或更换镜像源。');
        setSyncProgress('');
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const handleRefreshSingleDoc = useCallback(
    async (path: string) => {
      setRefreshingPath(path);
      try {
        const updated = await syncSingleDoc(syncConfig, path);
        setDocuments((prev) => prev.map((d) => (d.path === path ? updated : d)));
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : '单页刷新失败');
        setSyncOpen(true);
      } finally {
        setRefreshingPath(null);
      }
    },
    [syncConfig]
  );

  const handleClearCache = useCallback(async () => {
    await clearSyncedOverlay();
    setDocuments(BUNDLED_SNAPSHOT.documents);
    setMajors(BUNDLED_SNAPSHOT.majors);
    setSyncState(loadSyncState());
    setSyncProgress('已清除在线缓存，恢复为内置离线快照。');
    setSyncError(null);
  }, []);

  const activeDoc = view.type === 'doc' ? documentsByPath.get(view.path) || null : null;

  return (
    <div className={`app-shell${settings.focusMode ? ' is-focus' : ''}`}>
      {!settings.focusMode && (
        <aside className="sidebar" aria-label="主导航">
          <div className="brand">
            <div className="brand-mark">宁</div>
            <div>
              <div className="brand-title">宁大课程攻略</div>
              <div className="brand-sub">NBU ICICLES · READER</div>
            </div>
          </div>

          <button type="button" className="search-trigger" onClick={() => setSearchOpen(true)}>
            <span className="search-trigger-left">
              <Search size={14} />
              <span>全文检索…</span>
            </span>
            <span className="kbd-hint">⌘K</span>
          </button>

          <div className="nav-section-label">核心视图</div>
          <nav className="nav-list">
            <button
              type="button"
              className={`nav-item${view.type === 'courses' ? ' is-active' : ''}`}
              onClick={() => setView({ type: 'courses' })}
            >
              <span className="nav-item-left">
                <BookOpen size={15} />
                <span className="nav-item-label">课程攻略库</span>
              </span>
              <span className="nav-count">{courses.length}</span>
            </button>

            <button
              type="button"
              className={`nav-item${view.type === 'channels' && view.channel === null ? ' is-active' : ''}`}
              onClick={() => setView({ type: 'channels', channel: null })}
            >
              <span className="nav-item-left">
                <Compass size={15} />
                <span className="nav-item-label">全部专栏文档</span>
              </span>
              <span className="nav-count">{documents.length - courses.length}</span>
            </button>

            <button
              type="button"
              className={`nav-item${view.type === 'library' ? ' is-active' : ''}`}
              onClick={() => setView({ type: 'library' })}
            >
              <span className="nav-item-left">
                <BookMarked size={15} />
                <span className="nav-item-label">收藏与阅读记录</span>
              </span>
              <span className="nav-count">{bookmarks.length}</span>
            </button>
          </nav>

          <div className="nav-section-label">专栏频道</div>
          <nav className="nav-list">
            {SIDEBAR_CHANNELS.map((ch) => {
              const count = channelCounts.get(ch) || 0;
              if (count === 0) return null;
              const active = view.type === 'channels' && view.channel === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  className={`nav-item${active ? ' is-active' : ''}`}
                  onClick={() => setView({ type: 'channels', channel: ch })}
                >
                  <span className="nav-item-left">
                    <span className="nav-item-label">{ch}</span>
                  </span>
                  <span className="nav-count">{count}</span>
                </button>
              );
            })}
          </nav>

          <div className="sidebar-footer">
            <button type="button" className="sync-status-pill" onClick={() => setSyncOpen(true)}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <RefreshCw size={13} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {syncState.lastSyncedAt ? '已同步原仓库' : '离线快照 · 同步原仓库'}
                </span>
              </span>
              <Sparkles size={12} color="var(--accent)" />
            </button>
          </div>
        </aside>
      )}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            {view.type === 'doc' && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => setView(previousView)}
                title="返回列表"
              >
                <ArrowLeft size={14} />
                <span className="hide-mobile">返回</span>
              </button>
            )}
            <div className="breadcrumb">
              {view.type === 'courses' && <span className="breadcrumb-current">课程攻略库</span>}
              {view.type === 'channels' && (
                <span className="breadcrumb-current">{view.channel || '全部专栏文档'}</span>
              )}
              {view.type === 'library' && <span className="breadcrumb-current">收藏与阅读记录</span>}
              {view.type === 'doc' && activeDoc && (
                <>
                  <span className="hide-mobile">{activeDoc.channel}</span>
                  <span className="hide-mobile">/</span>
                  <span className="breadcrumb-current">{activeDoc.title}</span>
                </>
              )}
            </div>
          </div>

          <div className="topbar-actions">
            <button type="button" className="icon-btn" onClick={() => setSearchOpen(true)} title="全文检索">
              <Search size={14} />
              <span className="hide-mobile">搜索</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSettingsOpen(true)}
              title="阅读排版与主题"
            >
              <SlidersHorizontal size={14} />
              <span className="hide-mobile">排版</span>
            </button>
            <button
              type="button"
              className={`icon-btn hide-mobile${settings.focusMode ? ' is-active' : ''}`}
              onClick={() => setSettings((s) => ({ ...s, focusMode: !s.focusMode }))}
              title={settings.focusMode ? '退出专注阅读' : '专注阅读模式'}
            >
              {settings.focusMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span>{settings.focusMode ? '退出专注' : '专注'}</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSyncOpen(true)}
              title="同步原仓库内容"
            >
              <RefreshCw size={14} />
              <span className="hide-mobile">同步</span>
            </button>
          </div>
        </header>

        <div ref={scrollRef} className="workspace-scroll">
          {view.type === 'courses' && (
            <CourseCatalog
              courses={courses}
              majors={majors}
              bookmarks={bookmarkSet}
              onOpenDoc={(path) => openDoc(path)}
            />
          )}

          {view.type === 'channels' && (
            <ChannelDirectory
              documents={documents}
              selectedChannel={view.channel}
              onOpenDoc={(path) => openDoc(path)}
            />
          )}

          {view.type === 'library' && (
            <LibraryView
              documentsByPath={documentsByPath}
              bookmarks={bookmarks}
              history={history}
              onOpenDoc={(path) => openDoc(path)}
              onClearHistory={() => {
                setHistory([]);
                saveReadingHistory([]);
              }}
            />
          )}

          {view.type === 'doc' && activeDoc && (
            <DocReader
              doc={activeDoc}
              majors={majors}
              bundledAssets={bundledAssets}
              syncConfig={syncConfig}
              isBookmarked={bookmarkSet.has(activeDoc.path)}
              isRefreshing={refreshingPath === activeDoc.path}
              onToggleBookmark={toggleBookmark}
              onRefreshDoc={handleRefreshSingleDoc}
              onOpenDoc={openDoc}
              pendingHash={pendingHash}
              onClearHash={() => setPendingHash(null)}
            />
          )}
        </div>
      </main>

      {/* Mobile / Android Bottom Navigation */}
      <nav className="mobile-nav" aria-label="移动端导航">
        <button
          type="button"
          className={`mobile-nav-btn${view.type === 'courses' ? ' is-active' : ''}`}
          onClick={() => setView({ type: 'courses' })}
        >
          <BookOpen size={18} />
          <span>课程</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn${view.type === 'channels' ? ' is-active' : ''}`}
          onClick={() => setView({ type: 'channels', channel: null })}
        >
          <Compass size={18} />
          <span>专栏</span>
        </button>
        <button
          type="button"
          className="mobile-nav-btn"
          onClick={() => setSearchOpen(true)}
        >
          <Search size={18} />
          <span>搜索</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn${view.type === 'library' ? ' is-active' : ''}`}
          onClick={() => setView({ type: 'library' })}
        >
          <BookMarked size={18} />
          <span>书架</span>
        </button>
        <button
          type="button"
          className="mobile-nav-btn"
          onClick={() => setSyncOpen(true)}
        >
          <RefreshCw size={18} />
          <span>同步</span>
        </button>
      </nav>

      <SearchModal
        open={searchOpen}
        documents={documents}
        onClose={() => setSearchOpen(false)}
        onOpenDoc={(path) => openDoc(path)}
      />

      <ReaderSettingsModal
        open={settingsOpen}
        settings={settings}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
      />

      <SyncModal
        open={syncOpen}
        config={syncConfig}
        syncState={syncState}
        isSyncing={isSyncing}
        progressText={syncProgress}
        errorMessage={syncError}
        onSaveConfig={handleSaveSyncConfig}
        onSyncNow={handleSyncNow}
        onClearCache={handleClearCache}
        onClose={() => setSyncOpen(false)}
      />
    </div>
  );
}
