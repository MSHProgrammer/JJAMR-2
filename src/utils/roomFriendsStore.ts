export interface RoomFriend {
  id: string; // playerId
  displayName: string;
  avatar: string;
  avatarBg?: string;
  lastRoomCode?: string;
  addedAt: number;
}

const ROOM_FRIENDS_KEY = 'jamr_room_friends_v1';

export function loadRoomFriends(): RoomFriend[] {
  try {
    const raw = window.localStorage.getItem(ROOM_FRIENDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRoomFriends(list: RoomFriend[]): void {
  try {
    window.localStorage.setItem(ROOM_FRIENDS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function upsertRoomFriend(friend: RoomFriend): RoomFriend[] {
  const existing = loadRoomFriends();
  const next = [friend, ...existing.filter((f) => f.id !== friend.id)].slice(0, 100);
  saveRoomFriends(next);
  return next;
}

export function removeRoomFriend(friendId: string): RoomFriend[] {
  const existing = loadRoomFriends();
  const next = existing.filter((f) => f.id !== friendId);
  saveRoomFriends(next);
  return next;
}

export function isRoomFriend(friendId: string): boolean {
  return loadRoomFriends().some((f) => f.id === friendId);
}
