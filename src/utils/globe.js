import {
  Mesh, OrthographicCamera, Scene, ShaderMaterial, SphereGeometry,
  TextureLoader, WebGLRenderer, Vector3, Group, Line, LineBasicMaterial, BufferGeometry,
  Points, Float32BufferAttribute, LinearMipmapLinearFilter, RepeatWrapping
} from 'three'
import night from '../earth.webp'
import relief from '../relief.webp'
import darkAtlas from '../atlas-dark.webp'
import dots from '../land-points.json'

function createLattice() {
  const vertices = []
  // Coordinates are packed in tenths of a degree, aligned with the sphere's UV seam.
  for (let i = 0; i < dots.length; i += 2) {
    const lat = dots[i] * Math.PI / 1800
    const lon = dots[i + 1] * Math.PI / 1800
    vertices.push(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon))
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  const material = new ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { diameter: { value: 1 }, light: { value: false }, nightGlow: { value: false } },
    vertexShader: `
      uniform float diameter;
      varying float depth;
      void main() {
        depth = normalize(normalMatrix * position).z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = 1.5 + diameter * (.72 + .28 * smoothstep(0., .65, depth));
      }`,
    fragmentShader: `
      uniform bool light;
      uniform bool nightGlow;
      varying float depth;
      void main() {
        float dist = length(gl_PointCoord - .5);
        float coverage = 1. - smoothstep(.14, .46, dist);
        float opacity = smoothstep(0., .65, depth) * coverage;
        vec3 color = nightGlow ? vec3(.45,.90,1.) : (light ? vec3(.06,.12,.2) : vec3(.90,.95,1.));
        gl_FragColor = vec4(color, opacity * (nightGlow ? .72 : .94));
      }`
  })
  return new Points(geometry, material)
}

