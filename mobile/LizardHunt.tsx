import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AccessibilityInfo, AppState, Animated, Pressable, ScrollView, StyleSheet, Switch, Text, Vibration, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { LinearGradient } from 'expo-linear-gradient'
import { useAudioPlayer } from 'expo-audio'
import * as SecureStore from 'expo-secure-store'

type Icon = keyof typeof Ionicons.glyphMap
export const scenes = [
  {
    mascot: 'Gecko', move: 'Fern Flip', particle: 'leaf',
    lift: [0, -35, -8, -18, 0], drift: [0, -14, 6, 2, 0], tilt: [0, -75, -235, -330, -360],
    personality: 'The curious explorer',
    story: 'Quick feet and a curious spirit. Gecko finds adventure in every leaf.',
    place: 'Fern Garden', accent: '#C7F36A', sky: '#23513E', ground: '#0B292C',
    spots: [['Fern', 'leaf'], ['Log', 'remove-circle'], ['Mossy rock', 'ellipse']],
  },
  {
    mascot: 'Iguana', move: 'Bubble Surf', particle: 'water',
    lift: [0, -10, -18, -7, 0], drift: [0, -26, 24, -8, 0], tilt: [0, -15, 18, -6, 0],
    personality: 'The bubble-loving buddy',
    story: 'A calm companion with a splash of mischief. Iguana loves the lagoon.',
    place: 'Bubble Lagoon', accent: '#7DDCFF', sky: '#164D72', ground: '#0B253F',
    spots: [['Reeds', 'leaf'], ['Shell', 'water'], ['Bubbles', 'ellipse']],
  },
  {
    mascot: 'Dragon', move: 'Ember Flight', particle: 'flame',
    lift: [0, 8, -38, -20, 0], drift: [0, -5, 12, 7, 0], tilt: [0, -10, 14, 6, 0],
    personality: 'The sunset champion',
    story: 'Bold, bright, and always cheering for the team. Dragon guards the sunset caves.',
    place: 'Sunset Caves', accent: '#FFD27B', sky: '#64392C', ground: '#301C36',
    spots: [['Crystal', 'diamond'], ['Boulder', 'ellipse'], ['Cave', 'moon']],
  },
] as const satisfies readonly {
  move: string; particle: Icon; lift: readonly number[]; drift: readonly number[]; tilt: readonly number[];
  personality: string; story: string; mascot: string; place: string; accent: string; sky: string; ground: string;
  spots: readonly (readonly [string, Icon])[];
}[]
export type Mascot = typeof scenes[number]['mascot']
type Progress = { buddy?: Mascot; champion?: boolean; caught: Mascot[]; sound: boolean; vibration: boolean; calm: boolean; relaxed: boolean }
type Round = { index: number; hidingSpot: number; deadline: number | null; pausedAt?: number; phase: 'search' | 'caught' | 'won' | 'expired' }

const saveKey = 'braxy-lizard-hunt.v1'
const initial: Progress = { caught: [], sound: false, vibration: false, calm: false, relaxed: false }
const mascots = scenes.map(scene => scene.mascot)
let saveQueue = Promise.resolve()

export async function loadHuntProgress(): Promise<Progress> {
  await saveQueue
  const raw = await SecureStore.getItemAsync(saveKey)
  if (!raw) return initial
  const saved = JSON.parse(raw) as Partial<Progress> | null
  return {
    buddy: saved?.buddy && mascots.includes(saved.buddy) && saved.caught?.includes(saved.buddy) ? saved.buddy : undefined,
    champion: saved?.champion ?? (saved?.caught?.length === 3),
    caught: Array.isArray(saved?.caught) ? mascots.filter(mascot => saved.caught?.includes(mascot)) : [],
    sound: saved?.sound === true, vibration: saved?.vibration === true,
    calm: saved?.calm === true, relaxed: saved?.relaxed === true,
  }
}

function Action({ label, onPress, secondary = false }: { label: string; onPress: () => void; secondary?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.action, secondary && styles.secondary, pressed && styles.pressed]}>
      <Text style={[styles.actionLabel, secondary && styles.secondaryLabel]}>{label}</Text>
    </Pressable>
  )
}

