import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  set,
  get,
  onValue,
  remove,
  type Database,
} from 'firebase/database';
import type { HistoryEntry, SiteProfile, StudyPost } from './types';

// User-provided Firebase web app config (public client SDK config)
const firebaseConfig = {
  apiKey: 'AIzaSyD3I00qp39zDwDnab3kFx7XogEPEUvoRzA',
  authDomain: 'mimapu-ace97.firebaseapp.com',
  databaseURL: 'https://mimapu-ace97-default-rtdb.firebaseio.com',
  projectId: 'mimapu-ace97',
  storageBucket: 'mimapu-ace97.firebasestorage.app',
  messagingSenderId: '321837362159',
  appId: '1:321837362159:web:4e6dcfb5562ce6c1fba41a',
};

const ROOT_PATH = 'deshiVideo';

let appInstance: FirebaseApp | null = null;
let dbInstance: Database | null = null;

function getDb(): Database | null {
  try {
    if (!appInstance) {
      appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    }
    if (!dbInstance) {
      dbInstance = getDatabase(appInstance);
    }
    return dbInstance;
  } catch {
    return null;
  }
}

export function subscribePublicFirebaseData(callbacks: {
  onPosts?: (posts: StudyPost[]) => void;
  onProfile?: (profile: Partial<SiteProfile>) => void;
  onPostsSettled?: (hasData: boolean) => void;
  onProfileSettled?: (hasData: boolean) => void;
}): () => void {
  const db = getDb();
  if (!db) {
    callbacks.onPostsSettled?.(false);
    callbacks.onProfileSettled?.(false);
    return () => {};
  }

  let postsSettled = false;
  let profileSettled = false;
  const settlePosts = (hasData: boolean) => {
    if (!postsSettled) {
      postsSettled = true;
      callbacks.onPostsSettled?.(hasData);
    }
  };
  const settleProfile = (hasData: boolean) => {
    if (!profileSettled) {
      profileSettled = true;
      callbacks.onProfileSettled?.(hasData);
    }
  };

  const unsubPosts = onValue(
    ref(db, `${ROOT_PATH}/posts`),
    (snapshot) => {
      let hasData = false;
      if (snapshot.exists()) {
        const val = snapshot.val();
        if (Array.isArray(val)) {
          const clean = val.filter(
            (item): item is StudyPost =>
              Boolean(item && typeof item.id === 'string' && typeof item.title === 'string')
          );
          if (clean.length > 0) {
            hasData = true;
            callbacks.onPosts?.(clean);
          }
        } else if (val && typeof val === 'object') {
          const list = Object.values(val).filter(
            (item): item is StudyPost =>
              Boolean(item && typeof item === 'object' && 'id' in item && 'title' in item)
          );
          if (list.length > 0) {
            hasData = true;
            callbacks.onPosts?.(list);
          }
        }
      }
      settlePosts(hasData);
    },
    () => {
      settlePosts(false);
    }
  );

  const unsubProfile = onValue(
    ref(db, `${ROOT_PATH}/profile`),
    (snapshot) => {
      let hasData = false;
      if (snapshot.exists()) {
        const val = snapshot.val();
        if (val && typeof val === 'object') {
          hasData = true;
          callbacks.onProfile?.(val as Partial<SiteProfile>);
        }
      }
      settleProfile(hasData);
    },
    () => {
      settleProfile(false);
    }
  );

  return () => {
    unsubPosts();
    unsubProfile();
  };
}

export async function syncPostsToFirebase(posts: StudyPost[]): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  if (!db) return { ok: false, error: 'Firebase সংযোগ চালু করা যায়নি।' };
  try {
    await set(ref(db, `${ROOT_PATH}/posts`), posts);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Firebase-এ পোস্ট সেভ করা যায়নি।',
    };
  }
}

export async function syncProfileToFirebase(profile: SiteProfile): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  if (!db) return { ok: false, error: 'Firebase সংযোগ চালু করা যায়নি।' };
  try {
    await set(ref(db, `${ROOT_PATH}/profile`), profile);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Firebase-এ সেটিংস সেভ করা যায়নি।',
    };
  }
}

export async function syncHistoryToFirebase(history: HistoryEntry[]): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  if (!db) return { ok: false, error: 'Firebase সংযোগ চালু করা যায়নি।' };
  try {
    await set(ref(db, `${ROOT_PATH}/history`), history);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Firebase-এ হিস্ট্রি সেভ করা যায়নি।',
    };
  }
}

export async function clearHistoryInFirebase(): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  if (!db) return { ok: false, error: 'Firebase সংযোগ চালু করা যায়নি।' };
  try {
    await remove(ref(db, `${ROOT_PATH}/history`));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Firebase হিস্ট্রি মোছা যায়নি।',
    };
  }
}

export async function syncAllToFirebase(payload: {
  profile: SiteProfile;
  posts: StudyPost[];
  history: HistoryEntry[];
}): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  if (!db) return { ok: false, error: 'Firebase সংযোগ চালু করা যায়নি।' };
  try {
    await set(ref(db, ROOT_PATH), {
      profile: payload.profile,
      posts: payload.posts,
      history: payload.history,
      updatedAt: new Date().toISOString(),
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Firebase-এ সিঙ্ক করা যায়নি। রুলস চেক করুন।',
    };
  }
}

export async function checkFirebaseConnection(): Promise<{
  connected: boolean;
  projectId: string;
  error?: string;
}> {
  const db = getDb();
  if (!db) {
    return { connected: false, projectId: firebaseConfig.projectId, error: 'SDK চালু হয়নি' };
  }
  try {
    await get(ref(db, `${ROOT_PATH}/profile`));
    return { connected: true, projectId: firebaseConfig.projectId };
  } catch (err) {
    return {
      connected: false,
      projectId: firebaseConfig.projectId,
      error: err instanceof Error ? err.message : 'সংযোগ বা পারমিশন ত্রুটি',
    };
  }
}
