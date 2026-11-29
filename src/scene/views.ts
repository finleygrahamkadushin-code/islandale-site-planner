import { elevationAt } from '../site/terrain'
import type { Site } from '../site/types'
import type { Environment, Plan } from '../store/types'

export type ViewId = 'overview' | 'water' | 'entry' | 'sunset' | 'top'

export const SAVED_VIEWS: readonly { readonly id: ViewId; readonly label: string; readonly hint: string }[] = [
  { id: 'overview', label: 'Overview', hint: 'The whole lot from above the south-east corner' },
  { id: 'water', label: 'From the water', hint: 'Low over Mud Bay, looking back at the lot' },
  { id: 'entry', label: 'Entry at the west notch', hint: 'Arriving by the driveway, looking up the lane' },
  { id: 'sunset', label: 'Golden hour', hint: 'The gathering cabin in low west light, 4:45 pm in September' },
  { id: 'top', label: 'Plan (top)', hint: 'Straight down, north up' },
]

export interface CameraPose {
  /** Scene coordinates (x east, y up, z south). */
  readonly position: readonly [number, number, number]
  readonly target: readonly [number, number, number]
  /** Environment changes that come with the view, if any. */
  readonly environment?: Partial<Environment>
}

/** The middle of the shown buildings (site metres), or undefined with none: what the Overview frames. */
export function buildingsCentre(plan: Plan): readonly [number, number] | undefined {
  const houses = plan.order.map((id) => plan.objects[id]).filter((o) => o.type === 'house' && !o.hidden)
  if (!houses.length) return undefined
  return [houses.reduce((a, o) => a + o.position.x, 0) / houses.length, houses.reduce((a, o) => a + o.position.n, 0) / houses.length]
}

/** A site point (x east, n north, z up, metres) as scene coordinates. */
export const scenePoint = (x: number, n: number, z: number): [number, number, number] => [x, z, -n]

const S = scenePoint

/** Camera poses computed from the site, so they stay right if the data changes. */
/** `focus` is the centre of the buildings (site metres), when there are any. */
export function viewPose(id: ViewId, site: Site, focus?: readonly [number, number]): CameraPose {
  const t = site.terrain
  const ring = site.parcel.ring
  const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length
  const cn = ring.reduce((a, p) => a + p[1], 0) / ring.length
  const ground = (x: number, n: number) => elevationAt(t, x, n)
  // the shoreline's middle, and the direction from the lot out to the water
  const { first, last } = site.parcel.shorelineEdges
  const shore = ring.slice(first, last + 2)
  const sx = shore.reduce((a, p) => a + p[0], 0) / shore.length
  const sn = shore.reduce((a, p) => a + p[1], 0) / shore.length
  const dl = Math.hypot(sx - cx, sn - cn) || 1
  const ox = (sx - cx) / dl
  const on = (sn - cn) / dl

  switch (id) {
    case 'overview': {
      // between the lot centre and the buildings, so both the cabins and the shore are in frame
      const fx = focus ? (focus[0] + cx) / 2 : cx
      const fn = focus ? (focus[1] + cn) / 2 : cn
      return { position: S(fx + 34, fn - 44, ground(fx, fn) + 36), target: S(fx, fn, ground(fx, fn) + 2) }
    }
    case 'water': {
      const wx = sx + ox * 48
      const wn = sn + on * 48
      return { position: S(wx, wn, 4.5), target: S(cx - ox * 6, cn - on * 6, ground(cx, cn) + 4) }
    }
    case 'entry': {
      // the driveway at the west notch, looking east up the lane (R9.8): back on the road and 4 m up,
      // so the parked cars sit to the left, below the cabins, and no trunk stands in front; at eye
      // level from inside the notch the cars and a trunk hid the entry
      const ex = -36
      const en = 1
      return { position: S(ex, en, ground(ex, en) + 4), target: S(-8, 6, ground(-8, 6) + 2) }
    }
    case 'sunset': {
      // from the west-south-west, so the low September sun lights the faces we see. At 5:45 pm the
      // sun is about 5° up and the madrones and slope to the west put the cabin in shade, so 4:45 pm.
      const gx = -1.5
      const gn = 0.5
      const ex = gx - 19
      const en = gn - 11
      return {
        position: S(ex, en, ground(ex, en) + 2.6),
        target: S(gx + 2, gn - 1, ground(gx, gn) + 3),
        environment: { season: 'sep', hour: 16.75 },
      }
    }
    case 'top':
      return { position: S(cx, cn - 0.01, ground(cx, cn) + 140), target: S(cx, cn, ground(cx, cn)) }
  }
}
