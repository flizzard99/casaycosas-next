// Muslin Parade — Originkit

interface Placement {
    x: number
    y: number
    angle: number
    tilt: number
}
interface PointerSettings {
    hover: boolean
    reach: number
    lean: number
    breeze: number
    swipe: boolean
    dragSpeed: number
}
interface Advanced {
    fov: number
    turn: number
    pitch: number
    roll: number
    skew: number
    cling: number
    damping: number
    airDrag: number
    backColor: string
    foldShade: number
}

const REF_W = 710
const REF_H = 902
const REF_ASPECT = REF_W / REF_H

/**
 * Reference-frame pixels per world unit at the resting cloth: the frame's
 * half height (451 px) spans 0.658 world units there, whatever the fov.
 */
const HALF_VIEW = 0.658
const PX_PER_UNIT = REF_H / 2 / HALF_VIEW
/** The fitted cloth: 0.724 × 1 world units → 496 × 685 px in the card. */
const DEFAULT_CARD_WIDTH = 496
const DEFAULT_CARD_HEIGHT = 685
const DEFAULT_GAP = 28.5
/** The clip's near-rigid 0.3 s slide. */
const DEFAULT_DRAG_TIME = 0.3
const DEFAULT_PLACEMENT: Placement = { x: 0, y: 0, angle: 0, tilt: 0 }
const DEFAULT_POINTER: PointerSettings = { hover: true, reach: 5, lean: 5, breeze: 5, swipe: true, dragSpeed: 5 }
/** Drag Speed 0–10 → how many cloths the row travels per cloth the pointer drags: ⅓× … 1× (at 5) … 3×. */
const dragMult = (s: number) => Math.pow(3, (clamp(s, 0, 10) - 5) / 5)
/**
 * A drag reads the pointer a little behind the frame, between two of its
 * timestamped samples. Mice and touch screens report at their own rate, so the
 * newest sample lands a different distance back each frame; reading at a steady
 * delay turns that beat into an even line. The delay is a shade over the
 * pointer's own sample gap: any less and the row stops dead between samples, any
 * more is lag. Bounds in ms: a 1000 Hz mouse sits at the floor, 30 Hz input at the top.
 */
const DRAG_DELAY_MIN = 8
const DRAG_DELAY_MAX = 36
const DRAG_DELAY_GAPS = 1.3
/** Pointer samples kept for it: an eighth of a second of a 1000 Hz mouse. */
const DRAG_TRAIL = 128
/** Window (ms) the release velocity is measured over. */
const FLICK_WINDOW = 60
/** A hand's release settles over at least this (s): Drag Time's snap is for moves that start at rest. */
const RELEASE_MIN = 0.24
/** Nearest the row may bring a point to the camera while dragging (world units), and how far off it may send one (slots). */
const DRAG_NEAR = 0.15
const DRAG_FAR = 16
const DEFAULT_GUST_CARDS = 2
const MAX_GUST_CARDS = 10
const DEFAULT_ADVANCED: Advanced = {
    fov: 30,
    turn: -29.7,
    pitch: 1.9,
    roll: 0.9,
    skew: 15.1,
    cling: 100,
    damping: 2.2,
    airDrag: 8,
    backColor: "#161616",
    foldShade: 0.5,
}

// ---------------------------------------------------------------------------
// Cloth topology and constants
// ---------------------------------------------------------------------------

/** Grid columns × rows: ~0.035 of the cloth height per cell. */
const NX = 21
const NY = 29
const NP = NX * NY
/**
 * Render mesh: the sim grid refined REFINE× by Catmull-Rom (folds and bent
 * edges stay round), plus a one-vertex skirt past every side. The skirt is
 * what makes the card's outline smooth: the edge is the rounded-rect SDF's
 * anti-aliasing ramp, which fades out *beyond* the shape — with the mesh
 * ending exactly on the edge that half of the ramp had no fragments, and the
 * outline fell back to raw triangle rasterisation (stair-steps that read as
 * broken lines, worse when a moving frame is scaled up). The skirt's pixels
 * are discarded by the SDF; it is never seen.
 */
const REFINE = 3
const FX = (NX - 1) * REFINE + 1
const FY = (NY - 1) * REFINE + 1
const RX = FX + 2
const RY = FY + 2
const RP = RX * RY
/** Skirt width in texture units (across, down); in cloth units that is ~0.022 × 0.02 of the height. */
const SKIRT_U = 0.03
const SKIRT_V = 0.02
/** Fixed physics substep; the same motion at 60, 120 or 144 Hz. */
const H_STEP = 1 / 120
const MAX_STEPS = 6
const ITERATIONS = 4
/** Stretch / shear / bend constraint stiffness (per iteration). */
const K_STRETCH = 1
const K_SHEAR = 0.55
const K_BEND = 0.9
/** Share of the track's acceleration the cloth feels (it rides nearly rigid, as in the clip). */
const FRAME_INERTIA = 0.14
/** Spring map: firmest at this material point (left of centre, as the clip's cloth holds there). */
const ANCHOR_X = -0.18
const ANCHOR_Y = 0.3
const ANCHOR_SIGMA2 = 0.11
const ANCHOR_FLOOR = 0.28
/** Gust: delay after the slide starts (× slide), rise and fall times, life. */
const GUST_DELAY = 0.5
/** For long moves the gust starts this long before arrival (the clip's 0.15 s at a 0.3 s move). */
const GUST_LEAD = 0.15
/** Autoplay never starts the next move until the last one has landed and its gust has settled (~1.8 s, as in the clip). */
const MIN_REST = 1.8
const GUST_RISE = 0.07
const GUST_FALL = 0.3
const GUST_LIFE = 1.6
/** Gust direction in the cloth's own frame (x right along the row, y up, z out of the face). */
const GUST_X = 0.6
const GUST_Y = 1
const GUST_Z = -3.2
/** In-plane tug on the loosely held parts, × gust. */
const GUST_TUG = 45
const GUST_TURB = 0.4
/** Share of the tug the leading (left) edge feels; the trailing edge feels all of it. */
const GUST_LEAD_MIN = 0.3
/** Wind each step further from the landing card keeps (the clip's next card takes 0.8). */
const GUST_SPREAD = 0.8
/** Drag wind: row speed (slots/s) at which it is fully up, and its strength there as a share of a gust. */
const DRAG_WIND_SPEED = 2.5
const DRAG_WIND_MAX = 0.7
/** Extra damping (/s) once the gust has died away. */
const SETTLE_DAMP = 7
/** Rest test: displacement and per-step travel, in cloth heights (~0.4 px). */
const SLEEP_DISP = 6e-4
const SLEEP_STEP = 2e-5
/** Light in world space (upper left, in front). */
const LIGHT = normalize3([-0.35, 0.55, 0.76])
/** Visible slot window: how far left/right of the current slot to consider. */
const SLOTS_LEFT = 7
const SLOTS_RIGHT = 5 // ⌈MAX_GUST_CARDS ÷ 2⌉: the wind must find a card on screen at either end of its reach
/** Slots this close to the track position are simulated; the rest draw flat. */
const SIM_RANGE = 1.6
/**
 * Prints: a texture's long side is the smallest of these that covers the card
 * as shown (device pixels, +10%); the built-ins are vector art, so a bigger
 * card is re-baked crisp rather than magnified. Cache capped by memory.
 */
const TEX_BUCKETS = [640, 896, 1152]
const TEX_BUDGET_BYTES = 32e6
/** The built-ins' own proportions (the fitted 0.724 cloth). */
/** Hover: ease time, lean at Lean 10 with the pointer on an edge, lift toward the camera (cloth heights). */
const HOVER_EASE = 0.12
const HOVER_MAX_DEG = 12
const HOVER_LIFT = 0.035
/** Frame pacing and resolution budget. */
const FRAME_MS = 1000 / 60
/** Seconds of still frames drawn before an autoplay slide, so it starts at full pace. */
const WARM_UP = 0.15
/** Resolution ladder levels (share of full buffer scale). */
const RES_LEVELS = [1, 0.85, 0.72, 0.6]
const MAX_DPR = 1.6
const MAX_PIXELS = 2e6

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function normalize3(v: number[]): [number, number, number] {
    const l = Math.hypot(v[0], v[1], v[2]) || 1
    return [v[0] / l, v[1] / l, v[2] / l]
}
function clamp(v: number, a: number, b: number) {
    return v < a ? a : v > b ? b : v
}
function parseColor(c: string, out: Float32Array) {
    const s = (c || "").trim()
    let r = 0, g = 0, b = 0
    let m = /^#([0-9a-f]{3,8})$/i.exec(s)
    if (m) {
        let h = m[1]
        if (h.length === 3 || h.length === 4) h = h.split("").map((x) => x + x).join("")
        r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16)
    } else if ((m = /rgba?\(([^)]+)\)/i.exec(s))) {
        const p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat)
        r = p[0] || 0; g = p[1] || 0; b = p[2] || 0
    }
    out[0] = r / 255; out[1] = g / 255; out[2] = b / 255
}

// 4×4 column-major matrices -------------------------------------------------

type M4 = Float32Array
function m4(): M4 {
    const m = new Float32Array(16)
    m[0] = m[5] = m[10] = m[15] = 1
    return m
}
function mul(out: M4, a: M4, b: M4) {
    for (let c = 0; c < 4; c++) {
        const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3]
        out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3
        out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3
        out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3
        out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3
    }
    return out
}
/** Rotation R = Ry(yaw) · Rx(pitch) · Rz(roll), the order the pose was fitted in. */
function poseRotation(out: M4, yaw: number, pitch: number, roll: number) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    const cp = Math.cos(pitch), sp = Math.sin(pitch)
    const cr = Math.cos(roll), sr = Math.sin(roll)
    // rows of Ry·Rx·Rz
    const r00 = cy * cr + sy * sp * sr, r01 = -cy * sr + sy * sp * cr, r02 = sy * cp
    const r10 = cp * sr, r11 = cp * cr, r12 = -sp
    const r20 = -sy * cr + cy * sp * sr, r21 = sy * sr + cy * sp * cr, r22 = cy * cp
    out.fill(0)
    out[0] = r00; out[1] = r10; out[2] = r20
    out[4] = r01; out[5] = r11; out[6] = r21
    out[8] = r02; out[9] = r12; out[10] = r22
    out[15] = 1
    return out
}

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec2 aUv;
uniform mat4 uModel;
uniform mat4 uProj;
uniform vec4 uPlace;   // cos, sin of Angle; Offset in NDC
uniform vec2 uPivot;   // content centre, NDC
uniform float uAspect;
out vec2 vUv;
out vec3 vN;
out vec3 vW;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  vN = mat3(uModel) * aNor;
  vUv = aUv;
  vec4 c = uProj * w;
  vec2 q = (c.xy - uPivot * c.w) * vec2(uAspect, 1.0);
  q = vec2(uPlace.x * q.x + uPlace.y * q.y, -uPlace.y * q.x + uPlace.x * q.y);
  c.xy = q / vec2(uAspect, 1.0) + (uPivot + uPlace.zw) * c.w;
  gl_Position = c;
}`

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vN;
in vec3 vW;
uniform sampler2D uArt;
uniform vec3 uBack;
uniform vec2 uHalf;
uniform float uRad;
uniform vec3 uLight;
uniform float uRestShade;
uniform float uShade;
out vec4 o;
float sdRound(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 m = (vUv - 0.5) * (uHalf * 2.0);
  float d = sdRound(m, uHalf, uRad);
  // one screen pixel of d, measured as a gradient (fwidth overstates it ~1.4×)
  float aa = max(length(vec2(dFdx(d), dFdy(d))), 1e-5);
  float a = clamp(0.5 - d / aa, 0.0, 1.0);
  if (a <= 0.003) discard;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(-vW);
  float ndl = max(dot(N, uLight), 0.0);
  float sp = pow(max(dot(N, normalize(uLight + V)), 0.0), 40.0);
  vec3 col;
  if (gl_FrontFacing) {
    vec3 art = texture(uArt, vUv, -0.35).rgb;
    float s = mix(1.0, (0.5 + 0.55 * ndl) / uRestShade, uShade);
    col = art * min(s, 1.06) + sp * 0.04 * uShade;
  } else {
    col = uBack * (0.55 + 0.7 * ndl) + vec3(sp * 0.3);
  }
  o = vec4(col * a, a);
}`

