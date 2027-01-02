import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  LogIn,
  Trash2,
  UserCheck,
  Users,
  X,
  DoorOpen,
} from 'lucide-react';
import { AppNotification, JamrPlusStatus } from '../types/jamr';
import { CharacterAvatar } from './CharacterAvatar';
import { SoundFX } from '../utils/soundFx';
import { loadRoomFriends, removeRoomFriend, RoomFriend } from '../utils/roomFriendsStore';

export interface FriendSummary {
  username?: string;
  displayName: string;
  avatar: string;
  avatarBg?: string;
  isPlus?: boolean;
  plusGlow?: JamrPlusStatus['glow'];
  plusAnimation?: string;
  isOnline?: boolean;
  roomCode?: string | null;
  gameId?: string | null;
  gameTitle?: string;
}

interface FriendsAndNotificationsModalProps {
  initialTab?: 'friends' | 'notifications';
  username?: string;
  displayName?: string;
  avatar?: string;
  avatarBg?: string;
  plusStatus?: JamrPlusStatus;
  activeRoomCode?: string | null;
  notifications: AppNotification[];
  onUsernameSaved?: (username: string) => void;
  onClaimAdminPayload?: (rawOrUrl: string, token?: string) => Promise<{ ok: boolean; username?: string; error?: string }>;
  onNotificationsChange: (notifications: AppNotification[]) => void;
  onJoinRoomDirect: (roomCode: string) => void;
  onClose: () => void;
}

