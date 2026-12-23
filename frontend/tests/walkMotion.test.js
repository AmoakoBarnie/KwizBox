import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { Box3, Ray, Vector2, Vector3, MeshBasicMaterial, ShaderLib } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { advance, makeTrack } from '../src/walkMotion.js'
import { createHeroMotion } from '../src/heroMotion.js'
import { waveHand, wristHeight } from '../src/waveHand.js'
import { createWalkRig } from '../src/walkRig.js'

test('quiz speed changes integrate from the current stride, even after a pause', () => {
  const clock = { time: 0 }
  advance(clock, 10000, 1)
  for (let i = 1; i <= 5; i++) advance(clock, 10000 + 106 * i, 1)
  assert.ok(Math.abs(clock.time - 1) < 1e-6)
  assert.equal(advance(clock, 10530, 1.3), 1)
  assert.ok(Math.abs(advance(clock, 10636, 1.3) - 1.26) < 1e-6)
  assert.ok(advance(clock, 20000, 0.8) < 1.5)
})

test('paired walkers turn together and keep their spacing across phone and desktop widths', () => {
  for (const width of [240, 284, 354, 640]) {
    const [a, b] = [-1, 1].map(lane => makeTrack(width, 220, 0.88, lane))
    let last
    for (let i = 0; i <= (a.steps + 2) * 100; i++) {
      const time = i / 50
      const pose = a.at(time)
      assert.equal(pose.x, b.at(time).x)
      assert.ok(b.center - a.center >= 95)
      if (last) {
        assert.ok(Math.abs(pose.yaw - last.yaw) < 0.04)
        assert.ok(Math.abs(pose.x - last.x) * a.scale < 1.5)
      }
      last = pose
    }
    assert.ok(a.at(a.steps).x * a.scale - a.at(0).x * a.scale >= width - 194)
  }
})

// Exercise the real skinned vertices. Ignore the embedded WebP material
// because this check needs only the geometry and joint positions.
async function loadModel(name) {
  const file = await readFile(new URL('../public/assets/mascots-v2/animated/' + name + '_mascot.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({ name: 'skipTexture', loadMaterial() {
    return Promise.resolve(new MeshBasicMaterial())
  } }))
  const data = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
  return data.scene.getObjectByProperty('isSkinnedMesh', true)
}

for (const type of ['youth', 'shs']) {
  for (const gender of ['male', 'female']) {
    test(type + ' ' + gender + ' planted soles hold through a stride and a turn', async () => {
      const source = await loadModel(type + (gender === 'female' ? '_female' : ''))
      const { mesh, pose } = createWalkRig(source, type, gender)
      assert.notEqual(mesh.geometry, source.geometry)
      const { position, skinIndex } = mesh.geometry.attributes
      const lead = gender === 'male' ? 1 : -1
      const track = makeTrack(284, 220, 0.88, -lead)
      const p = new Vector3()
      for (const side of [-1, 1]) {
        const sole = []
        for (let i = 0; i < position.count; i++) {
          if (position.getY(i) < 0.06 && skinIndex.getW(i) === (side > 0 ? 4 : 7)) sole.push(i)
        }
        assert.ok(sole.length > 30)
        const shoe = mesh.skeleton.bones[side > 0 ? 4 : 7]
        const outsole = []
        for (let i = 0; i < position.count; i++) {
          if (position.getY(i) < 0.17 && skinIndex.getW(i) === (side > 0 ? 4 : 7)) outsole.push(i)
        }
        for (let step = side === lead ? 0 : 1; step < 2 * (track.steps + 2); step += 2) {
          // At the end of support the toe still touches while the heel
          // rises. On arrival, the heel carries the weight first.
          for (const direction of [-1, 1]) {
            const time = step + direction * 0.59
            const yaw = track.at(step).yaw - track.at(time).yaw
            pose({ time, body: track.at(time), track, lead })
            mesh.updateMatrixWorld(true)
            let ground = Infinity, contact
            for (const i of outsole) {
              mesh.getVertexPosition(i, p)
              if (p.y < ground) {
                ground = p.y
                contact = (p.x - shoe.position.x) * Math.cos(yaw) - (p.z - shoe.position.z) * Math.sin(yaw)
              }
            }
            assert.ok(Math.abs(ground) < 0.001, 'shoe must roll along the ground')
            assert.ok(direction > 0 ? contact > 0.22 : contact < 0, 'wrong end of shoe in contact')
          }
          let anchor
          for (const offset of [-0.5, -0.25, 0, 0.25, 0.5, 1]) {
            const time = step + offset
            const body = track.at(time)
            pose({ time, body, track, lead })
            mesh.rotation.y = body.yaw
            mesh.position.x = body.x
            mesh.updateMatrixWorld(true)
            let bottom = Infinity
            const xs = sole.map(i => {
              mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld)
              bottom = Math.min(bottom, p.y)
              return p.x * track.scale
            })
            if (offset === 1) assert.ok(bottom > 0.15, 'swing foot clears ground')
            else {
              anchor ??= xs
              assert.ok(Math.abs(bottom) < 0.025, 'supporting foot reaches floor')
              assert.ok(xs.every((x, i) => Math.abs(x - anchor[i]) < 0.1), 'visible shoe slides during contact')
            }
          }
        }
      }
    })
  }
}

