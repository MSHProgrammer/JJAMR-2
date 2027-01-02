import React, { useCallback, useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { ArrowRight } from 'lucide-react';
import {
  AppNotification,
  BarrahCategory,
  GameConfig,
  JamrPlusStatus,
  Question,
  Section,
  Topic,
} from './types/jamr';
import { DEFAULT_GAMES, DEFAULT_SECTIONS } from './data/defaultGames';
import { buildDefault6000Questions, DEFAULT_100_TOPICS } from './data/jamrain100Topics';
import { DEFAULT_BARRAH_CATEGORIES } from './data/barrahSalfaCategories';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomeScreen } from './components/HomeScreen';
import { NameOnboardingModal } from './components/NameOnboardingModal';
import { HowToPlayModal } from './components/HowToPlayModal';
import { BugReportModal } from './components/BugReportModal';
import { MaintenanceModal } from './components/MaintenanceModal';
import { OfflineGameRunner } from './components/OfflineGameRunner';
import { OnlineGameView } from './components/OnlineGameView';
import { JamrPlusModal } from './components/JamrPlusModal';
import { AuthModal } from './components/AuthModal';
import { TvCastModal } from './components/TvCastModal';
import { AvatarCropperModal } from './components/AvatarCropperModal';
import { SecretCodesModal, ActiveCheatEntry, loadActiveCheats } from './components/SecretCodesModal';
import { FriendsAndNotificationsModal } from './components/FriendsAndNotificationsModal';
import { JamrLiveStudio } from './components/JamrLiveStudio';
import { AdminPerksModal } from './components/AdminPerksModal';
import { HackerMatrixOverlay } from './components/HackerMatrixOverlay';
import { MouseTrailOverlay } from './components/MouseTrailOverlay';
import { LegendsPage } from './components/legends/LegendsPage';
import { PlayerLegendProfileModal } from './components/legends/PlayerLegendProfileModal';
import { BadgeUnlockCelebration } from './components/legends/BadgeUnlockCelebration';
import {
  ackLegendUnlocks,
  getStoredLegendKey,
  registerLegendIdentity,
  setStoredLegendKey,
  UnlockedBadgeNotification,
} from './utils/legendsClient';
import { isClientOnDevAdminHost } from './utils/adminHostGuard';
import { CharacterReactionProvider } from './context/CharacterReactionContext';
import {
  applyThemeConfig,
  DEFAULT_THEME,
  loadEduMode,
  loadGalaxyMode,
  loadHackerMode,
  loadLiveModeUnlocked,
  loadMouseMode,
  loadAlhamdanArmed,
  loadThemeConfig,
  saveEduMode,
  saveGalaxyMode,
  saveHackerMode,
  saveMouseMode,
  saveAlhamdanArmed,
  saveLiveModeUnlocked,
} from './utils/themeManager';
import {
  AccountSessionState,
  createDefaultPlusStatus,
  isPlusActive,
  loadAccountSession,
  loadPlusStatus,
  ONE_YEAR_MS,
  saveAccountSession,
  savePlusStatus,
} from './utils/plusManager';
import { getOrCreateSessionPlayerId } from './network/socketClient';
import { apiFetchJson } from './utils/apiClient';
import { loadLocalStoreSnapshot } from './utils/localFallbackStore';
import { SoundFX } from './utils/soundFx';
import {
  extractAdminQrTokenFromPayload,
  extractAdminUsernameFromQrPayload,
} from './utils/qrHelper';
import {
  DEFAULT_AVATAR_BG,
  DEFAULT_AVATAR_ID,
  sanitizeAvatarBg,
  sanitizeAvatarId,
} from './data/characterAvatars';

type ViewMode =
  | { kind: 'home' }
  | { kind: 'offline'; game: GameConfig; matchKey: number }
  | { kind: 'online'; tab: 'create' | 'join'; gameId?: string; roomCode?: string; matchKey: number }
  | { kind: 'live'; overlayLiveId?: string }
  | { kind: 'whj' }
  | { kind: 'legends' };

