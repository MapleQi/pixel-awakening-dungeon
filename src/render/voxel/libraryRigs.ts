import * as THREE from 'three';
import type { VoxelRigHandle } from './voxelMobFactory';
import { Inlay, part } from './inlay';

const sides = [-1, 1];
const ink = 0x201934, indigo = 0x293966, lapis = 0x405d97, gold = 0xe6ab4b, brass = 0x975326;
const ivory = 0xffefcd, paper = 0xe4ba81, ruby = 0xb52c3d, plum = 0x582141, silver = 0xa9c9db;
const timber = 0x754229, oak = 0xbf7140, iron = 0x38405c, jade = 0x217472;
const flash = new THREE.MeshBasicMaterial({ color: 0xffffff });
type Motion = VoxelRigHandle['update'];

export function actor(root: THREE.Group, height: number, shatterColors: number[], update: Motion): VoxelRigHandle {
  const materials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  root.traverse(o => { if (o instanceof THREE.Mesh) materials.set(o, o.material); });
  let white = false;
  return { root, height, shatterColors, update, setHitFlash(on) {
    if (white === on) return;
    white = on;
    for (const [mesh, original] of materials) mesh.material = on ? flash : original;
  } };
}

function star(b: Inlay, x: number, y: number, z: number, r: number, colour: number) {
  b.box(colour, x, y, z, r * 0.32, r * 2, 0.035);
  b.box(colour, x, y, z, r * 1.6, r * 0.32, 0.04);
  b.box(colour, x, y, z, r * 0.76, r * 0.76, 0.05, Math.PI / 4);
}

function quill(b: Inlay, x: number, y: number, z: number, side: number, scale: number) {
  const s = scale;
  b.box(gold, x, y, z, 0.053*s, 0.84*s, 0.05*s, -side*0.48);
  for (let i = 0; i < 5; i++) {
    b.box(i === 4 ? gold : i % 2 ? paper : ivory, x + side * (i-1)*0.067*s, y+(i-1)*0.13*s, z,
      (i === 4 ? 0.11 : 0.23)*s, 0.14*s, 0.08*s, side*0.22);
  }
}

export function paperImp(): VoxelRigHandle {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(part('imp.mask', b => {
    b.box(paper, 0, 0, 0, 0.62, 0.56, 0.46).box(ivory, 0, 0.04, 0.07, 0.68, 0.49, 0.45)
      .box(ink, 0, 0.04, 0.302, 0.56, 0.21, 0.05).box(ruby, 0, -0.195, 0.09, 0.67, 0.11, 0.51)
      .box(plum, 0, -0.24, 0.35, 0.17, 0.17, 0.07, 0.78).box(gold, 0, -0.24, 0.395, 0.09, 0.09, 0.03, 0.78);
    for (const s of sides) {
      b.box(ivory, 0.27*s, 0.28, -0.03, 0.125, 0.32, 0.23, -s*0.36)
        .box(ruby, s*0.34, 0.43, -0.03, 0.11, 0.08, 0.21, -s*0.36)
        .box(ink, 0.16*s, 0.142, 0.326, 0.24, 0.053, 0.045, s*0.28)
        .box(paper, 0.112*s, -0.34, -0.055, 0.215, 0.21, 0.3, s*0.13)
        .box(ivory, 0.13*s, -0.41, 0.035, 0.2, 0.1, 0.26, s*0.13);
    }
  }), part('imp.eyes', b => {
    for (const s of sides) b.box(0xffae38, s*0.14, 0.04, 0.338, 0.105, 0.105, 0.03, 0.785);
  }, true));
  const wings = sides.map(s => {
    const wing = part('imp.page'+s, b => {
      for (let i = 0; i < 3; i++) {
        const w = 0.55 - i*0.105;
        b.box(i === 1 ? paper : ivory, s*w/2, 0.04-i*0.065, -0.19+i*0.16, w, 0.057, 0.17, s*0.21);
        b.box(i === 0 ? ruby : brass, s*(w-0.09), 0.07-i*0.075 + (w-0.09)*0.21, -0.19+i*0.16, 0.04, 0.015, 0.157, s*0.21);
      }
    });
    wing.position.set(s*0.28, 0, -0.06);
    body.add(wing);
    return wing;
  });
  return actor(root, 1.38, [ivory, paper, ruby], (_, t, opts) => {
    body.position.y = 0.82 + 0.085*Math.sin(t*7);
    body.rotation.x = -0.21 + 0.075*Math.sin(t*5);
    body.rotation.z = Math.sin(t*4)*0.09;
    const flap = 0.22 + Math.sin(t*14)*(opts?.moving ? 0.64 : 0.43);
    wings[0].rotation.z = -flap;
    wings[1].rotation.z = flap;
  });
}

