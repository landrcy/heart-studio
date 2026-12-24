import * as THREE from 'three';

export interface HeartMaterials {
  myocardium: THREE.MeshStandardMaterial;
  myocardiumAtria: THREE.MeshStandardMaterial;
  endocardium: THREE.MeshStandardMaterial;
  myoCutEdge: THREE.MeshStandardMaterial;
  adipose: THREE.MeshStandardMaterial;
  aortaWall: THREE.MeshStandardMaterial;
  pulmonaryWall: THREE.MeshStandardMaterial;
  venaCavaWall: THREE.MeshStandardMaterial;
  coronaryArtery: THREE.MeshStandardMaterial;
  coronaryVein: THREE.MeshStandardMaterial;
  valveCollagen: THREE.MeshStandardMaterial;
  chordaeTendon: THREE.MeshStandardMaterial;
  pericardium: THREE.MeshStandardMaterial;
  conductionSA: THREE.MeshStandardMaterial;
  conductionAV: THREE.MeshStandardMaterial;
  conductionPurkinje: THREE.MeshStandardMaterial;
  bloodOxy: THREE.MeshStandardMaterial;
  bloodDeoxy: THREE.MeshStandardMaterial;
  xray: THREE.ShaderMaterial;
  setFocusLayer: (layerId: number, meshesByLayer: Map<number, THREE.Mesh[]>) => void;
}