// A correct skeleton can still leave the visible knee behind when the
// hem pulls the skin toward the pelvis. Track the original ring of skin
// through both swings and turns at the iPhone 11 landing page width.
for (const type of ['youth', 'shs']) {
  test(type + ' female knee surface stays with the kneecap under the skirt', async () => {
    const { mesh, pose } = createWalkRig(await loadModel(type + '_female'), type, 'female')
    const { position } = mesh.geometry.attributes
    const track = makeTrack(378, 220, 0.88, 1)
    const rings = mesh.skeleton.bones.slice(9, 11).map(cap => {
      const points = []
      for (let i = 0; i < position.count; i++) {
        const offset = new Vector3().fromBufferAttribute(position, i).sub(cap.position)
        if (Math.abs(offset.y) < 0.02 && offset.length() < 0.235) points.push({ i, offset })
      }
      assert.ok(points.length >= 15, 'missing knee geometry')
      return { cap, points }
    })
    assert.equal(rings.length, 2)
    const expected = new Vector3(), actual = new Vector3()
    for (let frame = 0; frame < 2 * (track.steps + 2) * 40; frame++) {
      const time = frame / 40
      pose({ time, track, body: track.at(time), lead: -1 })
      mesh.updateMatrixWorld(true)
      for (const { cap, points } of rings) {
        for (const { i, offset } of points) {
          expected.copy(offset).applyQuaternion(cap.quaternion).add(cap.position)
          mesh.getVertexPosition(i, actual)
          assert.ok(actual.distanceTo(expected) * track.scale < 1, 'knee surface displaced at step ' + time)
        }
      }
    }
  })
}

// From above, a gap on any axis proves the two shoes do not intersect.
// Project the actual skinned vertices, including the toes, past the ankles.
function separated(left, right) {
  for (let i = 0; i < 36; i++) {
    const angle = Math.PI * i / 36
    const x = Math.sin(angle), z = Math.cos(angle)
    let low = Infinity, high = -Infinity
    for (const p of left) {
      const d = p.x * x + p.z * z
      low = Math.min(low, d)
      high = Math.max(high, d)
    }
    if (right.every(p => p.x * x + p.z * z < low) ||
        right.every(p => p.x * x + p.z * z > high)) return true
  }
  return false
}

