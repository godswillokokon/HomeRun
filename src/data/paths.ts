export function userRoot(uid: string) {
  return `users/${uid}`;
}

export function categoriesPath(uid: string) {
  return `${userRoot(uid)}/categories`;
}

export function itemsPath(uid: string) {
  return `${userRoot(uid)}/items`;
}

export function receiptsPath(uid: string) {
  return `${userRoot(uid)}/receipts`;
}

export function estimatePath(uid: string) {
  return `${userRoot(uid)}/meta/estimate`;
}

export function dismissalsPath(uid: string) {
  return `${userRoot(uid)}/duplicateDismissals`;
}
