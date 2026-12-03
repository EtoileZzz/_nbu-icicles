export interface CourseOffering {
  major: string;
  semester: string;
  credits: string;
  requirement: string;
  resources: string;
}

export interface MajorInfo {
  name: string;
  college: string;
}

export interface DocPage {
  path: string;
  title: string;
  channel: string;
  isCourse: boolean;
  category?: string;
  offerings?: CourseOffering[];
  excerpt: string;
  body: string;
  syncedAt?: string;
}

export interface RepoSnapshot {
  generatedAt: string;
  upstream: {
    owner: string;
    repo: string;
    branch: string;
  };
  majors: Record<string, MajorInfo>;
  documents: DocPage[];
  assets: string[];
}

export type ThemeMode = 'paper' | 'light' | 'ink';
export type FontFamilyMode = 'serif' | 'sans';
export type ContentWidthMode = 'narrow' | 'standard' | 'wide';

export interface ReaderSettings {
  theme: ThemeMode;
  fontFamily: FontFamilyMode;
  fontSize: number;
  lineHeight: number;
  contentWidth: ContentWidthMode;
  focusMode: boolean;
}

export interface ReadingHistoryItem {
  path: string;
  title: string;
  channel: string;
  visitedAt: string;
}

export type SourcePreset = 'jsdelivr' | 'github' | 'custom';

export interface SyncConfig {
  preset: SourcePreset;
  owner: string;
  repo: string;
  branch: string;
  customMirrorPrefix: string;
}

export interface SyncState {
  lastSyncedAt: string | null;
  syncedCount: number;
  sourceLabel: string;
}

export interface TocHeading {
  id: string;
  text: string;
  level: number;
}
