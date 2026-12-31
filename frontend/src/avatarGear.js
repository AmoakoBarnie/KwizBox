import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute,
  Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three'
import { uniformFor } from './avatarStyles.js'
import { tailor } from './avatarSurface.js'

// Original mesh space faces +X. Fit the accessories in front-view coordinates
// (right, up, forward), then bind each group once to the corresponding joint.
const fits = {
  youth: {
    male:   { eyes: [0, 4.2, 0.51, 0.18, 0.14], crown: [-0.02, 4.49, 0.01, 0.49], tie: [3.45, 0.33], wrist: [-0.411, 3.05, 0.452, -0.9] },
    female: { eyes: [0.05, 4.17, 0.49, 0.16, -0.12], crown: [0.04, 4.48, -0.015, 0.45], tie: [3.46, 0.32], wrist: [0.714, 2.26, 0.15, 0.1] },
  },
  shs: {
    male:   { eyes: [0.015, 4.38, 0.55, 0.128, -0.08], crown: [0.02, 4.61, 0.18, 0.39], tie: [3.73, 0.437], wrist: [-0.568, 2.71, 0.20, 0.1] },
    female: { eyes: [-0.025, 4.42, 0.455, 0.13, 0.14], crown: [-0.015, 4.64, 0.09, 0.39], tie: [3.8, 0.315], wrist: [0.514, 3.46, 0.322, 0.75] },
  },
}
const sphere = new SphereGeometry(1, 14, 10)
const dome = new SphereGeometry(1, 24, 12, 0, Math.PI*2, 0, Math.PI/2)
const tube = new CylinderGeometry(1, 1, 1, 8)
const curl = new SphereGeometry(1, 7, 5)
const cylinder = new CylinderGeometry(1, 1, 1, 24)
const box = new BoxGeometry()
const up = new Vector3(0, 1, 0)
const gold = '#ffc143', ink = '#1a1830', silk = '#f7f1df'

// Combine opaque primitives into one vertex-coloured mesh per moving part.
// The same indexed triangles go to the depth buffer in both renderers.
function parts() {
  const points = [], normals = [], colours = [], indices = []
  const point = new Vector3(), normal = new Vector3(), q = new Quaternion()
  function add(geo, colour, x, y, z, w, h, d, rotation) {
    if (rotation?.isQuaternion) q.copy(rotation)
    else q.setFromEuler(new Euler(...(rotation || [0, 0, 0])))
    const { position, normal: ns } = geo.attributes
    const base = points.length / 3, c = new Color(colour)
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i)
      point.set(point.x * w, point.y * h, point.z * d).applyQuaternion(q)
      normal.fromBufferAttribute(ns, i)
      normal.set(normal.x / w, normal.y / h, normal.z / d).normalize().applyQuaternion(q)
      points.push(point.z + z, point.y + y, -point.x - x)
      normals.push(normal.z, normal.y, -normal.x)
      colours.push(c.r, c.g, c.b)
    }
    for (let i = 0; i < geo.index.count; i++) indices.push(base + geo.index.getX(i))
  }
  function line(a, b, r, color) {
    const v = new Vector3(...b).sub(new Vector3(...a))
    const length = v.length()
    if (length < 1e-5) return
    const mid = a.map((n, i) => (n + b[i]) * 0.5)
    add(tube, color, ...mid, r, length + r * 0.34, r, new Quaternion().setFromUnitVectors(up, v.normalize()))
  }
  function bind(mesh, joint, fallback) {
    if (!indices.length) return null
    const bones = mesh.skeleton.bones
    const bone = bones.find(b => b.name === joint) || bones[fallback]
    const geo = new BufferGeometry()
    for (const [key, values] of [['position', points], ['normal', normals], ['color', colours]]) {
      geo.setAttribute(key, new Float32BufferAttribute(values, 3))
    }
    geo.setIndex(indices)
    geo.applyMatrix4(new Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[bones.indexOf(bone)], mesh.bindMatrix))
    const item = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }))
    item.userData.avatarGear = true
    bone.add(item)
    return item
  }
  return { add, line, bind }
}

