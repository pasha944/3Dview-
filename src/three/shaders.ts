import * as THREE from 'three';

/**
 * Dynamic atmospheric sky dome that gently shifts from sunrise through bright morning
 * into warm golden hour as the visitor scrolls through the resort.
 */
export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.28, -0.78).normalize() },
      uZenithColor: { value: new THREE.Color('#274f5c') },
      uHorizonColor: { value: new THREE.Color('#d8b992') },
      uBottomColor: { value: new THREE.Color('#123c36') },
      uSunColor: { value: new THREE.Color('#ffdfa4') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldDir;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunColor;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = dir.y;

        // Sky gradient with warm coastal band near horizon
        float hBand = pow(1.0 - clamp(elev, 0.0, 1.0), 3.1);
        vec3 sky = mix(uZenithColor, uHorizonColor, hBand);

        // Below horizon smoothly fades to deep resort teal
        float below = smoothstep(-0.02, -0.22, elev);
        sky = mix(sky, uBottomColor, below);

        // Atmospheric Mie glow & crisp solar disc
        float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunCos, 9.0) * 0.42;
        float core = smoothstep(0.9965, 0.9994, sunCos) * 1.45;
        sky += uSunColor * (halo + core) * (1.0 - below);

        // High soft wisps catching golden light
        if (elev > 0.04) {
          vec2 cloudUv = dir.xz / (elev + 0.18) * 1.25 + vec2(uTime * 0.008, -uTime * 0.003);
          float c1 = noise(cloudUv);
          float c2 = noise(cloudUv * 2.4 + vec2(3.1, 1.7));
          float wisps = smoothstep(0.56, 0.88, c1 * 0.65 + c2 * 0.35);
          float fade = smoothstep(0.04, 0.25, elev) * smoothstep(0.85, 0.25, elev);
          sky = mix(sky, mix(uHorizonColor, uSunColor, 0.35 + sunCos * 0.45), wisps * fade * 0.22);
        }

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Custom GLSL water shader for the signature infinity pool and reflecting basins.
 * Features:
 * - Multi-directional gentle wave normals
 * - Physically motivated Fresnel reflections of sky, sun, and surrounding timber/teal architecture
 * - Animated Voronoi-like caustic light patterns over deep teal mosaic water
 * - Crisp sun specular path and subtle edge shimmer
 */