export function inkSpitter(): VoxelRigHandle {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(part('ink.bottle', b => {
    b.box(ink, 0, 0.23, 0, 0.86, 0.29, 0.71).box(0x433775, 0, 0.51, 0, 0.91, 0.38, 0.75)
      .box(0x6554aa, 0, 0.74, 0, 0.76, 0.14, 0.67).box(ink, 0, 0.88, 0, 0.45, 0.2, 0.43)
      .box(gold, 0, 0.965, 0, 0.58, 0.09, 0.54).box(ink, 0, 1.015, 0, 0.42, 0.04, 0.38)
      .box(brass, 0, 0.18, 0, 0.92, 0.075, 0.78).box(ink, 0, 0.58, 0.385, 0.75, 0.215, 0.04);
    quill(b, 0.12, 1.17, -0.05, 1, 0.91);
    for (const s of sides) {
      b.box(ink, s*0.35, 0.09, 0.22, 0.29, 0.17, 0.5).box(0x6554aa, s*0.38, 0.101, 0.42, 0.2, 0.11, 0.18)
        .box(0x8978c9, s*0.445, 0.62, -0.13, 0.06, 0.095, 0.22).box(ink, s*0.458, 0.42, 0.06, 0.04, 0.28, 0.15);
    }
  }), part('ink.eyes', b => {
    for (const s of sides) b.box(0x81f9ef, s*0.198, 0.579, 0.417, 0.134, 0.083, 0.04, s*0.3);
  }, true));
  const barrel = part('ink.nib', b => b.box(brass, 0, 0, 0, 0.29, 0.26, 0.285)
    .box(gold, 0, 0, 0.145, 0.36, 0.31, 0.08).box(ink, 0, 0, 0.195, 0.24, 0.2, 0.035));
  const charge = part('ink.charge', b => b.box(0xc495ff, 0, 0, 0, 0.16, 0.16, 0.16, 0.785), true);
  charge.position.z = 0.223;
  barrel.add(charge);
  barrel.position.set(0, 0.345, 0.412);
  body.add(barrel);
  return actor(root, 1.65, [0x6153b3, ink, gold], (_, t, opts) => {
    const aim = opts?.action === 'aiming';
    const k = aim ? 1 - Math.max(0, opts?.timer ?? 0) / 0.35 : 0;
    const bounce = Math.abs(Math.sin(t*5.5));
    body.scale.y = 0.96 + 0.06*bounce + k*0.11;
    body.position.y = opts?.moving ? bounce*0.12 : 0;
    barrel.rotation.x = -0.17-k*0.15;
    barrel.position.z = 0.42 - 0.09*k;
    charge.scale.setScalar(0.28 + k*1.65);
  });
}

