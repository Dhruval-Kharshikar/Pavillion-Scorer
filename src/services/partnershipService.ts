import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { PartnerInvite, Partnership } from '../types/cricket';
import { db, handleFirestoreError, OperationType } from './firebase';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

export function makePartnershipId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}

export function generateInviteCode(): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `PAV-${suffix}`;
}

export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

export interface PartnerProfileSummary {
  partnershipId: string;
  partnerUid: string;
  partnerName: string;
  partnerPhotoURL: string;
  connectedAtMs: number;
  initiatedByMe: boolean;
}

export function getPartnerSummary(
  partnership: Partnership,
  currentUid: string
): PartnerProfileSummary {
  const isUser1 = partnership.user1Id === currentUid;
  return {
    partnershipId: partnership.id,
    partnerUid: isUser1 ? partnership.user2Id : partnership.user1Id,
    partnerName: isUser1 ? partnership.user2Name : partnership.user1Name,
    partnerPhotoURL: isUser1 ? partnership.user2PhotoURL : partnership.user1PhotoURL,
    connectedAtMs: partnership.createdAtMs,
    initiatedByMe: partnership.initiatedBy === currentUid,
  };
}

function getSafeDisplayName(user: User): string {
  return (user.displayName || user.email?.split('@')[0] || 'Scorer').trim().slice(0, 80) || 'Scorer';
}

function getSafePhotoURL(user: User): string {
  const raw = (user.photoURL || '').trim();
  if (!raw || raw.startsWith('data:')) return '';
  return raw.slice(0, 500);
}

function mapDocToInvite(docId: string, d: Record<string, unknown>): PartnerInvite {
  return {
    code: String(d.code || docId),
    ownerId: String(d.ownerId || ''),
    ownerName: String(d.ownerName || 'Scorer'),
    ownerPhotoURL: String(d.ownerPhotoURL || ''),
    isActive: Boolean(d.isActive),
    createdAtMs: timestampToMs(d.createdAt),
    updatedAtMs: timestampToMs(d.updatedAt),
  };
}

function mapDocToPartnership(docId: string, d: Record<string, unknown>): Partnership {
  const user1Id = String(d.user1Id || '');
  const user2Id = String(d.user2Id || '');
  const rawMembers = Array.isArray(d.memberIds) ? d.memberIds.map(String) : [user1Id, user2Id];
  return {
    id: docId,
    memberIds: [rawMembers[0] || user1Id, rawMembers[1] || user2Id],
    user1Id,
    user1Name: String(d.user1Name || 'Scorer'),
    user1PhotoURL: String(d.user1PhotoURL || ''),
    user2Id,
    user2Name: String(d.user2Name || 'Scorer'),
    user2PhotoURL: String(d.user2PhotoURL || ''),
    initiatedBy: String(d.initiatedBy || ''),
    hostUid: String(d.hostUid || ''),
    inviteCode: String(d.inviteCode || ''),
    createdAtMs: timestampToMs(d.createdAt),
    updatedAtMs: timestampToMs(d.updatedAt),
  };
}

