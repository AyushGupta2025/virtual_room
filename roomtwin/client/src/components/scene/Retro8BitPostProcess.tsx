import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface Retro8BitPostProcessProps {
  pixelSize?: number;
  colorLevels?: number;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform vec2 uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uColorLevels;

  varying vec2 vUv;

  vec3 linearToSRGB(vec3 c) {
    vec3 clamped = max(c, vec3(0.0));
    vec3 lo = clamped * 12.92;
    vec3 hi = 1.055 * pow(clamped, vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), clamped));
  }

  float readViewDepth(vec2 uv) {
    float z = texture2D(tDepth, uv).x;
    float ndc = z * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - ndc * (uFar - uNear));
  }

  float bayer4x4(ivec2 p) {
    int x = p.x & 3;
    int y = p.y & 3;
    int idx = y * 4 + x;
    if (idx == 0)  return  0.0 / 16.0;
    if (idx == 1)  return  8.0 / 16.0;
    if (idx == 2)  return  2.0 / 16.0;
    if (idx == 3)  return 10.0 / 16.0;
    if (idx == 4)  return 12.0 / 16.0;
    if (idx == 5)  return  4.0 / 16.0;
    if (idx == 6)  return 14.0 / 16.0;
    if (idx == 7)  return  6.0 / 16.0;
    if (idx == 8)  return  3.0 / 16.0;
    if (idx == 9)  return 11.0 / 16.0;
    if (idx == 10) return  1.0 / 16.0;
    if (idx == 11) return  9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return  7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  void main() {
    vec2 texelStep = 1.0 / uResolution;
    vec2 snappedUv = (floor(vUv * uResolution) + 0.5) * texelStep;

    vec4 baseSample = texture2D(tDiffuse, snappedUv);
    vec3 col = linearToSRGB(baseSample.rgb);

    // Crisp 1-pixel retro silhouette outline from low-res depth discontinuities
    float d0 = readViewDepth(snappedUv);
    float dL = readViewDepth(snappedUv + vec2(-texelStep.x, 0.0));
    float dR = readViewDepth(snappedUv + vec2( texelStep.x, 0.0));
    float dU = readViewDepth(snappedUv + vec2(0.0,  texelStep.y));
    float dD = readViewDepth(snappedUv + vec2(0.0, -texelStep.y));

    float maxJump = max(
      max(dL - d0, dR - d0),
      max(dU - d0, dD - d0)
    );
    float edge = step(0.055, maxJump / max(d0, 0.75));
    col = mix(col, col * 0.44, edge);

    // Subtle retro contrast boost + 4x4 Bayer ordered dithering + 8-bit palette quantization
    ivec2 pixCoord = ivec2(floor(vUv * uResolution));
    float dither = (bayer4x4(pixCoord) - 0.5) * (0.72 / uColorLevels);
    vec3 quantized = floor((col + dither) * uColorLevels + 0.5) / uColorLevels;

    gl_FragColor = vec4(clamp(quantized, 0.0, 1.0), 1.0);
  }
`;

export function Retro8BitPostProcess({
  pixelSize = 3,
  colorLevels = 10,
}: Retro8BitPostProcessProps) {
  const { gl, scene, camera, size } = useThree();

  const lowWidth = Math.max(160, Math.floor(size.width / pixelSize));
  const lowHeight = Math.max(90, Math.floor(size.height / pixelSize));

  const renderTarget = useMemo(() => {
    const supportsHalfFloat =
      gl.capabilities.isWebGL2 &&
      (gl.extensions.has('EXT_color_buffer_half_float') ||
        gl.extensions.has('EXT_color_buffer_float'));

    const depthTex = new THREE.DepthTexture(lowWidth, lowHeight);
    depthTex.minFilter = THREE.NearestFilter;
    depthTex.magFilter = THREE.NearestFilter;

    const target = new THREE.WebGLRenderTarget(lowWidth, lowHeight, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
      type: supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      depthBuffer: true,
      depthTexture: depthTex,
    });
    return target;
  }, [gl, lowWidth, lowHeight]);

  useEffect(() => {
    return () => {
      renderTarget.depthTexture?.dispose();
      renderTarget.dispose();
    };
  }, [renderTarget]);

  const { postScene, postCamera, material, quadGeo } = useMemo(() => {
    const pScene = new THREE.Scene();
    const pCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        uResolution: { value: new THREE.Vector2(lowWidth, lowHeight) },
        uNear: { value: 0.1 },
        uFar: { value: 150 },
        uColorLevels: { value: colorLevels },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const quad = new THREE.Mesh(quadGeo, mat);
    quad.frustumCulled = false;
    pScene.add(quad);
    return { postScene: pScene, postCamera: pCam, material: mat, quadGeo };
  }, []);

  useEffect(() => {
    return () => {
      quadGeo.dispose();
      material.dispose();
    };
  }, [quadGeo, material]);

  useFrame(() => {
    material.uniforms.tDiffuse.value = renderTarget.texture;
    material.uniforms.tDepth.value = renderTarget.depthTexture;
    material.uniforms.uResolution.value.set(lowWidth, lowHeight);
    material.uniforms.uColorLevels.value = colorLevels;

    if (camera instanceof THREE.PerspectiveCamera) {
      material.uniforms.uNear.value = camera.near;
      material.uniforms.uFar.value = camera.far;
    }

    gl.setRenderTarget(renderTarget);
    gl.clear();
    gl.render(scene, camera);

    gl.setRenderTarget(null);
    gl.render(postScene, postCamera);
  }, 1);

  return null;
}