export function shelfGuard(): VoxelRigHandle {
  const root = new THREE.Group(), torso = new THREE.Group();
  root.add(torso);
  torso.add(part('guard.carcase', b => {
    b.box(timber, 0, 1.13, 0, 1.13, 1.55, 0.69).box(ink, 0, 1.08, 0.12, 1.02, 1.29, 0.54);
    for (const y of [0.44, 1.02, 1.62, 1.97]) b.box(oak, 0, y, 0, 1.25, 0.11, 0.87);
    for (let i=0; i<6; i++) {
      const h = [0.45,0.35,0.42][i%3];
      b.box([ruby,lapis,jade,gold,plum,silver][i], (i-2.5)*0.15, 0.5+h/2, 0.38, 0.135, h, 0.18);
      b.box(paper, (i-2.5)*0.15, 0.59, 0.478, 0.108, 0.035, 0.025);
    }
    for (const s of sides) {
      b.box(brass, s*0.53, 1.21, 0.385, 0.1, 1.56, 0.11)
        .box(iron, s*0.3, 0.24, 0, 0.4, 0.47, 0.48).box(ink, s*0.3, 0.1, 0.08, 0.49, 0.2, 0.67)
        .box(gold, s*0.27, 1.49, 0.46, 0.48, 0.075, 0.09, s*0.16)
        .box(iron, s*0.73, 1.65, 0, 0.45, 0.5, 0.75).box(brass, s*0.73, 1.78, 0, 0.49, 0.08, 0.77);
    }
    b.box(iron, 0, 1.94, 0, 1.37, 0.18, 0.92).box(gold, 0, 1.91, 0.485, 0.23, 0.23, 0.08, 0.785);
  }), part('guard.glare', b => {
    for (const s of sides) b.box(0xff9931, 0.24*s, 1.34, 0.403, 0.22, 0.104, 0.051, s*0.19);
  },true));
  const fists = sides.map(s => {
    const arm = part('guard.hammer', b => {
      b.box(timber, 0, -0.4, 0, 0.295, 0.83, 0.38).box(iron, 0, -0.83, 0.05, 0.55, 0.61, 0.59);
      for (const y of [-0.6,-1.06]) b.box(gold, 0, y, 0.05, 0.6, 0.1, 0.645);
      for (const x of [-0.16,0,0.16]) b.box(silver, x, -0.83, 0.36, 0.115, 0.28, 0.09);
    });
    arm.position.set(0.843*s, 1.55, 0.06);
    torso.add(arm);
    return arm;
  });
  return actor(root, 2.25, [timber, oak, gold], (_, t, opts) => {
    const charging = opts?.action === 'slam_windup';
    const left = opts?.timer ?? 0;
    const raise = charging ? Math.min(1, (0.95-left)*2.7, left*9) : 0;
    const slam = opts?.action === 'recover' ? Math.max(0,(left-0.75)*2.5) : 0;
    torso.position.y = -0.26*slam + (opts?.moving ? Math.abs(Math.sin(t*4))*0.07 : 0);
    torso.rotation.x = slam*0.18 - raise*0.08;
    const swing = opts?.moving ? Math.sin(t*4)*0.31 : 0;
    fists[0].rotation.x = -0.24 - 2.22*raise + swing;
    fists[1].rotation.x = -0.24 - 2.22*raise - swing;
  });
}

