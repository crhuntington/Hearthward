import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from "@/lib/supabase/config";

export function createClient() {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured. Use demo mode or add environment variables.");
  }
  return createBrowserClient(getSupabaseUrl()!, getSupabaseAnonKey()!);
}
