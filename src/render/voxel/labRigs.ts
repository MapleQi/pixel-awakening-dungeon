import * as THREE from 'three';
import { Inlay, part } from './inlay';
import type { VoxelRigHandle } from './voxelMobFactory';
import { actor } from './libraryRigs';

const dark = 0x182433, iron = 0x344854, brass = 0xd18a3e, gold = 0xffd178, jade = 0x24605f;
const mint = 0x94e7c6, acid = 0xb9f437, lime = 0x68a523, white = 0xfff1d2, glass = 0x9edddd;
const red = 0xc73542, purple = 0x713495, amber = 0xff882d;
const sides = [-1,1];

function flask(b: Inlay, x: number, y: number, z: number, color: number, k: number) {
  b.box(glass,x,y,z,0.36*k,0.38*k,0.36*k).box(color,x,y-0.025*k,z,0.38*k,0.25*k,0.38*k)
    .box(white,x-0.11*k,y+0.03*k,z+0.2*k,0.048*k,0.14*k,0.03*k)
    .box(jade,x,y+0.255*k,z,0.17*k,0.17*k,0.17*k).box(gold,x,y+0.355*k,z,0.24*k,0.08*k,0.24*k)
    .box(0x925435,x,y+0.425*k,z,0.15*k,0.07*k,0.15*k);
}

function slime() {
  const root = new THREE.Group();
  const body = part('slime.body',b => {
    b.box(0x337440,0,0.14,0,1.07,0.2,0.87).box(lime,0,0.37,0,0.93,0.52,0.82)
      .box(0x92d135,-0.04,0.64,-0.03,0.74,0.29,0.65).box(acid,-0.07,0.81,-0.03,0.47,0.1,0.4)
      .box(dark,0,0.29,0.426,0.32,0.1,0.045).box(white,0.09,0.3,0.46,0.06,0.1,0.05)
      .box(0xefff93,-0.23,0.71,0.307,0.14,0.09,0.04).box(mint,0.26,0.83,0.01,0.19,0.15,0.16);
    for (const i of sides) {
      b.box(dark,i*0.207,0.49,0.408,0.19,0.15,0.05,i*0.19).box(0xffdd57,i*0.2,0.485,0.443,0.064,0.099,0.034)
        .box(0x75be2b,i*0.45,0.1,0.29,0.29,0.16,0.4);
    }
  });
  root.add(body);
  return actor(root,0.98,[lime,acid,jade],(_,t,o) => {
    const hop = Math.max(0,Math.sin(t*7));
    body.position.y = o?.moving ? hop*hop*0.21 : 0;
    const stretch = 1+Math.cos(t*7)*(o?.moving ? 0.14 : 0.055);
    body.scale.set(1/stretch,stretch,1/stretch);
    body.rotation.z = Math.sin(t*3)*0.08;
  });
}

function volatile() {
  const root = new THREE.Group();
  const body = part('flask.silk',b => {
    flask(b,0,0.58,0,purple,1.95);
    b.box(dark,0,0.62,0,0.78,0.21,0.78).box(amber,0,0.62,0.405,0.23,0.23,0.07,0.78)
      .box(dark,0,0.625,0.45,0.047,0.17,0.04).box(brass,0,0.28,0,0.82,0.09,0.82);
    for (const i of sides) b.box(iron,i*0.22,0.135,0,0.22,0.21,0.37).box(gold,i*0.22,0.09,0.18,0.25,0.11,0.18);
    b.box(dark,0.092,1.53,0,0.075,0.34,0.08,-0.55);
  });
  const spark = part('flask.spark',b => b.box(0xffb339,0,0,0,0.21,0.21,0.21,0.7),true);
  root.add(body,spark);
  return actor(root,1.8,[amber,purple,mint],(_,t,o) => {
    const primed = o?.action === 'fuse';
    const swelling = primed ? 1+0.35*(1-(o?.timer ?? 0))+0.06*Math.sin(42*t) : 1;
    body.scale.setScalar(swelling);
    body.rotation.z = Math.sin(13*t)*0.11;
    body.position.y = Math.abs(Math.sin(13*t))*0.085;
    spark.position.set(0.2,1.68*swelling,0);
    spark.scale.setScalar(primed ? 1.7+Math.sin(t*35) : 0.64);
  });
}

