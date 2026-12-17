// Lecture d'une capture de l'appli de la balance par la fonction serveur lire-balance (Claude). Rien n'est enregistré ici.
import type { LectureCapture } from '@/domain/capture-balance';

import { supabase } from './supabase';

export async function lireCaptureBalance(imageBase64: string, typeMime: string): Promise<LectureCapture> {
  if (!supabase) throw new Error('La lecture des captures n’est pas disponible en démonstration. Note tes mesures à la main.');
  const { data, error } = await supabase.functions.invoke<LectureCapture & { erreur?: string }>('lire-balance', { body: { image: imageBase64, type: typeMime } });
  if (error || !data || data.erreur) {
    const corps = await (error as { context?: Response } | null)?.context?.json?.().catch(() => null);
    throw new Error(data?.erreur ?? corps?.erreur ?? 'La lecture de la capture n’a pas abouti. Note tes mesures à la main.');
  }
  return data;
}
