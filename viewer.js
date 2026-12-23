window.addEventListener('error', e => { document.title = 'ERR: ' + (e.message||'') + ' @' + (e.filename||''); });
window.addEventListener('unhandledrejection', e => { document.title = 'REJ: ' + ((e.reason && (e.reason.message||e.reason)) || ''); });
import * as THREE from 'three';
import { OrbitControls } from 'orbit-controls';

const API = {
    ready: null, scene: null, camera: null, renderer: null,
    rooms: () => [], getRoom: () => null, highlightRoom: () => false, setView: () => {}
};
window.FP3D = API;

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
    scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(10, 20, 10);
    scene.add(dirLight);
    scene.add(new THREE.GridHelper(100, 100, 0xcccccc, 0xeeeeee));

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x808080 });
    const winMat = new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: 0.5 });
    
    // Wall Shell
    const wallGroup = new THREE.Group();
    wallGroup.name = 'walls';
    const parts = (walls.parts && walls.parts.length) ? walls.parts : [walls.polygon];
    parts.forEach((poly, idx) => {
        if (!poly || poly.length < 3) return;
        const sh = new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], p[1])));
        if (idx === 0 && walls.holes) {
            walls.holes.forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1])))));
        }
        const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: wall_height_m, bevelEnabled: false }), wallMat);
        m.rotation.x = -Math.PI / 2;
        m.name = 'wall-part-' + idx;
        wallGroup.add(m);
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