function chemist(id: string) {
  const root = new THREE.Group(), torso = new THREE.Group();
  const chief = id === 'lab_supervisor', support = id === 'lab_buffer';
  const cloth = chief ? 0xf3ebd8 : support ? 0x9d2945 : 0x266568;
  const dye = support ? red : acid;
  const coat = part(id+'.coat',b => {
    b.box(dark,0,0.34,0,0.52,0.54,0.31).box(cloth,0,0.605,0,0.67,0.8,0.4)
      .box(iron,0,0.72,0.212,0.15,0.58,0.04).box(0x693f2b,0,0.52,0,0.74,0.12,0.46)
      .box(gold,0,0.52,0.249,0.15,0.12,0.06).box(dark,0,1.29,0,0.61,0.58,0.55)
      .box(cloth,0,1.54,-0.04,0.73,0.23,0.63).box(dark,0,1.44,0,0.81,0.09,0.73)
      .box(brass,0,1.18,0.37,0.18,0.18,0.24).box(iron,0,1.12,0.5,0.15,0.1,0.12);
    for (const k of sides) {
      b.box(cloth,0.22*k,0.33,0,0.27,0.41,0.49,k*0.15).box(white,0.12*k,0.89,0.226,0.09,0.28,0.045,k*0.5)
        .box(brass,0.161*k,1.33,0.307,0.269,0.23,0.12).box(dye,0.161*k,1.33,0.376,0.175,0.145,0.04)
        .box(white,0.161*k-0.04,1.368,0.405,0.05,0.045,0.025);
      if (chief) {
        b.box(iron,0.293*k,0.96,-0.322,0.3,1.08,0.31).box(k > 0 ? 0x96d827 : 0xa25eda,0.31*k,1,-0.33,0.32,0.65,0.34)
          .box(gold,0.32*k,1.4,-0.32,0.34,0.12,0.35).box(brass,0.45*k,1.23,-0.06,0.1,0.12,0.58)
          .box(white,0.33*k,1.7,0,0.24,0.27,0.41,-k*0.49);
      }
    }
    if (support) b.box(white,0,1.595,0.29,0.12,0.28,0.06).box(white,0,1.595,0.3,0.28,0.1,0.06);
  });
  torso.add(coat);
  const arm = part(id+'.arm',b => b.box(cloth,0,-0.2,0,0.22,0.52,0.26).box(dark,0,-0.48,0,0.23,0.2,0.24));
  const hand = part(id+'.bottle',b => flask(b,0,0,0,dye,0.92));
  hand.position.set(0,-0.53,0.19);
  arm.position.set(-0.45,0.96,0); arm.add(hand);
  const other = part(id+'.other',b => {
    b.box(cloth,0.45,0.74,0,0.21,0.56,0.27,0.09).box(dark,0.46,0.44,0,0.215,0.22,0.26);
    if (chief) b.box(brass,0.54,0.3,0.18,0.26,0.28,0.26).box(gold,0.54,0.16,0.18,0.39,0.09,0.39);
  });
  torso.add(arm,other);
  const legs = sides.map(k => {
    const leg = part('lab.boot',b => b.box(iron,0,-0.15,0,0.22,0.31,0.3).box(dark,0,-0.29,0.04,0.25,0.13,0.41));
    leg.position.set(0.155*k,0.37,0); torso.add(leg); return leg;
  });
  root.add(torso);
  if (chief) torso.scale.setScalar(1.34);
  return actor(root,chief ? 2.62 : 1.87,[cloth,dark,brass,dye],(_,t,o) => {
    const walk = o?.moving ? Math.sin(t*10) : 0;
    const drinking = o?.action === 'drink';
    torso.position.y = 0.045*Math.abs(walk);
    torso.rotation.x = drinking ? -0.16 : Math.sin(t*2.8)*0.025;
    arm.rotation.x = drinking ? -2.26 : o?.action?.startsWith('throw') && (o.timer ?? 0)>0 ? -2.4 + 1.2*(o.timer ?? 0) : -0.5+walk*0.32;
    arm.rotation.z = drinking ? 0.64 : -0.17;
    other.rotation.x = o?.action === 'ring_bell' ? Math.sin(t*17)*0.4 : 0;
    legs.forEach((leg,i) => leg.rotation.x = sides[i]*walk*0.68);
  });
}

function golem() {
  const root = new THREE.Group(), hull = new THREE.Group();
  hull.add(part('golem.cuirass',b => {
    b.box(iron,0,0.97,0,1.09,1.01,0.83).box(jade,0,1.24,0,1.43,0.48,0.95)
      .box(brass,0,1.52,0,1.25,0.15,0.96).box(dark,0,1.24,0.53,0.72,0.34,0.19)
      .box(acid,0,1.26,0.645,0.55,0.105,0.06).box(brass,0,0.83,0.47,0.62,0.51,0.23)
      .box(dark,0,0.83,0.64,0.46,0.34,0.14).box(lime,0,0.83,0.72,0.28,0.17,0.035);
    for (const k of sides) b.box(dark,k*0.36,0.31,0,0.51,0.65,0.63).box(brass,k*0.36,0.16,0.09,0.55,0.29,0.79)
      .box(brass,k*0.42,1.72,-0.23,0.24,0.48,0.27).box(iron,k*0.42,1.98,-0.23,0.32,0.12,0.36)
      .box(mint,k*0.42,1.73,-0.23,0.27,0.2,0.31);
  }));
  const arms = sides.map(k => {
    const arm = part('golem.arm',b => b.box(iron,0,0,0,0.48,0.81,0.64).box(brass,0,0.32,0,0.6,0.39,0.76)
      .box(jade,0,-0.42,0.07,0.59,0.49,0.78).box(gold,0,-0.21,0.07,0.61,0.1,0.81));
    arm.position.set(k*0.86,0.97,0); hull.add(arm); return arm;
  });
  root.add(hull);
  return actor(root,2.35,[jade,brass,iron,acid],(_,t,o) => {
    const walk = o?.moving ? Math.sin(t*6) : 0;
    hull.rotation.x = o?.action === 'charge_ready' ? 0.37 : o?.action === 'stunned' ? -0.21 : 0.04;
    hull.rotation.z = walk*0.067;
    arms.forEach((a,i) => a.rotation.x = o?.action === 'charge' ? -1.45 : sides[i]*walk*0.45);
  });
}

