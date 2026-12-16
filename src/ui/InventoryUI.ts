import { soundFx } from '../audio/soundFx';
import { CATEGORY_LABELS, ITEMS_BY_ID, ITEMS_CATALOG } from '../data/itemsCatalog';
import { HOTBAR_SLOTS, InventoryStore, TOTAL_SLOTS } from '../state/InventoryStore';
import type { MinecraftScene } from '../three/MinecraftScene';
import { getItemIconDataUrl } from '../three/pixelTextures';
import type { ItemCategory, ItemDefinition } from '../types/inventory';

type DragPayload =
  | { kind: 'slot'; index: number }
  | { kind: 'catalog'; itemId: string };

export class InventoryUI {
  private root: HTMLElement;
  private store: InventoryStore;
  private scene: MinecraftScene;

  private isOpen = true;
  private searchQuery = '';
  private activeCategory: ItemCategory = 'all';
  private dragPayload: DragPayload | null = null;
  private toastTimer = 0;

  // Persistent DOM references
  private statsEl!: HTMLElement;
  private syncEl!: HTMLElement;
  private profileInputEl!: HTMLInputElement;
  private toggleBtnEl!: HTMLButtonElement;
  private soundBtnEl!: HTMLButtonElement;
  private workspaceEl!: HTMLElement;
  private searchInputEl!: HTMLInputElement;
  private clearSearchBtnEl!: HTMLButtonElement;
  private categoriesEl!: HTMLElement;
  private catalogListEl!: HTMLElement;
  private mainGridEl!: HTMLElement;
  private hotbarGridEl!: HTMLElement;
  private bottomHotbarEl!: HTMLElement;
  private inspectorEl!: HTMLElement;
  private tooltipEl!: HTMLElement;
  private toastEl!: HTMLElement;

  constructor(root: HTMLElement, store: InventoryStore, scene: MinecraftScene) {
    this.root = root;
    this.store = store;
    this.scene = scene;

    this.buildLayout();
    this.bindGlobalEvents();
    this.store.subscribe((event) => {
      this.renderAll();
      if (event.action === 'add' && event.itemId) {
        this.scene.setDisplayedItem(event.itemId, true);
      } else {
        this.syncSceneToSelected();
      }
    });

    this.renderAll();
    this.syncSceneToSelected();
  }

  public toggleOpen(): void {
    this.isOpen = !this.isOpen;
    this.workspaceEl.classList.toggle('is-collapsed', !this.isOpen);
    this.toggleBtnEl.textContent = this.isOpen
      ? 'Inventarni yopish (E)'
      : 'Inventarni ochish (E)';
    this.scene.setChestOpen(this.isOpen);
    soundFx.play(this.isOpen ? 'chestOpen' : 'chestClose');
  }

