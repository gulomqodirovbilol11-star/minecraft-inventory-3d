import { ITEMS_BY_ID } from '../data/itemsCatalog';
import {
  appendInventoryLogToSupabase,
  fetchCatalogFromSupabase,
  fetchProfileSlotsFromSupabase,
  isSupabaseConfigured,
  saveProfileSlotsToSupabase,
} from '../lib/supabase';
import type {
  AddItemResult,
  InventorySlot,
  InventoryState,
  ItemCategory,
  ItemDefinition,
} from '../types/inventory';

export const TOTAL_SLOTS = 36;
export const HOTBAR_SLOTS = 9;
const STORAGE_KEY_PREFIX = 'minecraft_inventory_3d_v1';
const PROFILE_STORAGE_KEY = 'minecraft_inventory_profile_v1';

export type InventoryAction =
  | 'init'
  | 'add'
  | 'remove'
  | 'update'
  | 'move'
  | 'select'
  | 'sort'
  | 'reset'
  | 'sync';

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export interface InventoryChangeEvent {
  action: InventoryAction;
  itemId?: string;
  affectedSlots: number[];
  state: InventoryState;
  syncStatus: CloudSyncStatus;
  profileKey: string;
}

type Listener = (event: InventoryChangeEvent) => void;

function sanitizeProfileKey(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || 'default';
}

function createEmptySlots(): Array<InventorySlot | null> {
  return Array.from({ length: TOTAL_SLOTS }, () => null);
}

function createStarterSlots(): Array<InventorySlot | null> {
  const slots = createEmptySlots();
  const starter: Array<[number, string, number]> = [
    [0, 'diamond_sword', 1],
    [1, 'diamond_pickaxe', 1],
    [2, 'torch', 16],
    [3, 'grass_block', 32],
    [4, 'oak_planks', 48],
    [5, 'crafting_table', 1],
    [6, 'golden_apple', 4],
    [9, 'diamond', 12],
    [10, 'emerald', 8],
    [11, 'tnt', 10],
    [12, 'glass', 24],
    [13, 'redstone', 32],
    [14, 'chest', 2],
  ];

  for (const [idx, itemId, qty] of starter) {
    if (ITEMS_BY_ID[itemId]) {
      slots[idx] = { itemId, quantity: qty };
    }
  }
  return slots;
}

export class InventoryStore {
  private profileKey: string;
  private state: InventoryState;
  private syncStatus: CloudSyncStatus = isSupabaseConfigured ? 'syncing' : 'local';
  private listeners = new Set<Listener>();
  private syncTimer = 0;
  private pendingLog: { action: string; itemId?: string; slotIndex?: number } | null = null;

  constructor() {
    this.profileKey = this.loadProfileKey();
    this.state = this.loadLocalState(this.profileKey);
  }

  private loadProfileKey(): string {
    try {
      const saved = localStorage.getItem(PROFILE_STORAGE_KEY);
      return saved ? sanitizeProfileKey(saved) : 'default';
    } catch {
      return 'default';
    }
  }

  private getStorageKey(profileKey: string): string {
    return `${STORAGE_KEY_PREFIX}:${profileKey}`;
  }

  private loadLocalState(profileKey: string): InventoryState {
    try {
      const raw = localStorage.getItem(this.getStorageKey(profileKey));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<InventoryState>;
        if (Array.isArray(parsed.slots) && parsed.slots.length === TOTAL_SLOTS) {
          const validSlots = parsed.slots.map((slot) => {
            if (!slot || typeof slot.itemId !== 'string' || typeof slot.quantity !== 'number') {
              return null;
            }
            const def = ITEMS_BY_ID[slot.itemId];
            if (!def || slot.quantity <= 0) return null;
            return {
              itemId: def.id,
              quantity: Math.min(Math.floor(slot.quantity), def.maxStack),
            };
          });

          const selectedSlot =
            typeof parsed.selectedSlot === 'number' &&
            parsed.selectedSlot >= 0 &&
            parsed.selectedSlot < TOTAL_SLOTS
              ? parsed.selectedSlot
              : 0;
          const activeHotbarSlot =
            typeof parsed.activeHotbarSlot === 'number' &&
            parsed.activeHotbarSlot >= 0 &&
            parsed.activeHotbarSlot < HOTBAR_SLOTS
              ? parsed.activeHotbarSlot
              : 0;

          return {
            slots: validSlots,
            selectedSlot,
            activeHotbarSlot,
          };
        }
      }
    } catch {
      // Fallback to starter inventory
    }

