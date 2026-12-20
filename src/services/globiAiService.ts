import { supabase } from '@/integrations/supabase/client';

// Appel à l'IA de Globi (fonction Supabase `globi-chat`). Le serveur lit lui-même
// le profil, le projet de reprise et les vraies annonces : le navigateur n'envoie
// que la conversation, la langue et la page ouverte.

export type GlobiTurn = { role: 'user' | 'assistant'; content: string };

export interface GlobiAiResult {
  ok: boolean;
  /** réponse de l'IA, quand ok */
  text?: string;
  model?: string;
  /** pourquoi l'IA n'a pas répondu */
  reason?: 'quota' | 'unavailable';
  plan?: string;
  /** quota du jour atteint */
  limit?: number;
}

export async function askGlobiAi(messages: GlobiTurn[], lang: string, page: string): Promise<GlobiAiResult> {
  try {
    const { data, error } = await supabase.functions.invoke('globi-chat', {
      body: { messages: messages.slice(-14), lang: lang.slice(0, 2), page },
      // Le serveur abandonne après ~50 s ; au-delà, le moteur local répond à sa place.
      timeout: 60_000,
    });
    if (error) {
      // Réponse d'erreur du serveur : le corps dit si c'est le quota du jour.
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function' && ctx.status === 429) {
        const body = await ctx.json().catch(() => ({}));
        return { ok: false, reason: 'quota', plan: String(body?.plan ?? ''), limit: Number(body?.limit ?? 0) };
      }
      return { ok: false, reason: 'unavailable' };
    }
    if (data && typeof data.text === 'string' && data.text.trim()) {
      return { ok: true, text: data.text, model: String(data.model ?? '') };
    }
    return { ok: false, reason: 'unavailable' };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}