/** Texture warm-up: one triangle over a 1×1 target, sampling the print at two mip levels. */
const WARM_VS = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`
const WARM_FS = `#version 300 es
precision mediump float;
uniform sampler2D uArt;
out vec4 o;
void main() {
  o = textureLod(uArt, vec2(0.5), 0.0) * 0.5 + textureLod(uArt, vec2(0.5), 4.0) * 0.5;
}`

interface LiveProps {
    items: readonly string[]
    gap: number
    cardWidth: number
    cardHeight: number
    radius: number
    placement: Placement
    pointer: PointerSettings
    autoplay: boolean
    interval: number
    direction: "left" | "right"
    dragTime: number
    gust: number
    gustCards: number
    adv: Advanced
}

interface Cloth {
    slot: number
    pos: Float32Array
    prev: Float32Array
    nor: Float32Array
    /** Refined render positions / normals and their interleaved upload. */
    fine: Float32Array
    fineNor: Float32Array
    inter: Float32Array
    vbo: WebGLBuffer | null
    vao: WebGLVertexArrayObject | null
    asleep: boolean
    dirty: boolean
    /** Pointer weight per particle for this frame. */
    pw: Float32Array
    pwActive: boolean
    /** Which way the wind last blew on it along the row (+1 / −1). */
    side: number
    /** Wind on it this substep. */
    windy: boolean
    /** The frame it was last on screen; `drawn` counts them. */
    drawnAt: number
}

interface Gust {
    t0: number
    amp: number
    phase: number
    /** The card it lands on, and the way the row was travelling (+1 / −1). */
    slot: number
    side: number
    /** Strength this substep. */
    now: number
}

interface ArtEntry {
    key: string
    canvas: HTMLCanvasElement
    tex: WebGLTexture | null
    ready: boolean
    used: number
    bytes: number
    /** Long side it was baked at. */
    long: number
}

export function iniciarMuslinParade(
    root: HTMLDivElement,
    canvas: HTMLCanvasElement,
    items: readonly string[],
    mostrarCanvas: (listo: boolean) => void
): () => void {
    const liveRef: { current: LiveProps } = { current: {
        items,
        gap: 24,
        cardWidth: 415,
        cardHeight: 560,
        radius: 2,
        placement: DEFAULT_PLACEMENT,
        pointer: DEFAULT_POINTER,
        autoplay: true,
        interval: 3,
        direction: "left",
        dragTime: 0.24,
        gust: 5,
        gustCards: 1,
        adv: DEFAULT_ADVANCED,
    } }
    let canvasListo = false
    let punteroEncima = false
    let enFoco = false
    let gl: WebGL2RenderingContext | null = null
    let disposed = false

    // ---- topology (shared) ----
    // the drawn mesh is the refined FX × FY grid with its skirt ring: RX × RY
    const skirtUv = (i: number, n: number, m: number) => (i <= 0 ? -m : i >= n + 1 ? 1 + m : (i - 1) / (n - 1))
    const uvs = new Float32Array(RP * 2)
    for (let r = 0; r < RY; r++)
        for (let c = 0; c < RX; c++) {
            uvs[(r * RX + c) * 2] = skirtUv(c, FX, SKIRT_U)
            uvs[(r * RX + c) * 2 + 1] = skirtUv(r, FY, SKIRT_V)
        }
    const idx = new Uint16Array((RX - 1) * (RY - 1) * 6)
    {
        let k = 0
        for (let r = 0; r < RY - 1; r++)
            for (let c = 0; c < RX - 1; c++) {
                const a = r * RX + c, b = a + 1, d = a + RX, e = d + 1
                idx[k++] = a; idx[k++] = d; idx[k++] = b
                idx[k++] = b; idx[k++] = d; idx[k++] = e
            }
    }
    /** Scratch for refine(): sim rows refined across (NY × FX). */
    const refineRows = new Float32Array(NY * FX * 3)
    /** Catmull-Rom weights for the REFINE−1 in-between points of a span. */
    const crW = new Float64Array((REFINE - 1) * 4)
    for (let j = 1; j < REFINE; j++) {
        const t = j / REFINE, t2 = t * t, t3 = t2 * t, o = (j - 1) * 4
        crW[o] = (-t3 + 2 * t2 - t) / 2
        crW[o + 1] = (3 * t3 - 5 * t2 + 2) / 2
        crW[o + 2] = (-3 * t3 + 4 * t2 + t) / 2
        crW[o + 3] = (t3 - t2) / 2
    }
    // constraints: pairs, rest length, stiffness
    const cPairs: number[] = []
    const cK: number[] = []
    const addC = (a: number, b: number, k: number) => {
        cPairs.push(a, b)
        cK.push(k)
    }
    for (let r = 0; r < NY; r++)
        for (let c = 0; c < NX; c++) {
            const i = r * NX + c
            if (c + 1 < NX) addC(i, i + 1, K_STRETCH)
            if (r + 1 < NY) addC(i, i + NX, K_STRETCH)
            if (c + 1 < NX && r + 1 < NY) {
                addC(i, i + NX + 1, K_SHEAR)
                addC(i + 1, i + NX, K_SHEAR)
            }
            if (c + 2 < NX) addC(i, i + 2, K_BEND)
            if (r + 2 < NY) addC(i, i + 2 * NX, K_BEND)
        }
    const NC = cK.length
    const cA = new Uint16Array(NC), cB = new Uint16Array(NC)
    const cStiff = new Float32Array(cK)
    for (let k = 0; k < NC; k++) {
        cA[k] = cPairs[2 * k]
        cB[k] = cPairs[2 * k + 1]
    }
    const cRest = new Float32Array(NC)
    const home = new Float32Array(NP * 3)
    const homeNor = new Float32Array(NP * 3)
    const restInter = new Float32Array(RP * 6)
    /** Spring map for wind blowing each way along the row: the firm spot sits on the leading side. */
    const kHomeW = new Float32Array(NP)
    const kHomeFlip = new Float32Array(NP)
    // material coordinates, in cloth heights: x across the width (the card's aspect), y up
    const mx = new Float32Array(NP), my = new Float32Array(NP)
    let homeSkew = NaN
    let homeAspect = NaN
    function buildHome(skew: number, aspectA: number) {
        if (skew === homeSkew && aspectA === homeAspect) return false
        homeSkew = skew
        homeAspect = aspectA
        for (let r = 0; r < NY; r++)
            for (let c = 0; c < NX; c++) {
                const i = r * NX + c
                mx[i] = (c / (NX - 1) - 0.5) * aspectA
                my[i] = 0.5 - r / (NY - 1)
            }
        // the flat rest mesh, on the refined grid with its skirt (rest is affine, so this is exact)
        for (let r = 0; r < RY; r++)
            for (let c = 0; c < RX; c++) {
                const i = (r * RX + c) * 6
                const fx = (uvs[(r * RX + c) * 2] - 0.5) * aspectA, fy = 0.5 - uvs[(r * RX + c) * 2 + 1]
                restInter[i] = fx + skew * fy
                restInter[i + 1] = fy
                restInter[i + 2] = 0
                restInter[i + 3] = 0
                restInter[i + 4] = 0
                restInter[i + 5] = 1
            }
        for (let i = 0; i < NP; i++) {
            home[i * 3] = mx[i] + skew * my[i]
            home[i * 3 + 1] = my[i]
            home[i * 3 + 2] = 0
            homeNor[i * 3 + 2] = 1
            const dy = my[i] - ANCHOR_Y
            const dx = mx[i] - ANCHOR_X, dxF = mx[i] + ANCHOR_X
            kHomeW[i] = ANCHOR_FLOOR + (1 - ANCHOR_FLOOR) * Math.exp(-(dx * dx + dy * dy) / ANCHOR_SIGMA2)
            kHomeFlip[i] = ANCHOR_FLOOR + (1 - ANCHOR_FLOOR) * Math.exp(-(dxF * dxF + dy * dy) / ANCHOR_SIGMA2)
        }
        for (let k = 0; k < NC; k++) {
            const a = cA[k] * 3, b = cB[k] * 3
            cRest[k] = Math.hypot(home[b] - home[a], home[b + 1] - home[a + 1])
        }
        return true
    }
    buildHome(DEFAULT_ADVANCED.skew / 100, DEFAULT_CARD_WIDTH / DEFAULT_CARD_HEIGHT)
    /** Card aspect (width ÷ height) and world size of one cloth height, from Card Width / Height. */
    let clothA = DEFAULT_CARD_WIDTH / DEFAULT_CARD_HEIGHT
    let clothS = DEFAULT_CARD_HEIGHT / PX_PER_UNIT

    // ---- state ----
    let W = 1, H = 1 // layout px
    let shown = 1 // on-screen scale of the layout box, clamped
    let resScale = 1
    let bufW = 0, bufH = 0
    let visible = true
    let inView = true
    const reduceMotion =
        typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null

    let clock = 0 // active seconds
    let u = 0 // track position, in slots
    let dragFrom = 0, dragTo = 0
    let tween: { from: number; to: number; v0: number; t0: number; dur: number } | null = null
    let lastAdvance = 0
    let lastDur = DEFAULT_DRAG_TIME
    let entrancePending = false
    let entranceBlocked = false
    const gusts: Gust[] = []
    let gustCount = 0
    /** Wind a drag is raising right now, its way along the row, and its turbulence phase. */
    let dragWind = 0
    let dragSide = 1
    let dragPhase = 0
    // track samples for frame acceleration (per substep)
    let uS1 = 0, uS2 = 0

    // pointer
    let pX = 0, pY = 0 // client coords, last event
    let pIn = false
    let pMoved = false
    let pLastMove = -10
    let pu = 0.5, pv = 0.5 // share of frame
    let pPrevU = 0.5, pPrevV = 0.5
    let pVelU = 0, pVelV = 0 // share per second, smoothed
    /**
     * A press. Once it becomes a drag, `s0` is the point on the row that was
     * grabbed (slots from the centre card) and `s` where the pointer is on the row now.
     */
    let down: { id: number; x: number; y: number; t: number; u0: number; moved: boolean; grabbed: boolean; s0: number; s: number } | null = null
    /** The press's pointer samples, as a ring of (time ms, clientX). */
    const trail = new Float64Array(DRAG_TRAIL * 2)
    let trailN = 0, trailI = 0
    /** How far behind the frame a drag reads the pointer (ms); eased, as a jump in it would jump the row. */
    let dragDelay = DRAG_DELAY_MAX
    function followSampleRate() {
        if (trailN < 5) return
        const newest = ((trailI - 1 + DRAG_TRAIL) % DRAG_TRAIL) * 2
        const older = ((trailI - 5 + DRAG_TRAIL) % DRAG_TRAIL) * 2
        const gap = (trail[newest] - trail[older]) / 4
        dragDelay += (clamp(gap * DRAG_DELAY_GAPS, DRAG_DELAY_MIN, DRAG_DELAY_MAX) - dragDelay) * 0.1
    }
    function trailPush(t: number, x: number) {
        if (trailN) {
            const last = ((trailI - 1 + DRAG_TRAIL) % DRAG_TRAIL) * 2
            if (t <= trail[last]) {
                trail[last + 1] = x // same instant, or a clock that will not resolve it
                return
            }
        }
        trail[trailI * 2] = t
        trail[trailI * 2 + 1] = x
        trailI = (trailI + 1) % DRAG_TRAIL
        if (trailN < DRAG_TRAIL) trailN++
    }
    /** The pointer's x at time t, between its samples; held at either end. */
    function trailAt(t: number) {
        let i = (trailI - 1 + DRAG_TRAIL) % DRAG_TRAIL
        let tB = trail[i * 2], xB = trail[i * 2 + 1]
        if (t >= tB) return xB
        for (let k = 1; k < trailN; k++) {
            i = (i - 1 + DRAG_TRAIL) % DRAG_TRAIL
            const tA = trail[i * 2], xA = trail[i * 2 + 1]
            if (t >= tA) return xA + ((xB - xA) * (t - tA)) / (tB - tA)
            tB = tA
            xB = xA
        }
        return xB
    }
    const rect = { left: 0, top: 0, width: 1, height: 1 }
    let rectStale = true

    const cloths = new Map<number, Cloth>()
    const pool: Cloth[] = []

    // ---- GL resources ----
    let prog: WebGLProgram | null = null
    let uni: Record<string, WebGLUniformLocation | null> = {}
    let uvBuf: WebGLBuffer | null = null
    let idxBuf: WebGLBuffer | null = null
    let restVbo: WebGLBuffer | null = null
    let restVao: WebGLVertexArrayObject | null = null
    let restDirty = true
    let fallbackTex: WebGLTexture | null = null
    let aniso: { TEXTURE_MAX_ANISOTROPY_EXT: number; MAX_TEXTURE_MAX_ANISOTROPY_EXT: number } | null = null
    let maxAniso = 1
    let maxTex = 2048
    /** Long side every print is baked at: grows to the biggest card shown, resets on a resize or card edit. */
    let texLong = TEX_BUCKETS[0]
    let texKey = ""
    const ONE_SIDE = [1]
    /** Cards within this many slots of the centre are "near": they share the big print size. */
    const NEAR_SLOTS = 2
    const BOTH_SIDES = [1, -1]
    const arts = new Map<string, ArtEntry>()
    let artUse = 0

    const proj = m4()
    const rest = m4()
    const tmpA = m4()
    const tmpB = m4()
    const tmpC = m4()
    const tmpD = m4()
    const IDENTITY = m4()
    /** Hover lean per slot: eased position (x, y) and amount a toward targets. */
    const hovers = new Map<number, { x: number; y: number; a: number; tx: number; ty: number; ta: number }>()
    let hoverK = 0
    function easeHover(h: { x: number; y: number; a: number; tx: number; ty: number; ta: number }, slot: number) {
        h.a += (h.ta - h.a) * hoverK
        if (h.ta > 0) {
            h.x += (h.tx - h.x) * hoverK
            h.y += (h.ty - h.y) * hoverK
        }
        if (h.ta === 0 && h.a < 1e-4) hovers.delete(slot)
    }
    /** Draw order scratch: visible slots and their depth (no per-frame arrays). */
    const orderK = new Int32Array(32)
    const orderZ = new Float64Array(32)
    const orderNeed = new Float64Array(32)
    const toRelease: Cloth[] = []
    const model = m4()
    const backCol = new Float32Array(3)
    let backKey = ""

    function compile(type: number, src: string) {
        const s = gl!.createShader(type)!
        gl!.shaderSource(s, src)
        gl!.compileShader(s)
        if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS) && !gl!.isContextLost()) {
            console.warn("MuslinParade shader:", gl!.getShaderInfoLog(s))
        }
        return s
    }
    function makeVao(vbo: WebGLBuffer) {
        const g = gl!
        const vao = g.createVertexArray()
        g.bindVertexArray(vao)
        g.bindBuffer(g.ARRAY_BUFFER, vbo)
        g.enableVertexAttribArray(0)
        g.vertexAttribPointer(0, 3, g.FLOAT, false, 24, 0)
        g.enableVertexAttribArray(1)
        g.vertexAttribPointer(1, 3, g.FLOAT, false, 24, 12)
        g.bindBuffer(g.ARRAY_BUFFER, uvBuf)
        g.enableVertexAttribArray(2)
        g.vertexAttribPointer(2, 2, g.FLOAT, false, 0, 0)
        g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, idxBuf)
        g.bindVertexArray(null)
        return vao
    }
    function initGL(): boolean {
        gl = canvas.getContext("webgl2", {
            alpha: true,
            premultipliedAlpha: true,
            antialias: false,
            depth: false,
            stencil: false,
            powerPreference: "low-power",
            preserveDrawingBuffer: false,
        })
        if (!gl) return false
        const g = gl
        const p = g.createProgram()!
        g.attachShader(p, compile(g.VERTEX_SHADER, VS))
        g.attachShader(p, compile(g.FRAGMENT_SHADER, FS))
        g.linkProgram(p)
        if (!g.getProgramParameter(p, g.LINK_STATUS)) {
            if (!g.isContextLost()) console.warn("MuslinParade link:", g.getProgramInfoLog(p))
            return false
        }
        prog = p
        uni = {}
        for (const n of ["uModel", "uProj", "uPlace", "uPivot", "uAspect", "uArt", "uBack", "uHalf", "uRad", "uLight", "uRestShade", "uShade"])
            uni[n] = g.getUniformLocation(p, n)
        uvBuf = g.createBuffer()
        g.bindBuffer(g.ARRAY_BUFFER, uvBuf)
        g.bufferData(g.ARRAY_BUFFER, uvs, g.STATIC_DRAW)
        idxBuf = g.createBuffer()
        g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, idxBuf)
        g.bufferData(g.ELEMENT_ARRAY_BUFFER, idx, g.STATIC_DRAW)
        restVbo = g.createBuffer()
        g.bindBuffer(g.ARRAY_BUFFER, restVbo)
        g.bufferData(g.ARRAY_BUFFER, restInter, g.DYNAMIC_DRAW)
        restVao = makeVao(restVbo!)
        restDirty = false
        aniso = g.getExtension("EXT_texture_filter_anisotropic") as { TEXTURE_MAX_ANISOTROPY_EXT: number; MAX_TEXTURE_MAX_ANISOTROPY_EXT: number } | null
        maxAniso = aniso ? Math.min(16, g.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1
        maxTex = g.getParameter(g.MAX_TEXTURE_SIZE) || 2048
        timerExt = g.getExtension("EXT_disjoint_timer_query_webgl2") as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
        queries.length = 0
        gpuEma = 0
        fallbackTex = g.createTexture()
        g.bindTexture(g.TEXTURE_2D, fallbackTex)
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([236, 236, 236, 255]))
        for (const c of cloths.values()) {
            c.vbo = null
            c.vao = null
        }
        for (const c of pool) {
            c.vbo = null
            c.vao = null
        }
        for (const a of arts.values()) a.tex = null
        warmProg = null
        warmFbo = null
        msFbo = msColor = msDepth = rsFbo = rsColor = null
        targetW = targetH = 0
        g.useProgram(p)
        g.uniform1i(uni.uArt, 0)
        g.enable(g.DEPTH_TEST)
        g.depthFunc(g.LEQUAL)
        g.enable(g.BLEND)
        g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
        g.clearColor(0, 0, 0, 0)
        return true
    }

    // ---- prints ----
    /** Cover a TW×TH box on the source's own aspect; fy picks the vertical band (0 top … 1 bottom). */
    function coverDraw(g2: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, TW: number, TH: number, fy: number) {
        const s = Math.max(TW / sw, TH / sh)
        const dw = sw * s, dh = sh * s
        g2.drawImage(src, (TW - dw) / 2, -(dh - TH) * fy, dw, dh)
    }
    /**
     * The print for a card, baked at `long` texels on its long side — one size
     * for every copy of a print, so a card never re-bakes as it moves along
     * the row. A bake (paint + upload + mipmaps) is the one costly thing here,
     * so while the row is moving any older bake stands in and the sharper one
     * is made in the pause after the slide (prebake). Only a print with no
     * bake at all is made on the spot.
     */
    let bakesThisFrame = 0
    let bakeAllowed = true
    /** Set by artFor: false when a stand-in was returned and a bake is owed. */
    let artFinal = true
    function artFor(src: string, long: number): ArtEntry {
        artFinal = true
        const base = src + "@" + clothA.toFixed(3)
        const key = base + "#" + long
        let e = arts.get(key)
        if (!e) {
            // any bake at least this big serves (a card shrinking as it recedes never re-bakes);
            // while baking is not allowed, the biggest smaller one stands in
            let big: ArtEntry | null = null, small: ArtEntry | null = null
            for (const a of arts.values()) {
                if (!a.ready || !a.key.startsWith(base + "#")) continue
                if (a.long >= long) { if (!big || a.long < big.long) big = a }
                else if (!small || a.long > small.long) small = a
            }
            if (big) {
                big.used = ++artUse
                return big
            }
            if (small && (!bakeAllowed || bakesThisFrame >= 1)) {
                small.used = ++artUse
                artFinal = false
                return small
            }
        }
        if (!e) {
            bakesThisFrame++
            const cv = document.createElement("canvas")
            const TW = Math.max(1, Math.round(clothA <= 1 ? long * clothA : long))
            const TH = Math.max(1, Math.round(clothA <= 1 ? long : long / clothA))
            cv.width = TW
            cv.height = TH
            e = { key, canvas: cv, tex: null, ready: false, used: 0, bytes: TW * TH * 4 * 1.34, long }
            arts.set(key, e)
            const entry = e
            const g2 = cv.getContext("2d")
            if (g2) {
                g2.fillStyle = "#ECECEC"
                g2.fillRect(0, 0, TW, TH)
                const im = new window.Image()
                im.decoding = "async"
                im.onload = () => {
                    if (disposed) return
                    coverDraw(g2, im, im.naturalWidth, im.naturalHeight, TW, TH, 0.5)
                    entry.ready = true
                    if (entry.tex && gl) uploadArt(entry)
                    wake()
                }
                im.onerror = () => {
                    entry.ready = true
                }
                im.src = src
            }
            // keep the cache within its memory budget: drop least recently used prints
            let total = 0
            for (const a of arts.values()) total += a.bytes
            while (total > TEX_BUDGET_BYTES && arts.size > 1) {
                let oldest: ArtEntry | null = null
                for (const a of arts.values()) if (a !== e && (!oldest || a.used < oldest.used)) oldest = a
                if (!oldest) break
                if (oldest.tex && gl) gl.deleteTexture(oldest.tex)
                arts.delete(oldest.key)
                total -= oldest.bytes
            }
        }
        e.used = ++artUse
        return e
    }
    /**
     * Between slides: bake (and upload) the prints the next slides will show,
     * one per tick, nearest first and those coming in ahead of the row first.
     */
    let prebakeTimer: ReturnType<typeof setTimeout> | null = null
    function prebake(on: boolean) {
        if (prebakeTimer) clearTimeout(prebakeTimer)
        prebakeTimer = null
        if (!on || disposed || lost || !gl) return
        prebakeTimer = setTimeout(prebakeStep, 24)
    }
    function prebakeStep() {
        prebakeTimer = null
        if (disposed || lost || !gl || raf) return
        if (bakeNextNear(Math.round(u))) prebakeTimer = setTimeout(prebakeStep, 24)
    }
    /** Bake one missing print for the near cards around slot c0 (ahead first); false when none are missing. */
    function bakeNextNear(c0: number): boolean {
        const L = liveRef.current
        const items = L.items
        const n = items.length
        const ahead = L.direction === "right" ? -1 : 1
        // order: current, then alternately ahead / behind, reaching two past the visible window
        // the near cards (and the next ones in) share texLong; far cards reuse those bakes
        for (let d = 0; d <= 3; d++) {
            for (const sgn of d === 0 ? ONE_SIDE : d <= NEAR_SLOTS ? BOTH_SIDES : ONE_SIDE) {
                const k = c0 + sgn * ahead * d
                const ii = ((k % n) + n) % n
                const item = items[ii]
                bakeAllowed = true
                bakesThisFrame = 0
                const art = artFor(item, texLong)
                if (art.ready && !art.tex) uploadArt(art)
                if (bakesThisFrame === 0) continue // already had one big enough
                return true
            }
        }
        return false
    }
    function uploadArt(e: ArtEntry) {
        const g = gl!
        if (!e.tex) e.tex = g.createTexture()
        g.bindTexture(g.TEXTURE_2D, e.tex)
        g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
        g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, e.canvas)
        g.generateMipmap(g.TEXTURE_2D)
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR)
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR)
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE)
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
        if (aniso) g.texParameterf(g.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso)
        warmTexture(e.tex)
    }
    /**
     * Drivers defer a texture's real upload to its first draw, which would land
     * on the first frame of the slide that shows it. Sample it once into a
     * hidden 1×1 target now, while nothing is moving, and flush.
     */
    let warmProg: WebGLProgram | null = null
    let warmFbo: WebGLFramebuffer | null = null
    let warmRb: WebGLRenderbuffer | null = null
    function warmTexture(tex: WebGLTexture | null) {
        const g = gl
        if (!g || !tex) return
        if (!warmProg) {
            const p = g.createProgram()!
            g.attachShader(p, compile(g.VERTEX_SHADER, WARM_VS))
            g.attachShader(p, compile(g.FRAGMENT_SHADER, WARM_FS))
            g.linkProgram(p)
            warmProg = p
            warmFbo = g.createFramebuffer()
            warmRb = g.createRenderbuffer()
            g.bindRenderbuffer(g.RENDERBUFFER, warmRb)
            g.renderbufferStorage(g.RENDERBUFFER, g.RGBA8, 1, 1)
            g.bindFramebuffer(g.FRAMEBUFFER, warmFbo)
            g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, warmRb)
        }
        g.bindFramebuffer(g.FRAMEBUFFER, warmFbo)
        g.viewport(0, 0, 1, 1)
        g.useProgram(warmProg)
        g.bindVertexArray(null)
        g.activeTexture(g.TEXTURE0)
        g.bindTexture(g.TEXTURE_2D, tex)
        g.drawArrays(g.TRIANGLES, 0, 3)
        // restore what the frame's draw loop relies on (this can run mid-loop)
        g.bindFramebuffer(g.FRAMEBUFFER, msFbo)
        g.viewport(0, 0, drawW, drawH)
        g.useProgram(prog)
        g.flush()
    }

    // ---- cloths ----
    function newCloth(): Cloth {
        return {
            slot: 0,
            pos: new Float32Array(NP * 3),
            prev: new Float32Array(NP * 3),
            nor: new Float32Array(NP * 3),
            fine: new Float32Array(RP * 3),
            fineNor: new Float32Array(RP * 3),
            inter: new Float32Array(RP * 6),
            vbo: null,
            vao: null,
            asleep: true,
            dirty: true,
            pw: new Float32Array(NP),
            pwActive: false,
            side: 1,
            windy: false,
            drawnAt: 0,
        }
    }
    function resetCloth(c: Cloth) {
        c.pos.set(home)
        c.prev.set(home)
        c.nor.set(homeNor)
        c.asleep = true
        c.dirty = true
        c.pwActive = false
        c.windy = false
    }
    function acquire(slot: number) {
        let c = cloths.get(slot)
        if (c) return c
        c = pool.pop() || newCloth()
        c.slot = slot
        c.drawnAt = drawn
        resetCloth(c)
        cloths.set(slot, c)
        return c
    }
    function release(c: Cloth) {
        cloths.delete(c.slot)
        pool.push(c)
    }
    function computeNormals(p: Float32Array, n: Float32Array, gx = NX, gy = NY) {
        for (let r = 0; r < gy; r++) {
            const r0 = r > 0 ? r - 1 : r, r1 = r < gy - 1 ? r + 1 : r
            for (let c = 0; c < gx; c++) {
                const c0 = c > 0 ? c - 1 : c, c1 = c < gx - 1 ? c + 1 : c
                const xa = (r * gx + c1) * 3, xb = (r * gx + c0) * 3
                const ya = (r0 * gx + c) * 3, yb = (r1 * gx + c) * 3
                const ax = p[xa] - p[xb], ay = p[xa + 1] - p[xb + 1], az = p[xa + 2] - p[xb + 2]
                const bx = p[ya] - p[yb], by = p[ya + 1] - p[yb + 1], bz = p[ya + 2] - p[yb + 2]
                let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
                const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1 // not hypot: this runs 5,000× a card a frame
                nx /= l; ny /= l; nz /= l
                const i = (r * gx + c) * 3
                n[i] = nx; n[i + 1] = ny; n[i + 2] = nz
            }
        }
    }
    /**
     * Sim grid → render grid: REFINE× by Catmull-Rom (separable: across, then
     * down; extrapolated linearly past the sim edge), then the skirt ring, each
     * skirt vertex continuing its edge's last span outward by the skirt width.
     */
    function refine(p: Float32Array, out: Float32Array) {
        const t = refineRows
        // across: NY rows × FX
        for (let r = 0; r < NY; r++)
            for (let C = 0; C < FX; C++) {
                const o = (r * FX + C) * 3
                const c = Math.floor(C / REFINE), j = C - c * REFINE
                const i1 = (r * NX + c) * 3
                if (j === 0) {
                    t[o] = p[i1]; t[o + 1] = p[i1 + 1]; t[o + 2] = p[i1 + 2]
                    continue
                }
                const w = (j - 1) * 4, i2 = i1 + 3
                for (let k = 0; k < 3; k++) {
                    const p1 = p[i1 + k], p2 = p[i2 + k]
                    const p0 = c > 0 ? p[i1 - 3 + k] : 2 * p1 - p2
                    const p3 = c + 2 < NX ? p[i2 + 3 + k] : 2 * p2 - p1
                    t[o + k] = crW[w] * p0 + crW[w + 1] * p1 + crW[w + 2] * p2 + crW[w + 3] * p3
                }
            }
        // down: into the interior of out (offset one row and one column for the skirt)
        for (let R = 0; R < FY; R++) {
            const r = Math.floor(R / REFINE), j = R - r * REFINE
            for (let C = 0; C < FX; C++) {
                const o = ((R + 1) * RX + C + 1) * 3
                const i1 = (r * FX + C) * 3
                if (j === 0) {
                    out[o] = t[i1]; out[o + 1] = t[i1 + 1]; out[o + 2] = t[i1 + 2]
                    continue
                }
                const w = (j - 1) * 4, i2 = i1 + FX * 3
                for (let k = 0; k < 3; k++) {
                    const p1 = t[i1 + k], p2 = t[i2 + k]
                    const p0 = r > 0 ? t[i1 - FX * 3 + k] : 2 * p1 - p2
                    const p3 = r + 2 < NY ? t[i2 + FX * 3 + k] : 2 * p2 - p1
                    out[o + k] = crW[w] * p0 + crW[w + 1] * p1 + crW[w + 2] * p2 + crW[w + 3] * p3
                }
            }
        }
        // skirt: left/right columns from each interior row, then top/bottom rows (corners included)
        const kx = SKIRT_U * (FX - 1), ky = SKIRT_V * (FY - 1)
        for (let R = 1; R <= FY; R++) {
            const row = R * RX * 3
            for (let k = 0; k < 3; k++) {
                const e0 = out[row + 3 + k], e1 = out[row + 6 + k]
                out[row + k] = e0 + (e0 - e1) * kx
                const f0 = out[row + FX * 3 + k], f1 = out[row + (FX - 1) * 3 + k]
                out[row + (FX + 1) * 3 + k] = f0 + (f0 - f1) * kx
            }
        }
        for (let C = 0; C < RX; C++) {
            for (let k = 0; k < 3; k++) {
                const e0 = out[(RX + C) * 3 + k], e1 = out[(2 * RX + C) * 3 + k]
                out[C * 3 + k] = e0 + (e0 - e1) * ky
                const f0 = out[(FY * RX + C) * 3 + k], f1 = out[((FY - 1) * RX + C) * 3 + k]
                out[((FY + 1) * RX + C) * 3 + k] = f0 + (f0 - f1) * ky
            }
        }
    }

    // ---- track ----
    function trackAt(t: number) {
        if (!tween) return u
        const s = clamp((t - tween.t0) / tween.dur, 0, 1)
        // cubic Hermite from (from, v0) to (to, 0): ease-in-out when starting still
        const s2 = s * s, s3 = s2 * s
        const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2
        return h00 * tween.from + h10 * tween.v0 * tween.dur + h01 * tween.to
    }
    function trackVel(t: number) {
        if (!tween) return 0
        const s = clamp((t - tween.t0) / tween.dur, 0, 1)
        if (s >= 1) return 0
        const s2 = s * s
        const d00 = 6 * s2 - 6 * s, d10 = 3 * s2 - 4 * s + 1, d01 = -6 * s2 + 6 * s
        return (d00 * tween.from + d10 * tween.v0 * tween.dur + d01 * tween.to) / tween.dur
    }
    /**
     * Move to a slot. `from` is where the journey began when that is not here:
     * a drag has already done most of its travel by the time it lets go, and
     * both the gust and its direction belong to the whole of it.
     */
    function goTo(target: number, v0: number, withGust: boolean, from = u, minDur = 0) {
        const L = liveRef.current
        const dist = Math.abs(target - u)
        if (dist < 1e-4 && Math.abs(v0) < 1e-3) return
        const dur = Math.max(0.12, minDur, clamp(L.dragTime, 0.1, 5) * (0.75 + 0.25 * Math.min(dist, 4)))
        // a flick's speed carries into the move, but a long Drag Time would turn that
        // into an overshoot and swing back: keep the Hermite path monotonic (|m0| ≤ 3Δ)
        const delta = target - u
        let m0 = v0 * dur
        if (m0 * delta < 0) m0 = 0
        else if (Math.abs(m0) > 3 * Math.abs(delta)) m0 = 3 * delta
        tween = { from: u, to: target, v0: m0 / dur, t0: clock, dur }
        lastAdvance = clock
        lastDur = dur
        // the gust meets the card as it lands, however long the move takes, and blows
        // the way this move really went, whatever the Direction setting says; on top of
        // a drag's wind it only makes up the difference, or a released card folds in half
        const travel = Math.max(dist, Math.abs(target - from))
        if (withGust && travel > 0.3) {
            addGust(clock + Math.max(dur * GUST_DELAY, dur - GUST_LEAD), Math.min(1, travel) * (1 - dragWind), target, Math.sign(target - from) || Math.sign(delta))
        }
        wake()
    }
    /** Clock time the next autoplay step is due: the interval, but never before the move has landed and rested. */
    function nextDue(L: LiveProps) {
        return lastAdvance + Math.max(0.5, L.interval, lastDur + MIN_REST)
    }
    function addGust(t0: number, amp: number, slot: number, side: number) {
        gustCount++
        gusts.push({ t0, amp, phase: (gustCount * 2.39996) % (Math.PI * 2), slot, side, now: 0 })
    }
    function step(dir: number) {
        const base = tween ? tween.to : Math.round(u)
        goTo(base + dir, tween ? trackVel(clock) : 0, true)
    }
    // ---- frame → screen mapping (one path for drawing and pointer) ----
    const pivot = { x: 0, y: 0 }
    let placeCos = 1, placeSin = 0, offX = 0, offY = 0
    let aspect = 1
    const tiltM = m4()
    function updateCamera() {
        const L = liveRef.current
        const A = L.adv
        aspect = W / Math.max(H, 1)
        const zoom = Math.min(1, aspect / REF_ASPECT)
        const f = 1 / Math.tan(((clamp(A.fov, 5, 100) * Math.PI) / 180) / 2)
        const near = 0.05, far = 60
        proj.fill(0)
        proj[0] = (f / aspect) * zoom
        proj[5] = f * zoom
        proj[10] = (far + near) / (near - far)
        proj[11] = -1
        proj[14] = (2 * far * near) / (near - far)
        // rest pose: centre and turn fitted from the clip, distance from the fov
        // the frame's half height spans HALF_VIEW units at the cloth (fitted at fov 30 → d 2.456)
        const d = HALF_VIEW / Math.tan(((clamp(A.fov, 5, 100) * Math.PI) / 180) / 2)
        poseRotation(rest, (A.turn * Math.PI) / 180, (A.pitch * Math.PI) / 180, (A.roll * Math.PI) / 180)
        rest[12] = -0.04 * (d / 2.456)
        rest[13] = -0.035 * (d / 2.456)
        rest[14] = -d
        // Tilt about the content centre, about the camera's right axis
        const P = L.placement
        const tl = (-clamp(P.tilt, -90, 90) * Math.PI) / 180
        const ct = Math.cos(tl), st = Math.sin(tl)
        const cy = rest[13], cz = rest[14]
        tiltM.fill(0)
        tiltM[0] = 1
        tiltM[5] = ct; tiltM[6] = st
        tiltM[9] = -st; tiltM[10] = ct
        tiltM[15] = 1
        // translation so rotation is about (·, cy, cz)
        tiltM[13] = cy - (ct * cy - st * cz)
        tiltM[14] = cz - (st * cy + ct * cz)
        mul(tmpA, tiltM, rest)
        rest.set(tmpA)
        // pivot = projected content centre
        const cx = rest[12], ccy = rest[13], ccz = rest[14]
        const cw = -ccz
        pivot.x = (proj[0] * cx) / cw
        pivot.y = (proj[5] * ccy) / cw
        const ang = (clamp(P.angle, -180, 180) * Math.PI) / 180
        placeCos = Math.cos(ang)
        placeSin = Math.sin(ang)
        offX = (clamp(P.x, -50, 50) / 100) * 2
        offY = (-clamp(P.y, -50, 50) / 100) * 2
    }
    /** Cloth space (cloth heights) → world: along the row by slot, scaled to the card's height. */
    function slotBase(out: M4, slot: number, spacing: number) {
        tmpB.set(IDENTITY)
        tmpB[0] = tmpB[5] = tmpB[10] = clothS
        tmpB[12] = (slot - u) * spacing
        return mul(out, rest, tmpB)
    }
    /** slotBase, then the hover lean: the point under the pointer presses away, the card lifts. */
    const hoverM = m4()
    function slotModel(out: M4, slot: number, spacing: number) {
        slotBase(out, slot, spacing)
        const h = hovers.get(slot)
        if (!h || h.a < 1e-5) return out
        const L = liveRef.current
        const k = ((clamp(L.pointer.lean, 0, 10) / 10) * HOVER_MAX_DEG * Math.PI) / 180
        const ty = 2 * h.x * k * h.a // about the cloth's vertical: +x side goes away
        const tx = -2 * h.y * k * h.a // about its horizontal: +y side goes away
        const cy = Math.cos(ty), sy = Math.sin(ty), cx = Math.cos(tx), sx = Math.sin(tx)
        // Ry(ty) · Rx(tx), lifted toward the camera
        hoverM.set(IDENTITY)
        hoverM[0] = cy; hoverM[1] = 0; hoverM[2] = -sy
        hoverM[4] = sy * sx; hoverM[5] = cx; hoverM[6] = cy * sx
        hoverM[8] = sy * cx; hoverM[9] = -sx; hoverM[10] = cy * cx
        hoverM[14] = HOVER_LIFT * h.a * (clamp(L.pointer.lean, 0, 10) / 5)
        tmpD.set(out)
        return mul(out, tmpD, hoverM)
    }
    /**
     * Which card is under the pointer: the pointer's ray through the inverse
     * placement and lens, met with each near card's resting plane. Returns the
     * nearest hit inside a card as (slot, x across −½…½, y up −½…½).
     */
    const hoverHit = { slot: 0, x: 0, y: 0 }
    function pickCard(spacing: number): boolean {
        const nx = pu * 2 - 1, ny = 1 - pv * 2
        const a = (nx - pivot.x - offX) * aspect, b = ny - pivot.y - offY
        const qx = placeCos * a - placeSin * b, qy = placeSin * a + placeCos * b
        const dx = (qx / aspect + pivot.x) / proj[0], dy = (qy + pivot.y) / proj[5], dz = -1
        let bestT = Infinity
        const skew = homeSkew
        for (let k = Math.round(u) - 2; k <= Math.round(u) + 2; k++) {
            const m = slotBase(tmpC, k, spacing)
            const ox = m[12], oy = m[13], oz = m[14]
            const n0 = m[8], n1 = m[9], n2 = m[10]
            const den = dx * n0 + dy * n1 + dz * n2
            if (Math.abs(den) < 1e-9) continue
            const t = (ox * n0 + oy * n1 + oz * n2) / den
            if (!(t > 0) || t >= bestT) continue
            const rx = dx * t - ox, ry = dy * t - oy, rz = dz * t - oz
            const s2 = clothS * clothS
            const lx = (rx * m[0] + ry * m[1] + rz * m[2]) / s2
            const ly = (rx * m[4] + ry * m[5] + rz * m[6]) / s2
            const mxm = lx - skew * ly
            if (Math.abs(mxm) > clothA / 2 || Math.abs(ly) > 0.5) continue
            bestT = t
            hoverHit.slot = k
            hoverHit.x = mxm / clothA
            hoverHit.y = ly
        }
        return bestT < Infinity
    }
    /** Project a local point through model + camera + placement to NDC; returns w (≤0 = behind). */
    const ndc = { x: 0, y: 0, w: 1 }
    function project(m: M4, x: number, y: number, z: number) {
        const wx = m[0] * x + m[4] * y + m[8] * z + m[12]
        const wy = m[1] * x + m[5] * y + m[9] * z + m[13]
        const wz = m[2] * x + m[6] * y + m[10] * z + m[14]
        const cw = -wz
        const qx = ((proj[0] * wx) / cw - pivot.x) * aspect
        const qy = (proj[5] * wy) / cw - pivot.y
        ndc.x = (placeCos * qx + placeSin * qy) / aspect + pivot.x + offX
        ndc.y = -placeSin * qx + placeCos * qy + pivot.y + offY
        ndc.w = cw
        return ndc
    }

    /** Share of the frame's width at which a point `s` slots along the row shows. */
    function rowShare(s: number, spacing: number) {
        return (project(slotBase(tmpA, u + s, spacing), 0, 0, 0).x + 1) / 2
    }
    /**
     * Which point on the row shows at this share of the frame's width: Newton on
     * the row's own projection, from a nearby guess. The row recedes one way and
     * looms the other, so a card's on-screen distance differs by side and by
     * place, and no single pixels-per-slot can hold a card under the pointer.
     */
    function rowAt(share: number, guess: number, spacing: number) {
        // stop short of the camera, on whichever side of the row comes toward it
        const kz = rest[2] * spacing
        const lim = kz ? (-rest[14] - DRAG_NEAR) / kz : DRAG_FAR
        const lo = kz > 0 ? -DRAG_FAR : Math.max(-DRAG_FAR, lim)
        const hi = kz > 0 ? Math.min(DRAG_FAR, lim) : DRAG_FAR
        let s = clamp(guess, lo, hi)
        for (let i = 0; i < 5; i++) {
            const a = rowShare(s, spacing)
            const e = share - a
            if (Math.abs(e) < 1e-4) break
            const slope = (rowShare(s + 0.02, spacing) - a) / 0.02
            // a row turned edge-on to the drag (Angle near ±90°) has no slope to follow
            s = clamp(s + clamp(e / (Math.abs(slope) < 0.03 ? Math.sign(slope || 1) * 0.03 : slope), -1, 1), lo, hi)
        }
        return s
    }

    // ---- sizing ----
    const ro = new ResizeObserver(() => {
        W = Math.max(1, root.clientWidth)
        H = Math.max(1, root.clientHeight)
        rectStale = true
        const r = root.getBoundingClientRect()
        shown = clamp(r.width / W, 1, 2)
        wake()
    })
    ro.observe(root)
    /**
     * Canvas zoom and parent transforms resize nothing, so the observer never
     * hears of them. While idle, glance at the rect twice a second (a read, no
     * drawing) and redraw sharp if the on-screen scale changed.
     */
    let zoomTimer: ReturnType<typeof setInterval> | null = null
    function watchZoom(on: boolean) {
        if (zoomTimer) clearInterval(zoomTimer)
        zoomTimer = null
        if (!on) return
        zoomTimer = setInterval(() => {
            const r = root.getBoundingClientRect()
            const sh = clamp(r.width / W, 1, 2)
            if (Math.abs(sh - shown) > 0.01) {
                shown = sh
                rectStale = true
                wake()
            }
        }, 500)
    }
    /** Device pixels per layout pixel at full quality (the ladder scales this down while moving). */
    function fullScale() {
        const dpr = Math.min(MAX_DPR, (typeof window !== "undefined" && window.devicePixelRatio) || 1)
        let s = dpr * shown
        const px = W * H * s * s
        if (px > MAX_PIXELS) s *= Math.sqrt(MAX_PIXELS / px)
        return s
    }
    /**
     * Canvas and render targets at full quality, (re)allocated only when that
     * size changes. The quality ladder never reallocates: a lower level renders
     * into the lower-left drawW × drawH of the same multisampled target.
     */
    let msFbo: WebGLFramebuffer | null = null
    let msColor: WebGLRenderbuffer | null = null
    let msDepth: WebGLRenderbuffer | null = null
    let rsFbo: WebGLFramebuffer | null = null
    let rsColor: WebGLRenderbuffer | null = null
    let targetW = 0, targetH = 0
    let drawW = 1, drawH = 1
    function sizeBuffer() {
        const g = gl!
        const s = fullScale()
        const bw = Math.max(1, Math.round(W * s)), bh = Math.max(1, Math.round(H * s))
        if (bw !== bufW || bh !== bufH) {
            bufW = bw
            bufH = bh
            canvas.width = bw
            canvas.height = bh
        }
        if (bw !== targetW || bh !== targetH || !msFbo) {
            targetW = bw
            targetH = bh
            const samples = Math.min(4, g.getParameter(g.MAX_SAMPLES) || 0)
            if (!msFbo) {
                msFbo = g.createFramebuffer()
                msColor = g.createRenderbuffer()
                msDepth = g.createRenderbuffer()
                rsFbo = g.createFramebuffer()
                rsColor = g.createRenderbuffer()
            }
            g.bindRenderbuffer(g.RENDERBUFFER, msColor)
            g.renderbufferStorageMultisample(g.RENDERBUFFER, samples, g.RGBA8, bw, bh)
            g.bindRenderbuffer(g.RENDERBUFFER, msDepth)
            g.renderbufferStorageMultisample(g.RENDERBUFFER, samples, g.DEPTH_COMPONENT24, bw, bh)
            g.bindFramebuffer(g.FRAMEBUFFER, msFbo)
            g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, msColor)
            g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, msDepth)
            g.bindRenderbuffer(g.RENDERBUFFER, rsColor)
            g.renderbufferStorage(g.RENDERBUFFER, g.RGBA8, bw, bh)
            g.bindFramebuffer(g.FRAMEBUFFER, rsFbo)
            g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, rsColor)
            g.bindFramebuffer(g.FRAMEBUFFER, null)
        }
        drawW = Math.max(1, Math.round(bw * resScale))
        drawH = Math.max(1, Math.round(bh * resScale))
    }
    /** Multisampled scene → canvas: resolve in place at full level, else resolve then scale up. */
    function present() {
        const g = gl!
        g.bindFramebuffer(g.READ_FRAMEBUFFER, msFbo)
        if (drawW === bufW && drawH === bufH) {
            g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null)
            g.blitFramebuffer(0, 0, bufW, bufH, 0, 0, bufW, bufH, g.COLOR_BUFFER_BIT, g.NEAREST)
        } else {
            g.bindFramebuffer(g.DRAW_FRAMEBUFFER, rsFbo)
            g.blitFramebuffer(0, 0, drawW, drawH, 0, 0, drawW, drawH, g.COLOR_BUFFER_BIT, g.NEAREST)
            g.bindFramebuffer(g.READ_FRAMEBUFFER, rsFbo)
            g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null)
            g.blitFramebuffer(0, 0, drawW, drawH, 0, 0, bufW, bufH, g.COLOR_BUFFER_BIT, g.LINEAR)
        }
        g.bindFramebuffer(g.FRAMEBUFFER, null)
    }

    // ---- pointer ----
    function onMove(e: PointerEvent) {
        pX = e.clientX
        pY = e.clientY
        pIn = true
        pMoved = true
        if (down && e.pointerId === down.id) {
            const L = liveRef.current
            if (!L.pointer.swipe) return
            // every sample since the last event, each with its own time
            const samples = e.getCoalescedEvents ? e.getCoalescedEvents() : null
            if (samples && samples.length) for (let i = 0; i < samples.length; i++) trailPush(samples[i].timeStamp, samples[i].clientX)
            else trailPush(e.timeStamp, e.clientX)
            const dx = e.clientX - down.x
            if (!down.moved && Math.abs(dx) > 6) {
                down.moved = true
                try {
                    root.setPointerCapture(e.pointerId)
                } catch {
                    /* capture is a nicety */
                }
            }
        }
        wake()
    }
    function onDown(e: PointerEvent) {
        if (!canvasListo) return
        if (e.pointerType !== "mouse") liveRef.current.autoplay = false
        if (e.button !== undefined && e.button > 0) return
        pX = e.clientX
        pY = e.clientY
        pIn = true
        pMoved = true
        down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), u0: u, moved: false, grabbed: false, s0: 0, s: 0 }
        trailN = trailI = 0
        trailPush(e.timeStamp, e.clientX)
        rectStale = true
        wake()
    }
    function onUp(e: PointerEvent) {
        if (!down || e.pointerId !== down.id) return
        const d = down
        down = null
        const L = liveRef.current
        const dirSign = L.direction === "right" ? -1 : 1
        if (d.moved && L.pointer.swipe) {
            // flick: carry the release velocity, land on a whole slot
            trailPush(e.timeStamp, e.clientX)
            const mult = dragMult(L.pointer.dragSpeed)
            const spacing = spacingOf(L)
            const tUp = e.timeStamp - dragDelay
            const sA = rowAt((trailAt(tUp - FLICK_WINDOW) - rect.left) / rect.width, d.s, spacing)
            const sB = rowAt((trailAt(tUp) - rect.left) / rect.width, sA, spacing)
            const v = (-(sB - sA) * mult * 1000) / FLICK_WINDOW
            const from = Math.round(d.u0)
            // a faster Drag Speed throws further: up to 2 cloths at 1×, 6 at 3×
            const reachT = Math.min(6, 2 * mult)
            let target = Math.round(u + clamp(v * 0.22, -reachT, reachT))
            // a deliberate drag of a fifth of a cloth is enough to move on
            if (target === from && Math.abs(u - from) > 0.2) target = from + Math.sign(u - from)
            goTo(target, clamp(v, -12 * mult, 12 * mult), true, from, RELEASE_MIN + 0.08 * Math.min(Math.abs(target - u), 4))
        } else if (performance.now() - d.t < 450) {
            // rect was refreshed by the frame after pointerdown
            const left = (e.clientX - rect.left) / Math.max(rect.width, 1) < 0.33
            step(left ? -dirSign : dirSign)
        }
        if (e.pointerType !== "mouse") pIn = false
        wake()
    }
    function onLeave(e: PointerEvent) {
        if (down && e.pointerId === down.id && down.moved) return
        pIn = false
        wake()
    }
    function onCancel(e: PointerEvent) {
        if (down && e.pointerId === down.id) {
            down = null
            goTo(Math.round(u), 0, false)
        }
        pIn = false
    }
    const onEnter = (event: PointerEvent) => {
        punteroEncima = event.pointerType === "mouse"
        wake()
    }
    const onExit = () => {
        punteroEncima = false
        wake()
    }
    const onFocus = () => {
        enFoco = true
        wake()
    }
    const onBlur = () => {
        enFoco = false
        wake()
    }
    const onKey = (event: KeyboardEvent) => {
        if (!canvasListo) return
        if (event.key === " " || event.key === "Escape") {
            event.preventDefault()
            liveRef.current.autoplay = event.key === " " && !liveRef.current.autoplay
            enFoco = !liveRef.current.autoplay
            wake()
        } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault()
            liveRef.current.autoplay = false
            step(event.key === "ArrowRight" ? 1 : -1)
        }
    }
    root.addEventListener("pointerenter", onEnter)
    root.addEventListener("pointerleave", onExit)
    root.addEventListener("focus", onFocus)
    root.addEventListener("blur", onBlur)
    root.addEventListener("keydown", onKey)
    root.addEventListener("pointermove", onMove)
    root.addEventListener("pointerdown", onDown)
    root.addEventListener("pointerup", onUp)
    root.addEventListener("pointerleave", onLeave)
    root.addEventListener("pointercancel", onCancel)
    const onScroll = () => {
        rectStale = true
    }
    window.addEventListener("scroll", onScroll, { passive: true, capture: true })

    // ---- visibility ----
    let io: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== "undefined") {
        io = new IntersectionObserver((en) => {
            inView = en[en.length - 1].isIntersecting
            if (inView) wake()
            else sleep()
        })
        io.observe(root)
    }
    const onVis = () => {
        visible = document.visibilityState !== "hidden"
        if (visible) wake()
        else sleep()
    }
    document.addEventListener("visibilitychange", onVis)

    // ---- context loss ----
    let lost = false
    const onLost = (e: Event) => {
        e.preventDefault()
        lost = true
        canvasListo = false
        mostrarCanvas(false)
        sleep()
    }
    const onRestored = () => {
        lost = false
        bufW = bufH = 0
        if (initGL()) wake()
    }
    canvas.addEventListener("webglcontextlost", onLost)
    canvas.addEventListener("webglcontextrestored", onRestored)

    // ---- loop ----
    let raf = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    let lastNow = 0
    let lastDraw = 0
    let idleSince = 0 // performance.now() when the loop went idle (autoplay clock keeps running)
    let acc = 0
    let needDraw = true
    let drawn = 0
    // vsync pacing: cadence = median of recent display ticks, draw every Nth
    const tickGaps = new Float64Array(15)
    const tickSort = new Float64Array(15)
    let tickN = 0, tickI = 0, lastTick = 0
    let cadence = FRAME_MS
    let everyN = 1
    // resolution ladder: level into RES_LEVELS; settled frames draw at level 0
    let level = 0
    let upBanUntil = 0
    let lastStepDown = -1e9
    let overFrames = 0, underFrames = 0
    let gpuEma = 0
    let timerExt: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null
    const queries: { q: WebGLQuery; level: number }[] = []
    const gapHist = new Float64Array(9)
    let gapI = 0, gapN = 0
    let probe: { from: number; t: number; before: number } | null = null
    let probeBanUntil = 0
    /** A slower even cadence, chosen while moving when the device cannot hold everyN; 0 = off. */
    let slowN = 0
    let slowSince = 0
    function stepLevel(to: number, now: number) {
        if (to > level) {
            // a level we just climbed to failing again: wait longer before trying it
            if (now - lastStepDown < 4000) upBanUntil = now + 30000
            lastStepDown = now
        }
        // predict the new GPU time so the EMA does not trigger again straight away
        const r = RES_LEVELS[to] / RES_LEVELS[level]
        gpuEma *= r * r
        level = to
        overFrames = underFrames = 0
    }
    /** Poll finished GPU timer queries (oldest first) into gpuEma, at the level they ran. */
    function readQueries() {
        const g = gl
        if (!g || !timerExt) return
        while (queries.length) {
            const head = queries[0]
            if (!g.getQueryParameter(head.q, g.QUERY_RESULT_AVAILABLE)) break
            queries.shift()
            const disjoint = g.getParameter(timerExt.GPU_DISJOINT_EXT)
            const ms = g.getQueryParameter(head.q, g.QUERY_RESULT) / 1e6
            g.deleteQuery(head.q)
            if (disjoint || head.level !== level) continue
            gpuEma = gpuEma ? gpuEma + (ms - gpuEma) * 0.15 : ms
        }
    }
    function medianOf(src: Float64Array, n: number, scratch: Float64Array) {
        for (let i = 0; i < n; i++) {
            const v = src[i]
            let j = i - 1
            while (j >= 0 && scratch[j] > v) {
                scratch[j + 1] = scratch[j]
                j--
            }
            scratch[j + 1] = v
        }
        return n ? scratch[n >> 1] : 0
    }
    const gapSort = new Float64Array(9)

    function wake() {
        if (disposed || lost) return
        // a sleeping loop draws on its first frame; a running one keeps its 60 fps pace
        if (!raf) needDraw = true
        if (!visible || !inView) return
        if (timer) {
            clearTimeout(timer)
            timer = null
        }
        watchZoom(false)
        prebake(false)
        if (!raf) {
            const now = performance.now()
            if (idleSince) {
                clock += Math.min((now - idleSince) / 1000, 3600)
                idleSince = 0
            }
            lastNow = now
            lastTick = 0
            raf = requestAnimationFrame(frame)
        }
    }
    function sleep() {
        if (raf) cancelAnimationFrame(raf)
        raf = 0
        if (timer) clearTimeout(timer)
        timer = null
        idleSince = 0
        watchZoom(false)
        prebake(false)
    }
    function autoplayOn(L: LiveProps) {
        return L.autoplay && !punteroEncima && !enFoco && !(reduceMotion && reduceMotion.matches) && L.items.length > 1 && !down
    }
    function goIdle() {
        raf = 0
        idleSince = performance.now()
        watchZoom(true)
        prebake(true)
        const L = liveRef.current
        if (autoplayOn(L)) {
            const due = Math.max(0.02, nextDue(L) - clock - WARM_UP)
            timer = setTimeout(() => {
                timer = null
                wake()
            }, due * 1000)
        }
    }

    /** Whether the next card along each way shows at rest, its near edge inside the frame. */
    let peeksAhead = true, peeksBehind = true
    function nextCardShows(side: number, spacing: number) {
        const share = rowShare(side * (1 - (clothA * clothS) / 2 / spacing), spacing)
        return share > 0.02 && share < 0.98
    }
    /**
     * How much of the wind a card takes, `d` slots from the one it lands on;
     * `side` is the way the row is travelling. A single card of wind goes on the
     * next one in, the card showing at the edge of the frame, or on the landing
     * card when none does. More count outward from the landing card, the side the
     * row is drawing in first: 2 is the landing card and the next one in, 3 adds
     * the one just left, and so on.
     */
    function windReach(d: number, side: number, cards: number) {
        const ahead = d * side
        if (cards === 1) return ahead === ((side > 0 ? peeksAhead : peeksBehind) ? 1 : 0) ? 1 : 0
        const rank = ahead > 0 ? 2 * ahead : ahead < 0 ? 1 - 2 * ahead : 1
        return rank > cards ? 0 : Math.pow(GUST_SPREAD, Math.abs(d))
    }

    /** World distance between neighbouring cloths: a cloth's width plus Gap. */
    const spacingOf = (L: LiveProps) => clothA * clothS * (1 + clamp(L.gap, 0, 300) / 100)

    function simulate(c: Cloth, t: number, gustAmp: number, gustPhase: number, ax: number, mirror: number, L: LiveProps, ptr: { fx: number; fy: number; fz: number }) {
        const { pos, prev, nor, pw } = c
        computeNormals(pos, nor)
        const A = L.adv
        const kHome = clamp(A.cling, 1, 1000)
        // As the gust dies the cloth is calmed toward critical damping, so it lies
        // flat ~1.5 s after landing as in the clip instead of wobbling on for seconds.
        const settle = SETTLE_DAMP * (1 - Math.min(1, gustAmp / 0.08)) * (c.pwActive ? 0.3 : 1)
        // in-plane only: across the face, air drag already damps it to near critical
        const damp = 1 - Math.min(0.5, (clamp(A.damping, 0, 30) + settle) * H_STEP)
        const dampZ = 1 - Math.min(0.5, clamp(A.damping, 0, 30) * H_STEP)
        const drag = clamp(A.airDrag, 0, 60)
        const h2 = H_STEP * H_STEP
        const g = gustAmp
        const kMap = mirror > 0 ? kHomeW : kHomeFlip
        const wx0 = g * GUST_X * mirror, wy0 = g * GUST_Y, wz0 = g * GUST_Z
        const tugX = g * GUST_TUG * GUST_X * mirror, tugY = g * GUST_TUG * GUST_Y
        const ph = gustPhase
        const usePtr = c.pwActive
        for (let i = 0; i < NP; i++) {
            const j = i * 3
            const x = pos[j], y = pos[j + 1], z = pos[j + 2]
            const vx = (x - prev[j]) / H_STEP, vy = (y - prev[j + 1]) / H_STEP, vz = (z - prev[j + 2]) / H_STEP
            const nx = nor[j], ny = nor[j + 1], nz = nor[j + 2]
            const kw = kMap[i]
            let fx = kHome * kw * (home[j] - x) - ax * FRAME_INERTIA
            let fy = kHome * kw * (home[j + 1] - y)
            let fz = kHome * kw * (home[j + 2] - z)
            // air: wind relative to the cloth, pushing along its normal
            let Wx = -vx, Wy = -vy, Wz = -vz
            if (g > 1e-4) {
                const mxi = mx[i] * mirror, myi = my[i]
                const turb =
                    Math.sin(2.4 * mxi + 1.3 * myi - 5.5 * t + ph) * 0.6 +
                    Math.sin(-1.6 * mxi + 2.9 * myi - 4.1 * t + 1.7 * ph) * 0.4
                Wx += wx0
                Wy += wy0
                Wz += wz0 * (1 + GUST_TURB * turb)
                // lift: loosely held parts, the trailing (right) side hardest, so
                // the sheet sweeps up on a diagonal as in the clip
                const loose = (1 - kw) * (GUST_LEAD_MIN + (1 - GUST_LEAD_MIN) * (mxi / clothA + 0.5))
                fx += tugX * loose
                fy += tugY * loose
            }
            const dn = Wx * nx + Wy * ny + Wz * nz
            fx += drag * dn * nx
            fy += drag * dn * ny
            fz += drag * dn * nz
            if (usePtr) {
                const w = pw[i]
                if (w > 0) {
                    fx += ptr.fx * w
                    fy += ptr.fy * w
                    fz += ptr.fz * w
                }
            }
            prev[j] = x
            prev[j + 1] = y
            prev[j + 2] = z
            pos[j] = x + vx * H_STEP * damp + fx * h2
            pos[j + 1] = y + vy * H_STEP * damp + fy * h2
            pos[j + 2] = z + vz * H_STEP * dampZ + fz * h2
        }
        for (let it = 0; it < ITERATIONS; it++) {
            for (let k = 0; k < NC; k++) {
                const a = cA[k] * 3, b = cB[k] * 3
                const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2]
                const len = Math.sqrt(dx * dx + dy * dy + dz * dz)
                if (len < 1e-9) continue
                const s = ((len - cRest[k]) / len) * 0.5 * cStiff[k]
                pos[a] += dx * s; pos[a + 1] += dy * s; pos[a + 2] += dz * s
                pos[b] -= dx * s; pos[b + 1] -= dy * s; pos[b + 2] -= dz * s
            }
        }
        c.dirty = true
    }

    /** Pointer weights per particle for the cloths near the cursor (screen-space falloff in S units). */
    const ptrForce = { fx: 0, fy: 0, fz: 0 }
    function pointerWeights(L: LiveProps, spacing: number) {
        const S = Math.min(H, W / REF_ASPECT)
        const reach = (0.04 + 0.016 * clamp(L.pointer.reach, 0, 10)) * S
        const inv = 1 / (reach * reach)
        for (const c of cloths.values()) {
            slotModel(model, c.slot, spacing)
            let any = false
            const p = c.pos
            for (let i = 0; i < NP; i++) {
                const q = project(model, p[i * 3], p[i * 3 + 1], p[i * 3 + 2])
                if (q.w <= 0) {
                    c.pw[i] = 0
                    continue
                }
                const sx = ((q.x - (pu * 2 - 1)) * W) / 2
                const sy = ((q.y - (1 - pv * 2)) * H) / 2
                const d2 = (sx * sx + sy * sy) * inv
                const w = d2 < 4 ? Math.exp(-d2 * 1.6) : 0
                c.pw[i] = w
                if (w > 0.01) any = true
            }
            c.pwActive = any
            if (any) c.asleep = false
        }
    }

    function frame(now: number) {
        raf = 0
        if (disposed || lost || !visible || !inView) return
        if (!gl && !initGL()) return
        const g = gl!
        const L = liveRef.current
        const A = L.adv
        const reduced = !!(reduceMotion && reduceMotion.matches)

        // ---- pacing: whole vsyncs ----
        // cadence = median display tick; draw every Nth tick, N = floor(16.7/cadence + 0.1)
        // with hysteresis, counting elapsed time (a skipped vsync must not add a tick)
        if (lastTick) {
            const tg = now - lastTick
            if (tg > 2 && tg < 50) {
                tickGaps[tickI] = tg
                tickI = (tickI + 1) % tickGaps.length
                if (tickN < tickGaps.length) tickN++
                cadence = medianOf(tickGaps, tickN, tickSort)
                const x = FRAME_MS / cadence + 0.1
                if (x < everyN - 0.1 || x >= everyN + 1.1) everyN = Math.max(1, Math.floor(x))
            }
        }
        lastTick = now
        if (lastDraw && !needDraw && now - lastDraw < (Math.max(everyN, slowN) - 0.5) * cadence) {
            raf = requestAnimationFrame(frame)
            return
        }
        let dt = (now - lastNow) / 1000
        lastNow = now
        if (!(dt > 0)) dt = 0
        dt = Math.min(dt, 0.1)
        // At 60 Hz a frame is exactly two substeps, so vsync noise would tip it to one
        // or three at random and the motion with it: a frame that close to a whole
        // number of substeps takes exactly that many.
        const wholeSteps = Math.round(dt / H_STEP)
        if (wholeSteps > 0 && Math.abs(dt - wholeSteps * H_STEP) < 0.0012) dt = wholeSteps * H_STEP
        const gapMs = lastDraw ? now - lastDraw : 0
        lastDraw = now
        needDraw = false
        drawn++

        // Card Width / Height: the cloth's shape (aspect) and its size in the world
        const cwPx = clamp(L.cardWidth, 20, 4000), chPx = clamp(L.cardHeight, 20, 4000)
        clothA = cwPx / chPx
        clothS = chPx / PX_PER_UNIT
        if (buildHome(clamp(A.skew, -60, 60) / 100, clothA)) {
            // a new shape is a panel edit: every cloth starts again from its new rest
            for (const c of cloths.values()) resetCloth(c)
            restDirty = true
        }
        const spacing = spacingOf(L)
        updateCamera()

        // ---- layout: one rect read, only when the pointer moved, the page scrolled,
        // or every 30th frame (catches canvas zoom while animating) ----
        if (pMoved || rectStale || drawn % 30 === 0) {
            const r = root.getBoundingClientRect()
            rect.left = r.left
            rect.top = r.top
            rect.width = r.width || 1
            rect.height = r.height || 1
            rectStale = false
            const sh = clamp(rect.width / W, 1, 2)
            if (Math.abs(sh - shown) > 0.02 * shown) shown = sh // hysteresis: Framer jitters it
        }
        if (pMoved) {
            pu = (pX - rect.left) / rect.width
            pv = (pY - rect.top) / rect.height
            pLastMove = clock
        }
        const du = pu - pPrevU, dv = pv - pPrevV
        pPrevU = pu
        pPrevV = pv
        if (dt > 0) {
            const k = 1 - Math.exp(-dt / 0.06)
            pVelU += (du / dt - pVelU) * k
            pVelV += (dv / dt - pVelV) * k
        }
        pMoved = false

        // drag scrubs the track directly: the grabbed point stays under the pointer
        let rowV = 0
        if (down && down.moved && L.pointer.swipe) {
            followSampleRate()
            const share = (trailAt(now - dragDelay) - rect.left) / rect.width
            if (!down.grabbed) {
                down.grabbed = true
                down.u0 = u
                down.s0 = down.s = rowAt(share, 0, spacing)
                dragPhase = (dragPhase + 2.39996) % (Math.PI * 2)
            } else {
                down.s = rowAt(share, down.s, spacing)
            }
            tween = null
            // Drag Speed multiplies how far the row travels for the same drag
            dragFrom = u
            dragTo = down.u0 - (down.s - down.s0) * dragMult(L.pointer.dragSpeed)
            if (dt > 0) rowV = (dragTo - dragFrom) / dt
            lastAdvance = clock
        }
        // the wind a drag raises rises and falls as a gust does, with the row's speed
        if (dt > 0) {
            // square root: a gentle drag still has to show on a cloth that is slow to answer
            const want = Math.sqrt(Math.min(1, Math.abs(rowV) / DRAG_WIND_SPEED)) * DRAG_WIND_MAX
            dragWind += (want - dragWind) * (1 - Math.exp(-dt / (want > dragWind ? GUST_RISE : GUST_FALL)))
            if (want < dragWind && dragWind < 1e-3) dragWind = 0
        }
        if (Math.abs(rowV) > 0.05) dragSide = Math.sign(rowV)

        // the entrance starts once the first prints are baked, so their bake never eats its first frames
        if (entrancePending && drawn > 1 && !entranceBlocked) {
            // every print the entrance will show is baked before it moves
            if (!bakeNextNear(0)) {
                entrancePending = false
                goTo(0, 0, true)
            }
        }
        // ---- autoplay ----
        const dirSign = L.direction === "right" ? -1 : 1
        if (L.autoplay && !reduced && !down && L.items.length !== 1 && clock >= nextDue(L)) {
            step(dirSign)
        }

        // ---- physics on a fixed substep ----
        acc += dt
        let steps = 0
        const gustK = reduced ? 0 : (clamp(L.gust, 0, 10) / 5) * 1.0
        const gustCards = Math.round(clamp(L.gustCards, 1, MAX_GUST_CARDS))
        peeksAhead = nextCardShows(1, spacing)
        peeksBehind = nextCardShows(-1, spacing)
        const breeze = reduced ? 0 : clamp(L.pointer.breeze, 0, 10)
        // pointer breeze: moving over a cloth blows on it, still pointer does nothing
        const speed = Math.hypot(pVelU * aspect, pVelV)
        const hoverOn = L.pointer.hover
        const ptrOn = hoverOn && pIn && !down && breeze > 0 && clock - pLastMove < 0.25 && speed > 0.02
        if (ptrOn) {
            pointerWeights(L, spacing)
            // face-on only: an in-plane push drags the whole sheet along with it
            const s = Math.min(speed, 3) * breeze * 1.6
            ptrForce.fx = 0
            ptrForce.fy = 0
            ptrForce.fz = -s
        } else {
            for (const c of cloths.values()) c.pwActive = false
        }
        // hover lean: the card under the pointer leans toward it and lifts; others ease back
        const picked = hoverOn && pIn && !(down && down.moved) && !tween && pickCard(spacing)
        for (const h of hovers.values()) h.ta = 0
        if (picked) {
            let h = hovers.get(hoverHit.slot)
            if (!h) {
                h = { x: hoverHit.x, y: hoverHit.y, a: 0, tx: 0, ty: 0, ta: 0 }
                hovers.set(hoverHit.slot, h)
            }
            h.tx = hoverHit.x
            h.ty = hoverHit.y
            h.ta = 1
        }
        hoverK = dt > 0 ? 1 - Math.exp(-dt / HOVER_EASE) : 0
        hovers.forEach(easeHover)
        // a hair under H_STEP: a whole-step frame must not lose its last step to rounding
        const stepDue = H_STEP - 1e-9
        const nSteps = Math.min(MAX_STEPS, Math.floor((acc + 1e-9) / H_STEP))
        const dragging = !!(down && down.moved && L.pointer.swipe)
        while (acc >= stepDue && steps < MAX_STEPS) {
            acc = Math.max(0, acc - H_STEP)
            steps++
            clock += H_STEP
            // a drag moves the row once per frame; spread it over the substeps
            u = dragging ? dragFrom + (dragTo - dragFrom) * (steps / nSteps) : trackAt(clock)
            // frame acceleration along the row: x_k = (k − u)·spacing, so a = −u″·spacing
            // (in cloth heights, the sim's own unit)
            const ax = (-(u - 2 * uS1 + uS2) * spacing) / clothS / (H_STEP * H_STEP)
            uS2 = uS1
            uS1 = u
            // a hand's speed is not a track's: the drag wind answers it instead
            const axC = dragging ? 0 : clamp(ax, -400, 400)
            for (let k = gusts.length - 1; k >= 0; k--) {
                const gu = gusts[k]
                const tg = clock - gu.t0
                if (tg > GUST_LIFE) {
                    gusts.splice(k, 1)
                    continue
                }
                if (tg <= 0) {
                    gu.now = 0
                    continue
                }
                const env = ((1 - Math.exp(-tg / GUST_RISE)) * Math.exp(-tg / GUST_FALL)) / 0.62
                // fade the tail to exactly zero by the end of its life
                const tail = clamp((GUST_LIFE - tg) / 0.6, 0, 1)
                gu.now = gu.amp * env * tail
            }
            // a held drag counts from the card it is leaving, so the one coming in stays the
            // next one until it has arrived, rather than from whichever is nearer the centre
            const leaving = dragSide > 0 ? Math.floor(u) : Math.ceil(u)
            const dragSlot = !dragging ? (tween ? tween.to : Math.round(u)) : (dragSide > 0 ? peeksAhead : peeksBehind) ? leaving : Math.round(u)
            for (const c of cloths.values()) {
                // a card off screen has nothing to show for its physics
                if (c.drawnAt < drawn - 1) {
                    if (!c.asleep) resetCloth(c)
                    continue
                }
                let wind = 0, phase = 0, side = c.side
                for (let k = 0; k < gusts.length; k++) {
                    const gu = gusts[k]
                    const a = gu.now * windReach(c.slot - gu.slot, gu.side, gustCards)
                    if (a > wind) {
                        wind = a
                        phase = gu.phase
                        side = gu.side
                    }
                }
                if (dragWind > 0) {
                    const a = dragWind * windReach(c.slot - dragSlot, dragSide, gustCards)
                    if (a > wind) {
                        wind = a
                        phase = dragPhase
                        side = dragSide
                    }
                }
                wind *= gustK
                c.windy = wind > 1e-4
                // a still cloth with no wind only rides the row, rigid (the clip's slide is
                // near-rigid anyway), so it costs nothing however fast the row is moving
                if (c.asleep && !c.windy && !c.pwActive) continue
                c.asleep = false
                c.side = side
                simulate(c, clock, wind, phase, axC, side, L, ptrForce)
            }
        }
        if (acc >= stepDue) acc = 0 // drop backlog after a stall rather than spiral
        // the row at the frame's own time, not the last substep's, so it never steps unevenly
        if (tween) u = trackAt(clock + acc)
        if (dragging) u = dragTo
        if (tween && clock >= tween.t0 + tween.dur) {
            u = tween.to
            tween = null
        }

        // ---- sleep checks and slot bookkeeping ----
        const lo = Math.floor(u) - SLOTS_LEFT, hi = Math.ceil(u) + SLOTS_RIGHT
        // the wind can reach ⌊Gust Cards ÷ 2⌋ cards to either side of the one it lands on,
        // and that card can still be a whole slot away when the wind sets out; waiting
        // cards are asleep, so holding them costs nothing
        const simRange = Math.max(SIM_RANGE + 1, Math.floor(gustCards / 2) + 1.6)
        for (let k = Math.floor(u - simRange); k <= Math.ceil(u + simRange); k++) if (Math.abs(k - u) <= simRange) acquire(k)
        toRelease.length = 0
        for (const c of cloths.values()) {
            if (!c.asleep && !c.windy && !c.pwActive) {
                let md = 0, ms = 0
                const p = c.pos, q = c.prev
                for (let j = 0; j < NP * 3; j++) {
                    const d = Math.abs(p[j] - home[j])
                    if (d > md) md = d
                    const s = Math.abs(p[j] - q[j])
                    if (s > ms) ms = s
                }
                if (md < SLEEP_DISP && ms < SLEEP_STEP) resetCloth(c)
            }
            const far = Math.abs(c.slot - u) > simRange + 1
            if ((c.asleep && Math.abs(c.slot - u) > simRange) || far) toRelease.push(c)
        }
        for (let i = 0; i < toRelease.length; i++) release(toRelease[i])

        // ---- resolution ladder ----
        // Moving frames run at the ladder's level; the frame left on screen is always
        // full resolution. The level holds between slides, so a slide never starts by
        // stepping down mid-motion; the switch back happens on the slide's first frame.
        let anyAwake = false
        for (const c of cloths.values()) if (!c.asleep) anyAwake = true
        // anything still moving on screen counts: bakes wait for a fully still frame
        const inMotion = !!tween || gusts.length > 0 || dragging || dragWind > 0 || hovers.size > 0 || anyAwake
        const target = Math.max(FRAME_MS, everyN * cadence)
        readQueries()
        if (inMotion && gapMs > 0) {
            gapHist[gapI] = gapMs
            gapI = (gapI + 1) % gapHist.length
            if (gapN < gapHist.length) gapN++
            if (timerExt) {
                // measured GPU time: step down when it fills the frame, up when there is room
                if (gpuEma > 0.8 * target) {
                    underFrames = 0
                    if (++overFrames > 20 && level < RES_LEVELS.length - 1) stepLevel(level + 1, now)
                } else {
                    overFrames = 0
                    const up = level > 0 ? RES_LEVELS[level - 1] / RES_LEVELS[level] : 1
                    if (level > 0 && gpuEma * up * up < 0.55 * target && now > upBanUntil) {
                        if (++underFrames > 150) stepLevel(level - 1, now)
                    } else underFrames = 0
                }
            }
            if (gapN === gapHist.length) {
                // Drawn frames late against the paced period (the timer misses compositing a
                // big canvas, and some browsers have no timer): probe a step down, keep it
                // only if frames actually speed up.
                const med = medianOf(gapHist, gapN, gapSort)
                const late = med > 1.35 * Math.min(target, 33.4)
                if (probe) {
                    if (now - probe.t > 1500) {
                        if (med > probe.before * 0.87) {
                            level = probe.from
                            probeBanUntil = now + 30000
                        }
                        probe = null
                    }
                } else if (late && level < RES_LEVELS.length - 1 && now > probeBanUntil) {
                    probe = { from: level, t: now, before: med }
                    level++
                    gapN = 0
                } else if (late) {
                    // nothing left to step and still late: settle on an even, slower cadence
                    // (every Nth vsync) rather than frames landing at uneven intervals
                    const n = Math.max(everyN, Math.round(med / cadence))
                    if (n > slowN) slowSince = now
                    slowN = n
                }
                // a slow cadence is a probe too: every 1.5 s try one step faster (a long
                // slide must not stay slow because of one rough patch)
                if (slowN > everyN && now - slowSince > 1500) {
                    slowN = slowN - 1 > everyN ? slowN - 1 : 0
                    slowSince = now
                    gapN = 0
                }
            }
        } else if (!inMotion) {
            overFrames = underFrames = 0
            slowN = 0
        }
        // still frames at full resolution; moving frames at the ladder's level
        resScale = inMotion ? RES_LEVELS[level] : 1

        // ---- draw ----
        sizeBuffer()
        let query: WebGLQuery | null = null
        if (timerExt && inMotion && queries.length < 4) {
            query = g.createQuery()
            if (query) g.beginQuery(timerExt.TIME_ELAPSED_EXT, query)
        }
        g.bindFramebuffer(g.FRAMEBUFFER, msFbo)
        g.viewport(0, 0, drawW, drawH)
        g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT)
        g.useProgram(prog)
        g.uniformMatrix4fv(uni.uProj, false, proj)
        g.uniform4f(uni.uPlace, placeCos, placeSin, offX, offY)
        g.uniform2f(uni.uPivot, pivot.x, pivot.y)
        g.uniform1f(uni.uAspect, aspect)
        g.uniform2f(uni.uHalf, clothA / 2, 0.5)
        g.uniform1f(uni.uRad, (clamp(L.radius, 0, 50) / 100) * clothA)
        g.uniform3f(uni.uLight, LIGHT[0], LIGHT[1], LIGHT[2])
        // rest shading: front faces read at their true colour when flat
        const ndlRest = Math.max(0, rest[8] * LIGHT[0] + rest[9] * LIGHT[1] + rest[10] * LIGHT[2])
        g.uniform1f(uni.uRestShade, 0.5 + 0.55 * ndlRest)
        g.uniform1f(uni.uShade, clamp(A.foldShade, 0, 1))
        if (backKey !== A.backColor) {
            parseColor(A.backColor, backCol)
            backKey = A.backColor
        }
        g.uniform3f(uni.uBack, backCol[0], backCol[1], backCol[2])
        if (restDirty) {
            g.bindBuffer(g.ARRAY_BUFFER, restVbo)
            g.bufferSubData(g.ARRAY_BUFFER, 0, restInter)
            restDirty = false
        }

        const items = L.items
        const n = items.length
        // draw far to near (left slots recede)
        let nOrder = 0
        const hx = clothA / 2 + 0.25
        for (let k = lo; k <= hi; k++) {
            slotModel(model, k, spacing)
            if (model[14] > -0.06) continue
            let minX = 9, maxX = -9, minY = 9, maxY = -9, behind = false
            for (let cI = 0; cI < 4; cI++) {
                const q = project(model, (cI & 1 ? hx : -hx), cI & 2 ? 0.75 : -0.75, 0)
                if (q.w <= 0.02) behind = true
                minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x)
                minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y)
            }
            if (behind || maxX < -1 || minX > 1 || maxY < -1 || minY > 1) continue
            if (nOrder >= orderK.length) break
            // insertion by depth, far first
            const z = model[14]
            let j = nOrder - 1
            while (j >= 0 && orderZ[j] > z) {
                orderZ[j + 1] = orderZ[j]
                orderK[j + 1] = orderK[j]
                j--
            }
            orderZ[j + 1] = z
            orderK[j + 1] = k
            nOrder++
        }
        // one print size for all cards: enough texels for the biggest card on screen (+10%)
        const longCap = Math.min(TEX_BUCKETS[TEX_BUCKETS.length - 1], maxTex)
        // sized from the full-quality buffer: a ladder step must never re-bake prints
        const fs = fullScale()
        const fullW = W * fs, fullH = H * fs
        let needMax = 0
        for (let o = 0; o < nOrder; o++) {
            const near = Math.abs(orderK[o] - u) <= NEAR_SLOTS + 0.5
            slotBase(model, orderK[o], spacing)
            const ty0 = project(model, 0, 0.5, 0).y
            const ty1 = project(model, 0, -0.5, 0).y
            const lx0 = project(model, -clothA / 2, 0, 0).x
            const rx0 = project(model, clothA / 2, 0, 0).x
            const hDev = (Math.abs(ty0 - ty1) / 2) * fullH, wDev = (Math.abs(rx0 - lx0) / 2) * fullW
            const need = 1.1 * (clothA <= 1 ? Math.max(hDev, wDev / clothA) : Math.max(wDev, hDev * clothA))
            orderNeed[o] = need
            if (near && need > needMax) needMax = need
        }
        let wantLong = longCap
        for (let b = 0; b < TEX_BUCKETS.length; b++) if (TEX_BUCKETS[b] >= needMax) { wantLong = Math.min(TEX_BUCKETS[b], longCap); break }
        // a resize, zoom or card edit may shrink it; otherwise it only grows (no thrash as cards billow)
        const tk = Math.round(fullW) + "x" + Math.round(fullH) + ":" + clothA.toFixed(3) + ":" + clothS.toFixed(4)
        if (tk !== texKey && !inMotion) {
            texKey = tk
            texLong = wantLong
        } else if (wantLong > texLong) texLong = wantLong
        let artsPending = false
        bakesThisFrame = 0
        bakeAllowed = !inMotion
        for (let o = 0; o < nOrder; o++) {
            const k = orderK[o]
            const ii = ((k % n) + n) % n
            // near cards at the shared size; far ones at their own (bigger bakes are reused)
            let long = texLong
            if (Math.abs(k - u) > NEAR_SLOTS + 0.5) {
                long = longCap
                for (let b = 0; b < TEX_BUCKETS.length; b++) if (TEX_BUCKETS[b] >= orderNeed[o]) { long = Math.min(TEX_BUCKETS[b], longCap); break }
            }
            const art = artFor(items[ii], long)
            // a stand-in during motion is fine; the sharper bake comes in the pause after
            if (!artFinal && !inMotion) artsPending = true
            if (!art.tex && art.ready) uploadArt(art)
            if (!art.ready) artsPending = true
            g.activeTexture(g.TEXTURE0)
            g.bindTexture(g.TEXTURE_2D, art.tex || fallbackTex)
            slotModel(model, k, spacing)
            g.uniformMatrix4fv(uni.uModel, false, model)
            const c = cloths.get(k)
            if (c) c.drawnAt = drawn
            if (c && !c.asleep) {
                if (!c.vbo) {
                    c.vbo = g.createBuffer()
                    g.bindBuffer(g.ARRAY_BUFFER, c.vbo)
                    g.bufferData(g.ARRAY_BUFFER, c.inter.byteLength, g.DYNAMIC_DRAW)
                    c.vao = makeVao(c.vbo!)
                    c.dirty = true
                }
                if (c.dirty) {
                    refine(c.pos, c.fine)
                    computeNormals(c.fine, c.fineNor, RX, RY)
                    const it = c.inter, p = c.fine, nn = c.fineNor
                    for (let i = 0; i < RP; i++) {
                        it[i * 6] = p[i * 3]; it[i * 6 + 1] = p[i * 3 + 1]; it[i * 6 + 2] = p[i * 3 + 2]
                        it[i * 6 + 3] = nn[i * 3]; it[i * 6 + 4] = nn[i * 3 + 1]; it[i * 6 + 5] = nn[i * 3 + 2]
                    }
                    g.bindBuffer(g.ARRAY_BUFFER, c.vbo)
                    g.bufferSubData(g.ARRAY_BUFFER, 0, it)
                    c.dirty = false
                }
                g.bindVertexArray(c.vao)
            } else {
                g.bindVertexArray(restVao)
            }
            g.drawElements(g.TRIANGLES, idx.length, g.UNSIGNED_SHORT, 0)
        }
        g.bindVertexArray(null)
        present()
        if (query && timerExt) {
            g.endQuery(timerExt.TIME_ELAPSED_EXT)
            queries.push({ q: query, level })
        }

        if (!canvasListo && nOrder > 0 && !artsPending) {
            canvasListo = true
            mostrarCanvas(true)
        }
        entranceBlocked = artsPending
        // still frame with the next slide not due yet: bake one upcoming print now
        if (!inMotion && !entrancePending && (!autoplayOn(L) || nextDue(L) - clock > 0.5)) {
            if (bakeNextNear(Math.round(u))) artsPending = true
        }
        // ---- keep going only while something moves ----
        let moving = !!tween || gusts.length > 0 || dragWind > 0 || !!(down && down.moved) || artsPending || entrancePending
        if (!moving) for (const c of cloths.values()) if (!c.asleep) moving = true
        if (!moving && pIn && clock - pLastMove < 0.25) moving = true
        if (!moving) for (const h of hovers.values()) if (Math.abs(h.ta - h.a) > 1e-4) moving = true
        // a slide due within 0.15 s: keep drawing (still frames) so the GPU has clocked up
        // and the pacing has its cadence by the slide's first frame
        if (!moving && autoplayOn(L) && nextDue(L) - clock < WARM_UP) moving = true
        // the frame that stays on screen is always drawn at full resolution
        if (!moving && resScale < 1) needDraw = true
        if (moving || needDraw) raf = requestAnimationFrame(frame)
        else goIdle()
    }

    // Entrance: the first cloth slides in and takes its gust, as every later one does.
    {
        const L = liveRef.current
        const reduced = !!(reduceMotion && reduceMotion.matches)
        if (!reduced) {
            u = L.direction === "right" ? 1 : -1
            uS1 = uS2 = u
            entrancePending = true
        }
    }
    if (initGL()) wake()

    return () => {
        disposed = true
        sleep()
        watchZoom(false)
        prebake(false)
        ro.disconnect()
        io && io.disconnect()
        document.removeEventListener("visibilitychange", onVis)
        root.removeEventListener("pointerenter", onEnter)
        root.removeEventListener("pointerleave", onExit)
        root.removeEventListener("focus", onFocus)
        root.removeEventListener("blur", onBlur)
        root.removeEventListener("keydown", onKey)
        root.removeEventListener("pointermove", onMove)
        root.removeEventListener("pointerdown", onDown)
        root.removeEventListener("pointerup", onUp)
        root.removeEventListener("pointerleave", onLeave)
        root.removeEventListener("pointercancel", onCancel)
        window.removeEventListener("scroll", onScroll, { capture: true } as EventListenerOptions)
        canvas.removeEventListener("webglcontextlost", onLost)
        canvas.removeEventListener("webglcontextrestored", onRestored)
        const g = gl
        if (g && !g.isContextLost()) {
            for (const a of arts.values()) a.tex && g.deleteTexture(a.tex)
            for (const c of [...cloths.values(), ...pool]) {
                c.vbo && g.deleteBuffer(c.vbo)
                c.vao && g.deleteVertexArray(c.vao)
            }
            restVbo && g.deleteBuffer(restVbo)
            restVao && g.deleteVertexArray(restVao)
            uvBuf && g.deleteBuffer(uvBuf)
            idxBuf && g.deleteBuffer(idxBuf)
            fallbackTex && g.deleteTexture(fallbackTex)
            prog && g.deleteProgram(prog)
            warmProg && g.deleteProgram(warmProg)
            warmFbo && g.deleteFramebuffer(warmFbo)
            warmRb && g.deleteRenderbuffer(warmRb)
            msFbo && g.deleteFramebuffer(msFbo)
            msColor && g.deleteRenderbuffer(msColor)
            msDepth && g.deleteRenderbuffer(msDepth)
            rsFbo && g.deleteFramebuffer(rsFbo)
            rsColor && g.deleteRenderbuffer(rsColor)
            for (const { q } of queries) g.deleteQuery(q)
        }
    }
}
