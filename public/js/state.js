export const state = {
  data: { journal: [], posts: [] },
  meta: {
    mode: 'local',
    modeLabel: 'Đang tải...',
    driveConnected: false,
    hasAdminPassword: false,
    lastSyncedAt: null
  },
  offlineCached: false,
  adminKey: sessionStorage.getItem('tim.adminKey') || '',
  pendingAdminAction: null,

  // Chỉ mục O(1) tránh lọc lồng nhau O(N^2)
  postMap: new Map(),
  neighborsMap: new Map(),
  postSearchCache: new Map(),

  // Bộ lọc & trạng thái giao diện
  selTopics: {},
  knowledgeFilter: '',
  searchQuery: '',
  tagFilter: '',
  sortBy: 'newest',
  musHideEmpty: false,
  journalQuery: '',
  journalOpenOnly: false,

  curPostId: null,
  missingPostId: null,
  timeVerIdx: -1,
  baiVerIdx: -1,
  cmpVerIdx: -1,
  delConfirmId: null,
  delConfirmTimer: null,

  mapOverview: false,
  mapZoom: 1,
  mapTopicFilter: '',
  mapSearchQuery: '',

  dirty: {
    home: true,
    mus: true,
    map: true,
    bai: true,
    time: true,
    journal: true
  }
};

export function markAllDirty() {
  Object.keys(state.dirty).forEach((k) => {
    state.dirty[k] = true;
  });
}

export function rebuildIndexes(rawData) {
  const safePosts = Array.isArray(rawData?.posts)
    ? rawData.posts.map((p, idx) => {
        const id = Number.isFinite(+p.id) ? +p.id : idx + 1;
        const versions =
          Array.isArray(p.v) && p.v.length
            ? p.v.map((ver, vi) => ({
                l: String(ver?.l ?? (vi === 0 ? 'Bản đầu' : 'Phiên bản ' + (vi + 1))),
                x: String(ver?.x ?? ''),
                at: ver?.at ? String(ver.at) : '',
                from: ver?.from ?? null,
                why: ver?.why ? String(ver.why) : '',
                ms: Boolean(ver?.ms)
              }))
            : [{ l: 'Bản đầu', x: String(p?.s || p?.h || ''), at: '', from: null, why: '', ms: false }];

        return {
          ...p,
          id,
          t: String(p?.t || 'vu-tru-hoc'),
          k: p?.k === 'kc' || p?.k === 'kh' || p?.k === 'cn' ? p.k : 'cn',
          h: String(p?.h || 'Bài đăng chưa có tiêu đề'),
          s: String(p?.s || ''),
          tags: Array.isArray(p?.tags) ? p.tags.map((t) => String(t).trim()).filter(Boolean) : [],
          links: Array.isArray(p?.links) ? p.links.map((x) => +x).filter(Number.isFinite) : [],
          v: versions
        };
      })
    : [];

  const safeJournal = Array.isArray(rawData?.journal)
    ? rawData.journal.map((e, idx) => ({
        ...e,
        id: Number.isFinite(+e?.id) ? +e.id : idx + 1,
        d: String(e?.d || '')
      }))
    : [];

  state.data = { posts: safePosts, journal: safeJournal };
  state.postMap.clear();
  state.neighborsMap.clear();
  state.postSearchCache.clear();

  for (const p of safePosts) {
    state.postMap.set(p.id, p);
    state.neighborsMap.set(p.id, new Set());
    const blob = (
      p.h +
      ' ' +
      p.s +
      ' ' +
      p.tags.join(' ') +
      ' ' +
      p.v.map((v) => v.x).join(' ')
    ).toLowerCase();
    state.postSearchCache.set(p.id, blob);
  }

  for (const p of safePosts) {
    for (const targetId of p.links) {
      if (targetId !== p.id && state.postMap.has(targetId)) {
        state.neighborsMap.get(p.id).add(targetId);
        state.neighborsMap.get(targetId).add(p.id);
      }
    }
  }

  if (state.curPostId == null || !state.postMap.has(state.curPostId)) {
    state.curPostId = safePosts.length ? safePosts[0].id : null;
  }

  markAllDirty();
}

export function getPosts() {
  return state.data.posts;
}

export function getPostById(id) {
  return state.postMap.get(id) || null;
}

export function getNeighbors(post) {
  if (!post) return [];
  const ids = state.neighborsMap.get(post.id);
  if (!ids || !ids.size) return [];
  const list = [];
  for (const id of ids) {
    const p = state.postMap.get(id);
    if (p) list.push(p);
  }
  return list;
}

export function getNeighborCount(post) {
  if (!post) return 0;
  const ids = state.neighborsMap.get(post.id);
  return ids ? ids.size : 0;
}