for (const type of ['youth', 'shs']) {
  for (const gender of ['male', 'female']) {
    test(type + ' ' + gender + ' knees and shins follow the shoes through both turns', async () => {
      const source = await loadModel(type + (gender === 'female' ? '_female' : ''))
      const { mesh, pose } = createWalkRig(source, type, gender)
      const straight = makeTrack(376, 220, 0.88, -1)
      const legs = [2, 5].map((joint, i) => {
        // Measure each shoe and shin in its own flat, straight-ahead stance.
        // The four GLBs have different foot angles in the source geometry.
        const time = 2 - i
        pose({ track: straight, lead: 1, time, body: straight.at(time) })
        const [hip, shin, shoe] = mesh.skeleton.bones.slice(joint, joint + 3)
        const local = (bone, x, z) => new Vector3(x, 0, z).applyQuaternion(bone.quaternion.clone().invert())
        return { hip, shin, shoe, forward: local(shoe, 1, 0), soleSide: local(shoe, 0, 1), shinSide: local(shin, 0, 1) }
      })

      const limit = Math.PI / 18 // 10 degrees of misalignment, allowing for toe-out and roll
      for (const lane of [-1, 1, 0]) {
        const track = lane ? makeTrack(284, 220, 0.88, lane) : makeTrack(390, 56, 0.82)
        for (let sample = 0; sample < 40 * (track.steps + 2); sample++) {
          const time = sample / 20
          pose({ track, lead: lane === 1 ? -1 : 1, time, body: track.at(time) })
          for (const { hip, shin, shoe, forward, soleSide, shinSide } of legs) {
            // Compare the knee bend around the whole leg, then isolate
            // twisting around the shin so normal heel lift doesn't count.
            const axis = shoe.position.clone().sub(hip.position).normalize()
            const bend = shin.position.clone().sub(hip.position).projectOnPlane(axis)
            const toe = forward.clone().applyQuaternion(shoe.quaternion).projectOnPlane(axis)
            assert.ok(bend.angleTo(toe) < limit, 'knee points away from toes at step ' + time)
            axis.subVectors(shoe.position, shin.position).normalize()
            const ankle = soleSide.clone().applyQuaternion(shoe.quaternion).projectOnPlane(axis)
            const calf = shinSide.clone().applyQuaternion(shin.quaternion).projectOnPlane(axis)
            assert.ok(ankle.angleTo(calf) < limit, 'shin twists away from shoe at step ' + time)
          }
        }
      }
    })

    test(type + ' ' + gender + ' knees flex forward, shoes clear each other and hems stay intact', async () => {
      const source = await loadModel(type + (gender === 'female' ? '_female' : ''))
      const { mesh, pose } = createWalkRig(source, type, gender)
      const { position, skinIndex } = mesh.geometry.attributes
      const rest = Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i))
      const points = rest.map(p => p.clone())
      const shoes = [4, 7].map(joint => points.filter((p, i) => p.y < 0.32 && skinIndex.getW(i) === joint))
      const index = mesh.geometry.index.array
      const track = makeTrack(376, 220, 0.88, -1)
      for (const lead of [1, -1]) {
        for (let sample = 0; sample < 16 * (track.steps + 2); sample++) {
          const time = sample / 8
          pose({ track, lead, time, body: track.at(time) })
          mesh.updateMatrixWorld(true)
          const checkEdges = sample % 4 === 0
          for (let i = 0; i < points.length; i++) {
            if (rest[i].y <= (checkEdges ? 2.4 : 0.32)) mesh.getVertexPosition(i, points[i])
          }
          assert.ok(separated(...shoes), 'shoes overlap at step ' + time)
          for (const shoe of shoes) assert.ok(shoe.every(p => p.y >= -0.001), 'shoe sinks into floor')
          for (const joint of [2, 5]) {
            const [hip, knee, ankle] = mesh.skeleton.bones.slice(joint, joint + 3).map(b => b.position)
            const thigh = knee.clone().sub(hip), shin = ankle.clone().sub(knee)
            const angle = thigh.angleTo(shin)
            assert.ok(angle > 0.1 && angle < 1.3 && thigh.cross(shin).z < 0, 'knee locked or reversed')
          }
          if (!checkEdges) continue
          for (let i = 0; i < index.length; i++) {
            const a = index[i], b = index[i % 3 === 2 ? i - 2 : i + 1]
            if (rest[a].y > 2.4 || rest[b].y > 2.4) continue
            const edge = rest[a].distanceTo(rest[b])
            // Catch short edges stretched into spikes at connected seams.
            if (edge < 0.04) assert.ok(points[a].distanceTo(points[b]) < edge + 0.05, 'distorted seam')
          }
        }
      }
    })
  }
}

for (const type of ['youth', 'shs']) {
  for (const gender of ['male', 'female']) {
    test(type + ' ' + gender + ' expressions and cloth leave shoes and cached model alone', async () => {
      const source = await loadModel(type + (gender === 'female' ? '_female' : ''))
      const before = source.geometry.index.array.slice()
      const { mesh, pose } = createWalkRig(source, type, gender)
      const second = createWalkRig(source, type, gender)
      const track = makeTrack(378, 220, 0.88, 1)
      const sample = time => ({ time, track, lead: -1, body: track.at(time), greeting: true })
      const contacts = []
      pose(sample(1.6), { contact: (...data) => contacts.push(data) })
      assert.equal(contacts.length, 2)
      assert.ok(contacts.every(([i, x, lift, size]) => Number.isFinite(x) && lift >= 0 && size > 0))
      assert.equal(mesh.morphTargetInfluences[1], 1)
      assert.ok(second.mesh.morphTargetInfluences.every(w => w === 0))
      pose(sample(gender === 'female' ? 3.96 : 0.76))
      assert.equal(mesh.morphTargetInfluences[0], 1)
      assert.deepEqual(source.geometry.index.array, before)
      const { position } = mesh.geometry.attributes
      const targets = mesh.geometry.morphAttributes.position
      for (const morph of targets) {
        assert.equal(morph.count, position.count)
        assert.ok(morph.array.some(x => Math.abs(x) > 0.015))
        for (let i = 0; i < position.count; i++) {
          if (position.getY(i) < 1.1) assert.equal(new Vector3().fromBufferAttribute(morph, i).length(), 0)
        }
      }
      const frame = { ...sample(1.6), greeting: false, reaction: 'celebrate' }
      pose(frame)
      second.pose({ ...frame, reaction: undefined })
      assert.equal(mesh.morphTargetInfluences[1], 1)
      if (type === 'youth' && gender === 'female') {
        assert.ok(mesh.skeleton.bones[18].rotation.x < -0.5)
        assert.equal(mesh.skeleton.bones[12].rotation.z, 0)
      }
      assert.ok(mesh.skeleton.bones[11].quaternion.angleTo(second.mesh.skeleton.bones[11].quaternion) < 1e-6)
    })
  }
}

