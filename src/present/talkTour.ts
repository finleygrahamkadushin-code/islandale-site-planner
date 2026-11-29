import { elevationAt } from '../site/terrain'
import type { Site } from '../site/types'
import type { Plan } from '../store/types'
import { buildingsCentre, scenePoint, viewPose, type CameraPose, type ViewId } from '../scene/views'

/**
 * The talk tour: an ordered walk through Scheme C for a spoken presentation,
 * one or two stops per section of the talk. In Present mode the right arrow
 * goes to the next stop and the left arrow goes back. Each stop flies the
 * camera, and can turn roofs off (to show rooms) or start the slow orbit. A
 * stop on objects fades everything else and names what is in focus, and
 * every stop carries a line saying what to look at.
 * Pure data and maths: `usePresent` steps through it.
 */

/** Where a stop looks: a saved view, or some plan objects seen from a compass bearing. */
export type TourLook =
  | { readonly view: ViewId }
  | {
      /** Plan object ids; the camera looks at their middle. */
      readonly objects: readonly string[]
      /** Where the camera stands, in degrees clockwise from north, seen from the target. */
      readonly bearingDeg: number
      readonly distanceM: number
      /** Camera height above the ground, metres. */
      readonly heightM: number
    }

export interface TourStop {
  readonly id: string
  /** The talk section this stop belongs to, 1 to 10. */
  readonly section: number
  /** The stop's title, shown large at the top while it is up. */
  readonly caption: string
  /** One plain line under the title: what to look at. */
  readonly note: string
  readonly look: TourLook
  /** The objects kept at full strength and named; everything else fades. Empty for a whole-site stop. */
  readonly focus: readonly string[]
  /** Roofs left out, so the rooms show. */
  readonly roofsOff: boolean
  /** The slow orbit turns on at this stop. */
  readonly orbit: boolean
}

// Scheme C's objects
const PROW = 'C-0'
const LANTERN = 'C-1'
const TWIN_POD = 'C-2'
const ELDERS = 'C-3'
const BOARDWALK = 'C-4'

/** How far above the ground at its middle a stop on objects looks, metres. */
const TARGET_LIFT_M = 2

// what stands on the prow's roof deck: separate plan objects, so they stay in focus with the prow
const PROW_SET = [PROW, 'C-firepit', 'C-kitchen', 'C-dining']
const CABINS = [PROW, LANTERN, TWIN_POD, ELDERS]

interface StopOptions {
  readonly roofsOff?: boolean
  readonly orbit?: boolean
  /** More objects to keep in focus than the ones the camera looks at. */
  readonly focus?: readonly string[]
}

const stop = (id: string, section: number, caption: string, note: string, look: TourLook, options: StopOptions = {}): TourStop => ({
  id,
  section,
  caption,
  note,
  look,
  focus: options.focus ?? ('objects' in look ? look.objects : []),
  roofsOff: options.roofsOff ?? false,
  orbit: options.orbit ?? false,
})

const at = (objects: readonly string[], bearingDeg: number, distanceM: number, heightM: number): TourLook => ({ objects, bearingDeg, distanceM, heightM })

export const TALK_TOUR: readonly TourStop[] = [
  stop('site', 1, 'The family and the site', 'The whole lot, with Mud Bay on the east side.', { view: 'overview' }),
  stop('plan', 2, 'How the design changed', 'Straight down, north up: four cabins along one lane.', { view: 'top' }),
  // the prow's rooms stay under its roof deck with roofs off, so its two stops show the outside
  stop('prow', 3, 'The main cabin: Gathering prow', 'The Gathering prow, its deck, and the roof deck above.', at([PROW], 120, 24, 13), { focus: PROW_SET }),
  stop('prow-roof-deck', 3, 'The main cabin: roof deck', 'Under the canopy: outdoor kitchen, fire lounge and a table for eight.', at([PROW], 240, 18, 8), { focus: PROW_SET }),
  stop('family-rooms', 4, 'Sleeping cabins: lantern and twin pod', 'Roofs off. The octagon is the lantern; the long one is the twin pod.', at([LANTERN, TWIN_POD], 160, 18, 20), { roofsOff: true }),
  stop('elders-rooms', 4, 'Sleeping cabins: Elders’ wedge', 'Roofs off. One level: sitting room, hall, accessible bath and bedroom.', at([ELDERS], 200, 16, 18), { roofsOff: true }),
  stop('roofs', 5, 'Elevations and roofs', 'A copper pyramid, a butterfly, a low hip, and the prow’s metal canopy.', at(CABINS, 215, 36, 26)),
  stop('arrival', 6, 'Site plan: arrival and the lane', 'Arriving from the west: the drop-off, then the lane to the cabins.', { view: 'entry' }),
  stop('boardwalk', 6, 'Site plan: the boardwalk', 'Elena and Tomas’s boardwalk, from their cabin to the main cabin.', at([BOARDWALK], 190, 22, 12), { focus: [BOARDWALK, ELDERS, ...PROW_SET] }),
  stop('model', 7, 'The 3D model', 'The digital site model, turning slowly.', { view: 'overview' }, { orbit: true }),
  stop('needs', 8, 'How it meets the clients’ needs', 'Looking back at the compound from the water.', { view: 'water' }),
  // roofs off here too: from any side, a roof stands between the camera and the porches
  stop('porches', 9, 'How feedback changed it: the porches', 'Roofs off. The family porch, and its stair down to the prow.', at([LANTERN, TWIN_POD, ELDERS], 200, 20, 18), { roofsOff: true, focus: CABINS }),
  stop('not-finished', 10, 'Not finished: the step-free route', 'Where the boardwalk meets the prow’s deck: a small step is still there.', at([BOARDWALK, PROW], 225, 16, 7), { focus: [BOARDWALK, ...PROW_SET] }),
]

/** The camera pose for a stop. A stop whose objects are all gone or hidden shows the Overview instead. */
export function tourPose(tourStop: TourStop, site: Site, plan: Plan): CameraPose {
  const look = tourStop.look
  if ('view' in look) return viewPose(look.view, site, buildingsCentre(plan))
  const shown = look.objects.map((id) => plan.objects[id]).filter((o) => o && !o.hidden)
  if (!shown.length) return viewPose('overview', site, buildingsCentre(plan))
  const cx = shown.reduce((a, o) => a + o.position.x, 0) / shown.length
  const cn = shown.reduce((a, o) => a + o.position.n, 0) / shown.length
  const ground = (x: number, n: number) => elevationAt(site.terrain, x, n)
  const bearing = (look.bearingDeg * Math.PI) / 180
  const px = cx + Math.sin(bearing) * look.distanceM
  const pn = cn + Math.cos(bearing) * look.distanceM
  return {
    // above the higher of the two grounds, so a camera standing downhill still clears the slope
    position: scenePoint(px, pn, Math.max(ground(px, pn), ground(cx, cn)) + look.heightM),
    target: scenePoint(cx, cn, ground(cx, cn) + TARGET_LIFT_M),
  }
}

export type TourStep = 'next' | 'back'

/** The key that steps the tour: arrows, and Page Down / Page Up, which presentation clickers send. */
export function tourKey(key: string): TourStep | null {
  if (key === 'ArrowRight' || key === 'PageDown') return 'next'
  if (key === 'ArrowLeft' || key === 'PageUp') return 'back'
  return null
}