export async function getOrCreatePartnerInvite(user: User): Promise<PartnerInvite> {
  const path = 'partnerInvites';
  const ownerName = getSafeDisplayName(user);
  const ownerPhotoURL = getSafePhotoURL(user);

  try {
    const q = query(collection(db, path), where('ownerId', '==', user.uid), limit(5));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      const invites = snapshot.docs
        .map((docSnap) => mapDocToInvite(docSnap.id, docSnap.data() as Record<string, unknown>))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      const latest = invites[0];
      if (latest.ownerName !== ownerName || latest.ownerPhotoURL !== ownerPhotoURL) {
        await updateDoc(doc(db, path, latest.code), {
          code: latest.code,
          ownerId: user.uid,
          ownerName,
          ownerPhotoURL,
          isActive: latest.isActive,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        return { ...latest, ownerName, ownerPhotoURL, updatedAtMs: Date.now() };
      }
      return latest;
    }

    const code = generateInviteCode();
    const now = Date.now();
    await setDoc(doc(db, path, code), {
      code,
      ownerId: user.uid,
      ownerName,
      ownerPhotoURL,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      code,
      ownerId: user.uid,
      ownerName,
      ownerPhotoURL,
      isActive: true,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function regeneratePartnerInvite(
  user: User,
  previousCode?: string
): Promise<PartnerInvite> {
  const path = 'partnerInvites';
  const ownerName = getSafeDisplayName(user);
  const ownerPhotoURL = getSafePhotoURL(user);
  const nextCode = generateInviteCode();
  const now = Date.now();

  try {
    await setDoc(doc(db, path, nextCode), {
      code: nextCode,
      ownerId: user.uid,
      ownerName,
      ownerPhotoURL,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (previousCode && previousCode !== nextCode) {
      await deleteDoc(doc(db, path, previousCode)).catch(() => undefined);
    }
    return {
      code: nextCode,
      ownerId: user.uid,
      ownerName,
      ownerPhotoURL,
      isActive: true,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${nextCode}`);
  }
}

export async function togglePartnerInviteActive(
  invite: PartnerInvite,
  isActive: boolean
): Promise<PartnerInvite> {
  const path = `partnerInvites/${invite.code}`;
  try {
    await updateDoc(doc(db, 'partnerInvites', invite.code), {
      code: invite.code,
      ownerId: invite.ownerId,
      ownerName: invite.ownerName,
      ownerPhotoURL: invite.ownerPhotoURL,
      isActive: Boolean(isActive),
      updatedAt: serverTimestamp(),
    });
    return {
      ...invite,
      isActive: Boolean(isActive),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface JoinPartnershipResult {
  partnership: Partnership;
  alreadyConnected: boolean;
}

export async function joinPartnershipByCode(
  user: User,
  rawCode: string
): Promise<JoinPartnershipResult> {
  const code = normalizeInviteCode(rawCode);
  if (code.length < 6 || code.length > 32) {
    throw new Error('Please enter a valid partnership invite code (e.g. PAV-7K3M9X).');
  }

  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'partnerInvites', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `partnerInvites/${code}`);
  }

  if (!inviteSnap.exists()) {
    throw new Error('Invite code not found. Double-check the code with your partner.');
  }

  const invite = mapDocToInvite(inviteSnap.id, inviteSnap.data() as Record<string, unknown>);
  if (!invite.isActive) {
    throw new Error('This partnership invite link is currently paused by its owner.');
  }
  if (invite.ownerId === user.uid) {
    throw new Error('You cannot join your own partnership invite code.');
  }

  const pairId = makePartnershipId(user.uid, invite.ownerId);
  let existingPairSnap;
  try {
    existingPairSnap = await getDoc(doc(db, 'partnerships', pairId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `partnerships/${pairId}`);
  }

  if (existingPairSnap.exists()) {
    return {
      partnership: mapDocToPartnership(
        existingPairSnap.id,
        existingPairSnap.data() as Record<string, unknown>
      ),
      alreadyConnected: true,
    };
  }

  const myName = getSafeDisplayName(user);
  const myPhotoURL = getSafePhotoURL(user);
  const meFirst = user.uid < invite.ownerId;
  const user1Id = meFirst ? user.uid : invite.ownerId;
  const user1Name = meFirst ? myName : invite.ownerName;
  const user1PhotoURL = meFirst ? myPhotoURL : invite.ownerPhotoURL;
  const user2Id = meFirst ? invite.ownerId : user.uid;
  const user2Name = meFirst ? invite.ownerName : myName;
  const user2PhotoURL = meFirst ? invite.ownerPhotoURL : myPhotoURL;

  const now = Date.now();
  try {
    await setDoc(doc(db, 'partnerships', pairId), {
      memberIds: [user1Id, user2Id],
      user1Id,
      user1Name,
      user1PhotoURL,
      user2Id,
      user2Name,
      user2PhotoURL,
      initiatedBy: user.uid,
      hostUid: invite.ownerId,
      inviteCode: invite.code,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `partnerships/${pairId}`);
  }

  return {
    partnership: {
      id: pairId,
      memberIds: [user1Id, user2Id],
      user1Id,
      user1Name,
      user1PhotoURL,
      user2Id,
      user2Name,
      user2PhotoURL,
      initiatedBy: user.uid,
      hostUid: invite.ownerId,
      inviteCode: invite.code,
      createdAtMs: now,
      updatedAtMs: now,
    },
    alreadyConnected: false,
  };
}

export function subscribeToUserPartnerships(
  uid: string,
  onData: (partnerships: Partnership[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'partnerships';
  const q = query(
    collection(db, path),
    where('memberIds', 'array-contains', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToPartnership(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function removePartnership(pairId: string): Promise<void> {
  const path = `partnerships/${pairId}`;
  try {
    await deleteDoc(doc(db, 'partnerships', pairId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