test('the greeting hand lifts clear of the skirt, stays on screen and lowers smoothly', async () => {
  const source = await loadModel('youth_female')
  const { mesh, pose } = createWalkRig(source, 'youth', 'female')
  const { position, skinIndex } = mesh.geometry.attributes
  const hand = []
  for (let i = 0; i < position.count; i++) {
    if ((skinIndex.getZ(i) === 11 || skinIndex.getY(i) >= 14) && position.getY(i) <= wristHeight + 1e-5) hand.push(i)
  }
  assert.ok(hand.length > 1200)
  const p = new Vector3()
  for (const width of [267, 284, 303, 304, 320, 378]) {
    const track = makeTrack(width, 220, 0.88, 1)
    let peak = 0, previous
    for (let i = 0; i <= 160; i++) {
      const time = i / 40, body = track.at(time)
      pose({ time, body, track, lead: -1, greeting: true })
      mesh.updateMatrixWorld(true)
      for (const vertex of hand) {
        mesh.getVertexPosition(vertex, p)
        const x = body.x + p.x * Math.cos(body.yaw) + p.z * Math.sin(body.yaw)
        assert.ok(track.center + track.scale * x <= width, 'hand clipped at ' + time)
        peak = Math.max(peak, p.y)
      }
      if (previous) assert.ok(previous.distanceTo(p) < 0.2, 'hand snapped at ' + time)
      previous = p.clone()
    }
    assert.ok(peak > 3.5 && p.y < 2.5)
  }
})

test('a late hero sees the greeting and a missing partner cannot stall the walk', () => {
  for (const first of [-1, 1]) {
    const clock = { time: 0.35 }
    for (let i = 0; i < 10; i++) assert.equal(advance(clock, i * 100, 1, first), 0.35)
    assert.equal(advance(clock, 950, 1, -first), 0.35)
    assert.ok(advance(clock, 1000, 1, first) > 0.35)
    const solo = { time: 0.35 }
    for (let i = 0; i < 15; i++) advance(solo, i * 100, 1, first)
    assert.ok(solo.time > 0.35)
  }
})

test('the open palm faces the viewer through both wrist sweeps and relaxes after one greeting', async () => {
  const source = await loadModel('youth_female')
  const { mesh, pose } = createWalkRig(source, 'youth', 'female')
  const track = makeTrack(378, 220, 0.88, 1)
  const wrist = mesh.skeleton.bones[12]
  const up = new Vector3(0, 1, 0)
  const angles = [], curls = []
  for (let i = 132; i < 299; i++) {
    const time = i / 100, body = track.at(time)
    pose({ time, track, body, lead: -1, greeting: true })
    mesh.updateMatrixWorld(true)
    curls.push(-mesh.skeleton.bones[18].rotation.x)
    const palm = new Vector3(0, 0, 1).transformDirection(wrist.matrixWorld).applyAxisAngle(up, body.yaw)
    const fingers = new Vector3(0, -1, 0).transformDirection(wrist.matrixWorld)
    assert.ok(palm.z > 0.93 && fingers.y > 0.8, 'palm turned away at ' + time)
    angles.push(wrist.rotation.z)
  }
  // Stay open with a small amount of flex as the wrist changes direction.
  assert.ok(Math.max(...curls) < 0.14 && Math.min(...curls) < 0.03)
  assert.ok(Math.max(...curls) - Math.min(...curls) > 0.11)
  const peaks = angles.filter((a, i) => a > angles[i - 1] && a > angles[i + 1])
  assert.equal(peaks.length, 2)
  assert.ok(Math.max(...angles) - Math.min(...angles) > 0.52)
  for (const time of [0.35, 4, 2 * (track.steps + 2) + 1.6]) {
    pose({ time, track, body: track.at(time), lead: -1, greeting: true })
    assert.ok(mesh.skeleton.bones[18].rotation.x < -0.5)
    assert.equal(Math.abs(wrist.rotation.z), 0)
  }
})

