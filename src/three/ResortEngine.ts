import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildResortWorld, type ResortWorld } from './architecture';
import {
  desktopLookCurve,
  desktopPosCurve,
  EXPERIENCE_CAMERA_TARGETS,
  type LightingPaletteState,
  mobileLookCurve,
  mobilePosCurve,
  ROOM_CAMERA_TARGETS,
  sampleLightingPalette,
} from './cameraPath';
import { createResortMaterials, type ResortMaterials } from './materials';
import { createAtmosphereParticles, createSkyDomeMaterial } from './shaders';
import { generateProceduralTextures, type ProceduralTexturePack } from './textures';
import type { CameraFocusTarget, ExperienceId, LoadingState, RoomId } from './types';

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface EngineCallbacks {
  onLoadProgress: (state: LoadingState) => void;
  onWebGLUnavailable: () => void;
  initialLiteMode?: boolean;
}

// Pre-allocated scratch math helpers (zero GC in render loop)
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _sunDir = new THREE.Vector3();
const _palette: LightingPaletteState = {
  zenith: new THREE.Color(),
  horizon: new THREE.Color(),
  sun: new THREE.Color(),
  fog: new THREE.Color(),
  keyIntensity: 2.35,
  sunElevation: 0.3,
  sunAzimuth: 0.72,
};

