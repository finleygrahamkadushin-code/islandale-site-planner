import { beforeEach, describe, expect, test } from 'vitest'
import { usePlanStore } from '../store/planStore'
import { elevationAt } from '../site/terrain'
import { usePoseRequest } from '../scene/cameraFocus'
import { useIsolate } from '../tools/isolate'
import { usePresent } from './present'
import { TALK_TOUR, tourKey, tourPose } from './talkTour'

const store = () => usePlanStore.getState()
const present = () => usePresent.getState()
const history = () => usePlanStore.temporal.getState()

describe('the talk tour stops', () => {
  beforeEach(() => {
    present().leave()
    store().loadScheme('C')
  })

  test('stops follow the talk: sections 1 to 10 in order, each with a caption', () => {
    // Arrange
    const sections = TALK_TOUR.map((s) => s.section)

    // Assert
    expect(sections[0]).toBe(1)
    expect(sections[sections.length - 1]).toBe(10)
    expect([...sections].sort((a, b) => a - b)).toEqual(sections)
    expect(new Set(sections).size).toBe(10)
    for (const stop of TALK_TOUR) expect(stop.caption.length).toBeGreaterThan(3)
    expect(new Set(TALK_TOUR.map((s) => s.id)).size).toBe(TALK_TOUR.length)
  })

  test('every stop gives a camera above the ground that looks at the lot', () => {
    // Arrange
    const { site, plan } = store()

    for (const stop of TALK_TOUR) {
      // Act
      const pose = tourPose(stop, site, plan)

      // Assert
      const [x, y, z] = pose.position
      for (const v of [...pose.position, ...pose.target]) expect(Number.isFinite(v)).toBe(true)
      expect(y).toBeGreaterThan(elevationAt(site.terrain, x, -z))
      expect(Math.hypot(pose.target[0], pose.target[2])).toBeLessThan(60)
    }
  })

  test('a stop on a building looks at that building', () => {
    // Arrange
    const { site, plan } = store()
    const stop = TALK_TOUR.find((s) => 'objects' in s.look && s.look.objects.length === 1 && s.look.objects[0] === 'C-3')
    const elders = plan.objects['C-3']

    // Act
    const pose = tourPose(stop!, site, plan)

    // Assert
    expect(pose.target[0]).toBeCloseTo(elders.position.x, 1)
    expect(-pose.target[2]).toBeCloseTo(elders.position.n, 1)
  })

  test('a stop whose building is gone falls back to the overview', () => {
    // Arrange
    const { site, plan } = store()
    const stop = TALK_TOUR.find((s) => 'objects' in s.look)!
    const empty = { ...plan, objects: {}, order: [] }

    // Act
    const pose = tourPose(stop, site, empty)

    // Assert
    expect(pose).toEqual(tourPose(TALK_TOUR[0], site, empty))
  })

  test('every stop says what to look at, and a stop on objects keeps those objects in focus', () => {
    for (const stop of TALK_TOUR) {
      expect(stop.note.length).toBeGreaterThan(10)
      if ('objects' in stop.look) for (const id of stop.look.objects) expect(stop.focus).toContain(id)
      else expect(stop.focus).toEqual([])
    }
  })

  test('the roof deck stops keep what stands on the roof deck in focus', () => {
    const roofDeck = TALK_TOUR.find((s) => s.id === 'prow-roof-deck')!
    expect(roofDeck.focus).toEqual(expect.arrayContaining(['C-0', 'C-firepit', 'C-kitchen', 'C-dining']))
  })

  test('the plans show rooms: the cabin stops turn roofs off, the roof stop keeps them on', () => {
    expect(TALK_TOUR.some((s) => s.roofsOff)).toBe(true)
    expect(TALK_TOUR.find((s) => s.section === 5)?.roofsOff).toBe(false)
    expect(TALK_TOUR[0].roofsOff).toBe(false)
  })
})

