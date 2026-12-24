import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HeartMaterials } from './heartMaterials';

export interface ExplodablePart {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  offset: THREE.Vector3;
  layer: number;
  baseRotY?: number;
  explodeRotY?: number;
  beatRole?: 'ventricle' | 'atria' | 'vessel' | 'none';
}

interface ValveCuspRig {
  pivot: THREE.Group;
  openAngle: number;
  closedAngle: number;
  type: 'av' | 'semilunar';
}

interface FlowParticle {
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  tOffset: number;
  speed: number;
}

function mergeGroupByMaterial(group: THREE.Object3D, skipObjects: Set<THREE.Object3D> = new Set()): void {
  group.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map<THREE.Material, { geoms: THREE.BufferGeometry[]; noShadow: boolean }>();
  const toRemove: THREE.Mesh[] = [];

  const isSkipped = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== group) {
      if (skipObjects.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  group.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh || isSkipped(obj)) return;
    const m = obj as THREE.Mesh;
    if (Array.isArray(m.material)) return;
    let g = m.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, m.matrixWorld);
    g.applyMatrix4(rel);

    let bucket = buckets.get(m.material);
    if (!bucket) {
      bucket = { geoms: [], noShadow: !!m.userData.noShadow };
      buckets.set(m.material, bucket);
    }
    bucket.geoms.push(g);
    toRemove.push(m);
  });

  if (toRemove.length <= buckets.size) {
    buckets.forEach((b) => b.geoms.forEach((g) => g.dispose()));
    return;
  }

  for (const m of toRemove) {
    m.parent?.remove(m);
    m.geometry.dispose();
  }
  buckets.forEach((b, mat) => {
    const merged = mergeGeometries(b.geoms, false);
    b.geoms.forEach((g) => g.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, mat);
    if (b.noShadow) mesh.userData.noShadow = true;
    group.add(mesh);
  });
}

/**
 * Evaluates a point on the sculpted anatomical biventricular heart surface.
 * Coordinate convention:
 *   +Y superior (great vessels), -Y inferior (apex)
 *   +X anatomical left (viewer right, thick LV), -X anatomical right (viewer left, RV)
 *   +Z anterior (facing viewer), -Z posterior
 * Parameters:
 *   u in [0, 2*PI]: 0 = +X (left lateral), PI/2 = +Z (anterior), PI = -X (right margin), 3PI/2 = -Z (posterior)
 *   v in [-1, 1]: -1 = pointed cardiac apex, +1 = superior AV sulcus crown
 */
function evalHeartSurface(u: number, v: number, radialOffset = 0): THREE.Vector3 {
  // Smooth organic anatomical heart silhouette: pointed rounded apex (v=-1), full rounded muscular mid-ventricles (v=0.15),
  // curving organically inward over the superior shoulder into the atrioventricular sulcus (v=+1)!
  const t = (v + 1) * 0.5; // 0 at apex -> 1 at AV base
  const apexTaper = Math.pow(Math.max(0.002, t), 0.52);
  // Smooth rounded shoulder arch over upper 40% of ventricles (eliminates flat-topped cup edge!)
  const shoulderArch = t > 0.52 ? Math.cos(((t - 0.52) / 0.48) * Math.PI * 0.43) : 1.0;
  const env = apexTaper * shoulderArch;

  // Anatomical apex tilts toward anatomical left (+X = +0.34) and slightly anterior (+Z = +0.16)
  const centerX = (1 - t) * 0.34 - t * 0.04;
  const centerZ = (1 - t) * 0.14;
  // Slightly undulating superior AV margin so right/left ventricular shoulders curve organically around great vessel roots
  const yBase = -1.78 + t * 2.38;
  const ySulcusWave = t > 0.65 ? (t - 0.65) * 0.26 * Math.sin(u - 0.35) : 0;
  const y = yBase + ySulcusWave;

  const cosU = Math.cos(u);
  const sinU = Math.sin(u);

  // Asymmetric cross section: fuller rounded muscular LV on +X, broader RV on -X/+Z
  let rx = 1.38 * env;
  let rz = 1.12 * env;
  if (cosU > 0) rx *= 1.06;
  if (sinU < 0) rz *= 0.90;

  // Authentic Anterior & Posterior Interventricular Sulcus indentations
  const antSulcusU = 0.43 * Math.PI - 0.08 * v;
  const dAnt = Math.atan2(Math.sin(u - antSulcusU), Math.cos(u - antSulcusU));
  const antGroove = Math.exp(-(dAnt * dAnt) / 0.06) * 0.10 * Math.sin(t * Math.PI);

  const postSulcusU = 1.48 * Math.PI;
  const dPost = Math.atan2(Math.sin(u - postSulcusU), Math.cos(u - postSulcusU));
  const postGroove = Math.exp(-(dPost * dPost) / 0.07) * 0.08 * Math.sin(t * Math.PI);

  const organic =
    0.022 * Math.sin(u * 3.0 + v * 2.2) +
    0.014 * Math.cos(u * 5.0 - v * 3.5);

  const rMod = 1.0 - antGroove - postGroove + organic;
  const px = centerX + cosU * (rx * rMod + radialOffset);
  const pz = centerZ + sinU * (rz * rMod + radialOffset);
  return new THREE.Vector3(px, y, pz);
}

/**
 * Builds a true thick-walled curved myocardial shell patch between uStart..uEnd and vStart..vEnd:
 * - Outer epicardium mesh (myocardium material)
 * - Inner trabeculated endocardium mesh (endocardium material, inset by `thickness`)
 * - Stitched cross-section muscular rim mesh (myoCutEdge material) sealing all 4 cutaway borders!
 */