test('the waving hand samples an area inside the original grip texture', async () => {
  const source = await loadModel('youth_female')
  const { mesh, dispose } = createWalkRig(source, 'youth', 'female', true)
  const original = source.geometry.attributes.uv
  const corners = [2256, 4230, 2200, 2248].map(i => new Vector2().fromBufferAttribute(original, i))
  const { position, uv } = mesh.geometry.attributes
  const start = position.count - waveHand().tones.length
  const point = new Vector2(), edge = new Vector2(), relative = new Vector2()
  // Test every edge of the convex skin patch. A single line of samples
  // cannot cover a significant fraction of the patch in both directions.
  for (const [j, a] of corners.entries()) {
    edge.subVectors(corners[(j + 1) % 4], a)
    let low = Infinity, high = -Infinity
    for (let i = start; i < position.count; i++) {
      point.fromBufferAttribute(uv, i)
      const distance = edge.cross(relative.subVectors(point, a)) / edge.length()
      assert.ok(distance >= -1e-6, 'texture outside grip at vertex ' + i)
      low = Math.min(low, distance)
      high = Math.max(high, distance)
    }
    assert.ok((high - low) * 512 > 6, 'insufficient coverage across edge ' + j)
  }
  dispose()
})

test('the waving hand has independently weighted finger joints', async () => {
  const source = await loadModel('youth_female')
  const { mesh, pose } = createWalkRig(source, 'youth', 'female')
  const { digits, tones } = waveHand()
  const { position, skinWeight } = mesh.geometry.attributes
  const start = position.count - tones.length
  assert.deepEqual(digits.map(d => d.name), ['thumb', 'index', 'middle', 'ring', 'little'])
  const track = makeTrack(378, 220, 0.88, 1)
  const tips = digits.map(d => start + d.start + d.weights.length - 1)
  const point = i => mesh.getVertexPosition(i, new Vector3())
  const joints = mesh.skeleton.bones.filter(bone => digits.some(d => bone.name.startsWith(d.name)))
  assert.equal(joints.length, 15)
  for (let i = start; i < position.count; i++) {
    const sum = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i)
    assert.ok(Math.abs(sum - 1) < 1e-6)
  }
  const sample = time => {
    pose({ time, track, body: track.at(time), lead: -1, greeting: true })
    mesh.updateMatrixWorld(true)
    return joints.map(j => j.quaternion.clone())
  }
  const relaxed = sample(0.35), open = sample(1.6)
  joints.forEach((joint, i) => {
    assert.ok(open[i].angleTo(relaxed[i]) > 0.01, joint.name + ' stayed rigid')
    const before = tips.map(point)
    joint.rotateX(0.15)
    mesh.updateMatrixWorld(true)
    tips.forEach((tip, digit) => {
      const moved = point(tip).distanceTo(before[digit]) > 0.0001
      assert.equal(moved, digit === Math.floor(i / 3), joint.name)
    })
    joint.quaternion.copy(open[i])
    mesh.updateMatrixWorld(true)
  })
  const spread = joints[3].rotation.z - joints[12].rotation.z
  assert.ok(spread > 0.35)
  sample(4)
  assert.ok(joints[3].rotation.z - joints[12].rotation.z < 0.1)
})

test('the arm, thumb and fingers share one closed surface without collapsed faces', async () => {
  const { shape, tones } = waveHand()
  const { mesh, pose } = createWalkRig(await loadModel('youth_female'), 'youth', 'female')
  const track = makeTrack(378, 220, 0.88, 1)
  const { position } = shape.attributes
  const triangles = shape.index.array
  const start = mesh.geometry.attributes.position.count - position.count
  assert.equal(tones.length, position.count)
  const adjacent = Array.from({ length: position.count }, () => new Set())
  for (let i = 0; i < triangles.length; i++) {
    const a = triangles[i], b = triangles[i % 3 === 2 ? i - 2 : i + 1]
    assert.ok(!adjacent[a].has(b), 'duplicated or inverted triangle')
    adjacent[a].add(b)
  }
  const reached = new Set([0])
  for (const a of reached) {
    for (const b of adjacent[a]) {
      assert.ok(adjacent[b].has(a), 'unsealed edge')
      reached.add(b)
    }
  }
  assert.equal(reached.size, position.count, 'disconnected finger')
  const ab = new Vector3(), ac = new Vector3()
  for (const time of [0.35, 0.77, 1, 1.6, 2.08, 3.5, 4]) {
    pose({ time, track, body: track.at(time), lead: -1, greeting: true })
    mesh.updateMatrixWorld(true)
    const vertices = Array.from({ length: position.count }, (_, i) =>
      mesh.getVertexPosition(start + i, new Vector3()))
    for (let i = 0; i < triangles.length; i += 3) {
      const a = vertices[triangles[i]]
      ab.subVectors(vertices[triangles[i + 1]], a)
      ac.subVectors(vertices[triangles[i + 2]], a)
      assert.ok(ab.cross(ac).lengthSq() > 1e-12, 'collapsed face at ' + time)
    }
  }
})