function hair({ add, line }, fit, style, hat) {
  if (style === 'original') return
  const [x,y,z,s] = fit.crown
  const tight = hat !== 'none'
  const black = '#241719', highlights = ['#392325', '#2a1b1e', '#472b27', '#301c1d']
  // A deterministic curl distribution keeps the silhouette still while moving.
  function puff(cx, cy, cz, rx, ry, rz, count) {
    add(sphere, black, cx, cy, cz, rx, ry, rz)
    for (let i = 0; i < count; i++) {
      const t = i * 2.39996, v = 1 - 2 * (i + 0.5) / count
      const h = Math.sqrt(1 - v * v), r = rx * (0.16 + 0.048 * Math.sin(i * 7))
      add(curl, highlights[i % 4], cx + Math.cos(t)*rx*h, cy + v*ry, cz + Math.sin(t)*rz*h, r, r, r)
    }
  }
  if (style === 'twists' && !tight) {
    puff(x,y+s*0.38,z-0.06,s*0.94,s*0.52,s*0.82,110)
  }
  if (style === 'curls') {
    puff(x, y + s*(tight ? 0.03 : 0.37), z - 0.035, s*(tight ? 0.94 : 1.06), s*(tight ? 0.43 : 0.86), s*(tight ? 0.91 : 1.02), 154)
  }
  for (const sign of [-1,1]) {
    if (style === 'puffs') {
      const cx = x + sign * s * (tight ? 1.04 : 0.87)
      puff(cx, y + s*(tight ? -0.02 : 0.46), z - 0.12, s*0.58, s*0.61, s*0.58, 85)
      add(sphere, gold, cx - sign*s*0.4, y + s*(tight ? -0.11 : 0.2), z - 0.02, 0.065, 0.11, 0.1)
    } else if (style === 'twists') {
      for (let strand = 0; strand < 5; strand++) {
        let prev
        const length = 12 + (strand % 3) * 2
        for (let i = 0; i < length; i++) {
          const t = i / length
          const pos = [x + sign*s*(0.48 + Math.sin(Math.min(1, t*3)*1.57)*0.55 + 0.035*Math.sin(i*2)),
            y + s*(tight ? 0.46 : 0.66) - t*s*2.36, z + s*(0.66 - 0.34*strand + 0.075*Math.cos(t*4))]
          if (prev) line(prev, pos, s*0.108, black)
          add(curl, i >= length-2 ? (i === length-1 ? '#11ae91' : gold) : highlights[i%4], ...pos, s*0.125, s*0.152, s*0.122)
          prev = pos
        }
      }
    }
  }
}

function hat({ add }, fit, style, uniform) {
  if (style === 'none') return
  const [x,y,z,s] = fit.crown, r = s*1.17
  const crown = uniform.id === 'classic' ? '#273965' : uniform.fabric
  const stripe = uniform.trim
  if (style === 'kente_cap') {
    add(cylinder, '#bf3826', x,y+r*0.34,z, r,r*0.77,r)
    for (const k of [0.01,0.62,0.73]) add(cylinder, gold, x,y+k*r,z, r*1.02,r*0.065,r*1.02)
    add(dome, '#bf3826', x,y+r*0.72,z, r,r*0.15,r)
    for (let i = 0; i < 24; i++) {
      const a = i*Math.PI/12
      const at = k => [x+Math.sin(a)*r,y+r*k,z+Math.cos(a)*r]
      add(box, i%2 ? '#138458' : '#ffb829', ...at(0.34), r*0.22,r*0.46,r*0.04,[0,a,0])
      add(box, i%2 ? gold : ink, ...at(0.34), r*0.145,r*0.145,r*0.07,[0,a,Math.PI/4])
    }
  } else if (style === 'school_cap') {
    add(dome,crown,x,y+0.02,z,r,r*0.88,r)
    add(cylinder,crown,x,y+0.04,z,r,r*0.21,r)
    add(sphere,crown,x,y+0.012,z+r*0.82,r*0.93,0.048,r*0.76,[0.085,0,0])
    add(sphere,stripe,x,y+r*0.91,z,0.055,0.035,0.055)
    add(sphere,stripe,x,y+r*0.37,z+r*0.942,r*0.17,r*0.18,0.03,[-0.28,0,0])
  } else if (style === 'beanie') {
    add(dome,'#d64446',x,y+r*0.08,z,r,r*0.98,r)
    add(cylinder,'#9b293e',x,y+r*0.11,z,r*1.04,r*0.33,r*1.04)
    add(cylinder,'#ff9483',x,y+r*0.21,z,r*1.05,0.03,r*1.05)
    add(sphere,silk,x,y+r*1.08,z,r*0.255,r*0.255,r*0.255)
  } else if (style === 'sun_hat') {
    add(cylinder,'#efb75b',x,y+r*0.36,z,r,r*0.79,r)
    add(cylinder,crown,x,y+r*0.15,z,r*1.015,r*0.23,r*1.015)
    add(sphere,'#ffce75',x,y,z,r*1.46,0.06,r*1.47)
    add(dome,'#ffd079',x,y+r*0.74,z,r*1.01,0.063,r*1.01)
  }
}

