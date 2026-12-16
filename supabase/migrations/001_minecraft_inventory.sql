-- Minecraft Inventory 3D — Supabase PostgreSQL Schema & Seed

CREATE TABLE IF NOT EXISTS public.minecraft_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  uz_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('blocks', 'ores', 'tools', 'food')),
  max_stack INTEGER NOT NULL CHECK (max_stack > 0),
  shape TEXT NOT NULL CHECK (shape IN ('block', 'flat', 'torch', 'chest')),
  rarity TEXT NOT NULL CHECK (rarity IN ('common', 'uncommon', 'rare', 'epic')),
  description TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inventory_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_key TEXT NOT NULL DEFAULT 'default',
  slot_index INTEGER NOT NULL CHECK (slot_index >= 0 AND slot_index < 36),
  item_id TEXT NOT NULL REFERENCES public.minecraft_items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT inventory_slots_profile_slot_unique UNIQUE (profile_key, slot_index)
);

CREATE TABLE IF NOT EXISTS public.inventory_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_key TEXT NOT NULL DEFAULT 'default',
  action TEXT NOT NULL,
  item_id TEXT REFERENCES public.minecraft_items(id) ON DELETE SET NULL,
  slot_index INTEGER,
  quantity_delta INTEGER,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_minecraft_items_category ON public.minecraft_items(category);
CREATE INDEX IF NOT EXISTS idx_inventory_slots_profile ON public.inventory_slots(profile_key);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_profile_created ON public.inventory_logs(profile_key, created_at DESC);

CREATE OR REPLACE FUNCTION public.update_inventory_slot_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_inventory_slots_updated_at ON public.inventory_slots;
CREATE TRIGGER trg_inventory_slots_updated_at
  BEFORE UPDATE ON public.inventory_slots
  FOR EACH ROW
  EXECUTE FUNCTION public.update_inventory_slot_timestamp();

ALTER TABLE public.minecraft_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read minecraft_items" ON public.minecraft_items;
CREATE POLICY "Public read minecraft_items"
  ON public.minecraft_items FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public access inventory_slots" ON public.inventory_slots;
CREATE POLICY "Public access inventory_slots"
  ON public.inventory_slots FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (slot_index >= 0 AND slot_index < 36 AND quantity > 0);

DROP POLICY IF EXISTS "Public read inventory_logs" ON public.inventory_logs;
CREATE POLICY "Public read inventory_logs"
  ON public.inventory_logs FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public insert inventory_logs" ON public.inventory_logs;
CREATE POLICY "Public insert inventory_logs"
  ON public.inventory_logs FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

