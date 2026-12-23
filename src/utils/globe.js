import {
  Mesh, OrthographicCamera, Scene, ShaderMaterial, SphereGeometry,
  TextureLoader, WebGLRenderer, Vector3, Group, Line, LineBasicMaterial, BufferGeometry,
  Points, Float32BufferAttribute, LinearMipmapLinearFilter, RepeatWrapping
} from 'three'
import night from '../earth.webp'
import relief from '../relief.webp'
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
    uniforms: { diameter: { value: 1 }, light: { value: false } },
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
      varying float depth;
      void main() {
        float dist = length(gl_PointCoord - .5);
        float coverage = 1. - smoothstep(.14, .46, dist);
        float opacity = smoothstep(0., .65, depth) * coverage;
        vec3 color = light ? vec3(.06,.12,.2) : vec3(.90,.95,1.);
        gl_FragColor = vec4(color, opacity * .94);
      }`
  })
  return new Points(geometry, material)
}

export function globe(canvas, onError) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'default' })
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  camera.position.z = 5
  let disposed = false
  const textures = new Map()
  const loader = new TextureLoader()
  let requested = []
  function getTexture(url) {
    if (textures.has(url)) return textures.get(url)
    const texture = loader.load(url, () => {
      if (!disposed && requested.includes(url)) render()
    }, undefined, () => {
      textures.delete(url)
      texture.dispose()
      if (!disposed && requested.includes(url)) onError()
    })
    texture.wrapS = RepeatWrapping
    texture.minFilter = LinearMipmapLinearFilter
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    textures.set(url, texture)
    return texture
  }
  function render() {
    if (requested.every(url => textures.get(url)?.image)) renderer.render(scene, camera)
  }
  const material = new ShaderMaterial({
    uniforms: {
      surface: { value: null }, terrain: { value: null },
      styleId: { value: 0 }, light: { value: false }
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
      uniform int styleId;
      uniform bool light;
      void main() {
        vec3 n = normalize(norm);
        float edge = 1.0 - clamp(n.z, 0., 1.);
        float sunlight = max(0.0, dot(n, normalize(vec3(-0.65,0.8,0.3))));
        vec3 color;
        if (styleId == 0) {
          vec3 sea = texture2D(surface, coords).rgb * vec3(1.0, 1.18, 1.25);
          vec3 atmosphere = mix(vec3(.10,.43,.94), vec3(.30,1.,.91), sunlight);
          color = sea + atmosphere * (.025 + .15*sunlight + .5*pow(edge,2.8));
          color += vec3(.63,.97,1.) * pow(edge,9.);
        } else if (styleId == 1) {
          vec3 pearl = mix(vec3(.82,.87,.92), vec3(1.), .55 * sunlight + .68 * n.z);
          vec3 slate = mix(vec3(.018,.03,.055), vec3(.115,.154,.21), .52 * sunlight + .45 * n.z);
          color = (light ? pearl : slate) + vec3(.23,.29,.37) * pow(edge, 7.);
        } else if (styleId == 2) {
          vec3 mapColor = texture2D(surface, coords).rgb;
          vec3 relief = texture2D(terrain, coords).rgb;
          float glint = pow(max(dot(n, normalize(vec3(-.45,.62,.65))), 0.), 14.);
          color = mapColor * (.80 + .16 * sunlight + .12 * n.z);
          color += (relief - .32) * (light ? .075 : .105);
          color += vec3(.60,.84,1.) * (.12 * glint + .38 * pow(edge, 3.5));
        } else {
          // Keep the same filtered sample and light field during drag, spin and rest.
          vec3 terrainColor = texture2D(terrain, coords, .25).rgb;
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
  return {
    resize(width, height) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
      renderer.setSize(width, height, false)
      camera.left = -width/height
      camera.right = width/height
      camera.updateProjectionMatrix()
    },
    draw(lat, lon, scale, mode, light, atlas) {
      const uniforms = material.uniforms
      uniforms.styleId.value = { globe: 0, raster: 1, liquid: 2, atmosphere: 3 }[mode]
      uniforms.light.value = light
      const surface = mode === 'globe' ? night : mode === 'liquid' ? atlas : null
      const terrain = mode === 'liquid' || mode === 'atmosphere' ? relief : null
      requested = [surface, terrain].filter(Boolean)
      uniforms.surface.value = surface ? getTexture(surface) : null
      uniforms.terrain.value = terrain ? getTexture(terrain) : null
      rings.visible = mode === 'globe'
      if (mode === 'raster' && !lattice) {
        lattice = createLattice()
        earth.add(lattice)
      }
      if (lattice) {
        lattice.visible = mode === 'raster'
        lattice.material.uniforms.light.value = light
        const ratio = renderer.getPixelRatio()
        lattice.material.uniforms.diameter.value = Math.min(4 * ratio, Math.max(1.7 * ratio, canvas.height * scale * .006))
      }
      earth.scale.setScalar(scale)
      rings.scale.setScalar(scale)
      earth.rotation.set(lat, -lon - Math.PI/2, 0, 'XYZ')
      render()
    },
    dispose() {
      disposed = true
      scene.traverse(item => {
        item.geometry?.dispose()
        item.material?.dispose()
      })
      for (const texture of textures.values()) texture.dispose()
      renderer.dispose()
    }
  }
}