function glasses({ add, line }, fit) {
  const [x,y,z,s,angle] = fit.eyes
  const lens = (u,v,d=0) => [x+u*s, y+(v+angle*u)*s,z+d*s]
  for (const sign of [-1,1]) {
    let prev
    for (let i = 0; i <= 22; i++) {
      const a = i*Math.PI/11
      const pos = lens(sign*(1+0.84*Math.cos(a)), 0.72*Math.sin(a), -0.07*Math.cos(a))
      if (prev) line(prev,pos,s*0.08,ink)
      prev = pos
    }
    line(lens(sign*1.79,0.18), lens(sign*2.42,0.04,-2.68),s*0.091,ink)
    add(sphere,gold,...lens(sign*1.84,0.12,0.04),0.022,0.023,0.017)
  }
  line(lens(-0.20,0.14,0.08),lens(0.20,0.14,0.08),0.017,ink)
}

function accessory(body, arm, fit, item, uniform, senior) {
  const { add, line } = body
  const [y,z] = fit.tie
  if (item === 'bow_tie') {
    for (const sign of [-1,1]) add(sphere,'#b61940',sign*0.107,y,z,0.114,0.086,0.05,[0,0,sign*0.24])
    add(sphere,'#ec405a',0,y,z+0.03,0.062,0.06,0.048)
  }
  if (item === 'necklace') {
    for (const sign of [-1,1]) {
      line([sign*0.19,y+0.21,z-0.1],[sign*0.15,y-0.08,z+0.047],0.018,gold)
      line([sign*0.15,y-0.08,z+0.047],[0,y-0.2,z+0.10],0.018,gold)
    }
    add(sphere,gold,0,y-0.22,z+0.109,0.084,0.092,0.025)
    add(sphere,'#058a81',0,y-0.22,z+0.13,0.052,0.056,0.02)
  }
  if (item === 'watch') {
    const [x,wy,wz,roll] = fit.wrist
    arm.add(cylinder,ink,x,wy,wz,0.121,0.11,0.135,[0,0,roll])
    arm.add(sphere,gold,x,wy,wz+0.132,0.098,0.098,0.041)
    arm.add(sphere,'#183f63',x,wy,wz+0.168,0.07,0.07,0.014)
    arm.line([x,wy,wz+0.185],[x-0.02,wy+0.046,wz+0.185],0.009,silk)
    arm.line([x,wy,wz+0.185],[x+0.042,wy,wz+0.185],0.009,silk)
  }
  if (item === 'school_bag') {
    // The models already carry a satchel or backpack. Embellish the strap.
    const cx = senior ? -0.38 : -0.27
    add(sphere,gold,cx,y-0.035,z+0.029,0.068,0.068,0.035)
    add(box,uniform.fabric,cx,y-0.035,z+0.063,0.06,0.06,0.014,[0,0,Math.PI/4])
  }
}

export function dressAvatar(mesh, type, gender, look) {
  const fit = fits[type][gender]
  const uniform = uniformFor(look.outfit)
  const previous = mesh.material
  const map = tailor(mesh, type, gender, look)
  if (map) {
    mesh.material = previous.clone()
    mesh.material.onBeforeCompile = previous.onBeforeCompile
    mesh.material.map = map
  }
  const head = parts(), body = parts(), arm = parts()
  hair(head, fit, look.hair, look.hat)
  hat(head, fit, look.hat, uniform)
  if (look.accessory === 'glasses') glasses(head, fit)
  accessory(body, arm, fit, look.accessory, uniform, type === 'shs')
  const extras = [head.bind(mesh, 'head', 1), body.bind(mesh, 'chest', 0),
    arm.bind(mesh, gender === 'female' ? 'right_lower_arm' : 'left_lower_arm', type === 'youth' && gender === 'female' ? 11 : 0)]
  return () => {
    if (map) {
      mesh.material.dispose()
      map.dispose()
      mesh.material = previous
    }
    for (const part of extras) if (part) {
      part.removeFromParent()
      part.geometry.dispose()
      part.material.dispose()
    }
  }
}