export class ResortEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private isMobile = false;
  private isLiteMode = false;
  private reducedMotion = false;

  private textures: ProceduralTexturePack | null = null;
  private materials: ResortMaterials | null = null;
  private world: ResortWorld | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private skyGeo: THREE.SphereGeometry | null = null;
  private particles: ReturnType<typeof createAtmosphereParticles> | null = null;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private fog!: THREE.FogExp2;

  private targetProgress = 0;
  private smoothedProgress = 0;
  private mouseX = 0;
  private mouseY = 0;
  private smoothMouseX = 0;
  private smoothMouseY = 0;
  private focusOverride: CameraFocusTarget | null = null;
  private curLook = new THREE.Vector3(0.4, 3.1, 28.0);
  private curPos = new THREE.Vector3(-4.2, 4.4, 51.0);

  private frameId = 0;
  private disposed = false;
  private isHidden = false;
  private isPaused = false;
  private lastTime = 0;
  private elapsed = 0;
  private frameSamples: number[] = [];
  private fps = 0;
  private hasContextLost = false;
  private ready = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isMobile = window.innerWidth < 768;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.isSoftwareGl = detectSoftwareGl();
    this.isLiteMode = Boolean(callbacks.initialLiteMode);
  }

  public async init(): Promise<void> {
    if (this.disposed) return;

    this.callbacks.onLoadProgress({ progress: 2, stage: 'Preparing renderer', ready: false });

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      this.callbacks.onWebGLUnavailable();
      return;
    }

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    const dprCap = this.isSoftwareGl || this.isLiteMode ? 1 : this.isMobile ? 1.25 : 1.75;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.isLiteMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('aria-hidden', 'true');

    this.container.appendChild(this.renderer.domElement);

    // Attach context loss / restore handlers
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // Scene & horizon-matched subtle coastal fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#123c36');
    this.fog = new THREE.FogExp2('#c7c1b3', 0.0044);
    this.scene.fog = this.fog;

    // Camera with independent FOV for mobile portrait vs desktop widescreen
    this.camera = new THREE.PerspectiveCamera(this.isMobile ? 54 : 42, width / height, 0.25, 480);

    // Generate studio environment reflections (RoomEnvironment PMREM)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.48;
    pmrem.dispose();

    // 3-point warm/cool lighting rig
    this.hemiLight = new THREE.HemisphereLight('#d8dfd8', '#6b533b', 0.68);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#ffe3ad', 2.35);
    this.keyLight.position.set(34, 24, -26);
    this.keyLight.castShadow = !this.isSoftwareGl && !this.isLiteMode;
    const shadowSize = this.isMobile || this.isLiteMode ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 150;
    const d = 48;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);
    this.keyLight.target.position.set(0, 0, 2);

    this.rimLight = new THREE.DirectionalLight('#9bc4c8', 0.68);
    this.rimLight.position.set(-32, 16, 40);
    this.scene.add(this.rimLight);

    // Sky dome
    this.skyGeo = new THREE.SphereGeometry(260, 32, 20);
    this.skyMat = createSkyDomeMaterial();
    const skyMesh = new THREE.Mesh(this.skyGeo, this.skyMat);
    this.scene.add(skyMesh);

    // Procedural PBR textures with REAL progress reporting (256px in Lite/mobile mode for 4x faster boot)
    const maxAniso = this.isLiteMode ? 1 : this.renderer.capabilities.getMaxAnisotropy();
    this.textures = await generateProceduralTextures(
      this.isMobile || this.isLiteMode,
      maxAniso,
      (ratio, stage) => {
        if (this.disposed) return;
        this.callbacks.onLoadProgress({
          progress: Math.round(6 + ratio * 76), // 6% -> 82%
          stage,
          ready: false,
        });
      },
    );
    if (this.disposed) return;

    this.callbacks.onLoadProgress({ progress: 86, stage: 'Calibrating surface materials', ready: false });
    await new Promise((r) => window.setTimeout(r, 0));
    this.materials = createResortMaterials(this.textures, this.isSoftwareGl || this.isLiteMode);

    this.callbacks.onLoadProgress({ progress: 92, stage: 'Assembling pavilions & gardens', ready: false });
    await new Promise((r) => window.setTimeout(r, 0));
    this.world = buildResortWorld(this.materials, this.isMobile || this.isLiteMode);
    this.scene.add(this.world.root);

    this.callbacks.onLoadProgress({ progress: 97, stage: 'Warming golden light & water', ready: false });
    await new Promise((r) => window.setTimeout(r, 0));
    this.particles = createAtmosphereParticles(this.isMobile || this.isLiteMode);
    this.particles.points.visible = !this.isLiteMode;
    this.scene.add(this.particles.points);

    // Seed initial camera position exactly at Stop 1
    const posCurve = this.isMobile ? mobilePosCurve : desktopPosCurve;
    const lookCurve = this.isMobile ? mobileLookCurve : desktopLookCurve;
    posCurve.getPoint(0, this.curPos);
    lookCurve.getPoint(0, this.curLook);
    this.camera.position.copy(this.curPos);
    this.camera.lookAt(this.curLook);

    // Pre-compile shaders on hardware GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind window listeners
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    // Render one clean frame right before signalling 100% ready
    this.updateFrame(0.016);
    this.renderer.render(this.scene, this.camera);

    this.ready = true;
    this.callbacks.onLoadProgress({ progress: 100, stage: 'Welcome', ready: true });

    // Start paced render loop
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  public setScrollProgress(p: number, instant = false): void {
    const clamped = THREE.MathUtils.clamp(p, 0, 1);
    if (Math.abs(clamped - this.targetProgress) > 0.008 && this.focusOverride) {
      // Smoothly yield camera override back to user scroll
      this.focusOverride = null;
    }
    this.targetProgress = clamped;
    if (instant) {
      this.smoothedProgress = clamped;
      const posCurve = this.isMobile ? mobilePosCurve : desktopPosCurve;
      const lookCurve = this.isMobile ? mobileLookCurve : desktopLookCurve;
      posCurve.getPoint(clamped, this.curPos);
      lookCurve.getPoint(clamped, this.curLook);
      if (this.camera) {
        this.camera.position.copy(this.curPos);
        this.camera.lookAt(this.curLook);
      }
      this.updateFrame(0.016);
      this.renderer?.render(this.scene, this.camera);
    }
  }

  public focusRoom(roomId: RoomId, instant = false): void {
    this.focusOverride = ROOM_CAMERA_TARGETS[roomId];
    if (instant) {
      const p = this.isMobile ? this.focusOverride.mobilePosition : this.focusOverride.position;
      const l = this.isMobile ? this.focusOverride.mobileLookAt : this.focusOverride.lookAt;
      this.curPos.set(p[0], p[1], p[2]);
      this.curLook.set(l[0], l[1], l[2]);
      this.updateFrame(0.016);
      this.renderer?.render(this.scene, this.camera);
    }
  }

  public focusExperience(expId: ExperienceId): void {
    this.focusOverride = EXPERIENCE_CAMERA_TARGETS[expId];
  }

  public clearFocusOverride(): void {
    this.focusOverride = null;
  }

  public setPaused(paused: boolean): void {
    if (this.isPaused === paused) return;
    this.isPaused = paused;
    if (paused) {
      window.cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
    } else if (this.ready && !this.disposed && !this.isHidden && !this.hasContextLost) {
      this.lastTime = performance.now();
      this.scheduleNextTick();
    }
  }

  public setLiteMode(enabled: boolean): void {
    this.isLiteMode = enabled;
    if (!this.renderer) return;
    const dprCap = this.isSoftwareGl || enabled ? 1 : this.isMobile ? 1.25 : 1.75;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !enabled;
    this.renderer.shadowMap.needsUpdate = true;
    if (this.keyLight) {
      this.keyLight.castShadow = !this.isSoftwareGl && !enabled;
    }
    if (this.particles) {
      this.particles.points.visible = !enabled;
    }
    if (!this.isPaused && this.ready && !this.disposed && !this.isHidden) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public getMetrics() {
    return {
      fps: Math.round(this.fps),
      isSoftwareGl: this.isSoftwareGl,
      isMobile: this.isMobile,
      isLiteMode: this.isLiteMode,
      drawCalls: this.renderer?.info.render.calls ?? 0,
      triangles: this.renderer?.info.render.triangles ?? 0,
    };
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.hasContextLost = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = () => {
    this.hasContextLost = false;
    this.lastTime = performance.now();
    this.scheduleNextTick();
  };

  private handleResize = () => {
    if (this.disposed || !this.renderer) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.isMobile = window.innerWidth < 768;
    this.camera.aspect = width / height;
    this.camera.fov = this.isMobile ? 54 : 42;
    this.camera.updateProjectionMatrix();
    const dprCap = this.isSoftwareGl ? 1 : this.isMobile ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.setSize(width, height);
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.isMobile || this.reducedMotion) return;
    this.mouseX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    this.mouseY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  };

  private handleVisibilityChange = () => {
    this.isHidden = document.hidden;
    if (!this.isHidden && !this.isPaused && this.ready && !this.disposed && !this.hasContextLost) {
      this.lastTime = performance.now();
      this.scheduleNextTick();
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private scheduleNextTick() {
    if (this.disposed || this.isHidden || this.isPaused || this.hasContextLost) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = window.requestAnimationFrame(() => this.tick());
    }
  }

  private tick() {
    if (this.disposed || this.isHidden || this.isPaused || this.hasContextLost) return;
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // Rolling FPS measurement
    const instFps = 1 / dt;
    this.frameSamples.push(instFps);
    if (this.frameSamples.length > 30) this.frameSamples.shift();
    this.fps = this.frameSamples.reduce((a, b) => a + b, 0) / this.frameSamples.length;

    this.updateFrame(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private updateFrame(dt: number) {
    this.elapsed += dt;
    const dampLambda = this.reducedMotion ? 16 : 4.6;

    // Smooth mouse parallax
    this.smoothMouseX = THREE.MathUtils.damp(this.smoothMouseX, this.mouseX, 3.2, dt);
    this.smoothMouseY = THREE.MathUtils.damp(this.smoothMouseY, this.mouseY, 3.2, dt);

    // Smooth scroll progress
    this.smoothedProgress = THREE.MathUtils.damp(
      this.smoothedProgress,
      this.targetProgress,
      dampLambda,
      dt,
    );

    // Determine camera target (focus override vs continuous spline)
    if (this.focusOverride) {
      const p = this.isMobile ? this.focusOverride.mobilePosition : this.focusOverride.position;
      const l = this.isMobile ? this.focusOverride.mobileLookAt : this.focusOverride.lookAt;
      _targetPos.set(p[0], p[1], p[2]);
      _targetLook.set(l[0], l[1], l[2]);
    } else {
      const posCurve = this.isMobile ? mobilePosCurve : desktopPosCurve;
      const lookCurve = this.isMobile ? mobileLookCurve : desktopLookCurve;
      posCurve.getPoint(this.smoothedProgress, _targetPos);
      lookCurve.getPoint(this.smoothedProgress, _targetLook);
    }

    // Subtle mouse breathing parallax (disabled on mobile & reduced motion)
    if (!this.isMobile && !this.reducedMotion) {
      _targetPos.x += this.smoothMouseX * 0.42;
      _targetPos.y -= this.smoothMouseY * 0.22;
      _targetLook.x += this.smoothMouseX * 0.35;
    }

    const camLambda = this.reducedMotion ? 18 : 5.2;
    this.curPos.x = THREE.MathUtils.damp(this.curPos.x, _targetPos.x, camLambda, dt);
    this.curPos.y = THREE.MathUtils.damp(this.curPos.y, _targetPos.y, camLambda, dt);
    this.curPos.z = THREE.MathUtils.damp(this.curPos.z, _targetPos.z, camLambda, dt);
    this.curLook.x = THREE.MathUtils.damp(this.curLook.x, _targetLook.x, camLambda, dt);
    this.curLook.y = THREE.MathUtils.damp(this.curLook.y, _targetLook.y, camLambda, dt);
    this.curLook.z = THREE.MathUtils.damp(this.curLook.z, _targetLook.z, camLambda, dt);

    this.camera.position.copy(this.curPos);
    this.camera.lookAt(this.curLook);

    // Dynamic lighting & sky palette reacting subtly to scroll + cursor
    sampleLightingPalette(this.smoothedProgress, _palette);
    const elev = _palette.sunElevation + (this.reducedMotion ? 0 : -this.smoothMouseY * 0.035);
    const az = _palette.sunAzimuth + (this.reducedMotion ? 0 : this.smoothMouseX * 0.08);
    _sunDir.set(
      Math.sin(az) * Math.cos(elev),
      Math.sin(elev),
      -Math.cos(az) * Math.cos(elev),
    ).normalize();

    this.keyLight.position.set(_sunDir.x * 68, _sunDir.y * 68, _sunDir.z * 68);
    this.keyLight.color.copy(_palette.sun);
    this.keyLight.intensity = _palette.keyIntensity;
    this.fog.color.copy(_palette.fog);

    if (this.skyMat) {
      this.skyMat.uniforms.uTime.value = this.elapsed;
      this.skyMat.uniforms.uSunDir.value.copy(_sunDir);
      this.skyMat.uniforms.uZenithColor.value.copy(_palette.zenith);
      this.skyMat.uniforms.uHorizonColor.value.copy(_palette.horizon);
      this.skyMat.uniforms.uSunColor.value.copy(_palette.sun);
    }

    if (this.world) {
      // Update custom GLSL water shaders & ocean
      for (const wm of this.world.waterMaterials) {
        wm.uniforms.uTime.value = this.elapsed;
        wm.uniforms.uSunDir.value.copy(_sunDir);
        wm.uniforms.uSunColor.value.copy(_palette.sun);
        wm.uniforms.uSkyColor.value.copy(_palette.zenith);
        wm.uniforms.uHorizonColor.value.copy(_palette.horizon);
        wm.uniforms.uFogColor.value.copy(_palette.fog);
      }
      this.world.oceanMaterial.uniforms.uTime.value = this.elapsed;
      this.world.oceanMaterial.uniforms.uSunDir.value.copy(_sunDir);
      this.world.oceanMaterial.uniforms.uSunColor.value.copy(_palette.sun);
      this.world.oceanMaterial.uniforms.uHorizonColor.value.copy(_palette.horizon);
      this.world.oceanMaterial.uniforms.uFogColor.value.copy(_palette.fog);

      // Update terrace fire flame shader
      for (const fm of this.world.flameMaterials) {
        fm.uniforms.uTime.value = this.elapsed;
      }

      // Gentle breeze sway on palm crowns
      if (!this.reducedMotion) {
        for (const f of this.world.foliage) {
          f.crown.rotation.z = Math.sin(this.elapsed * f.speed + f.phase) * f.amp;
          f.crown.rotation.x = Math.cos(this.elapsed * (f.speed * 0.8) + f.phase) * f.amp * 0.7;
        }

        // Soft breeze motion on sheer linen curtains (skip heavy vertex updates on software GL after initial pose)
        if (!this.isSoftwareGl) {
          for (const c of this.world.curtains) {
            const posAttr = c.mesh.geometry.attributes.position as THREE.BufferAttribute;
            const arr = posAttr.array as Float32Array;
            const base = c.basePositions;
            const count = posAttr.count;
            for (let i = 0; i < count; i++) {
              const bx = base[i * 3 + 0];
              const by = base[i * 3 + 1];
              const bz = base[i * 3 + 2];
              // Anchored at top edge (by > 0), swaying freely at bottom
              const weight = THREE.MathUtils.clamp((2.5 - by) / 5.0, 0, 1);
              const billow = Math.sin(this.elapsed * 1.15 + c.phase + by * 0.65 + bx * 0.9) * 0.14 * weight;
              arr[i * 3 + 2] = bz + billow;
            }
            posAttr.needsUpdate = true;
          }
        }
      }
    }

    if (this.particles && !this.reducedMotion) {
      this.particles.update(this.elapsed);
    }
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    this.particles?.dispose();
    this.world?.dispose();
    this.materials?.dispose();
    this.textures?.dispose();
    this.skyGeo?.dispose();
    this.skyMat?.dispose();
    if (this.scene?.environment) {
      this.scene.environment.dispose();
    }
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }
  }
}
