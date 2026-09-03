import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from './firebase';

/**
 * Upload a compressed image blob to Storage and return the download URL.
 * File key: menus/<menuId>.<ext>
 */
export async function uploadMenuImage(
  menuId: string,
  blob: Blob,
): Promise<string> {
  const ext = blob.type === 'image/jpeg' ? 'jpg' : 'webp';
  const storageRef = ref(storage, `menus/${menuId}.${ext}`);
  await uploadBytes(storageRef, blob);
  return getDownloadURL(storageRef);
}

/**
 * Delete a menu's Storage blob if the current URL points at this bucket.
 * External / https URLs are ignored (not ours to delete).
 */
export async function deleteMenuImage(
  imageUrl: string | null | undefined,
): Promise<void> {
  if (!imageUrl || !imageUrl.includes('firebasestorage.googleapis.com')) return;
  let decoded: string;
  try {
    const path = imageUrl.split('?')[0]?.split('/o/')[1];
    if (!path) return;
    decoded = decodeURIComponent(path);
  } catch {
    return;
  }
  await deleteObject(ref(storage, decoded)).catch((err) => {
    console.warn('Failed to delete menu image from storage', decoded, err);
  });
}
