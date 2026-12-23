window.addEventListener('error', e => { document.title = 'ERR: ' + (e.message||'') + ' @' + (e.filename||''); });
window.addEventListener('unhandledrejection', e => { document.title = 'REJ: ' + ((e.reason && (e.reason.message||e.reason)) || ''); });
import * as THREE from 'three';
import { OrbitControls } from 'orbit-controls';

const API = {
    ready: null, scene: null, camera: null, renderer: null,
    rooms: () => [], getRoom: () => null, highlightRoom: () => false, setView: () => {}
};
window.FP3D = API;


function makeLabel(text) {
    const pad = 16, font = 44;
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    ctx.font = `600 ${font}px system-ui, sans-serif`;
    const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
    c.width = w; c.height = font + pad * 2;
    const g = c.getContext('2d');
    g.font = `600 ${font}px system-ui, sans-serif`;
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.strokeStyle = 'rgba(60,60,60,0.5)';
    g.lineWidth = 2;
    const r = 10;
    g.beginPath();
    g.moveTo(r, 0); g.lineTo(c.width - r, 0); g.quadraticCurveTo(c.width, 0, c.width, r);
    g.lineTo(c.width, c.height - r); g.quadraticCurveTo(c.width, c.height, c.width - r, c.height);
    g.lineTo(r, c.height); g.quadraticCurveTo(0, c.height, 0, c.height - r);
    g.lineTo(0, r); g.quadraticCurveTo(0, 0, r, 0);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#2b2b2b';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, c.height / 2);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    const scale = 0.012;  // metres per pixel: a 44 px label is about half a metre tall
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(c.width * scale, c.height * scale), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 2;
    mesh.name = 'label:' + text;
    return mesh;
}

async function init() {
    const res = await fetch('plan.json');
    const data = await res.json();
    const { walls, rooms, openings, wall_height_m } = data;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf0f0f0);
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xbbbbbb, 1.15));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.45);
    dirLight.position.set(10, 20, 10);
    scene.add(dirLight);
    scene.add(new THREE.GridHelper(100, 100, 0xcccccc, 0xeeeeee));

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: 0.85, metalness: 0.0 });
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x5a5a5a, transparent: true, opacity: 0.55 });
    const winMat = new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: 0.5 });
    
    // Wall Shell
    const wallGroup = new THREE.Group();
    wallGroup.name = 'walls';
    const parts = (walls.parts && walls.parts.length) ? walls.parts : [walls.polygon];
    // One part of the plan data sits on its own, about 15 m from the flat: a stray
    // block that renders as a wall floating in space. Drop any part whose centre is
    // far from the median centre of the parts, and keep the rest untouched.
    const centres = parts.map(poly => {
        const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
        return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    });
    const med = (vals) => vals.slice().sort((a, b) => a - b)[Math.floor(vals.length / 2)];
    const mx = med(centres.map(c => c[0])), my = med(centres.map(c => c[1]));
    const STRAY_M = 4;

    parts.forEach((poly, idx) => {
        if (!poly || poly.length < 3) return;
        const c = centres[idx];
        if (Math.hypot(c[0] - mx, c[1] - my) > STRAY_M) {
            console.warn('plan3d: dropped a wall part ' + Math.round(Math.hypot(c[0] - mx, c[1] - my)) + ' m from the rest of the plan');
            return;
        }
        const sh = new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], p[1])));
        if (idx === 0 && walls.holes) {
            walls.holes.forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1])))));
        }
        const geo = new THREE.ExtrudeGeometry(sh, { depth: wall_height_m, bevelEnabled: false });
        const m = new THREE.Mesh(geo, wallMat);
        m.rotation.x = -Math.PI / 2;
        m.name = 'wall-part-' + idx;
        wallGroup.add(m);
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat);
        edges.rotation.x = -Math.PI / 2;
        wallGroup.add(edges);
    });
    scene.add(wallGroup);
    const wallMesh = wallGroup;

    // Floors
    const roomMeshes = {};
    const roomList = document.getElementById('room-list');
    rooms.forEach((r, i) => {
        const shape = new THREE.Shape(r.polygon.map(p => new THREE.Vector2(p[0], p[1])));
        const color = new THREE.Color().setHSL(i / rooms.length, 0.6, 0.6);
        const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }));
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = 0.005;
        mesh.name = "room:" + r.name;
        mesh.userData = { roomId: r.id, roomName: r.name, area_m2: r.area_m2 };
        scene.add(mesh);
        roomMeshes[r.name] = mesh;

        // Label drawn flat on the floor, at the middle of the room polygon. The
        // centroid in plan.json is not usable (some are hundreds of metres off),
        // so the middle is taken from the polygon itself.
        const cx = r.polygon.reduce((a, p) => a + p[0], 0) / r.polygon.length;
        const cy = r.polygon.reduce((a, p) => a + p[1], 0) / r.polygon.length;
        const label = makeLabel(r.name);
        label.position.set(cx, 0.06, -cy);
        scene.add(label);

        const li = document.createElement('li');
        li.innerHTML = `<span class="swatch" style="background:#${color.getHexString()}"></span>${r.name}`;
        roomList.appendChild(li);
    });

    // Openings
    openings.forEach(op => {
        const group = new THREE.Group();
        const addBox = (y, h, mat) => {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(op.width_m, h, 0.2), mat);
            mesh.position.y = y + h/2;
            group.add(mesh);
        };
        addBox(2.1, wall_height_m - 2.1, wallMat);
        if (op.type === 'window') {
            addBox(0, 0.9, wallMat);
            addBox(0.9, 1.2, winMat);
        }
        group.position.set(op.center[0], 0, -op.center[1]);
        group.rotation.y = THREE.MathUtils.degToRad(op.angle_deg);
        scene.add(group);
    });

    const box = new THREE.Box3().setFromObject(wallMesh);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    
    API.setView = (kind) => {
        const d = Math.max(size.x, size.z) * 0.85;
        const dt = Math.max(size.x, size.z) * 1.45;
        if (kind === 'top') camera.position.set(center.x, dt, center.z + 0.001);
        else if (kind === 'front') camera.position.set(center.x, center.y, center.z + d);
        else camera.position.set(center.x + d, d, center.z + d);
        controls.target.copy(center);
        controls.update();
    };

    API.scene = scene; API.camera = camera; API.renderer = renderer;
    API.rooms = () => rooms.map(r => ({ id: r.id, name: r.name, area_m2: r.area_m2 }));
    API.getRoom = (name) => roomMeshes[name] || null;
    API.highlightRoom = (name, on) => {
        const m = roomMeshes[name];
        if (!m) return false;
        m.material.emissive.set(on ? 0x666666 : 0);
        return true;
    };

    const params = new URLSearchParams(location.search);
    API.setView(params.get('view') || 'iso');
    const sel = params.get('sel');
    if (sel) API.highlightRoom(sel, true);

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    renderer.setAnimationLoop(() => renderer.render(scene, camera));
    window.FP3D_READY = true;
    return API;
}

API.ready = init();