function buildThickHeartPatch(
  uStart: number,
  uEnd: number,
  vStart: number,
  vEnd: number,
  uSegs: number,
  vSegs: number,
  thickness: number,
  mats: HeartMaterials
): THREE.Group {
  const grp = new THREE.Group();

  const outerPos: number[] = [];
  const outerUv: number[] = [];
  const outerIdx: number[] = [];

  const innerPos: number[] = [];
  const innerUv: number[] = [];
  const innerIdx: number[] = [];

  const gridOuter: THREE.Vector3[][] = [];
  const gridInner: THREE.Vector3[][] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const fv = iv / vSegs;
    const v = vStart + (vEnd - vStart) * fv;
    const rowO: THREE.Vector3[] = [];
    const rowI: THREE.Vector3[] = [];
    // Taper wall thickness cleanly near apex pole so inner surface never self-intersects
    const localThick = thickness * (0.45 + 0.55 * Math.min(1, (v + 1.02) * 1.1));
    for (let iu = 0; iu <= uSegs; iu++) {
      const fu = iu / uSegs;
      const u = uStart + (uEnd - uStart) * fu;
      const pOut = evalHeartSurface(u, v, 0);
      const pIn = evalHeartSurface(u, v, -localThick);
      rowO.push(pOut);
      rowI.push(pIn);
      outerPos.push(pOut.x, pOut.y, pOut.z);
      outerUv.push(fu * 1.4, fv * 1.4);
      innerPos.push(pIn.x, pIn.y, pIn.z);
      innerUv.push(fu * 1.5, fv * 1.5);
    }
    gridOuter.push(rowO);
    gridInner.push(rowI);
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      outerIdx.push(a, c, b, b, c, d);
      innerIdx.push(a, b, c, b, d, c);
    }
  }

  const gOut = new THREE.BufferGeometry();
  gOut.setAttribute('position', new THREE.Float32BufferAttribute(outerPos, 3));
  gOut.setAttribute('uv', new THREE.Float32BufferAttribute(outerUv, 2));
  gOut.setIndex(outerIdx);
  gOut.computeVertexNormals();
  grp.add(new THREE.Mesh(gOut, mats.myocardium));

  const gIn = new THREE.BufferGeometry();
  gIn.setAttribute('position', new THREE.Float32BufferAttribute(innerPos, 3));
  gIn.setAttribute('uv', new THREE.Float32BufferAttribute(innerUv, 2));
  gIn.setIndex(innerIdx);
  gIn.computeVertexNormals();
  grp.add(new THREE.Mesh(gIn, mats.endocardium));

  // Stitch thick muscular cutaway rim walls along all 4 boundaries of the patch!
  const rimPos: number[] = [];
  const rimUv: number[] = [];
  const pushStrip = (aSeq: THREE.Vector3[], bSeq: THREE.Vector3[]) => {
    for (let i = 0; i < aSeq.length - 1; i++) {
      const a0 = aSeq[i], a1 = aSeq[i + 1];
      const b0 = bSeq[i], b1 = bSeq[i + 1];
      const u0 = i / (aSeq.length - 1);
      const u1 = (i + 1) / (aSeq.length - 1);
      rimPos.push(
        a0.x, a0.y, a0.z, b0.x, b0.y, b0.z, a1.x, a1.y, a1.z,
        a1.x, a1.y, a1.z, b0.x, b0.y, b0.z, b1.x, b1.y, b1.z
      );
      rimUv.push(u0, 0, u0, 0.35, u1, 0, u1, 0, u0, 0.35, u1, 0.35);
    }
  };
  // Left border (iu = 0) & Right border (iu = uSegs)
  pushStrip(gridOuter.map((r) => r[0]), gridInner.map((r) => r[0]));
  pushStrip(gridOuter.map((r) => r[uSegs]), gridInner.map((r) => r[uSegs]));
  // Top border (iv = vSegs) & Bottom border (iv = 0)
  pushStrip(gridOuter[vSegs], gridInner[vSegs]);
  pushStrip(gridOuter[0], gridInner[0]);

  const gRim = new THREE.BufferGeometry();
  gRim.setAttribute('position', new THREE.Float32BufferAttribute(rimPos, 3));
  gRim.setAttribute('uv', new THREE.Float32BufferAttribute(rimUv, 2));
  gRim.computeVertexNormals();
  grp.add(new THREE.Mesh(gRim, mats.myoCutEdge));

  return grp;
}

/**
 * Builds a hollow open-lumen anatomical blood vessel (outer wall + inner lumen wall + smooth cut collar lip!)
 * so looking into cut ends of the Aorta, Arch Branches, Pulmonary Trunk, or Vena Cavae reveals real hollow walls.
 */
function buildHollowVessel(
  points: [number, number, number][],
  rOuter: number,
  wallThick: number,
  tubularSegs: number,
  radialSegs: number,
  mat: THREE.Material,
  openEnd = true
): THREE.Group {
  const grp = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));

  const outerMesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, tubularSegs, rOuter, radialSegs, false),
    mat
  );
  grp.add(outerMesh);

  if (openEnd) {
    const rInner = Math.max(0.03, rOuter - wallThick);
    const innerMesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, tubularSegs, rInner, radialSegs, false),
      mat
    );
    grp.add(innerMesh);

    // Rounded bevelled anatomical lumen cuff at the cut superior/distal tip (t = 1)
    const tipPos = curve.getPoint(1);
    const tipTan = curve.getTangent(1).normalize();
    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry((rOuter + rInner) * 0.5, wallThick * 0.54, 10, radialSegs),
      mat
    );
    cuff.position.copy(tipPos);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tipTan);
    cuff.quaternion.copy(q);
    grp.add(cuff);
  }
  return grp;
}

/** Smooth tapering organic coronary vessel tube following exact surface coordinates */
function buildCoronaryBranch(
  uvList: [number, number][],
  rStart: number,
  rEnd: number,
  radialOffset: number,
  mat: THREE.Material,
  tubularSegs = 20
): THREE.Mesh {
  const pts = uvList.map(([u, v]) => evalHeartSurface(u, v, radialOffset));
  const curve = new THREE.CatmullRomCurve3(pts);
  const geom = new THREE.TubeGeometry(curve, tubularSegs, 1.0, 9, false);
  const pos = geom.attributes.position;
  const center = new THREE.Vector3();
  const vtx = new THREE.Vector3();
  const ringVerts = 10;
  for (let i = 0; i <= tubularSegs; i++) {
    const f = i / tubularSegs;
    const r = rStart + (rEnd - rStart) * f;
    curve.getPointAt(f, center);
    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j;
      vtx.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(r).add(center);
      pos.setXYZ(idx, vtx.x, vtx.y, vtx.z);
    }
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return new THREE.Mesh(geom, mat);
}

export class HeartRig {
  public readonly root = new THREE.Group();
  public readonly layerGroups: THREE.Group[] = [];
  public readonly meshesByLayer = new Map<number, THREE.Mesh[]>();

  private materials: HeartMaterials;
  private explodables: ExplodablePart[] = [];
  private valveCusps: ValveCuspRig[] = [];
  private flowParticles: FlowParticle[] = [];
  private bloodOxyGroup = new THREE.Group();
  private bloodDeoxyGroup = new THREE.Group();

  // Live cardiac cycle phase [0, 1)
  public cardiacPhase = 0;
  public currentPhaseLabel = 'SYSTOLE';
  public isPeakBeat = false;

  constructor(materials: HeartMaterials) {
    this.materials = materials;
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      this.layerGroups.push(g);
      this.meshesByLayer.set(i, []);
      this.root.add(g);
    }

    this.buildPericardium(0);
    this.buildAnteriorVentricularWalls(1);
    this.buildSeptumAndPosteriorChambers(2);
    this.buildAtriaAndAuricles(3);
    this.buildCoronaryVesselsAndAdipose(4);
    this.buildFourCardiacValves(5);
    this.buildGreatVessels(6);
    this.buildConductionAndBloodFlow(7);

    // Batch static meshes inside each of the 22 separating structures (preserving animated valve cusps & flow corpuscles!)
    const animatedSkip = new Set<THREE.Object3D>([
      this.bloodOxyGroup,
      this.bloodDeoxyGroup,
      ...this.valveCusps.map((v) => v.pivot),
      ...this.flowParticles.map((p) => p.mesh),
    ]);
    for (const part of this.explodables) {
      mergeGroupByMaterial(part.obj, animatedSkip);
    }

