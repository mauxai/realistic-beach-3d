import * as THREE from 'three';
import { getTerrainHeight, getShoreZ } from './environment.js';
import {
  createWoodTextures,
  createThatchTexture,
  createStripedFabricTexture,
} from './textures.js';

export function createStructures(scene, assets) {
  const woodPBR = assets?.pbr?.wood;
  const thatchPBR = assets?.pbr?.thatch;
  const fallbackWood = createWoodTextures('#8c7a68', '#524438', 3, 2);
  const fallbackThatch = createThatchTexture();

  const lightWoodMat = new THREE.MeshStandardMaterial({
    map: woodPBR ? woodPBR.map : fallbackWood.map,
    normalMap: woodPBR ? woodPBR.normalMap : fallbackWood.normalMap,
    roughnessMap: woodPBR ? woodPBR.roughnessMap : undefined,
    color: 0xd9c2a6,
    roughness: 0.82,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: woodPBR ? woodPBR.map : fallbackWood.map,
    normalMap: woodPBR ? woodPBR.normalMap : fallbackWood.normalMap,
    roughnessMap: woodPBR ? woodPBR.roughnessMap : undefined,
    color: 0x7d5c42,
    roughness: 0.78,
  });
  const weatheredMat = new THREE.MeshStandardMaterial({
    map: woodPBR ? woodPBR.map : fallbackWood.map,
    normalMap: woodPBR ? woodPBR.normalMap : fallbackWood.normalMap,
    roughnessMap: woodPBR ? woodPBR.roughnessMap : undefined,
    color: 0xa69888,
    roughness: 0.9,
  });
  const thatchMat = new THREE.MeshStandardMaterial({
    map: thatchPBR ? thatchPBR.map : fallbackThatch.map,
    normalMap: thatchPBR ? thatchPBR.normalMap : fallbackThatch.normalMap,
    roughnessMap: thatchPBR ? thatchPBR.roughnessMap : undefined,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.95,
    side: THREE.DoubleSide,
  });

  const warmBulbs = [];
  const barPointLights = [];

  // Helper to create a surfboard mesh
  function createSurfboard(colorHex, stripeHex = '#ffffff') {
    const group = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, -1.05);
    shape.quadraticCurveTo(0.28, -0.3, 0.25, 0.45);
    shape.quadraticCurveTo(0.2, 0.95, 0, 1.15);
    shape.quadraticCurveTo(-0.2, 0.95, -0.25, 0.45);
    shape.quadraticCurveTo(-0.28, -0.3, 0, -1.05);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.02,
      bevelThickness: 0.02,
    });
    geo.center();

    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.18,
      metalness: 0.08,
    });
    const board = new THREE.Mesh(geo, mat);
    board.castShadow = true;
    group.add(board);

    // Center racing stripe
    const stripeGeo = new THREE.BoxGeometry(0.06, 1.9, 0.09);
    const stripeMat = new THREE.MeshStandardMaterial({
      color: stripeHex,
      roughness: 0.2,
    });
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    group.add(stripe);

    return group;
  }

  // =========================================================
  // 1. TIKI BEACH BAR (-20, -24)
  // =========================================================
  function buildTikiBar(bx, bz) {
    const bar = new THREE.Group();
    const baseY = getTerrainHeight(bx, bz);
    bar.position.set(bx, baseY, bz);

    // Raised wooden deck
    const deckW = 9.0;
    const deckD = 6.5;
    const deckH = 0.55;
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(deckW, 0.22, deckD),
      lightWoodMat
    );
    deck.position.y = deckH;
    deck.castShadow = true;
    deck.receiveShadow = true;
    bar.add(deck);

    // Support stilts under deck
    for (const sx of [-4.1, 0, 4.1]) {
      for (const sz of [-2.9, 2.9]) {
        const stilt = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.12, deckH + 0.6, 8),
          darkWoodMat
        );
        stilt.position.set(sx, (deckH - 0.3) / 2, sz);
        stilt.castShadow = true;
        bar.add(stilt);
      }
    }

    // Front steps
    for (let s = 0; s < 2; s++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.16, 0.42),
        lightWoodMat
      );
      step.position.set(0, 0.18 + s * 0.19, deckD / 2 + 0.45 - s * 0.32);
      step.castShadow = true;
      step.receiveShadow = true;
      bar.add(step);
    }

    // 4 main roof posts
    const postH = 3.2;
    const postCoords = [
      [-4.0, -2.7],
      [4.0, -2.7],
      [-4.0, 2.7],
      [4.0, 2.7],
    ];
    for (const [px, pz] of postCoords) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.15, postH, 10),
        darkWoodMat
      );
      post.position.set(px, deckH + postH / 2, pz);
      post.castShadow = true;
      bar.add(post);
    }

    // Pitched hipped thatch roof
    const roofGeo = new THREE.ConeGeometry(6.8, 2.2, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.scale(1.18, 1.0, 0.92);
    const roof = new THREE.Mesh(roofGeo, thatchMat);
    roof.position.set(0, deckH + postH + 0.95, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    bar.add(roof);

    // Bar Counter (L-shaped front)
    const counterBase = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.05, 0.85),
      weatheredMat
    );
    counterBase.position.set(0, deckH + 0.525, 1.25);
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    bar.add(counterBase);

    const counterTopMat = new THREE.MeshStandardMaterial({
      map: woodPBR ? woodPBR.map : fallbackWood.map,
      normalMap: woodPBR ? woodPBR.normalMap : fallbackWood.normalMap,
      color: 0x6b472c,
      roughness: 0.22,
      metalness: 0.05,
    });
    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(5.9, 0.1, 1.15),
      counterTopMat
    );
    counterTop.position.set(0, deckH + 1.08, 1.25);
    counterTop.castShadow = true;
    bar.add(counterTop);

    // 5 Bar Stools (using CC0 glTF model if available)
    for (let i = 0; i < 5; i++) {
      const sx = -2.1 + i * 1.05;
      if (assets?.models?.barChair) {
        const stool = assets.models.barChair.clone();
        stool.position.set(sx, deckH + 0.11, 2.25);
        stool.scale.setScalar(0.95);
        bar.add(stool);
      } else {
        const stool = new THREE.Group();
        stool.position.set(sx, deckH, 2.25);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.74, 8), darkWoodMat);
        leg.position.y = 0.37;
        leg.castShadow = true;
        stool.add(leg);
        const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.08, 14), lightWoodMat);
        seat.position.y = 0.76;
        seat.castShadow = true;
        stool.add(seat);
        bar.add(stool);
      }
    }

    // Back Bar Shelf & Bottles
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(5.4, 2.3, 0.25),
      weatheredMat
    );
    backWall.position.set(0, deckH + 1.15, -2.1);
    backWall.castShadow = true;
    bar.add(backWall);

    const shelf = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.08, 0.45),
      darkWoodMat
    );
    shelf.position.set(0, deckH + 1.3, -1.8);
    bar.add(shelf);

    const bottleColors = [0x2a9d8f, 0xe9c46a, 0xe76f51, 0x457b9d, 0x8ac926, 0xf4a261];
    for (let b = 0; b < 10; b++) {
      const bMat = new THREE.MeshPhysicalMaterial({
        color: bottleColors[b % bottleColors.length],
        roughness: 0.1,
        metalness: 0.0,
        transmission: 0.55,
        thickness: 0.2,
      });
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.055, 0.28, 10),
        bMat
      );
      bottle.position.set(-1.9 + b * 0.42, deckH + 1.48, -1.8);
      bar.add(bottle);
    }

    // Cocktail glasses on counter
    for (let g = 0; g < 3; g++) {
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.04, 0.16, 10),
        new THREE.MeshPhysicalMaterial({
          color: g === 1 ? 0xff9f1c : 0xff595e,
          roughness: 0.12,
          transmission: 0.4,
        })
      );
      glass.position.set(-1.2 + g * 1.1, deckH + 1.21, 1.25);
      bar.add(glass);
    }

    // Signboard ("SUNSET BAR")
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 128;
    const sctx = signCanvas.getContext('2d');
    sctx.fillStyle = '#3b2516';
    sctx.fillRect(0, 0, 512, 128);
    sctx.strokeStyle = '#d4a373';
    sctx.lineWidth = 6;
    sctx.strokeRect(8, 8, 496, 112);
    sctx.fillStyle = '#ffd166';
    sctx.font = 'bold 54px Georgia, serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('PLAYA BAR', 256, 66);

    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.65, 0.08),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 })
    );
    sign.position.set(0, deckH + postH - 0.1, 2.85);
    bar.add(sign);

    // String of warm Edison bulbs
    const bulbGeo = new THREE.SphereGeometry(0.065, 8, 8);
    for (let i = 0; i < 7; i++) {
      const bxLocal = -3.3 + i * 1.1;
      const sag = Math.sin((i / 6) * Math.PI) * 0.22;
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xffe8b3,
        emissive: 0xffaa44,
        emissiveIntensity: 1.0,
        roughness: 0.2,
      });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(bxLocal, deckH + postH - 0.25 - sag, 2.7);
      bar.add(bulb);
      warmBulbs.push(bulbMat);
    }

    const barLight = new THREE.PointLight(0xffa94d, 1.2, 16, 1.5);
    barLight.position.set(0, deckH + 2.6, 1.5);
    bar.add(barLight);
    barPointLights.push(barLight);

    // Surfboard leaning against bar post
    const surf = createSurfboard('#2ec4b6', '#ff9f1c');
    surf.position.set(-4.3, deckH + 1.05, 2.3);
    surf.rotation.z = -0.18;
    surf.rotation.y = 0.4;
    bar.add(surf);

    scene.add(bar);
  }
  buildTikiBar(-20, -24);

  // =========================================================
  // 2. SURF & RENTAL SHACK (30, -25)
  // =========================================================
  function buildSurfShack(sx, sz) {
    const shack = new THREE.Group();
    const baseY = getTerrainHeight(sx, sz);
    shack.position.set(sx, baseY, sz);
    shack.rotation.y = -0.22;

    // Deck
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.2, 5.4),
      lightWoodMat
    );
    deck.position.y = 0.35;
    deck.castShadow = true;
    deck.receiveShadow = true;
    shack.add(deck);

    // Cabin body
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 2.7, 4.2),
      weatheredMat
    );
    cabin.position.set(0, 0.45 + 1.35, -0.3);
    cabin.castShadow = true;
    cabin.receiveShadow = true;
    shack.add(cabin);

    // Turquoise service awning
    const awningTex = createStripedFabricTexture('#2a9d8f', '#f4f1de', 10);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.08, 1.4),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.8 })
    );
    awning.position.set(0, 2.45, 2.3);
    awning.rotation.x = 0.38;
    awning.castShadow = true;
    shack.add(awning);

    // Pitched thatch roof
    const roofGeo = new THREE.ConeGeometry(4.9, 1.85, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.scale(1.15, 1.0, 0.9);
    const roof = new THREE.Mesh(roofGeo, thatchMat);
    roof.position.set(0, 4.05, -0.3);
    roof.castShadow = true;
    shack.add(roof);

    // Surfboard rack with 4 boards
    const rackFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.12, 0.6),
      darkWoodMat
    );
    rackFrame.position.set(3.4, 0.55, 0.6);
    shack.add(rackFrame);

    const boardSpecs = [
      ['#e76f51', '#f4f1de'],
      ['#264653', '#e9c46a'],
      ['#2a9d8f', '#ffffff'],
      ['#e9c46a', '#e76f51'],
    ];
    boardSpecs.forEach(([c1, c2], idx) => {
      const b = createSurfboard(c1, c2);
      b.position.set(2.55 + idx * 0.55, 1.55, 0.6);
      b.rotation.x = -0.18;
      b.rotation.y = 0.15;
      shack.add(b);
    });

    // Red/white life preserver ring on wall
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.09, 10, 20),
      new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 })
    );
    ring.position.set(-1.9, 2.1, 1.85);
    shack.add(ring);

    scene.add(shack);
  }
  buildSurfShack(30, -25);

  // =========================================================
  // 3. LIFEGUARD TOWER (3, -15)
  // =========================================================
  function buildLifeguardTower(lx, lz) {
    const tower = new THREE.Group();
    const baseY = getTerrainHeight(lx, lz);
    tower.position.set(lx, baseY, lz);

    const whiteWood = new THREE.MeshStandardMaterial({
      color: 0xf1efe9,
      roughness: 0.78,
    });
    const redTrim = new THREE.MeshStandardMaterial({
      color: 0xd62828,
      roughness: 0.55,
    });

    // 4 stilts
    const stiltH = 2.6;
    for (const sx of [-1.25, 1.25]) {
      for (const sz of [-1.25, 1.25]) {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, stiltH, 0.18),
          lightWoodMat
        );
        leg.position.set(sx, stiltH / 2 - 0.1, sz);
        leg.castShadow = true;
        tower.add(leg);
      }
    }

    // Platform
    const plat = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.18, 3.2),
      lightWoodMat
    );
    plat.position.y = stiltH;
    plat.castShadow = true;
    plat.receiveShadow = true;
    tower.add(plat);

    // Cabin
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.9, 2.1),
      whiteWood
    );
    cabin.position.set(0, stiltH + 1.0, -0.2);
    cabin.castShadow = true;
    tower.add(cabin);

    // Red pitched roof
    const roofGeo = new THREE.ConeGeometry(2.1, 0.9, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, redTrim);
    roof.position.set(0, stiltH + 2.4, -0.2);
    roof.castShadow = true;
    tower.add(roof);

    // Front stairs
    for (let s = 0; s < 6; s++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.1, 0.32),
        lightWoodMat
      );
      step.position.set(0, 0.35 + s * 0.38, 2.6 - s * 0.24);
      step.castShadow = true;
      tower.add(step);
    }

    // Railings
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 0.08, 0.08),
      whiteWood
    );
    rail.position.set(0, stiltH + 0.85, 1.5);
    tower.add(rail);

    scene.add(tower);
  }
  buildLifeguardTower(3, -15);

  // =========================================================
  // 4. SUNSHADES, PALAPAS & LOUNGERS
  // =========================================================
  const coralFabric = createStripedFabricTexture('#e76f51', '#faf3e0', 10);
  const aquaFabric = createStripedFabricTexture('#2a9d8f', '#faf3e0', 10);
  const goldFabric = createStripedFabricTexture('#e9c46a', '#faf3e0', 10);
  const fabricMats = [
    new THREE.MeshStandardMaterial({ map: coralFabric, roughness: 0.85, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ map: aquaFabric, roughness: 0.85, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ map: goldFabric, roughness: 0.85, side: THREE.DoubleSide }),
  ];

  function createSunshadeSet(x, z, type = 'fabric', variant = 0, rotY = 0) {
    const group = new THREE.Group();
    const y = getTerrainHeight(x, z);
    group.position.set(x, y, z);
    group.rotation.y = rotY;

    // Pole
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 2.55, 8),
      darkWoodMat
    );
    pole.position.y = 1.25;
    pole.castShadow = true;
    group.add(pole);

    // Canopy
    const canopyGeo = new THREE.ConeGeometry(1.75, 0.65, type === 'palapa' ? 12 : 10, 1, true);
    const canopyMat = type === 'palapa' ? thatchMat : fabricMats[variant % fabricMats.length];
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.y = 2.38;
    canopy.rotation.z = type === 'palapa' ? 0 : 0.1;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    group.add(canopy);

    // Two teak sun loungers underneath
    const cushionColor = variant % 2 === 0 ? 0xfaf3e0 : 0xdbe9ee;
    const cushionMat = new THREE.MeshStandardMaterial({ color: cushionColor, roughness: 0.88 });
    const towelColor = variant === 0 ? 0xe76f51 : variant === 1 ? 0x2a9d8f : 0xf4a261;
    const towelMat = new THREE.MeshStandardMaterial({ color: towelColor, roughness: 0.92 });

    for (const side of [-0.72, 0.72]) {
      const lounger = new THREE.Group();
      lounger.position.set(side, 0, 0.25);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 1.85), lightWoodMat);
      frame.position.y = 0.28;
      frame.castShadow = true;
      frame.receiveShadow = true;
      lounger.add(frame);

      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 1.25), cushionMat);
      cushion.position.set(0, 0.37, 0.26);
      lounger.add(cushion);

      // Angled backrest
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.65), cushionMat);
      back.position.set(0, 0.54, -0.58);
      back.rotation.x = 0.58;
      back.castShadow = true;
      lounger.add(back);

      // Rolled towel
      const towel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.52, 10),
        towelMat
      );
      towel.rotation.z = Math.PI / 2;
      towel.position.set(0, 0.45, 0.65);
      lounger.add(towel);

      group.add(lounger);
    }

    scene.add(group);
  }

  const sunshadeSpots = [
    [-14, -10, 'palapa', 0, 0.1],
    [-8, -11, 'fabric', 0, 0.05],
    [-2, -9, 'fabric', 1, -0.08],
    [18, -11, 'palapa', 1, -0.12],
    [24, -10, 'fabric', 2, -0.05],
    [30, -11, 'fabric', 0, -0.15],
    [36, -12, 'palapa', 2, -0.2],
  ];
  for (const s of sunshadeSpots) {
    createSunshadeSet(...s);
  }

  // =========================================================
  // 5. WOODEN PIER / DOCK (-36, extending out over ocean)
  // =========================================================
  function buildPier(px) {
    const pier = new THREE.Group();
    const startZ = getShoreZ(px) - 5;
    const length = 30;
    const deckY = 1.05;

    // Main walkway deck
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.18, length),
      weatheredMat
    );
    deck.position.set(px, deckY, startZ + length / 2);
    deck.castShadow = true;
    deck.receiveShadow = true;
    pier.add(deck);

    // Pilings every 4.5m
    for (let d = 1; d <= length; d += 4.5) {
      const pz = startZ + d;
      for (const side of [-1.55, 1.55]) {
        const piling = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.19, 5.2, 10),
          darkWoodMat
        );
        piling.position.set(px + side, deckY - 1.6, pz);
        piling.castShadow = true;
        pier.add(piling);
      }
    }

    // T-head at end of pier
    const endDeck = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.18, 3.6),
      weatheredMat
    );
    endDeck.position.set(px, deckY, startZ + length + 1.6);
    endDeck.castShadow = true;
    endDeck.receiveShadow = true;
    pier.add(endDeck);

    scene.add(pier);
  }
  buildPier(-36);

  function setBarLightIntensity(mult) {
    for (const l of barPointLights) {
      l.intensity = 1.4 * mult;
    }
    for (const b of warmBulbs) {
      b.emissiveIntensity = 0.5 + mult * 1.1;
    }
  }

  return {
    setBarLightIntensity,
  };
}