export function catalogKeeper(): VoxelRigHandle {
  const root = new THREE.Group(), robe = new THREE.Group();
  root.add(robe);
  robe.add(part('keeper.coat', b => {
    // A faceless registrar, wearing a split academic gown and a row of index cards.
    b.box(ink, 0, 1.14, 0, 0.91, 1.37, 0.61).box(indigo, 0, 0.64, 0, 1.22, 0.54, 0.76)
      .box(gold, 0, 0.392, 0, 1.26, 0.085, 0.8).box(ruby, 0, 1.08, 0.35, 0.29, 1.54, 0.115)
      .box(ink, 0, 2.17, 0, 0.78, 0.83, 0.68).box(brass, 0, 1.8, 0.02, 1.22, 0.18, 0.75)
      .box(ivory, 0, 1.93, 0.277, 0.81, 0.15, 0.26)
      .box(indigo, 0, 2.77, 0, 0.74, 0.46, 0.71).box(gold, 0, 2.63, 0, 0.84, 0.08, 0.78)
      .box(ink, 0, 3.018, 0, 1.3, 0.105, 1.3, 0, 0, 0.32)
      .box(gold, 0, 3.11, 0, 0.19, 0.11, 0.19).box(gold, 0.77, 2.79, 0.38, 0.055, 0.57, 0.065)
      .box(ruby, 0.77, 2.52, 0.38, 0.14, 0.21, 0.14);
    for (const s of sides) {
      b.box(lapis, 0.37*s, 1.16, 0.341, 0.33, 1.39, 0.14, s*0.11)
        .box(gold, 0.219*s, 1.15, 0.432, 0.049, 1.32, 0.074, s*0.116)
        .box(indigo, s*0.632, 1.48, 0, 0.391, 0.79, 0.57, s*0.28)
        .box(gold, s*0.65, 1.66, 0, 0.445, 0.095, 0.62, s*0.28)
        .box(paper, s*0.17, 2.246, 0.38, 0.25, 0.25, 0.08, 0.785)
        .box(ink, s*0.17, 2.246, 0.429, 0.208, 0.208, 0.041, 0.785);
      for (let j=0; j<3; j++) b.box(j===1 ? paper : ivory, s*(0.4+0.07*j), 2.17-j*0.12, 0.01, 0.23, 0.51, 0.61, s*0.21);
    }
    star(b, 0, 1.52, 0.474, 0.208, gold);
    quill(b, -0.47, 2.81, 0.22, -1, 0.95);
    b.box(0x552525, -0.665, 1.29, 0.58, 0.636, 0.8, 0.18, 0.25, -0.39);
    for (let i=0;i<4;i++) b.box(i%2 ? paper : ivory, -0.711+i*0.025, 1.278+i*0.028, 0.685+i*0.014,
      0.58, 0.69, 0.033, 0.25, -0.39);
  }), part('keeper.spectacles', b => {
    for (const s of sides) b.box(0x86ffff, 0.17*s, 2.24, 0.46, 0.084, 0.14, 0.04);
  }, true));
  const key = part('keeper.key', b => {
    b.box(brass, 0, 0, 0, 0.11, 2.46, 0.14).box(gold, 0, 0, 0.059, 0.055, 2.47, 0.067);
    for (const s of sides) {
      b.box(gold, 0.188*s, 1.25, 0, 0.1, 0.49, 0.139, s*0.785);
      b.box(gold, 0.188*s, 0.948, 0, 0.1, 0.49, 0.139, -s*0.785);
      b.box(gold, 0.075, -0.959+s*0.12, 0, 0.32, 0.115, 0.15);
    }
    b.box(jade, 0, 1.1, 0, 0.214, 0.214, 0.19, 0.785).box(ivory, 0, 0.05, 0, 0.272, 0.32, 0.32);
  });
  key.position.set(0.91, 1.24, 0.44);
  robe.add(key);
  const cards = part('keeper.index', b => {
    for (let i=0; i<6; i++) {
      const a = i*Math.PI/3, x = Math.sin(a), z = Math.cos(a);
      b.box(ivory, x*1.34, 0, z*1.34, 0.28, 0.414, 0.035, 0.2, 0, a);
      b.box(ruby, x*1.34, 0.124, z*1.34, 0.21, 0.046, 0.045, 0.2, 0, a);
    }
  });
  root.add(cards);
  return actor(root, 3.5, [lapis, ivory, gold, ruby], (_,t,opts) => {
    const attack = opts?.action === 'strike_windup';
    const cyclone = opts?.action === 'whirlwind_windup';
    const rise = attack ? Math.min(1,(0.85-(opts?.timer ?? 0))*3) : 0;
    robe.position.y = opts?.staggered ? -0.26 : 0.075*Math.sin(t*3.1);
    robe.rotation.x = opts?.staggered ? 0.31 : -rise*0.11;
    key.rotation.x = -0.21 + rise*0.59;
    key.rotation.z = -0.095 + Math.sin(t*2)*0.082 - 0.21*rise;
    key.position.y = 1.24 + 0.39*rise;
    cards.visible = (opts?.phase ?? 1) >= 2;
    cards.position.y = (cyclone ? 1.45 : 0.73) + Math.sin(t*3)*0.1;
    cards.rotation.set(0.18, t*(cyclone ? 4.8 : 0.94), 0.07);
  });
}

