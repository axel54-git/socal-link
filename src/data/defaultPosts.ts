import type { StudyPost } from '../types';

/**
 * স্থায়ী ডিফল্ট পোস্ট তালিকা (Firebase ছাড়াই কোডের ভেতরে সংরক্ষিত)।
 * আপনি চাইলে এখানে সরাসরি টাইটেল, ছবি বা লিংক পরিবর্তন করতে পারবেন,
 * অথবা অ্যাডমিন প্যানেল থেকেও এডিট ও নতুন পোস্ট যোগ করতে পারবেন।
 */
export const DEFAULT_POSTS: StudyPost[] = [
  {
    id: 'post-geometry-basics',
    title: 'জ্যামিতি ও ত্রিকোণমিতির মূল সূত্রাবলি এবং সহজ সমাধান ভিডিও ক্লাস',
    url: 'https://uplcm.com/4/12147226',
    thumbnailUrl: '/src/assets/images/thumb_math_science_1798686717063.jpg',
    category: 'গণিত ও বিজ্ঞান',
    metaNote: 'ভিডিও ক্লাস ও অনুশীলনী',
    createdAt: '2026-12-29T03:14:52.000Z',
  },
  {
    id: 'post-english-grammar',
    title: 'ইংরেজি গ্রামার ও রাইটিং স্কিল ডেভেলপমেন্ট পূর্ণাঙ্গ গাইডলাইন',
    url: 'https://uplcm.com/4/12531006',
    thumbnailUrl: '/src/assets/images/thumb_english_literature_1798686716865.jpg',
    category: 'ইংরেজি',
    metaNote: 'গ্রামার নোটস ও কুইজ',
    createdAt: '2026-12-29T19:14:52.000Z',
  },
  {
    id: 'post-ict-web-basics',
    title: 'আইসিটি এইচটিএমএল ও প্রোগ্রামিং বেসিক টিউটোরিয়াল ক্লাস',
    url: 'https://uplcm.com/4/10883768',
    thumbnailUrl: '/src/assets/images/thumb_ict_coding_1798686716286.jpg',
    category: 'আইসিটি',
    metaNote: 'ইন্টারঅ্যাক্টিভ টিউটোরিয়াল',
    createdAt: '2026-12-30T11:14:52.000Z',
  },
  {
    id: 'post-study-science',
    title: 'পদার্থবিজ্ঞানের গুরুত্বপূর্ণ অধ্যায় ও দ্রুত রিভিশন নোটস',
    url: 'https://uplcm.com/4/10712425',
    thumbnailUrl: '',
    category: 'গণিত ও বিজ্ঞান',
    metaNote: 'রিভিশন গাইড ও টেস্ট',
    createdAt: '2026-12-30T18:14:52.000Z',
  },
  {
    id: 'post-gk-model-test',
    title: 'সাধারণ জ্ঞান ও মডেল টেস্ট প্রস্তুতি সম্পূর্ণ গাইড ও লিংক',
    url: 'https://uplcm.com/4/11911493',
    thumbnailUrl: '',
    category: 'সাধারণ জ্ঞান',
    metaNote: 'মডেল টেস্ট ও প্রস্তুতি',
    createdAt: '2026-12-30T23:14:52.000Z',
  },
];
