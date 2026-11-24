import { collection, getDocs, limit, onSnapshot, orderBy, query, where, type QueryDocumentSnapshot } from 'firebase/firestore';

import { db } from './firebase';
import type { ActivityEntry, DateStr } from './types';

const activityCol = (uid: string) => collection(db!, 'users', uid, 'activity');
// Pending server timestamps read as the local estimate instead of null.
const toEntry = (d: QueryDocumentSnapshot): ActivityEntry => ({
  ...(d.data({ serverTimestamps: 'estimate' }) as ActivityEntry),
  id: d.id,
});

/** Live feed of the most recent entries (newest first). */
export function watchActivity(uid: string, max: number, onChange: (entries: ActivityEntry[]) => void) {
  return onSnapshot(query(activityCol(uid), orderBy('timestamp', 'desc'), limit(max)), (s) =>
    onChange(s.docs.map(toEntry)),
  );
}

/** Every entry whose local `date` is within [from, to], oldest first. */
export async function fetchActivity(uid: string, from: DateStr, to: DateStr): Promise<ActivityEntry[]> {
  const snap = await getDocs(query(activityCol(uid), where('date', '>=', from), where('date', '<=', to)));
  return snap.docs
    .map(toEntry)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.timestamp?.toMillis() ?? 0) - (b.timestamp?.toMillis() ?? 0));
}
