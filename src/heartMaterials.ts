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

  const myoDiff = loadTex(loader, './assets/textures/myocardium_diff.jpg', true, 2.4, 2.4, maxAniso, onTextureLoad);
  const myoNor = loadTex(loader, './assets/textures/myocardium_nor.jpg', false, 2.4, 2.4, maxAniso, onTextureLoad);
  const myoRough = loadTex(loader, './assets/textures/myocardium_rough.jpg', false, 2.4, 2.4, maxAniso, onTextureLoad);

  const endoDiff = loadTex(loader, './assets/textures/endocardium_diff.jpg', true, 2.6, 2.6, maxAniso, onTextureLoad);
  const endoNor = loadTex(loader, './assets/textures/endocardium_nor.jpg', false, 2.6, 2.6, maxAniso, onTextureLoad);
  const endoRough = loadTex(loader, './assets/textures/endocardium_rough.jpg', false, 2.6, 2.6, maxAniso, onTextureLoad);

  const fatDiff = loadTex(loader, './assets/textures/adipose_diff.jpg', true, 2.2, 2.2, maxAniso, onTextureLoad);
  const fatNor = loadTex(loader, './assets/textures/adipose_nor.jpg', false, 2.2, 2.2, maxAniso, onTextureLoad);
  const fatRough = loadTex(loader, './assets/textures/adipose_rough.jpg', false, 2.2, 2.2, maxAniso, onTextureLoad);

  const artDiff = loadTex(loader, './assets/textures/artery_vessel_diff.jpg', true, 2.2, 2.2, maxAniso, onTextureLoad);
  const artNor = loadTex(loader, './assets/textures/artery_vessel_nor.jpg', false, 2.2, 2.2, maxAniso, onTextureLoad);
  const artRough = loadTex(loader, './assets/textures/artery_vessel_rough.jpg', false, 2.2, 2.2, maxAniso, onTextureLoad);

  const veinDiff = loadTex(loader, './assets/textures/vein_vessel_diff.jpg', true, 2.2, 2.2, maxAniso, onTextureLoad);
  const veinNor = loadTex(loader, './assets/textures/vein_vessel_nor.jpg', false, 2.2, 2.2, maxAniso, onTextureLoad);
  const veinRough = loadTex(loader, './assets/textures/vein_vessel_rough.jpg', false, 2.2, 2.2, maxAniso, onTextureLoad);

  const valDiff = loadTex(loader, './assets/textures/valve_collagen_diff.jpg', true, 1.8, 1.8, maxAniso, onTextureLoad);
  const valNor = loadTex(loader, './assets/textures/valve_collagen_nor.jpg', false, 1.8, 1.8, maxAniso, onTextureLoad);
  const valRough = loadTex(loader, './assets/textures/valve_collagen_rough.jpg', false, 1.8, 1.8, maxAniso, onTextureLoad);

  const periDiff = loadTex(loader, './assets/textures/pericardium_diff.jpg', true, 2.0, 2.0, maxAniso, onTextureLoad);
  const periNor = loadTex(loader, './assets/textures/pericardium_nor.jpg', false, 2.0, 2.0, maxAniso, onTextureLoad);
  const periRough = loadTex(loader, './assets/textures/pericardium_rough.jpg', false, 2.0, 2.0, maxAniso, onTextureLoad);

  // Deep moist striated crimson-maroon epicardial myocardium matching photographic heart reference
  const myocardium = new THREE.MeshStandardMaterial({
    map: myoDiff,
    normalMap: myoNor,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: myoRough,
    color: new THREE.Color(0xb65e64),
    metalness: 0.04,
    roughness: 0.26,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
  });

  // Rich maroon-rose atrial & auricle muscular tissue seamlessly matching ventricles
  const myocardiumAtria = new THREE.MeshStandardMaterial({
    map: myoDiff,
    normalMap: myoNor,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: myoRough,
    color: new THREE.Color(0xa65862),
    metalness: 0.04,
    roughness: 0.28,
    envMapIntensity: 1.3,
    side: THREE.DoubleSide,
  });

  // Deep oxblood crimson trabeculated inner chamber wall (trabeculae carneae & papillary muscles)
  const endocardium = new THREE.MeshStandardMaterial({
    map: endoDiff,
    normalMap: endoNor,
    normalScale: new THREE.Vector2(2.1, 2.1),
    roughnessMap: endoRough,
    color: new THREE.Color(0xa84856),
    metalness: 0.04,
    roughness: 0.28,
    envMapIntensity: 1.2,
    side: THREE.DoubleSide,
  });

  // Cross-sectioned muscular wall edge showing rich dark crimson myocardial fiber depth
  const myoCutEdge = new THREE.MeshStandardMaterial({
    map: myoDiff,
    normalMap: myoNor,
    normalScale: new THREE.Vector2(1.3, 1.3),
    color: new THREE.Color(0x943642),
    metalness: 0.03,
    roughness: 0.34,
    side: THREE.DoubleSide,
  });

  // Warm peachy-golden subepicardial adipose cushions nestled along sulci
  const adipose = new THREE.MeshStandardMaterial({
    map: fatDiff,
    normalMap: fatNor,
    normalScale: new THREE.Vector2(1.65, 1.65),
    roughnessMap: fatRough,
    color: new THREE.Color(0xf0cb96),
    metalness: 0.02,
    roughness: 0.30,
    envMapIntensity: 1.25,
  });

  // Smooth moist coral-terracotta elastic Aorta & Arch (subtle organic sheen, no corrugated ridges!)
  const aortaWall = new THREE.MeshStandardMaterial({
    map: artDiff,
    normalMap: artNor,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughnessMap: artRough,
    color: new THREE.Color(0xd87c72),
    metalness: 0.04,
    roughness: 0.24,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });

  // Organic muted dusky rose-plum Pulmonary Trunk & Bifurcation matching reference specimen
  const pulmonaryWall = new THREE.MeshStandardMaterial({
    map: veinDiff,
    normalMap: veinNor,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: veinRough,
    color: new THREE.Color(0xa8869a),
    metalness: 0.04,
    roughness: 0.26,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
  });

  // Muted slate-plum Superior & Inferior Vena Cavae matching reference specimen
  const venaCavaWall = new THREE.MeshStandardMaterial({
    map: veinDiff,
    normalMap: veinNor,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: veinRough,
    color: new THREE.Color(0x8e84a4),
    metalness: 0.04,
    roughness: 0.28,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
  });

  // Deep glossy arterial crimson coronary vessels (LAD, LCX, RCA)
  const coronaryArtery = new THREE.MeshStandardMaterial({
    map: artDiff,
    normalMap: artNor,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: new THREE.Color(0xb22434),
    metalness: 0.05,
    roughness: 0.20,
    envMapIntensity: 1.45,
  });

  // Silky muted slate-violet cardiac veins (Great Cardiac Vein, Coronary Sinus)
  const coronaryVein = new THREE.MeshStandardMaterial({
    map: veinDiff,
    normalMap: veinNor,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: new THREE.Color(0x5e6288),
    metalness: 0.05,
    roughness: 0.22,
    envMapIntensity: 1.4,
  });

  // Pearlescent ivory-rose fibrous cardiac valve leaflets & rings
  const valveCollagen = new THREE.MeshStandardMaterial({
    map: valDiff,
    normalMap: valNor,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: valRough,
    color: new THREE.Color(0xfff4ec),
    metalness: 0.04,
    roughness: 0.28,
    envMapIntensity: 1.25,
    side: THREE.DoubleSide,
  });

  const chordaeTendon = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xf6e6dc),
    metalness: 0.04,
    roughness: 0.30,
  });

  // Translucent gossamer fibrous pericardium cradling the heart
  const pericardium = new THREE.MeshStandardMaterial({
    map: periDiff,
    normalMap: periNor,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: periRough,
    color: new THREE.Color(0xf5ded8),
    metalness: 0.02,
    roughness: 0.36,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Glowing bioelectric conduction network materials (animated emissive wave during each heartbeat!)
  const conductionSA = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xffd452),
    emissive: new THREE.Color(0xffaa18),
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.05,
  });
  const conductionAV = conductionSA.clone();
  const conductionPurkinje = conductionSA.clone();

  // Animated blood flow corpuscles (oxygenated ruby vs deoxygenated cobalt-blue)
  const bloodOxy = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xff384c),
    emissive: new THREE.Color(0x9a1020),
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.05,
  });
  const bloodDeoxy = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x4c8eff),
    emissive: new THREE.Color(0x14388c),
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.05,
  });

  // Clinical X-Ray / Angiogram Fresnel Shader
  const xray = new THREE.ShaderMaterial({
    uniforms: {
      uColorBase: { value: new THREE.Color(0x092c54) },
      uColorEdge: { value: new THREE.Color(0x96e4ff) },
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
        float rim = pow(max(1.0 - ndv, 0.0001), 1.9);
        float scan = smoothstep(0.95, 0.99, abs(sin(vWorldPos.y * 18.0))) * 0.14;
        vec3 col = mix(uColorBase, uColorEdge, clamp(0.14 + rim * 0.88 + scan, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.72);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const dimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x523c48),
    metalness: 0.05,
    roughness: 0.72,
    transparent: true,
    opacity: 0.18,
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
