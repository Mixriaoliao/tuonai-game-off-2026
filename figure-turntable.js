'use strict';

const turnDuration = 9800;
const sculpturePath = 'assets/sculptures/';
const figureScripts = new Map();
const figureBytes = new Map();
const fileModelPayloads = new Map();
let sculptureRuntimePromise;

function localScript(src) {
  return new Promise((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = src;
    tag.addEventListener('load', () => { tag.remove(); resolve(); }, { once: true });
    tag.addEventListener('error', () => { tag.remove(); reject(new Error(`Cannot open ${src}`)); }, { once: true });
    document.head.append(tag);
  });
}

function sculptureRuntime() {
  if (!sculptureRuntimePromise) sculptureRuntimePromise = localScript('assets/vendor/three-figures.min.js');
  return sculptureRuntimePromise;
}

function registerFigureModel(key, base64) {
  fileModelPayloads.set(key, base64);
}

function sculptureKey(role) {
  return typeof role === 'number' ? String(role).padStart(2, '0') : role;
}

function loadFigureBytes(role) {
  const key = sculptureKey(role);
  if (!figureBytes.has(key)) {
    const getBytes = async () => {
      if (location.protocol !== 'file:') {
        const response = await fetch(`${sculpturePath}figure-${key}.glb`, { cache: 'force-cache' });
        if (!response.ok) throw new Error(`Model unavailable (${response.status})`);
        return response.arrayBuffer();
      }
      const script = localScript(`${sculpturePath}offline/figure-${key}.js`);
      figureScripts.set(key, script);
      await script;
      const source = fileModelPayloads.get(key);
      if (!source) throw new Error('Missing embedded GLB');
      fileModelPayloads.delete(key);
      const bytes = Uint8Array.from(atob(source), x => x.charCodeAt(0));
      const inflated = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
      return new Response(inflated).arrayBuffer();
    };
    figureBytes.set(key, getBytes().catch(error => {
      figureBytes.delete(key);
      figureScripts.delete(key);
      throw error;
    }));
  }
  return figureBytes.get(key);
}

function disposeFigure(group) {
  const geometry = new Set();
  const materials = new Set();
  const maps = new Set();
  group.traverse(node => {
    if (!node.isMesh) return;
    geometry.add(node.geometry);
    for (const material of [node.material].flat()) {
      materials.add(material);
      if (material.map) maps.add(material.map);
    }
  });
  geometry.forEach(item => item.dispose());
  materials.forEach(item => item.dispose());
  maps.forEach(map => {
    map.dispose();
    map.source.data?.close?.();
  });
}