test('each tap gets one reply, preserves the other walker and can be replayed', () => {
  const pair = createHeroMotion()
  const at = (lane, time) => pair.sample(lane, time, time * 530, 100, 40, 6)
  at(-1, 0)
  at(1, 0)
  pair.greet(-1, 1)
  assert.equal(at(-1, 1.35).nod, 1)
  assert.equal(at(1, 1.8).tap, 0)
  assert.equal(at(-1, 1.8).tap, 1)
  pair.greet(-1, 2)
  assert.equal(at(-1, 4.2).tap, 0)
  pair.greet(-1, 4.2)
  assert.equal(at(-1, 5).tap, 1)
})

test('eyes follow a local target, ease back after touch expiry and yield to greetings', () => {
  const pair = createHeroMotion()
  const at = now => pair.sample(1, now / 530, now, 200, 40, 6)
  at(0)
  pair.point(500, -200, 850)
  const right = at(100)
  assert.ok(right.gazeX > 0 && right.gazeX < 1 && right.gazeY > 0)
  assert.ok(at(850).gazeX < right.gazeX)
  pair.point(0, 200)
  const left = at(1000)
  assert.ok(left.gazeX < 0 && left.gazeY < 0)
  pair.greet(1, 2)
  assert.equal(Math.abs(at(1590).gazeX), 0)
  pair.clear()
  for (let i = 1700; i <= 3100; i += 100) at(i)
  assert.ok(at(3200).focus < 0.001)
})

test('the pair exchanges looks and staggered nods at turns, alternating who leads', () => {
  for (const lane of [1, -1]) {
    const pair = createHeroMotion()
    const turn = lane === 1 ? 6 : 14
    const at = (side, t) => pair.sample(side, turn + t, t * 530, 100, 40, 6)
    assert.equal(at(lane, 0.7).meet, 0)
    at(-lane, 0.7)
    const first = at(lane, 0.86)
    const other = at(-lane, 0.86)
    assert.equal(first.gazeX, -lane)
    assert.ok(first.reply > other.reply && other.gazeX * lane > 0)
    assert.equal(at(-lane, 1.16).reply, 1)
    assert.equal(at(lane, 1.9).meet, 0)
    assert.equal(pair.sample(lane, turn + 8.86, 5000, 100, 40, 6).meet, 0)
  }
})

for (const type of ['youth', 'shs']) {
  for (const gender of ['male', 'female']) {
    test(type + ' ' + gender + ' interactive rig breathes, looks and waves within both edges', async () => {
      const lane = gender === 'male' ? -1 : 1
      const source = await loadModel(type + (lane === 1 ? '_female' : ''))
      const { mesh, pose } = createWalkRig(source, type, gender, true)
      const quiz = createWalkRig(source, type, gender)
      assert.notEqual(mesh.geometry, quiz.mesh.geometry)
      assert.equal(quiz.mesh.morphTargetInfluences.length, 3)
      const [, , , across, up, chest] = mesh.geometry.morphAttributes.position
      assert.ok(across.array.some(x => x < -0.005) && up.array.some(y => y > 0.003))
      assert.ok(chest.array.some(y => y > 0.02))
      const { digits, tones } = waveHand()
      const base = mesh.geometry.attributes.position.count - tones.length
      const tips = digits.map(d => base + d.start + d.weights.length - 1)
      const p = new Vector3()
      for (const width of [240, 267, 378, 640]) {
        const track = makeTrack(width, 220, 0.88, lane)
        for (let t = 0; t < 2 * (track.steps + 2); t += 0.125) {
          const time = t + 0.35, body = track.at(time)
          const frame = { time, body, track, lead: -lane, greeting: true }
          quiz.pose(frame)
          for (const tap of [0, 0.25, 0.5, 0.75, 0.9, 1]) {
            pose({ ...frame, attention: { tap, gazeX: 0.5, gazeY: -0.25 } })
            mesh.rotation.y = body.yaw
            mesh.updateMatrixWorld(true)
            assert.equal(mesh.morphTargetInfluences[3], 0.5 * (1 - mesh.morphTargetInfluences[0]))
            for (const joint of [2, 3, 4, 5, 6, 7]) {
              const a = mesh.skeleton.bones[joint], b = quiz.mesh.skeleton.bones[joint]
              assert.ok(a.position.equals(b.position) && a.quaternion.equals(b.quaternion))
            }
            for (const tip of tips) {
              mesh.getVertexPosition(tip, p).applyMatrix4(mesh.matrixWorld)
              const x = track.center + (body.x + p.x) * track.scale
              assert.ok(x >= 0 && x <= width, 'fingertip outside the track')
              if (lane === 1 && tap === 1 && body.turning) {
                assert.ok(p.x > 0.39, 'fingers swing across the face during the turn')
                assert.ok(x <= width - 2, 'no room for the fingertip at the edge')
              }
              if (tap === 1 && tip === tips[2]) assert.ok(p.y > 3.6, 'middle finger above shoulder')
            }
          }
        }
      }
    })
  }
}

