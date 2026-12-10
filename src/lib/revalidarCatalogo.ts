import { revalidatePath } from 'next/cache';
import { BIBLIAS_PERSONALIZADAS, LINEAS } from './lineas';

export function revalidarCatalogo() {
  for (const { href } of Object.values(LINEAS)) revalidatePath(href);
  revalidatePath(BIBLIAS_PERSONALIZADAS.href);
}
