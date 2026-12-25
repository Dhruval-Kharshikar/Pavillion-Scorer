import {
  deleteUser,
  reauthenticateWithPopup,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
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
import { db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import { cancelRazorpaySubscription } from './razorpayCheckout';
import {
  AvatarSource,
  deriveDefaultUsername,
  getRecommendedAvatarById,
  USERNAME_ALLOWED_REGEX,
  UserProfileData,
  validateUsername,
} from '../utils/profilePresets';

const MAX_AVATAR_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_CUSTOM_AVATAR_DATA_LENGTH = 60000;

function timestampToMs(val: unknown): number | undefined {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return undefined;
}

function parseAvatarSource(raw: unknown): AvatarSource {
  if (raw === 'preset') return 'preset';
  if (raw === 'upload') return 'upload';
  return 'google';
}

export function subscribeToUserProfile(
  uid: string,
  onData: (profile: UserProfileData | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      const rawUsername = typeof d.username === 'string' ? d.username : '';
      const username = USERNAME_ALLOWED_REGEX.test(rawUsername)
        ? rawUsername
        : deriveDefaultUsername(
            rawUsername || (typeof d.displayName === 'string' ? d.displayName : undefined),
            typeof d.email === 'string' ? d.email : undefined
          );
      const avatarSource = parseAvatarSource(d.avatarSource);
      onData({
        uid: String(d.uid || uid),
        username,
        displayName: String(d.displayName || username),
        email: String(d.email || ''),
        photoURL: String(d.photoURL || ''),
        avatarSource,
        avatarPresetId:
          typeof d.avatarPresetId === 'string' ? d.avatarPresetId : undefined,
        customAvatarData:
          typeof d.customAvatarData === 'string' ? d.customAvatarData : undefined,
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
      });
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function updateUsernameInFirestore(
  user: User,
  rawUsername: string
): Promise<string> {
  const validation = validateUsername(rawUsername);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid username.');
  }
  const cleaned = rawUsername.slice(0, 40);

  const path = `users/${user.uid}`;
  const email = (user.email || 'user@example.com').slice(0, 160);
  const googlePhotoURL = (user.photoURL || '').slice(0, 500);

  try {
    await setDoc(
      doc(db, 'users', user.uid),
      {
        uid: user.uid,
        username: cleaned,
        displayName: cleaned,
        email,
        photoURL: googlePhotoURL,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  // Keep Firebase Auth displayName and active partner invites aligned best-effort
  try {
    if (user.displayName !== cleaned) {
      await updateProfile(user, { displayName: cleaned });
    }
  } catch {
    // Non-critical if auth profile update fails
  }

  try {
    const inviteQ = query(
      collection(db, 'partnerInvites'),
      where('ownerId', '==', user.uid),
      limit(5)
    );
    const inviteSnap = await getDocs(inviteQ);
    await Promise.all(
      inviteSnap.docs.map((invDoc) =>
        updateDoc(doc(db, 'partnerInvites', invDoc.id), {
          ownerName: cleaned,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined)
      )
    );
  } catch {
    // Ignore non-critical invite name sync error
  }

  return cleaned;
}

export async function updateUserAvatarInFirestore(
  user: User,
  choice:
    | { source: 'google' }
    | { source: 'preset'; presetId: string }
    | { source: 'upload'; dataUrl: string }
): Promise<void> {
  const path = `users/${user.uid}`;
  const googlePhotoURL = (user.photoURL || '').slice(0, 500);
  const email = (user.email || 'user@example.com').slice(0, 160);

  let payload: Record<string, unknown>;
  if (choice.source === 'preset') {
    const valid = getRecommendedAvatarById(choice.presetId);
    if (!valid) {
      throw new Error('Selected recommended avatar could not be found.');
    }
    payload = {
      uid: user.uid,
      email,
      photoURL: googlePhotoURL,
      avatarSource: 'preset',
      avatarPresetId: valid.id,
      customAvatarData: '',
      updatedAt: serverTimestamp(),
    };
  } else if (choice.source === 'upload') {
    if (
      !choice.dataUrl.startsWith('data:image/') ||
      choice.dataUrl.length > 262144
    ) {
      throw new Error('Compressed photo exceeds allowed profile size.');
    }
    payload = {
      uid: user.uid,
      email,
      photoURL: googlePhotoURL,
      avatarSource: 'upload',
      avatarPresetId: '',
      customAvatarData: choice.dataUrl,
      updatedAt: serverTimestamp(),
    };
  } else {
    payload = {
      uid: user.uid,
      email,
      photoURL: googlePhotoURL,
      avatarSource: 'google',
      avatarPresetId: '',
      customAvatarData: '',
      updatedAt: serverTimestamp(),
    };
  }

  try {
    await setDoc(doc(db, 'users', user.uid), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function compressAvatarFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid PNG, JPG, or WebP image file.');
  }
  if (file.size > MAX_AVATAR_UPLOAD_BYTES) {
    throw new Error('Image is too large. Please pick a photo under 10 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('Could not read the selected image file.'));
      el.src = objectUrl;
    });

    const sourceSize = Math.min(img.naturalWidth || 1, img.naturalHeight || 1);
    const sx = Math.max(0, Math.floor((img.naturalWidth - sourceSize) / 2));
    const sy = Math.max(0, Math.floor((img.naturalHeight - sourceSize) / 2));

    const canvas = document.createElement('canvas');
    const targetSize = 192;
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not supported in this browser.');
    }

    ctx.fillStyle = '#0A1D3D';
    ctx.fillRect(0, 0, targetSize, targetSize);
    ctx.drawImage(
      img,
      sx,
      sy,
      sourceSize,
      sourceSize,
      0,
      0,
      targetSize,
      targetSize
    );

    const qualities = [0.84, 0.72, 0.58, 0.44];
    for (const q of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length <= MAX_CUSTOM_AVATAR_DATA_LENGTH) {
        return dataUrl;
      }
    }

    // Final compact fallback at 128px if source was ultra-noisy
    const compactCanvas = document.createElement('canvas');
    compactCanvas.width = 128;
    compactCanvas.height = 128;
    const compactCtx = compactCanvas.getContext('2d');
    if (compactCtx) {
      compactCtx.drawImage(canvas, 0, 0, 128, 128);
      const compactUrl = compactCanvas.toDataURL('image/jpeg', 0.65);
      if (compactUrl.length <= MAX_CUSTOM_AVATAR_DATA_LENGTH) {
        return compactUrl;
      }
    }

    throw new Error('Could not compress this image cleanly. Try a smaller photo.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function deleteUserAccountAndData(
  user: User,
  options?: {
    activeSubscriptionId?: string;
    hasProAi?: boolean;
  }
): Promise<void> {
  // 1. Cancel recurring Razorpay autopay cleanly if active
  if (options?.activeSubscriptionId) {
    try {
      await cancelRazorpaySubscription(user.uid, options.activeSubscriptionId);
    } catch {
      // Proceed even if autopay was already canceled or gateway offline
    }
  }

  // 2. Delete user-owned matches (subcollections first while parent doc still exists)
  const matchesSnap = await getDocs(
    query(collection(db, 'matches'), where('ownerId', '==', user.uid), limit(200))
  );
  for (const matchDoc of matchesSnap.docs) {
    const matchId = matchDoc.id;
    await deleteDoc(doc(db, 'matches', matchId, 'ai', 'mvp')).catch(
      () => undefined
    );
    if (options?.hasProAi) {
      try {
        const commSnap = await getDocs(
          query(collection(db, 'matches', matchId, 'commentary'), limit(500))
        );
        await Promise.all(
          commSnap.docs.map((entry) =>
            deleteDoc(doc(db, 'matches', matchId, 'commentary', entry.id)).catch(
              () => undefined
            )
          )
        );
      } catch {
        // Ignore subcollection read/delete issues on legacy matches
      }
    }
    await deleteDoc(doc(db, 'matches', matchId));
  }

  // 3. Delete user-owned rivalries
  const rivalriesSnap = await getDocs(
    query(collection(db, 'rivalries'), where('ownerId', '==', user.uid), limit(200))
  );
  await Promise.all(
    rivalriesSnap.docs.map((rDoc) => deleteDoc(doc(db, 'rivalries', rDoc.id)))
  );

  // 4. Delete user-owned partner invites
  const invitesSnap = await getDocs(
    query(collection(db, 'partnerInvites'), where('ownerId', '==', user.uid), limit(20))
  );
  await Promise.all(
    invitesSnap.docs.map((iDoc) => deleteDoc(doc(db, 'partnerInvites', iDoc.id)))
  );

  // 5. Delete partnerships involving this user
  const partnerSnap = await getDocs(
    query(
      collection(db, 'partnerships'),
      where('memberIds', 'array-contains', user.uid),
      limit(100)
    )
  );
  await Promise.all(
    partnerSnap.docs.map((pDoc) => deleteDoc(doc(db, 'partnerships', pDoc.id)))
  );

  // 6. Delete private user profile document
  try {
    await deleteDoc(doc(db, 'users', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}`);
  }

  // 7. Delete Firebase Auth account (reauthenticate seamlessly if session is stale)
  try {
    await deleteUser(user);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'auth/requires-recent-login') {
      await reauthenticateWithPopup(user, googleProvider);
      await deleteUser(user);
      return;
    }
    throw err;
  }
}