test('fingers and thumb web stay clear of one another as the hand closes', async () => {
  const { mesh, pose } = createWalkRig(await loadModel('youth_female'), 'youth', 'female', true)
  const track = makeTrack(378, 220, 0.88, 1)
  const { shape } = waveHand()
  const start = mesh.geometry.attributes.position.count - shape.attributes.position.count
  const vertices = Array.from({ length: shape.attributes.position.count }, () => new Vector3())
  const triangles = []
  for (let i = 0; i < shape.index.count; i += 3) {
    const ids = Array.from(shape.index.array.subarray(i, i + 3))
    if (ids.every(id => shape.attributes.position.getY(id) > wristHeight)) continue
    triangles.push({ points: ids.map(id => vertices[id]), bounds: new Box3() })
  }
  const ray = new Ray(), hit = new Vector3()
  function pierces(edges, face) {
    for (let i = 0; i < 3; i++) {
      const a = edges[i], b = edges[(i + 1) % 3]
      if (face.includes(a) || face.includes(b)) continue
      ray.origin.copy(a)
      ray.direction.subVectors(b, a).normalize()
      if (ray.intersectTriangle(...face, false, hit) && a.distanceTo(hit) < a.distanceTo(b) - 1e-7) return true
    }
    return false
  }
  for (let step = 0; step <= 12; step++) {
    const time = 10 + step / 6, tap = step / 12
    pose({ time, track, body: track.at(time), lead: -1, attention: { tap } })
    mesh.updateMatrixWorld(true)
    vertices.forEach((v, i) => mesh.getVertexPosition(start + i, v))
    // Cull disjoint boxes before checking the actual edges of each face.
    for (const f of triangles) f.bounds.setFromPoints(f.points)
    triangles.sort((a, b) => a.bounds.min.x - b.bounds.min.x)
    for (let i = 0; i < triangles.length; i++) {
      const a = triangles[i]
      for (let j = i + 1; j < triangles.length; j++) {
        const b = triangles[j]
        if (b.bounds.min.x > a.bounds.max.x) break
        if (!a.bounds.intersectsBox(b.bounds)) continue
        assert.ok(!pierces(a.points, b.points) && !pierces(b.points, a.points), 'hand folds through itself at ' + tap)
      }
    }
  }
})

test('hand contours keep the original wrist scale and tint only the free arm', async () => {
  const source = await loadModel('youth_female')
  const { mesh, dispose } = createWalkRig(source, 'youth', 'female', true)
  const { position, color, skinFinish } = mesh.geometry.attributes
  const base = position.count - waveHand().tones.length
  // The original grip's wrist is about 0.175 units across in model space.
  const wrist = []
  for (let i = base; i < position.count; i++) {
    if (Math.abs(position.getY(i) - wristHeight) < 1e-5) wrist.push(position.getX(i))
  }
  const width = Math.max(...wrist) - Math.min(...wrist)
  assert.ok(width > 0.166 && width < 0.185)
  assert.ok(color.array.subarray(0, 3 * base).every(x => x === 1))
  assert.ok(color.array.subarray(3 * base).some(x => x > 1.2))
  assert.ok(color.array.every(x => x > 0 && x < 2))
  assert.ok(skinFinish.normalized)
  assert.ok(skinFinish.array.subarray(0, base).every(x => x === 0))
  // The source texture measures about 0.40 on the arm and 0.42 on the grip.
  assert.ok(Math.abs(skinFinish.getX(base) - 0.40) < 0.03)
  assert.ok(Math.abs(skinFinish.getX(position.count - 1) - 0.42) < 0.05)
  const { vertexShader, fragmentShader } = ShaderLib.standard
  const shader = { vertexShader, fragmentShader }
  mesh.material.onBeforeCompile(shader)
  assert.match(shader.vertexShader, /vFinish = skinFinish/)
  assert.match(shader.fragmentShader, /max\(roughnessFactor, vFinish\)/)
  assert.ok(mesh.material.vertexColors)
  assert.equal(source.material.vertexColors, false)
  let disposed = false
  mesh.material.addEventListener('dispose', () => { disposed = true })
  dispose()
  assert.ok(disposed)
})