function reactor() {
  const root = new THREE.Group();
  const vessel = part('reactor.cloisonne',b => {
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6, x=Math.sin(a), z=Math.cos(a);
      for (const [r,y,w,h,c] of [[1.42,0.24,0.81,0.45,iron],[1.31,0.58,0.72,0.27,brass],
        [1.26,1.29,0.68,1.36,jade],[1.38,1.97,0.75,0.21,brass],[1.46,2.15,0.81,0.14,gold]]) {
        b.box(c,x*r,y,z*r,w,h,0.29,0,0,a);
      }
      b.box(iron,x*1.49,1.27,z*1.49,0.15,1.45,0.15,0,0,a)
        .box(gold,x*1.56,1.66,z*1.56,0.18,0.18,0.1,0,0,a)
        .box(mint,x*1.47,0.9,z*1.47,0.12,0.27,0.13,0,0,a);
    }
    for(const k of sides) b.box(brass,1.65*k,1.68,-0.12,0.4,2.3,0.43)
      .box(iron,1.65*k,2.87,-0.12,0.57,0.31,0.55).box(0x8465b8,1.65*k,2.34,-0.12,0.48,0.54,0.5);
    b.box(0x5c993e,0,2.06,0,2.16,0.22,2.16).box(0x79c139,0,2.09,0,2.09,0.25,2.09,0,0,Math.PI/4);
  });
  const eye = part('reactor.iris',b => b.box(0x341f48,0,0,0,1.81,1.23,1.23)
    .box(0x603474,0,0.2,0,1.49,1.22,1.48).box(white,0,0,0.72,1.41,0.81,0.26)
    .box(amber,0,0,0.885,0.76,0.83,0.12).box(dark,0,0,0.972,0.27,0.71,0.09)
    .box(white,-0.19,0.21,1.047,0.15,0.17,0.041));
  const cracks = part('reactor.cracks',b => {
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      for(let j=0;j<4;j++) b.box(0xffbc59,Math.sin(a)*1.55,0.68+0.37*j,Math.cos(a)*1.55,0.11,0.46,0.12,(j%2?1:-1)*0.4,0,a);
    }
  },true);
  root.add(vessel,eye,cracks);
  const arms = Array.from({length:6},(_,i) => {
    const mount = new THREE.Group();
    mount.rotation.y = (i+0.5)*Math.PI/3;
    root.add(mount);
    const arm = part('reactor.tendril',b => {
      for (let j=0;j<7;j++) {
        const w=0.44-j*0.043;
        b.box(j%2 ? 0x5b3667 : 0x774083,0,j*0.215,j*0.17,w,w+0.09,w,0,0.41)
          .box(j%2 ? 0xb96c9f : 0xf4a18b,0,j*0.215-0.05,j*0.17+w*0.61,w*0.55,w*0.46,0.11);
      }
    });
    arm.position.set(0,1.56,1.34); mount.add(arm); return arm;
  });
  return actor(root,3.9,[purple,brass,acid,iron],(_,t,o) => {
    const exposed = o?.phase === 3;
    cracks.visible = exposed;
    eye.position.set(0,(exposed?3.1:2.64)+0.12*Math.sin(3*t),0);
    eye.scale.y = Math.min(1,0.15+Math.abs(Math.sin(t*0.82))*10);
    eye.rotation.x = -0.21;
    eye.rotation.y = Math.sin(o?.aim ?? 0)*0.64;
    arms.forEach((a,i) => {
      const strike = o?.action === 'tentacle' && (o.timer ?? 0) > 0 && Math.cos((i+0.5)*Math.PI/3 - (o?.aim ?? 0)) > 0.75;
      a.rotation.x = strike ? 1.26-1.7*(o?.timer ?? 0) : Math.sin(t*2.7+i)*0.32;
      a.rotation.z = Math.sin(t*2+i)*0.24;
    });
  });
}

export function laboratoryRig(id: string): VoxelRigHandle {
  if (id === 'acid_slime') return slime();
  if (id === 'volatile_flask') return volatile();
  if (id === 'alchemy_golem') return golem();
  if (id === 'boss_reactor') return reactor();
  return chemist(id);
}
