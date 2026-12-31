export interface StudyPost {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  category: string;
  metaNote: string;
  createdAt: string;
}

export interface SiteProfile {
  brandName: string;
  bio: string;
  footerText: string;
  avatarUrl: string;
  bannerLeftUrl: string;
  bannerRightUrl: string;
  logoUrl: string;
  useLogo: boolean;
  bgColor: string;
  textColor: string;
  showFooter: boolean;
  showCopyButton: boolean;
  bannerCompact: boolean;
  contactUrl?: string;
  shareUrl?: string;
}

export type HistoryAction = 'created' | 'updated' | 'deleted' | 'reordered' | 'settings';

export interface HistoryEntry {
  id: string;
  action: HistoryAction;
  title: string;
  url?: string;
  thumbnailUrl?: string;
  timestamp: string;
}

export interface PublicData {
  profile: SiteProfile;
  posts: StudyPost[];
  categories: string[];
}

export interface AdminStatus {
  needsSetup: boolean;
  envConfigured: boolean;
  authenticated: boolean;
  imgbbConfigured: boolean;
  githubConfigured: boolean;
  githubRepo: string;
  githubBranch: string;
}