  private buildLayout(): void {
    this.root.innerHTML = `
      <header class="mc-hud mc-surface">
        <div class="mc-brand">
          <div class="mc-brand-badge"></div>
          <div>
            <div class="mc-brand-title">MINECRAFT INVENTORY 3D</div>
            <div class="mc-brand-sub">Three.js Voxel Stage • 3D Sandiqni bosing yoki E tugmasini ishlating</div>
          </div>
        </div>
        <div class="mc-hud-actions">
          <div class="mc-sync-pill" data-role="sync-status">Supabase</div>
          <div class="mc-profile-box" title="Supabase profil nomi">
            <input
              type="text"
              class="mc-input mc-profile-input"
              data-role="profile-input"
              placeholder="Profil..."
              autocomplete="off"
            />
            <button type="button" class="mc-btn" data-role="profile-apply">Yuklash</button>
          </div>
          <div class="mc-stats-pill" data-role="stats"></div>
          <button type="button" class="mc-btn mc-btn-green" data-role="toggle">Inventarni yopish (E)</button>
          <button type="button" class="mc-btn" data-role="sort">Saralash</button>
          <button type="button" class="mc-btn" data-role="sound">Ovoz: Yoqilgan</button>
          <button type="button" class="mc-btn mc-btn-amber" data-role="reset">Boshlang‘ich</button>
          <button type="button" class="mc-btn mc-btn-red" data-role="clear">Tozalash</button>
        </div>
      </header>

      <main class="mc-workspace" data-role="workspace">
        <div class="mc-main-window mc-surface">
          <section class="mc-section">
            <div class="mc-section-header">
              <span class="mc-section-title">Mahsulot qo‘shish</span>
              <span style="font-size:11px;color:#4a4a4a">Drag / +</span>
            </div>
            <div class="mc-search-row">
              <input
                type="text"
                class="mc-input"
                data-role="search"
                placeholder="Qidirish... (/ yoki Ctrl+K)"
                autocomplete="off"
              />
              <button type="button" class="mc-btn" data-role="clear-search" title="Qidiruvni tozalash">×</button>
            </div>
            <div class="mc-categories" data-role="categories"></div>
            <div class="mc-catalog-list" data-role="catalog-list"></div>
          </section>

          <section class="mc-section">
            <div class="mc-section-header">
              <span class="mc-section-title">Inventar (36 slot)</span>
              <span style="font-size:11px;color:#3d3d3d">O‘ng tugma: 1/2 bo‘lish • Drag: ko‘chirish</span>
            </div>
            <div class="mc-grid-wrap">
              <div class="mc-grid-label">Asosiy inventar (27)</div>
              <div class="mc-grid-9" data-role="main-grid"></div>
              <div class="mc-grid-label">Tezkor panel / Hotbar (1–9)</div>
              <div class="mc-grid-9" data-role="hotbar-grid"></div>
            </div>
          </section>

          <section class="mc-section">
            <div class="mc-section-header">
              <span class="mc-section-title">Tanlangan slot</span>
            </div>
            <div data-role="inspector"></div>
          </section>
        </div>
      </main>

      <footer class="mc-bottom-bar">
        <div class="mc-hotbar-dock" data-role="bottom-hotbar"></div>
        <div class="mc-hint-strip">
          1–9: Hotbar • E: Sandiq/Inventar • Del: O‘chirish • Sichqoncha: 3D sahnani aylantirish
        </div>
      </footer>

      <div class="mc-tooltip" data-role="tooltip"></div>
      <div class="mc-toast" data-role="toast"></div>
    `;

    const q = <T extends HTMLElement>(role: string): T =>
      this.root.querySelector(`[data-role="${role}"]`) as T;

    this.statsEl = q('stats');
    this.syncEl = q('sync-status');
    this.profileInputEl = q('profile-input');
    this.profileInputEl.value = this.store.getProfileKey();
    this.toggleBtnEl = q('toggle');
    this.soundBtnEl = q('sound');
    this.workspaceEl = q('workspace');
    this.searchInputEl = q('search');
    this.clearSearchBtnEl = q('clear-search');
    this.categoriesEl = q('categories');
    this.catalogListEl = q('catalog-list');
    this.mainGridEl = q('main-grid');
    this.hotbarGridEl = q('hotbar-grid');
    this.bottomHotbarEl = q('bottom-hotbar');
    this.inspectorEl = q('inspector');
    this.tooltipEl = q('tooltip');
    this.toastEl = q('toast');

    this.toggleBtnEl.addEventListener('click', () => this.toggleOpen());

    const applyProfile = () => {
      const next = this.profileInputEl.value;
      void this.store.switchProfile(next).then(() => {
        this.profileInputEl.value = this.store.getProfileKey();
        this.showToast(`Profil yuklandi: ${this.store.getProfileKey()}`);
      });
    };

    q<HTMLButtonElement>('profile-apply').addEventListener('click', applyProfile);
    this.profileInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        applyProfile();
        this.profileInputEl.blur();
      }
    });

    q<HTMLButtonElement>('sort').addEventListener('click', () => {
      this.store.sortMainInventory();
      soundFx.play('click');
      this.showToast('Asosiy inventar tartiblandi va birlashtirildi');
    });

    this.soundBtnEl.addEventListener('click', () => {
      const enabled = soundFx.toggle();
      this.soundBtnEl.textContent = enabled ? 'Ovoz: Yoqilgan' : 'Ovoz: O‘chirilgan';
      if (enabled) soundFx.play('click');
    });

    q<HTMLButtonElement>('reset').addEventListener('click', () => {
      this.store.resetStarter();
      soundFx.play('chestOpen');
      this.showToast('Boshlang‘ich Minecraft to‘plami tiklandi');
    });

    q<HTMLButtonElement>('clear').addEventListener('click', () => {
      this.store.clearAll();
      soundFx.play('remove');
      this.showToast('Barcha slotlar tozalandi');
    });

    this.searchInputEl.addEventListener('input', () => {
      this.searchQuery = this.searchInputEl.value;
      this.renderCatalog();
      this.renderGrids();
    });

    this.clearSearchBtnEl.addEventListener('click', () => {
      this.searchQuery = '';
      this.searchInputEl.value = '';
      this.renderCatalog();
      this.renderGrids();
      this.searchInputEl.focus();
    });

    this.bottomHotbarEl.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const state = this.store.getState();
        const dir = e.deltaY > 0 ? 1 : -1;
        const next = (state.activeHotbarSlot + dir + HOTBAR_SLOTS) % HOTBAR_SLOTS;
        this.store.selectHotbarSlot(next);
        soundFx.play('click');
      },
      { passive: false }
    );
  }

  private bindGlobalEvents(): void {
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!this.isOpen) this.toggleOpen();
        this.searchInputEl.focus();
        this.searchInputEl.select();
        return;
      }

      if (e.key === 'Escape') {
        if (isTyping) {
          target.blur();
        } else if (this.isOpen) {
          this.toggleOpen();
        }
        return;
      }

      if (isTyping) return;

      if (e.key === '/') {
        e.preventDefault();
        if (!this.isOpen) this.toggleOpen();
        this.searchInputEl.focus();
        return;
      }

      if (e.key.toLowerCase() === 'e') {
        e.preventDefault();
        this.toggleOpen();
        return;
      }

      if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        this.store.selectHotbarSlot(idx);
        soundFx.play('click');
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && this.isOpen) {
        const selected = this.store.getState().selectedSlot;
        if (this.store.removeSlot(selected)) {
          soundFx.play('remove');
          this.showToast(`#${selected + 1} slot o‘chirildi`);
        }
      }
    });
  }

  private renderAll(): void {
    this.renderStats();
    this.renderCategories();
    this.renderCatalog();
    this.renderGrids();
    this.renderInspector();
  }

  private renderStats(): void {
    const stats = this.store.getStats();
    this.statsEl.textContent = `Slot: ${stats.usedSlots}/${TOTAL_SLOTS} • Jami: ${stats.totalItems} ta`;

    const sync = this.store.getSyncStatus();
    this.syncEl.classList.remove('is-syncing', 'is-error');
    if (sync === 'synced') {
      this.syncEl.textContent = 'Supabase: Sinxron';
    } else if (sync === 'syncing') {
      this.syncEl.textContent = 'Supabase: Saqlanmoqda...';
      this.syncEl.classList.add('is-syncing');
    } else if (sync === 'error') {
      this.syncEl.textContent = 'Supabase: Xato (Local)';
      this.syncEl.classList.add('is-error');
    } else {
      this.syncEl.textContent = 'LocalStorage';
    }
  }

  private renderCategories(): void {
    this.categoriesEl.innerHTML = '';
    const categories: ItemCategory[] = ['all', 'blocks', 'ores', 'tools', 'food'];
    for (const cat of categories) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mc-cat-btn ${this.activeCategory === cat ? 'is-active' : ''}`;
      btn.textContent = CATEGORY_LABELS[cat];
      btn.addEventListener('click', () => {
        this.activeCategory = cat;
        soundFx.play('click');
        this.renderCategories();
        this.renderCatalog();
        this.renderGrids();
      });
      this.categoriesEl.appendChild(btn);
    }
  }

  private renderCatalog(): void {
    const filtered = ITEMS_CATALOG.filter((item) =>
      InventoryStore.matchesFilter(item, this.searchQuery, this.activeCategory)
    );

    this.catalogListEl.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mc-empty-inspector';
      empty.textContent = 'Qidiruv bo‘yicha mahsulot topilmadi.';
      this.catalogListEl.appendChild(empty);
      return;
    }

    for (const item of filtered) {
      const row = document.createElement('div');
      row.className = 'mc-catalog-item';
      row.draggable = true;

      const icon = document.createElement('img');
      icon.className = 'mc-catalog-icon';
      icon.src = getItemIconDataUrl(item.id);
      icon.alt = item.uzName;

      const info = document.createElement('div');
      info.className = 'mc-catalog-info';
      info.innerHTML = `
        <div class="mc-catalog-name">${item.uzName}</div>
        <div class="mc-catalog-sub">${item.name} • Max: ${item.maxStack}</div>
      `;

      const btns = document.createElement('div');
      btns.className = 'mc-catalog-btns';

      const amounts = item.maxStack === 1 ? [1] : [1, 16, 64];
      for (const qty of amounts) {
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'mc-mini-btn';
        addBtn.textContent = `+${qty}`;
        addBtn.title = `${item.uzName} dan ${qty} ta qo‘shish`;
        addBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.handleAddItem(item, qty);
        });
        btns.appendChild(addBtn);
      }

      row.addEventListener('click', () => {
        this.scene.setDisplayedItem(item.id, false);
        soundFx.play('click');
      });

      row.addEventListener('dragstart', () => {
        this.dragPayload = { kind: 'catalog', itemId: item.id };
      });
      row.addEventListener('dragend', () => {
        this.dragPayload = null;
      });

      row.addEventListener('pointerenter', (e) => this.showTooltip(e, item));
      row.addEventListener('pointermove', (e) => this.moveTooltip(e));
      row.addEventListener('pointerleave', () => this.hideTooltip());

      row.append(icon, info, btns);
      this.catalogListEl.appendChild(row);
    }
  }

  private renderGrids(): void {
    const state = this.store.getState();
    const hasFilter = this.searchQuery.trim().length > 0 || this.activeCategory !== 'all';

    this.mainGridEl.innerHTML = '';
    this.hotbarGridEl.innerHTML = '';
    this.bottomHotbarEl.innerHTML = '';

    for (let i = HOTBAR_SLOTS; i < TOTAL_SLOTS; i++) {
      this.mainGridEl.appendChild(this.createSlotElement(i, state, hasFilter, false));
    }

    for (let i = 0; i < HOTBAR_SLOTS; i++) {
      this.hotbarGridEl.appendChild(this.createSlotElement(i, state, hasFilter, true));
      this.bottomHotbarEl.appendChild(this.createSlotElement(i, state, false, true));
    }
  }

  private createSlotElement(
    index: number,
    state: ReturnType<InventoryStore['getState']>,
    hasFilter: boolean,
    isHotbar: boolean
  ): HTMLElement {
    const slotData = state.slots[index];
    const def = slotData ? ITEMS_BY_ID[slotData.itemId] : undefined;

    const el = document.createElement('div');
    el.className = 'mc-slot';
    if (state.selectedSlot === index) {
      el.classList.add('is-selected');
    }

    if (hasFilter && def) {
      const matched = InventoryStore.matchesFilter(def, this.searchQuery, this.activeCategory);
      el.classList.add(matched ? 'is-match' : 'is-dimmed');
    }

    if (isHotbar) {
      const keyBadge = document.createElement('span');
      keyBadge.className = 'mc-slot-key';
      keyBadge.textContent = String(index + 1);
      el.appendChild(keyBadge);
    }

    if (slotData && def) {
      el.draggable = true;

      const img = document.createElement('img');
      img.className = 'mc-slot-img';
      img.src = getItemIconDataUrl(def.id);
      img.alt = def.uzName;
      el.appendChild(img);

      if (slotData.quantity > 1) {
        const count = document.createElement('span');
        count.className = 'mc-slot-count';
        count.textContent = String(slotData.quantity);
        el.appendChild(count);
      }

      if (def.maxStack > 1) {
        const bar = document.createElement('div');
        bar.className = 'mc-slot-bar';
        const fill = document.createElement('div');
        fill.className = 'mc-slot-bar-fill';
        fill.style.width = `${Math.round((slotData.quantity / def.maxStack) * 100)}%`;
        bar.appendChild(fill);
        el.appendChild(bar);
      }

      el.addEventListener('pointerenter', (e) =>
        this.showTooltip(e, def, slotData.quantity)
      );
      el.addEventListener('pointermove', (e) => this.moveTooltip(e));
      el.addEventListener('pointerleave', () => this.hideTooltip());

      el.addEventListener('dragstart', () => {
        this.dragPayload = { kind: 'slot', index };
      });
      el.addEventListener('dragend', () => {
        this.dragPayload = null;
      });
    }

    el.addEventListener('click', () => {
      if (isHotbar) {
        this.store.selectHotbarSlot(index);
      } else {
        this.store.selectSlot(index);
      }
      soundFx.play('click');
    });

    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.store.splitSlot(index)) {
        soundFx.play('click');
        this.showToast(`#${index + 1} slot ikkiga bo‘lindi`);
      } else if (slotData && slotData.quantity >= 2) {
        soundFx.play('error');
        this.showToast('Bo‘lish uchun bo‘sh slot yo‘q');
      }
    });

    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.classList.add('is-drag-over');
    });
    el.addEventListener('dragleave', () => {
      el.classList.remove('is-drag-over');
    });
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('is-drag-over');
      if (!this.dragPayload) return;

      if (this.dragPayload.kind === 'slot') {
        this.store.moveOrMergeSlot(this.dragPayload.index, index);
        soundFx.play('click');
      } else if (this.dragPayload.kind === 'catalog') {
        const res = this.store.addItem(this.dragPayload.itemId, 1, index);
        if (res.added > 0) {
          soundFx.play('add');
        } else {
          soundFx.play('error');
          this.showToast('Inventar to‘la!');
        }
      }
      this.dragPayload = null;
    });

    return el;
  }

  private renderInspector(): void {
    const state = this.store.getState();
    const idx = state.selectedSlot;
    const slot = state.slots[idx];
    const def = slot ? ITEMS_BY_ID[slot.itemId] : undefined;

    if (!slot || !def) {
      this.inspectorEl.innerHTML = `
        <div class="mc-empty-inspector">
          <strong>Slot #${idx + 1} bo‘sh</strong><br/><br/>
          Chap paneldan mahsulot qo‘shing yoki inventardan biror buyumni tanlang.
        </div>
      `;
      return;
    }

    this.inspectorEl.innerHTML = `
      <div class="mc-inspector-card">
        <div class="mc-inspector-preview">
          <img class="mc-inspector-icon" src="${getItemIconDataUrl(def.id)}" alt="${def.uzName}" />
          <div>
            <div class="mc-inspector-title rarity-${def.rarity}">${def.uzName}</div>
            <div class="mc-inspector-en">${def.name} • Slot #${idx + 1}</div>
            <div class="mc-inspector-en">Soni: <strong>${slot.quantity} / ${def.maxStack}</strong></div>
          </div>
        </div>

        <div class="mc-inspector-desc">${def.description}</div>

        <div class="mc-qty-controls">
          <button type="button" class="mc-btn" data-qty="-10">-10</button>
          <button type="button" class="mc-btn" data-qty="-1">-1</button>
          <button type="button" class="mc-btn mc-btn-green" data-qty="1">+1</button>
          <button type="button" class="mc-btn mc-btn-green" data-qty="10">+10</button>
        </div>

        <div class="mc-qty-input-row">
          <input
            type="number"
            class="mc-input"
            min="0"
            max="${def.maxStack}"
            value="${slot.quantity}"
            data-role="exact-qty"
          />
          <button type="button" class="mc-btn mc-btn-green" data-role="apply-qty">Qo‘llash</button>
        </div>

        <div class="mc-inspector-actions">
          <button type="button" class="mc-btn mc-btn-amber" data-role="max-qty" ${
            slot.quantity >= def.maxStack ? 'disabled' : ''
          }>
            To‘liq stack (${def.maxStack})
          </button>
          <button type="button" class="mc-btn" data-role="split-slot" ${
            slot.quantity < 2 ? 'disabled' : ''
          }>
            Ikkiga bo‘lish (1/2)
          </button>
          <button type="button" class="mc-btn mc-btn-red" data-role="delete-slot">
            Slotni o‘chirish (Del)
          </button>
        </div>
      </div>
    `;

    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-qty]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.dataset.qty);
        this.store.adjustSlotQuantity(idx, delta);
        soundFx.play(delta > 0 ? 'add' : 'remove');
        this.scene.triggerItemBurst(def.id);
      });
    });

    const qtyInput = this.inspectorEl.querySelector('[data-role="exact-qty"]') as HTMLInputElement;
    const applyQty = () => {
      const val = Number(qtyInput.value);
      if (Number.isNaN(val)) return;
      this.store.setSlotQuantity(idx, val);
      soundFx.play(val > slot.quantity ? 'add' : 'click');
    };

    this.inspectorEl
      .querySelector('[data-role="apply-qty"]')
      ?.addEventListener('click', applyQty);
    qtyInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') applyQty();
    });

    this.inspectorEl.querySelector('[data-role="max-qty"]')?.addEventListener('click', () => {
      this.store.setSlotQuantity(idx, def.maxStack);
      soundFx.play('add');
      this.scene.triggerItemBurst(def.id);
    });

    this.inspectorEl.querySelector('[data-role="split-slot"]')?.addEventListener('click', () => {
      if (this.store.splitSlot(idx)) {
        soundFx.play('click');
        this.showToast(`#${idx + 1} slot ikkiga bo‘lindi`);
      } else {
        soundFx.play('error');
        this.showToast('Bo‘lish uchun bo‘sh slot qolmagan');
      }
    });

    this.inspectorEl.querySelector('[data-role="delete-slot"]')?.addEventListener('click', () => {
      this.store.removeSlot(idx);
      soundFx.play('remove');
      this.showToast(`${def.uzName} o‘chirildi`);
    });
  }

  private handleAddItem(item: ItemDefinition, quantity: number): void {
    const res = this.store.addItem(item.id, quantity);
    if (res.added > 0) {
      soundFx.play('add');
      this.showToast(`${item.uzName} +${res.added} ta qo‘shildi`);
    } else {
      soundFx.play('error');
      this.showToast('Inventarda bo‘sh joy qolmadi!');
    }
  }

  private syncSceneToSelected(): void {
    const selected = this.store.getSelectedItem();
    this.scene.setDisplayedItem(selected?.id ?? null, false);
  }

  private showTooltip(event: PointerEvent, item: ItemDefinition, qty?: number): void {
    this.tooltipEl.innerHTML = `
      <div class="mc-tooltip-title rarity-${item.rarity}">${item.uzName}</div>
      <div class="mc-tooltip-sub">${item.name} • ${CATEGORY_LABELS[item.category]}${
        typeof qty === 'number' ? ` • ${qty}/${item.maxStack}` : ''
      }</div>
      <div class="mc-tooltip-desc">${item.description}</div>
    `;
    this.tooltipEl.classList.add('is-visible');
    this.moveTooltip(event);
  }

  private moveTooltip(event: PointerEvent): void {
    const offset = 14;
    const x = Math.min(window.innerWidth - 255, event.clientX + offset);
    const y = Math.min(window.innerHeight - 110, event.clientY + offset);
    this.tooltipEl.style.left = `${x}px`;
    this.tooltipEl.style.top = `${y}px`;
  }

  private hideTooltip(): void {
    this.tooltipEl.classList.remove('is-visible');
  }

  private showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('is-visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
    }, 2100);
  }
}