INSERT INTO public.minecraft_items (id, name, uz_name, category, max_stack, shape, rarity, description, tags)
VALUES
  ('grass_block', 'Grass Block', 'Maysa bloki', 'blocks', 64, 'block', 'common', 'Usti yashil maysa bilan qoplangan tuproq bloki.', ARRAY['maysa','ot','yer','grass','dirt','tabiat']),
  ('dirt', 'Dirt', 'Tuproq', 'blocks', 64, 'block', 'common', 'Qurilish va dehqonchilik uchun asosiy tuproq bloki.', ARRAY['tuproq','yer','dirt','qurilish']),
  ('stone', 'Stone', 'Tosh', 'blocks', 64, 'block', 'common', 'Mustahkam yerosti tosh bloki.', ARRAY['tosh','stone','qoya','qurilish']),
  ('cobblestone', 'Cobblestone', 'Shag''al tosh', 'blocks', 64, 'block', 'common', 'Pech va mustahkam devorlar yasash uchun tosh.', ARRAY['shagal','tosh','cobble','pech']),
  ('oak_log', 'Oak Log', 'Eman yog''ochi', 'blocks', 64, 'block', 'common', 'Daraxtdan olinadigan tabiiy eman g''o''lasi.', ARRAY['yogoch','daraxt','eman','log','wood']),
  ('oak_planks', 'Oak Planks', 'Eman taxta', 'blocks', 64, 'block', 'common', 'Uy va sandiq yasash uchun qayta ishlangan taxta.', ARRAY['taxta','yogoch','planks','uy']),
  ('crafting_table', 'Crafting Table', 'Hunarmand stoli', 'blocks', 64, 'block', 'uncommon', '3x3 retseptlar bo''yicha buyum yasash stoli.', ARRAY['stol','craft','yasash','workbench']),
  ('chest', 'Chest', 'Sandiq', 'blocks', 64, 'chest', 'uncommon', 'Mahsulotlarni xavfsiz saqlash uchun yog''och sandiq.', ARRAY['sandiq','quti','saqlash','chest']),
  ('glass', 'Glass', 'Shisha', 'blocks', 64, 'block', 'common', 'Deraza va bezak uchun shaffof shisha bloki.', ARRAY['shisha','oyna','deraza','glass']),
  ('tnt', 'TNT', 'Dinamit (TNT)', 'blocks', 64, 'block', 'rare', 'Qizil tosh signali bilan portlovchi kuchli blok.', ARRAY['portlash','dinamit','tnt','qizil']),
  ('diamond_ore', 'Diamond Ore', 'Olmos rudasi', 'ores', 64, 'block', 'rare', 'Chuqur g''orlarda uchraydigan noyob olmos rudasi.', ARRAY['olmos','ruda','kon','diamond','ore']),
  ('gold_ore', 'Gold Ore', 'Oltin rudasi', 'ores', 64, 'block', 'uncommon', 'Pechda eritib oltin quyma olinadigan ruda.', ARRAY['oltin','ruda','gold','ore']),
  ('diamond', 'Diamond', 'Olmos', 'ores', 64, 'flat', 'rare', 'Eng kuchli asboblar va zirh yasash uchun qimmatbaho tosh.', ARRAY['olmos','tosh','qimmatbaho','diamond']),
  ('emerald', 'Emerald', 'Zumrad', 'ores', 64, 'flat', 'rare', 'Qishloq savdogarlari bilan savdo qilish valyutasi.', ARRAY['zumrad','savdo','yashil','emerald']),
  ('iron_ingot', 'Iron Ingot', 'Temir quymasi', 'ores', 64, 'flat', 'common', 'Asboblar, relslar va temir buyumlar asosi.', ARRAY['temir','quyma','metall','iron']),
  ('redstone', 'Redstone Dust', 'Qizil tosh kukuni', 'ores', 64, 'flat', 'uncommon', 'Mexanizmlar va elektr zanjirlar uchun energiya kukuni.', ARRAY['qizil','mexanizm','redstone','elektr']),
  ('diamond_sword', 'Diamond Sword', 'Olmos qilich', 'tools', 1, 'flat', 'epic', 'Yuqori zarar yetkazuvchi afsonaviy olmos qilich.', ARRAY['qilich','qurol','jang','olmos','sword']),
  ('diamond_pickaxe', 'Diamond Pickaxe', 'Olmos kirka', 'tools', 1, 'flat', 'epic', 'Obsidian va barcha rudalarni qazish uchun tez kirka.', ARRAY['kirka','cho''kich','qazish','olmos','pickaxe']),
  ('torch', 'Torch', 'Mash''ala', 'tools', 64, 'torch', 'common', 'Qorong''i g''orlar va uylarni yorituvchi mash''ala.', ARRAY['mashala','yoruglik','olov','torch']),
  ('apple', 'Apple', 'Qizil olma', 'food', 64, 'flat', 'common', 'Ochlikni qondiruvchi mazali qizil olma.', ARRAY['olma','meva','ovqat','apple']),
  ('golden_apple', 'Golden Apple', 'Oltin olma', 'food', 64, 'flat', 'epic', 'Tezkor shifo va himoya beruvchi sehrli oltin olma.', ARRAY['oltin','olma','shifo','ovqat','golden']),
  ('bread', 'Bread', 'Non', 'food', 64, 'flat', 'common', 'Bug''doydan pishirilgan issiq non.', ARRAY['non','ovqat','bugdoy','bread'])
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  uz_name = EXCLUDED.uz_name,
  category = EXCLUDED.category,
  max_stack = EXCLUDED.max_stack,
  shape = EXCLUDED.shape,
  rarity = EXCLUDED.rarity,
  description = EXCLUDED.description,
  tags = EXCLUDED.tags;

INSERT INTO public.inventory_slots (profile_key, slot_index, item_id, quantity)
VALUES
  ('default', 0, 'diamond_sword', 1),
  ('default', 1, 'diamond_pickaxe', 1),
  ('default', 2, 'torch', 16),
  ('default', 3, 'grass_block', 32),
  ('default', 4, 'oak_planks', 48),
  ('default', 5, 'crafting_table', 1),
  ('default', 6, 'golden_apple', 4),
  ('default', 9, 'diamond', 12),
  ('default', 10, 'emerald', 8),
  ('default', 11, 'tnt', 10),
  ('default', 12, 'glass', 24),
  ('default', 13, 'redstone', 32),
  ('default', 14, 'chest', 2)
ON CONFLICT (profile_key, slot_index) DO NOTHING;