    return {
      slots: profileKey === 'default' ? createStarterSlots() : createEmptySlots(),
      selectedSlot: 0,
      activeHotbarSlot: 0,
    };
  }

  private saveLocalState(): void {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, this.profileKey);
      localStorage.setItem(this.getStorageKey(this.profileKey), JSON.stringify(this.state));
    } catch {
      // Ignore storage quota issues
    }
  }

  private emit(action: InventoryAction, affectedSlots: number[], itemId?: string): void {
    this.saveLocalState();
    const snapshot: InventoryState = {
      slots: this.state.slots.map((s) => (s ? { ...s } : null)),
      selectedSlot: this.state.selectedSlot,
      activeHotbarSlot: this.state.activeHotbarSlot,
    };

    for (const listener of this.listeners) {
      listener({
        action,
        itemId,
        affectedSlots,
        state: snapshot,
        syncStatus: this.syncStatus,
        profileKey: this.profileKey,
      });
    }

    if (
      isSupabaseConfigured &&
      action !== 'select' &&
      action !== 'sync' &&
      action !== 'init'
    ) {
      this.scheduleRemoteSync(action, itemId, affectedSlots[0]);
    }
  }

  private scheduleRemoteSync(action: string, itemId?: string, slotIndex?: number): void {
    this.pendingLog = { action, itemId, slotIndex };
    this.syncStatus = 'syncing';
    this.emitSyncOnly();

    window.clearTimeout(this.syncTimer);
    this.syncTimer = window.setTimeout(() => {
      void this.flushRemoteSync();
    }, 320);
  }

  private emitSyncOnly(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener({
        action: 'sync',
        affectedSlots: [],
        state: snapshot,
        syncStatus: this.syncStatus,
        profileKey: this.profileKey,
      });
    }
  }

  private async flushRemoteSync(): Promise<void> {
    if (!isSupabaseConfigured) return;
    const activeProfile = this.profileKey;
    const ok = await saveProfileSlotsToSupabase(activeProfile, this.state.slots);
    if (ok && this.pendingLog) {
      await appendInventoryLogToSupabase({
        profileKey: activeProfile,
        action: this.pendingLog.action,
        itemId: this.pendingLog.itemId,
        slotIndex: this.pendingLog.slotIndex,
      });
      this.pendingLog = null;
    }
    this.syncStatus = ok ? 'synced' : 'error';
    this.emitSyncOnly();
  }

  public async initRemote(): Promise<void> {
    if (!isSupabaseConfigured) {
      this.syncStatus = 'local';
      this.emitSyncOnly();
      return;
    }

    this.syncStatus = 'syncing';
    this.emitSyncOnly();

    const [remoteCatalog, remoteSlots] = await Promise.all([
      fetchCatalogFromSupabase(),
      fetchProfileSlotsFromSupabase(this.profileKey),
    ]);

    if (remoteCatalog) {
      for (const item of remoteCatalog) {
        ITEMS_BY_ID[item.id] = item;
      }
    }

    if (!remoteSlots) {
      this.syncStatus = 'error';
      this.emitSyncOnly();
      return;
    }

    const hydrated = createEmptySlots();
    for (const entry of remoteSlots) {
      if (
        entry.slotIndex >= 0 &&
        entry.slotIndex < TOTAL_SLOTS &&
        ITEMS_BY_ID[entry.slot.itemId]
      ) {
        hydrated[entry.slotIndex] = entry.slot;
      }
    }

    this.state.slots = hydrated;
    this.syncStatus = 'synced';
    this.saveLocalState();
    this.emit('sync', []);
  }

  public async switchProfile(rawProfile: string): Promise<void> {
    const nextProfile = sanitizeProfileKey(rawProfile);
    if (nextProfile === this.profileKey) return;

    window.clearTimeout(this.syncTimer);
    this.profileKey = nextProfile;
    this.state = this.loadLocalState(nextProfile);
    this.emit('sync', []);
    await this.initRemote();
  }

  public getProfileKey(): string {
    return this.profileKey;
  }

  public getSyncStatus(): CloudSyncStatus {
    return this.syncStatus;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public getState(): InventoryState {
    return {
      slots: this.state.slots.map((s) => (s ? { ...s } : null)),
      selectedSlot: this.state.selectedSlot,
      activeHotbarSlot: this.state.activeHotbarSlot,
    };
  }

  public getSlot(index: number): InventorySlot | null {
    if (index < 0 || index >= TOTAL_SLOTS) return null;
    const slot = this.state.slots[index];
    return slot ? { ...slot } : null;
  }

  public getSelectedItem(): ItemDefinition | null {
    const slot = this.state.slots[this.state.selectedSlot];
    return slot ? ITEMS_BY_ID[slot.itemId] ?? null : null;
  }

  public selectSlot(index: number): void {
    if (index < 0 || index >= TOTAL_SLOTS) return;
    this.state.selectedSlot = index;
    if (index < HOTBAR_SLOTS) {
      this.state.activeHotbarSlot = index;
    }
    this.emit('select', [index], this.state.slots[index]?.itemId);
  }

  public selectHotbarSlot(index: number): void {
    if (index < 0 || index >= HOTBAR_SLOTS) return;
    this.state.activeHotbarSlot = index;
    this.state.selectedSlot = index;
    this.emit('select', [index], this.state.slots[index]?.itemId);
  }

  public addItem(itemId: string, quantity: number, preferredSlot?: number): AddItemResult {
    const def = ITEMS_BY_ID[itemId];
    if (!def || quantity <= 0) {
      return { added: 0, remaining: Math.max(0, quantity), affectedSlots: [] };
    }

    let remaining = Math.floor(quantity);
    let added = 0;
    const affectedSlots: number[] = [];

    const tryDepositAt = (idx: number): void => {
      if (remaining <= 0) return;
      const current = this.state.slots[idx];
      if (!current) {
        const amount = Math.min(remaining, def.maxStack);
        this.state.slots[idx] = { itemId, quantity: amount };
        remaining -= amount;
        added += amount;
        affectedSlots.push(idx);
      } else if (current.itemId === itemId && current.quantity < def.maxStack) {
        const space = def.maxStack - current.quantity;
        const amount = Math.min(remaining, space);
        current.quantity += amount;
        remaining -= amount;
        added += amount;
        affectedSlots.push(idx);
      }
    };

    if (
      typeof preferredSlot === 'number' &&
      preferredSlot >= 0 &&
      preferredSlot < TOTAL_SLOTS
    ) {
      tryDepositAt(preferredSlot);
    }

    for (let i = 0; i < TOTAL_SLOTS && remaining > 0; i++) {
      const current = this.state.slots[i];
      if (current && current.itemId === itemId && current.quantity < def.maxStack) {
        tryDepositAt(i);
      }
    }

    for (let i = 0; i < TOTAL_SLOTS && remaining > 0; i++) {
      if (!this.state.slots[i]) {
        tryDepositAt(i);
      }
    }

    if (added > 0) {
      this.state.selectedSlot = affectedSlots[0];
      if (affectedSlots[0] < HOTBAR_SLOTS) {
        this.state.activeHotbarSlot = affectedSlots[0];
      }
      this.emit('add', affectedSlots, itemId);
    }

    return { added, remaining, affectedSlots };
  }

  public removeSlot(slotIndex: number): boolean {
    if (slotIndex < 0 || slotIndex >= TOTAL_SLOTS) return false;
    const existing = this.state.slots[slotIndex];
    if (!existing) return false;

    this.state.slots[slotIndex] = null;
    this.emit('remove', [slotIndex], existing.itemId);
    return true;
  }

  public setSlotQuantity(slotIndex: number, quantity: number): void {
    if (slotIndex < 0 || slotIndex >= TOTAL_SLOTS) return;
    const slot = this.state.slots[slotIndex];
    if (!slot) return;

    const def = ITEMS_BY_ID[slot.itemId];
    if (!def) return;

    const clamped = Math.floor(quantity);
    if (clamped <= 0) {
      this.removeSlot(slotIndex);
      return;
    }

    slot.quantity = Math.min(clamped, def.maxStack);
    this.emit('update', [slotIndex], slot.itemId);
  }

  public adjustSlotQuantity(slotIndex: number, delta: number): void {
    const slot = this.state.slots[slotIndex];
    if (!slot) return;
    this.setSlotQuantity(slotIndex, slot.quantity + delta);
  }

  public splitSlot(slotIndex: number): boolean {
    if (slotIndex < 0 || slotIndex >= TOTAL_SLOTS) return false;
    const slot = this.state.slots[slotIndex];
    if (!slot || slot.quantity < 2) return false;

    const emptyIdx = this.state.slots.findIndex((s) => s === null);
    if (emptyIdx === -1) return false;

    const splitCount = Math.floor(slot.quantity / 2);
    slot.quantity -= splitCount;
    this.state.slots[emptyIdx] = {
      itemId: slot.itemId,
      quantity: splitCount,
    };

    this.emit('move', [slotIndex, emptyIdx], slot.itemId);
    return true;
  }

  public moveOrMergeSlot(fromIndex: number, toIndex: number): void {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      fromIndex >= TOTAL_SLOTS ||
      toIndex < 0 ||
      toIndex >= TOTAL_SLOTS
    ) {
      return;
    }

    const fromSlot = this.state.slots[fromIndex];
    if (!fromSlot) return;

    const toSlot = this.state.slots[toIndex];
    const def = ITEMS_BY_ID[fromSlot.itemId];
    if (!def) return;

    if (!toSlot) {
      this.state.slots[toIndex] = fromSlot;
      this.state.slots[fromIndex] = null;
    } else if (toSlot.itemId === fromSlot.itemId && toSlot.quantity < def.maxStack) {
      const space = def.maxStack - toSlot.quantity;
      const transfer = Math.min(space, fromSlot.quantity);
      toSlot.quantity += transfer;
      fromSlot.quantity -= transfer;
      if (fromSlot.quantity <= 0) {
        this.state.slots[fromIndex] = null;
      }
    } else {
      this.state.slots[toIndex] = fromSlot;
      this.state.slots[fromIndex] = toSlot;
    }

    this.state.selectedSlot = toIndex;
    if (toIndex < HOTBAR_SLOTS) {
      this.state.activeHotbarSlot = toIndex;
    }
    this.emit('move', [fromIndex, toIndex], fromSlot.itemId);
  }

  public sortMainInventory(): void {
    const mainCounts = new Map<string, number>();

    for (let i = HOTBAR_SLOTS; i < TOTAL_SLOTS; i++) {
      const slot = this.state.slots[i];
      if (slot) {
        mainCounts.set(slot.itemId, (mainCounts.get(slot.itemId) ?? 0) + slot.quantity);
        this.state.slots[i] = null;
      }
    }

    const sortedItems = Array.from(mainCounts.entries()).sort(([idA], [idB]) => {
      const a = ITEMS_BY_ID[idA];
      const b = ITEMS_BY_ID[idB];
      if (!a || !b) return 0;
      if (a.category !== b.category) return a.category.localeCompare(b.category);
      return a.uzName.localeCompare(b.uzName);
    });

    let cursor = HOTBAR_SLOTS;
    for (const [itemId, totalQty] of sortedItems) {
      const def = ITEMS_BY_ID[itemId];
      if (!def) continue;
      let left = totalQty;
      while (left > 0 && cursor < TOTAL_SLOTS) {
        const take = Math.min(left, def.maxStack);
        this.state.slots[cursor] = { itemId, quantity: take };
        left -= take;
        cursor++;
      }
    }

    this.emit('sort', []);
  }

  public clearAll(): void {
    this.state.slots = createEmptySlots();
    this.emit('reset', []);
  }

  public resetStarter(): void {
    this.state.slots = createStarterSlots();
    this.state.selectedSlot = 0;
    this.state.activeHotbarSlot = 0;
    this.emit('reset', []);
  }

  public getStats(): { usedSlots: number; totalItems: number; uniqueTypes: number } {
    let usedSlots = 0;
    let totalItems = 0;
    const types = new Set<string>();

    for (const slot of this.state.slots) {
      if (slot) {
        usedSlots++;
        totalItems += slot.quantity;
        types.add(slot.itemId);
      }
    }
    return { usedSlots, totalItems, uniqueTypes: types.size };
  }

  public static matchesFilter(
    item: ItemDefinition,
    query: string,
    category: ItemCategory
  ): boolean {
    if (category !== 'all' && item.category !== category) {
      return false;
    }
    const q = query.trim().toLowerCase();
    if (!q) return true;

    return (
      item.name.toLowerCase().includes(q) ||
      item.uzName.toLowerCase().includes(q) ||
      item.id.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q))
    );
  }
}