    // Index all meshes per layer for spotlight focus & X-Ray toggle
    for (let i = 0; i < 8; i++) {
      const list = this.meshesByLayer.get(i)!;
      this.layerGroups[i].traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = !m.userData.noShadow;
          m.receiveShadow = !m.userData.noShadow;
          m.userData.baseMat = m.material;
          list.push(m);
        }
      });
    }
  }

  private registerPart(
    layer: number,
    obj: THREE.Object3D,
    offset: [number, number, number],
    beatRole: ExplodablePart['beatRole'] = 'ventricle',
    explodeRotY = 0
  ) {
    this.layerGroups[layer].add(obj);
    this.explodables.push({
      obj,
      basePos: obj.position.clone(),
      offset: new THREE.Vector3(offset[0], offset[1], offset[2]),
      layer,
      baseRotY: obj.rotation.y,
      explodeRotY,
      beatRole,
    });
  }

  /** Layer 0: Translucent Fibrous Pericardial Sac (Anterior & Posterior Halves — 2 parts) */
  private buildPericardium(layer: number) {
    const makePeriHalf = (u0: number, u1: number) => {
      const uSegs = 18;
      const vSegs = 16;
      const pos: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      for (let iv = 0; iv <= vSegs; iv++) {
        const fv = iv / vSegs;
        const v = -0.96 + fv * 1.94;
        for (let iu = 0; iu <= uSegs; iu++) {
          const fu = iu / uSegs;
          const u = u0 + (u1 - u0) * fu;
          const p = evalHeartSurface(u, v, 0.24);
          pos.push(p.x, p.y, p.z);
          uvs.push(fu, fv);
        }
      }
      const stride = uSegs + 1;
      for (let iv = 0; iv < vSegs; iv++) {
        for (let iu = 0; iu < uSegs; iu++) {
          const a = iv * stride + iu;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, this.materials.pericardium);
      mesh.userData.noShadow = true;
      const grp = new THREE.Group();
      grp.add(mesh);
      return grp;
    };

    const antPeri = makePeriHalf(0.02 * Math.PI, 0.98 * Math.PI);
    const postPeri = makePeriHalf(1.02 * Math.PI, 1.98 * Math.PI);
    this.registerPart(layer, antPeri, [-0.35, -0.10, 2.35], 'none');
    this.registerPart(layer, postPeri, [0.30, -0.15, -2.25], 'none');
  }

  /** Layer 1: Removable Anterior Right & Left Ventricular Myocardial Cutaway Walls (2 parts) */
  private buildAnteriorVentricularWalls(layer: number) {
    // 1. Anterior Right Ventricular Wall (5mm muscular wall, viewer left -X, u in [0.43PI, 1.06PI])
    const rvWall = buildThickHeartPatch(0.43 * Math.PI, 1.06 * Math.PI, -0.94, 0.98, 20, 20, 0.14, this.materials);
    // Smooth organically sculpted RV Conus Arteriosus (infundibulum) blending seamlessly into the Pulmonary Trunk base (no sharp cylinder lip!)
    const conusGeom = new THREE.SphereGeometry(0.36, 20, 16);
    conusGeom.scale(0.95, 1.25, 0.85);
    const conus = new THREE.Mesh(conusGeom, this.materials.myocardium);
    conus.position.set(-0.08, 0.50, 0.44);
    conus.rotation.set(0.24, 0, -0.22);
    rvWall.add(conus);
    this.registerPart(layer, rvWall, [-1.52, -0.24, 1.55], 'ventricle', -0.22);

    // 2. Anterior Left Ventricular Wall (thick 14mm muscular wall, viewer right +X, u in [-0.08PI, 0.43PI])
    const lvWall = buildThickHeartPatch(-0.08 * Math.PI, 0.43 * Math.PI, -0.94, 0.98, 20, 20, 0.25, this.materials);
    this.registerPart(layer, lvWall, [1.58, -0.32, 1.48], 'ventricle', 0.22);
  }

  /** Layer 2: Muscular Interventricular Septum with Papillary Muscles & Posterior Ventricular Cup (2 parts) */
  private buildSeptumAndPosteriorChambers(layer: number) {
    // 1. Interventricular Septum (central muscular divider anchoring RV & LV chambers!)
    const septGrp = new THREE.Group();
    const uSegs = 10;
    const vSegs = 16;
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let iv = 0; iv <= vSegs; iv++) {
      const fv = iv / vSegs;
      const v = -0.92 + fv * 1.88;
      const pFront = evalHeartSurface(0.43 * Math.PI, v, -0.15);
      const pBack = evalHeartSurface(1.48 * Math.PI, v, -0.15);
      for (let iu = 0; iu <= uSegs; iu++) {
        const fu = iu / uSegs;
        const p = new THREE.Vector3().lerpVectors(pFront, pBack, fu);
        p.x -= Math.sin(fu * Math.PI) * 0.14 * Math.sin(fv * Math.PI);
        pos.push(p.x, p.y, p.z);
        uvs.push(fu * 1.4, fv * 1.5);
      }
    }
    const stride = uSegs + 1;
    for (let iv = 0; iv < vSegs; iv++) {
      for (let iu = 0; iu < uSegs; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const septGeom = new THREE.BufferGeometry();
    septGeom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    septGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    septGeom.setIndex(idx);
    septGeom.computeVertexNormals();
    septGrp.add(new THREE.Mesh(septGeom, this.materials.endocardium));

    const papSpecs: [number, number, number, number, number, number][] = [
      [-0.46, -0.78, 0.24, 0.13, 0.56, 0.16],
      [-0.32, -0.94, -0.14, 0.11, 0.48, -0.12],
      [0.48, -0.82, 0.20, 0.16, 0.64, -0.18],
      [0.54, -0.92, -0.22, 0.15, 0.62, -0.14],
    ];
    for (const [px, py, pz, r, h, rz] of papSpecs) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(r, h, 14),
        this.materials.endocardium
      );
      cone.position.set(px, py, pz);
      cone.rotation.z = rz;
      septGrp.add(cone);
    }

    const modCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08, -0.68, 0.12),
      new THREE.Vector3(-0.34, -0.86, 0.26),
      new THREE.Vector3(-0.56, -0.92, 0.28),
    ]);
    septGrp.add(new THREE.Mesh(new THREE.TubeGeometry(modCurve, 12, 0.055, 8, false), this.materials.endocardium));

    for (let k = 0; k < 6; k++) {
      const side = k < 3 ? -1 : 1;
      const m = k % 3;
      const tc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.14, -0.42 - m * 0.26, -0.24 + m * 0.16),
        new THREE.Vector3(side * 0.26, -0.72 - m * 0.22, -0.05 + m * 0.14),
        new THREE.Vector3(side * 0.18, -1.10 - m * 0.14, 0.14 + m * 0.08),
      ]);
      septGrp.add(new THREE.Mesh(new THREE.TubeGeometry(tc, 10, 0.042, 7, false), this.materials.endocardium));
    }

    this.registerPart(layer, septGrp, [0, -0.08, 0], 'ventricle');

    const postCup = buildThickHeartPatch(1.06 * Math.PI, 1.92 * Math.PI, -0.98, 0.98, 22, 20, 0.20, this.materials);
    const apexDome = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), this.materials.myocardium);
    apexDome.scale.set(1.1, 0.85, 0.92);
    apexDome.position.set(0.32, -1.68, 0.13);
    postCup.add(apexDome);
    this.registerPart(layer, postCup, [0.12, -0.52, -1.42], 'ventricle');
  }

  /** Layer 3: Tightly Hugging Draped Scalloped Right & Left Atria / Auricles matching anatomical reference (2 parts) */
  private buildAtriaAndAuricles(layer: number) {
    const makeOrganicAuricleAtrium = (
      sx: number,
      sy: number,
      sz: number,
      flapDirX: number,
      flapDirZ: number,
      seed: number,
      tuckY: number
    ) => {
      const geom = new THREE.SphereGeometry(0.62, 32, 24);
      const pos = geom.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const dir = v.clone().normalize();
        // Ear-flap auricle extension draping organically inward & downward over the coronary shoulder
        const flapAlign = Math.max(0, dir.x * flapDirX + dir.z * flapDirZ - dir.y * tuckY);
        const flapBulge = Math.pow(flapAlign, 1.65) * 0.44;
        // Authentic multi-lobed crenulated pectinate scallops along the fleshy auricular margin!
        const marginMask = Math.exp(-Math.pow(dir.y + 0.22, 2) / 0.24) * (0.35 + 0.85 * Math.max(0, dir.z + 0.3));
        const lobeWaves =
          (0.085 * Math.sin(dir.x * 13.0 + seed) +
            0.065 * Math.cos(dir.y * 15.0 - dir.z * 9.0 + seed) +
            0.045 * Math.sin((dir.x + dir.y) * 19.0)) *
          marginMask;
        // Gentle flattening on outer lateral wall so auricles hug the heart silhouette tightly (no bulbous side balls!)
        const r = 1.0 + flapBulge + lobeWaves;
        v.set(v.x * sx * r, v.y * sy * (1.0 + lobeWaves * 0.55) - flapBulge * 0.16, v.z * sz * r);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
      geom.computeVertexNormals();
      return new THREE.Mesh(geom, this.materials.myocardiumAtria);
    };

    // 1. Right Atrium + Draped Scalloped Right Auricle hugging the ascending aorta & right AV fat pad (-X viewer left)
    const raGrp = new THREE.Group();
    const raMesh = makeOrganicAuricleAtrium(0.76, 1.04, 0.86, 0.62, 0.82, 1.1, 0.22);
    raMesh.position.set(-0.78, 0.88, 0.04);
    raMesh.rotation.set(0.08, 0.14, -0.14);
    raGrp.add(raMesh);
    this.registerPart(layer, raGrp, [-1.42, 0.56, 0.24], 'atria');

    // 2. Left Atrium + Ruffled Scalloped Left Auricle peeking tightly beside the pulmonary trunk (+X viewer right)
    const laGrp = new THREE.Group();
    const laMesh = makeOrganicAuricleAtrium(0.88, 0.78, 0.86, -0.25, 0.94, 3.6, 0.18);
    laMesh.position.set(0.62, 0.80, -0.12);
    laMesh.rotation.set(0.06, -0.16, 0.12);
    laGrp.add(laMesh);
    this.registerPart(layer, laGrp, [1.34, 0.58, -0.68], 'atria');
  }

  /** Layer 4: Rich Multi-Order Branching Epicardial Coronary Tree & Broad Lobulated Cobblestone Adipose Beds (3 parts) */
  private buildCoronaryVesselsAndAdipose(layer: number) {
    // 1. Crimson Branching Coronary Artery Tree (16 organic tapering trunks + diagonal & capillary twigs!)
    const artGrp = new THREE.Group();
    artGrp.add(
      // Left Main -> Meandering Left Anterior Descending (LAD) hugging interventricular sulcus
      buildCoronaryBranch(
        [
          [0.34 * Math.PI, 0.86],
          [0.38 * Math.PI, 0.54],
          [0.41 * Math.PI, 0.18],
          [0.44 * Math.PI, -0.18],
          [0.45 * Math.PI, -0.54],
          [0.47 * Math.PI, -0.86],
        ],
        0.044,
        0.012,
        0.022,
        this.materials.coronaryArtery,
        26
      ),
      // 1st Diagonal (D1) curving gracefully over anterior LV wall + distal fork
      buildCoronaryBranch(
        [
          [0.38 * Math.PI, 0.52],
          [0.29 * Math.PI, 0.28],
          [0.21 * Math.PI, -0.04],
          [0.16 * Math.PI, -0.34],
          [0.14 * Math.PI, -0.58],
        ],
        0.028,
        0.008,
        0.018,
        this.materials.coronaryArtery,
        18
      ),
      buildCoronaryBranch(
        [
          [0.25 * Math.PI, 0.14],
          [0.15 * Math.PI, 0.02],
          [0.09 * Math.PI, -0.18],
        ],
        0.016,
        0.006,
        0.015,
        this.materials.coronaryArtery,
        12
      ),
      // 2nd Diagonal (D2) + fine sub-twig
      buildCoronaryBranch(
        [
          [0.42 * Math.PI, 0.10],
          [0.33 * Math.PI, -0.14],
          [0.26 * Math.PI, -0.40],
          [0.24 * Math.PI, -0.64],
        ],
        0.024,
        0.007,
        0.017,
        this.materials.coronaryArtery,
        16
      ),
      buildCoronaryBranch(
        [
          [0.34 * Math.PI, -0.16],
          [0.36 * Math.PI, -0.44],
          [0.39 * Math.PI, -0.68],
        ],
        0.014,
        0.006,
        0.015,
        this.materials.coronaryArtery,
        12
      ),
      // 3rd Apical Diagonal (D3)
      buildCoronaryBranch(
        [
          [0.45 * Math.PI, -0.38],
          [0.36 * Math.PI, -0.58],
          [0.31 * Math.PI, -0.78],
        ],
        0.018,
        0.006,
        0.015,
        this.materials.coronaryArtery,
        12
      ),
      // 3 Anterior Right Ventricular twigs branching rightward across anterior RV (matching photo!)
      buildCoronaryBranch(
        [
          [0.40 * Math.PI, 0.36],
          [0.52 * Math.PI, 0.22],
          [0.64 * Math.PI, 0.02],
          [0.72 * Math.PI, -0.18],
        ],
        0.024,
        0.007,
        0.017,
        this.materials.coronaryArtery,
        16
      ),
      buildCoronaryBranch(
        [
          [0.43 * Math.PI, -0.04],
          [0.54 * Math.PI, -0.18],
          [0.65 * Math.PI, -0.36],
        ],
        0.020,
        0.006,
        0.016,
        this.materials.coronaryArtery,
        14
      ),
      buildCoronaryBranch(
        [
          [0.45 * Math.PI, -0.40],
          [0.56 * Math.PI, -0.54],
          [0.64 * Math.PI, -0.68],
        ],
        0.017,
        0.006,
        0.015,
        this.materials.coronaryArtery,
        12
      ),
      // Conus branch sweeping gracefully over upper RV fat cushion
      buildCoronaryBranch(
        [
          [0.66 * Math.PI, 0.72],
          [0.58 * Math.PI, 0.54],
          [0.52 * Math.PI, 0.38],
        ],
        0.022,
        0.007,
        0.020,
        this.materials.coronaryArtery,
        12
      ),
      // Left Circumflex (LCX) + Obtuse Marginal hugging left AV groove
      buildCoronaryBranch(
        [
          [0.34 * Math.PI, 0.84],
          [0.14 * Math.PI, 0.74],
          [-0.10 * Math.PI, 0.64],
          [-0.34 * Math.PI, 0.48],
        ],
        0.038,
        0.014,
        0.020,
        this.materials.coronaryArtery,
        18
      ),
      buildCoronaryBranch(
        [
          [0.08 * Math.PI, 0.70],
          [0.04 * Math.PI, 0.28],
          [0.02 * Math.PI, -0.22],
          [0.05 * Math.PI, -0.56],
        ],
        0.024,
        0.008,
        0.016,
        this.materials.coronaryArtery,
        16
      ),
      // Right Coronary Artery (RCA) + Right Marginal + Posterior Descending (PDA)
      buildCoronaryBranch(
        [
          [0.62 * Math.PI, 0.80],
          [0.80 * Math.PI, 0.66],
          [1.04 * Math.PI, 0.52],
          [1.30 * Math.PI, 0.42],
          [1.48 * Math.PI, 0.32],
        ],
        0.040,
        0.018,
        0.020,
        this.materials.coronaryArtery,
        22
      ),
      buildCoronaryBranch(
        [
          [0.82 * Math.PI, 0.64],
          [0.76 * Math.PI, 0.22],
          [0.69 * Math.PI, -0.22],
          [0.62 * Math.PI, -0.54],
        ],
        0.025,
        0.008,
        0.017,
        this.materials.coronaryArtery,
        16
      ),
      buildCoronaryBranch(
        [
          [0.76 * Math.PI, 0.30],
          [0.68 * Math.PI, 0.14],
          [0.60 * Math.PI, -0.06],
        ],
        0.015,
        0.006,
        0.015,
        this.materials.coronaryArtery,
        12
      ),
      buildCoronaryBranch(
        [
          [1.48 * Math.PI, 0.32],
          [1.48 * Math.PI, -0.18],
          [1.48 * Math.PI, -0.66],
        ],
        0.030,
        0.010,
        0.017,
        this.materials.coronaryArtery,
        14
      )
    );
    this.registerPart(layer, artGrp, [0.22, -0.08, 1.82], 'ventricle');

    // 2. Muted Slate-Plum Great Cardiac Vein, Venous Tributaries & Coronary Sinus
    const veinGrp = new THREE.Group();
    veinGrp.add(
      buildCoronaryBranch(
        [
          [0.49 * Math.PI, -0.82],
          [0.46 * Math.PI, -0.44],
          [0.44 * Math.PI, 0.00],
          [0.40 * Math.PI, 0.40],
          [0.31 * Math.PI, 0.74],
          [0.06 * Math.PI, 0.76],
          [-0.24 * Math.PI, 0.62],
          [-0.50 * Math.PI, 0.50],
        ],
        0.014,
        0.052,
        0.020,
        this.materials.coronaryVein,
        26
      ),
      buildCoronaryBranch(
        [
          [0.37 * Math.PI, 0.34],
          [0.25 * Math.PI, 0.04],
          [0.18 * Math.PI, -0.28],
        ],
        0.022,
        0.008,
        0.016,
        this.materials.coronaryVein,
        14
      ),
      buildCoronaryBranch(
        [
          [0.44 * Math.PI, -0.14],
          [0.35 * Math.PI, -0.34],
          [0.28 * Math.PI, -0.58],
        ],
        0.018,
        0.006,
        0.015,
        this.materials.coronaryVein,
        12
      ),
      buildCoronaryBranch(
        [
          [0.46 * Math.PI, -0.36],
          [0.57 * Math.PI, -0.48],
          [0.65 * Math.PI, -0.64],
        ],
        0.016,
        0.006,
        0.015,
        this.materials.coronaryVein,
        12
      ),
      buildCoronaryBranch(
        [
          [1.51 * Math.PI, -0.62],
          [1.51 * Math.PI, -0.14],
          [1.50 * Math.PI, 0.42],
        ],
        0.014,
        0.040,
        0.017,
        this.materials.coronaryVein,
        14
      )
    );
    this.registerPart(layer, veinGrp, [-0.24, -0.16, 1.44], 'ventricle');

    // 3. Broad, Softly Recessed Cobblestone Subepicardial Adipose Pads matching real anatomical heart photo!
    const fatGrp = new THREE.Group();
    const buildOrganicFatBed = (
      uvPts: [number, number][],
      rStart: number,
      rEnd: number,
      recess: number,
      segs: number,
      lobeFreq: number,
      flatten = 0.48
    ) => {
      const pts = uvPts.map(([u, v]) => evalHeartSurface(u, v, recess));
      const curve = new THREE.CatmullRomCurve3(pts);
      const geom = new THREE.TubeGeometry(curve, segs, 1.0, 12, false);
      const pos = geom.attributes.position;
      const center = new THREE.Vector3();
      const vtx = new THREE.Vector3();
      const ring = 13;
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const baseR = rStart + (rEnd - rStart) * f;
        // Organic cobblestone lobule undulation matching real fatty pads along sulci
        const lobule = 1.0 + 0.16 * Math.sin(f * Math.PI * lobeFreq) + 0.08 * Math.cos(f * Math.PI * lobeFreq * 2.1);
        const r = baseR * lobule;
        curve.getPointAt(f, center);
        const outDir = center.clone().setY(0).normalize();
        for (let j = 0; j < ring; j++) {
          const idx = i * ring + j;
          vtx.fromBufferAttribute(pos, idx).sub(center);
          vtx.multiplyScalar(r);
          // Flatten strictly along surface normal so fat pads feather softly onto epicardium (not fat round tubes!)
          const proj = vtx.dot(outDir);
          vtx.addScaledVector(outDir, -proj * (1.0 - flatten));
          vtx.add(center);
          pos.setXYZ(idx, vtx.x, vtx.y, vtx.z);
        }
      }
      pos.needsUpdate = true;
      geom.computeVertexNormals();
      return new THREE.Mesh(geom, this.materials.adipose);
    };

    fatGrp.add(
      // Broad upper anterior ventricular shoulder adipose cushion (right AV -> sub-pulmonary -> left AV)
      buildOrganicFatBed(
        [
          [0.96 * Math.PI, 0.56],
          [0.78 * Math.PI, 0.72],
          [0.58 * Math.PI, 0.78],
          [0.38 * Math.PI, 0.78],
          [0.18 * Math.PI, 0.74],
          [-0.02 * Math.PI, 0.66],
        ],
        0.18,
        0.16,
        -0.055,
        30,
        12,
        0.44
      ),
      // Secondary slightly lower shoulder apron feathering down under the pulmonary root (matching photo!)
      buildOrganicFatBed(
        [
          [0.74 * Math.PI, 0.58],
          [0.58 * Math.PI, 0.62],
          [0.42 * Math.PI, 0.62],
          [0.24 * Math.PI, 0.60],
        ],
        0.15,
        0.13,
        -0.062,
        22,
        10,
        0.40
      ),
      // Tapering anterior interventricular sulcus cobblestone adipose cushion cradling LAD & Great Cardiac Vein
      buildOrganicFatBed(
        [
          [0.38 * Math.PI, 0.76],
          [0.40 * Math.PI, 0.42],
          [0.43 * Math.PI, 0.06],
          [0.45 * Math.PI, -0.32],
          [0.47 * Math.PI, -0.68],
          [0.48 * Math.PI, -0.88],
        ],
        0.18,
        0.055,
        -0.052,
        26,
        14,
        0.42
      ),
      // Posterior coronary sulcus adipose cushion
      buildOrganicFatBed(
        [
          [1.22 * Math.PI, 0.52],
          [1.46 * Math.PI, 0.50],
          [1.68 * Math.PI, 0.56],
          [1.86 * Math.PI, 0.60],
        ],
        0.14,
        0.12,
        -0.050,
        18,
        9,
        0.44
      )
    );
    this.registerPart(layer, fatGrp, [0.06, 0.12, 1.08], 'ventricle');
  }

  /** Layer 5: 4 Live Animated Cardiac Valves on Fibrous Skeleton + Chordae Tendineae (4 separating parts!) */
  private buildFourCardiacValves(layer: number) {
    const buildValve = (
      pos: [number, number, number],
      tilt: [number, number, number],
      radius: number,
      cuspCount: number,
      type: 'av' | 'semilunar',
      withChordae: boolean,
      explodeOffset: [number, number, number]
    ) => {
      const grp = new THREE.Group();
      grp.position.set(pos[0], pos[1], pos[2]);
      grp.rotation.set(tilt[0], tilt[1], tilt[2]);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.042, 12, 28),
        this.materials.valveCollagen
      );
      ring.rotation.x = Math.PI / 2;
      grp.add(ring);

      const cuspShape = new THREE.Shape();
      const w = radius * (cuspCount === 2 ? 0.92 : 0.78);
      const len = radius * 0.92;
      cuspShape.moveTo(-w * 0.5, 0);
      cuspShape.quadraticCurveTo(-w * 0.45, len * 0.75, 0, len);
      cuspShape.quadraticCurveTo(w * 0.45, len * 0.75, w * 0.5, 0);
      cuspShape.closePath();
      const cuspGeom = new THREE.ExtrudeGeometry(cuspShape, { depth: 0.020, bevelEnabled: false });
      cuspGeom.rotateX(Math.PI / 2);

      for (let i = 0; i < cuspCount; i++) {
        const ang = (i / cuspCount) * Math.PI * 2;
        const mount = new THREE.Group();
        mount.rotation.y = ang;
        const pivot = new THREE.Group();
        pivot.position.set(0, 0, radius * 0.88);
        const leaflet = new THREE.Mesh(cuspGeom, this.materials.valveCollagen);
        leaflet.rotation.y = Math.PI;
        pivot.add(leaflet);

        if (withChordae) {
          for (const cx of [-w * 0.28, 0, w * 0.28]) {
            const cord = new THREE.Mesh(
              new THREE.CylinderGeometry(0.009, 0.007, 0.62, 6),
              this.materials.chordaeTendon
            );
            cord.position.set(cx * 0.6, -0.31, -len * 0.62);
            cord.rotation.x = -0.18;
            pivot.add(cord);
          }
        }
        mount.add(pivot);
        grp.add(mount);

        this.valveCusps.push({
          pivot,
          type,
          closedAngle: type === 'av' ? 0.14 : -0.18,
          openAngle: type === 'av' ? 1.05 : -1.08,
        });
      }
      this.registerPart(layer, grp, explodeOffset, 'none');
    };

    // Tucked cleanly inside RV & LV fibrous annuli so zero valve ring ever peeks outside closed walls!
    buildValve([-0.38, 0.26, 0.06], [0.14, 0.10, -0.22], 0.28, 3, 'av', true, [-0.88, 0.16, 0.58]);
    buildValve([-0.10, 0.62, 0.42], [0.30, -0.14, -0.20], 0.24, 3, 'semilunar', false, [-0.26, 0.72, 0.92]);
    buildValve([0.40, 0.30, -0.06], [0.14, -0.14, 0.20], 0.28, 2, 'av', true, [0.90, 0.18, 0.40]);
    buildValve([0.06, 0.60, 0.08], [-0.14, 0.08, 0.18], 0.25, 3, 'semilunar', false, [0.16, 0.68, 0.24]);
  }

  /** Layer 6: Great Vessels — Aortic Arch (3 Branches + Ligamentum Arteriosum), Pulmonary Trunk, Vena Cavae & 4 Pulmonary Veins (4 parts) */
  private buildGreatVessels(layer: number) {
    const aortaGrp = new THREE.Group();
    aortaGrp.add(
      buildHollowVessel(
        [
          [0.06, 0.50, 0.06],
          [-0.08, 1.08, 0.14],
          [-0.08, 1.62, 0.08],
          [0.18, 1.86, -0.14],
          [0.44, 1.62, -0.44],
          [0.36, 0.70, -0.74],
          [0.24, -0.42, -0.78],
        ],
        0.33,
        0.064,
        36,
        22,
        this.materials.aortaWall,
        true
      ),
      // Brachiocephalic trunk
      buildHollowVessel(
        [
          [-0.08, 1.72, 0.06],
          [-0.20, 2.14, 0.06],
          [-0.26, 2.42, 0.02],
        ],
        0.132,
        0.032,
        12,
        16,
        this.materials.aortaWall,
        true
      ),
      // Left Common Carotid Artery
      buildHollowVessel(
        [
          [0.12, 1.82, -0.06],
          [0.15, 2.22, -0.08],
          [0.18, 2.50, -0.10],
        ],
        0.104,
        0.028,
        12,
        16,
        this.materials.aortaWall,
        true
      ),
      // Left Subclavian Artery
      buildHollowVessel(
        [
          [0.34, 1.76, -0.26],
          [0.46, 2.12, -0.32],
          [0.56, 2.38, -0.36],
        ],
        0.114,
        0.030,
        12,
        16,
        this.materials.aortaWall,
        true
      )
    );
    this.registerPart(layer, aortaGrp, [0.16, 1.12, -0.22], 'vessel');

    const pulmGrp = new THREE.Group();
    pulmGrp.add(
      // Pulmonary Trunk sweeping organically upward & posteriorly beneath the Aortic Arch
      buildHollowVessel(
        [
          [-0.08, 0.56, 0.44],
          [0.08, 1.02, 0.42],
          [0.38, 1.24, 0.26],
          [0.80, 1.32, 0.06],
          [1.12, 1.32, -0.06],
        ],
        0.285,
        0.054,
        26,
        20,
        this.materials.pulmonaryWall,
        true
      ),
      // Right Pulmonary Artery passing behind ascending aorta
      buildHollowVessel(
        [
          [0.24, 1.20, 0.26],
          [-0.22, 1.22, -0.10],
          [-0.82, 1.18, -0.24],
          [-1.18, 1.16, -0.26],
        ],
        0.215,
        0.044,
        18,
        16,
        this.materials.pulmonaryWall,
        true
      ),
      // Upper left lobar pulmonary branch (distinctive twin cut ends seen in reference photo!)
      buildHollowVessel(
        [
          [0.78, 1.30, 0.06],
          [0.98, 1.52, 0.06],
        ],
        0.105,
        0.026,
        8,
        14,
        this.materials.pulmonaryWall,
        true
      )
    );
    // Authentic fibrous Ligamentum Arteriosum connecting Pulmonary Bifurcation up to Aortic Arch underside!
    const ligCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 1.32, 0.22),
      new THREE.Vector3(0.28, 1.48, 0.06),
      new THREE.Vector3(0.24, 1.62, -0.06),
    ]);
    pulmGrp.add(new THREE.Mesh(new THREE.TubeGeometry(ligCurve, 8, 0.036, 10, false), this.materials.valveCollagen));
    this.registerPart(layer, pulmGrp, [0.54, 0.88, 0.86], 'vessel');

    const vcGrp = new THREE.Group();
    vcGrp.add(
      buildHollowVessel(
        [
          [-0.82, 1.02, -0.12],
          [-0.80, 1.56, -0.10],
          [-0.86, 2.08, -0.04],
          [-0.92, 2.38, 0.00],
        ],
        0.235,
        0.048,
        16,
        18,
        this.materials.venaCavaWall,
        true
      ),
      buildHollowVessel(
        [
          [-0.80, 1.78, -0.06],
          [-0.56, 2.12, 0.10],
        ],
        0.15,
        0.036,
        10,
        14,
        this.materials.venaCavaWall,
        true
      ),
      buildHollowVessel(
        [
          [-0.78, 0.50, -0.44],
          [-0.82, 0.04, -0.62],
          [-0.86, -0.38, -0.70],
        ],
        0.245,
        0.048,
        12,
        16,
        this.materials.venaCavaWall,
        true
      )
    );
    this.registerPart(layer, vcGrp, [-1.32, 0.92, -0.40], 'vessel');

    const pvGrp = new THREE.Group();
    const pvSpecs: [number, number, number][][] = [
      [[0.68, 0.96, -0.26], [1.04, 1.04, -0.14], [1.26, 1.04, -0.06]],
      [[0.72, 0.72, -0.36], [1.08, 0.72, -0.28], [1.28, 0.70, -0.22]],
      [[0.18, 0.94, -0.56], [-0.26, 0.98, -0.72], [-0.62, 0.98, -0.78]],
      [[0.20, 0.70, -0.58], [-0.24, 0.68, -0.74], [-0.60, 0.64, -0.80]],
    ];
    for (const pts of pvSpecs) {
      pvGrp.add(buildHollowVessel(pts, 0.125, 0.030, 10, 14, this.materials.aortaWall, true));
    }
    this.registerPart(layer, pvGrp, [1.28, 0.68, -1.42], 'vessel');
  }

  /** Layer 7: Glowing Bioelectric Conduction Network (tucked strictly inside chambers!) & Dual-Circuit Blood Flow (3 parts!) */
  private buildConductionAndBloodFlow(layer: number) {
    const condGrp = new THREE.Group();

    const saNode = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), this.materials.conductionSA);
    saNode.position.set(-0.72, 1.12, 0.08);
    saNode.userData.noShadow = true;
    condGrp.add(saNode);

    const internodals: [number, number, number][][] = [
      [[-0.72, 1.12, 0.08], [-0.48, 0.88, 0.18], [-0.14, 0.48, 0.10]],
      [[-0.72, 1.12, 0.08], [-0.66, 0.80, -0.06], [-0.14, 0.48, 0.10]],
      [[-0.72, 1.12, 0.08], [-0.36, 0.94, -0.10], [-0.14, 0.48, 0.10]],
    ];
    for (const pts of internodals) {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const t = new THREE.Mesh(new THREE.TubeGeometry(c, 14, 0.020, 6, false), this.materials.conductionSA);
      t.userData.noShadow = true;
      condGrp.add(t);
    }

    const avNode = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), this.materials.conductionAV);
    avNode.position.set(-0.14, 0.48, 0.10);
    avNode.userData.noShadow = true;
    condGrp.add(avNode);

    const hisCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, 0.48, 0.10),
      new THREE.Vector3(-0.04, 0.24, 0.08),
      new THREE.Vector3(0.02, 0.00, 0.08),
    ]);
    const hisTube = new THREE.Mesh(new THREE.TubeGeometry(hisCurve, 10, 0.034, 8, false), this.materials.conductionAV);
    hisTube.userData.noShadow = true;
    condGrp.add(hisTube);

    // Tucked strictly inside RV & LV endocardial cavities so zero fibers ever poke outside the closed heart!
    const purkPaths: [number, number, number][][] = [
      [[0.02, 0.00, 0.08], [-0.06, -0.48, 0.10], [-0.18, -0.96, 0.12], [-0.46, -0.68, 0.14], [-0.58, -0.22, 0.12]],
      [[0.02, 0.00, 0.08], [0.14, -0.50, 0.10], [0.28, -1.12, 0.10], [0.58, -0.74, 0.12], [0.68, -0.14, 0.10]],
      [[0.02, 0.00, 0.08], [0.16, -0.48, -0.08], [0.30, -1.04, -0.12], [0.54, -0.62, -0.18], [0.62, -0.08, -0.18]],
    ];
    for (const pts of purkPaths) {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const t = new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.024, 7, false), this.materials.conductionPurkinje);
      t.userData.noShadow = true;
      condGrp.add(t);
    }
    this.registerPart(layer, condGrp, [0, 0.18, 0.36], 'none');

    const deoxyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.90, 2.24, -0.04),
      new THREE.Vector3(-0.82, 1.30, -0.06),
      new THREE.Vector3(-0.64, 0.68, 0.06),
      new THREE.Vector3(-0.48, 0.16, 0.14),
      new THREE.Vector3(-0.42, -0.72, 0.18),
      new THREE.Vector3(-0.28, -0.22, 0.34),
      new THREE.Vector3(-0.14, 0.66, 0.48),
      new THREE.Vector3(0.28, 1.24, 0.36),
      new THREE.Vector3(1.12, 1.38, 0.04),
    ]);
    const sphereGeom = new THREE.SphereGeometry(0.052, 10, 8);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(sphereGeom, this.materials.bloodDeoxy);
      m.userData.noShadow = true;
      this.bloodDeoxyGroup.add(m);
      this.flowParticles.push({ mesh: m, curve: deoxyCurve, tOffset: i / 18, speed: 0.34 });
    }
    this.registerPart(layer, this.bloodDeoxyGroup, [-0.46, 0.14, 0.52], 'none');

    const oxyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.26, 1.04, -0.14),
      new THREE.Vector3(0.64, 0.88, -0.28),
      new THREE.Vector3(0.44, 0.34, -0.06),
      new THREE.Vector3(0.50, -0.58, 0.06),
      new THREE.Vector3(0.38, -1.04, 0.10),
      new THREE.Vector3(0.22, -0.14, 0.10),
      new THREE.Vector3(0.08, 0.60, 0.10),
      new THREE.Vector3(-0.08, 1.48, 0.14),
      new THREE.Vector3(0.32, 1.78, -0.32),
      new THREE.Vector3(0.28, 0.08, -0.76),
    ]);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(sphereGeom, this.materials.bloodOxy);
      m.userData.noShadow = true;
      this.bloodOxyGroup.add(m);
      this.flowParticles.push({ mesh: m, curve: oxyCurve, tOffset: i / 18, speed: 0.36 });
    }
    this.registerPart(layer, this.bloodOxyGroup, [0.48, 0.20, 0.24], 'none');
  }

  public setExplode(amount: number) {
    const t = Math.max(0, Math.min(1, amount));
    const smooth = t * t * (3 - 2 * t);
    for (const p of this.explodables) {
      p.obj.position.copy(p.basePos).addScaledVector(p.offset, smooth);
      if (p.explodeRotY) {
        p.obj.rotation.y = (p.baseRotY ?? 0) + p.explodeRotY * smooth;
      }
    }
  }

  public update(dt: number, bpm: number, flowNorm: number, explodeVal: number) {
    const beatsPerSec = bpm / 60;
    if (beatsPerSec > 0.01) {
      this.cardiacPhase = (this.cardiacPhase + dt * beatsPerSec) % 1.0;
    }

    const ph = this.cardiacPhase;
    // Biphasic physiological Lub-Dub wave:
    //  0.00..0.16 -> Atrial systole (P wave)
    //  0.22..0.52 -> Ventricular systole (QRS ejection — "LUB")
    //  0.52..1.00 -> Ventricular diastole & passive filling ("DUB")
    const atrialPulse = ph < 0.18 ? Math.sin((ph / 0.18) * Math.PI) : 0;
    const ventPulse = ph >= 0.20 && ph < 0.56 ? Math.pow(Math.sin(((ph - 0.20) / 0.36) * Math.PI), 1.4) : 0;
    const vesselExpand = ph >= 0.28 && ph < 0.64 ? Math.sin(((ph - 0.28) / 0.36) * Math.PI) : 0;

    this.currentPhaseLabel =
      bpm <= 1 ? 'PAUSED' : ph < 0.18 ? 'ATRIAL SYSTOLE' : ph < 0.56 ? 'VENTR. SYSTOLE' : 'DIASTOLE';
    this.isPeakBeat = ventPulse > 0.72 || atrialPulse > 0.82;

    // Gentle physiological chamber squeeze scaled down gently when exploded so anatomy remains calm to inspect
    const damp = 1.0 - explodeVal * 0.45;
    for (const p of this.explodables) {
      if (p.beatRole === 'ventricle') {
        const sX = 1.0 - ventPulse * 0.048 * damp;
        const sY = 1.0 - ventPulse * 0.024 * damp;
        p.obj.scale.set(sX, sY, sX);
      } else if (p.beatRole === 'atria') {
        const sA = 1.0 - atrialPulse * 0.055 * damp;
        p.obj.scale.set(sA, sA, sA);
      } else if (p.beatRole === 'vessel') {
        const sV = 1.0 + vesselExpand * 0.026 * damp;
        p.obj.scale.set(sV, 1.0 + vesselExpand * 0.012 * damp, sV);
      }
    }

    // 4 Synchronized Cardiac Valves: AV (Tricuspid/Mitral) open in diastole & snap shut in systole; Semilunar (Aortic/Pulmonary) open in systole!
    const avOpen = 1.0 - ventPulse;
    const semiOpen = ventPulse;
    for (const vc of this.valveCusps) {
      const k = vc.type === 'av' ? avOpen : semiOpen;
      vc.pivot.rotation.x = vc.closedAngle + (vc.openAngle - vc.closedAngle) * k;
    }

    // Real-time Bioelectric Depolarization Wave: SA Node -> AV Node -> Purkinje Fibers!
    const saGlow = 0.55 + (ph < 0.22 ? Math.sin((ph / 0.22) * Math.PI) * 2.1 : 0);
    const avGlow = 0.50 + (ph >= 0.14 && ph < 0.36 ? Math.sin(((ph - 0.14) / 0.22) * Math.PI) * 2.1 : 0);
    const purkGlow = 0.45 + (ph >= 0.26 && ph < 0.58 ? Math.sin(((ph - 0.26) / 0.32) * Math.PI) * 2.2 : 0);
    this.materials.conductionSA.emissiveIntensity = saGlow;
    this.materials.conductionAV.emissiveIntensity = avGlow;
    this.materials.conductionPurkinje.emissiveIntensity = purkGlow;

    // Animated Dual-Circuit Blood Flow Corpuscles
    const flowVisible = flowNorm > 0.02;
    this.bloodOxyGroup.visible = flowVisible;
    this.bloodDeoxyGroup.visible = flowVisible;
    if (flowVisible) {
      const velScale = (0.35 + flowNorm * 1.15) * (0.65 + ventPulse * 1.15) * Math.max(0.25, bpm / 72);
      for (const fp of this.flowParticles) {
        fp.tOffset = (fp.tOffset + dt * fp.speed * velScale) % 1.0;
        fp.curve.getPointAt(fp.tOffset, fp.mesh.position);
      }
    }
  }

  public setLayerVisibility(index: number, visible: boolean) {
    if (this.layerGroups[index]) {
      this.layerGroups[index].visible = visible;
    }
  }

  public setXRayMode(enabled: boolean) {
    this.meshesByLayer.forEach((meshes) => {
      for (const m of meshes) {
        m.material = enabled ? this.materials.xray : m.userData.baseMat;
      }
    });
  }
}