test('the younger girl has a moving sleeve seam and clean cloth below the waving arm', async () => {
  const source = await loadModel('youth_female')
  const originalUV = source.geometry.attributes.uv.array.slice()
  const { mesh, dispose } = createWalkRig(source, 'youth', 'female', true)
  const { position, uv, skinIndex, skinWeight } = mesh.geometry.attributes
  const base = position.count - waveHand().tones.length
  let cuff = 0, moving = 0, fist = 0, elbow = 0
  for (let i = 0; i < base; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    // No static stump or skin-coloured fan left hanging below the cuff.
    assert.ok(!(y < 3.02 && y > 2.77 && z < -0.49 && x > -0.23 && x < 0.14))
    if (skinIndex.getZ(i) === 13 && skinWeight.getZ(i) > 0.8) moving++
    if (Math.abs(y - 3.29) < 1e-5 && Math.abs(z + 0.55) < 1e-5 && Math.abs(x + 0.05) < 1e-5) {
      const fabric = source.geometry.attributes.uv
      assert.equal(uv.getX(i), fabric.getX(28964))
      assert.equal(uv.getY(i), fabric.getY(28964))
      cuff++
    }
    const underElbow = y > 2.41 && y < 2.6 && x > 0.025 && x < 0.085 && z < -0.52
    const underFist = y > 1.83 && y < 2.07 && x > 0.07 && x < 0.3 && z < -0.6
    if (!underElbow && !underFist) continue
    if (underElbow) elbow++
    else fist++
    // The navy pleat sits well away from the baked fist and elbow.
    const u = uv.getX(i) * 512, v = uv.getY(i) * 512
    assert.ok(u >= 136 && u <= 141 && v >= 211 && v <= 219, 'skin left in the cloth')
  }
  assert.equal(cuff, 29)
  assert.ok(moving > 20)
  assert.ok(fist > 50 && elbow > 20)
  assert.deepEqual(source.geometry.attributes.uv.array, originalUV)
  dispose()
})

test('the elbow retains its width and bends smoothly from sleeve to forearm', async () => {
  const { sections, shape } = waveHand()
  const { position } = shape.attributes
  const ringSize = sections[1].end - sections[1].start
  const delta = new Vector3()
  for (const name of ['youth_female', 'youth', 'shs_female', 'shs']) {
    const [type, gender = 'male'] = name.split('_')
    const { mesh, pose, dispose } = createWalkRig(await loadModel(name), type, gender, true)
    const lane = gender === 'female' ? 1 : -1
    const track = makeTrack(378, 220, 0.88, lane)
    const base = mesh.geometry.attributes.position.count - position.count
    for (const time of [1.6, 5.2, 8.3, 10, 14.1]) {
      for (const tap of [0, 0.25, 0.5, 0.8, 1]) {
        pose({ time, track, body: track.at(time), lead: -lane, greeting: true, attention: { tap } })
        mesh.updateMatrixWorld(true)
        let previous, center, tangent
        for (const { start } of sections) {
          const ring = Array.from({ length: ringSize }, (_, j) =>
            mesh.getVertexPosition(base + start + j, new Vector3()))
          const middle = new Vector3().lerpVectors(ring[0], ring[ringSize / 2], 0.5)
          for (let j = 0; j < ringSize / 2; j++) {
            const opposite = j + ringSize / 2
            const width = new Vector3().fromBufferAttribute(position, start + j)
              .distanceTo(delta.fromBufferAttribute(position, start + opposite))
            assert.ok(Math.abs(ring[j].distanceTo(ring[opposite]) - width) < 1e-5, 'arm flattened')
          }
          if (center) {
            const axis = middle.clone().sub(center).normalize()
            if (tangent) assert.ok(tangent.angleTo(axis) < 0.16, 'sharp bend in elbow')
            ring.forEach((p, j) => {
              assert.ok(delta.subVectors(p, previous[j]).dot(axis) > 0.002, 'arm folded back')
            })
            tangent = axis
          }
          center = middle
          previous = ring
        }
      }
    }
    dispose()
  }
})

test('finger creases blend into the pads without dark stripes', () => {
  const { digits, tones, tints } = waveHand()
  for (const { name, start, weights } of digits) {
    const stride = name === 'thumb' ? 20 : 16
    for (const bend of name === 'thumb' ? [2.5] : [1.5, 2.5]) {
      const at = weights.indexOf(bend)
      assert.ok(at >= stride)
      const pad = start + at + (name === 'thumb' ? 8 : 4)
      const contrast = (values, i, step) => (values[i - step] + values[i + step]) / 2 - values[i]
      assert.ok(contrast(tones, pad, stride) < 0.13, name)
      assert.ok(contrast(tints, pad * 3 + 1, stride * 3) < 0.06, name)
    }
  }
})
