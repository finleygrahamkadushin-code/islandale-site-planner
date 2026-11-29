import { create } from 'zustand'
import { usePlanStore } from '../store/planStore'
import type { LabelMode } from '../store/types'
import { usePoseRequest } from '../scene/cameraFocus'
import { useIsolate, type Isolation } from '../tools/isolate'
import { START_HOUR } from './sunTimeline'
import { TALK_TOUR, tourPose } from './talkTour'

/**
 * Present mode (4D): the 3D view full screen, no editing. View state in its
 * own small store: never saved, never an undo step. Entering turns labels off
 * and ends any tool; leaving puts labels back. The sun animation's hour is a
 * preview here; the plan's saved time is never changed by it. The talk tour
 * (talkTour.ts) steps through its stops here; leaving puts roofs back.
 */

interface PresentState {
  readonly presenting: boolean
  /** The sun animation is running. */
  readonly playing: boolean
  /** The animation's hour, or null for the plan's saved time. */
  readonly previewHour: number | null
  /** The slow turn around the view's centre. */
  readonly orbit: boolean
  /** What entering changed, to put back on leaving. */
  readonly saved: { readonly labelMode: LabelMode } | null
  /** The talk tour's current stop (an index into TALK_TOUR), or null before it starts. */
  readonly tour: number | null
  /** Roofs off and the isolation as they were before the tour's first stop, to put back on leaving. */
  readonly tourSaved: { readonly roofsOff: boolean; readonly isolation: Isolation | null } | null
  readonly enter: () => void
  readonly leave: () => void
  readonly play: () => void
  readonly pause: () => void
  readonly setPreviewHour: (hour: number | null) => void
  readonly setOrbit: (on: boolean) => void
  /** Go to a tour stop (clamped to the tour); does nothing outside Present. */
  readonly tourGo: (index: number) => void
  /** The next stop, or the first one before the tour has started. */
  readonly tourNext: () => void
  readonly tourBack: () => void
}

export const usePresent = create<PresentState>((set, get) => ({
  presenting: false,
  playing: false,
  previewHour: null,
  orbit: false,
  saved: null,
  tour: null,
  tourSaved: null,
  enter: () => {
    if (get().presenting) return
    const s = usePlanStore.getState()
    const saved = { labelMode: s.labelMode }
    s.setTool('select')
    s.setLabelMode('none')
    set({ presenting: true, saved, playing: false, previewHour: null, orbit: false, tour: null, tourSaved: null })
  },
  leave: () => {
    const { presenting, saved, tourSaved } = get()
    if (!presenting) return
    if (saved) usePlanStore.getState().setLabelMode(saved.labelMode)
    if (tourSaved) {
      usePlanStore.getState().setRoofsOff(tourSaved.roofsOff)
      useIsolate.setState({ isolation: tourSaved.isolation })
    }
    set({ presenting: false, saved: null, playing: false, previewHour: null, orbit: false, tour: null, tourSaved: null })
  },
  play: () => set((s) => ({ playing: true, previewHour: s.previewHour ?? START_HOUR })),
  pause: () => set({ playing: false }),
  setPreviewHour: (previewHour) => set({ previewHour }),
  setOrbit: (orbit) => set({ orbit }),
  tourGo: (index) => {
    if (!get().presenting) return
    const tour = Math.max(0, Math.min(TALK_TOUR.length - 1, Math.round(index)))
    const stop = TALK_TOUR[tour]
    const s = usePlanStore.getState()
    const tourSaved = get().tourSaved ?? { roofsOff: s.roofsOff, isolation: useIsolate.getState().isolation }
    s.setRoofsOff(stop.roofsOff)
    // a stop on objects fades everything else and names what is in focus; a whole-site stop does neither
    const focus = stop.focus.filter((id) => !!s.plan.objects[id])
    const keep = new Set(focus)
    useIsolate.setState({ isolation: focus.length ? { focus, group: null, name: 'Talk tour', rest: new Set(s.plan.order.filter((id) => !keep.has(id))) } : null })
    s.setLabelMode(focus.length ? 'all' : 'none')
    usePoseRequest.getState().flyToPose(tourPose(stop, s.site, s.plan))
    set({ tour, tourSaved, orbit: stop.orbit })
  },
  tourNext: () => {
    const { tour, tourGo } = get()
    tourGo(tour === null ? 0 : tour + 1)
  },
  tourBack: () => {
    const { tour, tourGo } = get()
    tourGo(tour === null ? 0 : tour - 1)
  },
}))

/** True while presenting: the plan can't be edited from the view. */
export const isPresenting = (): boolean => usePresent.getState().presenting

/** The hour the sun is drawn at: the animation's preview while it runs, else the plan's saved time. */
export function useSunHour(): number {
  const saved = usePlanStore((s) => s.environment.hour)
  const preview = usePresent((s) => (s.presenting ? s.previewHour : null))
  return preview ?? saved
}