export default function App() {
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return window.localStorage.getItem('jamr_player_name') || '';
    } catch {
      return '';
    }
  });

  const [playerAvatar, setPlayerAvatar] = useState<string>(() => {
    try {
      return sanitizeAvatarId(window.localStorage.getItem('jamr_player_avatar'));
    } catch {
      return DEFAULT_AVATAR_ID;
    }
  });

  const [playerAvatarBg, setPlayerAvatarBg] = useState<string>(() => {
    try {
      return sanitizeAvatarBg(window.localStorage.getItem('jamr_player_avatar_bg'));
    } catch {
      return DEFAULT_AVATAR_BG;
    }
  });

  const [username, setUsername] = useState<string>(() => {
    try {
      return window.localStorage.getItem('jamr_username') || '';
    } catch {
      return '';
    }
  });

  const [plusStatus, setPlusStatus] = useState<JamrPlusStatus>(() => loadPlusStatus());
  const [accountSession, setAccountSession] = useState<AccountSessionState | null>(() =>
    loadAccountSession()
  );

  const [games, setGames] = useState<GameConfig[]>(DEFAULT_GAMES);
  const [sections, setSections] = useState<Section[]>(DEFAULT_SECTIONS);
  const [topics, setTopics] = useState<Topic[]>(DEFAULT_100_TOPICS);
  const [questions, setQuestions] = useState<Question[]>(() => buildDefault6000Questions());
  const [barrahCategories, setBarrahCategories] = useState<BarrahCategory[]>(DEFAULT_BARRAH_CATEGORIES);

  const [view, setView] = useState<ViewMode>({ kind: 'home' });
  const [onlineMatchActive, setOnlineMatchActive] = useState(false);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);

  // Notifications & Cheats
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [liveToastNotif, setLiveToastNotif] = useState<AppNotification | null>(null);
  const [activeCheats, setActiveCheats] = useState<ActiveCheatEntry[]>(() => loadActiveCheats());

  // Modals
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showPlusModal, setShowPlusModal] = useState(false);
  const [plusPromoReason, setPlusPromoReason] = useState<string | undefined>(undefined);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [tvCastState, setTvCastState] = useState<{
    mode: 'tv_screen' | 'pair_from_phone';
    initialPairTvCode?: string;
    roomCode?: string;
  } | null>(null);
  const [showSecretCodesModal, setShowSecretCodesModal] = useState(false);
  const [showAvatarCropperModal, setShowAvatarCropperModal] = useState(false);
  const [friendsModalTab, setFriendsModalTab] = useState<'friends' | 'notifications' | null>(null);
  const [maintenanceGame, setMaintenanceGame] = useState<GameConfig | null>(null);
  const [eduMode, setEduMode] = useState<boolean>(() => loadEduMode());
  const [galaxyMode, setGalaxyMode] = useState<boolean>(() => loadGalaxyMode());
  const [hackerMode, setHackerMode] = useState<boolean>(() => loadHackerMode());
  const [mouseMode, setMouseMode] = useState<boolean>(() => loadMouseMode());
  const [alhamdanArmed, setAlhamdanArmed] = useState<boolean>(() => loadAlhamdanArmed());
  const [liveUnlocked, setLiveUnlocked] = useState<boolean>(() => loadLiveModeUnlocked());
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  useEffect(() => {
    // Clear any legacy localStorage admin keys so admin sessions stay strictly in memory
    try {
      window.localStorage.removeItem('jamr_admin_unlocked_v1');
      window.localStorage.removeItem('jamr_admin_token_v1');
    } catch {
      // ignore
    }
  }, []);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [myLegendKey, setMyLegendKey] = useState<string>(() => getStoredLegendKey());
  const [viewingLegendKey, setViewingLegendKey] = useState<string | null>(null);
  const [badgeUnlockQueue, setBadgeUnlockQueue] = useState<UnlockedBadgeNotification[]>([]);

  const hasPlus = isPlusActive(plusStatus);
  const visibleGames = eduMode ? [] : games;

  // Apply custom CSS colors, Hacker Matrix Mode, Cosmic Galaxy Mode, Educational Green Mode, or Obsidian-Black Jamr Live theme
  useEffect(() => {
    if (view.kind === 'live') {
      document.documentElement.setAttribute('data-jamr-live', 'true');
      document.documentElement.removeAttribute('data-jamr-edu');
      document.documentElement.removeAttribute('data-jamr-galaxy');
      document.documentElement.removeAttribute('data-jamr-hacker');
      document.documentElement.removeAttribute('data-jamr-themed');
      return;
    }
    document.documentElement.removeAttribute('data-jamr-live');
    if (hackerMode) {
      applyThemeConfig(DEFAULT_THEME, eduMode, galaxyMode, true);
    } else if (galaxyMode) {
      applyThemeConfig(DEFAULT_THEME, eduMode, true, false);
    } else if (eduMode) {
      applyThemeConfig(DEFAULT_THEME, true, false, false);
    } else if (hasPlus) {
      applyThemeConfig(loadThemeConfig(), false, false, false);
    } else {
      applyThemeConfig(DEFAULT_THEME, false, false, false);
    }
  }, [hasPlus, eduMode, galaxyMode, hackerMode, view.kind]);

  // Periodically sync account token & 1-year Plus expiration
  useEffect(() => {
    if (!accountSession?.token) return;
    let cancelled = false;
    void apiFetchJson<{
      ok?: boolean;
      account?: {
        email: string;
        displayName?: string;
        username?: string;
        plus?: JamrPlusStatus;
      };
    }>('/api/auth/me', {
      headers: { Authorization: `Bearer ${accountSession.token}` },
    }).then((res) => {
      if (cancelled || !res.ok || !res.data?.ok || !res.data.account) return;
      const acct = res.data.account;
      if (acct.username && !username) {
        handleSaveUsername(acct.username);
      }
      if (acct.plus) {
        const saved = savePlusStatus(acct.plus);
        setPlusStatus(saved);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [accountSession?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync JAMR LEGENDS identity & collect any newly unlocked badge notifications
  const enqueueUnlockedBadges = useCallback((items: UnlockedBadgeNotification[]) => {
    if (!Array.isArray(items) || items.length === 0) return;
    setBadgeUnlockQueue((prev) => {
      const existing = new Set(prev.map((x) => x.badgeId));
      const fresh = items.filter((x) => x && x.badgeId && !existing.has(x.badgeId));
      return fresh.length > 0 ? [...prev, ...fresh] : prev;
    });
  }, []);

  useEffect(() => {
    if (!playerName) return;
    let cancelled = false;
    void registerLegendIdentity({
      displayName: playerName,
      avatar: playerAvatar,
      avatarBg: playerAvatarBg,
      isPlus: hasPlus,
      accountToken: accountSession?.token,
    }).then((res) => {
      if (cancelled || !res?.playerKey) return;
      setMyLegendKey(res.playerKey);
      if (Array.isArray(res.newlyUnlocked) && res.newlyUnlocked.length > 0) {
        enqueueUnlockedBadges(res.newlyUnlocked);
      } else if (Array.isArray(res.profile?.unseenUnlocks) && res.profile.unseenUnlocks.length > 0) {
        enqueueUnlockedBadges(res.profile.unseenUnlocks);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [playerName, playerAvatar, playerAvatarBg, hasPlus, accountSession?.token, enqueueUnlockedBadges]);

  useEffect(() => {
    const onUnlocked = (e: Event) => {
      const ce = e as CustomEvent<UnlockedBadgeNotification[]>;
      if (Array.isArray(ce.detail) && ce.detail.length > 0) {
        enqueueUnlockedBadges(ce.detail);
      }
    };
    window.addEventListener('jamr:badges_unlocked', onUnlocked);
    return () => window.removeEventListener('jamr:badges_unlocked', onUnlocked);
  }, [enqueueUnlockedBadges]);

  const lastCatalogVersionRef = React.useRef<number | null>(null);

  const fetchCatalogData = useCallback(async () => {
    const catRes = await apiFetchJson<{
      catalogVersion?: number;
      games?: GameConfig[];
      barrahCategories?: BarrahCategory[];
    }>('/api/catalog');

    let shouldFetchJamrain = lastCatalogVersionRef.current === null;

    if (catRes.ok && catRes.data) {
      if (Array.isArray(catRes.data.games) && catRes.data.games.length > 0) {
        const byId = new Map(catRes.data.games.map((g) => [g.id, g]));
        const merged = DEFAULT_GAMES.map((def) => {
          const remote = byId.get(def.id);
          if (!remote) return def;
          return {
            ...def,
            ...remote,
            imageUrl: def.imageUrl || remote.imageUrl,
            bgGradient: def.bgGradient,
            accentColor: def.accentColor,
          };
        });
        const extras = catRes.data.games.filter(
          (g) => !DEFAULT_GAMES.some((d) => d.id === g.id)
        );
        setGames(
          [...merged, ...extras].filter((g) => g.id !== 'dub_mic' && g.id !== 'sound_mimic')
        );
      }
      if (Array.isArray(catRes.data.barrahCategories) && catRes.data.barrahCategories.length > 0) {
        setBarrahCategories(catRes.data.barrahCategories);
      }
      if (
        typeof catRes.data.catalogVersion === 'number' &&
        catRes.data.catalogVersion !== lastCatalogVersionRef.current
      ) {
        shouldFetchJamrain = true;
      }
    } else if (catRes.isHtmlOrStatic || catRes.networkError) {
      const localSnap = loadLocalStoreSnapshot();
      if (localSnap.games.length > 0) setGames(localSnap.games);
      if (localSnap.barrahCategories.length > 0) setBarrahCategories(localSnap.barrahCategories);
    }

    if (!shouldFetchJamrain) return;

    const jamRes = await apiFetchJson<{
      sections?: Section[];
      topics?: Topic[];
      questions?: Question[];
    }>('/api/jamrain/data');

    if (jamRes.ok && jamRes.data) {
      if (typeof catRes.data?.catalogVersion === 'number') {
        lastCatalogVersionRef.current = catRes.data.catalogVersion;
      }
      if (Array.isArray(jamRes.data.sections) && jamRes.data.sections.length > 0) {
        setSections(jamRes.data.sections);
      }
      if (Array.isArray(jamRes.data.topics) && jamRes.data.topics.length > 0) {
        setTopics(jamRes.data.topics);
      }
      if (Array.isArray(jamRes.data.questions) && jamRes.data.questions.length > 0) {
        setQuestions(jamRes.data.questions);
      }
    } else if (jamRes.isHtmlOrStatic || jamRes.networkError) {
      const localSnap = loadLocalStoreSnapshot();
      if (localSnap.sections.length > 0) setSections(localSnap.sections);
    }
  }, []);

  useEffect(() => {
    void fetchCatalogData();

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void fetchCatalogData();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    const catalogInterval = window.setInterval(() => {
      void fetchCatalogData();
    }, 15_000);

    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      clearInterval(catalogInterval);
    };
  }, [fetchCatalogData]);

  // Sync user presence & pull unread notifications periodically when @username is registered
  const syncUserPresence = useCallback(async () => {
    if (!username) return;
    await apiFetchJson('/api/users/sync-presence', {
      method: 'POST',
      body: JSON.stringify({
        username,
        playerId: getOrCreateSessionPlayerId(),
        displayName: playerName || 'لاعب جَمْر',
        avatar: playerAvatar,
        avatarBg: playerAvatarBg,
        roomCode: activeRoomCode,
        isPlus: hasPlus,
        plusGlow: hasPlus ? plusStatus.glow : undefined,
        plusTitle: hasPlus ? plusStatus.profileTitle : undefined,
        plusFrame: hasPlus ? plusStatus.avatarFrame : undefined,
        plusAnimation: hasPlus ? plusStatus.avatarAnimation : undefined,
      }),
    });
    const res = await apiFetchJson<{ ok?: boolean; notifications?: AppNotification[] }>(
      `/api/friends/state?username=${encodeURIComponent(username)}`
    );
    if (res.ok && res.data?.ok && Array.isArray(res.data.notifications)) {
      setNotifications(res.data.notifications);
    }
  }, [username, playerName, playerAvatar, playerAvatarBg, activeRoomCode, hasPlus, plusStatus]);

  useEffect(() => {
    if (!username) return;
    void syncUserPresence();
    const timer = window.setInterval(() => {
      void syncUserPresence();
    }, 15_000);
    return () => clearInterval(timer);
  }, [username, syncUserPresence]);

  const handleSaveName = (name: string) => {
    setPlayerName(name);
    try {
      window.localStorage.setItem('jamr_player_name', name);
    } catch {
      // ignore
    }
  };

  const handleSaveAvatar = (avatarId: string) => {
    const clean = sanitizeAvatarId(avatarId);
    setPlayerAvatar(clean);
    try {
      window.localStorage.setItem('jamr_player_avatar', clean);
    } catch {
      // ignore
    }
  };

  const handleSaveAvatarBg = (bg: string) => {
    const clean = sanitizeAvatarBg(bg);
    setPlayerAvatarBg(clean);
    try {
      window.localStorage.setItem('jamr_player_avatar_bg', clean);
    } catch {
      // ignore
    }
  };

  const handleSaveUsername = (uname: string) => {
    setUsername(uname);
    try {
      window.localStorage.setItem('jamr_username', uname);
    } catch {
      // ignore
    }
  };

  const handleIncomingNotification = useCallback((notif: AppNotification) => {
    setNotifications((prev) => {
      if (prev.some((n) => n.id === notif.id)) return prev;
      return [notif, ...prev].slice(0, 40);
    });
    setLiveToastNotif(notif);
    window.setTimeout(() => {
      setLiveToastNotif((curr) => (curr?.id === notif.id ? null : curr));
    }, 5500);
  }, []);

  // Poll persistent server notifications (e.g. when admin resolves player's bug report)
  const seenLegendNotifIdsRef = React.useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!myLegendKey) return;
    let cancelled = false;
    const check = async () => {
      const res = await apiFetchJson<{ ok?: boolean; notifications?: AppNotification[] }>(
        `/api/legends/notifications?legendKey=${encodeURIComponent(myLegendKey)}`
      );
      if (cancelled || !res.ok || !Array.isArray(res.data?.notifications)) return;
      const unread = res.data.notifications.filter((n) => !n.read && !seenLegendNotifIdsRef.current.has(n.id));
      if (unread.length > 0) {
        unread.forEach((n) => {
          seenLegendNotifIdsRef.current.add(n.id);
          handleIncomingNotification(n);
        });
        void apiFetchJson('/api/legends/notifications/read', {
          method: 'POST',
          body: JSON.stringify({ legendKey: myLegendKey }),
        });
      }
    };
    void check();
    const t = window.setInterval(() => void check(), 15000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [myLegendKey, handleIncomingNotification]);

  const handleClaimAdminUsername = useCallback(
    async (
      rawInput: string,
      explicitQrToken?: string
    ): Promise<{ ok: boolean; username?: string; error?: string }> => {
      const resolvedToken = explicitQrToken || extractAdminQrTokenFromPayload(rawInput) || '';
      const extractedHandle = extractAdminUsernameFromQrPayload(rawInput);
      const fallbackClean = rawInput.trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
      const cleanUname = extractedHandle || (resolvedToken ? '' : fallbackClean);

      if (!cleanUname && !resolvedToken) {
        return { ok: false, error: 'رابط أو كود اليوزر نيم غير صالح.' };
      }

      const res = await apiFetchJson<{
        ok?: boolean;
        error?: string;
        user?: {
          username: string;
          displayName?: string;
          avatar?: string;
          avatarBg?: string;
          isPlus?: boolean;
        };
      }>(
        '/api/users/claim-admin-qr',
        {
          method: 'POST',
          body: JSON.stringify({
            username: cleanUname || undefined,
            qrToken: resolvedToken || undefined,
            playerId: getOrCreateSessionPlayerId(),
            displayName: playerName || cleanUname || 'لاعب جَمْر',
            avatar: playerAvatar,
            avatarBg: playerAvatarBg,
          }),
        },
        { unlockStorageOnGesture: true }
      );

      if (res.ok && res.data?.ok && res.data.user) {
        const u = res.data.user;
        handleSaveUsername(u.username);
        if (u.displayName && !playerName) handleSaveName(u.displayName);
        if (u.avatar) handleSaveAvatar(u.avatar);
        if (u.avatarBg) handleSaveAvatarBg(u.avatarBg);
        if (u.isPlus && !isPlusActive(plusStatus)) {
          const now = Date.now();
          const upgraded = savePlusStatus({
            ...plusStatus,
            isActive: true,
            startedAt: now,
            expiresAt: now + ONE_YEAR_MS,
            activatedVia: 'admin',
            priceSar: 0,
            planLabel: 'جَمْر بلس — سنة كاملة',
          });
          setPlusStatus(upgraded);
        }
        SoundFX.playCorrect();
        handleIncomingNotification({
          id: `admin_claim_${Date.now()}`,
          type: 'system',
          title: 'تم استلام اليوزر نيم',
          body: `تم ربط حسابك باليوزر نيم @${u.username} بنجاح.`,
          createdAt: Date.now(),
          read: false,
        });
        return { ok: true, username: u.username };
      } else if ((res.isHtmlOrStatic || res.networkError) && cleanUname) {
        handleSaveUsername(cleanUname);
        SoundFX.playCorrect();
        handleIncomingNotification({
          id: `admin_claim_local_${Date.now()}`,
          type: 'system',
          title: 'تم حفظ اليوزر نيم',
          body: `تم تعيين اليوزر نيم @${cleanUname} لحسابك محلياً.`,
          createdAt: Date.now(),
          read: false,
        });
        return { ok: true, username: cleanUname };
      }
      return { ok: false, error: String(res.data?.error || 'تعذر استلام اليوزر نيم من الإدارة.') };
    },
    [playerName, playerAvatar, playerAvatarBg, plusStatus, handleIncomingNotification]
  );

  // URL invite / TV pair / admin username QR auto-detection (?room=, ?code=, ?tv=, ?assign_username=, ?claim_qr=)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = (params.get('room') || params.get('code') || '').trim().toUpperCase();
      if (roomParam) {
        setView({
          kind: 'online',
          tab: 'join',
          roomCode: roomParam.replace(/[^A-Z0-9]/g, ''),
          matchKey: Date.now(),
        });
      }
      const tvParam = (params.get('tv') || '').trim().toUpperCase();
      if (tvParam) {
        setTvCastState({
          mode: 'pair_from_phone',
          initialPairTvCode: tvParam.replace(/[^A-Z0-9]/g, ''),
        });
      }
      const assignUsernameParam = (
        params.get('assign_username') ||
        params.get('claim_username') ||
        params.get('admin_user') ||
        params.get('u') ||
        ''
      ).trim();
      const claimQrParam = (params.get('claim_qr') || params.get('qr_token') || '').trim();
      if (assignUsernameParam || claimQrParam) {
        void handleClaimAdminUsername(assignUsernameParam || claimQrParam, claimQrParam || undefined);
      }
      const liveOverlayParam = (params.get('liveOverlay') || '').trim().toUpperCase();
      if (liveOverlayParam) {
        setView({ kind: 'live', overlayLiveId: liveOverlayParam });
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUpdatePlus = (next: JamrPlusStatus) => {
    const saved = savePlusStatus(next);
    setPlusStatus(saved);
  };

  const handleAuthSuccess = (
    session: AccountSessionState,
    accountPlus?: JamrPlusStatus,
    plusExpired?: boolean
  ) => {
    saveAccountSession(session);
    setAccountSession(session);
    if (plusExpired) {
      const expiredReset = savePlusStatus(
        createDefaultPlusStatus({
          isActive: false,
          expiresAt: accountPlus?.expiresAt,
        })
      );
      setPlusStatus(expiredReset);
      handleIncomingNotification({
        id: `plus_exp_${Date.now()}`,
        type: 'system',
        title: 'انتهت سنة اشتراك جَمْر بلس',
        body: 'انتهى اشتراكك السنوي، يمكنك التجديد الآن لتفعيل كافة المزايا من جديد.',
        createdAt: Date.now(),
        read: false,
      });
    } else if (accountPlus && isPlusActive(accountPlus)) {
      const saved = savePlusStatus(accountPlus);
      setPlusStatus(saved);
    }
  };

  const handleLogout = () => {
    saveAccountSession(null);
    setAccountSession(null);
  };

  const handleOpenAvatarCropper = () => {
    if (!isPlusActive(plusStatus)) return;
    setShowAvatarCropperModal(true);
  };

  // Unlock full Plus features when user enters secret code "pls1" or "pls"
  const handleUnlockPlusViaCode = async () => {
    const now = Date.now();
    const optimisticUnlocked: JamrPlusStatus = {
      ...plusStatus,
      isActive: true,
      startedAt: now,
      expiresAt: now + ONE_YEAR_MS,
      paymentMethod: 'free_pass',
      priceSar: 0,
      activatedVia: 'hidden_pass',
      planLabel: 'تفعيل خاص (pls1)',
    };

    handleUpdatePlus(optimisticUnlocked);
    SoundFX.playWin();
    confetti({ particleCount: 95, spread: 75, origin: { y: 0.6 } });
    handleIncomingNotification({
      id: `plus_code_${now}`,
      type: 'system',
      title: 'تم تفعيل المزايا الخاصة',
      body: 'تم فتح جميع الشخصيات والأنميشن وحزم الألوان والعرض على الشاشة بنجاح.',
      createdAt: now,
      read: false,
    });
    setPlusPromoReason(undefined);
    setShowPlusModal(true);

    try {
      const headers: Record<string, string> = {};
      if (accountSession?.token) {
        headers.Authorization = `Bearer ${accountSession.token}`;
      }
      const res = await apiFetchJson<{ ok?: boolean; plus?: JamrPlusStatus }>(
        '/api/plus/free-unlock',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ accountToken: accountSession?.token }),
        },
        { unlockStorageOnGesture: true }
      );
      if (res.ok && res.data?.ok && res.data.plus) {
        handleUpdatePlus(res.data.plus);
      }
    } catch {
      // keep optimistic local unlock active
    }
  };

  const handleActivateEduMode = () => {
    saveEduMode(true);
    setEduMode(true);
    setOnlineMatchActive(false);
    setActiveRoomCode(null);
    setView({ kind: 'home' });
    SoundFX.playCorrect();
    confetti({
      particleCount: 85,
      spread: 75,
      origin: { y: 0.6 },
      colors: ['#16A34A', '#10B981', '#22C55E', '#BBF7D0'],
    });
    handleIncomingNotification({
      id: `edu_mode_on_${Date.now()}`,
      type: 'system',
      title: 'تم تفعيل الوضع التعليمي',
      body: 'تغيّر مظهر المنصة إلى اللون الأخضر وتم إخفاء جميع الألعاب.',
      createdAt: Date.now(),
      read: false,
    });
  };

  const handleRemoveEduMode = () => {
    saveEduMode(false);
    setEduMode(false);
    SoundFX.playClick();
    handleIncomingNotification({
      id: `edu_mode_off_${Date.now()}`,
      type: 'system',
      title: 'تمت إزالة الوضع التعليمي',
      body: 'عادت المنصة والألعاب إلى وضعها العادي.',
      createdAt: Date.now(),
      read: false,
    });
  };

  const handleActivateGalaxyMode = () => {
    saveGalaxyMode(true);
    setGalaxyMode(true);
    SoundFX.playWin();
    confetti({
      particleCount: 110,
      spread: 90,
      origin: { y: 0.55 },
      colors: ['#8B5CF6', '#22D3EE', '#D946EF', '#FFFFFF'],
    });
    handleIncomingNotification({
      id: `galaxy_mode_on_${Date.now()}`,
      type: 'system',
      title: 'تم تفعيل وضع المجرة (Galaxy)',
      body: 'تحوّل مظهر المنصة والألعاب إلى الطابع الفضائي والكوني.',
      createdAt: Date.now(),
      read: false,
    });
  };

  const handleRemoveGalaxyMode = () => {
    saveGalaxyMode(false);
    setGalaxyMode(false);
    SoundFX.playClick();
    handleIncomingNotification({
      id: `galaxy_mode_off_${Date.now()}`,
      type: 'system',
      title: 'تم إيقاف وضع المجرة',
      body: 'عادت المنصة إلى مظهرها المعتاد.',
      createdAt: Date.now(),
      read: false,
    });
  };

  const handleActivateHackerMode = () => {
    saveHackerMode(true);
    setHackerMode(true);
    SoundFX.playWin();
    confetti({
      particleCount: 95,
      spread: 85,
      origin: { y: 0.55 },
      colors: ['#00FF41', '#00C853', '#D9FFE2', '#021205'],
    });
    handleIncomingNotification({
      id: `hacker_mode_on_${Date.now()}`,
      type: 'system',
      title: 'تم اختراق النظام (1010)',
      body: 'تم تفعيل وضع الماتريكس الأخضر مع مؤثرات القلتش والشاشة البرمجية.',
      createdAt: Date.now(),
      read: false,
    });
  };

  const handleRemoveHackerMode = () => {
    saveHackerMode(false);
    setHackerMode(false);
    SoundFX.playClick();
    handleIncomingNotification({
      id: `hacker_mode_off_${Date.now()}`,
      type: 'system',
      title: 'تم إيقاف وضع الهكر (1010)',
      body: 'عادت المنصة إلى مظهرها المعتاد.',
      createdAt: Date.now(),
      read: false,
    });
  };

  const handleActivateMouseMode = () => {
    saveMouseMode(true);
    setMouseMode(true);
    SoundFX.playCorrect();
    handleIncomingNotification({
      id: `mouse_mode_on_${Date.now()}`,
      type: 'system',
      title: 'تم تفعيل الماوس البرتقالي (mouse)',
      body: 'اسحب إصبعك أو حرّك المؤشر لتجربة ذيل الماوس البرتقالي.',
      createdAt: Date.now(),
      read: false,
    });
  };

  const handleRemoveMouseMode = () => {
    saveMouseMode(false);
    setMouseMode(false);
    SoundFX.playClick();
  };

  const handleActivateAlhamdanMode = () => {
    saveAlhamdanArmed(true);
    setAlhamdanArmed(true);
    SoundFX.playWin();
    handleIncomingNotification({
      id: `alhamdan_armed_${Date.now()}`,
      type: 'system',
      title: 'كود سري مفعّل: alhamdan',
      body: 'سيُفتح لك تلقائياً عند الاقتراب من الخسارة داخل أي مباراة أونلاين فقط.',
      createdAt: Date.now(),
      read: false,
    });
  };

  const handleRemoveAlhamdanMode = () => {
    saveAlhamdanArmed(false);
    setAlhamdanArmed(false);
    SoundFX.playClick();
    handleIncomingNotification({
      id: `alhamdan_removed_${Date.now()}`,
      type: 'system',
      title: 'تم حذف كود alhamdan',
      body: 'تم إيقاف الكود السري وعدم استعماله.',
      createdAt: Date.now(),
      read: false,
    });
  };

  const handleUnlockAdmin = (token: string | null) => {
    if (!isClientOnDevAdminHost() || !token) return;
    setAdminUnlocked(true);
    setAdminToken(token);
    setShowAdminModal(true);
    SoundFX.playWin();
    handleIncomingNotification({
      id: `admin2_on_${Date.now()}`,
      type: 'system',
      title: 'تم تفعيل صلاحيات الأدمن',
      body: 'يمكنك الآن الوصول إلى لوحة القيادة الفائقة للأدمن من قائمة المزيد.',
      createdAt: Date.now(),
      read: false,
    });
  };

  const handleDisableAdmin = () => {
    setAdminUnlocked(false);
    setAdminToken(null);
    setShowAdminModal(false);
  };

  const handleActivateLiveMode = () => {
    saveLiveModeUnlocked(true);
    setLiveUnlocked(true);
    setOnlineMatchActive(false);
    setActiveRoomCode(null);
    setView({ kind: 'live' });
    SoundFX.playWin();
    confetti({
      particleCount: 95,
      spread: 80,
      origin: { y: 0.6 },
      colors: ['#FF0050', '#00F2EA', '#FFFFFF'],
    });
    handleIncomingNotification({
      id: `live_mode_on_${Date.now()}`,
      type: 'system',
      title: 'تم تفعيل جَمْر لايف',
      body: 'اربط حسابك في تيك توك وابدأ ألعاب البث المباشر مع المتابعين!',
      createdAt: Date.now(),
      read: false,
    });
  };

  const handleActivateWhjMode = () => {
    setOnlineMatchActive(false);
    setActiveRoomCode(null);
    setShowAdminModal(false);
    setShowPlusModal(false);
    setView({ kind: 'whj' });
    SoundFX.playWin();
  };

  const handleExitWhjMode = () => {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
    SoundFX.playClick();
    setView({ kind: 'home' });
  };

  const openOfflineGame = (game: GameConfig) => {
    if (game.underMaintenance || !game.isActive) {
      setMaintenanceGame(game);
      return;
    }
    setView({ kind: 'offline', game, matchKey: Date.now() });
  };

  const handleJoinRoomDirect = (code: string) => {
    setView({
      kind: 'online',
      tab: 'join',
      roomCode: code.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''),
      matchKey: Date.now(),
    });
  };

  const handleResetMatch = () => {
    if (view.kind === 'offline') {
      setView({ kind: 'offline', game: view.game, matchKey: Date.now() });
    } else if (view.kind === 'online') {
      setView({ ...view, matchKey: Date.now() });
      setOnlineMatchActive(false);
    }
  };

  const isInMatch = view.kind === 'offline' || (view.kind === 'online' && onlineMatchActive);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <CharacterReactionProvider>
      <div className="min-h-screen flex flex-col bg-transparent text-[#23140E] relative">
        <MouseTrailOverlay
          virtualMouseEnabled={mouseMode}
          onDisableVirtualMouse={handleRemoveMouseMode}
        />
        {hackerMode && view.kind !== 'live' && view.kind !== 'whj' && (
          <HackerMatrixOverlay />
        )}
        {galaxyMode && !hackerMode && view.kind !== 'live' && view.kind !== 'whj' && (
          <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
            <img
              src="/assets/galaxy_bg_clean.jpg"
              alt=""
              className="w-full h-full object-cover opacity-85 scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#050312]/45 via-transparent to-[#050312]/70" />
            <span className="absolute top-[12%] left-[10%] w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_12px_#fff] animate-pulse" />
            <span className="absolute top-[22%] right-[16%] w-1 h-1 rounded-full bg-cyan-300 shadow-[0_0_10px_#22D3EE] animate-pulse" />
            <span className="absolute top-[48%] left-[24%] w-1 h-1 rounded-full bg-fuchsia-300 shadow-[0_0_10px_#E879F9] animate-pulse" />
            <span className="absolute bottom-[18%] right-[22%] w-1.5 h-1.5 rounded-full bg-violet-200 shadow-[0_0_14px_#C4B5FD] animate-pulse" />
            <span className="absolute bottom-[30%] left-[8%] w-1 h-1 rounded-full bg-white shadow-[0_0_10px_#fff] animate-pulse" />
            <div className="absolute -top-32 left-1/4 w-96 h-96 rounded-full bg-violet-600/20 blur-3xl" />
            <div className="absolute -bottom-32 right-1/4 w-96 h-96 rounded-full bg-cyan-500/15 blur-3xl" />
          </div>
        )}
        {view.kind !== 'whj' && (
        <Header
          playerName={playerName}
          playerAvatar={playerAvatar}
          playerAvatarBg={playerAvatarBg}
          username={username}
          plusStatus={plusStatus}
          accountSession={accountSession}
          unreadNotifications={unreadCount}
          activeCheatsCount={activeCheats.length}
          onUpdatePlayerName={handleSaveName}
          onUpdatePlayerAvatar={handleSaveAvatar}
          onUpdatePlayerAvatarBg={handleSaveAvatarBg}
          onOpenAvatarCropper={handleOpenAvatarCropper}
          isInMatch={isInMatch}
          isHome={view.kind === 'home'}
          onGoHome={() => {
            setOnlineMatchActive(false);
            setActiveRoomCode(null);
            setView({ kind: 'home' });
          }}
          onResetMatch={handleResetMatch}
          onOpenRules={() => setShowRulesModal(true)}
          onOpenFriends={() => setFriendsModalTab('friends')}
          onOpenNotifications={() => setFriendsModalTab('notifications')}
          onOpenPlusModal={() => {
            setPlusPromoReason(undefined);
            setShowPlusModal(true);
          }}
          onOpenAuthModal={() => setShowAuthModal(true)}
          onOpenTvCast={() =>
            setTvCastState({ mode: 'tv_screen', roomCode: activeRoomCode || undefined })
          }
          onOpenSecretCodes={() => setShowSecretCodesModal(true)}
          onOpenReport={() => setShowReportModal(true)}
          eduMode={eduMode}
          onRemoveEduMode={handleRemoveEduMode}
          galaxyMode={galaxyMode}
          onRemoveGalaxyMode={handleRemoveGalaxyMode}
          hackerMode={hackerMode}
          onRemoveHackerMode={handleRemoveHackerMode}
          mouseMode={mouseMode}
          onRemoveMouseMode={handleRemoveMouseMode}
          adminUnlocked={adminUnlocked}
          onOpenAdminPanel={() => setShowAdminModal(true)}
          liveUnlocked={liveUnlocked}
          onOpenJamrLive={() => setView({ kind: 'live' })}
          onOpenLegends={() => {
            setOnlineMatchActive(false);
            setView({ kind: 'legends' });
          }}
          onOpenMyLegendProfile={() => {
            if (myLegendKey) setViewingLegendKey(myLegendKey);
            else setView({ kind: 'legends' });
          }}
        />
        )}

        {/* Real-time Push Notification Toast */}
        {liveToastNotif && (
          <div className="fixed top-20 left-4 z-50 max-w-xs w-full rounded-2xl bg-white border-2 border-orange-400 shadow-2xl p-3.5 flex items-start justify-between gap-2.5 animate-bounce">
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-black text-orange-700">{liveToastNotif.title}</div>
              <div className="text-xs text-[#23140E] line-clamp-2">{liveToastNotif.body}</div>
              {liveToastNotif.roomCode && (
                <button
                  type="button"
                  onClick={() => {
                    const code = liveToastNotif.roomCode!;
                    setLiveToastNotif(null);
                    handleJoinRoomDirect(code);
                  }}
                  className="mt-1 px-3 py-1 rounded-lg bg-orange-500 text-white text-[11px] font-black cursor-pointer"
                >
                  انضمام الآن
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLiveToastNotif(null)}
              className="text-xs text-[#7C5D4F] font-black cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        <main className="flex-1 relative z-10">
          {view.kind === 'home' && (
            <HomeScreen
              games={visibleGames}
              playerName={playerName || 'لاعب جَمْر'}
              playerAvatar={playerAvatar}
              playerAvatarBg={playerAvatarBg}
              plusStatus={plusStatus}
              eduMode={eduMode}
              galaxyMode={galaxyMode}
              onUpdatePlayerName={handleSaveName}
              onUpdatePlayerAvatar={handleSaveAvatar}
              onUpdatePlayerAvatarBg={handleSaveAvatarBg}
              onOpenAvatarCropper={handleOpenAvatarCropper}
              onOpenPlusModal={() => {
                setPlusPromoReason(undefined);
                setShowPlusModal(true);
              }}
              onOpenTvCast={() =>
                setTvCastState({ mode: 'tv_screen', roomCode: activeRoomCode || undefined })
              }
              onSelectOfflineGame={openOfflineGame}
              onSelectOnlineCreate={(gameId) =>
                setView({ kind: 'online', tab: 'create', gameId, matchKey: Date.now() })
              }
              onSelectOnlineJoin={() =>
                setView({ kind: 'online', tab: 'join', matchKey: Date.now() })
              }
              onShowMaintenance={(g) => setMaintenanceGame(g)}
              onOpenLegends={() => setView({ kind: 'legends' })}
              onOpenMyLegendProfile={() => {
                if (myLegendKey) setViewingLegendKey(myLegendKey);
                else setView({ kind: 'legends' });
              }}
            />
          )}

          {view.kind === 'offline' && (
            <OfflineGameRunner
              key={view.matchKey}
              game={view.game}
              playerName={playerName || 'لاعب جَمْر'}
              playerAvatar={playerAvatar}
              playerAvatarBg={playerAvatarBg}
              sections={sections}
              topics={topics}
              questions={questions}
              barrahCategories={barrahCategories}
              onQuestionsAdded={(added) => {
                if (!Array.isArray(added) || added.length === 0) return;
                setQuestions((prev) => {
                  const seen = new Set(prev.map((q) => q.id));
                  const fresh = added.filter((q) => q && q.id && !seen.has(q.id));
                  return fresh.length > 0 ? [...fresh, ...prev] : prev;
                });
              }}
              onJoinOnlineRoom={(code, name) => {
                if (name) handleSaveName(name);
                setView({
                  kind: 'online',
                  tab: 'join',
                  roomCode: code,
                  matchKey: Date.now(),
                });
              }}
              onExit={() => setView({ kind: 'home' })}
            />
          )}

          {view.kind === 'online' && (
            <OnlineGameView
              key={view.matchKey}
              initialTab={view.tab}
              initialGameId={view.gameId}
              initialRoomCode={view.roomCode}
              playerName={playerName}
              playerAvatar={playerAvatar}
              playerAvatarBg={playerAvatarBg}
              username={username}
              plusStatus={plusStatus}
              alhamdanArmed={alhamdanArmed}
              onRemoveAlhamdanCode={handleRemoveAlhamdanMode}
              onUpdatePlayerAvatar={handleSaveAvatar}
              onUpdatePlayerAvatarBg={handleSaveAvatarBg}
              onOpenAvatarCropper={handleOpenAvatarCropper}
              onOpenTvCast={(rc) =>
                setTvCastState({ mode: 'tv_screen', roomCode: rc || activeRoomCode || undefined })
              }
              onClaimAdminUsername={(uname, tok) => void handleClaimAdminUsername(uname, tok)}
              onPairTvCode={(tvCode) =>
                setTvCastState({
                  mode: 'pair_from_phone',
                  initialPairTvCode: tvCode,
                  roomCode: activeRoomCode || undefined,
                })
              }
              onOpenFriendsInvite={() => setFriendsModalTab('friends')}
              onRoomCodeChange={setActiveRoomCode}
              onNotification={handleIncomingNotification}
              onCatalogUpdated={() => void fetchCatalogData()}
              games={visibleGames}
              barrahCategories={barrahCategories}
              onMatchStateChange={setOnlineMatchActive}
              onOpenLegendProfile={(lk) => setViewingLegendKey(lk)}
              onExit={() => {
                setOnlineMatchActive(false);
                setActiveRoomCode(null);
                setView({ kind: 'home' });
              }}
            />
          )}

          {view.kind === 'live' && (
            <JamrLiveStudio
              hostPlayerId={getOrCreateSessionPlayerId()}
              overlayLiveId={view.overlayLiveId}
              onExit={() => setView({ kind: 'home' })}
            />
          )}

          {view.kind === 'whj' && (
            <div className="fixed inset-0 z-[100] bg-[#140b33]">
              <iframe
                src="/assets/aistudio/index_cf39980d.html"
                title="وهج | WHJ"
                allow="fullscreen; pointer-lock; autoplay"
                className="w-full h-full border-0 bg-[#140b33] block"
              />
              <button
                type="button"
                onClick={handleExitWhjMode}
                className="fixed top-12 left-3 z-[120] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#140b33]/85 hover:bg-[#23144f] border border-[#f5c96a]/75 text-[#f5c96a] font-black text-xs sm:text-sm shadow-lg backdrop-blur-md cursor-pointer transition-all"
              >
                <ArrowRight className="w-4 h-4" />
                <span>رجوع إلى جَمْر</span>
              </button>
            </div>
          )}

          {view.kind === 'legends' && (
            <LegendsPage
              myLegendKey={myLegendKey}
              onOpenProfile={(lk) => setViewingLegendKey(lk)}
              onBack={() => setView({ kind: 'home' })}
            />
          )}
        </main>

        {view.kind !== 'whj' && <Footer onOpenReport={() => setShowReportModal(true)} />}

        {/* Zero-Login First-Load Name + Character Onboarding */}
        {!playerName && (
          <NameOnboardingModal
            initialAvatar={playerAvatar}
            initialAvatarBg={playerAvatarBg}
            isPlus={hasPlus}
            onOpenAvatarCropper={handleOpenAvatarCropper}
            onConfirm={(name, avatarId, avatarBg) => {
              handleSaveName(name);
              handleSaveAvatar(avatarId);
              handleSaveAvatarBg(avatarBg);
            }}
          />
        )}

        {showRulesModal && (
          <HowToPlayModal
            games={visibleGames}
            initialGameId={view.kind === 'offline' ? view.game.id : undefined}
            onClose={() => setShowRulesModal(false)}
          />
        )}

        {showReportModal && (
          <BugReportModal
            games={visibleGames}
            defaultReporterName={playerName}
            reporterUsername={username}
            onClose={() => setShowReportModal(false)}
          />
        )}

        {showPlusModal && (
          <JamrPlusModal
            plusStatus={plusStatus}
            accountSession={accountSession}
            playerName={playerName || 'لاعب جَمْر'}
            playerAvatar={playerAvatar}
            playerAvatarBg={playerAvatarBg}
            username={username}
            promoBannerReason={plusPromoReason}
            onUpdatePlus={handleUpdatePlus}
            onAuthSuccess={handleAuthSuccess}
            onUpdatePlayerAvatar={handleSaveAvatar}
            onOpenAvatarCropper={() => {
              setShowPlusModal(false);
              handleOpenAvatarCropper();
            }}
            onOpenTvCast={() => {
              setShowPlusModal(false);
              setTvCastState({ mode: 'tv_screen', roomCode: activeRoomCode || undefined });
            }}
            onClose={() => {
              setShowPlusModal(false);
              setPlusPromoReason(undefined);
            }}
          />
        )}

        {showAuthModal && (
          <AuthModal
            accountSession={accountSession}
            plusStatus={plusStatus}
            playerName={playerName || 'لاعب جَمْر'}
            username={username}
            avatar={playerAvatar}
            avatarBg={playerAvatarBg}
            onAuthSuccess={handleAuthSuccess}
            onLogout={handleLogout}
            onClose={() => setShowAuthModal(false)}
          />
        )}

        {tvCastState && (
          <TvCastModal
            mode={tvCastState.mode}
            initialPairTvCode={tvCastState.initialPairTvCode}
            activeRoomCode={tvCastState.roomCode || activeRoomCode}
            accountSession={accountSession}
            plusStatus={plusStatus}
            playerName={playerName || 'لاعب جَمْر'}
            username={username}
            onClose={() => setTvCastState(null)}
          />
        )}

        {showSecretCodesModal && (
          <SecretCodesModal
            onUnlockPlus={() => {
              setShowSecretCodesModal(false);
              void handleUnlockPlusViaCode();
            }}
            onActivateEduMode={() => {
              setShowSecretCodesModal(false);
              handleActivateEduMode();
            }}
            onActivateLiveMode={() => {
              setShowSecretCodesModal(false);
              handleActivateLiveMode();
            }}
            onActivateGalaxyMode={() => {
              setShowSecretCodesModal(false);
              handleActivateGalaxyMode();
            }}
            onActivateWhjMode={() => {
              setShowSecretCodesModal(false);
              handleActivateWhjMode();
            }}
            onActivateHackerMode={() => {
              setShowSecretCodesModal(false);
              handleActivateHackerMode();
            }}
            onActivateMouseMode={() => {
              setShowSecretCodesModal(false);
              handleActivateMouseMode();
            }}
            onActivateAlhamdanMode={() => {
              setShowSecretCodesModal(false);
              handleActivateAlhamdanMode();
            }}
            alhamdanArmed={alhamdanArmed}
            onRemoveAlhamdanMode={handleRemoveAlhamdanMode}
            onUnlockAdmin={(tok) => {
              setShowSecretCodesModal(false);
              handleUnlockAdmin(tok);
            }}
            onTropheUnlocked={(newly, pk) => {
              setShowSecretCodesModal(false);
              if (pk) {
                setStoredLegendKey(pk);
                setMyLegendKey(pk);
              }
              const list = (newly || []) as UnlockedBadgeNotification[];
              if (list.length > 0) {
                enqueueUnlockedBadges(list);
              }
              handleIncomingNotification({
                id: `trophe_on_${Date.now()}`,
                type: 'system',
                title: 'تم فتح جميع الإنجازات (trophe)',
                body: 'يمكنك الآن مشاهدة كل الشارات السرية وطريقة الحصول عليها من ملف إنجازاتك.',
                createdAt: Date.now(),
                read: false,
              });
              if (pk || myLegendKey) {
                setViewingLegendKey(pk || myLegendKey);
              }
            }}
            onCheatActivated={(updated) => setActiveCheats(updated)}
            onClose={() => setShowSecretCodesModal(false)}
          />
        )}

        {showAdminModal && adminUnlocked && isClientOnDevAdminHost() && (
          <AdminPerksModal
            adminToken={adminToken}
            games={games}
            hasPlus={hasPlus}
            eduMode={eduMode}
            galaxyMode={galaxyMode}
            liveUnlocked={liveUnlocked}
            onTogglePlus={() => {
              if (hasPlus) {
                const disabled = createDefaultPlusStatus();
                handleUpdatePlus(disabled);
              } else {
                void handleUnlockPlusViaCode();
              }
            }}
            onToggleEdu={() => {
              if (eduMode) handleRemoveEduMode();
              else handleActivateEduMode();
            }}
            onToggleGalaxy={() => {
              if (galaxyMode) handleRemoveGalaxyMode();
              else handleActivateGalaxyMode();
            }}
            onToggleLive={() => {
              const next = !liveUnlocked;
              saveLiveModeUnlocked(next);
              setLiveUnlocked(next);
            }}
            onResetJamrainHistory={() => {
              try {
                window.localStorage.removeItem('jamr_jamrain_used_qids_v1');
              } catch {
                // ignore
              }
            }}
            onCatalogUpdated={() => void fetchCatalogData()}
            onDisableAdmin={handleDisableAdmin}
            onClose={() => setShowAdminModal(false)}
          />
        )}

        {friendsModalTab && (
          <FriendsAndNotificationsModal
            initialTab={friendsModalTab}
            username={username}
            displayName={playerName || 'لاعب جَمْر'}
            avatar={playerAvatar}
            avatarBg={playerAvatarBg}
            plusStatus={plusStatus}
            activeRoomCode={activeRoomCode}
            notifications={notifications}
            onUsernameSaved={handleSaveUsername}
            onClaimAdminPayload={handleClaimAdminUsername}
            onNotificationsChange={setNotifications}
            onJoinRoomDirect={handleJoinRoomDirect}
            onClose={() => setFriendsModalTab(null)}
          />
        )}

        {showAvatarCropperModal && (
          <AvatarCropperModal
            onSave={(croppedDataUrl) => {
              handleSaveAvatar(croppedDataUrl);
              setShowAvatarCropperModal(false);
            }}
            onClose={() => setShowAvatarCropperModal(false)}
          />
        )}

        {maintenanceGame && (
          <MaintenanceModal
            game={maintenanceGame}
            onClose={() => setMaintenanceGame(null)}
          />
        )}

        {viewingLegendKey && (
          <PlayerLegendProfileModal
            playerKey={viewingLegendKey}
            accountToken={accountSession?.token}
            onClose={() => setViewingLegendKey(null)}
          />
        )}

        {badgeUnlockQueue.length > 0 && (
          <BadgeUnlockCelebration
            queue={badgeUnlockQueue}
            onDismissAll={() => {
              setBadgeUnlockQueue([]);
              if (myLegendKey) {
                void ackLegendUnlocks(accountSession?.token);
              }
            }}
            onOpenProfile={() => {
              setBadgeUnlockQueue([]);
              if (myLegendKey) {
                void ackLegendUnlocks(accountSession?.token);
                setViewingLegendKey(myLegendKey);
              }
            }}
          />
        )}
      </div>
    </CharacterReactionProvider>
  );
}
