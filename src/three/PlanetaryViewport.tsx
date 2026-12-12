import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CelestialBodyId, PlanetarySite } from '../data/analocsDatabase';
import { createMarsTextures, createMoonTextures, latLonToVector3 } from './proceduralTextures';

export type PinDisplayStyle = 'diamond' | 'beacon' | 'reticle' | 'pillar';
export type PinLabelMode = 'none' | 'name' | 'coords';
export type PinSizePreset = 'sm' | 'md' | 'lg';

interface PlanetaryViewportProps {
  body: CelestialBodyId;
  mode: 'button' | 'explorer' | 'mini';
  sites?: PlanetarySite[];
  selectedSiteId?: string | null;
  hoveredSiteId?: string | null;
  onSelectSite?: (siteId: string) => void;
  onHoverSite?: (siteId: string | null) => void;
  pinStyle?: PinDisplayStyle;
  pinLabelMode?: PinLabelMode;
  pinSize?: PinSizePreset;
  className?: string;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _camUnit = new THREE.Vector3();
const _refUp = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _upVec = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _quat = new THREE.Quaternion();

const BASE_URL = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

function textureAssetUrl(filename: string): string {
  return `${BASE_URL}textures/${filename}`;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createPinLabelTexture(text: string, isSelected: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = '600 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.font = font;
  const textWidth = ctx.measureText(text).width;
  const padX = 16;
  const w = Math.min(512, Math.max(120, Math.ceil(textWidth + padX * 2)));
  const h = 44;
  canvas.width = w;
  canvas.height = h;

  ctx.fillStyle = isSelected ? 'rgba(18, 24, 38, 0.94)' : 'rgba(11, 17, 32, 0.90)';
  ctx.beginPath();
  ctx.roundRect(1, 1, w - 2, h - 2, 8);
  ctx.fill();

  ctx.strokeStyle = isSelected ? '#1a73e8' : 'rgba(138, 180, 248, 0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = font;
  ctx.fillStyle = isSelected ? '#d2e3fc' : '#e8f0fe';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, h / 2 + 1, w - padX);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export const PlanetaryViewport: React.FC<PlanetaryViewportProps> = ({
  body,
  mode,
  sites = [],
  selectedSiteId = null,
  hoveredSiteId = null,
  onSelectSite,
  onHoverSite,
  pinStyle = 'diamond',
  pinLabelMode = 'none',
  pinSize = 'md',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const propsRef = useRef({
    sites,
    selectedSiteId,
    hoveredSiteId,
    onSelectSite,
    onHoverSite,
    pinStyle,
    pinLabelMode,
    pinSize,
    mode,
  });
  propsRef.current = {
    sites,
    selectedSiteId,
    hoveredSiteId,
    onSelectSite,
    onHoverSite,
    pinStyle,
    pinLabelMode,
    pinSize,
    mode,
  };

  const focusRequestRef = useRef<{ lat: number; lon: number; active: boolean }>({
    lat: 0,
    lon: 0,
    active: false,
  });

  useEffect(() => {
    if (!selectedSiteId || sites.length === 0) return;
    const target = sites.find((s) => s.id === selectedSiteId);
    if (target) {
      focusRequestRef.current = { lat: target.lat, lon: target.lon, active: true };
    }
  }, [selectedSiteId, sites]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const currentW = Math.max(container.clientWidth, 240);
    const currentH = Math.max(container.clientHeight, 220);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(currentW, currentH);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    const onContextRestored = () => setWebglFailed(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#02040a');

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const fov = mode === 'button' ? 34 : 38;
    const camera = new THREE.PerspectiveCamera(fov, currentW / currentH, 0.1, 80);
    const defaultDist = mode === 'button' ? 3.5 : mode === 'mini' ? 3.5 : 4.25;
    camera.position.set(0.4, 0.45, defaultDist);

    // Solar + Terminator Shadow Lighting Rig (stronger nightside contrast on Moon)
    const hemiLight = new THREE.HemisphereLight(
      '#dbeafe',
      '#060911',
      body === 'moon' ? 0.16 : 0.42,
    );
    scene.add(hemiLight);

    const sunKeyLight = new THREE.DirectionalLight('#fff6e5', body === 'moon' ? 2.8 : 2.5);
    sunKeyLight.position.set(5.8, 2.0, 3.2);
    sunKeyLight.castShadow = !isSoftwareGl;
    scene.add(sunKeyLight);

    const fillLight = new THREE.DirectionalLight('#94a3b8', body === 'moon' ? 0.12 : 0.32);
    fillLight.position.set(-4.5, -1.8, 2.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(
      body === 'moon' ? '#7dd3fc' : '#fdba74',
      body === 'moon' ? 0.28 : 0.55,
    );
    rimLight.position.set(-4.2, 2.2, -4.5);
    scene.add(rimLight);

    let disposed = false;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const texLoader = new THREE.TextureLoader();

    // Official NASA SVS 4851 Sparse 4K Equirectangular Star Sphere (Hipparcos + Tycho-2)
    const skyGeo = new THREE.SphereGeometry(32, 64, 32);
    const skyMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.visible = false;
    scene.add(skyDome);

    let loadedStarTex: THREE.Texture | null = null;
    texLoader.load(
      textureAssetUrl('nasa_starfield.jpg'),
      (starTex) => {
        if (disposed) {
          starTex.dispose();
          return;
        }
        starTex.colorSpace = THREE.SRGBColorSpace;
        starTex.anisotropy = maxAniso;
        starTex.minFilter = THREE.LinearMipmapLinearFilter;
        starTex.magFilter = THREE.LinearFilter;
        starTex.generateMipmaps = true;
        loadedStarTex = starTex;
        skyMat.map = starTex;
        skyMat.needsUpdate = true;
        skyDome.visible = true;
      },
      undefined,
      (err) => console.warn('Failed to load starfield texture:', err),
    );

    const planetGroup = new THREE.Group();
    scene.add(planetGroup);

    // High-Tessellation Sphere with 4K Color + 3K Tangent-Space Normal Map + Lossless DEM Relief
    const fallbackTextures =
      body === 'moon' ? createMoonTextures(maxAniso) : createMarsTextures(maxAniso);

    const segW = isSoftwareGl ? 128 : 256;
    const segH = isSoftwareGl ? 64 : 128;
    const sphereGeo = new THREE.SphereGeometry(1, segW, segH);

    const planetMat = new THREE.MeshStandardMaterial({
      map: fallbackTextures.albedoMap,
      bumpMap: fallbackTextures.bumpMap,
      bumpScale: 0.035,
      roughnessMap: fallbackTextures.roughnessMap,
      roughness: body === 'moon' ? 0.86 : 0.78,
      metalness: 0.04,
      envMapIntensity: body === 'moon' ? 0.06 : 0.22,
    });
    const planetMesh = new THREE.Mesh(sphereGeo, planetMat);
    planetGroup.add(planetMesh);

    const colorUrl = textureAssetUrl(
      body === 'moon' ? 'moon_lroc_color.jpg' : 'mars_viking_color.jpg',
    );
    const normalUrl = textureAssetUrl(
      body === 'moon' ? 'moon_lola_normal.jpg' : 'mars_mola_normal.jpg',
    );
    const demUrl = textureAssetUrl(
      body === 'moon' ? 'moon_lola_dem.png' : 'mars_mola_dem.png',
    );

    let loadedColorTex: THREE.Texture | null = null;
    let loadedNormalTex: THREE.Texture | null = null;
    let loadedDemTex: THREE.Texture | null = null;

    texLoader.load(colorUrl, (colorTex) => {
      if (disposed) {
        colorTex.dispose();
        return;
      }
      colorTex.colorSpace = THREE.SRGBColorSpace;
      colorTex.anisotropy = maxAniso;
      colorTex.minFilter = THREE.LinearMipmapLinearFilter;
      colorTex.magFilter = THREE.LinearFilter;
      colorTex.generateMipmaps = true;
      colorTex.wrapS = THREE.RepeatWrapping;
      colorTex.wrapT = THREE.ClampToEdgeWrapping;
      loadedColorTex = colorTex;
      planetMat.map = colorTex;
      planetMat.roughnessMap = null;
      planetMat.roughness = body === 'moon' ? 0.84 : 0.78;
      planetMat.color.set(body === 'moon' ? '#e6e8eb' : '#f0d4c6');
      planetMat.needsUpdate = true;
    });

    texLoader.load(normalUrl, (normalTex) => {
      if (disposed) {
        normalTex.dispose();
        return;
      }
      normalTex.colorSpace = THREE.NoColorSpace;
      normalTex.anisotropy = maxAniso;
      normalTex.minFilter = THREE.LinearMipmapLinearFilter;
      normalTex.magFilter = THREE.LinearFilter;
      normalTex.generateMipmaps = true;
      normalTex.wrapS = THREE.RepeatWrapping;
      normalTex.wrapT = THREE.ClampToEdgeWrapping;
      loadedNormalTex = normalTex;
      planetMat.bumpMap = null;
      planetMat.normalMap = normalTex;
      planetMat.normalScale.set(
        body === 'moon' ? 1.45 : 1.55,
        body === 'moon' ? 1.45 : 1.55,
      );
      planetMat.needsUpdate = true;
    });

    texLoader.load(demUrl, (demTex) => {
      if (disposed) {
        demTex.dispose();
        return;
      }
      demTex.colorSpace = THREE.NoColorSpace;
      demTex.anisotropy = maxAniso;
      demTex.wrapS = THREE.RepeatWrapping;
      demTex.wrapT = THREE.ClampToEdgeWrapping;
      loadedDemTex = demTex;
      planetMat.displacementMap = demTex;
      planetMat.displacementScale = body === 'moon' ? 0.026 : 0.034;
      planetMat.displacementBias = body === 'moon' ? -0.013 : -0.017;
      planetMat.needsUpdate = true;
    });

    // Surface Location Pins Group & Shared Geometries across Display Styles
    const pinsGroup = new THREE.Group();
    planetGroup.add(pinsGroup);

    const pinEntries: {
      siteId: string;
      group: THREE.Group;
      head: THREE.Mesh;
      ring: THREE.Mesh;
      outerRing?: THREE.Mesh;
      hitProxy: THREE.Mesh;
      headMat: THREE.MeshStandardMaterial;
      ringMat: THREE.MeshBasicMaterial;
      sprite?: THREE.Sprite;
      spriteMat?: THREE.SpriteMaterial;
      spriteTex?: THREE.CanvasTexture;
      disposableMats: THREE.Material[];
      spinHead: boolean;
    }[] = [];

    const hitProxies: THREE.Object3D[] = [];
    const pinRingGeo = new THREE.RingGeometry(0.032, 0.05, 24);
    const outerRingGeo = new THREE.RingGeometry(0.056, 0.064, 24);
    const reticleRingGeo = new THREE.RingGeometry(0.036, 0.052, 4);
    const diamondHeadGeo = new THREE.OctahedronGeometry(0.044, 0);
    const beaconHeadGeo = new THREE.SphereGeometry(0.036, 16, 12);
    const reticleCenterGeo = new THREE.ConeGeometry(0.024, 0.044, 4);
    const pillarGeo = new THREE.CylinderGeometry(0.011, 0.019, 0.145, 6);
    const hitGeo = new THREE.SphereGeometry(0.095, 12, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    const clearPinEntries = () => {
      for (const entry of pinEntries) {
        for (const m of entry.disposableMats) {
          m.dispose();
        }
        entry.spriteTex?.dispose();
        entry.spriteMat?.dispose();
      }
      while (pinsGroup.children.length > 0) {
        pinsGroup.remove(pinsGroup.children[0]);
      }
      pinEntries.length = 0;
      hitProxies.length = 0;
    };

    const buildPins = (
      siteList: PlanetarySite[],
      style: PinDisplayStyle,
      labelMode: PinLabelMode,
      selectedId: string | null,
    ) => {
      clearPinEntries();

      for (const site of siteList) {
        const pos = latLonToVector3(site.lat, site.lon, 1.015);
        const normal = pos.clone().normalize();

        const g = new THREE.Group();
        g.position.copy(pos);
        _quat.setFromUnitVectors(_vec3A.set(0, 1, 0), normal);
        g.quaternion.copy(_quat);

        const disposableMats: THREE.Material[] = [];

        const rMat = new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.88,
        });
        disposableMats.push(rMat);

        const ring = new THREE.Mesh(
          style === 'reticle' ? reticleRingGeo : pinRingGeo,
          rMat,
        );
        ring.rotation.x = -Math.PI / 2;
        if (style === 'reticle') {
          ring.rotation.z = Math.PI / 4;
        }
        ring.position.y = 0.005;
        g.add(ring);

        let outerRing: THREE.Mesh | undefined;
        if (style === 'beacon' || style === 'reticle') {
          const orMat = new THREE.MeshBasicMaterial({
            color: '#38bdf8',
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.42,
          });
          disposableMats.push(orMat);
          outerRing = new THREE.Mesh(outerRingGeo, orMat);
          outerRing.rotation.x = -Math.PI / 2;
          outerRing.position.y = 0.004;
          g.add(outerRing);
        }

        const hMat = new THREE.MeshStandardMaterial({
          color: '#06b6d4',
          emissive: '#0891b2',
          emissiveIntensity: 0.5,
          metalness: style === 'pillar' ? 0.15 : 0.35,
          roughness: style === 'pillar' ? 0.25 : 0.2,
          transparent: style === 'pillar',
          opacity: style === 'pillar' ? 0.88 : 1.0,
        });
        disposableMats.push(hMat);

        let head: THREE.Mesh;
        let spinHead = false;

        if (style === 'diamond' || style === 'beacon') {
          head = new THREE.Mesh(style === 'diamond' ? diamondHeadGeo : beaconHeadGeo, hMat);
          head.position.y = style === 'diamond' ? 0.062 : 0.052;
          if (style === 'diamond') {
            head.scale.y = 1.28;
          }
          spinHead = style === 'diamond';
          g.add(head);
        } else if (style === 'reticle') {
          head = new THREE.Mesh(reticleCenterGeo, hMat);
          head.rotation.x = Math.PI;
          head.position.y = 0.028;
          g.add(head);
        } else {
          // 'pillar'
          head = new THREE.Mesh(pillarGeo, hMat);
          head.position.y = 0.075;
          g.add(head);
        }

        const hitProxy = new THREE.Mesh(hitGeo, hitMat);
        hitProxy.position.y = style === 'reticle' ? 0.035 : 0.062;
        hitProxy.layers.set(1);
        hitProxy.userData.siteId = site.id;
        g.add(hitProxy);

        let sprite: THREE.Sprite | undefined;
        let spriteMat: THREE.SpriteMaterial | undefined;
        let spriteTex: THREE.CanvasTexture | undefined;

        if (labelMode !== 'none' && propsRef.current.mode === 'explorer') {
          const labelStr = labelMode === 'name' ? site.name : site.coordinatesLabel;
          spriteTex = createPinLabelTexture(labelStr, site.id === selectedId);
          spriteMat = new THREE.SpriteMaterial({
            map: spriteTex,
            transparent: true,
            depthTest: true,
            depthWrite: false,
          });
          sprite = new THREE.Sprite(spriteMat);
          const aspect = spriteTex.image.width / spriteTex.image.height;
          const spriteH = 0.068;
          sprite.scale.set(spriteH * aspect, spriteH, 1);
          sprite.position.y =
            style === 'reticle' ? 0.095 : style === 'pillar' ? 0.175 : 0.145;
          g.add(sprite);
        }

        pinsGroup.add(g);
        hitProxies.push(hitProxy);
        pinEntries.push({
          siteId: site.id,
          group: g,
          head,
          ring,
          outerRing,
          hitProxy,
          headMat: hMat,
          ringMat: rMat,
          sprite,
          spriteMat,
          spriteTex,
          disposableMats,
          spinHead,
        });
      }
    };

    const getPinsSignature = () => {
      const p = propsRef.current;
      const sitesSig = p.sites.map((s) => s.id).join('|');
      const labelSel = p.pinLabelMode !== 'none' ? p.selectedSiteId ?? '' : '';
      return `${p.pinStyle}|${p.pinLabelMode}|${labelSel}|${sitesSig}`;
    };

    let knownPinsSignature = getPinsSignature();
    buildPins(
      propsRef.current.sites,
      propsRef.current.pinStyle,
      propsRef.current.pinLabelMode,
      propsRef.current.selectedSiteId,
    );

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = mode === 'explorer';
    controls.enableRotate = mode !== 'button';
    controls.minDistance = 2.0;
    controls.maxDistance = 7.0;
    controls.enableDamping = !isSoftwareGl && mode !== 'button';
    controls.dampingFactor = 0.06;

    const cancelFocusOnUserDrag = () => {
      focusRequestRef.current.active = false;
    };
    controls.addEventListener('start', cancelFocusOnUserDrag);

    // Raycasting for 3D surface pins
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let isHoveredButton = false;
    let lastHoverCheck = 0;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (propsRef.current.mode === 'button') return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.siteId as string | undefined;
        if (hitId && propsRef.current.onSelectSite) {
          propsRef.current.onSelectSite(hitId);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (propsRef.current.mode === 'button') return;
      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      const hitId = hits.length > 0 ? (hits[0].object.userData.siteId as string) : null;
      renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
      if (propsRef.current.onHoverSite && hitId !== propsRef.current.hoveredSiteId) {
        propsRef.current.onHoverSite(hitId);
      }
    };

    const onMouseEnter = () => {
      isHoveredButton = true;
    };
    const onMouseLeave = () => {
      isHoveredButton = false;
      if (propsRef.current.onHoverSite) propsRef.current.onHoverSite(null);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('mouseenter', onMouseEnter);
    renderer.domElement.addEventListener('mouseleave', onMouseLeave);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 120);
        const h = Math.max(entry.contentRect.height, 120);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let lastTime = performance.now();
    let currentScale = mode === 'button' ? 1 : 0.94;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const sig = getPinsSignature();
      if (sig !== knownPinsSignature) {
        knownPinsSignature = sig;
        buildPins(
          propsRef.current.sites,
          propsRef.current.pinStyle,
          propsRef.current.pinLabelMode,
          propsRef.current.selectedSiteId,
        );
      }

      const targetScale =
        propsRef.current.mode === 'button' && isHoveredButton ? 1.055 : 1.0;
      currentScale = THREE.MathUtils.damp(currentScale, targetScale, 6, dt);
      planetGroup.scale.setScalar(currentScale);

      if (propsRef.current.mode === 'button') {
        planetGroup.rotation.y += dt * (isHoveredButton ? 0.34 : 0.14);
      } else if (!propsRef.current.selectedSiteId) {
        planetGroup.rotation.y += dt * 0.035;
      }

      if (focusRequestRef.current.active && propsRef.current.mode !== 'button') {
        const pinPos = latLonToVector3(
          focusRequestRef.current.lat,
          focusRequestRef.current.lon,
          1,
        ).normalize();
        pinPos.applyQuaternion(planetGroup.quaternion);

        // Offset camera slightly down-left so the selected location sits toward the upper-right
        if (Math.abs(pinPos.y) > 0.92) {
          _refUp.set(0, 0, 1);
        } else {
          _refUp.set(0, 1, 0);
        }
        _rightVec.crossVectors(_refUp, pinPos).normalize();
        _upVec.crossVectors(pinPos, _rightVec).normalize();
        _camDir
          .copy(pinPos)
          .addScaledVector(_rightVec, -0.28)
          .addScaledVector(_upVec, -0.24)
          .normalize();

        const currentDist = camera.position.length();
        const baseFocusDist = propsRef.current.mode === 'explorer' ? 4.25 : 3.5;
        const desiredDist = Math.max(currentDist, baseFocusDist);
        const nextDist = THREE.MathUtils.damp(currentDist, desiredDist, 4.5, dt);

        _vec3B.copy(_camDir).multiplyScalar(nextDist);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _vec3B.x, 4.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _vec3B.y, 4.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _vec3B.z, 4.5, dt);
        camera.lookAt(0, 0, 0);

        if (camera.position.distanceTo(_vec3B) < 0.02) {
          focusRequestRef.current.active = false;
        }
      }

      const selId = propsRef.current.selectedSiteId;
      const hovId = propsRef.current.hoveredSiteId;
      const sizeMultiplier =
        propsRef.current.pinSize === 'sm' ? 0.78 : propsRef.current.pinSize === 'lg' ? 1.28 : 1.0;

      _camUnit.copy(camera.position).normalize();

      for (let i = 0; i < pinEntries.length; i++) {
        const entry = pinEntries[i];
        const isSel = entry.siteId === selId;
        const isHov = entry.siteId === hovId;
        const targetPinScale = (isSel ? 1.48 : isHov ? 1.26 : 1.0) * sizeMultiplier;
        const curS = entry.group.scale.x;
        const nxtS = THREE.MathUtils.damp(curS, targetPinScale, 9, dt);
        entry.group.scale.setScalar(nxtS);

        if (entry.spinHead) {
          entry.head.rotation.y += dt * (isSel ? 1.2 : 0.55);
        }

        if (isSel) {
          entry.headMat.color.set('#1a73e8');
          entry.headMat.emissive.set('#1a73e8');
          entry.headMat.emissiveIntensity = 0.85;
          entry.ringMat.color.set('#1a73e8');
          if (entry.outerRing) {
            (entry.outerRing.material as THREE.MeshBasicMaterial).color.set('#1a73e8');
          }
        } else if (isHov) {
          entry.headMat.color.set('#d2e3fc');
          entry.headMat.emissive.set('#4285f4');
          entry.headMat.emissiveIntensity = 0.7;
          entry.ringMat.color.set('#d2e3fc');
          if (entry.outerRing) {
            (entry.outerRing.material as THREE.MeshBasicMaterial).color.set('#d2e3fc');
          }
        } else {
          entry.headMat.color.set('#8ab4f8');
          entry.headMat.emissive.set('#1a73e8');
          entry.headMat.emissiveIntensity = 0.42;
          entry.ringMat.color.set('#669df6');
          if (entry.outerRing) {
            (entry.outerRing.material as THREE.MeshBasicMaterial).color.set('#669df6');
          }
        }

        if (entry.sprite && entry.spriteMat) {
          entry.group.getWorldPosition(_worldPos).normalize();
          const facing = _worldPos.dot(_camUnit);
          entry.sprite.visible = facing > 0.14;
          entry.spriteMat.opacity = isSel ? 1.0 : THREE.MathUtils.clamp((facing - 0.14) * 3.0, 0, 0.92);
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelFocusOnUserDrag);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('mouseenter', onMouseEnter);
      renderer.domElement.removeEventListener('mouseleave', onMouseLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      clearPinEntries();
      fallbackTextures.albedoMap.dispose();
      fallbackTextures.bumpMap.dispose();
      fallbackTextures.roughnessMap.dispose();
      loadedColorTex?.dispose();
      loadedNormalTex?.dispose();
      loadedDemTex?.dispose();
      loadedStarTex?.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      sphereGeo.dispose();
      planetMat.dispose();
      pinRingGeo.dispose();
      outerRingGeo.dispose();
      reticleRingGeo.dispose();
      diamondHeadGeo.dispose();
      beaconHeadGeo.dispose();
      reticleCenterGeo.dispose();
      pillarGeo.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      scene.environment?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [body, mode]);

  if (webglFailed) {
    return (
      <div
        className={`relative flex items-center justify-center bg-[#02040a] text-slate-300 ${className}`}
      >
        <div className="flex flex-col items-center gap-3 p-6 text-center">
          <div
            className={`h-28 w-28 rounded-full border ${
              body === 'moon'
                ? 'border-violet-400/50 bg-gradient-to-br from-slate-300 via-slate-500 to-slate-800'
                : 'border-[#B06000]/50 bg-gradient-to-br from-[#D97732] via-[#9A3412] to-stone-900'
            }`}
          />
          <p className="font-mono text-xs text-slate-400">
            3D WebGL preview paused · {body === 'moon' ? 'Luna (30d)' : 'Mars (687d)'}
          </p>
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className={`relative w-full h-full overflow-hidden ${className}`} />;
};