function loadTex(
  loader: THREE.TextureLoader,
  url: string,
  srgb: boolean,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  onLoad?: () => void
): THREE.Texture {
  const tex = loader.load(
    url,
    (loaded) => {
      loaded.needsUpdate = true;
      onLoad?.();
    },
    undefined,
    () => {
      const sep = url.includes('?') ? '&' : '?';
      loader.load(`${url}${sep}t=${Date.now()}`, (retried) => {
        tex.image = retried.image;
        tex.needsUpdate = true;
        onLoad?.();
      });
    }
  );
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

export function createHeartMaterials(
  renderer: THREE.WebGLRenderer,
  maxAnisoOverride?: number,
  onTextureLoad?: () => void
): HeartMaterials {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  const maxAniso = maxAnisoOverride ?? renderer.capabilities.getMaxAnisotropy();
  const ver = '?v=3';

  const myoDiff = loadTex(loader, `./assets/textures/myocardium_diff.jpg${ver}`, true, 2.2, 2.2, maxAniso, onTextureLoad);
  const myoNor = loadTex(loader, `./assets/textures/myocardium_nor.jpg${ver}`, false, 2.2, 2.2, maxAniso, onTextureLoad);
  const myoRough = loadTex(loader, `./assets/textures/myocardium_rough.jpg${ver}`, false, 2.2, 2.2, maxAniso, onTextureLoad);

  const endoDiff = loadTex(loader, `./assets/textures/endocardium_diff.jpg${ver}`, true, 2.4, 2.4, maxAniso, onTextureLoad);
  const endoNor = loadTex(loader, `./assets/textures/endocardium_nor.jpg${ver}`, false, 2.4, 2.4, maxAniso, onTextureLoad);
  const endoRough = loadTex(loader, `./assets/textures/endocardium_rough.jpg${ver}`, false, 2.4, 2.4, maxAniso, onTextureLoad);

  const fatDiff = loadTex(loader, `./assets/textures/adipose_diff.jpg${ver}`, true, 2.0, 2.0, maxAniso, onTextureLoad);
  const fatNor = loadTex(loader, `./assets/textures/adipose_nor.jpg${ver}`, false, 2.0, 2.0, maxAniso, onTextureLoad);
  const fatRough = loadTex(loader, `./assets/textures/adipose_rough.jpg${ver}`, false, 2.0, 2.0, maxAniso, onTextureLoad);

  const artDiff = loadTex(loader, `./assets/textures/artery_vessel_diff.jpg${ver}`, true, 2.0, 2.0, maxAniso, onTextureLoad);
  const artNor = loadTex(loader, `./assets/textures/artery_vessel_nor.jpg${ver}`, false, 2.0, 2.0, maxAniso, onTextureLoad);
  const artRough = loadTex(loader, `./assets/textures/artery_vessel_rough.jpg${ver}`, false, 2.0, 2.0, maxAniso, onTextureLoad);

  const veinDiff = loadTex(loader, `./assets/textures/vein_vessel_diff.jpg${ver}`, true, 2.0, 2.0, maxAniso, onTextureLoad);
  const veinNor = loadTex(loader, `./assets/textures/vein_vessel_nor.jpg${ver}`, false, 2.0, 2.0, maxAniso, onTextureLoad);
  const veinRough = loadTex(loader, `./assets/textures/vein_vessel_rough.jpg${ver}`, false, 2.0, 2.0, maxAniso, onTextureLoad);

  const valDiff = loadTex(loader, `./assets/textures/valve_collagen_diff.jpg${ver}`, true, 1.8, 1.8, maxAniso, onTextureLoad);
  const valNor = loadTex(loader, `./assets/textures/valve_collagen_nor.jpg${ver}`, false, 1.8, 1.8, maxAniso, onTextureLoad);
  const valRough = loadTex(loader, `./assets/textures/valve_collagen_rough.jpg${ver}`, false, 1.8, 1.8, maxAniso, onTextureLoad);

  const periDiff = loadTex(loader, `./assets/textures/pericardium_diff.jpg${ver}`, true, 2.0, 2.0, maxAniso, onTextureLoad);
  const periNor = loadTex(loader, `./assets/textures/pericardium_nor.jpg${ver}`, false, 2.0, 2.0, maxAniso, onTextureLoad);
  const periRough = loadTex(loader, `./assets/textures/pericardium_rough.jpg${ver}`, false, 2.0, 2.0, maxAniso, onTextureLoad);

  // Authentic dusky brownish-rose / oxblood striated wet cardiac myocardium (matches anatomical specimen photo — zero candy-red plastic shine!)
  const myocardium = new THREE.MeshStandardMaterial({
    map: myoDiff,
    normalMap: myoNor,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: myoRough,
    color: new THREE.Color(0xdcb4b6),
    metalness: 0.02,
    roughness: 0.42,
    envMapIntensity: 0.92,
    side: THREE.DoubleSide,
  });

  // Soft muted fleshy rose-brown lobulated atrial & auricle tissue matching specimen
  const myocardiumAtria = new THREE.MeshStandardMaterial({
    map: myoDiff,
    normalMap: myoNor,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: myoRough,
    color: new THREE.Color(0xd8b2b4),
    metalness: 0.02,
    roughness: 0.44,
    envMapIntensity: 0.88,
    side: THREE.DoubleSide,
  });

  // Deep oxblood trabeculated inner chamber wall (trabeculae carneae & papillary muscles)
  const endocardium = new THREE.MeshStandardMaterial({
    map: endoDiff,
    normalMap: endoNor,
    normalScale: new THREE.Vector2(1.65, 1.65),
    roughnessMap: endoRough,
    color: new THREE.Color(0xc88a90),
    metalness: 0.02,
    roughness: 0.44,
    envMapIntensity: 0.85,
    side: THREE.DoubleSide,
  });

  // Cross-sectioned muscular myocardial wall edge
  const myoCutEdge = new THREE.MeshStandardMaterial({
    map: myoDiff,
    normalMap: myoNor,
    normalScale: new THREE.Vector2(1.1, 1.1),
    color: new THREE.Color(0xb27076),
    metalness: 0.02,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });

  // Soft creamy-peach / warm butter-ochre lobulated subepicardial adipose cushions
  const adipose = new THREE.MeshStandardMaterial({
    map: fatDiff,
    normalMap: fatNor,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: fatRough,
    color: new THREE.Color(0xf6e2c6),
    metalness: 0.01,
    roughness: 0.44,
    envMapIntensity: 0.86,
  });

  // Smooth moist fleshy coral-terracotta elastic Aorta & Arch (derived from real arterial tissue macro — zero weave!)
  const aortaWall = new THREE.MeshStandardMaterial({
    map: artDiff,
    normalMap: artNor,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: artRough,
    color: new THREE.Color(0xe6b4aa),
    metalness: 0.02,
    roughness: 0.38,
    envMapIntensity: 0.96,
    side: THREE.DoubleSide,
  });

  // Organic muted dusty mauve-slate Pulmonary Trunk & Bifurcation matching real specimen (zero purple grid!)
  const pulmonaryWall = new THREE.MeshStandardMaterial({
    map: veinDiff,
    normalMap: veinNor,
    normalScale: new THREE.Vector2(0.40, 0.40),
    roughnessMap: veinRough,
    color: new THREE.Color(0xcab4be),
    metalness: 0.02,
    roughness: 0.40,
    envMapIntensity: 0.92,
    side: THREE.DoubleSide,
  });

  // Muted dusty slate-plum Superior & Inferior Vena Cavae matching real specimen
  const venaCavaWall = new THREE.MeshStandardMaterial({
    map: veinDiff,
    normalMap: veinNor,
    normalScale: new THREE.Vector2(0.40, 0.40),
    roughnessMap: veinRough,
    color: new THREE.Color(0xb2a8be),
    metalness: 0.02,
    roughness: 0.42,
    envMapIntensity: 0.90,
    side: THREE.DoubleSide,
  });

  // Deep organic biological arterial crimson coronary vessels (LAD, LCX, RCA)
  const coronaryArtery = new THREE.MeshStandardMaterial({
    map: artDiff,
    normalMap: artNor,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: new THREE.Color(0x9a2c32),
    metalness: 0.03,
    roughness: 0.32,
    envMapIntensity: 1.0,
  });

  // Realistic muted dusky blue-plum cardiac veins (Great Cardiac Vein, Coronary Sinus)
  const coronaryVein = new THREE.MeshStandardMaterial({
    map: veinDiff,
    normalMap: veinNor,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: new THREE.Color(0x645e7e),
    metalness: 0.03,
    roughness: 0.34,
    envMapIntensity: 0.98,
  });

  // Pearlescent ivory-rose fibrous cardiac valve leaflets & Ligamentum Arteriosum
  const valveCollagen = new THREE.MeshStandardMaterial({
    map: valDiff,
    normalMap: valNor,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: valRough,
    color: new THREE.Color(0xf6ece4),
    metalness: 0.02,
    roughness: 0.36,
    envMapIntensity: 0.95,
    side: THREE.DoubleSide,
  });

  const chordaeTendon = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xf0e0d6),
    metalness: 0.02,
    roughness: 0.38,
  });

  // Translucent gossamer fibrous pericardium cradling the heart
  const pericardium = new THREE.MeshStandardMaterial({
    map: periDiff,
    normalMap: periNor,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: periRough,
    color: new THREE.Color(0xf2dcd6),
    metalness: 0.01,
    roughness: 0.42,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const conductionSA = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xffe885),
    emissive: new THREE.Color(0xffbe2e),
    emissiveIntensity: 0.8,
    roughness: 0.22,
    metalness: 0.1,
  });

  const conductionAV = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xfff0a0),
    emissive: new THREE.Color(0xffaa1d),
    emissiveIntensity: 0.7,
    roughness: 0.22,
    metalness: 0.1,
  });

  const conductionPurkinje = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xffe99a),
    emissive: new THREE.Color(0xf59e0b),
    emissiveIntensity: 0.6,
    roughness: 0.24,
    metalness: 0.08,
  });

  const bloodOxy = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xe63946),
    emissive: new THREE.Color(0xc81d25),
    emissiveIntensity: 0.45,
    roughness: 0.20,
    metalness: 0.06,
  });

  const bloodDeoxy = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x5282c8),
    emissive: new THREE.Color(0x28508e),
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.06,
  });

  const xray = new THREE.ShaderMaterial({
    uniforms: {
      uColorBase: { value: new THREE.Color(0x0b2545) },
      uColorEdge: { value: new THREE.Color(0x7be0ff) },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColorBase;
      uniform vec3 uColorEdge;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
        vec3 V = normalize(vViewDir);
        float ndv = max(dot(N, V), 0.0);
        float rim = pow(max(1.0 - ndv, 0.0001), 2.1);
        float scan = smoothstep(0.95, 0.99, abs(sin(vWorldPos.y * 18.0))) * 0.14;
        vec3 col = mix(uColorBase, uColorEdge, clamp(0.14 + rim * 0.88 + scan, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(0.18 + rim * 0.72, 0.18, 0.90));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const dimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x4a343b),
    metalness: 0.04,
    roughness: 0.78,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  return {
    myocardium,
    myocardiumAtria,
    endocardium,
    myoCutEdge,
    adipose,
    aortaWall,
    pulmonaryWall,
    venaCavaWall,
    coronaryArtery,
    coronaryVein,
    valveCollagen,
    chordaeTendon,
    pericardium,
    conductionSA,
    conductionAV,
    conductionPurkinje,
    bloodOxy,
    bloodDeoxy,
    xray,
    setFocusLayer(layerId: number, meshesByLayer: Map<number, THREE.Mesh[]>) {
      meshesByLayer.forEach((meshes, id) => {
        for (const m of meshes) {
          if (!m.userData.baseMat) m.userData.baseMat = m.material;
          m.material = layerId < 0 || id === layerId ? m.userData.baseMat : dimMat;
        }
      });
    },
  };
}