export function grimoire(): VoxelRigHandle {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const leaves = sides.map(s => {
    const cover = part('grimoire.leaf'+s, b => {
      b.box(ink, 0.8*s, 0, -0.12, 1.64, 2.24, 0.25)
        .box(indigo, 0.8*s, 0, -0.246, 1.44, 2.037, 0.076)
        .box(gold, 0.81*s, 0, -0.295, 0.88, 0.88, 0.071, 0.785)
        .box(lapis, 0.81*s, 0, -0.342, 0.73, 0.73, 0.044, 0.785);
      star(b, 0.81*s, 0, -0.396, 0.405, gold);
      for (let i=0; i<4; i++) b.box([brass,paper,0xd49c61,ivory][i], s*(0.782-i*0.02),0,0.054+i*0.069,1.51-i*0.045,2.07-i*0.038,0.081);
      for (const d of sides) {
        b.box(gold, 1.486*s, 1.014*d, -0.046, 0.39, 0.236, 0.49)
          .box(gold, 1.588*s, 0.925*d, -0.05, 0.18, 0.4, 0.44)
          .box(ruby, 1.512*s, 0.99*d, 0.21, 0.101, 0.106, 0.07, 0.785)
          .box(brass, 0.763*s, 0.848*d, 0.314, 1.05, 0.031, 0.026);
      }
      for (let i=0; i<8; i++) {
        const y=0.63-i*0.17;
        const w=[0.38,0.585,0.49,0.633][i%4];
        b.box(i === 0 || i === 5 ? ruby : 0x694134, (1.235-w/2)*s, y, 0.315, w, 0.049, 0.026);
        b.box(brass, 1.309*s, y, 0.315, 0.047, 0.065, 0.025);
      }
      b.box(ruby, s*1.06, -1.03, 0.18, 0.174, 0.813, 0.046, -s*0.048)
        .box(gold, s*1.047, -1.33, 0.211, 0.166, 0.064, 0.06);
    });
    body.add(cover);
    return cover;
  });
  const halo = part('grimoire.halo', b => {
    for (let i=0; i<40; i++) {
      const a=i*Math.PI/20, x=Math.sin(a), y=Math.cos(a);
      b.box(i%5===0 ? ivory : gold, 1.56*x,1.56*y,-0.52,0.25,0.045,0.055,-a);
      if (i%5===0) {
        b.box(brass,1.64*x,1.64*y,-0.52,0.24,0.24,0.1,Math.PI/4-a);
        b.box(0x76f7ff,1.64*x,1.64*y,-0.455,0.145,0.145,0.058,Math.PI/4-a);
      }
    }
  });
  const binding = part('grimoire.seal', b => {
    b.box(brass, 0,0,0,0.322,2.33,0.49);
    for (const s of sides) {
      b.box(gold,0,1.129*s,0,0.453,0.154,0.53).box(gold,0,0.847*s,0,0.38,0.075,0.52);
      b.box(indigo,s*0.117,0,0.245,0.071,1.63,0.095);
    }
    b.box(gold,0,0,0.42,0.864,0.864,0.345,0.785)
      .box(ink,0,0,0.579,0.714,0.714,0.166,0.785)
      .box(0x146589,0,0,0.677,0.55,0.55,0.106,0.785);
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      b.box(i%2===0?gold:brass, 0.602*Math.sin(a),0.602*Math.cos(a),0.455,0.106,i%2===0?0.39:0.184,0.135,-a);
    }
  });
  const eye = part('grimoire.eye', b => {
    b.box(0x76faff,0,0,0.78,0.409,0.409,0.105,0.785)
      .box(ink,0,0,0.85,0.115,0.381,0.095)
      .box(0xffffff,0.08,0.129,0.906,0.106,0.102,0.055);
  },true);
  const loosePage = part('grimoire.turn',b => {
    b.box(0xfff4d5, 0.682,0,0,1.31,1.79,0.022);
    for (let i=0;i<6;i++) b.box(i===0?ruby:brass,0.86,0.55-i*0.194,0,0.61,0.047,0.031);
  });
  loosePage.position.z = 0.354;
  const flare = part('grimoire.crown',b => {
    for (const s of sides) for(let i=0;i<3;i++) {
      b.box(i===1 ? 0xffb145 : 0xff503a,s*(1.33+i*0.253),0.867-i*0.31,-0.157,0.158,0.843,0.18,-s*(0.46+i*0.21));
    }
  },true);
  body.add(halo,binding,loosePage,eye,flare);
  return actor(root, 3.8, [gold, indigo, ivory, ruby, 0x61ddf4], (dt,t,opts) => {
    const phase = opts?.phase ?? 1;
    const charging = opts?.action?.endsWith('_windup');
    const open = opts?.staggered ? 1.06 : (charging ? 0.17 : 0.38) + 0.113*Math.sin(t*3.8);
    body.position.y = (opts?.staggered ? 1.33 : 1.86) + Math.sin(t*2.8)*0.134;
    body.rotation.x = opts?.staggered ? 0.23 : -0.29;
    leaves[0].rotation.y = open;
    leaves[1].rotation.y = -open;
    halo.rotation.z += dt*(charging ? 1.95 : phase*0.24);
    flare.visible = phase === 3;
    flare.scale.setScalar(1+0.04*Math.sin(t*8));
    const turn = (t%2.6)/0.82;
    loosePage.visible = phase >= 2 && turn < 1 && !opts?.staggered;
    loosePage.rotation.y = -open - (Math.PI-2*open)*Math.min(1,turn);
    eye.scale.y = opts?.staggered ? 0.14 : charging ? 1.32 : 0.94+0.105*Math.sin(t*3);
  });
}
