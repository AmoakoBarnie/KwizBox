// Item IDs are also the account API values. Paid uniforms are included in
// their matching theme, independent of the learner's active colour scheme.
export const uniforms = [
  { id: 'classic', name: 'School blues', shirt: '#f8f6ff', fabric: '#24274b', trim: '#e8ab35' },
  { id: 'cocoa', name: 'Cocoa', shirt: '#ffda83', fabric: '#733c2c', trim: '#f6ab39' },
  { id: 'forest', name: 'Forest', shirt: '#bfead2', fabric: '#0b5149', trim: '#f2bf49' },
  { id: 'heritage', name: 'Heritage', shirt: '#f6b52e', fabric: '#14594f', trim: '#e34228' },
  { id: 'mono', name: 'Silver crest', shirt: '#ccd6e5', fabric: '#27293b', trim: '#f5f8fa', theme: 'Mono' },
  { id: 'ocean', name: 'Lagoon', shirt: '#74deee', fabric: '#16417d', trim: '#6ee6eb', theme: 'Ocean' },
  { id: 'sunset', name: 'Sunrise', shirt: '#ffac81', fabric: '#9a304c', trim: '#ffcd69', theme: 'Sunset' },
  { id: 'royal', name: 'Royal gold', shirt: '#d1b4ff', fabric: '#512589', trim: '#ffcc4e', theme: 'Royal' },
  { id: 'neon', name: 'Voltage', shirt: '#353359', fabric: '#141633', trim: '#66f1c1', theme: 'Neon' },
]
export const styles = {
  skin: [['warm', 'Warm', '#99583b'], ['deep', 'Deep', '#603425'], ['cool', 'Cool', '#b98062'], ['light', 'Light', '#e2ad81']],
  hair: [['original', 'Original'], ['curls', 'Cloud curls'], ['puffs', 'Twin puffs'], ['twists', 'Beaded twists']],
  hat: [['none', 'No hat'], ['kente_cap', 'Kente cap'], ['school_cap', 'School cap'], ['beanie', 'Beanie'], ['sun_hat', 'Sun hat']],
  accessory: [['none', 'None'], ['glasses', 'Glasses'], ['watch', 'Watch'], ['necklace', 'Necklace'], ['school_bag', 'School bag'], ['bow_tie', 'Bow tie']],
}
export const defaultLook = { gender: 'male', skin: 'warm', hair: 'original', outfit: 'classic', hat: 'none', accessory: 'none' }
export function uniformFor(id) {
  return uniforms.find(item => item.id === id) || uniforms[0]
}
export function canWear(item, shop) {
  return !item.theme || !!shop?.catalog.find(theme => theme.id === item.id && theme.owned)
}
