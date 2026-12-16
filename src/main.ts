import './styles/minecraft.css';
import { InventoryStore } from './state/InventoryStore';
import { MinecraftScene } from './three/MinecraftScene';
import { InventoryUI } from './ui/InventoryUI';

function bootstrap(): void {
  const canvas = document.getElementById('three-canvas');
  const uiRoot = document.getElementById('ui-root');

  if (!(canvas instanceof HTMLCanvasElement) || !uiRoot) {
    throw new Error('Required DOM containers (#three-canvas, #ui-root) not found');
  }

  const store = new InventoryStore();
  let ui: InventoryUI | null = null;

  const scene = new MinecraftScene({
    canvas,
    onChestClick: () => {
      ui?.toggleOpen();
    },
  });

  ui = new InventoryUI(uiRoot, store, scene);
  void store.initRemote();
}

bootstrap();
