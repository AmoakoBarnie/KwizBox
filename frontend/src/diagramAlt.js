// Describe the visual clues without naming the parts learners must identify.
const diagrams = {
  'u1-01.svg': 'Two dotted orbits surround a bright disc P. A smaller ball R lies on the inner path and a blue and green ball Q on the outer path.',
  'u1-02.svg': 'Spring A is at rest. B is shorter with arrows pointing inward. C is longer with arrows pointing outward.',
  'u1-03.svg': 'A marks a bright disc with rays above the pond. B swims below the surface. C has green leaves. D is a stone at the bottom.',
  'u1-04.svg': 'A points to petals. B points to a broad, flat green part. C points to the upright stalk. D points to branches below the soil.',
  'u1-05.svg': 'A points to a tube with rings. It splits into branches entering the two pink sacs marked B in the chest.',
  'u1-06.svg': 'A has plus and minus signs. B has a bar joining two contacts. C glows. D connects A and C.',
  'u1-07.svg': 'Below P is a thick central root with thin side branches. Below Q are several similar thin roots spreading from the stem.',
  'u1-08.svg': 'At P, a rope goes over a wheel to lift a load. At Q, a box rests on a sloping surface.',
  'u1-09.svg': 'At P, sunlight falls on a blue panel. At Q, dark lumps of coal are stacked together.',
  'u1-10.svg': 'A marks two bean-shaped organs. The tubes marked C connect them to a pouch marked B below.',
}

export function diagramAlt(url) {
  return diagrams[url?.split('/').pop()] || 'Question diagram'
}
