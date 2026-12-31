import { useCallback, useEffect, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { PublicStudyPage } from './components/PublicStudyPage';
import { DEFAULT_POSTS } from './data/defaultPosts';
import { subscribePublicFirebaseData } from './firebase';
import type { PublicData, SiteProfile, StudyPost } from './types';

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

  const [profile, setProfile] = useState<SiteProfile>(FALLBACK_PROFILE);
  const [posts, setPosts] = useState<StudyPost[]>(DEFAULT_POSTS);
  const [categories, setCategories] = useState<string[]>(FALLBACK_CATEGORIES);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    async function loadPublic(): Promise<void> {
      setError(null);
      try {
        const res = await fetch('/api/public');
        const contentType = res.headers.get('content-type') || '';
        // On static hosts (Cloudflare Pages / Vercel), /api/public is unavailable or returns HTML.
        if (!res.ok || !contentType.includes('application/json')) {
          return;
        }
        const data = (await res.json()) as PublicData;
        if (!cancelled) {
          if (data.profile) setProfile((prev) => ({ ...prev, ...data.profile }));
          if (Array.isArray(data.posts) && data.posts.length > 0) setPosts(data.posts);
          if (Array.isArray(data.categories) && data.categories.length > 0) {
            setCategories(data.categories);
          }
        }
      } catch {
        // Silently keep DEFAULT_POSTS + live Firebase data when backend API is absent
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadPublic();

    // Subscribe to live Firebase Realtime Database updates when available
    const unsubscribe = subscribePublicFirebaseData({
      onPosts: (livePosts) => {
        if (!cancelled) setPosts(livePosts);
      },
      onProfile: (liveProfile) => {
        if (!cancelled) {
          setProfile((prev) => ({ ...prev, ...liveProfile }));
        }
      },
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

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
      if (next.profile) setProfile(next.profile);
      if (next.posts) setPosts(next.posts);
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
