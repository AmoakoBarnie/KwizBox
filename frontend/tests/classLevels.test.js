import test from 'node:test'
import assert from 'node:assert/strict'
import { CLASSES, classLabel, isSeniorClass } from '../src/classLevels.js'

test('display the nine classes without changing stored class codes', () => {
  const names = ['BS4', 'BS5', 'BS6', 'BS7', 'BS8', 'BS9', 'SHS 1', 'SHS 2', 'SHS 3']
  assert.deepEqual(CLASSES, ['B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'S1', 'S2', 'S3'])
  assert.deepEqual(CLASSES.map(classLabel), names)
  for (const [index, code] of CLASSES.entries()) {
    assert.equal(isSeniorClass(code), index >= 6)
    assert.equal(isSeniorClass(names[index]), index >= 6)
  }
  assert.equal(classLabel(null), '')
  assert.equal(isSeniorClass(undefined), false)
})