describe('stepping through the tour in Present mode', () => {
  beforeEach(() => {
    present().leave()
    store().loadScheme('C')
    store().setRoofsOff(false)
    useIsolate.getState().leave()
    history().clear()
  })

  test('the tour only steps while presenting', () => {
    present().tourNext()
    expect(present().tour).toBeNull()
  })

  test('next starts at the first stop, then moves on; back returns; both stop at the ends', () => {
    // Arrange
    present().enter()

    // Act and assert
    present().tourNext()
    expect(present().tour).toBe(0)
    present().tourBack()
    expect(present().tour).toBe(0)
    present().tourNext()
    expect(present().tour).toBe(1)
    for (let i = 0; i < TALK_TOUR.length + 3; i++) present().tourNext()
    expect(present().tour).toBe(TALK_TOUR.length - 1)
  })

  test('each stop asks the camera to fly and sets roofs and the slow orbit', () => {
    // Arrange
    present().enter()
    const flightsBefore = usePoseRequest.getState().request?.n ?? 0
    const roofsOffStop = TALK_TOUR.findIndex((s) => s.roofsOff)
    const orbitStop = TALK_TOUR.findIndex((s) => s.orbit)

    // Act
    present().tourGo(roofsOffStop)

    // Assert
    expect(usePoseRequest.getState().request?.n).toBe(flightsBefore + 1)
    expect(store().roofsOff).toBe(true)
    expect(present().orbit).toBe(false)

    // Act
    present().tourGo(orbitStop)

    // Assert
    expect(store().roofsOff).toBe(false)
    expect(present().orbit).toBe(true)
  })

  test('a stop on objects fades everything else and names what is in focus', () => {
    // Arrange
    present().enter()
    const index = TALK_TOUR.findIndex((s) => s.id === 'elders-rooms')

    // Act
    present().tourGo(index)

    // Assert
    const isolation = useIsolate.getState().isolation
    expect(isolation?.focus).toEqual(TALK_TOUR[index].focus)
    expect(isolation?.rest.has('C-3')).toBe(false)
    expect(isolation?.rest.has('C-0')).toBe(true)
    expect(isolation?.rest.has('C-10')).toBe(true)
    expect(store().labelMode).toBe('all')
  })

  test('a whole-site stop fades nothing and shows no names', () => {
    // Arrange
    present().enter()
    present().tourGo(TALK_TOUR.findIndex((s) => s.id === 'elders-rooms'))

    // Act
    present().tourGo(0)

    // Assert
    expect(useIsolate.getState().isolation).toBeNull()
    expect(store().labelMode).toBe('none')
  })

  test('leaving Present ends the fade and puts the labels back', () => {
    // Arrange
    store().setLabelMode('all')
    present().enter()
    present().tourGo(TALK_TOUR.findIndex((s) => s.id === 'elders-rooms'))

    // Act
    present().leave()

    // Assert
    expect(useIsolate.getState().isolation).toBeNull()
    expect(store().labelMode).toBe('all')
  })

  test('leaving Present ends the tour and puts roofs back as they were', () => {
    // Arrange
    store().setRoofsOff(false)
    present().enter()
    present().tourGo(TALK_TOUR.findIndex((s) => s.roofsOff))

    // Act
    present().leave()

    // Assert
    expect(present().tour).toBeNull()
    expect(store().roofsOff).toBe(false)
  })

  test('roofs that were off before the tour are off again after it', () => {
    // Arrange
    store().setRoofsOff(true)
    present().enter()
    present().tourGo(0)
    expect(store().roofsOff).toBe(false)

    // Act
    present().leave()

    // Assert
    expect(store().roofsOff).toBe(true)
  })

  test('the tour never changes the plan: no undo steps', () => {
    present().enter()
    for (let i = 0; i < TALK_TOUR.length; i++) present().tourNext()
    present().leave()
    expect(history().pastStates.length).toBe(0)
  })
})

describe('the tour keys', () => {
  test('right arrow and Page Down go on; left arrow and Page Up go back; other keys do nothing', () => {
    expect(tourKey('ArrowRight')).toBe('next')
    expect(tourKey('PageDown')).toBe('next')
    expect(tourKey('ArrowLeft')).toBe('back')
    expect(tourKey('PageUp')).toBe('back')
    expect(tourKey('a')).toBeNull()
    expect(tourKey(' ')).toBeNull()
  })
})
