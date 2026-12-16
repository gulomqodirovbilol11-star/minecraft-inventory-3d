import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { InventorySlot, ItemDefinition } from '../types/inventory';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

interface DbItemRow {
  id: string;
  name: string;
  uz_name: string;
  category: ItemDefinition['category'];
  max_stack: number;
  shape: ItemDefinition['shape'];
  rarity: ItemDefinition['rarity'];
  description: string;
  tags: string[];
}

interface DbSlotRow {
  slot_index: number;
  item_id: string;
  quantity: number;
}

export async function fetchCatalogFromSupabase(): Promise<ItemDefinition[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('minecraft_items')
    .select('id, name, uz_name, category, max_stack, shape, rarity, description, tags');

  if (error || !data) return null;

  return (data as DbItemRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    uzName: row.uz_name,
    category: row.category,
    maxStack: row.max_stack,
    shape: row.shape,
    rarity: row.rarity,
    description: row.description,
    tags: Array.isArray(row.tags) ? row.tags : [],
  }));
}

export async function fetchProfileSlotsFromSupabase(
  profileKey: string
): Promise<Array<{ slotIndex: number; slot: InventorySlot }> | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('inventory_slots')
    .select('slot_index, item_id, quantity')
    .eq('profile_key', profileKey)
    .order('slot_index', { ascending: true });

  if (error || !data) return null;

  return (data as DbSlotRow[]).map((row) => ({
    slotIndex: row.slot_index,
    slot: {
      itemId: row.item_id,
      quantity: row.quantity,
    },
  }));
}

export async function saveProfileSlotsToSupabase(
  profileKey: string,
  slots: Array<InventorySlot | null>
): Promise<boolean> {
  if (!supabase) return false;

  const activeRows = slots
    .map((slot, index) =>
      slot
        ? {
            profile_key: profileKey,
            slot_index: index,
            item_id: slot.itemId,
            quantity: slot.quantity,
          }
        : null
    )
    .filter((row): row is NonNullable<typeof row> => row !== null);

  if (activeRows.length > 0) {
    const { error: upsertErr } = await supabase
      .from('inventory_slots')
      .upsert(activeRows, { onConflict: 'profile_key,slot_index' });
    if (upsertErr) return false;
  }

  const activeIndices = activeRows.map((r) => r.slot_index);
  if (activeIndices.length === 0) {
    const { error: delAllErr } = await supabase
      .from('inventory_slots')
      .delete()
      .eq('profile_key', profileKey);
    return !delAllErr;
  }

  const { error: delErr } = await supabase
    .from('inventory_slots')
    .delete()
    .eq('profile_key', profileKey)
    .not('slot_index', 'in', `(${activeIndices.join(',')})`);

  return !delErr;
}

export async function appendInventoryLogToSupabase(params: {
  profileKey: string;
  action: string;
  itemId?: string;
  slotIndex?: number;
  quantityDelta?: number;
  details?: Record<string, unknown>;
}): Promise<void> {
  if (!supabase) return;
  await supabase.from('inventory_logs').insert({
    profile_key: params.profileKey,
    action: params.action,
    item_id: params.itemId ?? null,
    slot_index: params.slotIndex ?? null,
    quantity_delta: params.quantityDelta ?? null,
    details: params.details ?? {},
  });
}
