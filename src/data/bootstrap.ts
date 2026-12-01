import { ensureSeedCategories } from './categoriesRepo';

export async function bootstrapUserData(uid: string): Promise<void> {
  await ensureSeedCategories(uid);
}