function Celebration({ scene, calm, finale, children }: {
  scene: typeof scenes[number]; calm: boolean; finale: boolean; children: ReactNode
}) {
  const { accent } = scene
  const beats = [0, 0.25, 0.5, 0.75, 1]
  const burst = useRef(new Animated.Value(1)).current
  const mascot = useRef(new Animated.Value(1)).current
  useEffect(() => {
    if (calm) {
      burst.setValue(1)
      mascot.setValue(1)
      return
    }
    burst.setValue(0)
    mascot.setValue(0.65)
    const animation = Animated.parallel([
      Animated.timing(burst, { toValue: 1, duration: finale ? 1100 : 900, useNativeDriver: true }),
      Animated.spring(mascot, { toValue: 1, damping: 9, stiffness: 155, useNativeDriver: true }),
    ])
    animation.start()
    return () => animation.stop()
  }, [burst, mascot, calm, finale])

  const count = finale ? 16 : 10
  return (
    <View style={styles.celebration} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.ring, {
        borderColor: accent,
        opacity: burst.interpolate({ inputRange: [0, 0.28, 1], outputRange: [0, 0.85, 0.35] }),
        transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
      }]} />
      {Array.from({ length: count }, (_, index) => {
        const angle = (index / count) * Math.PI * 2 - Math.PI / 2
        const radius = finale ? 112 : 102
        const x = Math.cos(angle) * (radius - (index % 2) * 13)
        const y = Math.sin(angle) * (0.76 * radius - (index % 3) * 5)
        return (
          <Animated.View key={index} style={[styles.particle, {
            opacity: burst.interpolate({ inputRange: [0, 0.17, 1], outputRange: [0, 1, 0.85] }),
            transform: [
              { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [x * 0.24, x] }) },
              { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [y * 0.24, y] }) },
            ],
          }]}>
            <Ionicons name={index % 3 === 0 ? 'sparkles' : scene.particle} size={index % 2 ? 13 : 21}
              color={index % 3 === 1 ? '#FFF1BA' : accent} />
          </Animated.View>
        )
      })}
      <Animated.View style={{ transform: [
        { translateX: burst.interpolate({ inputRange: beats, outputRange: [...scene.drift] }) },
        { translateY: burst.interpolate({ inputRange: beats, outputRange: [...scene.lift] }) },
        { rotate: burst.interpolate({ inputRange: beats, outputRange: scene.tilt.map(angle => angle + 'deg') }) },
        { scale: mascot },
      ] }}>{children}</Animated.View>
    </View>
  )
}

export function BuddyMove({ buddy, calm, artwork }: { buddy: Mascot; calm: boolean; artwork: ReactNode }) {
  const scene = scenes.find(item => item.mascot === buddy)!
  const [play, setPlay] = useState(0)
  return <View>
    {play > 0 ? <Celebration key={play} scene={scene} calm={calm} finale={false}>{artwork}</Celebration> : artwork}
    <Action label={play ? `Replay ${scene.move}` : `Show ${buddy}’s ${scene.move}`} secondary onPress={() => setPlay(value => value + 1)} />
  </View>
}