export function globe(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'default' })
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  camera.position.z = 5
  let disposed = false
  const textures = new Map()
  const timers = new Set()
  const loader = new TextureLoader()
  let lastDrawArgs = null

  function loadWithRetry(key, url, attempt = 0) {
    if (disposed) return
    const fetchUrl = attempt === 0 ? url : `${url}${url.includes('?') ? '&' : '?'}r=${attempt}`
    const entry = textures.get(key)
    if (!entry) return
    loader.load(fetchUrl, loaded => {
      if (disposed) {
        loaded.dispose()
        return
      }
      loaded.wrapS = RepeatWrapping
      loaded.minFilter = LinearMipmapLinearFilter
      loaded.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
      entry.texture?.dispose()
      entry.texture = loaded
      entry.ready = true
      entry.failed = false
      if (lastDrawArgs) draw(...lastDrawArgs)
    }, undefined, () => {
      if (disposed) return
      if (attempt < 3) {
        const delay = [1200, 2800, 5500][attempt]
        const timer = setTimeout(() => {
          timers.delete(timer)
          loadWithRetry(key, url, attempt + 1)
        }, delay)
        timers.add(timer)
      } else if (key === night && url !== darkAtlas) {
        // Fallback to bundled dark atlas for 3D night globe instead of collapsing to 2D flat map
        loadWithRetry(key, darkAtlas, 0)
      } else {
        entry.failed = true
        if (lastDrawArgs) draw(...lastDrawArgs)
      }
    })
  }

  function getTexture(url) {
    if (!url) return { texture: null, ready: false, failed: false }
    if (!textures.has(url)) {
      textures.set(url, { texture: null, ready: false, failed: false })
      loadWithRetry(url, url, 0)
    }
    return textures.get(url)
  }

  const material = new ShaderMaterial({
    uniforms: {
      surface: { value: null },
      terrain: { value: null },
      hasSurface: { value: false },
      hasTerrain: { value: false },
      styleId: { value: 0 },
      light: { value: false }
    },
    vertexShader: `
      varying vec2 coords;
      varying vec3 norm;
      void main() {
        coords = uv;
        norm = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 coords;
      varying vec3 norm;
      uniform sampler2D surface;
      uniform sampler2D terrain;
      uniform bool hasSurface;
      uniform bool hasTerrain;
      uniform int styleId;
      uniform bool light;
      void main() {
        vec3 n = normalize(norm);
        float edge = 1.0 - clamp(n.z, 0., 1.);
        float sunlight = max(0.0, dot(n, normalize(vec3(-0.65,0.8,0.3))));
        vec3 color;
        if (styleId == 0) {
          vec3 baseSea = mix(vec3(.022,.068,.155), vec3(.055,.165,.32), .48 * sunlight + .52 * n.z);
          vec3 sea = hasSurface ? texture2D(surface, coords).rgb * vec3(1.0, 1.18, 1.25) : baseSea;
          vec3 atmosphere = mix(vec3(.10,.43,.94), vec3(.30,1.,.91), sunlight);
          color = sea + atmosphere * (.025 + .15*sunlight + .5*pow(edge,2.8));
          color += vec3(.63,.97,1.) * pow(edge,9.);
        } else if (styleId == 1) {
          vec3 pearl = mix(vec3(.82,.87,.92), vec3(1.), .55 * sunlight + .68 * n.z);
          vec3 slate = mix(vec3(.018,.03,.055), vec3(.115,.154,.21), .52 * sunlight + .45 * n.z);
          color = (light ? pearl : slate) + vec3(.23,.29,.37) * pow(edge, 7.);
        } else if (styleId == 2) {
          vec3 fallbackMap = light ? mix(vec3(.78,.86,.93), vec3(.93,.97,1.), n.z) : mix(vec3(.04,.09,.17), vec3(.10,.20,.32), n.z);
          vec3 mapColor = hasSurface ? texture2D(surface, coords).rgb : fallbackMap;
          vec3 reliefVal = hasTerrain ? texture2D(terrain, coords).rgb : vec3(.32);
          float glint = pow(max(dot(n, normalize(vec3(-.45,.62,.65))), 0.), 14.);
          color = mapColor * (.80 + .16 * sunlight + .12 * n.z);
          color += (reliefVal - .32) * (light ? .075 : .105);
          color += vec3(.60,.84,1.) * (.12 * glint + .38 * pow(edge, 3.5));
        } else {
          // Keep the same filtered sample and light field during drag, spin and rest.
          vec3 terrainColor = hasTerrain ? texture2D(terrain, coords, .25).rgb : mix(vec3(.05,.12,.24), vec3(.16,.34,.52), n.z);
          float diffuse = dot(n, normalize(vec3(-.58,.44,.68)));
          float shade = .54 + .56 * smoothstep(-.16,.67,diffuse);
          color = terrainColor * shade + vec3(.01,.025,.06);
          color += vec3(.3,.6,1.) * (.24 * pow(edge, 1.8) + .54 * pow(edge, 6.));
        }
        gl_FragColor = vec4(color,1.0);
      }`
  })
  const earth = new Mesh(new SphereGeometry(1, 96, 64), material)
  scene.add(earth)
  let lattice
  const rings = new Group()
  for (const [radius, tilt, opacity] of [[1.35, .25, .36], [1.6, .31, .16]]) {
    const points = Array.from({length: 241}, (_, i) => {
      const theta = Math.PI * i / 120
      return new Vector3(Math.cos(theta)*radius, 0, Math.sin(theta)*radius)
    })
    const line = new Line(new BufferGeometry().setFromPoints(points), new LineBasicMaterial({
      color: 0x83e4fc, transparent: true, opacity
    }))
    line.rotation.set(.24, 0, tilt, 'ZXY')
    rings.add(line)
  }
  scene.add(rings)

  // Eagerly warm up the default night texture
  getTexture(night)

  function draw(lat, lon, scale, mode, light, atlas) {
    lastDrawArgs = [lat, lon, scale, mode, light, atlas]
    const uniforms = material.uniforms
    uniforms.styleId.value = { globe: 0, raster: 1, liquid: 2, atmosphere: 3 }[mode]
    uniforms.light.value = light
    const surfaceEntry = getTexture(mode === 'globe' ? night : mode === 'liquid' ? atlas : null)
    const terrainEntry = getTexture(mode === 'liquid' || mode === 'atmosphere' ? relief : null)
    uniforms.surface.value = surfaceEntry.ready ? surfaceEntry.texture : null
    uniforms.hasSurface.value = surfaceEntry.ready
    uniforms.terrain.value = terrainEntry.ready ? terrainEntry.texture : null
    uniforms.hasTerrain.value = terrainEntry.ready
    rings.visible = mode === 'globe'

    // Show subtle glowing land lattice while night texture is loading or if it failed
    const needNightFallbackLattice = mode === 'globe' && !surfaceEntry.ready
    const showLattice = mode === 'raster' || needNightFallbackLattice
    if (showLattice && !lattice) {
      lattice = createLattice()
      earth.add(lattice)
    }
    if (lattice) {
      lattice.visible = showLattice
      lattice.material.uniforms.light.value = light
      lattice.material.uniforms.nightGlow.value = needNightFallbackLattice
      const ratio = renderer.getPixelRatio()
      lattice.material.uniforms.diameter.value = Math.min(4 * ratio, Math.max(1.7 * ratio, canvas.height * scale * .006))
    }
    earth.scale.setScalar(scale)
    rings.scale.setScalar(scale)
    earth.rotation.set(lat, -lon - Math.PI/2, 0, 'XYZ')
    renderer.render(scene, camera)
  }

  return {
    resize(width, height) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
      renderer.setSize(width, height, false)
      camera.left = -width/height
      camera.right = width/height
      camera.updateProjectionMatrix()
    },
    draw,
    dispose() {
      disposed = true
      for (const timer of timers) clearTimeout(timer)
      timers.clear()
      scene.traverse(item => {
        item.geometry?.dispose()
        item.material?.dispose()
      })
      for (const entry of textures.values()) entry.texture?.dispose()
      textures.clear()
      renderer.dispose()
    }
  }
}