class FigureTurntable {
  constructor(canvas, portrait, reducedMotion) {
    this.canvas = canvas;
    this.portrait = portrait;
    this.motion = reducedMotion;
    this.role = null;
    this.generation = 0;
    this.renderer = null;
    this.model = null;
    this.yaw = 0;
    this.elapsed = 0;
    this.lastFrame = null;
    this.layout = null;
    new ResizeObserver(() => { this.layout = null; }).observe(canvas.parentElement);
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      this.showPortrait();
    });
    canvas.addEventListener('webglcontextrestored', () => { this.layout = null; });
    reducedMotion.addEventListener('change', () => this.load());
  }

  initialize() {
    if (this.renderer) return true;
    const context = this.canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!context) return false;
    const t = ThreeFigures;
    this.renderer = new t.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, context });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.setClearColor(0, 0);
    this.renderer.outputColorSpace = t.SRGBColorSpace;
    this.renderer.toneMapping = t.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.01;
    this.gl = context;
    this.loader = new t.GLTFLoader().setMeshoptDecoder(t.MeshoptDecoder);
    this.scene = new t.Scene();
    this.scene.environmentIntensity = .20;
    const generator = new t.PMREMGenerator(this.renderer);
    const studio = new t.RoomEnvironment();
    const map = generator.fromScene(studio, .032);
    this.scene.environment = map.texture;
    studio.dispose();
    generator.dispose();
    this.scene.add(new t.HemisphereLight(0xfff7ea, 0xc6ac98, 1.16));
    const key = new t.DirectionalLight(0xffeed6, 1.22);
    key.position.set(-2.8, 3.4, 4.2);
    const fill = new t.DirectionalLight(0xfff8ec, .74);
    fill.position.set(2.8, 2.2, -3.8);
    this.scene.add(key, fill);
    this.camera = new t.OrthographicCamera(-1, 1, 1, -1, .05, 40);
    return true;
  }

  showPortrait() {
    this.canvas.hidden = true;
    this.portrait.hidden = false;
  }

  clearModel() {
    if (!this.model) return;
    this.scene.remove(this.model);
    disposeFigure(this.model);
    this.model = null;
    this.jaw = null;
  }

  show(role) {
    if (role === this.role) return;
    this.role = role;
    this.load();
  }

  async load() {
    const generation = ++this.generation;
    this.showPortrait();
    this.clearModel();
    if (this.role == null || (this.motion.matches && this.role !== 'laugh')) return;
    try {
      await sculptureRuntime();
      if (generation !== this.generation || !this.initialize()) return;
      const buffer = await loadFigureBytes(this.role);
      if (generation !== this.generation) return;
      const asset = await this.loader.parseAsync(buffer, '');
      const t = ThreeFigures;
      const group = new t.Group();
      group.add(asset.scene);
      const size = new t.Box3().setFromObject(asset.scene);
      asset.scene.position.y -= size.min.y;
      if (generation !== this.generation) {
        disposeFigure(group);
        return;
      }
      this.height = size.max.y - size.min.y;
      this.radius = Math.hypot(Math.max(Math.abs(size.min.x), Math.abs(size.max.x)),
        Math.max(Math.abs(size.min.z), Math.abs(size.max.z)));
      this.model = group;
      this.jaw = group.getObjectByProperty('isMesh', true);
      this.scene.add(group);
      this.elapsed = 0;
      this.lastFrame = null;
      this.layout = null;
      this.canvas.dataset.asset = `figure-${sculptureKey(this.role)}.glb`;
    } catch {
      // Keep the role visible on devices without the 3D runtime.
    }
  }

  paint(now, reaction = null) {
    if (!this.model || this.gl.isContextLost()) return;
    if (!this.layout) {
      const { clientWidth: width, clientHeight: height } = this.canvas.parentElement;
      if (width < 2 || height < 2) return;
      this.layout = { width, height };
      this.renderer.setSize(width, height, false);
      const aspect = width / height;
      const span = Math.max(this.height * 1.09, this.radius * 2.13 / aspect);
      const center = span * .48;
      this.camera.left = -span * aspect * .5;
      this.camera.right = -this.camera.left;
      this.camera.top = span * .5;
      this.camera.bottom = -this.camera.top;
      this.camera.position.set(0, center, 7);
      this.camera.lookAt(0, center, 0);
      this.camera.updateProjectionMatrix();
    }
    if (this.lastFrame !== null) this.elapsed += Math.min(now - this.lastFrame, 90);
    this.lastFrame = now;
    this.yaw = (this.elapsed % turnDuration) * Math.PI * 2 / turnDuration;
    if (reaction) {
      const { jaw, shoulder, recoil } = reaction;
      this.model.rotation.set(.026 * shoulder, .10 * recoil, .040 * recoil);
      this.model.scale.set(1 + .047 * shoulder, 1 - .047 * shoulder, 1 + .027 * shoulder);
      const morph = this.jaw?.morphTargetDictionary?.JawRelax;
      if (morph !== undefined) this.jaw.morphTargetInfluences[morph] = (1 - jaw) * .90;
    } else {
      this.model.rotation.y = this.yaw;
    }
    this.renderer.render(this.scene, this.camera);
    if (this.canvas.hidden) {
      this.canvas.hidden = false;
      this.portrait.hidden = true;
    }
  }
}