export function LizardHunt({ artwork, entry }: { entry?: Mascot | 'challenge'; artwork: (mascot: Mascot, peek?: boolean) => ReactNode }) {
  const [progress, setProgress] = useState<Progress>(initial)
  const [ready, setReady] = useState(false)
  const [storageMessage, setStorageMessage] = useState('')
  const [systemCalm, setSystemCalm] = useState(true)
  const [round, setRound] = useState<Round | null>(null)
  const [single, setSingle] = useState(false)
  const [seconds, setSeconds] = useState(60)
  const [selected, setSelected] = useState<Mascot | null>(null)
  const [hint, setHint] = useState('')
  const scroll = useRef<ScrollView>(null)
  const lock = useRef(false)
  const geckoAudio = useAudioPlayer(require('./assets/gecko-catch.wav'))
  const iguanaAudio = useAudioPlayer(require('./assets/iguana-catch.wav'))
  const dragonAudio = useAudioPlayer(require('./assets/dragon-catch.wav'))
  const calm = progress.calm || systemCalm
  useEffect(() => {
    if (!progress.sound) { geckoAudio.pause(); iguanaAudio.pause(); dragonAudio.pause() }
  }, [progress.sound, geckoAudio, iguanaAudio, dragonAudio])

  const scene = scenes[round?.index ?? 0]

  useEffect(() => {
    let active = true
    void loadHuntProgress().then(saved => {
      if (active) {
        setProgress(saved)
        if (entry) begin(entry, saved.relaxed)
      }
    }).catch(() => {
      if (active) setStorageMessage('Saved progress couldn’t be loaded. You can still play.')
    }).finally(() => { if (active) setReady(true) })
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemCalm)
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setSystemCalm(value) }).catch(() => {})
    return () => { active = false; subscription.remove() }
  }, [])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      const now = Date.now()
      setRound(current => {
        if (!current || current.phase !== 'search' || current.deadline === null) return current
        if (state !== 'active' && !current.pausedAt) return { ...current, pausedAt: now }
        if (state === 'active' && current.pausedAt) {
          return { ...current, deadline: current.deadline + now - current.pausedAt, pausedAt: undefined }
        }
        return current
      })
    })
    return () => subscription.remove()
  }, [])

  useEffect(() => {
    const frame = requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: !calm }))
    return () => cancelAnimationFrame(frame)
  }, [round?.phase, round?.index, calm])

  const phase = round?.phase
  const deadline = round?.deadline
  useEffect(() => {
    if (!deadline || phase !== 'search' || round?.pausedAt) return
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setSeconds(remaining)
      if (remaining === 0) {
        setRound(current => current?.deadline === deadline && current.phase === 'search'
          ? { ...current, phase: 'expired' } : current)
      }
    }
    tick()
    const interval = setInterval(tick, 250)
    return () => clearInterval(interval)
  }, [deadline, phase, round?.pausedAt])

  function update(next: Progress) {
    setProgress(next)
    saveQueue = saveQueue.then(() => SecureStore.setItemAsync(saveKey, JSON.stringify(next), {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    })).catch(() => {
      setStorageMessage('Progress couldn’t be saved. You can keep playing this round.')
    })
  }

  function begin(target: Mascot | 'challenge', relaxed: boolean) {
    const index = target === 'challenge' ? 0 : mascots.indexOf(target)
    setSingle(target !== 'challenge')
    lock.current = false
    setSeconds(60)
    setHint('')
    setRound({ index, hidingSpot: Math.floor(Math.random() * 3), deadline: relaxed ? null : Date.now() + 60000, phase: 'search' })
  }

  function start() { begin('challenge', progress.relaxed) }

  function find(spot: number) {
    if (!round || round.phase !== 'search' || lock.current) return
    const now = Date.now()
    if (round.deadline && now >= round.deadline) {
      setSeconds(0)
      setRound({ ...round, phase: 'expired' })
      return
    }
    if (spot !== round.hidingSpot) {
      setHint(`The ${scene.spots[spot][0].toLowerCase()} is empty. Try another spot!`)
      return
    }
    lock.current = true
    setHint('')
    const won = !single && round.index === scenes.length - 1
    update({ ...progress, champion: progress.champion || won,
      caught: progress.caught.includes(scene.mascot) ? progress.caught : [...progress.caught, scene.mascot] })
    if (round.deadline) setSeconds(Math.ceil((round.deadline - now) / 1000))
    setRound({ ...round, pausedAt: now, phase: won ? 'won' : 'caught' })
    if (progress.sound) {
      const player = { Gecko: geckoAudio, Iguana: iguanaAudio, Dragon: dragonAudio }[scene.mascot]
      void player.seekTo(0).then(() => player.play()).catch(() => {})
    }
    if (progress.vibration) Vibration.vibrate(80)
    AccessibilityInfo.announceForAccessibility(`You caught ${scene.mascot}!`)
  }

  function next() {
    if (!round || round.phase !== 'caught') return
    lock.current = false
    const now = Date.now()
    const deadline = round.deadline === null ? null : round.deadline + now - (round.pausedAt ?? now)
    setRound({ index: round.index + 1, hidingSpot: Math.floor(Math.random() * 3), deadline, phase: 'search' })
  }

  return (
    <View style={styles.safe}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Braxy’s Lizard Hunt</Text>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        <Text style={styles.collectionCount}>Collected {progress.caught.length} of 3</Text>
        <View style={styles.collection}>
          {scenes.map(item => {
            const found = progress.caught.includes(item.mascot)
            return (
              <View key={item.mascot} style={styles.stamp} accessible
                accessibilityLabel={`${item.mascot}, ${found ? 'collected' : 'to find'}`}>
                <Ionicons name={found ? 'checkmark-circle' : 'ellipse-outline'} size={19} color={found ? item.accent : '#97ADC2'} />
                <Text style={styles.stampLabel}>{item.mascot}</Text>
              </View>
            )
          })}
        </View>
        {!!storageMessage && <Text accessibilityLiveRegion="polite" style={styles.copy}>{storageMessage}</Text>}
        {!round && <>

          <Text accessibilityRole="header" style={styles.heading}>Your reptile collection</Text>
          {ready && <Action label={progress.relaxed ? 'Champion Challenge · untimed' : 'Champion Challenge · 60 seconds'} onPress={start} />}
          <Text style={styles.copy}>Three friends. Three hideouts. One adventure. Tap a card to meet your next explorer.</Text>
          {progress.champion && <Text style={styles.badge}>🏆 Lizard Hunt Champion</Text>}
          {!ready && <Text style={styles.copy}>Loading your collection…</Text>}
            {ready && <View style={styles.settings}>
              <Text accessibilityRole="header" style={styles.badge}>Play your way</Text>
              <Text style={styles.copy}>Take your time with untimed play, or keep celebrations gentle with reduced motion.</Text>
              {([
                ['relaxed', 'Play without a timer'], ['sound', 'Catch sounds'], ['vibration', 'Catch vibration'], ['calm', 'Reduce motion'],
              ] as const).map(([key, label]) => (
                <View key={key} style={styles.setting}>
                  <Text style={styles.copy}>{label}</Text>
                  <Switch accessibilityLabel={label} value={key === 'calm' ? calm : progress[key]}
                    disabled={key === 'calm' && systemCalm} onValueChange={value => update({ ...progress, [key]: value })} />
                </View>
              ))}
            </View>}
          {scenes.map(item => {
            const found = progress.caught.includes(item.mascot)
            const expanded = selected === item.mascot
            return (
              <View key={item.mascot}><Pressable accessibilityRole="button" accessibilityState={{ expanded }}
                accessibilityLabel={`${item.mascot}, ${found ? 'collected' : 'waiting to be discovered'}`}
                onPress={() => setSelected(expanded ? null : item.mascot)}
                style={({ pressed }) => [styles.collectible, { borderColor: found ? item.accent : '#364D63' }, pressed && styles.pressed]}>
                <LinearGradient colors={[item.sky, item.ground]} style={styles.collectibleArt}>
                  {artwork(item.mascot)}
                </LinearGradient>
                <View style={styles.collectibleBody}>
                  <Text style={[styles.badge, { color: item.accent }]}>{item.mascot}</Text>
                  <Text style={styles.copy}>{item.personality}</Text>
                  <Text style={[styles.collectionCount, { color: found ? item.accent : '#97ADC2' }]}>{found ? '✓ In your collection' : 'Find me in the hunt'}</Text>
                  {expanded && <Text style={styles.copy}>{item.story} Look in {item.place}.</Text>}
                </View>
              </Pressable>
              {expanded && ready && (found ? <Action secondary label={progress.buddy === item.mascot ? `${item.mascot} is your buddy` : `Make ${item.mascot} my buddy`} onPress={() => update({ ...progress, buddy: item.mascot })} /> :
                <Action label={`Track ${item.mascot} in ${item.place}`} onPress={() => begin(item.mascot, progress.relaxed)} />)}
              </View>
            )
          })}
          <Text style={styles.copy}>Your collection and play settings stay on this device.</Text>
        </>}

        {round && (
          <LinearGradient colors={[scene.sky, scene.ground]} style={styles.panel}>
            <Action label="Return to collection" secondary onPress={() => {
              geckoAudio.pause(); iguanaAudio.pause(); dragonAudio.pause()
              setRound(null)
              setHint('')
            }} />
            {(round.phase === 'search' || round.phase === 'caught') && (
              <Text style={[styles.status, { color: scene.accent }]}>
                {scene.place} · {round.deadline ? `${seconds}s left` : 'Untimed'}
              </Text>
            )}
            {round.phase === 'search' && <>
              <Text accessibilityRole="header" style={styles.heading}>Find {scene.mascot}</Text>
              <Text style={styles.copy}>Look for the reptile, then tap its hiding spot.</Text>
              <View style={styles.spots}>
                {scene.spots.map(([name, icon], index) => {
                  const hiding = index === round.hidingSpot
                  return (
                    <Pressable key={name} accessibilityRole="button"
                      accessibilityLabel={hiding ? `Catch ${scene.mascot} near ${name}` : `Check ${name}`}
                      onPress={() => find(index)} style={({ pressed }) => [styles.spot, pressed && styles.pressed]}>
                      <View style={styles.hideout}>
                        <Ionicons name={icon} size={38} color={scene.accent} style={styles.scenery} />
                        {hiding && <View pointerEvents="none" style={styles.hiddenMascot}>{artwork(scene.mascot, true)}</View>}
                      </View>
                      <Text style={styles.spotLabel}>{name}</Text>
                    </Pressable>
                  )
                })}
              </View>
              {!!hint && <Text accessibilityLiveRegion="polite" style={styles.copy}>{hint}</Text>}
            </>}
            {round.phase === 'caught' && <>
              <Celebration scene={scene} calm={calm} finale={false}>{artwork(scene.mascot)}</Celebration>
              <Text accessibilityRole="header" style={styles.heading}>{scene.mascot}’s {scene.move}!</Text>
              {single ? <Action label="Back to collection" onPress={() => setRound(null)} /> : <Action label={`Find ${scenes[round.index + 1]?.mascot}`} onPress={next} />}
            </>}
            {round.phase === 'won' && <>
              <Celebration scene={scene} calm={calm} finale>{artwork('Dragon')}</Celebration>
              <Text accessibilityRole="header" style={styles.heading}>🏆 Lizard Hunt Champion!</Text>
              <Text style={styles.copy}>Dragon’s Ember Flight completes your trio.</Text>
              <Action label="Play again" onPress={start} />
              <Action label="Back to collection" onPress={() => setRound(null)} secondary />
            </>}
            {(round.phase === 'caught' || round.phase === 'won') && <Action secondary label={progress.buddy === scene.mascot ? `${scene.mascot} is your buddy` : `Make ${scene.mascot} my buddy`} onPress={() => update({ ...progress, buddy: scene.mascot })} />}
            {round.phase === 'expired' && <>
              <Text accessibilityRole="header" style={styles.heading}>Time’s up!</Text>
              <Text style={styles.copy}>Your catches stay in your collection. Try again or switch to untimed play from your collection.</Text>
              <Action label="Try again" onPress={() => begin(single ? scene.mascot : 'challenge', progress.relaxed)} />
              <Action label="Back to collection" onPress={() => setRound(null)} secondary />
            </>}
          </LinearGradient>
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  collectible: { borderWidth: 1, borderRadius: 22, overflow: 'hidden', backgroundColor: '#10283E' },
  collectibleArt: { alignItems: 'center', paddingVertical: 12 },
  collectibleBody: { padding: 18, gap: 8 },

  safe: { flex: 1, backgroundColor: '#061426' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 8, gap: 12 },
  title: { flex: 1, color: 'white', fontSize: 27, fontWeight: '800' },
  celebration: { height: 192, position: 'relative', alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 180, height: 180, borderRadius: 90, borderWidth: 2, backgroundColor: '#071A3566' },
  particle: { position: 'absolute', width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  content: { width: '100%', maxWidth: 580, alignSelf: 'center', padding: 16, gap: 16 },
  collectionCount: { color: '#DAE8F3', fontWeight: '700', fontSize: 15 },
  collection: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stamp: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8, borderRadius: 12, backgroundColor: '#12283E' },
  stampLabel: { color: 'white', fontWeight: '700' },
  panel: { backgroundColor: '#10283E', borderRadius: 22, borderWidth: 1, borderColor: '#364D63', padding: 16, gap: 14 },
  heading: { color: 'white', fontSize: 27, lineHeight: 34, fontWeight: '800' },
  copy: { color: '#DAE8F3', fontSize: 16, lineHeight: 23, flexShrink: 1 },
  badge: { color: '#FFD27B', fontSize: 19, fontWeight: '800' },
  status: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  previewArt: { alignItems: 'center' },
  settings: { gap: 6, marginTop: 4 },
  setting: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48 },
  spots: { flexDirection: 'row', gap: 6 },
  spot: { flex: 1, minWidth: 0, minHeight: 118, borderRadius: 12, borderWidth: 1, borderColor: '#D9EEFF66', backgroundColor: '#071A35AE', overflow: 'hidden', justifyContent: 'space-between' },
  hideout: { height: 87, alignItems: 'center', justifyContent: 'center' },
  scenery: { opacity: 0.55 },
  hiddenMascot: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  spotLabel: { color: 'white', textAlign: 'center', fontWeight: '700', fontSize: 13, padding: 5 },
  action: { minHeight: 48, borderRadius: 12, padding: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#67E8F9' },
  actionLabel: { color: '#061426', fontWeight: '800', fontSize: 16, textAlign: 'center' },
  secondary: { backgroundColor: '#112940', borderWidth: 1, borderColor: '#6689A3' },
  secondaryLabel: { color: 'white' },
  pressed: { opacity: 0.75 },
})
