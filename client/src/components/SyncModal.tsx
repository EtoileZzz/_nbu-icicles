import { useState } from 'react';
import { RefreshCw, Trash2, X } from 'lucide-react';
import type { SyncConfig, SyncState } from '../types/content';
import { DEFAULT_SYNC_CONFIG } from '../services/storage';

interface SyncModalProps {
  open: boolean;
  config: SyncConfig;
  syncState: SyncState;
  isSyncing: boolean;
  progressText: string;
  errorMessage: string | null;
  onSaveConfig: (next: SyncConfig) => void;
  onSyncNow: (config: SyncConfig) => void;
  onClearCache: () => void;
  onClose: () => void;
}

export function SyncModal({
  open,
  config,
  syncState,
  isSyncing,
  progressText,
  errorMessage,
  onSaveConfig,
  onSyncNow,
  onClearCache,
  onClose,
}: SyncModalProps) {
  const [draft, setDraft] = useState<SyncConfig>(config);

  if (!open) return null;

  function applyAndSync() {
    onSaveConfig(draft);
    onSyncNow(draft);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">原仓库内容同步</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-hairline)',
              background: 'var(--bg-canvas)',
              fontSize: 13,
              lineHeight: 1.6,
            }}
          >
            <div>
              <strong>当前数据源：</strong>
              {syncState.sourceLabel}
            </div>
            <div style={{ color: 'var(--text-secondary)' }}>
              {syncState.lastSyncedAt
                ? `最近同步：${new Date(syncState.lastSyncedAt).toLocaleString('zh-CN')}（已缓存 ${syncState.syncedCount} 篇文档）`
                : '尚未在线同步，当前使用安装包内置离线快照。'}
            </div>
          </div>

          <div className="setting-group">
            <span className="setting-label">拉取线路（国内推荐使用 jsDelivr CDN）</span>
            <div className="segmented">
              {[
                { id: 'jsdelivr', label: 'jsDelivr CDN' },
                { id: 'github', label: 'GitHub 官方' },
                { id: 'custom', label: '自定义镜像' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`segmented-btn${draft.preset === item.id ? ' is-active' : ''}`}
                  onClick={() => setDraft({ ...draft, preset: item.id as SyncConfig['preset'] })}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field-grid">
            <div className="setting-group">
              <span className="setting-label">仓库所有者</span>
              <input
                className="text-field"
                value={draft.owner}
                onChange={(e) => setDraft({ ...draft, owner: e.target.value.trim() })}
              />
            </div>
            <div className="setting-group">
              <span className="setting-label">仓库名称</span>
              <input
                className="text-field"
                value={draft.repo}
                onChange={(e) => setDraft({ ...draft, repo: e.target.value.trim() })}
              />
            </div>
          </div>

          <div className="setting-group">
            <span className="setting-label">分支名称</span>
            <input
              className="text-field"
              value={draft.branch}
              onChange={(e) => setDraft({ ...draft, branch: e.target.value.trim() })}
            />
          </div>

          {draft.preset === 'custom' && (
            <div className="setting-group">
              <span className="setting-label">自定义 Raw 镜像前缀</span>
              <input
                className="text-field"
                value={draft.customMirrorPrefix}
                onChange={(e) => setDraft({ ...draft, customMirrorPrefix: e.target.value })}
                placeholder="例如：https://ghfast.top/https://raw.githubusercontent.com"
              />
            </div>
          )}

          {progressText && (
            <div style={{ fontSize: 12.5, color: 'var(--accent)' }}>{progressText}</div>
          )}
          {errorMessage && (
            <div style={{ fontSize: 12.5, color: '#b42318' }}>{errorMessage}</div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDraft(DEFAULT_SYNC_CONFIG)}
              >
                恢复默认原仓库
              </button>
              <button
                type="button"
                className="icon-btn"
                disabled={isSyncing}
                onClick={onClearCache}
              >
                <Trash2 size={13} />
                清除同步缓存
              </button>
            </div>
            <button
              type="button"
              className="icon-btn icon-btn--primary"
              disabled={isSyncing}
              onClick={applyAndSync}
            >
              <RefreshCw size={13} />
              {isSyncing ? '同步中…' : '保存并立即同步'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