export function createWaterShaderMaterial(
  isInfinityPool: boolean,
  isMobile: boolean,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.28, -0.78).normalize() },
      uSunColor: { value: new THREE.Color('#ffe1aa') },
      uSkyColor: { value: new THREE.Color('#4d7d82') },
      uHorizonColor: { value: new THREE.Color('#e0c29b') },
      uShallowColor: { value: new THREE.Color('#1f6660') },
      uDeepColor: { value: new THREE.Color('#0c2f2b') },
      uIsPool: { value: isInfinityPool ? 1.0 : 0.0 },
      uWaveScale: { value: isInfinityPool ? 1.0 : 0.55 },
      uOpacity: { value: isInfinityPool ? 0.84 : 0.9 },
      uFogColor: { value: new THREE.Color('#c8baa3') },
      uFogDensity: { value: 0.0044 },
      uComplexity: { value: isMobile ? 0.5 : 1.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveScale;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vFogDepth;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float w1 = sin(pos.x * 0.65 + uTime * 1.15) * 0.016;
        float w2 = cos(pos.y * 0.9 - uTime * 0.85) * 0.012;
        float w3 = sin((pos.x + pos.y) * 1.35 + uTime * 1.55) * 0.007;
        pos.z += (w1 + w2 + w3) * uWaveScale;

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform float uIsPool;
      uniform float uOpacity;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uComplexity;

      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vFogDepth;

      // Smooth procedural wave height for normal estimation
      float waveHeight(vec2 p, float t) {
        float h = 0.0;
        h += sin(p.x * 1.45 + t * 1.2) * 0.35;
        h += cos(p.y * 1.75 - t * 0.95) * 0.28;
        h += sin((p.x * 1.1 - p.y * 1.4) + t * 1.65) * 0.2;
        h += cos((p.x * 2.9 + p.y * 2.3) - t * 2.15) * 0.1;
        if (uComplexity > 0.75) {
          h += sin((p.x * 4.8 - p.y * 4.1) + t * 2.9) * 0.055;
        }
        return h;
      }

      // Dual-layer interference caustic pattern
      float caustics(vec2 p, float t) {
        vec2 p1 = p * 0.95 + vec2(t * 0.16, -t * 0.11);
        vec2 p2 = p * 1.35 + vec2(-t * 0.14, t * 0.18);
        float c1 = abs(sin(p1.x * 2.4 + sin(p1.y * 2.0 + t * 0.8)) * cos(p1.y * 2.2 - cos(p1.x * 1.7 - t * 0.6)));
        float c2 = abs(sin(p2.x * 2.8 - cos(p2.y * 2.5 - t * 0.7)) * cos(p2.y * 2.1 + sin(p2.x * 2.4 + t * 0.9)));
        float ridge = pow(1.0 - clamp(c1 * 0.55 + c2 * 0.45, 0.0, 1.0), 4.0);
        return ridge;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float eps = 0.08;
        float hL = waveHeight(wp - vec2(eps, 0.0), uTime);
        float hR = waveHeight(wp + vec2(eps, 0.0), uTime);
        float hD = waveHeight(wp - vec2(0.0, eps), uTime);
        float hU = waveHeight(wp + vec2(0.0, eps), uTime);

        float rippleStrength = mix(0.045, 0.09, uIsPool);
        vec3 N = normalize(vec3((hL - hR) * rippleStrength / eps, 1.0, (hD - hU) * rippleStrength / eps));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Fresnel reflectance (water F0 ~ 0.02)
        float cosTheta = max(dot(N, V), 0.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - cosTheta, 4.2);

        // Reflected sky & warm golden bounce
        vec3 R = reflect(-V, N);
        float refElev = clamp(R.y, 0.0, 1.0);
        vec3 reflColor = mix(uHorizonColor * 0.92, uSkyColor * 1.05, pow(refElev, 0.55));

        // Subtle architectural shadow/warm reflection streak near pool back edge
        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float edgeShallow = 1.0 - smoothstep(0.0, 0.14, edgeDist);
        vec3 bodyColor = mix(uDeepColor, uShallowColor, edgeShallow * 0.72 + (1.0 - refElev) * 0.28);

        // Subtle mosaic grid shimmer beneath water surface
        vec2 mosaic = fract(wp * 1.8);
        float grout = smoothstep(0.0, 0.06, mosaic.x) * smoothstep(0.0, 0.06, mosaic.y);
        bodyColor *= mix(0.84, 1.04, grout);

        // Combine rich deep-teal water body + restrained sky reflection
        float caust = caustics(wp * 0.78, uTime) * mix(0.10, 0.28, uIsPool);
        bodyColor += vec3(0.32, 0.68, 0.60) * caust * (0.4 + 0.6 * edgeShallow);

        vec3 color = mix(bodyColor, reflColor, clamp(fresnel * 0.92, 0.14, 0.78));

        // Subtle edge shimmer foam near infinity lip (vUv.y close to 0 or 1)
        float lipShimmer = uIsPool * (1.0 - smoothstep(0.0, 0.032, vUv.y));
        color = mix(color, uHorizonColor * 1.08, lipShimmer * 0.35);

        // Crisp golden sun specular highlight
        vec3 H = normalize(L + V);
        float specTight = pow(max(dot(N, H), 0.0), 190.0) * 1.4;
        float specBroad = pow(max(dot(N, H), 0.0), 22.0) * 0.18;
        color += uSunColor * (specTight + specBroad);

        // Exponential fog match
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

        float alpha = mix(uOpacity, 0.96, fresnel * 0.65);
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/** Expansive calm coastal ocean horizon beyond the infinity pool */
export function createOceanShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.28, -0.78).normalize() },
      uSunColor: { value: new THREE.Color('#ffdfa4') },
      uOceanDeep: { value: new THREE.Color('#13413d') },
      uHorizonColor: { value: new THREE.Color('#d8be9a') },
      uFogColor: { value: new THREE.Color('#c8baa3') },
      uFogDensity: { value: 0.0044 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying float vFogDepth;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uOceanDeep;
      uniform vec3 uHorizonColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      void main() {
        vec2 wp = vWorldPos.xz;
        float w1 = sin(wp.x * 0.16 + wp.y * 0.22 + uTime * 0.8);
        float w2 = cos(wp.x * 0.34 - wp.y * 0.18 - uTime * 1.1);
        float w3 = sin(wp.y * 0.65 + uTime * 1.5);
        vec3 N = normalize(vec3((w1 + w2 * 0.6) * 0.035, 1.0, (w2 + w3 * 0.5) * 0.04));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        vec3 color = mix(uOceanDeep, uHorizonColor * 0.88, clamp(fresnel * 1.05, 0.08, 0.86));

        vec3 H = normalize(L + V);
        float sparkle = pow(max(dot(N, H), 0.0), 75.0) * 0.95;
        color += uSunColor * sparkle;

        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/** Delicate golden sunlight dust/pollen motes floating in the morning breeze */
export function createAtmosphereParticles(isMobile: boolean): {
  points: THREE.Points;
  update: (elapsed: number) => void;
  dispose: () => void;
} {
  const count = isMobile ? 70 : 190;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    positions[i * 3 + 0] = (Math.random() - 0.5) * 68;
    positions[i * 3 + 1] = 0.8 + Math.random() * 10.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 72;

    seeds[i * 3 + 0] = Math.random() * Math.PI * 2;
    seeds[i * 3 + 1] = 0.5 + Math.random() * 1.1;
    seeds[i * 3 + 2] = 0.6 + Math.random() * 1.4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: isMobile ? 16.0 : 22.0 },
      uColor: { value: new THREE.Color('#f7dca0') },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uSize;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.25 * aSeed.y + aSeed.x) * 1.3;
        p.y += cos(uTime * 0.2 * aSeed.y + aSeed.x * 1.7) * 0.45;
        p.z += sin(uTime * 0.18 * aSeed.y + aSeed.x * 0.9) * 1.1;

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(uSize * aSeed.z / max(-mvPos.z, 1.0), 1.5, 9.0);
        vAlpha = 0.18 + 0.24 * (0.5 + 0.5 * sin(uTime * 0.9 * aSeed.y + aSeed.x * 3.0));
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        float soft = smoothstep(1.0, 0.1, d);
        gl_FragColor = vec4(uColor, soft * vAlpha);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  return {
    points,
    update: (elapsed: number) => {
      mat.uniforms.uTime.value = elapsed;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Soft sculpted fire-bowl flame shader for the golden-hour sunset terrace */
export function createFlameMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = pow(uv.y, 1.4);
        p.x += sin(uTime * 4.2 + uv.y * 5.0) * 0.06 * sway;
        p.z += cos(uTime * 3.5 + uv.y * 4.0) * 0.05 * sway;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        float taper = mix(0.85, 0.06, vUv.y);
        float flicker = 0.85 + 0.15 * sin(uTime * 7.5 + vUv.y * 8.0);
        float mask = smoothstep(taper, 0.0, x) * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
        vec3 col = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.86, 0.45), (1.0 - vUv.y * 0.65) * (1.0 - x * 0.5));
        gl_FragColor = vec4(col * 1.15, mask * flicker * 0.88);
      }
    `,
  });
}
