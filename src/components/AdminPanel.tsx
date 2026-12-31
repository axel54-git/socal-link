import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Clock,
  CloudUpload,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  ImagePlus,
  KeyRound,
  LogOut,
  Pencil,
  PlusCircle,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  checkFirebaseConnection,
  clearHistoryInFirebase,
  syncAllToFirebase,
  syncHistoryToFirebase,
  syncPostsToFirebase,
  syncProfileToFirebase,
} from '../firebase';
import type { AdminStatus, HistoryAction, HistoryEntry, SiteProfile, StudyPost } from '../types';
import { fileToDataUrl, getSafeHref } from '../utils';
import { ImageWithFallback } from './ImageWithFallback';

interface AdminPanelProps {
  token: string | null;
  onSetToken: (token: string | null) => void;
  profile: SiteProfile;
  posts: StudyPost[];
  categories: string[];
  onDataChange: (next: { profile?: SiteProfile; posts?: StudyPost[] }) => void;
  onBackToPublic: () => void;
}

type AdminTab = 'post' | 'history' | 'settings';

const BG_PRESETS = [
  { label: 'ল্যাভেন্ডার', color: '#ece9f6' },
  { label: 'হালকা সাদা', color: '#f7f7fb' },
  { label: 'আকাশি', color: '#eaf1f8' },
  { label: 'মিন্ট', color: '#e9f4f0' },
  { label: 'হালকা গোলাপি', color: '#f7ecf1' },
];

const TEXT_PRESETS = [
  { label: 'ইন্ডিগো', color: '#191147' },
  { label: 'কালো', color: '#111827' },
  { label: 'নেভি', color: '#0f2544' },
  { label: 'মেরুন', color: '#451226' },
];

function getHistoryLabel(action: HistoryAction): { text: string; tone: string } {
  switch (action) {
    case 'created':
      return { text: 'নতুন পোস্ট', tone: 'text-[#166534]' };
    case 'updated':
      return { text: 'আপডেট হয়েছে', tone: 'text-[#1d4ed8]' };
    case 'deleted':
      return { text: 'মুছে ফেলা হয়েছে', tone: 'text-[#991b2e]' };
    case 'reordered':
      return { text: 'ক্রম বদল', tone: 'text-[#6d28d9]' };
    case 'settings':
      return { text: 'সেটিংস পরিবর্তন', tone: 'text-[#4b4372]' };
  }
}

function formatBanglaTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('bn-BD', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function AdminPanel({
  token,
  onSetToken,
  profile,
  posts,
  categories,
  onDataChange,
  onBackToPublic,
}: AdminPanelProps) {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Auth form state
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard navigation & notices
  const [activeTab, setActiveTab] = useState<AdminTab>('post');
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  // History log state
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  // Firebase live check state
  const [fbState, setFbState] = useState<{
    checked: boolean;
    connected: boolean;
    projectId: string;
    error?: string;
  }>({ checked: false, connected: false, projectId: 'mimapu-ace97' });
  const [fbSyncing, setFbSyncing] = useState(false);
  const [ghPushing, setGhPushing] = useState(false);
  const [ghLastCommitUrl, setGhLastCommitUrl] = useState<string | null>(null);

  // Post form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [postTitle, setPostTitle] = useState('');
  const [postUrl, setPostUrl] = useState('');
  const [postCategory, setPostCategory] = useState(categories[0] || 'গণিত ও বিজ্ঞান');
  const [postMetaNote, setPostMetaNote] = useState('');
  const [postThumb, setPostThumb] = useState('');
  const [lastUploadProvider, setLastUploadProvider] = useState<'imgbb' | 'local' | null>(null);
  const [postUploading, setPostUploading] = useState(false);
  const [postSaving, setPostSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedUrlKey, setCopiedUrlKey] = useState<string | null>(null);
  const postFileInputRef = useRef<HTMLInputElement>(null);

  // Full profile/settings form state
  const [brandName, setBrandName] = useState(profile.brandName);
  const [bio, setBio] = useState(profile.bio);
  const [footerText, setFooterText] = useState(profile.footerText);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [bannerLeftUrl, setBannerLeftUrl] = useState(profile.bannerLeftUrl);
  const [bannerRightUrl, setBannerRightUrl] = useState(profile.bannerRightUrl);
  const [logoUrl, setLogoUrl] = useState(profile.logoUrl);
  const [useLogo, setUseLogo] = useState(profile.useLogo !== false);
  const [bgColor, setBgColor] = useState(profile.bgColor || '#ece9f6');
  const [textColor, setTextColor] = useState(profile.textColor || '#191147');
  const [showFooter, setShowFooter] = useState(profile.showFooter !== false);
  const [showCopyButton, setShowCopyButton] = useState(profile.showCopyButton !== false);
  const [bannerCompact, setBannerCompact] = useState(Boolean(profile.bannerCompact));
  const [contactUrl, setContactUrl] = useState(profile.contactUrl || 'https://t.me/Mim_ApuBot');
  const [shareUrl, setShareUrl] = useState(profile.shareUrl || 'https://t.me/Mim_ApuBot?start=ref');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileUploadingSlot, setProfileUploadingSlot] = useState<
    'logo' | 'avatar' | 'bannerLeft' | 'bannerRight' | null
  >(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    setBrandName(profile.brandName);
    setBio(profile.bio);
    setFooterText(profile.footerText);
    setAvatarUrl(profile.avatarUrl);
    setBannerLeftUrl(profile.bannerLeftUrl);
    setBannerRightUrl(profile.bannerRightUrl);
    setLogoUrl(profile.logoUrl);
    setUseLogo(profile.useLogo !== false);
    setBgColor(profile.bgColor || '#ece9f6');
    setTextColor(profile.textColor || '#191147');
    setShowFooter(profile.showFooter !== false);
    setShowCopyButton(profile.showCopyButton !== false);
    setBannerCompact(Boolean(profile.bannerCompact));
    setContactUrl(profile.contactUrl || 'https://t.me/Mim_ApuBot');
    setShareUrl(profile.shareUrl || 'https://t.me/Mim_ApuBot?start=ref');
  }, [profile]);

  useEffect(() => {
    let cancelled = false;
    async function fetchStatus(): Promise<void> {
      setStatusLoading(true);
      setStatusError(null);
      try {
        const res = await fetch('/api/admin/status', {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error(
            'এই স্ট্যাটিক হোস্টিংয়ে (Cloudflare / Vercel) ব্যাকএন্ড সার্ভার চালু নেই, তাই এখান থেকে অ্যাডমিন প্যানেল লগইন করা যাচ্ছে না। মূল অ্যাপের অ্যাডমিন প্যানেল থেকে পরিবর্তন করে Firebase-এ সিঙ্ক করলেই লাইভ সাইটে আপডেট হয়ে যাবে।'
          );
        }
        if (!res.ok) throw new Error('অ্যাডমিন স্ট্যাটাস লোড করা যায়নি।');
        const data = (await res.json()) as AdminStatus;
        if (!cancelled) {
          setStatus(data);
          if (token && !data.authenticated) {
            onSetToken(null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setStatusError(
            err instanceof Error ? err.message : 'সার্ভারের সাথে সংযোগ করা যায়নি।'
          );
        }
      } finally {
        if (!cancelled) setStatusLoading(false);
      }
    }
    void fetchStatus();
    return () => {
      cancelled = true;
    };
  }, [token, onSetToken]);

  const isAuthenticated = Boolean(token && status?.authenticated);

  // Load history and check Firebase once signed in
  useEffect(() => {
    if (!isAuthenticated || !token) return;
    let cancelled = false;

    async function loadAdminExtras(): Promise<void> {
      try {
        const res = await fetch('/api/admin/history', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { history?: HistoryEntry[] };
          if (!cancelled && Array.isArray(data.history)) {
            setHistory(data.history);
          }
        }
      } catch {
        // Ignore history fetch errors
      }
      const check = await checkFirebaseConnection();
      if (!cancelled) {
        setFbState({ checked: true, ...check });
      }
    }

    void loadAdminExtras();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, token]);

  const filteredPosts = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.url.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [posts, historySearch]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) =>
        h.title.toLowerCase().includes(q) || (h.url && h.url.toLowerCase().includes(q))
    );
  }, [history, historySearch]);

  function flash(type: 'ok' | 'error', text: string): void {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  async function handleCopyText(key: string, value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedUrlKey(key);
      window.setTimeout(() => setCopiedUrlKey((k) => (k === key ? null : k)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  }

  function resetPostForm(): void {
    setEditingId(null);
    setPostTitle('');
    setPostUrl('');
    setPostCategory(categories[0] || 'গণিত ও বিজ্ঞান');
    setPostMetaNote('');
    setPostThumb('');
    setLastUploadProvider(null);
    if (postFileInputRef.current) postFileInputRef.current.value = '';
  }

  async function uploadImageFile(
    file: File
  ): Promise<{ url: string; provider: 'imgbb' | 'local' }> {
    if (!token) throw new Error('অনুগ্রহ করে আবার লগইন করুন।');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      throw new Error('শুধুমাত্র PNG, JPG অথবা WebP ছবি আপলোড করা যাবে।');
    }
    if (file.size > 2 * 1024 * 1024) {
      throw new Error('ছবির সাইজ ২ মেগাবাইটের (2 MB) কম হতে হবে।');
    }
    const dataUrl = await fileToDataUrl(file);
    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ dataUrl }),
    });
    const body = (await res.json()) as {
      url?: string;
      provider?: 'imgbb' | 'local';
      error?: string;
    };
    if (res.status === 401) {
      onSetToken(null);
      throw new Error('সেশন শেষ হয়ে গেছে। আবার লগইন করুন।');
    }
    if (!res.ok || !body.url) {
      throw new Error(body.error || 'ছবি আপলোড করা যায়নি।');
    }
    return { url: body.url, provider: body.provider === 'imgbb' ? 'imgbb' : 'local' };
  }

  async function handlePostImageChange(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    if (!file) return;
    setPostUploading(true);
    setNotice(null);
    try {
      const result = await uploadImageFile(file);
      setPostThumb(result.url);
      setLastUploadProvider(result.provider);
      flash(
        'ok',
        result.provider === 'imgbb'
          ? 'ছবিটি ImgBB-তে হোস্ট হয়ে লিংক যুক্ত হয়েছে।'
          : 'ছবিটি আপলোড হয়েছে। ImgBB হোস্টিংয়ের জন্য Settings → Secrets-এ IMGBB_API_KEY সেট করুন।'
      );
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'ছবি আপলোড ব্যর্থ হয়েছে।');
    } finally {
      setPostUploading(false);
    }
  }

  async function handleProfileImageChange(
    slot: 'logo' | 'avatar' | 'bannerLeft' | 'bannerRight',
    e: ChangeEvent<HTMLInputElement>
  ): Promise<void> {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileUploadingSlot(slot);
    setNotice(null);
    try {
      const result = await uploadImageFile(file);
      if (slot === 'logo') setLogoUrl(result.url);
      if (slot === 'avatar') setAvatarUrl(result.url);
      if (slot === 'bannerLeft') setBannerLeftUrl(result.url);
      if (slot === 'bannerRight') setBannerRightUrl(result.url);
      flash(
        'ok',
        result.provider === 'imgbb'
          ? 'ছবিটি ImgBB-তে হোস্ট হয়েছে। প্রয়োগ করতে নিচের সেভ বাটনে ক্লিক করুন।'
          : 'ছবি আপলোড হয়েছে। প্রয়োগ করতে নিচের সেভ বাটনে ক্লিক করুন।'
      );
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'ছবি আপলোড ব্যর্থ হয়েছে।');
    } finally {
      setProfileUploadingSlot(null);
      e.target.value = '';
    }
  }

  async function handleAuthSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!status) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      const endpoint = status.needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const payload = status.needsSetup
        ? { password, confirmPassword }
        : { password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setAuthError(
          'ব্যাকএন্ড সার্ভার পাওয়া যায়নি। Cloudflare/Vercel স্ট্যাটিক সাইটে সার্ভার-লগইন কাজ করে না।'
        );
        return;
      }
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'লগইন করা যায়নি।');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onSetToken(data.token);
      setStatus((prev) =>
        prev ? { ...prev, needsSetup: false, authenticated: true } : prev
      );
    } catch {
      setAuthError('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে।');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout(): Promise<void> {
    if (token) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore errors on logout
      }
    }
    onSetToken(null);
    resetPostForm();
  }

  async function handleSavePost(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!token) return;
    setNotice(null);

    if (!postTitle.trim()) {
      flash('error', 'অনুগ্রহ করে পোস্টের টাইটেল লিখুন।');
      return;
    }
    if (!getSafeHref(postUrl)) {
      flash('error', 'সঠিক লিংক দিন (https:// অথবা http:// দিয়ে শুরু হতে হবে)।');
      return;
    }

    setPostSaving(true);
    try {
      const endpoint = editingId ? `/api/admin/posts/${editingId}` : '/api/admin/posts';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: postTitle.trim(),
          url: postUrl.trim(),
          thumbnailUrl: postThumb.trim(),
          category: postCategory,
          metaNote: postMetaNote.trim(),
        }),
      });
      const body = (await res.json()) as {
        posts?: StudyPost[];
        history?: HistoryEntry[];
        error?: string;
      };
      if (res.status === 401) {
        onSetToken(null);
        return;
      }
      if (!res.ok || !body.posts) {
        flash('error', body.error || 'পোস্ট সংরক্ষণ করা যায়নি।');
        return;
      }
      onDataChange({ posts: body.posts });
      if (body.history) setHistory(body.history);

      // Sync to Firebase RTDB in the background
      void syncPostsToFirebase(body.posts);
      if (body.history) void syncHistoryToFirebase(body.history);

      flash(
        'ok',
        editingId
          ? 'পোস্টটি আপডেট হয়ে হিস্ট্রিতে জমা হয়েছে।'
          : 'নতুন পোস্ট প্রকাশিত হয়ে হিস্ট্রিতে জমা হয়েছে।'
      );
      resetPostForm();
    } catch {
      flash('error', 'নেটওয়ার্ক সমস্যার কারণে পোস্ট সেভ করা যায়নি।');
    } finally {
      setPostSaving(false);
    }
  }

  function startEditPost(post: StudyPost): void {
    setEditingId(post.id);
    setPostTitle(post.title);
    setPostUrl(post.url);
    setPostCategory(post.category);
    setPostMetaNote(post.metaNote);
    setPostThumb(post.thumbnailUrl);
    setLastUploadProvider(null);
    setActiveTab('post');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleDeletePost(id: string): Promise<void> {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/posts/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = (await res.json()) as {
        posts?: StudyPost[];
        history?: HistoryEntry[];
        error?: string;
      };
      if (res.status === 401) {
        onSetToken(null);
        return;
      }
      if (!res.ok || !body.posts) {
        flash('error', body.error || 'পোস্ট মুছে ফেলা যায়নি।');
        return;
      }
      onDataChange({ posts: body.posts });
      if (body.history) setHistory(body.history);
      setConfirmDeleteId(null);
      if (editingId === id) resetPostForm();

      void syncPostsToFirebase(body.posts);
      if (body.history) void syncHistoryToFirebase(body.history);
      flash('ok', 'পোস্টটি মুছে ফেলা হয়েছে।');
    } catch {
      flash('error', 'পোস্ট মুছতে সমস্যা হয়েছে।');
    }
  }

  async function handleMovePost(index: number, direction: -1 | 1): Promise<void> {
    if (!token) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= posts.length) return;
    const nextOrder = posts.map((p) => p.id);
    const temp = nextOrder[index];
    nextOrder[index] = nextOrder[targetIndex];
    nextOrder[targetIndex] = temp;

    try {
      const res = await fetch('/api/admin/posts/reorder', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ order: nextOrder }),
      });
      const body = (await res.json()) as {
        posts?: StudyPost[];
        history?: HistoryEntry[];
        error?: string;
      };
      if (res.status === 401) {
        onSetToken(null);
        return;
      }
      if (!res.ok || !body.posts) {
        flash('error', body.error || 'ক্রম পরিবর্তন করা যায়নি।');
        return;
      }
      onDataChange({ posts: body.posts });
      if (body.history) setHistory(body.history);

      void syncPostsToFirebase(body.posts);
      if (body.history) void syncHistoryToFirebase(body.history);
    } catch {
      flash('error', 'ক্রম পরিবর্তন করতে সমস্যা হয়েছে।');
    }
  }

  async function handleClearHistory(): Promise<void> {
    if (!token) return;
    try {
      const res = await fetch('/api/admin/history', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onSetToken(null);
        return;
      }
      if (!res.ok) {
        flash('error', 'হিস্ট্রি পরিষ্কার করা যায়নি।');
        return;
      }
      setHistory([]);
      setConfirmClearHistory(false);
      void clearHistoryInFirebase();
      flash('ok', 'অ্যাক্টিভিটি হিস্ট্রি পরিষ্কার করা হয়েছে।');
    } catch {
      flash('error', 'হিস্ট্রি পরিষ্কার করতে সমস্যা হয়েছে।');
    }
  }

  async function handleSaveProfile(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!token) return;
    setProfileSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          brandName: brandName.trim(),
          bio: bio.trim(),
          footerText: footerText.trim(),
          avatarUrl: avatarUrl.trim(),
          bannerLeftUrl: bannerLeftUrl.trim(),
          bannerRightUrl: bannerRightUrl.trim(),
          logoUrl: logoUrl.trim(),
          useLogo,
          bgColor,
          textColor,
          showFooter,
          showCopyButton,
          bannerCompact,
          contactUrl: contactUrl.trim(),
          shareUrl: shareUrl.trim(),
        }),
      });
      const body = (await res.json()) as {
        profile?: SiteProfile;
        history?: HistoryEntry[];
        error?: string;
      };
      if (res.status === 401) {
        onSetToken(null);
        return;
      }
      if (!res.ok || !body.profile) {
        flash('error', body.error || 'সেটিংস সেভ করা যায়নি।');
        return;
      }
      onDataChange({ profile: body.profile });
      if (body.history) setHistory(body.history);

      void syncProfileToFirebase(body.profile);
      if (body.history) void syncHistoryToFirebase(body.history);
      flash('ok', 'পুরো ওয়েবসাইটের সেটিংস সফলভাবে আপডেট হয়েছে।');
    } catch {
      flash('error', 'সেটিংস আপডেট করতে সমস্যা হয়েছে।');
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleManualFirebaseSync(): Promise<void> {
    setFbSyncing(true);
    setNotice(null);
    const result = await syncAllToFirebase({ profile, posts, history });
    if (result.ok) {
      setFbState({ checked: true, connected: true, projectId: 'mimapu-ace97' });
      flash('ok', 'সব পোস্ট, সেটিংস ও হিস্ট্রি Firebase-এ সফলভাবে সিঙ্ক হয়েছে।');
    } else {
      setFbState({
        checked: true,
        connected: false,
        projectId: 'mimapu-ace97',
        error: result.error,
      });
      flash(
        'error',
        `Firebase সিঙ্ক হয়নি: ${result.error || 'Realtime Database রুলস চেক করুন।'}`
      );
    }
    setFbSyncing(false);
  }

  async function handleGithubPush(): Promise<void> {
    if (!token) return;
    setGhPushing(true);
    setNotice(null);
    setGhLastCommitUrl(null);
    try {
      const res = await fetch('/api/admin/github/push', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = (await res.json()) as {
        ok?: boolean;
        fileCount?: number;
        repo?: string;
        commitUrl?: string;
        history?: HistoryEntry[];
        error?: string;
      };
      if (res.status === 401) {
        onSetToken(null);
        return;
      }
      if (!res.ok || !body.ok) {
        flash('error', body.error || 'GitHub-এ পুশ করা যায়নি।');
        return;
      }
      if (body.history) setHistory(body.history);
      if (body.commitUrl) setGhLastCommitUrl(body.commitUrl);
      flash('ok', `সফলভাবে ${body.fileCount ?? 0}টি ফাইল ${body.repo ?? 'GitHub'}-এ পুশ হয়েছে।`);
    } catch {
      flash('error', 'সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে।');
    } finally {
      setGhPushing(false);
    }
  }

  async function handleChangePassword(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!token) return;
    setPwSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      const body = (await res.json()) as { token?: string; error?: string };
      if (res.status === 401 && body.error?.includes('লগইন')) {
        onSetToken(null);
        return;
      }
      if (!res.ok) {
        flash('error', body.error || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।');
        return;
      }
      if (body.token) onSetToken(body.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      flash('ok', 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে এবং আগের সেশন বাতিল করা হয়েছে।');
    } catch {
      flash('error', 'পাসওয়ার্ড পরিবর্তন করতে সমস্যা হয়েছে।');
    } finally {
      setPwSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#e1dcef] pb-20">
      {/* Top Bar Contract */}
      <header className="sticky top-0 z-20 border-b border-[#b9b0d4]/70 bg-[#ece9f6]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[920px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onBackToPublic}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13.5px] font-semibold text-[#191147] transition-colors hover:text-[#3a2a87] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23185b]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>পাবলিক পেজ</span>
          </button>

          <span
            className="truncate text-[15px] font-bold tracking-tight text-[#191147]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {profile.brandName} Admin
          </span>

          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#191147]/25 px-3 py-1.5 text-[12.5px] font-semibold text-[#191147] transition-colors hover:bg-[#191147] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23185b]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>লগআউট</span>
            </button>
          ) : (
            <span className="w-[70px] shrink-0" aria-hidden="true" />
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[920px] px-4 pt-6 sm:px-6 sm:pt-8">
        {statusLoading ? (
          <div className="mx-auto max-w-[420px] rounded-2xl border border-[#b9b0d4]/60 bg-[#f5f3fb] p-8 text-center">
            <p className="text-[14px] text-[#4b4372]">নিরাপত্তা যাচাই করা হচ্ছে...</p>
          </div>
        ) : statusError ? (
          <div className="mx-auto max-w-[420px] rounded-2xl border border-[#d6a3ae] bg-[#fdf2f4] p-8 text-center">
            <p className="text-[14px] font-medium text-[#7b2336]">{statusError}</p>
          </div>
        ) : !isAuthenticated ? (
          <div className="mx-auto max-w-[420px] rounded-2xl border border-[#b9b0d4]/70 bg-[#f5f3fb] p-6 shadow-[0_14px_40px_-24px_rgba(25,17,71,0.3)] sm:p-8">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#23185b] text-white">
              {status?.needsSetup ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <KeyRound className="h-5 w-5" />
              )}
            </div>

            <h1 className="mt-4 text-[22px] font-bold leading-tight text-[#191147]">
              {status?.needsSetup ? 'অ্যাডমিন পাসওয়ার্ড সেটআপ করুন' : 'অ্যাডমিন লগইন'}
            </h1>

            <p className="mt-2 text-[13.5px] leading-relaxed text-[#4b4372]">
              {status?.needsSetup
                ? 'প্রথমবার প্রবেশ করতে একটি শক্তিশালী পাসওয়ার্ড (অন্তত ৮ অক্ষর) নির্ধারণ করুন। এটি সার্ভারে এনক্রিপ্টেড হ্যাশ হিসেবে নিরাপদে সংরক্ষিত থাকবে।'
                : 'পোস্ট করা, হিস্ট্রি দেখা ও পুরো ওয়েবসাইট ম্যানেজ করতে পাসওয়ার্ড দিন।'}
            </p>

            <form onSubmit={(e) => void handleAuthSubmit(e)} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="admin-password"
                  className="mb-1.5 block text-[13.5px] font-medium text-[#191147]"
                >
                  {status?.needsSetup ? 'নতুন পাসওয়ার্ড' : 'পাসওয়ার্ড'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      status?.needsSetup ? 'অন্তত ৮ অক্ষরের পাসওয়ার্ড লিখুন' : 'পাসওয়ার্ড লিখুন'
                    }
                    autoComplete={status?.needsSetup ? 'new-password' : 'current-password'}
                    required
                    minLength={status?.needsSetup ? 8 : 1}
                    className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2.5 pr-11 text-[14.5px] text-[#191147] placeholder-[#7a7199] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#5b5280] hover:text-[#191147]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {status?.needsSetup && (
                <div>
                  <label
                    htmlFor="admin-confirm-password"
                    className="mb-1.5 block text-[13.5px] font-medium text-[#191147]"
                  >
                    পাসওয়ার্ড নিশ্চিত করুন
                  </label>
                  <input
                    id="admin-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="একই পাসওয়ার্ড আবার লিখুন"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2.5 text-[14.5px] text-[#191147] placeholder-[#7a7199] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                  />
                </div>
              )}

              {authError && (
                <p
                  role="alert"
                  className="rounded-lg border border-[#dfb0ba] bg-[#fdf2f4] px-3.5 py-2.5 text-[13.5px] font-medium text-[#7b2336]"
                >
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-lg bg-[#23185b] px-4 py-2.5 text-[14.5px] font-semibold text-white transition-colors hover:bg-[#322477] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {authBusy
                  ? 'যাচাই করা হচ্ছে...'
                  : status?.needsSetup
                    ? 'পাসওয়ার্ড সেট করুন ও প্রবেশ করুন'
                    : 'লগইন করুন'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Dedicated 3-Menu Navigation Bar: পোস্ট করুন | হিস্ট্রি | সেটিংস */}
            <nav
              aria-label="অ্যাডমিন মেনু"
              className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#dcd6ec] p-1.5"
            >
              {(
                [
                  { id: 'post', label: editingId ? 'এডিট করুন' : 'পোস্ট করুন', icon: PlusCircle },
                  { id: 'history', label: `হিস্ট্রি (${posts.length})`, icon: History },
                  { id: 'settings', label: 'সেটিংস', icon: Settings },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-2.5 text-[13px] font-semibold transition-colors sm:text-[14px] ${
                      active
                        ? 'bg-[#23185b] text-white shadow-sm'
                        : 'text-[#393061] hover:bg-white/60 hover:text-[#191147]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {notice && (
              <div
                role="status"
                className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13.5px] font-medium ${
                  notice.type === 'ok'
                    ? 'bg-[#e7f4ec] text-[#175c33]'
                    : 'bg-[#fdf2f4] text-[#7b2336]'
                }`}
              >
                {notice.type === 'ok' && <Check className="h-4 w-4 shrink-0" />}
                <span>{notice.text}</span>
              </div>
            )}

            {/* MENU 1: পোস্ট করুন */}
            {activeTab === 'post' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <section className="lg:col-span-7">
                  <div className="rounded-2xl border border-[#b9b0d4]/70 bg-[#f5f3fb] p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-[19px] font-bold text-[#191147]">
                        {editingId ? 'পোস্ট সম্পাদনা করুন' : 'নতুন পোস্ট তৈরি করুন'}
                      </h2>
                      {editingId && (
                        <button
                          type="button"
                          onClick={resetPostForm}
                          className="inline-flex items-center gap-1 text-[13px] font-medium text-[#5b5280] hover:text-[#191147]"
                        >
                          <X className="h-3.5 w-3.5" />
                          বাতিল
                        </button>
                      )}
                    </div>

                    <form onSubmit={(e) => void handleSavePost(e)} className="mt-4 space-y-4">
                      {/* Image Upload via Server ImgBB Proxy */}
                      <div>
                        <span className="mb-1.5 block text-[13.5px] font-medium text-[#191147]">
                          ছবি আপলোড (সরাসরি ImgBB হোস্টিং)
                        </span>
                        <div className="flex items-start gap-3.5">
                          <div className="h-[78px] w-[78px] shrink-0 overflow-hidden rounded-lg border border-[#b9b0d4] bg-[#ece9f6]">
                            <ImageWithFallback
                              src={postThumb}
                              alt="ছবির প্রিভিউ"
                              category={postCategory}
                              className="h-full w-full object-cover"
                            />
                          </div>

                          <div className="min-w-0 flex-1 space-y-2">
                            <input
                              ref={postFileInputRef}
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => void handlePostImageChange(e)}
                              className="hidden"
                              id="post-image-upload"
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <label
                                htmlFor="post-image-upload"
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#191147]/25 bg-white px-3.5 py-2 text-[13px] font-semibold text-[#191147] transition-colors hover:bg-[#ece9f6]"
                              >
                                <ImagePlus className="h-4 w-4" />
                                <span>{postUploading ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড করুন'}</span>
                              </label>
                              {postThumb && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPostThumb('');
                                    setLastUploadProvider(null);
                                  }}
                                  className="text-[12.5px] font-medium text-[#7b2336] hover:underline"
                                >
                                  সরিয়ে ফেলুন
                                </button>
                              )}
                            </div>

                            <input
                              type="text"
                              value={postThumb}
                              onChange={(e) => setPostThumb(e.target.value)}
                              placeholder="অথবা ছবির সরাসরি লিংক (https://...) পেস্ট করুন"
                              className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3 py-1.5 text-[12.5px] text-[#191147] placeholder-[#7a7199] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                            />

                            {postThumb && lastUploadProvider && (
                              <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#4b4372]">
                                <span>
                                  {lastUploadProvider === 'imgbb'
                                    ? 'ImgBB-তে হোস্ট হয়েছে'
                                    : 'সার্ভারে সংরক্ষিত হয়েছে (IMGBB_API_KEY সেট করা নেই)'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyText('thumb', postThumb)}
                                  className="inline-flex items-center gap-1 font-semibold text-[#23185b] hover:underline"
                                >
                                  <Copy className="h-3 w-3" />
                                  {copiedUrlKey === 'thumb' ? 'কপি হয়েছে' : 'লিংক কপি'}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Title */}
                      <div>
                        <label
                          htmlFor="post-title"
                          className="mb-1.5 block text-[13.5px] font-medium text-[#191147]"
                        >
                          টাইটেল
                        </label>
                        <textarea
                          id="post-title"
                          rows={2}
                          value={postTitle}
                          onChange={(e) => setPostTitle(e.target.value)}
                          placeholder="যেমন: জ্যামিতি ও ত্রিকোণমিতি সম্পূর্ণ ভিডিও ক্লাস"
                          required
                          maxLength={180}
                          className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2.5 text-[14.5px] text-[#191147] placeholder-[#7a7199] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                        />
                      </div>

                      {/* Direct Link */}
                      <div>
                        <label
                          htmlFor="post-url"
                          className="mb-1.5 block text-[13.5px] font-medium text-[#191147]"
                        >
                          ডিরেক্ট লিংক
                        </label>
                        <input
                          id="post-url"
                          type="url"
                          value={postUrl}
                          onChange={(e) => setPostUrl(e.target.value)}
                          placeholder="https://example.com/video-link"
                          required
                          className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2.5 text-[14.5px] text-[#191147] placeholder-[#7a7199] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={postSaving || postUploading}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#23185b] px-4 py-2.5 text-[14.5px] font-semibold text-white transition-colors hover:bg-[#322477] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <CloudUpload className="h-4 w-4" />
                        <span>
                          {postSaving
                            ? 'পোস্ট করা হচ্ছে...'
                            : editingId
                              ? 'পরিবর্তন সেভ করুন'
                              : 'পোস্ট প্রকাশ করুন'}
                        </span>
                      </button>
                    </form>
                  </div>
                </section>

                {/* Live Mobile Row Preview */}
                <aside className="lg:col-span-5">
                  <div className="rounded-2xl border border-[#b9b0d4]/70 bg-[#f5f3fb] p-5">
                    <h3 className="text-[15px] font-bold text-[#191147]">লাইভ প্রিভিউ</h3>
                    <p className="mt-1 text-[12.5px] text-[#5b5280]">
                      পাবলিক পেজে পোস্টটি দেখতে এরকম হবে:
                    </p>

                    <div
                      className="mt-4 rounded-xl border border-[#b9b0d4]/60 px-4 py-3.5"
                      style={{ backgroundColor: bgColor, color: textColor }}
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-[60px] w-[60px] shrink-0 overflow-hidden rounded-[4px] bg-[#dcd6eb]">
                          <ImageWithFallback
                            src={postThumb}
                            alt="প্রিভিউ"
                            category={postCategory}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold leading-[1.48]">
                            {postTitle.trim() || 'আপনার পোস্টের টাইটেল এখানে দেখা যাবে'}
                          </p>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                      </div>
                    </div>

                    <div className="mt-5 space-y-2 border-t border-[#b9b0d4]/45 pt-4 text-[12.5px] text-[#4b4372]">
                      <div className="flex items-center justify-between gap-2">
                        <span>ImgBB ছবি হোস্টিং:</span>
                        <span
                          className={`font-semibold ${
                            status?.imgbbConfigured ? 'text-[#166534]' : 'text-[#8a5314]'
                          }`}
                        >
                          {status?.imgbbConfigured ? 'সক্রিয়' : 'কী সেট করা নেই'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Firebase সিঙ্ক:</span>
                        <span
                          className={`font-semibold ${
                            fbState.connected ? 'text-[#166534]' : 'text-[#5b5280]'
                          }`}
                        >
                          {fbState.checked
                            ? fbState.connected
                              ? 'সংযুক্ত'
                              : 'অফলাইন / রুলস চেক করুন'
                            : 'যাচাই হচ্ছে...'}
                        </span>
                      </div>
                    </div>
                  </div>
                </aside>
              </div>
            )}

            {/* MENU 2: হিস্ট্রি (All Published Posts + Activity History Log) */}
            {activeTab === 'history' && (
              <div className="space-y-6">
                {/* Search Bar */}
                <div>
                  <input
                    type="search"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="টাইটেল বা লিংক লিখে পোস্ট/হিস্ট্রি খুঁজুন..."
                    className="w-full rounded-xl border border-[#b9b0d4] bg-[#f5f3fb] px-4 py-2.5 text-[14px] text-[#191147] placeholder-[#7a7199] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                  />
                </div>

                {/* Published Posts Manager */}
                <section className="rounded-2xl border border-[#b9b0d4]/70 bg-[#f5f3fb] p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[18px] font-bold text-[#191147]">
                        প্রকাশিত পোস্টসমূহ ({filteredPosts.length})
                      </h2>
                      <p className="text-[12.5px] text-[#5b5280]">
                        যে ক্রমে সাজানো থাকবে, পাবলিক পেজেও ঠিক সেভাবেই দেখা যাবে।
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        resetPostForm();
                        setActiveTab('post');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#23185b] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#322477]"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      <span>নতুন পোস্ট</span>
                    </button>
                  </div>

                  {filteredPosts.length === 0 ? (
                    <div className="py-10 text-center text-[14px] text-[#5b5280]">
                      কোনো পোস্ট পাওয়া যায়নি।
                    </div>
                  ) : (
                    <ul className="mt-4 divide-y divide-[#b9b0d4]/50 border-t border-[#b9b0d4]/50">
                      {filteredPosts.map((post) => {
                        const actualIndex = posts.findIndex((p) => p.id === post.id);
                        const safeHref = getSafeHref(post.url);
                        let host = '';
                        if (safeHref) {
                          try {
                            host = new URL(safeHref).hostname;
                          } catch {
                            host = '';
                          }
                        }
                        return (
                          <li
                            key={post.id}
                            className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-start"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              <div className="h-[60px] w-[60px] shrink-0 overflow-hidden rounded-[4px] bg-[#dcd6eb]">
                                <ImageWithFallback
                                  src={post.thumbnailUrl}
                                  alt={post.title}
                                  category={post.category}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <h3 className="text-[14px] font-semibold leading-snug text-[#191147]">
                                  {post.title}
                                </h3>
                                <p className="mt-1 text-[12px] text-[#5b5280]">
                                  {post.category}
                                  {post.metaNote ? ` · ${post.metaNote}` : ''}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-3 text-[12px]">
                                  {safeHref && (
                                    <a
                                      href={safeHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-medium text-[#2f2178] hover:underline"
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                      <span className="max-w-[200px] truncate">{host || safeHref}</span>
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyText(post.id, post.url)}
                                    className="inline-flex items-center gap-1 text-[#4b4372] hover:text-[#191147]"
                                  >
                                    <Copy className="h-3 w-3" />
                                    <span>{copiedUrlKey === post.id ? 'কপি হয়েছে' : 'কপি'}</span>
                                  </button>
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleMovePost(actualIndex, -1)}
                                disabled={actualIndex <= 0}
                                aria-label="উপরে নিন"
                                className="rounded-md p-2 text-[#4b4372] hover:bg-[#e4dff2] disabled:opacity-30"
                              >
                                <ArrowUp className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleMovePost(actualIndex, 1)}
                                disabled={actualIndex === posts.length - 1}
                                aria-label="নিচে নিন"
                                className="rounded-md p-2 text-[#4b4372] hover:bg-[#e4dff2] disabled:opacity-30"
                              >
                                <ArrowDown className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditPost(post)}
                                aria-label="এডিট করুন"
                                className="rounded-md p-2 text-[#23185b] hover:bg-[#e4dff2]"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>

                              {confirmDeleteId === post.id ? (
                                <div className="flex items-center gap-1 pl-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeletePost(post.id)}
                                    className="rounded-md bg-[#991b2e] px-2.5 py-1 text-[12px] font-semibold text-white"
                                  >
                                    মুছুন
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded-md border border-[#b9b0d4] bg-white px-2 py-1 text-[12px] text-[#4b4372]"
                                  >
                                    না
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(post.id)}
                                  aria-label="মুছে ফেলুন"
                                  className="rounded-md p-2 text-[#8a2335] hover:bg-[#fbe8ec]"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {/* Activity History Log */}
                <section className="rounded-2xl border border-[#b9b0d4]/70 bg-[#f5f3fb] p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[18px] font-bold text-[#191147]">
                        অ্যাক্টিভিটি হিস্ট্রি লগ ({filteredHistory.length})
                      </h2>
                      <p className="text-[12.5px] text-[#5b5280]">
                        কখন কোন পোস্ট যোগ, আপডেট বা মুছে ফেলা হয়েছে তার পূর্ণ তালিকা।
                      </p>
                    </div>
                    {history.length > 0 && (
                      confirmClearHistory ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleClearHistory()}
                            className="rounded-lg bg-[#991b2e] px-3 py-1.5 text-[12px] font-semibold text-white"
                          >
                            নিশ্চিত মুছুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearHistory(false)}
                            className="rounded-lg border border-[#b9b0d4] bg-white px-3 py-1.5 text-[12px] text-[#4b4372]"
                          >
                            বাতিল
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearHistory(true)}
                          className="text-[12.5px] font-semibold text-[#8a2335] hover:underline"
                        >
                          হিস্ট্রি পরিষ্কার করুন
                        </button>
                      )
                    )}
                  </div>

                  {filteredHistory.length === 0 ? (
                    <div className="py-10 text-center text-[14px] text-[#5b5280]">
                      কোনো হিস্ট্রি জমা নেই।
                    </div>
                  ) : (
                    <ul className="mt-4 divide-y divide-[#b9b0d4]/45 border-t border-[#b9b0d4]/45">
                      {filteredHistory.map((item) => {
                        const meta = getHistoryLabel(item.action);
                        const safeHref = item.url ? getSafeHref(item.url) : null;
                        return (
                          <li key={item.id} className="flex items-start gap-3 py-3">
                            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e4dff2] text-[#23185b]">
                              <Clock className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[13.5px] font-semibold text-[#191147]">
                                {item.title}
                              </p>
                              <p className="mt-0.5 text-[12px] text-[#5b5280]">
                                <span className={`font-semibold ${meta.tone}`}>{meta.text}</span>
                                <span className="mx-1.5" aria-hidden="true">
                                  ·
                                </span>
                                <span>{formatBanglaTime(item.timestamp)}</span>
                              </p>
                              {safeHref && (
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-0.5 inline-block max-w-full truncate text-[12px] text-[#2f2178] hover:underline"
                                >
                                  {safeHref}
                                </a>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            )}

            {/* MENU 3: সেটিংস (Full Website Management + Firebase & ImgBB + Security) */}
            {activeTab === 'settings' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <section className="lg:col-span-7">
                  <form
                    onSubmit={(e) => void handleSaveProfile(e)}
                    className="space-y-5 rounded-2xl border border-[#b9b0d4]/70 bg-[#f5f3fb] p-5 sm:p-6"
                  >
                    <h2 className="text-[19px] font-bold text-[#191147]">
                      ওয়েবসাইট ম্যানেজমেন্ট ও ডিজাইন
                    </h2>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="site-brand-name"
                          className="mb-1.5 block text-[13.5px] font-medium text-[#191147]"
                        >
                          ওয়েবসাইটের নাম
                        </label>
                        <input
                          id="site-brand-name"
                          type="text"
                          value={brandName}
                          onChange={(e) => setBrandName(e.target.value)}
                          required
                          maxLength={60}
                          className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2 text-[14px] text-[#191147] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="site-footer"
                          className="mb-1.5 block text-[13.5px] font-medium text-[#191147]"
                        >
                          ফুটার লেখা
                        </label>
                        <input
                          id="site-footer"
                          type="text"
                          value={footerText}
                          onChange={(e) => setFooterText(e.target.value)}
                          maxLength={120}
                          className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2 text-[14px] text-[#191147] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="site-bio"
                        className="mb-1.5 block text-[13.5px] font-medium text-[#191147]"
                      >
                        বায়ো লেখা
                      </label>
                      <textarea
                        id="site-bio"
                        rows={3}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        maxLength={600}
                        className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2 text-[14px] text-[#191147] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="site-contact-url"
                          className="mb-1.5 block text-[13.5px] font-medium text-[#191147]"
                        >
                          Contact Us বাটনের লিংক
                        </label>
                        <input
                          id="site-contact-url"
                          type="url"
                          value={contactUrl}
                          onChange={(e) => setContactUrl(e.target.value)}
                          placeholder="https://t.me/Mim_ApuBot"
                          className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2 text-[13.5px] text-[#191147] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="site-share-url"
                          className="mb-1.5 block text-[13.5px] font-medium text-[#191147]"
                        >
                          Share / রেফার বট লিংক
                        </label>
                        <input
                          id="site-share-url"
                          type="url"
                          value={shareUrl}
                          onChange={(e) => setShareUrl(e.target.value)}
                          placeholder="https://t.me/Mim_ApuBot?start=ref"
                          className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2 text-[13.5px] text-[#191147] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                        />
                      </div>
                    </div>

                    {/* Display Toggles */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {(
                        [
                          { label: 'নাম বদলে লোগো দেখান', checked: useLogo, set: setUseLogo },
                          { label: 'ফুটার দেখান', checked: showFooter, set: setShowFooter },
                          {
                            label: 'কপি লিংক বাটন দেখান',
                            checked: showCopyButton,
                            set: setShowCopyButton,
                          },
                          {
                            label: 'ছোট ব্যানার সাইজ',
                            checked: bannerCompact,
                            set: setBannerCompact,
                          },
                        ] as const
                      ).map((toggle) => (
                        <label
                          key={toggle.label}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#b9b0d4]/70 bg-white px-3 py-2 text-[13px] font-medium text-[#191147]"
                        >
                          <input
                            type="checkbox"
                            checked={toggle.checked}
                            onChange={(e) => toggle.set(e.target.checked)}
                            className="h-4 w-4 accent-[#23185b]"
                          />
                          <span>{toggle.label}</span>
                        </label>
                      ))}
                    </div>

                    {/* Color Customization */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <span className="mb-1.5 block text-[13px] font-medium text-[#191147]">
                          পেজের ব্যাকগ্রাউন্ড রঙ
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={bgColor}
                            onChange={(e) => setBgColor(e.target.value)}
                            className="h-8 w-10 cursor-pointer rounded border border-[#b9b0d4] bg-white p-0.5"
                          />
                          <div className="flex items-center gap-1.5">
                            {BG_PRESETS.map((preset) => (
                              <button
                                key={preset.color}
                                type="button"
                                title={preset.label}
                                onClick={() => setBgColor(preset.color)}
                                className={`h-6 w-6 rounded-full border ${
                                  bgColor.toLowerCase() === preset.color
                                    ? 'border-[#191147] ring-2 ring-[#23185b]/30'
                                    : 'border-[#b9b0d4]'
                                }`}
                                style={{ backgroundColor: preset.color }}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      <div>
                        <span className="mb-1.5 block text-[13px] font-medium text-[#191147]">
                          লেখার রঙ
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={textColor}
                            onChange={(e) => setTextColor(e.target.value)}
                            className="h-8 w-10 cursor-pointer rounded border border-[#b9b0d4] bg-white p-0.5"
                          />
                          <div className="flex items-center gap-1.5">
                            {TEXT_PRESETS.map((preset) => (
                              <button
                                key={preset.color}
                                type="button"
                                title={preset.label}
                                onClick={() => setTextColor(preset.color)}
                                className={`h-6 w-6 rounded-full border ${
                                  textColor.toLowerCase() === preset.color
                                    ? 'border-[#191147] ring-2 ring-[#23185b]/30'
                                    : 'border-[#b9b0d4]'
                                }`}
                                style={{ backgroundColor: preset.color }}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Branding Images Upload */}
                    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                      {(
                        [
                          { key: 'logo', label: 'লোগো', src: logoUrl, variant: 'avatar' },
                          { key: 'avatar', label: 'প্রোফাইল ছবি', src: avatarUrl, variant: 'avatar' },
                          { key: 'bannerLeft', label: 'ব্যানার বাম', src: bannerLeftUrl, variant: 'banner' },
                          { key: 'bannerRight', label: 'ব্যানার ডান', src: bannerRightUrl, variant: 'banner' },
                        ] as const
                      ).map((item) => (
                        <div key={item.key} className="space-y-1.5">
                          <span className="block text-[12px] font-medium text-[#191147]">
                            {item.label}
                          </span>
                          <div className="h-[68px] w-full overflow-hidden rounded-lg border border-[#b9b0d4] bg-white">
                            <ImageWithFallback
                              src={item.src}
                              alt={item.label}
                              variant={item.variant}
                              className={`h-full w-full ${
                                item.key === 'logo' ? 'object-contain p-1' : 'object-cover'
                              }`}
                            />
                          </div>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            id={`upload-${item.key}`}
                            onChange={(e) => void handleProfileImageChange(item.key, e)}
                            className="hidden"
                          />
                          <label
                            htmlFor={`upload-${item.key}`}
                            className="inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-md border border-[#191147]/25 bg-white px-2 py-1 text-[11.5px] font-semibold text-[#191147] hover:bg-[#ece9f6]"
                          >
                            <ImagePlus className="h-3 w-3" />
                            <span>
                              {profileUploadingSlot === item.key ? 'হচ্ছে...' : 'বদলান'}
                            </span>
                          </label>
                        </div>
                      ))}
                    </div>

                    <button
                      type="submit"
                      disabled={profileSaving || Boolean(profileUploadingSlot)}
                      className="w-full rounded-lg bg-[#23185b] px-5 py-2.5 text-[14.5px] font-semibold text-white transition-colors hover:bg-[#322477] disabled:opacity-60"
                    >
                      {profileSaving ? 'সেভ হচ্ছে...' : 'সব সেটিংস সেভ করুন'}
                    </button>
                  </form>
                </section>

                <div className="space-y-6 lg:col-span-5">
                  {/* Firebase & ImgBB Integration Panel */}
                  <section className="rounded-2xl border border-[#b9b0d4]/70 bg-[#f5f3fb] p-5">
                    <div className="flex items-center gap-2">
                      <Database className="h-5 w-5 text-[#23185b]" />
                      <h2 className="text-[17px] font-bold text-[#191147]">
                        Firebase ও ImgBB সংযোগ
                      </h2>
                    </div>

                    <div className="mt-3 space-y-2.5 text-[13px] text-[#4b4372]">
                      <div className="flex items-center justify-between gap-2 border-b border-[#b9b0d4]/40 pb-2">
                        <span>প্রজেক্ট আইডি:</span>
                        <span className="font-semibold text-[#191147]">{fbState.projectId}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-b border-[#b9b0d4]/40 pb-2">
                        <span>Realtime Database:</span>
                        <span
                          className={`font-semibold ${
                            fbState.connected ? 'text-[#166534]' : 'text-[#8a5314]'
                          }`}
                        >
                          {fbState.checked
                            ? fbState.connected
                              ? 'সংযুক্ত'
                              : 'সংযোগ হয়নি'
                            : 'যাচাই হচ্ছে...'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>ImgBB ইমেজ API:</span>
                        <span
                          className={`font-semibold ${
                            status?.imgbbConfigured ? 'text-[#166534]' : 'text-[#8a5314]'
                          }`}
                        >
                          {status?.imgbbConfigured ? 'সক্রিয়' : 'সিক্রেট সেট করুন'}
                        </span>
                      </div>
                    </div>

                    {fbState.error && (
                      <p className="mt-3 rounded-lg bg-[#fdf2f4] px-3 py-2 text-[12px] text-[#7b2336]">
                        {fbState.error}
                      </p>
                    )}

                    {!status?.imgbbConfigured && (
                      <p className="mt-3 rounded-lg bg-[#fef6e7] px-3 py-2 text-[12px] text-[#7c4d0e]">
                        ছবি ImgBB-তে হোস্ট করতে Settings → Secrets-এ{' '}
                        <code className="font-semibold">IMGBB_API_KEY</code> যোগ করুন।
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleManualFirebaseSync()}
                      disabled={fbSyncing}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#23185b] bg-white px-4 py-2 text-[13.5px] font-semibold text-[#23185b] transition-colors hover:bg-[#23185b] hover:text-white disabled:opacity-60"
                    >
                      <RefreshCw className={`h-4 w-4 ${fbSyncing ? 'animate-spin' : ''}`} />
                      <span>
                        {fbSyncing ? 'সিঙ্ক হচ্ছে...' : 'ফায়ারবেসে সব সিঙ্ক করুন'}
                      </span>
                    </button>
                  </section>

                  {/* Env-Backed GitHub Push Panel */}
                  <section className="rounded-2xl border border-[#b9b0d4]/70 bg-[#f5f3fb] p-5">
                    <div className="flex items-center gap-2">
                      <CloudUpload className="h-5 w-5 text-[#23185b]" />
                      <h2 className="text-[17px] font-bold text-[#191147]">
                        GitHub রিপোজিটরি পুশ
                      </h2>
                    </div>

                    <div className="mt-3 space-y-2 text-[13px] text-[#4b4372]">
                      <div className="flex items-center justify-between gap-2 border-b border-[#b9b0d4]/40 pb-2">
                        <span>কনফিগারেশন:</span>
                        <span
                          className={`font-semibold ${
                            status?.githubConfigured ? 'text-[#166534]' : 'text-[#8a5314]'
                          }`}
                        >
                          {status?.githubConfigured ? 'সক্রিয়' : 'সিক্রেট সেট করুন'}
                        </span>
                      </div>
                      {status?.githubRepo && (
                        <div className="flex items-center justify-between gap-2">
                          <span>রিপোজিটরি:</span>
                          <span className="max-w-[190px] truncate font-semibold text-[#191147]">
                            {status.githubRepo} ({status.githubBranch})
                          </span>
                        </div>
                      )}
                    </div>

                    {!status?.githubConfigured && (
                      <p className="mt-3 rounded-lg bg-[#fef6e7] px-3 py-2 text-[12px] leading-relaxed text-[#7c4d0e]">
                        Settings → Secrets-এ <code className="font-semibold">GITHUB_TOKEN</code> এবং{' '}
                        <code className="font-semibold">GITHUB_REPO</code> (যেমন:{' '}
                        <code className="font-semibold">username/repo</code>) সেট করুন। নিরাপত্তার
                        জন্য এখানে টোকেন ইনপুট রাখা হয়নি।
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleGithubPush()}
                      disabled={ghPushing || !status?.githubConfigured}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#23185b] px-4 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#322477] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CloudUpload className="h-4 w-4" />
                      <span>{ghPushing ? 'পুশ হচ্ছে...' : 'GitHub-এ পুরো কোড পুশ করুন'}</span>
                    </button>

                    {ghLastCommitUrl && (
                      <a
                        href={ghLastCommitUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 text-[12.5px] font-semibold text-[#23185b] hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>GitHub কমিট দেখুন</span>
                      </a>
                    )}
                  </section>

                  {/* Password Change */}
                  <section className="rounded-2xl border border-[#b9b0d4]/70 bg-[#f5f3fb] p-5">
                    <h2 className="text-[17px] font-bold text-[#191147]">নিরাপত্তা ও পাসওয়ার্ড</h2>
                    {status?.envConfigured ? (
                      <p className="mt-2 text-[13px] leading-relaxed text-[#4b4372]">
                        অ্যাডমিন পাসওয়ার্ড বর্তমানে সার্ভার সিক্রেট (
                        <code className="rounded bg-[#e3ddf2] px-1.5 py-0.5 text-[12px] text-[#191147]">
                          ADMIN_PASSCODE
                        </code>
                        ) দ্বারা পরিচালিত হচ্ছে।
                      </p>
                    ) : (
                      <form onSubmit={(e) => void handleChangePassword(e)} className="mt-3 space-y-3">
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="বর্তমান পাসওয়ার্ড"
                          required
                          className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2 text-[14px] text-[#191147] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                        />
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="নতুন পাসওয়ার্ড (অন্তত ৮ অক্ষর)"
                          minLength={8}
                          required
                          className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2 text-[14px] text-[#191147] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                        />
                        <input
                          type="password"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          placeholder="নতুন পাসওয়ার্ড নিশ্চিত করুন"
                          minLength={8}
                          required
                          className="w-full rounded-lg border border-[#b9b0d4] bg-white px-3.5 py-2 text-[14px] text-[#191147] focus:border-[#23185b] focus:outline-none focus:ring-2 focus:ring-[#23185b]/15"
                        />
                        <button
                          type="submit"
                          disabled={pwSaving}
                          className="w-full rounded-lg bg-[#23185b] px-4 py-2 text-[14px] font-semibold text-white transition-colors hover:bg-[#322477] disabled:opacity-60"
                        >
                          {pwSaving ? 'আপডেট হচ্ছে...' : 'পাসওয়ার্ড পরিবর্তন করুন'}
                        </button>
                      </form>
                    )}
                  </section>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
