import * as THREE from 'three';
import { getTerrainHeight, getShoreZ } from './environment.js';
import { getWaveHeightAt } from './ocean.js';
import {
  createVolleyballTexture,
  createVolleyballNetTexture,
  createWoodTextures,
} from './textures.js';

export function createProps(scene, assets) {
  const bobbingBoats = [];
  const interactiveBalls = [];

  const woodPBR = assets?.pbr?.wood;
  const fallbackWood = createWoodTextures('#8d6748', '#523824', 2, 1);
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodPBR ? woodPBR.map : fallbackWood.map,
    normalMap: woodPBR ? woodPBR.normalMap : fallbackWood.normalMap,
    roughnessMap: woodPBR ? woodPBR.roughnessMap : undefined,
    color: 0xb89674,
    roughness: 0.78,
  });

  // =========================================================
  // 1. BEACH VOLLEYBALL COURT (13, -24)
  // =========================================================
  function buildVolleyballCourt(cx, cz) {
    const court = new THREE.Group();
    const baseY = getTerrainHeight(cx, cz);
    court.position.set(cx, baseY, cz);

    const courtW = 14.0;
    const courtD = 7.5;

    // Boundary tape lines
    const lineMat = new THREE.MeshStandardMaterial({
      color: 0x1d4e89,
      roughness: 0.85,
    });
    const lineH = 0.03;
    const lineT = 0.09;

    const topLine = new THREE.Mesh(new THREE.BoxGeometry(courtW, lineH, lineT), lineMat);
    topLine.position.set(0, 0.03, -courtD / 2);
    court.add(topLine);

    const botLine = new THREE.Mesh(new THREE.BoxGeometry(courtW, lineH, lineT), lineMat);
    botLine.position.set(0, 0.03, courtD / 2);
    court.add(botLine);

    const leftLine = new THREE.Mesh(new THREE.BoxGeometry(lineT, lineH, courtD), lineMat);
    leftLine.position.set(-courtW / 2, 0.03, 0);
    court.add(leftLine);

    const rightLine = new THREE.Mesh(new THREE.BoxGeometry(lineT, lineH, courtD), lineMat);
    rightLine.position.set(courtW / 2, 0.03, 0);
    court.add(rightLine);

    // Net posts
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xd9d9d9,
      roughness: 0.35,
      metalness: 0.7,
    });
    for (const sz of [-courtD / 2 - 0.35, courtD / 2 + 0.35]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.06, 2.55, 10),
        postMat
      );
      post.position.set(0, 1.25, sz);
      post.castShadow = true;
      court.add(post);
    }

    // Net mesh
    const netTex = createVolleyballNetTexture();
    const netMat = new THREE.MeshStandardMaterial({
      map: netTex,
      transparent: true,
      alphaTest: 0.2,
      side: THREE.DoubleSide,
      roughness: 0.8,
    });
    const net = new THREE.Mesh(
      new THREE.PlaneGeometry(courtD + 0.4, 1.05),
      netMat
    );
    net.rotation.y = Math.PI / 2;
    net.position.set(0, 1.85, 0);
    net.castShadow = true;
    court.add(net);

    // White top & bottom net tape
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.6 });
    const topTape = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, courtD + 0.45), tapeMat);
    topTape.position.set(0, 2.38, 0);
    court.add(topTape);

    const botTape = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, courtD + 0.45), tapeMat);
    botTape.position.set(0, 1.32, 0);
    court.add(botTape);

    scene.add(court);
  }
  buildVolleyballCourt(13, -24);

  // Volleyballs (interactive!)
  const vbTex = createVolleyballTexture();
  const vbMat = new THREE.MeshStandardMaterial({
    map: vbTex,
    roughness: 0.48,
    metalness: 0.02,
  });

  function spawnVolleyball(x, z) {
    const r = 0.22;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 24), vbMat);
    const y = getTerrainHeight(x, z) + r;
    ball.position.set(x, y, z);
    ball.castShadow = true;
    ball.receiveShadow = true;
    scene.add(ball);

    interactiveBalls.push({
      mesh: ball,
      radius: r,
      vel: new THREE.Vector3(0, 0, 0),
    });
  }

  spawnVolleyball(11.2, -22.8);
  spawnVolleyball(15.4, -25.1);
  spawnVolleyball(-5.5, -12.5);

  // =========================================================
  // 2. BOATS (Sailboat, Moored Rowboat, Beached Boat, Catamaran)
  // =========================================================
  function createSailboat(x, z, rotY = 0.4) {
    const boat = new THREE.Group();
    boat.position.set(x, 0.05, z);
    boat.rotation.y = rotY;

    // Hull (sculpted stretched sphere/extrude)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(0, -4.8);
    hullShape.quadraticCurveTo(1.75, -1.5, 1.65, 2.5);
    hullShape.quadraticCurveTo(1.2, 4.4, 0, 5.2);
    hullShape.quadraticCurveTo(-1.2, 4.4, -1.65, 2.5);
    hullShape.quadraticCurveTo(-1.75, -1.5, 0, -4.8);

    const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 1.15,
      bevelEnabled: true,
      bevelSegments: 4,
      bevelSize: 0.22,
      bevelThickness: 0.3,
    });
    hullGeo.rotateX(Math.PI / 2);

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xf4f6f8,
      roughness: 0.22,
      metalness: 0.08,
    });
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.position.y = 0.72;
    hull.castShadow = true;
    hull.receiveShadow = true;
    boat.add(hull);

    // Navy waterline stripe
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0x1d3557,
      roughness: 0.28,
    });
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(3.38, 0.16, 8.6),
      stripeMat
    );
    stripe.position.set(0, 0.25, 0.2);
    boat.add(stripe);

    // Teak deck
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.08, 7.6),
      woodMat
    );
    deck.position.set(0, 0.96, 0.1);
    boat.add(deck);

    // Cabin
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.65, 2.8),
      hullMat
    );
    cabin.position.set(0, 1.32, -0.3);
    cabin.castShadow = true;
    boat.add(cabin);

    // Mast & Boom
    const mastMat = new THREE.MeshStandardMaterial({
      color: 0xd0d5dd,
      roughness: 0.3,
      metalness: 0.75,
    });
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.09, 10.5, 10),
      mastMat
    );
    mast.position.set(0, 6.2, 0.4);
    mast.castShadow = true;
    boat.add(mast);

    const boom = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.05, 4.2, 8),
      mastMat
    );
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0, 2.2, -1.7);
    boat.add(boom);

    // Main Sail
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.lineTo(0, 8.6);
    sailShape.lineTo(-3.9, 0.2);
    sailShape.closePath();

    const sailGeo = new THREE.ShapeGeometry(sailShape, 8);
    // Subtle wind belly curve
    const sp = sailGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const sy = sp.getY(i);
      const sx = sp.getX(i);
      const belly = Math.sin((sy / 8.6) * Math.PI) * 0.35 * Math.min(1, Math.abs(sx) / 2);
      sp.setZ(i, belly);
    }
    sailGeo.computeVertexNormals();
    sailGeo.rotateY(Math.PI / 2);

    const sailMat = new THREE.MeshStandardMaterial({
      color: 0xfaf7f0,
      roughness: 0.75,
      side: THREE.DoubleSide,
    });
    const mainSail = new THREE.Mesh(sailGeo, sailMat);
    mainSail.position.set(0, 2.25, 0.35);
    mainSail.castShadow = true;
    boat.add(mainSail);

    // Jib Sail
    const jibShape = new THREE.Shape();
    jibShape.moveTo(0, 0);
    jibShape.lineTo(0, 7.6);
    jibShape.lineTo(2.4, 0);
    jibShape.closePath();
    const jibGeo = new THREE.ShapeGeometry(jibShape);
    jibGeo.rotateY(Math.PI / 2);
    const jib = new THREE.Mesh(jibGeo, sailMat);
    jib.position.set(0, 1.9, 0.48);
    jib.castShadow = true;
    boat.add(jib);

    scene.add(boat);
    bobbingBoats.push({ mesh: boat, baseY: 0.05, phase: x * 0.1 + z * 0.1, amp: 0.16 });
  }

  function createRowBoat(x, z, rotY = 0, beached = false) {
    const boat = new THREE.Group();
    const baseY = beached ? getTerrainHeight(x, z) + 0.14 : 0.04;
    boat.position.set(x, baseY, z);
    boat.rotation.y = rotY;
    if (beached) {
      boat.rotation.x = -0.09;
      boat.rotation.z = 0.08;
    }

    const bluePaintMat = new THREE.MeshStandardMaterial({
      color: 0x26547c,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    const whiteTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe8e4dc,
      roughness: 0.7,
    });
    const motorMat = new THREE.MeshStandardMaterial({
      color: 0x1e2226,
      roughness: 0.35,
      metalness: 0.65,
    });

    // Outer hull
    const hullGeo = new THREE.CylinderGeometry(1.0, 0.65, 4.4, 14, 1, false, 0, Math.PI);
    hullGeo.rotateZ(Math.PI / 2);
    hullGeo.rotateY(Math.PI / 2);
    hullGeo.scale(1.0, 0.66, 1.0);

    const outerHull = new THREE.Mesh(hullGeo, bluePaintMat);
    outerHull.position.y = 0.36;
    outerHull.castShadow = true;
    outerHull.receiveShadow = true;
    boat.add(outerHull);

    // White gunwale rim rails
    for (const side of [-0.94, 0.94]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 4.35), whiteTrimMat);
      rail.position.set(side, 0.38, 0);
      rail.castShadow = true;
      boat.add(rail);
    }

    // Transom stern board
    const stern = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.56, 0.12), whiteTrimMat);
    stern.position.set(0, 0.14, -2.18);
    stern.castShadow = true;
    boat.add(stern);

    // Wooden bench thwarts
    for (const bz of [-0.95, 0.35, 1.45]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 0.34), woodMat);
      bench.position.set(0, 0.28, bz);
      bench.castShadow = true;
      boat.add(bench);
    }

    // Coiled mooring rope on bow
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xc2a878, roughness: 0.95 });
    const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 8, 16), ropeMat);
    ropeCoil.rotation.x = Math.PI / 2;
    ropeCoil.position.set(0.25, 0.35, 1.45);
    boat.add(ropeCoil);

    // Outboard motor on stern (matching Image 3)
    const motorCowling = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.42), motorMat);
    motorCowling.position.set(0, 0.55, -2.35);
    motorCowling.castShadow = true;
    boat.add(motorCowling);

    const motorShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.65, 8), motorMat);
    motorShaft.position.set(0, 0.12, -2.35);
    boat.add(motorShaft);

    const tiller = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 6), motorMat);
    tiller.rotation.x = Math.PI / 2.3;
    tiller.position.set(0.1, 0.52, -2.02);
    boat.add(tiller);

    // Oars resting inside
    for (const ox of [-0.36, 0.36]) {
      const oar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 2.3, 6),
        woodMat
      );
      oar.rotation.x = Math.PI / 2;
      oar.position.set(ox, 0.34, -0.1);
      boat.add(oar);
    }

    scene.add(boat);
    if (!beached) {
      bobbingBoats.push({ mesh: boat, baseY: 0.04, phase: x * 0.25, amp: 0.11 });
    }
  }

  // Place boats
  createSailboat(14, 48, 0.55);
  createSailboat(-48, 66, -0.35);
  createRowBoat(-31.5, 22, 0.15, false); // moored beside pier
  createRowBoat(-47, getShoreZ(-47) - 2.6, 0.38, true); // pulled onto wet sand

  // =========================================================
  // 3. BEACH FIREPIT NEAR TIKI BAR (-10, -21)
  // =========================================================
  const fireGroup = new THREE.Group();
  const fx = -10;
  const fz = -21;
  fireGroup.position.set(fx, getTerrainHeight(fx, fz), fz);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5c5852, roughness: 0.92 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stoneMat);
    stone.position.set(Math.cos(a) * 0.72, 0.1, Math.sin(a) * 0.72);
    stone.castShadow = true;
    fireGroup.add(stone);
  }

  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff5400,
    emissive: 0xff4800,
    emissiveIntensity: 1.6,
    roughness: 0.9,
  });
  const embers = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 6), emberMat);
  embers.scale.set(1.2, 0.35, 1.2);
  embers.position.y = 0.08;
  fireGroup.add(embers);

  const fireLight = new THREE.PointLight(0xff6b2b, 1.2, 10, 1.6);
  fireLight.position.y = 0.45;
  fireGroup.add(fireLight);

  scene.add(fireGroup);

  function update(elapsed, delta, playerPos) {
    // Boat bobbing synced with Gerstner ocean waves
    for (const b of bobbingBoats) {
      const waveY = getWaveHeightAt(b.mesh.position.x, b.mesh.position.z, elapsed);
      b.mesh.position.y = b.baseY + waveY * 0.85;
      b.mesh.rotation.z = Math.sin(elapsed * 1.05 + b.phase) * 0.04;
      b.mesh.rotation.x = Math.cos(elapsed * 0.9 + b.phase) * 0.03;
    }

    // Fire flicker
    fireLight.intensity = 1.0 + Math.sin(elapsed * 9.3) * 0.22 + Math.cos(elapsed * 14.1) * 0.12;

    // Interactive volleyballs: kick/push gently when camera/player comes close
    for (const ball of interactiveBalls) {
      if (playerPos) {
        const dx = ball.mesh.position.x - playerPos.x;
        const dz = ball.mesh.position.z - playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.6 && dist > 0.001) {
          const push = (1.6 - dist) * 4.5;
          ball.vel.x += (dx / dist) * push * delta * 8;
          ball.vel.z += (dz / dist) * push * delta * 8;
          ball.vel.y = Math.max(ball.vel.y, 1.8);
        }
      }

      // Apply velocity + gravity + sand friction
      if (ball.vel.lengthSq() > 0.0001) {
        ball.mesh.position.addScaledVector(ball.vel, delta);
        ball.vel.y -= 9.8 * delta;

        const groundY = getTerrainHeight(ball.mesh.position.x, ball.mesh.position.z) + ball.radius;
        if (ball.mesh.position.y <= groundY) {
          ball.mesh.position.y = groundY;
          if (Math.abs(ball.vel.y) > 0.4) {
            ball.vel.y = -ball.vel.y * 0.48;
          } else {
            ball.vel.y = 0;
          }
          ball.vel.x *= Math.pow(0.15, delta);
          ball.vel.z *= Math.pow(0.15, delta);
        }

        // Roll rotation
        ball.mesh.rotation.x += ball.vel.z * delta * 3.5;
        ball.mesh.rotation.z -= ball.vel.x * delta * 3.5;
      }
    }
  }

  return {
    update,
  };
}