export const FriendsAndNotificationsModal: React.FC<FriendsAndNotificationsModalProps> = ({
  initialTab = 'friends',
  activeRoomCode,
  notifications,
  onNotificationsChange,
  onJoinRoomDirect,
  onClose,
}) => {
  const [tab, setTab] = useState<'friends' | 'notifications'>(initialTab);
  const [notifFilter, setNotifFilter] = useState<'all' | 'friend_request' | 'room_invite' | 'room_chat'>('all');
  const [friends, setFriends] = useState<RoomFriend[]>(() => loadRoomFriends());

  useEffect(() => {
    setFriends(loadRoomFriends());
  }, []);

  const handleRemoveFriend = (id: string) => {
    SoundFX.playClick();
    setFriends(removeRoomFriend(id));
  };

  const markAllRead = () => {
    SoundFX.playClick();
    onNotificationsChange(notifications.map((n) => ({ ...n, read: true })));
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const filteredNotifications = notifications.filter((n) =>
    notifFilter === 'all' ? true : n.type === notifFilter
  );

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#23140E]/55 backdrop-blur-md p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-3xl bg-white border-2 border-amber-300 shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-200 bg-[#FFF8EE]">
          <div className="flex items-center gap-2.5">
            {tab === 'friends' ? (
              <Users className="w-5 h-5 text-orange-500" />
            ) : (
              <Bell className="w-5 h-5 text-orange-500" />
            )}
            <h2 className="text-lg font-black text-[#23140E]">
              {tab === 'friends' ? 'الأصدقاء' : 'مركز الإشعارات'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white hover:bg-amber-100 border border-amber-200 text-[#5A3E32] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="grid grid-cols-2 gap-2 p-3 bg-[#FFFDF9] border-b border-amber-100">
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer ${
              tab === 'friends'
                ? 'bg-gradient-to-l from-orange-500 to-amber-500 text-white shadow-sm'
                : 'bg-[#FFF8EE] text-[#5A3E32] border border-amber-200'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>الأصدقاء ({friends.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('notifications')}
            className={`py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer ${
              tab === 'notifications'
                ? 'bg-gradient-to-l from-teal-500 to-emerald-500 text-white shadow-sm'
                : 'bg-[#FFF8EE] text-[#5A3E32] border border-amber-200'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>الإشعارات</span>
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
                {unreadCount}
              </span>
            )}
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {tab === 'friends' ? (
            <>
              <div className="rounded-2xl bg-[#FFF8EE] border-2 border-amber-200 p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                  <DoorOpen className="w-5 h-5" />
                </div>
                <div className="space-y-1 text-xs">
                  <div className="font-black text-[#23140E]">إضافة الأصدقاء تتم من داخل الغرف فقط</div>
                  <p className="text-[#5A3E32] font-readex leading-relaxed">
                    تم إلغاء نظام اليوزر نيم بالكامل. عندما تدخل أي غرفة أونلاين مع أصدقائك، اضغط زر
                    {' '}
                    <span className="font-black text-teal-700">«إضافة صديق»</span>
                    {' '}
                    بجانب اسم أي لاعب ليصله طلب صداقة مباشر داخل الغرفة!
                  </p>
                  {activeRoomCode && (
                    <div className="pt-1 text-[11px] font-black text-emerald-700">
                      أنت الآن داخل الغرفة ({activeRoomCode}) — يمكنك إضافة اللاعبين من قائمة المتواجدين.
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-black text-[#5A3E32]">
                  قائمة أصدقائك ({friends.length})
                </h3>
                {friends.length === 0 ? (
                  <div className="rounded-2xl bg-[#FFFDF9] border border-amber-100 p-8 text-center text-xs text-[#7C5D4F]">
                    لا يوجد أصدقاء مضافون بعد. ادخل غرفة أونلاين واضغط «إضافة صديق» بجانب من تلعب معهم!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {friends.map((fr) => (
                      <div
                        key={fr.id}
                        className="rounded-2xl bg-white border border-amber-200 p-3.5 space-y-2.5 shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CharacterAvatar
                              avatarId={fr.avatar}
                              backgroundColor={fr.avatarBg}
                              size={40}
                              interactive={false}
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-black text-[#23140E] truncate">
                                {fr.displayName}
                              </div>
                              <div className="text-[10px] font-bold text-[#6B4E40]">
                                صديق من الغرف
                                {fr.lastRoomCode ? ` • آخر غرفة: ${fr.lastRoomCode}` : ''}
                              </div>
                            </div>
                          </div>
                          <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          {fr.lastRoomCode && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onJoinRoomDirect(fr.lastRoomCode!);
                              }}
                              className="flex-1 px-3 py-1.5 rounded-xl bg-gradient-to-l from-teal-500 to-emerald-500 text-white text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <LogIn className="w-3.5 h-3.5" />
                              <span>دخول آخر غرفة</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveFriend(fr.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                            title="إزالة صديق"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>إزالة</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: 'الكل' },
                    { id: 'friend_request', label: 'طلبات صداقة' },
                    { id: 'room_invite', label: 'دعوات الغرف' },
                    { id: 'room_chat', label: 'شات الغرفة' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setNotifFilter(f.id as typeof notifFilter)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                        notifFilter === f.id
                          ? 'bg-orange-500 text-white'
                          : 'bg-[#FFF8EE] text-[#5A3E32] border border-amber-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="text-xs font-black text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span>تحديد الكل كمقروء</span>
                  </button>
                )}
              </div>

              {filteredNotifications.length === 0 ? (
                <div className="rounded-2xl bg-[#FFFDF9] border border-amber-100 p-10 text-center text-xs text-[#7C5D4F]">
                  لا توجد إشعارات في هذا القسم حالياً.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredNotifications.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-2xl border p-3.5 flex items-start justify-between gap-3 ${
                        n.read
                          ? 'bg-white border-amber-100'
                          : 'bg-amber-50/90 border-orange-300 shadow-xs'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <CharacterAvatar
                          avatarId={n.fromAvatar || 'char_01'}
                          backgroundColor={n.fromAvatarBg}
                          size={36}
                          interactive={false}
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-black text-[#23140E]">{n.title}</div>
                          <div className="text-xs text-[#5A3E32] leading-relaxed">{n.body}</div>
                          <div className="text-[10px] text-[#9A7B6D]">
                            {new Date(n.createdAt).toLocaleTimeString('ar-SA', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                      </div>

                      {n.type === 'room_invite' && n.roomCode && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onJoinRoomDirect(n.roomCode!);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-gradient-to-l from-orange-500 to-amber-500 text-white text-xs font-black shrink-0 cursor-pointer"
                        >
                          دخول الغرفة
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
