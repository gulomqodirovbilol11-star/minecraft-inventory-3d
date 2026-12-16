export type ItemCategory = 'all' | 'blocks' | 'ores' | 'tools' | 'food';

export type ItemShape = 'block' | 'flat' | 'torch' | 'chest';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic';

export interface ItemDefinition {
  id: string;
  name: string;
  uzName: string;
  category: Exclude<ItemCategory, 'all'>;
  maxStack: number;
  shape: ItemShape;
  rarity: ItemRarity;
  description: string;
  tags: string[];
}

export interface InventorySlot {
  itemId: string;
  quantity: number;
}

export interface InventoryState {
  slots: Array<InventorySlot | null>;
  selectedSlot: number;
  activeHotbarSlot: number;
}

export interface AddItemResult {
  added: number;
  remaining: number;
  affectedSlots: number[];
}
