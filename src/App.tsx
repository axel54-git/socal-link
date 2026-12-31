import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { PublicStudyPage } from './components/PublicStudyPage';
import { DEFAULT_POSTS } from './data/defaultPosts';
import { subscribePublicFirebaseData } from './firebase';
import type { PublicData, SiteProfile, StudyPost } from './types';

const PUBLIC_CACHE_KEY = 'deshi_video_public_cache_v1';

interface CachedPublicData {
  profile?: Partial<SiteProfile>;
  posts?: StudyPost[];
}

function readPublicCache(): CachedPublicData | null {
  try {
    const raw = window.localStorage.getItem(PUBLIC_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as CachedPublicData;
    const validPosts =
      Array.isArray(obj.posts) &&
      obj.posts.every(
        (item) => item && typeof item.id === 'string' && typeof item.title === 'string'
      )
        ? obj.posts
        : undefined;
    const validProfile =
      obj.profile && typeof obj.profile === 'object' ? obj.profile : undefined;
    if (!validProfile && (!validPosts || validPosts.length === 0)) return null;
    return { profile: validProfile, posts: validPosts };
  } catch {
    return null;
  }
}

function writePublicCache(data: CachedPublicData): void {
  try {
    const existing = readPublicCache() ?? {};
    window.localStorage.setItem(
      PUBLIC_CACHE_KEY,
      JSON.stringify({
        profile: data.profile ? { ...existing.profile, ...data.profile } : existing.profile,
        posts: data.posts && data.posts.length > 0 ? data.posts : existing.posts,
      })
    );
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

const FALLBACK_PROFILE: SiteProfile = {
  brandName: 'Deshi Video',
  bio: 'সব প্রয়োজনীয় ভিডিও ক্লাস, পিডিএফ নোটস ও সাজেশন এখন এক জায়গায়। নিয়মিত পড়াশোনার সেরা রিসোর্স পেতে নিচের লিংকগুলো ভিজিট করুন।',
  footerText: 'Powered by Deshi Video',
  avatarUrl: '/src/assets/images/edu_avatar_1798686713839.jpg',
  bannerLeftUrl: '/src/assets/images/edu_banner_left_1798686714244.jpg',
  bannerRightUrl: '/src/assets/images/edu_banner_right_1798686715821.jpg',
  logoUrl: '/assets/aistudio/file_00000000e50c92118e04f6e5b0f80c31_6dbe70b8.png',
  useLogo: true,
  bgColor: '#ece9f6',
  textColor: '#191147',
  showFooter: true,
  showCopyButton: true,
  bannerCompact: false,
  contactUrl: 'https://t.me/Mim_ApuBot',
  shareUrl: 'https://t.me/Mim_ApuBot?start=ref',
};

const FALLBACK_CATEGORIES = [
  'গণিত ও বিজ্ঞান',
  'ইংরেজি',
  'আইসিটি',
  'সাধারণ জ্ঞান',
  'মডেল টেস্ট',
  'অন্যান্য',
];

function isAdminRoute(): boolean {
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  return path === '/admin' || window.location.hash.toLowerCase() === '#admin';
}

export default function App() {
  const [view, setView] = useState<'public' | 'admin'>(() =>
    isAdminRoute() ? 'admin' : 'public'
  );
  // Session token kept strictly in JS/React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const initialCacheRef = useRef<CachedPublicData | null>(null);
  if (initialCacheRef.current === null && typeof window !== 'undefined') {
    initialCacheRef.current = readPublicCache() ?? {};
  }
  const hasInitialCache = Boolean(
    initialCacheRef.current?.profile ||
      (initialCacheRef.current?.posts && initialCacheRef.current.posts.length > 0)
  );

  const [profile, setProfile] = useState<SiteProfile>(() => ({
    ...FALLBACK_PROFILE,
    ...(initialCacheRef.current?.profile ?? {}),
  }));
  const [posts, setPosts] = useState<StudyPost[]>(() =>
    initialCacheRef.current?.posts && initialCacheRef.current.posts.length > 0
      ? initialCacheRef.current.posts
      : DEFAULT_POSTS
  );
  const [categories, setCategories] = useState<string[]>(FALLBACK_CATEGORIES);
  // Show a soft skeleton only on a brand-new uncached visit until Firebase answers
  const [loading, setLoading] = useState(!hasInitialCache);
  const [error, setError] = useState<string | null>(null);

  const fbPostsReceivedRef = useRef(false);
  const fbProfileReceivedRef = useRef(false);

  useEffect(() => {
    function syncRoute(): void {
      setView(isAdminRoute() ? 'admin' : 'public');
    }
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let postsDone = false;
    let profileDone = false;

    const finishLoadingIfReady = () => {
      if (!cancelled && postsDone && profileDone) {
        setLoading(false);
      }
    };

    // Safety fallback so a slow or blocked network never traps the user on a skeleton
    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) setLoading(false);
    }, 2200);

    // Subscribe to live Firebase Realtime Database updates FIRST (primary source of truth)
    const unsubscribe = subscribePublicFirebaseData({
      onPosts: (livePosts) => {
        fbPostsReceivedRef.current = true;
        if (!cancelled) {
          setPosts(livePosts);
          writePublicCache({ posts: livePosts });
        }
      },
      onProfile: (liveProfile) => {
        fbProfileReceivedRef.current = true;
        if (!cancelled) {
          setProfile((prev) => {
            const merged = { ...prev, ...liveProfile };
            writePublicCache({ profile: merged });
            return merged;
          });
        }
      },
      onPostsSettled: () => {
        postsDone = true;
        finishLoadingIfReady();
      },
      onProfileSettled: () => {
        profileDone = true;
        finishLoadingIfReady();
      },
    });

    // Only use /api/public as a fallback when Firebase has not supplied data (never overwrite Firebase)
    async function loadPublicFallback(): Promise<void> {
      setError(null);
      try {
        const res = await fetch('/api/public');
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          return;
        }
        const data = (await res.json()) as PublicData;
        if (cancelled) return;
        if (data.profile && !fbProfileReceivedRef.current && !hasInitialCache) {
          setProfile((prev) => ({ ...prev, ...data.profile }));
        }
        if (
          Array.isArray(data.posts) &&
          data.posts.length > 0 &&
          !fbPostsReceivedRef.current &&
          !hasInitialCache
        ) {
          setPosts(data.posts);
        }
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          setCategories(data.categories);
        }
      } catch {
        // Silently rely on Firebase / cached data when backend API is absent
      }
    }
    void loadPublicFallback();

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      unsubscribe();
    };
  }, [hasInitialCache]);

  const navigate = useCallback((next: 'public' | 'admin', updateUrl = true) => {
    if (updateUrl) {
      const targetPath = next === 'admin' ? '/admin' : '/';
      if (window.location.pathname !== targetPath || window.location.hash) {
        window.history.pushState(null, '', targetPath);
      }
    }
    setView(next);
    window.scrollTo({ top: 0 });
  }, []);

  const handleDataChange = useCallback(
    (next: { profile?: SiteProfile; posts?: StudyPost[] }) => {
      if (next.profile) {
        fbProfileReceivedRef.current = true;
        setProfile(next.profile);
        writePublicCache({ profile: next.profile });
      }
      if (next.posts) {
        fbPostsReceivedRef.current = true;
        setPosts(next.posts);
        writePublicCache({ posts: next.posts });
      }
    },
    []
  );

  if (view === 'admin') {
    return (
      <AdminPanel
        token={adminToken}
        onSetToken={setAdminToken}
        profile={profile}
        posts={posts}
        categories={categories}
        onDataChange={handleDataChange}
        onBackToPublic={() => navigate('public')}
      />
    );
  }

  return (
    <PublicStudyPage
      profile={profile}
      posts={posts}
      loading={loading}
      error={error}
      onOpenAdmin={() => navigate('admin', false)}
    />
  );
}
