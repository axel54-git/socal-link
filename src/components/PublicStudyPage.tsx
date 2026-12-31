import { useRef, useState } from 'react';
import { ArrowRight, Check, Send, Share2 } from 'lucide-react';
import type { SiteProfile, StudyPost } from '../types';
import { getSafeHref, getSafeImageSrc } from '../utils';
import { ImageWithFallback } from './ImageWithFallback';

interface PublicStudyPageProps {
  profile: SiteProfile;
  posts: StudyPost[];
  loading: boolean;
  error: string | null;
  onOpenAdmin: () => void;
}

const DEFAULT_LOGO_PATH = '/assets/aistudio/file_00000000e50c92118e04f6e5b0f80c31_6dbe70b8.png';

export function PublicStudyPage({
  profile,
  posts,
  loading,
  error,
  onOpenAdmin,
}: PublicStudyPageProps) {
  const [copied, setCopied] = useState<boolean>(false);
  const lastTapRef = useRef<number>(0);

  function handleFooterTap(): void {
    const now = Date.now();
    if (now - lastTapRef.current < 550) {
      lastTapRef.current = 0;
      onOpenAdmin();
    } else {
      lastTapRef.current = now;
    }
  }

  const canvasColor = profile.bgColor || '#ece9f6';
  const inkColor = profile.textColor || '#191147';
  const logoSrc = getSafeImageSrc(profile.logoUrl) || DEFAULT_LOGO_PATH;
  const bannerHeightClass = profile.bannerCompact ? 'h-[138px]' : 'h-[162px]';

  const contactHref = getSafeHref(profile.contactUrl || 'https://t.me/Mim_ApuBot') || 'https://t.me/Mim_ApuBot';
  const shareTarget = getSafeHref(profile.shareUrl || 'https://t.me/Mim_ApuBot?start=ref') || 'https://t.me/Mim_ApuBot?start=ref';

  async function handleShareBotLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(shareTarget);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      try {
        const temp = document.createElement('textarea');
        temp.value = shareTarget;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      } catch {
        setCopied(false);
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#e1dcef] sm:py-5">
      <div
        className="relative mx-auto min-h-screen w-full max-w-[390px] pb-18 sm:min-h-[calc(100vh-2.5rem)] sm:overflow-hidden sm:rounded-[18px] sm:shadow-[0_14px_40px_-20px_rgba(25,17,71,0.28)]"
        style={{ backgroundColor: canvasColor, color: inkColor }}
      >
        {/* Dual Split Hero Banner */}
        <header className={`relative ${bannerHeightClass} w-full overflow-hidden bg-[#d8d1e8]`}>
          {loading ? (
            <div className="h-full w-full animate-pulse bg-[#cfc6e3]" />
          ) : (
            <div className="grid h-full w-full grid-cols-2 gap-[2px] bg-white/15">
              <div className="relative h-full w-full overflow-hidden">
                <ImageWithFallback
                  src={profile.bannerLeftUrl}
                  alt="ব্যানার ছবি ১"
                  variant="banner"
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-[#191147]/20 via-transparent to-[#191147]/40" />
              </div>
              <div className="relative h-full w-full overflow-hidden">
                <ImageWithFallback
                  src={profile.bannerRightUrl}
                  alt="ব্যানার ছবি ২"
                  variant="banner"
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-[#191147]/20 via-transparent to-[#191147]/40" />
              </div>
            </div>
          )}

          {/* Curved cutout matching the reference bio layout */}
          <svg
            viewBox="0 0 390 48"
            preserveAspectRatio="none"
            className="pointer-events-none absolute bottom-[-1px] left-0 h-[38px] w-full"
            style={{ color: canvasColor }}
            aria-hidden="true"
          >
            <path
              d="M0,34 Q195,-10 390,34 L390,48 L0,48 Z"
              fill="currentColor"
            />
          </svg>
        </header>

        {/* Centered Circular Avatar Overlapping Seam */}
        <div className="relative z-10 -mt-[58px] flex justify-center">
          <div
            className="h-[100px] w-[100px] overflow-hidden rounded-full border-[5px] bg-white shadow-[0_6px_22px_-10px_rgba(25,17,71,0.32)]"
            style={{ borderColor: canvasColor }}
          >
            {loading ? (
              <div className="h-full w-full animate-pulse bg-[#cfc6e3]" />
            ) : (
              <ImageWithFallback
                src={profile.avatarUrl}
                alt={`${profile.brandName} প্রোফাইল ছবি`}
                variant="avatar"
                className="h-full w-full object-cover object-center"
              />
            )}
          </div>
        </div>

        {/* Compact Logo Positioned Snug Below Avatar */}
        <section className="px-4 pt-0.5 text-center">
          {loading ? (
            <div className="space-y-2.5 pb-1 pt-2">
              <div className="mx-auto h-9 w-[160px] animate-pulse rounded-md bg-[#dcd5eb]" />
              <div className="mx-auto h-3 w-11/12 animate-pulse rounded bg-[#dcd5eb]" />
              <div className="mx-auto h-3 w-4/5 animate-pulse rounded bg-[#dcd5eb]" />
            </div>
          ) : (
            <>
              {profile.useLogo !== false ? (
                <>
                  <h1 className="sr-only">{profile.brandName}</h1>
                  <img
                    src={logoSrc}
                    alt={profile.brandName}
                    referrerPolicy="no-referrer"
                    className="mx-auto -mt-1 h-auto w-[184px] max-w-full object-contain drop-shadow-[0_2px_5px_rgba(25,17,71,0.12)]"
                  />
                </>
              ) : (
                <h1
                  className="mt-2 text-[26px] font-extrabold italic leading-none tracking-[-0.025em]"
                  style={{ fontFamily: 'var(--font-display)', color: inkColor, textWrap: 'balance' }}
                >
                  {profile.brandName}
                </h1>
              )}

              {/* Bio Paragraph aligned cleanly to full card width */}
              <p
                className="mt-2 w-full text-[12.5px] font-semibold leading-[1.65]"
                style={{ color: inkColor }}
              >
                {profile.bio}
              </p>
            </>
          )}

          {/* Double Divider Line separating Bio and Links */}
          <div className="mt-4 flex flex-col gap-[3px]" aria-hidden="true">
            <div className="h-[1px] w-full bg-[#6f6496]/55" />
            <div className="h-[1px] w-full bg-[#6f6496]/55" />
          </div>
        </section>

        {/* Resource Link Rows (clean hairline-divided editorial layout) */}
        <main className="px-4 pt-1">
          {loading ? (
            <div className="divide-y divide-[#8c83ae]/35 py-1" aria-live="polite">
              {[0, 1, 2, 3, 4].map((skeleton) => (
                <div key={skeleton} className="flex items-center gap-3 py-3.5">
                  <div className="h-[60px] w-[60px] shrink-0 animate-pulse rounded-[4px] bg-[#dcd5eb]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-11/12 animate-pulse rounded bg-[#dcd5eb]" />
                    <div className="h-3 w-3/4 animate-pulse rounded bg-[#dcd5eb]" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="py-10 text-center">
              <p className="text-[14px] font-medium text-[#7b2336]">{error}</p>
            </div>
          ) : posts.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-[14px] font-medium opacity-80">
                এখনো কোনো পোস্ট যোগ করা হয়নি।
              </p>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#23185b] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#322477]"
              >
                অ্যাডমিন প্যানেল থেকে পোস্ট যোগ করুন
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#6f6496]/45 border-b border-[#6f6496]/45">
              {posts.map((post) => {
                const safeHref = getSafeHref(post.url);
                const rowContent = (
                  <>
                    <div className="h-[60px] w-[60px] shrink-0 overflow-hidden rounded-[4px] bg-[#dcd6eb]">
                      <ImageWithFallback
                        src={post.thumbnailUrl}
                        alt={post.title}
                        category={post.category}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    </div>

                    <div className="min-w-0 flex-1 pr-1">
                      <h2
                        className="text-[13px] font-semibold leading-[1.48]"
                        style={{ color: inkColor }}
                      >
                        {post.title}
                      </h2>
                    </div>

                    <ArrowRight
                      className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                      style={{ color: inkColor }}
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                  </>
                );

                return (
                  <li key={post.id}>
                    {safeHref ? (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center gap-3 py-3.5 transition-colors duration-150 hover:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23185b]"
                      >
                        {rowContent}
                      </a>
                    ) : (
                      <div className="flex items-center gap-3 py-3.5 opacity-75">
                        {rowContent}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </main>

        {/* Quiet Footer (double-click / double-tap opens Admin Panel) */}
        {profile.showFooter !== false && (
          <footer className="px-4 pb-3 pt-5 text-center text-[11.5px] opacity-75">
            <p
              onClick={handleFooterTap}
              onDoubleClick={onOpenAdmin}
              className="inline-block select-none touch-manipulation"
            >
              {profile.footerText}
            </p>
          </footer>
        )}

        {/* Compact Bottom Action Capsule: Contact Us + Share Referral Link */}
        <div className="fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:bottom-5">
          {copied && (
            <span
              role="status"
              className="rounded-full bg-[#191147] px-3 py-1 text-[11.5px] font-medium text-white shadow-md"
            >
              রেফার লিংক কপি হয়েছে
            </span>
          )}
          <div className="flex items-center gap-2">
            <a
              href={contactHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-[40px] items-center gap-2 whitespace-nowrap rounded-full border-[1.5px] border-[#191147] bg-white px-5 text-[13px] font-semibold text-[#191147] shadow-[0_6px_20px_-8px_rgba(25,17,71,0.35)] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#f7f5fc] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23185b]"
            >
              <Send className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span>Contact Us</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            </a>

            {profile.showCopyButton !== false && (
              <button
                type="button"
                onClick={() => void handleShareBotLink()}
                aria-label="বটের রেফার লিংক কপি করুন"
                className="inline-flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#191147] bg-white text-[#191147] shadow-[0_6px_20px_-8px_rgba(25,17,71,0.35)] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#f7f5fc] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23185b]"
              >
                {copied ? <Check className="h-4 w-4 text-[#166534]" /> : <Share2 className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
