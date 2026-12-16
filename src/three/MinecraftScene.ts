import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ITEMS_BY_ID } from '../data/itemsCatalog';
import { getBlockMaterials, ITEM_SPRITES } from './pixelTextures';

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface Cloud {
  group: THREE.Group;
  speed: number;
}

export interface MinecraftSceneOptions {
  canvas: HTMLCanvasElement;
  onChestClick?: () => void;
}

export class MinecraftScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private chestGroup: THREE.Group;
  private chestLidGroup: THREE.Group;
  private showcaseGroup: THREE.Group;
  private showcaseMesh: THREE.Object3D | null = null;
  private showcaseBaseY = 2.45;
  private currentItemId: string | null = null;

  private clouds: Cloud[] = [];
  private particles: Particle[] = [];
  private particleGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  private sharedVoxelGeo = new THREE.BoxGeometry(0.085, 0.085, 0.14);

  private isChestOpen = true;
  private chestOpenProgress = 1;
  private bounceVelocity = 0;
  private bounceOffset = 0;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private onChestClick?: () => void;

  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;

  constructor(options: MinecraftSceneOptions) {
    this.onChestClick = options.onChestClick;

    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7ec0ff');
    this.scene.fog = new THREE.Fog('#7ec0ff', 18, 46);

    this.camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.set(5.4, 4.3, 6.8);

    this.controls = new OrbitControls(this.camera, options.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.target.set(0, 1.5, 0);
    this.controls.minDistance = 3.5;
    this.controls.maxDistance = 15;
    this.controls.maxPolarAngle = Math.PI * 0.48;

    this.setupLighting();
    this.buildVoxelIsland();
    this.chestGroup = new THREE.Group();
    this.chestLidGroup = new THREE.Group();
    this.buildChest();
    this.buildCraftingDecor();
    this.buildClouds();

    this.showcaseGroup = new THREE.Group();
    this.showcaseGroup.position.set(0, this.showcaseBaseY, 0);
    this.scene.add(this.showcaseGroup);

    this.bindEvents(options.canvas);
    this.animate();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#d9f0ff', '#4b3b28', 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff8e6', 1.65);
    sun.position.set(8, 13, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 30;
    const d = 7;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.001;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#86d5ff', 0.45);
    rim.position.set(-6, 4, -5);
    this.scene.add(rim);
  }

  private buildVoxelIsland(): void {
    const islandGroup = new THREE.Group();
    const grassMats = getBlockMaterials('grass_block');
    const dirtMats = getBlockMaterials('dirt');
    const stoneMats = getBlockMaterials('stone');
    const plankMats = getBlockMaterials('oak_planks');
    const blockGeo = new THREE.BoxGeometry(1, 1, 1);

    for (let x = -2; x <= 2; x++) {
      for (let z = -2; z <= 2; z++) {
        const isCenter = Math.abs(x) <= 1 && Math.abs(z) <= 1;
        const topBlock = new THREE.Mesh(blockGeo, isCenter ? plankMats : grassMats);
        topBlock.position.set(x, 0, z);
        topBlock.receiveShadow = true;
        topBlock.castShadow = true;
        islandGroup.add(topBlock);

        const underBlock = new THREE.Mesh(
          blockGeo,
          Math.abs(x) + Math.abs(z) <= 2 ? stoneMats : dirtMats
        );
        underBlock.position.set(x, -1, z);
        underBlock.receiveShadow = true;
        islandGroup.add(underBlock);

        if (Math.abs(x) <= 1 && Math.abs(z) <= 1) {
          const deepBlock = new THREE.Mesh(blockGeo, stoneMats);
          deepBlock.position.set(x, -2, z);
          deepBlock.receiveShadow = true;
          islandGroup.add(deepBlock);
        }
      }
    }

    this.scene.add(islandGroup);
  }

  private buildChest(): void {
    this.chestGroup.position.set(0, 0.5, 0);

    const woodMat = new THREE.MeshStandardMaterial({
      color: '#9b6b33',
      roughness: 0.85,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#4f3215',
      roughness: 0.9,
    });
    const latchMat = new THREE.MeshStandardMaterial({
      color: '#d9dde3',
      roughness: 0.35,
      metalness: 0.55,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.72, 1.05), woodMat);
    base.position.y = 0.36;
    base.castShadow = true;
    base.receiveShadow = true;
    this.chestGroup.add(base);

    const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 1.09), trimMat);
    baseTrim.position.y = 0.72;
    this.chestGroup.add(baseTrim);

    this.chestLidGroup.position.set(0, 0.74, -0.52);
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.34, 1.05), woodMat);
    lidMesh.position.set(0, 0.17, 0.52);
    lidMesh.castShadow = true;
    lidMesh.receiveShadow = true;
    this.chestLidGroup.add(lidMesh);

    const lidTrim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 1.09), trimMat);
    lidTrim.position.set(0, 0.04, 0.52);
    this.chestLidGroup.add(lidTrim);

    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.1), latchMat);
    latch.position.set(0, -0.02, 1.06);
    latch.castShadow = true;
    this.chestLidGroup.add(latch);

    this.chestGroup.add(this.chestLidGroup);
    this.scene.add(this.chestGroup);
  }

  private buildCraftingDecor(): void {
    const blockGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
    const craftTable = new THREE.Mesh(blockGeo, getBlockMaterials('crafting_table'));
    craftTable.position.set(-1.6, 0.97, -0.8);
    craftTable.castShadow = true;
    craftTable.receiveShadow = true;
    this.scene.add(craftTable);

    const oreBlock = new THREE.Mesh(blockGeo, getBlockMaterials('diamond_ore'));
    oreBlock.position.set(1.65, 0.97, -0.95);
    oreBlock.castShadow = true;
    oreBlock.receiveShadow = true;
    this.scene.add(oreBlock);

    const torch = this.createTorchMesh();
    torch.position.set(-1.6, 1.85, -0.8);
    torch.scale.setScalar(0.68);
    this.scene.add(torch);
  }

  private buildClouds(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      transparent: true,
      opacity: 0.92,
    });

    const configs = [
      { x: -12, y: 7.2, z: -10, sx: 3.4, sz: 1.8, speed: 0.35 },
      { x: 4, y: 8.4, z: -14, sx: 4.6, sz: 2.2, speed: 0.24 },
      { x: 14, y: 6.8, z: -6, sx: 2.8, sz: 1.5, speed: 0.42 },
      { x: -4, y: 7.9, z: 11, sx: 3.8, sz: 2.0, speed: 0.29 },
    ];

    for (const cfg of configs) {
      const group = new THREE.Group();
      const main = new THREE.Mesh(new THREE.BoxGeometry(cfg.sx, 0.55, cfg.sz), cloudMat);
      const bump = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.sx * 0.58, 0.4, cfg.sz * 0.7),
        cloudMat
      );
      bump.position.set(0.3, 0.32, 0);
      group.add(main, bump);
      group.position.set(cfg.x, cfg.y, cfg.z);
      this.scene.add(group);
      this.clouds.push({ group, speed: cfg.speed });
    }
  }

  private createTorchMesh(): THREE.Group {
    const group = new THREE.Group();
    const stick = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.95, 0.22),
      new THREE.MeshStandardMaterial({ color: '#7d542b', roughness: 0.9 })
    );
    const tip = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.24, 0.26),
      new THREE.MeshStandardMaterial({
        color: '#ffb732',
        emissive: '#ff7b00',
        emissiveIntensity: 1.35,
      })
    );
    tip.position.y = 0.56;
    const flameLight = new THREE.PointLight('#ff9a2e', 1.6, 5);
    flameLight.position.y = 0.72;
    group.add(stick, tip, flameLight);
    return group;
  }

  private createVoxelSpriteMesh(itemId: string): THREE.Object3D {
    const sprite = ITEM_SPRITES[itemId];
    if (!sprite) {
      return new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.9, 0.9),
        getBlockMaterials('stone')
      );
    }

    const voxels: Array<{ x: number; y: number; color: string }> = [];
    for (let y = 0; y < 16; y++) {
      const row = sprite.grid[y] ?? '';
      for (let x = 0; x < 16; x++) {
        const ch = row[x];
        if (ch && ch !== '.' && sprite.palette[ch]) {
          voxels.push({ x, y, color: sprite.palette[ch] });
        }
      }
    }

    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.45,
      metalness: 0.15,
    });
    const instanced = new THREE.InstancedMesh(this.sharedVoxelGeo, mat, voxels.length);
    instanced.castShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    voxels.forEach((v, idx) => {
      dummy.position.set((v.x - 7.5) * 0.085, (7.5 - v.y) * 0.085, 0);
      dummy.updateMatrix();
      instanced.setMatrixAt(idx, dummy.matrix);
      color.set(v.color);
      instanced.setColorAt(idx, color);
    });

    instanced.instanceMatrix.needsUpdate = true;
    if (instanced.instanceColor) {
      instanced.instanceColor.needsUpdate = true;
    }

    return instanced;
  }

  public setDisplayedItem(itemId: string | null, pulse = false): void {
    if (this.currentItemId === itemId && !pulse) return;
    this.currentItemId = itemId;

    if (this.showcaseMesh) {
      this.showcaseGroup.remove(this.showcaseMesh);
      this.showcaseMesh = null;
    }

    if (!itemId) return;
    const def = ITEMS_BY_ID[itemId];
    if (!def) return;

    let mesh: THREE.Object3D;
    if (def.shape === 'torch') {
      mesh = this.createTorchMesh();
      mesh.scale.setScalar(1.05);
    } else if (def.shape === 'block' || def.shape === 'chest') {
      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.95, 0.95),
        getBlockMaterials(itemId)
      );
      cube.castShadow = true;
      mesh = cube;
    } else {
      mesh = this.createVoxelSpriteMesh(itemId);
    }

    this.showcaseMesh = mesh;
    this.showcaseGroup.add(mesh);

    if (pulse) {
      this.triggerItemBurst(itemId);
    }
  }

  public setChestOpen(open: boolean): void {
    this.isChestOpen = open;
  }

  public triggerItemBurst(itemId?: string): void {
    this.bounceVelocity = 0.095;

    const def = itemId ? ITEMS_BY_ID[itemId] : undefined;
    const baseColors =
      def?.category === 'ores'
        ? ['#49f2ff', '#ffd633', '#3ce879']
        : def?.category === 'food'
          ? ['#ff4f4f', '#ffd238', '#e6a64c']
          : def?.category === 'tools'
            ? ['#48e5ff', '#a8ffff', '#8c5e35']
            : ['#6ab03a', '#b58b52', '#ffffff'];

    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: baseColors[i % baseColors.length],
        roughness: 0.6,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(
        (Math.random() - 0.5) * 0.6,
        this.showcaseBaseY - 0.35,
        (Math.random() - 0.5) * 0.6
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 3.4,
          2.2 + Math.random() * 2.4,
          (Math.random() - 0.5) * 3.4
        ),
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
      });
    }
  }

  private bindEvents(canvas: HTMLCanvasElement): void {
    window.addEventListener('resize', this.handleResize);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private handlePointerDown = (event: PointerEvent): void => {
    this.pointerDownPos = { x: event.clientX, y: event.clientY };
  };

  private handlePointerUp = (event: PointerEvent): void => {
    const dx = event.clientX - this.pointerDownPos.x;
    const dy = event.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.chestGroup, true);
    if (hits.length > 0 && this.onChestClick) {
      this.onChestClick();
    }
  };

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    const targetOpen = this.isChestOpen ? 1 : 0;
    this.chestOpenProgress += (targetOpen - this.chestOpenProgress) * Math.min(1, dt * 10);
    this.chestLidGroup.rotation.x = -this.chestOpenProgress * 1.15;

    if (this.showcaseMesh) {
      this.bounceVelocity -= this.bounceOffset * 0.35;
      this.bounceVelocity *= 0.82;
      this.bounceOffset += this.bounceVelocity;

      this.showcaseGroup.position.y =
        this.showcaseBaseY + Math.sin(elapsed * 2.2) * 0.14 + this.bounceOffset;
      this.showcaseGroup.rotation.y += dt * 1.1;
    }

    for (const cloud of this.clouds) {
      cloud.group.position.x += cloud.speed * dt;
      if (cloud.group.position.x > 22) {
        cloud.group.position.x = -22;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.velocity.y -= 8.5 * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.rotation.x += 5 * dt;
      p.mesh.rotation.y += 4 * dt;
      const scale = Math.max(0.01, 1 - p.life / p.maxLife);
      p.mesh.scale.setScalar(scale);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
